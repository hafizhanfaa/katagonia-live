-- Laporan masalah dari pelanggan dan catatan sistem untuk mencari penyebabnya.
-- Hanya admin yang membaca. Admin ditunjuk lewat Supabase: pengguna hanya punya
-- izin mengubah kolom `name` dan `source_lang` di tabel ini.
alter table public.profiles add column is_admin boolean not null default false;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- Kode dan rincian tidak boleh berisi spasi atau @, supaya isi pidato dan email
-- tidak bisa tersimpan di sini walaupun ada kode aplikasi yang keliru.
create table public.system_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  owner_id uuid references public.profiles on delete cascade,  -- kosong: galat server
  event_id uuid references public.events on delete set null,
  code text not null check (code ~ '^(event|voice|translate|net|action|page|server)\.[a-z_]{2,40}$'),
  detail text check (detail ~ '^[A-Za-z0-9_,./:()\[\]-]{1,160}$'),
  saved_at timestamptz not null default now()
);
create index system_logs_owner_idx on public.system_logs (owner_id, saved_at desc);
create index system_logs_at_idx on public.system_logs (at desc);

create type public.report_status as enum ('new', 'working', 'done');
create table public.reports (
  id bigint generated always as identity primary key,
  owner_id uuid not null references public.profiles on delete cascade,
  account_name text not null,
  event_id uuid references public.events on delete set null,
  body text not null check (char_length(btrim(body)) between 5 and 2000),
  page text,
  browser text,
  status report_status not null default 'new',
  created_at timestamptz not null default now()
);
create index reports_status_idx on public.reports (status, id desc);
create index reports_owner_idx on public.reports (owner_id, created_at desc);

-- ---------------------------------------------------------------- Izin
alter table public.system_logs enable row level security;
alter table public.reports enable row level security;
-- Tabel baru otomatis terbuka untuk semua orang, jadi ditutup dulu.
revoke all on public.system_logs, public.reports from public, anon, authenticated;
grant select on public.system_logs, public.reports to authenticated;
grant update (status) on public.reports to authenticated;
grant all on public.system_logs, public.reports to service_role;

create policy system_logs_read on public.system_logs for select to authenticated using ((select public.is_admin()));
create policy reports_read on public.reports for select to authenticated using ((select public.is_admin()));
create policy reports_edit on public.reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------- Mencatat
-- `p_age_ms`: catatan yang tertahan karena internet putus dikirim belakangan.
-- Batas jumlahnya memakai `saved_at`, karena `at` ikut ditentukan pengirim.
create function public.write_log(
  p_code text, p_detail text default null, p_event uuid default null, p_age_ms bigint default 0
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();  -- kosong hanya untuk server
begin
  if v_owner is not null and p_code !~ '^(voice|translate|net|action|page)\.' then raise exception 'wrong_code'; end if;
  perform pg_advisory_xact_lock(hashtextextended('log' || coalesce(v_owner::text, ''), 0));
  if (select count(*) from public.system_logs
      where owner_id is not distinct from v_owner and saved_at > now() - interval '10 minutes') >= 100 then
    return;
  end if;
  insert into public.system_logs (at, owner_id, event_id, code, detail) values (
    now() - least(greatest(coalesce(p_age_ms, 0), 0), 86400000) * interval '1 millisecond',
    v_owner, (select id from public.events where id = p_event and owner_id = v_owner), p_code, p_detail);
end $$;

create function public.log_event_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.system_logs (owner_id, event_id, code) values (new.owner_id, new.id, case
    when new.status = 'live' and old.status = 'draft' then 'event.started'
    when new.status = 'live' then 'event.resumed'
    when new.status = 'ended' and new.end_reason in ('idle', 'abandoned') then 'event.' || new.end_reason
    else 'event.' || new.status end);
  return null;
end $$;
create trigger events_log after update of status on public.events
  for each row when (old.status is distinct from new.status)
  execute function public.log_event_status();

create function public.send_report(p_body text, p_page text, p_browser text, p_event uuid default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_id bigint;
begin
  if v_owner is null then raise exception 'unauthorized'; end if;
  perform pg_advisory_xact_lock(hashtextextended('laporan' || v_owner::text, 0));
  if (select count(*) from public.reports
      where owner_id = v_owner and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'report_limit';
  end if;
  insert into public.reports (owner_id, account_name, event_id, body, page, browser) values (
    v_owner, (select name from public.profiles where id = v_owner),
    (select id from public.events where id = p_event and owner_id = v_owner), btrim(p_body),
    case when p_page ~ '^/[a-z/\[\]-]{0,60}$' then p_page end,
    case when p_browser ~ '^[A-Za-z0-9 ,.]{1,40}$' then p_browser end)
  returning id into v_id;
  return v_id;
end $$;

create function public.delete_old_logs() returns void
language sql security definer set search_path = '' as $$
  delete from public.system_logs where saved_at < now() - interval '30 days'
$$;
select cron.schedule('hapus-catatan-lama', '17 20 * * *', 'select public.delete_old_logs()');

revoke execute on function public.is_admin, public.write_log, public.log_event_status,
  public.send_report, public.delete_old_logs from public, anon, authenticated;
grant execute on function public.is_admin, public.write_log, public.send_report to authenticated;
grant execute on function public.is_admin, public.write_log, public.delete_old_logs to service_role;
