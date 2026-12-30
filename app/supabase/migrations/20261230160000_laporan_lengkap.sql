-- Laporan yang menunjukkan letak masalahnya: jalur siaran, galat di browser, gagal
-- daftar, laporan dari penonton, versi aplikasi, dan gambar.

-- ---------------------------------------------------------------- Kolom baru
-- Judul acara disalin karena admin tidak bisa membaca tabel acara.
alter table public.reports
  add column event_title text,
  add column version text,
  add column engine text,
  add column viewer_id uuid;  -- terisi kalau pengirimnya penonton. `owner_id` tetap pemilik acaranya.
create index reports_event_idx on public.reports (event_id, created_at desc);

-- Dipisah dari `reports` supaya daftar laporan tidak ikut memuat gambarnya.
create table public.report_images (
  report_id bigint primary key references public.reports on delete cascade,
  jpeg bytea not null check (octet_length(jpeg) <= 500000 and substring(jpeg from 1 for 3) = '\xffd8ff'::bytea),
  created_at timestamptz not null default now()
);
alter table public.report_images enable row level security;
revoke all on public.report_images from public, anon, authenticated;
grant select on public.report_images to authenticated;
grant all on public.report_images to service_role;
create policy report_images_read on public.report_images for select to authenticated using ((select public.is_admin()));

alter table public.system_logs drop constraint system_logs_code_check;
alter table public.system_logs add constraint system_logs_code_check
  check (code ~ '^(event|voice|translate|net|relay|action|page|server|auth|viewer)\.[a-z_]{2,40}$');

