-- Mencari di semua laporan, apa pun statusnya. RLS tetap berlaku, jadi hanya admin yang mendapat hasil.
create function public.search_reports(p_query text) returns setof public.reports
language sql stable security invoker set search_path = '' as $$
  with q as (select
    '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat,
    ltrim(substring(lower(btrim(p_query)) from '^(?:#|nomor +|number +|no\.? *)?([0-9]+)$'), '0') as number)
  select r.* from public.reports r cross join q
  where r.body ilike q.pat or r.account_name ilike q.pat or r.event_title ilike q.pat or r.id::text = q.number
  order by r.id desc limit 100
$$;
revoke execute on function public.search_reports(text) from public, anon;
grant execute on function public.search_reports(text) to authenticated;

-- Pelanggan wajib melampirkan gambar. Laporan penonton tetap tanpa gambar.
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
  if coalesce(p_image, '') = '' then raise exception 'image_required'; end if;
  if length(p_image) > 700000 then raise exception 'image_invalid'; end if;
  begin
    v_jpeg := decode(p_image, 'base64');
  exception when others then raise exception 'image_invalid';
  end;
  if octet_length(v_jpeg) > 500000 or substring(v_jpeg from 1 for 3) is distinct from '\xffd8ff'::bytea then
    raise exception 'image_invalid';
  end if;
  select id, title into v_event, v_title from public.events where id = p_event and owner_id = v_owner;
  insert into public.reports (owner_id, account_name, event_id, event_title, body, page, browser, version, engine) values (
    v_owner, (select name from public.profiles where id = v_owner), v_event, v_title, btrim(p_body),
    case when p_page ~ '^/[a-z/\[\]-]{0,60}$' then p_page end,
    case when p_browser ~ '^[A-Za-z0-9 ,.]{1,40}$' then p_browser end,
    case when p_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){1,2}$' then p_version end,
    case when p_engine in ('sample', 'browser', 'soniox') then p_engine end)
  returning id into v_id;
  insert into public.report_images (report_id, jpeg) values (v_id, v_jpeg);
  -- Gambar wajib, jadi batas penyimpanan tidak boleh menahan laporan. Yang dibuang gambar terlama.
  delete from public.report_images where report_id in (
    select i.report_id from public.report_images i join public.reports r on r.id = i.report_id
    where r.owner_id = v_owner order by i.report_id desc offset 20);
  return v_id;
end $$;
