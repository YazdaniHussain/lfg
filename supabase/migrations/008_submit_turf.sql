-- 008_submit_turf.sql  (Step 8)
-- Owners list turfs that go live instantly after automatic checks (no manual
-- approval), players can report fake turfs, owners manage their licence file.
-- Safe to re-run.

-- PIN code was dropped from the listing form (CLAUDE.md), so it's optional now.
alter table public.turfs alter column pincode drop not null;

-- =====================================================================
-- 1. HELPER: distance in metres between two points (haversine)
-- =====================================================================
create or replace function public.distance_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8
language sql
immutable
set search_path = public, pg_temp
as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

-- =====================================================================
-- 2. SUBMIT_TURF: every automatic check, then the turf goes live
-- Error messages start with [step:N] so the app can show them on the form
-- step that needs fixing (1 Basics, 2 Location, 3 Size & pricing, 4 Documents).
-- =====================================================================
create or replace function public.submit_turf(
  p_name             text,
  p_sports           text[],
  p_is_outdoor       boolean,
  p_address          text,
  p_lat              float8,
  p_lng              float8,
  p_length_m         numeric,
  p_width_m          numeric,
  p_max_players      int,
  p_price_per_person int,
  p_price_per_hour   int,
  p_open_hour        int,
  p_close_hour       int,
  p_licence_number   text,
  p_licence_path     text,
  p_photo_paths      text[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner_id  uuid := auth.uid();
  v_licence   text := upper(trim(coalesce(p_licence_number, '')));
  v_photo     text;
  v_nearby    text;
  v_turf_id   uuid;
begin
  -- Who: owners only.
  if v_owner_id is null then
    raise exception 'Please log in.';
  end if;
  if not exists (select 1 from public.profiles where id = v_owner_id and role = 'owner') then
    raise exception 'Only turf owner accounts can list turfs.';
  end if;

  -- One submission at a time (across all owners), so two people listing the
  -- same licence or the same spot at the same moment can't both pass the
  -- "unique" and "30 m" checks. Released automatically at commit.
  perform pg_advisory_xact_lock(hashtext('submit_turf'));

  -- Limit: at most 5 turfs per owner.
  if (select count(*) from public.turfs where owner_id = v_owner_id) >= 5 then
    raise exception '[step:1] You can list at most 5 turfs.';
  end if;

  -- Step 1: basics.
  if char_length(trim(coalesce(p_name, ''))) not between 3 and 60 then
    raise exception '[step:1] Turf name must be 3 to 60 characters.';
  end if;
  if p_sports is null or cardinality(p_sports) = 0
     or not (p_sports <@ array['cricket', 'football']) then
    raise exception '[step:1] Pick at least one sport (cricket and/or football).';
  end if;
  if p_is_outdoor is null then
    raise exception '[step:1] Choose indoor or outdoor.';
  end if;
  if char_length(trim(coalesce(p_address, ''))) not between 10 and 200 then
    raise exception '[step:1] Enter the full address (10 to 200 characters).';
  end if;

  -- Step 2: location, and no other active turf within 30 m (duplicate/fake listing).
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception '[step:2] Place the pin on your turf''s exact location.';
  end if;
  select t.name into v_nearby
  from public.turfs t
  where t.status = 'active'
    and public.distance_m(t.lat, t.lng, p_lat, p_lng) < 30
  limit 1;
  if v_nearby is not null then
    raise exception '[step:2] Another turf ("%") is already listed within 30 m of this pin.', v_nearby;
  end if;

  -- Step 3: size, pricing, hours.
  if p_length_m is null or p_length_m not between 10 and 200
     or p_width_m is null or p_width_m not between 10 and 200 then
    raise exception '[step:3] Length and width must be between 10 and 200 metres.';
  end if;
  if p_max_players is null or p_max_players not between 2 and 30 then
    raise exception '[step:3] Max players must be between 2 and 30.';
  end if;
  if p_price_per_person is null or p_price_per_person not between 1 and 5000 then
    raise exception '[step:3] Price per person must be between Rs 1 and Rs 5,000.';
  end if;
  if p_price_per_hour is null or p_price_per_hour not between 1 and 50000 then
    raise exception '[step:3] Price per hour must be between Rs 1 and Rs 50,000.';
  end if;
  if p_open_hour is null or p_close_hour is null
     or p_open_hour not between 0 and 23 or p_close_hour not between 1 and 24
     or p_close_hour <= p_open_hour then
    raise exception '[step:3] Closing time must be after opening time.';
  end if;

  -- Step 4: licence number (unique), licence file, photos.
  if v_licence !~ '^[A-Z0-9/ -]{5,30}$' then
    raise exception '[step:4] Licence number must be 5 to 30 letters, numbers, "/", "-" or spaces.';
  end if;
  if exists (select 1 from public.turfs where upper(trim(licence_number)) = v_licence) then
    raise exception '[step:4] This licence number is already used by another turf.';
  end if;

  -- The licence file must be in YOUR folder of the private bucket and really exist.
  if p_licence_path is null
     or p_licence_path !~ ('^' || v_owner_id::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$') then
    raise exception '[step:4] Upload your trade licence (photo or PDF).';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'licences' and name = p_licence_path) then
    raise exception '[step:4] The licence upload didn''t finish. Please upload it again.';
  end if;

  -- 1 to 3 photos, each in your own folder of the media bucket.
  if p_photo_paths is null or cardinality(p_photo_paths) not between 1 and 3 then
    raise exception '[step:4] Add 1 to 3 photos of the turf.';
  end if;
  foreach v_photo in array p_photo_paths loop
    if split_part(v_photo, '/', 1) <> v_owner_id::text
       or not exists (select 1 from storage.objects where bucket_id = 'media' and name = v_photo) then
      raise exception '[step:4] A photo upload didn''t finish. Please add it again.';
    end if;
  end loop;

  -- All checks passed: live immediately.
  insert into public.turfs (
    owner_id, name, sports, is_outdoor, address, lat, lng, length_m, width_m,
    max_players, price_per_person, price_per_hour, extra_player_price, max_extra_players,
    open_hour, close_hour, licence_number, licence_path, photo_paths, status
  ) values (
    v_owner_id, trim(p_name), p_sports, p_is_outdoor, trim(p_address), p_lat, p_lng,
    p_length_m, p_width_m, p_max_players, p_price_per_person, p_price_per_hour, 0, 0,
    p_open_hour, p_close_hour, v_licence, p_licence_path, p_photo_paths, 'active'
  )
  returning id into v_turf_id;

  -- Bookable straight away: hourly slots for the next 14 days.
  perform public.create_slots_for_turf(v_turf_id, 14);

  return v_turf_id;
end;
$$;

revoke execute on function public.submit_turf(text, text[], boolean, text, float8, float8, numeric, numeric, int, int, int, int, int, text, text, text[]) from public, anon;
grant execute on function public.submit_turf(text, text[], boolean, text, float8, float8, numeric, numeric, int, int, int, int, int, text, text, text[]) to authenticated;

-- =====================================================================
-- 3. MY_TURFS: an owner's own turfs, including fields players never see
-- (hidden reason, masked licence number). The licence number itself never
-- leaves the database; only its last 4 characters.
-- =====================================================================
create or replace function public.my_turfs()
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
         t.licence_path, t.doc_check_status, t.photo_paths, t.created_at
  from public.turfs t
  where t.owner_id = auth.uid()
  order by t.created_at desc;
$$;

revoke execute on function public.my_turfs() from public, anon;
grant execute on function public.my_turfs() to authenticated;

-- =====================================================================
-- 4. CLEAR_MY_LICENCE: after the app deletes the licence file from Storage
-- ("Delete my documents"), forget the path and any document-check result.
-- =====================================================================
create or replace function public.clear_my_licence(p_turf_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.turfs
  set licence_path = null, doc_check_status = null, doc_check_notes = null
  where id = p_turf_id and owner_id = auth.uid();

  if not found then
    raise exception 'You can only change your own turfs.';
  end if;
end;
$$;

revoke execute on function public.clear_my_licence(uuid) from public, anon;
grant execute on function public.clear_my_licence(uuid) to authenticated;

-- =====================================================================
-- 5. REPORT_TURF: once per player; 3 reports hide the turf automatically
-- =====================================================================
create or replace function public.report_turf(p_turf_id uuid, p_reason text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_status  text;
  v_reports int;
begin
  if v_user_id is null then
    raise exception 'Please log in to report a turf.';
  end if;
  if not exists (select 1 from public.profiles where id = v_user_id and role = 'player') then
    raise exception 'Only player accounts can report turfs.';
  end if;
  if p_reason is null or p_reason not in ('fake', 'wrong_location', 'closed', 'other') then
    raise exception 'Pick a reason.';
  end if;

  -- Lock the turf row so two reports at the same moment are counted correctly.
  select status into v_status from public.turfs where id = p_turf_id for update;
  if not found then
    raise exception 'This turf does not exist.';
  end if;

  begin
    insert into public.turf_reports (turf_id, user_id, reason) values (p_turf_id, v_user_id, p_reason);
  exception when unique_violation then
    raise exception 'You have already reported this turf.';
  end;

  select count(*) into v_reports from public.turf_reports where turf_id = p_turf_id;

  if v_reports >= 3 and v_status = 'active' then
    update public.turfs
    set status = 'hidden',
        hidden_reason = 'Hidden automatically after 3 reports from different players.'
    where id = p_turf_id;
    return 'hidden';
  end if;
  return 'reported';
end;
$$;

revoke execute on function public.report_turf(uuid, text) from public, anon;
grant execute on function public.report_turf(uuid, text) to authenticated;