-- ---------------------------------------------------------------- Mencatat
-- Catatan dari penonton dan halaman masuk punya batas sendiri, supaya orang luar
-- tidak bisa menghabiskan jatah catatan operator atau server.
create or replace function public.write_log(
  p_code text, p_detail text default null, p_event uuid default null, p_age_ms bigint default 0
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();  -- kosong hanya untuk server
begin
  if v_owner is not null and p_code !~ '^(voice|translate|net|relay|action|page)\.' then raise exception 'wrong_code'; end if;
  perform pg_advisory_xact_lock(hashtextextended('log' || coalesce(v_owner::text, ''), 0));
  if (select count(*) from public.system_logs
      where owner_id is not distinct from v_owner and saved_at > now() - interval '10 minutes'
        and code !~ '^(auth|viewer)\.') >= 100 then
    return;
  end if;
  insert into public.system_logs (at, owner_id, event_id, code, detail) values (
    now() - least(greatest(coalesce(p_age_ms, 0), 0), 86400000) * interval '1 millisecond',
    v_owner, (select id from public.events where id = p_event and owner_id = v_owner), p_code, p_detail);
end $$;

-- Dipanggil tanpa login: dari ponsel penonton dan dari halaman daftar atau masuk.
create function public.write_public_log(p_code text, p_detail text default null, p_event_code text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_event uuid; v_owner uuid;
begin
  if p_code in ('viewer.script_error', 'viewer.broken') then
    select id, owner_id into v_event, v_owner from public.events where code = p_event_code and status <> 'ended';
    if not found then return; end if;
    perform pg_advisory_xact_lock(hashtextextended('log-penonton' || v_event::text, 0));
    if (select count(*) from public.system_logs
        where owner_id = v_owner and event_id = v_event and saved_at > now() - interval '10 minutes'
          and code ~ '^viewer\.') >= 20 then
      return;
    end if;
  elsif p_code in ('auth.register_failed', 'auth.login_failed', 'auth.reset_failed', 'auth.password_failed', 'auth.link_failed', 'auth.script_error', 'auth.broken') then
    perform pg_advisory_xact_lock(hashtextextended('log-masuk', 0));
    if (select count(*) from public.system_logs
        where owner_id is null and saved_at > now() - interval '10 minutes' and code ~ '^auth\.') >= 60 then
      return;
    end if;
  else
    raise exception 'wrong_code';
  end if;
  insert into public.system_logs (owner_id, event_id, code, detail) values (v_owner, v_event, p_code, p_detail);
end $$;

-- ---------------------------------------------------------------- Melapor
drop function public.send_report(text, text, text, uuid);
create function public.send_report(
  p_body text, p_page text, p_browser text, p_event uuid default null,
  p_version text default null, p_engine text default null, p_image text default null  -- JPEG dalam base64
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_id bigint; v_event uuid; v_title text; v_jpeg bytea;
begin
  if v_owner is null then raise exception 'unauthorized'; end if;
  perform pg_advisory_xact_lock(hashtextextended('laporan' || v_owner::text, 0));
  if (select count(*) from public.reports
      where owner_id = v_owner and viewer_id is null and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'report_limit';
  end if;
  if p_image is not null then
    if (select count(*) from public.report_images i join public.reports r on r.id = i.report_id
        where r.owner_id = v_owner and i.created_at > now() - interval '30 days') >= 20 then
      raise exception 'image_limit';
    end if;
    if length(p_image) > 700000 then raise exception 'image_invalid'; end if;
    begin
      v_jpeg := decode(p_image, 'base64');
    exception when others then raise exception 'image_invalid';
    end;
    if octet_length(v_jpeg) > 500000 or substring(v_jpeg from 1 for 3) is distinct from '\xffd8ff'::bytea then
      raise exception 'image_invalid';
    end if;
  end if;
  select id, title into v_event, v_title from public.events where id = p_event and owner_id = v_owner;
  insert into public.reports (owner_id, account_name, event_id, event_title, body, page, browser, version, engine) values (
    v_owner, (select name from public.profiles where id = v_owner), v_event, v_title, btrim(p_body),
    case when p_page ~ '^/[a-z/\[\]-]{0,60}$' then p_page end,
    case when p_browser ~ '^[A-Za-z0-9 ,.]{1,40}$' then p_browser end,
    case when p_version ~ '^[0-9a-f]{7}$' then p_version end,
    case when p_engine in ('sample', 'browser', 'soniox') then p_engine end)
  returning id into v_id;
  if v_jpeg is not null then insert into public.report_images (report_id, jpeg) values (v_id, v_jpeg); end if;
  return v_id;
end $$;

-- Tanpa gambar, karena siapa pun yang punya tautan acara bisa memanggilnya.
create function public.send_viewer_report(p_code text, p_viewer uuid, p_body text, p_browser text, p_version text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_event public.events;
begin
  select * into v_event from public.events where code = p_code and status <> 'ended';
  if not found then return 'ended'; end if;
  if p_viewer is null or char_length(btrim(coalesce(p_body, ''))) not between 5 and 500 then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('laporan-penonton' || v_event.id::text, 0));
  if (select count(*) from public.reports where event_id = v_event.id and viewer_id is not null
        and created_at > now() - interval '1 hour') >= 20
     or exists (select 1 from public.reports where event_id = v_event.id and viewer_id = p_viewer
        and created_at > now() - interval '1 minute') then
    return 'too_fast';
  end if;
  insert into public.reports (owner_id, account_name, event_id, event_title, viewer_id, body, page, browser, version) values (
    v_event.owner_id, (select name from public.profiles where id = v_event.owner_id), v_event.id, v_event.title, p_viewer,
    btrim(p_body), '/a/[code]',
    case when p_browser ~ '^[A-Za-z0-9 ,.]{1,40}$' then p_browser end,
    case when p_version ~ '^[0-9a-f]{7}$' then p_version end);
  return 'ok';
end $$;

-- Gambar bisa memuat isi layar, jadi umurnya sama dengan catatan sistem.
create or replace function public.delete_old_logs() returns void
language sql security definer set search_path = '' as $$
  delete from public.system_logs where saved_at < now() - interval '30 days';
  delete from public.report_images where created_at < now() - interval '30 days';
$$;

revoke execute on function public.send_report, public.send_viewer_report, public.write_public_log from public, anon, authenticated;
grant execute on function public.send_report to authenticated;
grant execute on function public.send_viewer_report, public.write_public_log to anon, authenticated;
