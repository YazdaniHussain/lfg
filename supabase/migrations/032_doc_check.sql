-- Step 18: AI document check (Groq vision).
--
-- The AI only READS the licence photo (pulls out the fields). The Edge
-- Function verify-licence then COMPARES those fields with what's in this
-- database, in plain code, and saves only the verdict + short reasons here.
--
-- Already there from 001: turfs.doc_check_status, turfs.doc_check_notes
-- (players can read the status for the badge, never the notes).
--
-- 1. turfs.doc_checked_at + 'unreadable' as a status
-- 2. doc_check_log: rate limit (max 3 checks per turf per day)
-- 3. start_doc_check: SERVER ONLY. Owner + rate-limit checks, returns the
--    form values to compare against (read from the database, never the request)
-- 4. save_doc_check: SERVER ONLY. Saves the verdict
-- 5. replace_my_licence: owner uploads a new licence (old check is cleared)
-- 6. clear_my_licence ("Delete my documents") also clears doc_checked_at
-- 7. my_turfs: also returns the notes (what to fix) + when it was checked

-- =====================================================================
-- 1. Columns
-- =====================================================================
alter table public.turfs add column if not exists doc_checked_at timestamptz;

-- 'unreadable' = the photo was too blurry/dark to read. Kept apart from
-- 'mismatch' so the owner is told to upload a sharper photo, not that
-- their details are wrong. null = not checked yet (or check pending).
alter table public.turfs drop constraint if exists turfs_doc_check_status_check;
alter table public.turfs add constraint turfs_doc_check_status_check
  check (doc_check_status in ('verified', 'mismatch', 'unreadable'));

-- Players may see when a turf's documents were checked (next to the badge).
grant select (doc_checked_at) on public.turfs to anon, authenticated;

