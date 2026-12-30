-- Pertanyaan dan laporan penonton disaring di sini, bukan di browser, supaya kiriman langsung ke server ikut tersaring.
-- Hasilnya 'rude' (kata kasar), 'link' (tautan), atau null kalau boleh dikirim.
create function public.check_words(p_text text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  -- Hanya kata yang hampir selalu makian. Kata yang juga dipakai wajar sengaja tidak ada di sini,
  -- misalnya "coli" (E. coli), "itil" (ITIL), "ass" (singkatan salam), "tempik" (tempik sorak), dan "seks".
  c_words constant text := 'kontol|kntl|memek|jembut|peler|ngentot|ngentod|entot|ngewe|colmek|bokep|'
    'jancok|jancuk|jancik|dancok|dancuk|bangsat|bgst|bajingan|keparat|brengsek|bangke|goblok|goblog|gblk|tolol|bego|idiot|'
    'lonte|jablay|perek|bencong|pukimak|kimak|sundala|tailaso|taik|anjg|anjeng|'
    'fuck|fck|motherfuck|motherfucker|bullshit|shit|bitch|asshole|dickhead|bastard|cunt|whore|slut|nigger|nigga|faggot';
  c_ends constant text := '(nya|mu|ku|lu|lah|kah|in|an|s|es|ed|er|ers|ing)?';
  -- Nama hewan hanya makian kalau diarahkan ke orang. "Vaksin anjing" dan "flu babi" tetap boleh.
  c_animals constant text := '(anjing|babi|monyet|asu)';
  c_people constant text := '(lu|lo|loe|elu|kau|kamu|kalian)';
  -- "k0nt0l", "kontoool", "k*ntol", dan "k.o.n.t.o.l"
  v_joined text := regexp_replace(regexp_replace(c_words, '(?<=[a-z])([a-z])', '[._-]*[\1*#]+', 'g'), '(^|\|)([a-z])', '\1\2+', 'g');
  -- "k o n t o l"
  v_spaced text := regexp_replace(regexp_replace(c_words, '(?<=[a-z])([a-z])', '[ .,_-]+\1+', 'g'), '(^|\|)([a-z])', '\1\2+', 'g');
  v_plain text := regexp_replace(lower(normalize(coalesce(p_text, ''), NFKD)), '[\u0300-\u036f\u00ad\u200b-\u200f\u2060\ufeff]', '', 'g');
  v text;
begin
  if v_plain ~ '(https?://|(^|[^a-z0-9])(www\.|(wa\.me|t\.me|bit\.ly|s\.id|tinyurl\.com)/))' then return 'link'; end if;
  foreach v in array array[v_plain, translate(v_plain, '0134579@$', 'oieastgas')] loop
    if v ~ ('(^|[^a-z])((' || v_joined || ')' || c_ends || '|' || v_spaced || ')($|[^a-z])')
       or v ~ ('(^|[^a-z])(dasar[^a-z]+' || c_animals || '|' || c_animals || '[^a-z]+' || c_people || ')($|[^a-z])')
       or v ~ ('^[^a-z]*(' || c_animals || '($|[^a-z]+))+$') then
      return 'rude';
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public.check_words(text) from public, anon, authenticated;

create or replace function public.ask_question(p_code text, p_viewer uuid, p_body text, p_name text, p_lang text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_event uuid; v_refused text;
begin
  select id into v_event from public.events where code = p_code and status in ('live', 'paused');
  if not found then return 'ended'; end if;
  if p_viewer is null or char_length(btrim(coalesce(p_body, ''))) not between 3 and 300
     or char_length(coalesce(p_name, '')) > 60 or p_lang not in ('id', 'en') then
    return 'invalid';
  end if;
  v_refused := coalesce(public.check_words(p_body), public.check_words(p_name));
  if v_refused is not null then return v_refused; end if;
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

create or replace function public.send_viewer_report(p_code text, p_viewer uuid, p_body text, p_browser text, p_version text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_event public.events; v_refused text;
begin
  select * into v_event from public.events where code = p_code and status <> 'ended';
  if not found then return 'ended'; end if;
  if p_viewer is null or char_length(btrim(coalesce(p_body, ''))) not between 5 and 500 then return 'invalid'; end if;
  v_refused := public.check_words(p_body);
  if v_refused is not null then return v_refused; end if;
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
