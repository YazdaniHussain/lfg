-- 063: rules per sport on a turf.
--
-- A turf that offers several sports used to have ONE player limit and ONE
-- price per person for all of them. Now:
--
--  * turf_sports: per turf and sport, how many can play at once and the
--    price per person. The OWNER decides the number (the size of the turf,
--    their own wish): any whole number from 2 to 60 (60 = the app-wide safety
--    limit booking already had). The app only shows the usual numbers as a
--    hint. The whole-turf price per hour stays one number per turf. The
--    fair-price rule holds per sport: max players x price per person >= price
--    per hour.
--  * The FIRST booking of an hour picks the sport (slots.sport). That hour
--    then uses that sport's limit and price; slots.needed keeps its "players
--    needed" so locking and calling off use the right number. A whole-turf
--    group (plus its open spots) must fit the sport's limit too.
--  * Existing turfs: each sport starts with the turf's current numbers,
--    unchanged. Owners adjust them in Edit turf.
--  * turfs.max_players / price_per_person follow along (largest limit /
--    lowest price) for older screens.
--
-- Run this whole file in the Supabase SQL Editor (safe to run again).

-- ---------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------

create table if not exists public.turf_sports (
  turf_id          uuid not null references public.turfs (id) on delete cascade,
  sport            text not null,
  max_players      int  not null,
  price_per_person int  not null check (price_per_person between 1 and 5000),
  primary key (turf_id, sport),
  constraint turf_sports_limit check (max_players between 2 and 60) -- the owner decides; 60 = app-wide safety limit
);
-- (re-running: make sure the limit is 2-60, not an older per-sport one)
alter table public.turf_sports drop constraint if exists turf_sports_limit;
alter table public.turf_sports add constraint turf_sports_limit check (max_players between 2 and 60);
drop function if exists public.sport_max_players(text);

alter table public.turf_sports enable row level security;
revoke all on public.turf_sports from anon, authenticated;
grant select on public.turf_sports to anon, authenticated;
-- Readable wherever the turf itself is (the turfs rules apply inside).
drop policy if exists "turf_sports: read with the turf" on public.turf_sports;
create policy "turf_sports: read with the turf" on public.turf_sports
  for select to anon, authenticated
  using (exists (select 1 from public.turfs t where t.id = turf_id));

-- The hour remembers its sport and how many players it needs.
alter table public.slots add column if not exists sport text;
alter table public.slots add column if not exists needed int;

-- The owner's number can be up to 60 (it was 30 per turf before).
alter table public.turfs drop constraint if exists turfs_max_players_check;
alter table public.turfs add constraint turfs_max_players_check check (max_players between 2 and 60);

-- Listing and editing a turf: the same as before (022, 019), only 2-60 players.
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
     or not (p_sports <@ public.allowed_sports()) then
    raise exception '[step:1] Pick at least one sport.';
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
  if p_length_m is null or p_length_m not between 5 and 200
     or p_width_m is null or p_width_m not between 5 and 200 then
    raise exception '[step:3] Length and width must be between 5 and 200 metres.';
  end if;
  if p_max_players is null or p_max_players not between 2 and 60 then
    raise exception '[step:3] Max players must be between 2 and 60.';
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