-- =====================================================================
-- 2. Rate limit log: one row per check attempt. Nobody in the app can
--    read or write it (RLS on, no policies); only the server functions.
-- =====================================================================
create table if not exists public.doc_check_log (
  id         uuid primary key default gen_random_uuid(),
  turf_id    uuid not null references public.turfs (id) on delete cascade,
  owner_id   uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists doc_check_log_turf_idx on public.doc_check_log (turf_id, created_at desc);

alter table public.doc_check_log enable row level security;
revoke all on public.doc_check_log from anon, authenticated;

-- =====================================================================
-- 3. START A CHECK (server only: the Edge Function calls this with the
--    service role after it has verified the caller's login token).
--    Locks the turf row so two checks at once can't both slip under the
--    limit. Returns what the licence should say, read from the database.
-- =====================================================================
create or replace function public.start_doc_check(p_turf_id uuid, p_caller uuid)
returns table (licence_number text, holder_name text, turf_name text, address text, licence_path text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_turf public.turfs%rowtype;
begin
  select * into v_turf from public.turfs where id = p_turf_id for update;

  if not found or v_turf.owner_id is distinct from p_caller then
    raise exception 'You can only check your own turfs.';
  end if;
  if v_turf.licence_path is null then
    raise exception 'Upload your licence first.';
  end if;
  if (select count(*) from public.doc_check_log
      where turf_id = p_turf_id and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'You can check a turf''s documents 3 times a day. Try again tomorrow.';
  end if;

  insert into public.doc_check_log (turf_id, owner_id) values (p_turf_id, p_caller);

  return query
    select v_turf.licence_number, p.full_name, v_turf.name, v_turf.address, v_turf.licence_path
    from public.profiles p
    where p.id = p_caller;
end;
$$;

-- Not callable from the app at all: only the service role (server).
revoke execute on function public.start_doc_check(uuid, uuid) from public, anon, authenticated;
grant execute on function public.start_doc_check(uuid, uuid) to service_role;

-- =====================================================================
-- 4. SAVE THE VERDICT (server only). Only the result and short reasons,
--    never anything read from the document. Ignored if the licence was
--    changed or deleted while the check was running.
-- =====================================================================
create or replace function public.save_doc_check(p_turf_id uuid, p_licence_path text, p_status text, p_notes text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid;
  v_name text;
begin
  if p_status not in ('verified', 'mismatch', 'unreadable') then
    raise exception 'Bad status.';
  end if;

  update public.turfs
  set doc_check_status = p_status,
      doc_check_notes = left(p_notes, 500),
      doc_checked_at = now()
  where id = p_turf_id and licence_path = p_licence_path
  returning owner_id, name into v_owner, v_name;

  -- Tell the owner the result (the "document check result" notification).
  if v_owner is not null then
    perform public.notify(
      v_owner,
      'doc_check',
      case p_status
        when 'verified' then 'Documents checked ✓'
        when 'mismatch' then 'Licence details don''t match'
        else 'Couldn''t read your licence'
      end,
      case p_status
        when 'verified' then v_name || ' now shows the "Documents checked" badge.'
        else v_name || ': ' || left(p_notes, 200)
      end,
      '/owner-turf/' || p_turf_id
    );
  end if;
end;
$$;

revoke execute on function public.save_doc_check(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.save_doc_check(uuid, text, text, text) to service_role;

-- =====================================================================
-- 5. REPLACE MY LICENCE: after uploading a new file to your own folder.
--    Returns the old path so the app can delete the old file. The old
--    check result no longer applies, so it's cleared.
-- =====================================================================
create or replace function public.replace_my_licence(p_turf_id uuid, p_licence_path text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old text;
begin
  -- The file must be in the caller's own folder: {owner_id}/{uuid}.{ext}
  if p_licence_path is null or split_part(p_licence_path, '/', 1) <> auth.uid()::text then
    raise exception 'Upload the licence to your own folder.';
  end if;

  select licence_path into v_old from public.turfs
  where id = p_turf_id and owner_id = auth.uid()
  for update;
  if not found then
    raise exception 'You can only change your own turfs.';
  end if;

  update public.turfs
  set licence_path = p_licence_path,
      doc_check_status = null, doc_check_notes = null, doc_checked_at = null
  where id = p_turf_id;

  return v_old;
end;
$$;

revoke execute on function public.replace_my_licence(uuid, text) from public, anon;
grant execute on function public.replace_my_licence(uuid, text) to authenticated;

-- =====================================================================
-- 6. "Delete my documents": also forget when it was checked.
-- =====================================================================
create or replace function public.clear_my_licence(p_turf_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.turfs
  set licence_path = null, doc_check_status = null, doc_check_notes = null, doc_checked_at = null
  where id = p_turf_id and owner_id = auth.uid();

  if not found then
    raise exception 'You can only change your own turfs.';
  end if;
end;
$$;

revoke execute on function public.clear_my_licence(uuid) from public, anon;
grant execute on function public.clear_my_licence(uuid) to authenticated;

-- =====================================================================
-- 7. MY TURFS: + doc_check_notes (what to fix) and doc_checked_at.
--    The return type changes, so the old version is dropped first.
-- =====================================================================
drop function if exists public.my_turfs();
create function public.my_turfs()
returns table (
  id uuid,
  name text,
  sports text[],
  address text,
  lat float8,
  lng float8,
  status text,
  hidden_reason text,
  licence_masked text,
  licence_path text,
  doc_check_status text,
  doc_check_notes text,
  doc_checked_at timestamptz,
  photo_paths text[],
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select t.id, t.name, t.sports, t.address, t.lat, t.lng, t.status, t.hidden_reason,
         '••••' || right(t.licence_number, 4),
         t.licence_path, t.doc_check_status, t.doc_check_notes, t.doc_checked_at,
         t.photo_paths, t.created_at
  from public.turfs t
  where t.owner_id = auth.uid()
  order by t.created_at desc;
$$;

revoke execute on function public.my_turfs() from public, anon;
grant execute on function public.my_turfs() to authenticated;
