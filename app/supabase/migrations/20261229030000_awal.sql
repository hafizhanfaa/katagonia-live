-- Katagonia Live: skema awal.
-- Aturan penting: paket, status acara, dan jatah tidak pernah bisa diubah
-- langsung dari browser. Semuanya lewat fungsi di bawah yang memeriksa pemilik.

create extension if not exists pg_cron;

create type public.plan_code as enum ('per_acara', 'starter', 'pro', 'enterprise');
create type public.event_status as enum ('draft', 'live', 'paused', 'ended');

create table public.plan_limits (
  plan plan_code primary key,
  label text not null,
  seconds_quota int,          -- null = sesuai kontrak
  max_events int,             -- null = tidak dibatasi
  max_viewers int,            -- null = sesuai kontrak
  can_translate boolean not null,
  can_overlay boolean not null,
  can_glossary boolean not null,
  can_summarize boolean not null
);
insert into public.plan_limits values
  ('per_acara',  'Per acara',  4 * 3600, 1,    500,  true,  true,  true,  true),
  ('starter',    'Starter',    3 * 3600, null, 100,  false, false, false, false),
  ('pro',        'Pro',       10 * 3600, null, 1000, true,  true,  true,  true),
  ('enterprise', 'Enterprise', null,     null, null, true,  true,  true,  true);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  source_lang text not null default 'id' check (source_lang in ('id', 'en')),
  plan plan_code references public.plan_limits,
  plan_since timestamptz,
  created_at timestamptz not null default now()
);

create function public.random_code() returns text
language sql volatile set search_path = '' as $$
  -- 10 huruf acak tanpa huruf yang mirip (i, l, o, 0, 1).
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789z', (get_byte(b, n) & 31) + 1, 1), '')
  from (select extensions.gen_random_bytes(10) as b) r, generate_series(0, 9) n
$$;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  kind text not null check (kind in ('pidato', 'presentasi', 'seminar', 'konferensi', 'lainnya')),
  speaker_name text not null default '' check (char_length(speaker_name) <= 80),
  source_lang text not null check (source_lang in ('id', 'en')),
  target_lang text check (target_lang in ('id', 'en')),
  code text not null unique default public.random_code(),
  status event_status not null default 'draft',
  plan plan_code references public.plan_limits,   -- paket saat acara dimulai
  started_at timestamptz,
  running_since timestamptz,
  active_seconds int not null default 0,
  last_activity_at timestamptz,
  ended_at timestamptz,
  end_reason text check (end_reason in ('operator', 'idle', 'abandoned')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check (target_lang is null or target_lang <> source_lang)
);
create index events_owner_idx on public.events (owner_id, created_at desc);
create index events_open_idx on public.events (status) where status in ('live', 'paused');

create table public.segments (
  event_id uuid not null references public.events on delete cascade,
  seq int not null,
  client_id uuid not null,    -- supaya kiriman ulang tidak dobel
  source_text text not null check (char_length(source_text) between 1 and 2000),
  target_text text check (char_length(target_text) <= 3000),
  start_ms int not null,
  end_ms int not null,
  created_at timestamptz not null default now(),
  primary key (event_id, seq),
  unique (event_id, client_id)
);

create table public.questions (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events on delete cascade,
  viewer_id uuid not null,
  name text check (char_length(name) <= 60),
  body text not null check (char_length(btrim(body)) between 3 and 300),
  lang text not null check (lang in ('id', 'en')),
  answered boolean not null default false,
  created_at timestamptz not null default now()
);
create index questions_event_idx on public.questions (event_id, created_at desc);

create table public.event_viewers (
  event_id uuid not null references public.events on delete cascade,
  viewer_id uuid not null,
  last_seen timestamptz not null default now(),
  primary key (event_id, viewer_id)
);
create index event_viewers_seen_idx on public.event_viewers (event_id, last_seen);

