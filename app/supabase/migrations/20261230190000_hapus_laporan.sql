-- Admin bisa menghapus laporan. Gambarnya ikut lewat `on delete cascade`.
grant delete on public.reports to authenticated;
create policy reports_delete on public.reports for delete to authenticated using ((select public.is_admin()));

-- Versi aplikasi ditulis seperti "1.0", bukan kode rilis. Laporan yang sudah masuk berasal dari versi 1.0.
update public.reports set version = '1.0' where version ~ '^[0-9a-f]{7}$';

create or replace function public.send_report(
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
    case when p_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){1,2}$' then p_version end,
    case when p_engine in ('sample', 'browser', 'soniox') then p_engine end)
  returning id into v_id;
  if v_jpeg is not null then insert into public.report_images (report_id, jpeg) values (v_id, v_jpeg); end if;
  return v_id;
end $$;

create or replace function public.send_viewer_report(p_code text, p_viewer uuid, p_body text, p_browser text, p_version text default null) returns text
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
    case when p_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){1,2}$' then p_version end);
  return 'ok';
end $$;
