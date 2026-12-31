-- Tiga batas yang bisa diakali lewat panggilan langsung ke server.

-- ---------------------------------------------------------------- 1. Acara dibuat penuh oleh satu orang
-- Sidik alamat internet, bukan alamatnya. Dibedakan per acara supaya orang yang sama tidak bisa dilacak antaracara.
alter table public.event_viewers add column network text;

-- `cf-connecting-ip` diisi Supabase dan tidak bisa dikarang pengirim. Kosong di komputer sendiri.
-- Satu rumah mendapat banyak alamat IPv6, jadi yang dihitung blok /56.
create function public.viewer_network(p_event uuid) returns text
language plpgsql stable set search_path = '' as $$
declare v_ip inet;
begin
  v_ip := nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip';
  if family(v_ip) = 6 then v_ip := network(set_masklen(v_ip, 56)); end if;
  return md5(p_event::text || v_ip::text);
exception when others then return null;
end $$;

-- Wi-Fi gedung juga satu jaringan, jadi satu jaringan tetap boleh memakai seluruh batas paket.
-- Bedanya, ia dihitung paling banyak seperempat batas saat orang dari jaringan lain masuk.
-- Jumlah sebenarnya tidak pernah melewati dua kali batas.
create function public.event_is_full(p_event uuid, p_network text, p_max int) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(
    sum(case when network is null then n else least(n, ceil(p_max / 4.0)) end) >= p_max
    or max(n) filter (where network = p_network) >= p_max
    or sum(n) >= 2 * p_max, false)
  from (
    select network, count(*) as n from public.event_viewers
    where event_id = p_event and last_seen > now() - interval '75 seconds' group by network
  ) per_network
$$;

create or replace function public.watch_event(p_code text, p_viewer uuid, p_after int, p_screen boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_event public.events; v_limit public.plan_limits; v_segments jsonb; v_network text;
begin
  select * into v_event from public.events where code = p_code;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_event.status = 'ended' then return jsonb_build_object('status', 'ended'); end if;

  select l.* into v_limit from public.profiles p join public.plan_limits l
    on l.plan = coalesce(v_event.plan, p.plan) where p.id = v_event.owner_id;

  if not coalesce(p_screen, false) and p_viewer is not null then
    v_network := public.viewer_network(v_event.id);
    -- Yang sudah masuk tidak dikeluarkan lagi walaupun acara kemudian penuh.
    if not exists (
      select 1 from public.event_viewers where event_id = v_event.id and viewer_id = p_viewer
        and last_seen > now() - interval '75 seconds'
    ) and public.event_is_full(v_event.id, v_network, v_limit.max_viewers) then
      return jsonb_build_object('status', 'full');
    end if;
    insert into public.event_viewers (event_id, viewer_id, network) values (v_event.id, p_viewer, v_network)
      on conflict (event_id, viewer_id) do update set last_seen = now(), network = excluded.network;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'seq', s.seq, 's', s.source_text, 't', s.target_text, 'at', s.created_at) order by s.seq), '[]')
    into v_segments
    from (select * from public.segments
          where event_id = v_event.id and seq > coalesce(p_after, 0)
          order by seq limit 200) s;

  return jsonb_build_object(
    'status', v_event.status, 'title', v_event.title, 'speaker', v_event.speaker_name,
    'source', v_event.source_lang, 'target', v_event.target_lang,
    'overlay', coalesce(v_limit.can_overlay, false), 'segments', v_segments);
end $$;

-- Acara yang tidak pernah dimulai tidak pernah ditutup, jadi catatan penontonnya dibuang di sini.
create or replace function public.delete_old_logs() returns void
language sql security definer set search_path = '' as $$
  delete from public.system_logs where saved_at < now() - interval '30 days';
  delete from public.report_images where created_at < now() - interval '30 days';
  delete from public.event_viewers where last_seen < now() - interval '1 day';
$$;

-- ---------------------------------------------------------------- 2. Teks gratis saat dijeda
-- Kalimat terakhir dan antrean yang tertahan boleh menyusul setelah jeda. Panjangnya dibandingkan dengan
-- lama acara berjalan: orang bicara paling cepat sekitar 25 huruf per detik, jadi 40 tidak pernah menahan
-- ucapan sungguhan, dan jeda berulang pun tidak menambah jatah.
create or replace function public.add_segment(
  p_event uuid, p_client uuid, p_source text, p_target text, p_duration_ms int, p_operator uuid default null
) returns int
language plpgsql security definer set search_path = '' as $$
declare v_event public.events; v_seq int; v_end int;
begin
  select * into v_event from public.events
    where id = p_event and owner_id = auth.uid() and deleted_at is null for update;
  if not found then raise exception 'not_found'; end if;
  select seq into v_seq from public.segments where event_id = p_event and client_id = p_client;
  if found then return v_seq; end if;
  if v_event.status not in ('live', 'paused') then raise exception 'wrong_status'; end if;
  if v_event.operator_id <> p_operator then raise exception 'not_operator'; end if;
  if v_event.status = 'paused' and (
    select coalesce(sum(char_length(source_text)), 0) + char_length(coalesce(p_source, ''))
    from public.segments where event_id = p_event
  ) > 2000 + 40 * public.elapsed_seconds(v_event) then raise exception 'wrong_status'; end if;

  select coalesce(max(seq), 0) + 1 into v_seq from public.segments where event_id = p_event;
  v_end := public.elapsed_seconds(v_event) * 1000;
  insert into public.segments (event_id, seq, client_id, source_text, target_text, start_ms, end_ms)
  values (p_event, v_seq, p_client, btrim(p_source),
    case when v_event.target_lang is null then null else nullif(btrim(p_target), '') end,
    greatest(0, v_end - least(greatest(coalesce(p_duration_ms, 0), 500), 60000)), v_end);
  update public.events set last_activity_at = now(),
    operator_seen_at = case when p_operator is null then operator_seen_at else now() end
    where id = p_event;
  return v_seq;
end $$;

-- ---------------------------------------------------------------- 3. Draf tanpa batas
create function public.limit_drafts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Kunci profil supaya kiriman bersamaan tidak lolos.
  perform 1 from public.profiles where id = new.owner_id for update;
  if (select count(*) from public.events where owner_id = new.owner_id and status = 'draft') >= 100 then
    raise exception 'draft_limit';
  end if;
  return new;
end $$;
create trigger events_limit_drafts before insert on public.events
  for each row execute function public.limit_drafts();

revoke execute on function public.viewer_network, public.event_is_full, public.limit_drafts from public, anon, authenticated;
