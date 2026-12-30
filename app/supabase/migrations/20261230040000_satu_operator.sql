-- Satu acara hanya dijalankan oleh satu laptop. Dua laptop membuat kalimat penonton dobel.
alter table public.events
  add column operator_id uuid,
  add column operator_seen_at timestamptz;

-- Dipanggil saat layar operator dibuka, lalu berkala sebagai tanda masih terbuka.
-- false: laptop lain sedang menjalankannya. `p_force` mengambil alih.
create function public.claim_event(p_event uuid, p_operator uuid, p_force boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_event public.events;
begin
  select * into v_event from public.events
    where id = p_event and owner_id = auth.uid() and deleted_at is null for update;
  if not found then raise exception 'not_found'; end if;
  if not p_force and v_event.operator_id <> p_operator
    and v_event.operator_seen_at > now() - interval '75 seconds' then return false; end if;
  update public.events set operator_id = p_operator, operator_seen_at = now() where id = p_event;
  return true;
end $$;

-- `p_operator` boleh kosong, supaya halaman yang terbuka sejak versi lama tetap bisa mengirim.
drop function public.add_segment(uuid, uuid, text, text, int);
create function public.add_segment(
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

-- Fungsi baru otomatis terbuka untuk semua orang, jadi ditutup dulu.
revoke execute on function public.claim_event, public.add_segment from public, anon, authenticated;
grant execute on function public.claim_event, public.add_segment to authenticated, service_role;