create table public.glossary_terms (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  term_id text not null check (char_length(btrim(term_id)) between 1 and 80),
  term_en text not null check (char_length(btrim(term_en)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index glossary_unique_idx on public.glossary_terms (owner_id, lower(btrim(term_id)));

-- ---------------------------------------------------------------- Izin tabel
alter table public.plan_limits enable row level security;
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.segments enable row level security;
alter table public.questions enable row level security;
alter table public.event_viewers enable row level security;
alter table public.glossary_terms enable row level security;

revoke all on all tables in schema public from anon, authenticated;

grant select on public.plan_limits to authenticated;
grant select, update (name, source_lang) on public.profiles to authenticated;
grant select on public.events, public.segments, public.questions to authenticated;
grant insert (title, kind, speaker_name, source_lang, target_lang) on public.events to authenticated;
grant update (title, kind, speaker_name, source_lang, target_lang) on public.events to authenticated;
grant update (answered) on public.questions to authenticated;
grant select, delete, insert (term_id, term_en) on public.glossary_terms to authenticated;
grant all on all tables in schema public to service_role;

create function public.owns_event(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events
    where id = p_event and owner_id = (select auth.uid()) and deleted_at is null
  )
$$;

create policy plan_limits_read on public.plan_limits for select to authenticated using (true);
create policy profiles_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_edit on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy events_read on public.events for select to authenticated
  using (owner_id = (select auth.uid()) and deleted_at is null);
create policy events_create on public.events for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy events_edit on public.events for update to authenticated
  using (owner_id = (select auth.uid()) and status = 'draft' and deleted_at is null)
  with check (owner_id = (select auth.uid()));
create policy segments_read on public.segments for select to authenticated using (public.owns_event(event_id));
create policy questions_read on public.questions for select to authenticated using (public.owns_event(event_id));
create policy questions_edit on public.questions for update to authenticated
  using (public.owns_event(event_id)) with check (public.owns_event(event_id));
create policy glossary_read on public.glossary_terms for select to authenticated using (owner_id = (select auth.uid()));
create policy glossary_delete on public.glossary_terms for delete to authenticated using (owner_id = (select auth.uid()));
create policy glossary_add on public.glossary_terms for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles p join public.plan_limits l on l.plan = p.plan
    where p.id = (select auth.uid()) and l.can_glossary));

-- ---------------------------------------------------------------- Akun baru
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text := left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 60);
begin
  if char_length(v_name) < 2 then v_name := 'Pelanggan'; end if;
  insert into public.profiles (id, name) values (new.id, v_name);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- Jatah
create function public.elapsed_seconds(e public.events) returns int
language sql stable set search_path = '' as $$
  select e.active_seconds
       + coalesce(extract(epoch from now() - e.running_since)::int, 0)
$$;

-- Paket langganan dihitung per bulan kalender WIB, paket per acara sejak dibeli.
create function public.usage_of(p_owner uuid) returns table (used_seconds int, used_events int)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(public.elapsed_seconds(e)), 0)::int, count(*)::int
  from public.events e
  join public.profiles p on p.id = e.owner_id
  where e.owner_id = p_owner and e.started_at is not null
    and e.started_at >= case
      when p.plan = 'per_acara' then p.plan_since
      else date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta'
    end
$$;

create function public.my_usage() returns table (used_seconds int, used_events int)
language sql stable security definer set search_path = '' as $$
  select * from public.usage_of((select auth.uid()))
$$;