create or replace function public.update_turf_details(
  p_turf_id          uuid,
  p_max_players      int,
  p_price_per_person int,
  p_price_per_hour   int,
  p_photo_paths      text[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_path text;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;

  -- Only the owner of this turf. (Lock the row so two saves can't mix.)
  perform 1 from public.turfs where id = p_turf_id and owner_id = auth.uid() for update;
  if not found then
    raise exception 'This is not your turf.';
  end if;

  if p_max_players is null or p_max_players not between 2 and 60 then
    raise exception 'Max players must be between 2 and 60.';
  end if;
  if p_price_per_person is null or p_price_per_person not between 1 and 5000 then
    raise exception 'Price per person must be between Rs 1 and Rs 5,000.';
  end if;
  if p_price_per_hour is null or p_price_per_hour not between 1 and 50000 then
    raise exception 'Price per hour must be between Rs 1 and Rs 50,000.';
  end if;

  -- 1 to 3 photos, each a real file in YOUR turfs folder of the media bucket.
  if p_photo_paths is null or cardinality(p_photo_paths) not between 1 and 3 then
    raise exception 'Keep 1 to 3 photos of the turf.';
  end if;
  foreach v_path in array p_photo_paths loop
    if v_path !~ ('^' || auth.uid()::text || '/turfs/[0-9a-f-]{36}\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = v_path) then
      raise exception 'A photo upload didn''t finish. Please add it again.';
    end if;
  end loop;

  -- The fair-price trigger (018) refuses prices where a full individual game
  -- earns less than the whole-turf price.
  update public.turfs
  set max_players      = p_max_players,
      price_per_person = p_price_per_person,
      price_per_hour   = p_price_per_hour,
      photo_paths      = p_photo_paths
  where id = p_turf_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Existing turfs: one row per sport, with the turf's current numbers
-- ---------------------------------------------------------------------
insert into public.turf_sports (turf_id, sport, max_players, price_per_person)
select t.id, sp,
       least(greatest(t.max_players, 2), 60),
       t.price_per_person
from public.turfs t, unnest(t.sports) sp
on conflict (turf_id, sport) do nothing;

-- ---------------------------------------------------------------------
-- 3. Owners set the rules (listing and Edit turf)
--    p_rules = [{ "sport": "badminton", "max_players": 4, "price_per_person": 300 }, ...]
--    one per sport of the turf. p_price_per_hour: the whole-turf price to
--    check against (the new one when it's being changed in the same save).
-- ---------------------------------------------------------------------
create or replace function public.set_turf_sports(p_turf_id uuid, p_rules jsonb, p_price_per_hour int default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_turf  public.turfs%rowtype;
  v_rule  jsonb;
  v_sport text;
  v_max   int;
  v_pp    int;
  v_hour  int;
begin
  select * into v_turf from public.turfs where id = p_turf_id for update;
  if not found or v_turf.owner_id is distinct from auth.uid() then
    raise exception 'This isn''t your turf.';
  end if;
  v_hour := coalesce(p_price_per_hour, v_turf.price_per_hour);
  if jsonb_typeof(p_rules) <> 'array' or jsonb_array_length(p_rules) <> cardinality(v_turf.sports) then
    raise exception 'Set the players and price for each sport.';
  end if;

  for v_rule in select * from jsonb_array_elements(p_rules) loop
    v_sport := v_rule ->> 'sport';
    v_max := (v_rule ->> 'max_players')::int;
    v_pp := (v_rule ->> 'price_per_person')::int;
    if not (v_sport = any (v_turf.sports)) then
      raise exception 'This turf doesn''t offer %.', v_sport;
    end if;
    if v_max is null or v_max < 2 or v_max > 60 then
      raise exception 'Players for %: 2 to 60.', v_sport;
    end if;
    if v_pp is null or v_pp not between 1 and 5000 then
      raise exception 'Price per person for %: Rs 1 to Rs 5000.', v_sport;
    end if;
    if v_max * v_pp < v_hour then
      raise exception '% x Rs % = Rs % for %, less than the whole-turf price (Rs %). Raise the price per person or the players.',
        v_max, v_pp, v_max * v_pp, v_sport, v_hour;
    end if;
    insert into public.turf_sports (turf_id, sport, max_players, price_per_person)
    values (p_turf_id, v_sport, v_max, v_pp)
    on conflict (turf_id, sport) do update set max_players = excluded.max_players, price_per_person = excluded.price_per_person;
  end loop;

  -- older screens read the turf's own numbers: the largest limit, the lowest price
  -- (largest x lowest always passes the fair-price rule when every sport does)
  update public.turfs t
  set max_players = r.mx, price_per_person = r.mn
  from (select max(max_players) as mx, min(price_per_person) as mn from public.turf_sports where turf_id = p_turf_id) r
  where t.id = p_turf_id;
end;
$$;
revoke execute on function public.set_turf_sports(uuid, jsonb, int) from public, anon;
grant execute on function public.set_turf_sports(uuid, jsonb, int) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Fair-booking rules read the hour's own "needed" (same as 018 otherwise)
-- ---------------------------------------------------------------------
create or replace function public.enforce_individual_slot_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_needed int;
  v_name   text;
begin
  if new.mode = 'individual' then
    select coalesce(new.needed, public.players_needed(t.price_per_hour, t.price_per_person, t.max_players)), t.name
    into v_needed, v_name
    from public.turfs t where t.id = new.turf_id;

    if new.visibility = 'locked' and new.booked_count < v_needed then
      new.visibility := 'open';
    end if;

    if old.mode = 'individual' and old.booked_count < v_needed and new.booked_count >= v_needed then
      perform public.notify(
        new.host_id, 'game_on', 'Game on!',
        v_needed || ' players reached at ' || v_name || ', ' || public.ist_label(new.starts_at)
          || '. Your game is confirmed. You can lock it now if you want it private.',
        '/my-games'
      );
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.set_slot_lock(p_slot_id uuid, p_locked boolean)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot   record;
  v_needed int;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;

  -- Same row lock as booking / joining: a join and a lock can't interleave.
  select s.id, s.mode, s.host_id, s.booked_count, s.starts_at, s.needed,
         t.price_per_hour, t.price_per_person, t.max_players
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = p_slot_id
  for update of s;

  if not found or v_slot.host_id is distinct from auth.uid() then
    raise exception 'Only the person who started this game can lock it.';
  end if;
  if v_slot.mode is distinct from 'individual' then
    raise exception 'Only individual games can be locked here.';
  end if;
  if v_slot.starts_at <= now() then
    raise exception 'This game has already started.';
  end if;

  v_needed := coalesce(v_slot.needed, public.players_needed(v_slot.price_per_hour, v_slot.price_per_person, v_slot.max_players));
  if p_locked and v_slot.booked_count < v_needed then
    raise exception 'You need % players to lock this game (you have %). Or book the whole turf.',
      v_needed, v_slot.booked_count;
  end if;

  update public.slots
  set visibility = case when p_locked then 'locked' else 'open' end
  where id = p_slot_id;

  return case when p_locked then 'locked' else 'open' end;
end;
$$;

create or replace function public.release_underfilled_slots()
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot    record;
  v_booking record;
  v_when    text;
  v_count   int := 0;
begin
  for v_slot in
    select s.id, s.starts_at, s.booked_count, t.name as turf_name, t.owner_id,
           coalesce(s.needed, public.players_needed(t.price_per_hour, t.price_per_person, t.max_players)) as needed
    from public.slots s
    join public.turfs t on t.id = s.turf_id
    where s.mode = 'individual'
      and s.starts_at > now()
      and s.starts_at <= now() + public.min_players_cutoff()
      and s.booked_count < coalesce(s.needed, public.players_needed(t.price_per_hour, t.price_per_person, t.max_players))
    for update of s skip locked  -- a slot someone is booking right now is checked next run
  loop
    v_when := public.ist_label(v_slot.starts_at);

    for v_booking in
      select b.id, b.user_id, b.amount from public.bookings b
      where b.slot_id = v_slot.id and b.status = 'confirmed'
    loop
      perform public.notify(
        v_booking.user_id, 'game_called_off', 'Game called off',
        'Not enough players for ' || v_slot.turf_name || ', ' || v_when || ' (needed ' || v_slot.needed
          || ', had ' || v_slot.booked_count || '). Your Rs ' || v_booking.amount || ' has been refunded.',
        '/my-games'
      );
    end loop;

    -- Friends who joined with a code are told by the trigger from 011.
    update public.bookings set status = 'cancelled', payment_status = 'refunded'
    where slot_id = v_slot.id and status = 'confirmed';
    update public.spots set status = 'cancelled'
    where slot_id = v_slot.id and status = 'active';
    update public.slots
    set mode = null, capacity = null, join_price = null, booked_count = 0,
        visibility = null, gender_rule = 'all', host_id = null
    where id = v_slot.id;

    perform public.notify(
      v_slot.owner_id, 'game_called_off', 'Hour freed at ' || v_slot.turf_name,
      'The individual game at ' || v_when || ' had ' || v_slot.booked_count || ' of ' || v_slot.needed
        || ' players, so it was called off and refunded. The hour is open for bookings again.',
      '/bookings'
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Booking picks the sport (same as before otherwise; app can't call these directly, 045)
-- ---------------------------------------------------------------------
drop function if exists public.book_slots(uuid[], int, text, int, int);
drop function if exists public.book_slots(uuid[], int, text, int, int, text);
drop function if exists public.book_slot(uuid, text, int, text, int, int);
drop function if exists public.book_slot(uuid, text, int, text, int, int, text);

create function public.book_slot(
  p_slot_id     uuid,
  p_mode        text,              -- 'individual' or 'group'
  p_players     int,               -- individual: spots you buy; group: people in your group
  p_gender_rule text default 'all',-- who else can join: 'all' | 'men' | 'women'
  p_open_spots  int  default 0,    -- group only: how many others may join (0 = private)
  p_join_price  int  default 0,    -- group only: what each joiner pays (0 = free)
  p_sport       text default null  -- 063: which sport this hour is for (null = the turf's first)
)
returns public.bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id    uuid := auth.uid();
  v_profile    record;
  v_slot       record;
  v_is_open    boolean;
  v_rule       text;
  v_capacity   int;
  v_join_price int;
  v_amount     int;
  v_needed     int;
  v_booking    public.bookings;
  v_sport      text;
  v_max        int;   -- most players at once for this sport here
  v_per_person int;   -- this sport's price per person
begin
  if v_user_id is null then
    raise exception 'Please log in to book a slot.';
  end if;
  select role, gender into v_profile from public.profiles where id = v_user_id;
  if not found or v_profile.role <> 'player' then
    raise exception 'Only player accounts can book slots.';
  end if;

  if p_mode is null or p_mode not in ('individual', 'group') then
    raise exception 'Choose "Book a spot" or "Book whole turf".';
  end if;

  -- Individual slots start open (the host can lock later with set_slot_lock);
  -- group slots only if the host opens spots.
  v_is_open := p_mode = 'individual' or coalesce(p_open_spots, 0) > 0;

  v_rule := case when v_is_open then coalesce(p_gender_rule, 'all') else 'all' end;
  if v_rule not in ('all', 'men', 'women') then
    raise exception 'Invalid "who can join" choice.';
  end if;
  if v_rule = 'men' and v_profile.gender is distinct from 'male' then
    raise exception 'Men-only games are created by men players.';
  end if;
  if v_rule = 'women' and v_profile.gender is distinct from 'female' then
    raise exception 'Women-only games are created by women players.';
  end if;

  -- LOCK the slot row; a second booker waits here until we finish.
  select s.id, s.starts_at, s.mode, s.booked_count, s.tournament_id,
         t.id as turf_id, t.sports, t.status, t.max_players, t.price_per_person, t.price_per_hour
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = p_slot_id
  for update of s;

  if not found then
    raise exception 'This slot does not exist.';
  end if;
  if v_slot.status <> 'active' then
    raise exception 'This turf is not taking bookings right now.';
  end if;
  if v_slot.starts_at <= now() then
    raise exception 'This slot has already started.';
  end if;
  if v_slot.tournament_id is not null then
    raise exception 'This slot is reserved for a tournament.';
  end if;
  if v_slot.mode is not null or v_slot.booked_count > 0 then
    raise exception 'Sorry, someone just booked this slot.';
  end if;

  -- 063: the sport for this hour, and its own limit and price.
  v_sport := coalesce(p_sport, v_slot.sports[1]);
  if not (v_sport = any (v_slot.sports)) then
    raise exception 'This turf doesn''t offer that sport.';
  end if;
  select r.max_players, r.price_per_person into v_max, v_per_person
  from public.turf_sports r where r.turf_id = v_slot.turf_id and r.sport = v_sport;
  if not found then -- (no rule saved yet: the turf's own numbers)
    v_max := v_slot.max_players;
    v_per_person := v_slot.price_per_person;
  end if;

  if p_mode = 'individual' then
    if p_players is null or p_players < 1 or p_players > v_max then
      raise exception 'You can book between 1 and % spots for %.', v_max, v_sport;
    end if;
    v_needed := public.players_needed(v_slot.price_per_hour, v_per_person, v_max);
    if v_slot.starts_at - now() < public.min_players_cutoff() and p_players < v_needed then
      raise exception 'This game starts in under 3 hours, so it needs % players now. Book % spots, or book the whole turf.',
        v_needed, v_needed;
    end if;
    v_amount     := p_players * v_per_person;
    v_capacity   := v_max;
    v_join_price := v_per_person;   -- later individuals pay the same
  else
    -- 063: everyone on the court at once (your group + open spots) fits this sport's limit
    if p_players is null or p_players < 1 or p_players > v_max then
      raise exception 'At most % players can play % here at once.', v_max, v_sport;
    end if;
    if coalesce(p_open_spots, 0) < 0 or p_players + coalesce(p_open_spots, 0) > v_max then
      raise exception 'Your group plus open spots can be at most % for %.', v_max, v_sport;
    end if;
    if v_is_open and (p_join_price is null or p_join_price < 0 or p_join_price > 5000) then
      raise exception 'Join price must be between Rs 0 and Rs 5000.';
    end if;
    v_amount     := v_slot.price_per_hour;     -- the whole turf, any number of people
    v_capacity   := p_players + coalesce(p_open_spots, 0);
    v_join_price := case when v_is_open then p_join_price end;
  end if;

  insert into public.bookings (slot_id, user_id, code, spots, amount, role, status, payment_status)
  values (p_slot_id, v_user_id, public.new_booking_code(), p_players, v_amount, 'host', 'confirmed', 'paid')
  returning * into v_booking;

  perform public.add_spots(p_slot_id, v_booking.id, p_players, v_capacity, v_user_id);

  update public.slots
  set mode         = p_mode,
      capacity     = v_capacity,
      join_price   = v_join_price,
      booked_count = p_players,
      visibility   = case when v_is_open then 'open' else 'locked' end,
      gender_rule  = v_rule,
      host_id      = v_user_id,
      sport        = v_sport,
      needed       = case when p_mode = 'individual' then v_needed end
  where id = p_slot_id;

  return v_booking; -- commit releases the lock
end;
$$;
revoke execute on function public.book_slot(uuid, text, int, text, int, int, text) from public, anon, authenticated;

create function public.book_slots(
  p_slot_ids    uuid[],          -- the hours, any order (sorted below)
  p_players     int,             -- people in your group
  p_gender_rule text default 'all',
  p_open_spots  int  default 0,  -- 0 = private
  p_join_price  int  default 0,
  p_sport       text default null  -- 063
)
returns setof public.bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot     record;
  v_prev_end timestamptz;  -- end of the previous hour (null before the first)
  v_turf     uuid;
  v_count    int := 0;
begin
  if p_slot_ids is null or cardinality(p_slot_ids) not between 1 and 3 then
    raise exception 'You can book 1 to 3 hours in a row.';
  end if;

  -- The hours must be one turf, back to back. Going through them in time
  -- order also means two people booking overlapping hours lock rows in the
  -- same order, so they can't deadlock.
  for v_slot in
    select s.id, s.turf_id, s.starts_at, s.ends_at
    from public.slots s
    where s.id = any (p_slot_ids)
    order by s.starts_at
  loop
    -- (Plain variables, not a record: Postgres reads every part of an "and",
    -- so a record field would be read before the record has a value.)
    if v_prev_end is not null and (v_slot.turf_id <> v_turf or v_slot.starts_at <> v_prev_end) then
      raise exception 'Pick hours back to back at one turf.';
    end if;
    v_turf := v_slot.turf_id;
    v_prev_end := v_slot.ends_at;
    v_count := v_count + 1;

    -- book_slot locks this hour, checks it's free and books it. If it raises
    -- an error (e.g. someone just booked it), the WHOLE transaction rolls
    -- back, so the earlier hours are not booked either.
    return query
    select * from public.book_slot(v_slot.id, 'group', p_players, p_gender_rule, p_open_spots, p_join_price, p_sport);
  end loop;

  if v_count <> cardinality(p_slot_ids) then
    raise exception 'One of those hours doesn''t exist.';
  end if;
end;
$$;
revoke execute on function public.book_slots(uuid[], int, text, int, int, text) from public, anon, authenticated;

create or replace function public.run_purpose(p_purpose text, p_params jsonb, out amount int, out booking_ids uuid[], out entry_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_b public.bookings;
  v_e public.tournament_entries;
begin
  if p_purpose = 'book_slot' then
    v_b := public.book_slot(
      (p_params ->> 'slot_id')::uuid, p_params ->> 'mode', (p_params ->> 'players')::int,
      coalesce(p_params ->> 'gender_rule', 'all'), coalesce((p_params ->> 'open_spots')::int, 0),
      coalesce((p_params ->> 'join_price')::int, 0), p_params ->> 'sport');
    amount := v_b.amount;
    booking_ids := array[v_b.id];
  elsif p_purpose = 'book_slots' then
    select coalesce(sum(b.amount), 0)::int, array_agg(b.id) into amount, booking_ids
    from public.book_slots(
      array(select jsonb_array_elements_text(p_params -> 'slot_ids')::uuid), (p_params ->> 'players')::int,
      coalesce(p_params ->> 'gender_rule', 'all'), coalesce((p_params ->> 'open_spots')::int, 0),
      coalesce((p_params ->> 'join_price')::int, 0), p_params ->> 'sport') b;
  elsif p_purpose = 'join_slot' then
    v_b := public.join_slot((p_params ->> 'slot_id')::uuid, coalesce((p_params ->> 'spots')::int, 1));
    amount := v_b.amount;
    booking_ids := array[v_b.id];
  elsif p_purpose = 'register_tournament' then
    v_e := public.register_tournament((p_params ->> 'tournament_id')::uuid, p_params ->> 'team_name', (p_params ->> 'players')::int);
    amount := v_e.amount;
    entry_id := v_e.id;
  elsif p_purpose = 'lock_huddle' then
    select * into v_b from public.bookings where id = public.lock_huddle((p_params ->> 'huddle_id')::uuid);
    amount := v_b.amount;
    booking_ids := array[v_b.id];
  else
    raise exception 'Unknown payment.';
  end if;
end;
$$;
revoke execute on function public.run_purpose(text, jsonb) from public, anon, authenticated;