-- ---------------------------------------------------------------- Status acara
create function public.close_event(p_event uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.events e set
    active_seconds = public.elapsed_seconds(e),
    running_since = null, status = 'ended', ended_at = now(), end_reason = p_reason
  where e.id = p_event and e.status in ('live', 'paused');
  delete from public.event_viewers where event_id = p_event;
end $$;

create function public.set_event_status(p_event uuid, p_action text) returns public.events
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_event public.events;
  v_plan public.plan_code;
  v_limit public.plan_limits;
  v_usage record;
begin
  if v_owner is null then raise exception 'unauthorized'; end if;
  -- Kunci profil dulu supaya dua acara tidak bisa dimulai bersamaan.
  select plan into v_plan from public.profiles where id = v_owner for update;
  select * into v_event from public.events
    where id = p_event and owner_id = v_owner and deleted_at is null for update;
  if not found then raise exception 'not_found'; end if;

  if p_action = 'start' then
    if v_event.status <> 'draft' then raise exception 'wrong_status'; end if;
    if v_plan is null then raise exception 'no_plan'; end if;
    select * into v_limit from public.plan_limits where plan = v_plan;
    if v_event.target_lang is not null and not v_limit.can_translate then
      raise exception 'plan_translation';
    end if;
    if exists (select 1 from public.events where owner_id = v_owner and status in ('live', 'paused')) then
      raise exception 'other_live';
    end if;
    select * into v_usage from public.usage_of(v_owner);
    if v_usage.used_seconds >= v_limit.seconds_quota or v_usage.used_events >= v_limit.max_events then
      raise exception 'quota';
    end if;
    update public.events set status = 'live', plan = v_plan, started_at = now(),
      running_since = now(), last_activity_at = now() where id = p_event;
  elsif p_action = 'pause' then
    if v_event.status <> 'live' then raise exception 'wrong_status'; end if;
    update public.events e set status = 'paused', active_seconds = public.elapsed_seconds(e),
      running_since = null, last_activity_at = now() where e.id = p_event;
  elsif p_action = 'resume' then
    if v_event.status <> 'paused' then raise exception 'wrong_status'; end if;
    update public.events set status = 'live', running_since = now(), last_activity_at = now()
      where id = p_event;
  elsif p_action = 'end' then
    if v_event.status not in ('live', 'paused') then raise exception 'wrong_status'; end if;
    perform public.close_event(p_event, 'operator');
  else
    raise exception 'wrong_action';
  end if;

  select * into v_event from public.events where id = p_event;
  return v_event;
end $$;

-- Operator menjawab peringatan "masih berlangsung?".
create function public.keep_event_open(p_event uuid) returns void
language sql security definer set search_path = '' as $$
  update public.events set last_activity_at = now()
  where id = p_event and owner_id = (select auth.uid()) and status = 'live'
$$;

-- Hapus isi, tetapi catatan durasinya tetap ada supaya jatah tidak kembali.
create function public.delete_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_event public.events;
begin
  select * into v_event from public.events
    where id = p_event and owner_id = auth.uid() and deleted_at is null for update;
  if not found then raise exception 'not_found'; end if;
  if v_event.status in ('live', 'paused') then raise exception 'wrong_status'; end if;
  delete from realtime.messages where topic = 'acara:' || v_event.code;
  if v_event.status = 'draft' then
    delete from public.events where id = p_event;
  else
    delete from public.segments where event_id = p_event;
    delete from public.questions where event_id = p_event;
    update public.events set title = 'Acara dihapus', speaker_name = '', deleted_at = now()
      where id = p_event;
  end if;
end $$;

-- 30 menit tanpa teks: tutup. Dijeda lebih dari 12 jam: dianggap ditinggal.
create function public.close_idle_events() returns int
language plpgsql security definer set search_path = '' as $$
declare v_row record; v_count int := 0;
begin
  for v_row in
    select id, status from public.events
    where (status = 'live' and last_activity_at < now() - interval '30 minutes')
       or (status = 'paused' and last_activity_at < now() - interval '12 hours')
    for update skip locked
  loop
    perform public.close_event(v_row.id, case v_row.status when 'live' then 'idle' else 'abandoned' end);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
select cron.schedule('tutup-acara-ditinggal', '* * * * *', 'select public.close_idle_events()');

-- ---------------------------------------------------------------- Teks
create function public.add_segment(
  p_event uuid, p_client uuid, p_source text, p_target text, p_duration_ms int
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

  select coalesce(max(seq), 0) + 1 into v_seq from public.segments where event_id = p_event;
  v_end := public.elapsed_seconds(v_event) * 1000;
  insert into public.segments (event_id, seq, client_id, source_text, target_text, start_ms, end_ms)
  values (p_event, v_seq, p_client, btrim(p_source),
    case when v_event.target_lang is null then null else nullif(btrim(p_target), '') end,
    greatest(0, v_end - least(greatest(coalesce(p_duration_ms, 0), 500), 60000)), v_end);
  update public.events set last_activity_at = now() where id = p_event;
  return v_seq;
end $$;

-- ---------------------------------------------------------------- Penonton
create function public.watch_event(p_code text, p_viewer uuid, p_after int, p_screen boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_event public.events; v_limit public.plan_limits; v_segments jsonb;
begin
  select * into v_event from public.events where code = p_code;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_event.status = 'ended' then return jsonb_build_object('status', 'ended'); end if;

  select l.* into v_limit from public.profiles p join public.plan_limits l
    on l.plan = coalesce(v_event.plan, p.plan) where p.id = v_event.owner_id;

  if not coalesce(p_screen, false) and p_viewer is not null then
    -- Yang sudah masuk tidak dikeluarkan lagi walaupun acara kemudian penuh.
    if not exists (
      select 1 from public.event_viewers where event_id = v_event.id and viewer_id = p_viewer
        and last_seen > now() - interval '75 seconds'
    ) and v_limit.max_viewers <= (
      select count(*) from public.event_viewers
      where event_id = v_event.id and last_seen > now() - interval '75 seconds'
    ) then
      return jsonb_build_object('status', 'full');
    end if;
    insert into public.event_viewers (event_id, viewer_id) values (v_event.id, p_viewer)
      on conflict (event_id, viewer_id) do update set last_seen = now();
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

-- Dipakai proxy untuk kode 404/410/403, tanpa membuka isi acara.
create function public.peek_event(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('status', e.status, 'overlay', coalesce(l.can_overlay, false))
    from public.events e join public.profiles p on p.id = e.owner_id
    left join public.plan_limits l on l.plan = coalesce(e.plan, p.plan)
    where e.code = p_code
  ), jsonb_build_object('status', 'not_found', 'overlay', false))
$$;

create function public.ask_question(p_code text, p_viewer uuid, p_body text, p_name text, p_lang text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_event uuid;
begin
  select id into v_event from public.events where code = p_code and status in ('live', 'paused');
  if not found then return 'ended'; end if;
  if p_viewer is null or char_length(btrim(coalesce(p_body, ''))) not between 3 and 300
     or char_length(coalesce(p_name, '')) > 60 or p_lang not in ('id', 'en') then
    return 'invalid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_event::text, 0));
  if exists (select 1 from public.questions where event_id = v_event and viewer_id = p_viewer
               and created_at > now() - interval '15 seconds')
     or (select count(*) from public.questions where event_id = v_event
               and created_at > now() - interval '1 minute') >= 60 then
    return 'too_fast';
  end if;
  insert into public.questions (event_id, viewer_id, name, body, lang)
    values (v_event, p_viewer, nullif(btrim(p_name), ''), btrim(p_body), p_lang);
  return 'ok';
end $$;

create function public.count_viewers(p_event uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.event_viewers
  where event_id = p_event and last_seen > now() - interval '75 seconds'
    and public.owns_event(p_event)
$$;

create function public.event_elapsed(p_event uuid) returns int
language sql stable security definer set search_path = '' as $$
  select public.elapsed_seconds(e) from public.events e
  where e.id = p_event and e.owner_id = (select auth.uid()) and e.deleted_at is null
$$;

-- Cari judul acara atau kata di transkrip milik sendiri (dibatasi RLS).
create function public.search_events(p_query text)
returns table (id uuid, title text, source_lang text, target_lang text, ended_at timestamptz,
               active_seconds int, snippet text)
language sql stable security invoker set search_path = '' as $$
  with q as (select '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat)
  select e.id, e.title, e.source_lang, e.target_lang, e.ended_at, e.active_seconds, hit.text
  from public.events e cross join q
  left join lateral (
    select case when s.source_text ilike q.pat then s.source_text else s.target_text end as text
    from public.segments s
    where btrim(p_query) <> '' and s.event_id = e.id
      and (s.source_text ilike q.pat or s.target_text ilike q.pat)
    order by s.seq limit 1
  ) hit on true
  where e.status = 'ended' and (e.title ilike q.pat or hit.text is not null)
  order by e.ended_at desc limit 100
$$;

-- ---------------------------------------------------------------- Siaran langsung
create function public.broadcast_segment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('seq', new.seq, 's', new.source_text, 't', new.target_text, 'at', new.created_at),
    'segment', 'acara:' || (select code from public.events where id = new.event_id), true);
  return null;
end $$;
create trigger segments_broadcast after insert on public.segments
  for each row execute function public.broadcast_segment();

create function public.broadcast_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('status', new.status), 'status', 'acara:' || new.code, true);
  return null;
end $$;
create trigger events_broadcast after update of status on public.events
  for each row when (old.status is distinct from new.status)
  execute function public.broadcast_status();

create function public.can_watch_topic(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_topic like 'acara:%' and exists (
    select 1 from public.events where code = substr(p_topic, 7) and status <> 'ended')
$$;
create function public.can_send_topic(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_topic like 'acara:%' and exists (
    select 1 from public.events where code = substr(p_topic, 7)
      and owner_id = (select auth.uid()) and status in ('live', 'paused'))
$$;
-- Penonton hanya bisa menerima. Yang boleh mengirim hanya pemilik acara.
create policy acara_receive on realtime.messages for select to anon, authenticated
  using (extension = 'broadcast' and public.can_watch_topic((select realtime.topic())));
create policy acara_send on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and public.can_send_topic((select realtime.topic())));

-- ---------------------------------------------------------------- Izin fungsi
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.watch_event, public.peek_event, public.ask_question,
  public.can_watch_topic to anon, authenticated;
grant execute on function public.can_send_topic, public.owns_event, public.random_code, public.my_usage,
  public.set_event_status, public.keep_event_open, public.delete_event, public.add_segment,
  public.count_viewers, public.search_events, public.event_elapsed to authenticated;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
