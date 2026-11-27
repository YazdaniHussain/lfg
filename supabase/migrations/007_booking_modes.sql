-- 007_booking_modes.sql  (Step 5b)
-- Two ways to book every slot:
--   individual: each person pays price_per_person for their own spot(s), up to max_players
--   group:      one person pays price_per_hour for the whole turf; any number of people;
--               the host keeps it private, or opens N spots to others (free or a set price)
-- Plus a booking code per booking (like a movie ticket).
-- Safe to re-run.

-- =====================================================================
-- 0. RESET TEST BOOKINGS (made under the old rules)
-- =====================================================================
delete from public.spots;
delete from public.waitlist;
delete from public.bookings;
update public.slots
set booked_count = 0, visibility = null, gender_rule = 'all', skill_level = 'any', host_id = null;

-- =====================================================================
-- 1. TURFS: a group price per hour (the per-person price already exists)
-- =====================================================================
alter table public.turfs add column if not exists price_per_hour int
  check (price_per_hour between 1 and 50000);

-- Demo turfs: realistic hourly prices.
update public.turfs set price_per_hour = 1200 where licence_number = 'DEMO-0001' and price_per_hour is null;
update public.turfs set price_per_hour = 1000 where licence_number = 'DEMO-0002' and price_per_hour is null;
update public.turfs set price_per_hour = 1100 where licence_number = 'DEMO-0003' and price_per_hour is null;
update public.turfs set price_per_hour = 1000 where licence_number = 'DEMO-0004' and price_per_hour is null;
update public.turfs set price_per_hour = 1500 where licence_number = 'DEMO-0005' and price_per_hour is null;
update public.turfs set price_per_hour = 1200 where licence_number = 'DEMO-0006' and price_per_hour is null;
-- Any other turf: about what a full individual game would cost, rounded to Rs 100.
update public.turfs
set price_per_hour = greatest(100, (round(price_per_person * max_players / 100.0) * 100)::int)
where price_per_hour is null;

alter table public.turfs alter column price_per_hour set not null;

-- turfs uses column-level read grants (001), so the new column must be added.
grant select (price_per_hour) on public.turfs to anon, authenticated;

-- (extra_player_price and max_extra_players are no longer used.)

-- =====================================================================
-- 2. SLOTS: how the slot was booked, its headcount limit, and the join price
-- =====================================================================
alter table public.slots add column if not exists mode text
  check (mode in ('individual', 'group'));            -- null = nobody booked yet
alter table public.slots add column if not exists capacity int
  check (capacity >= 1);                              -- most players allowed in this slot
alter table public.slots add column if not exists join_price int
  check (join_price >= 0);                            -- what each joiner pays (0 = free)

-- =====================================================================
-- 3. BOOKINGS: booking code, arrival, no-show; bigger groups allowed
-- =====================================================================
alter table public.bookings add column if not exists code text unique;
alter table public.bookings add column if not exists arrived_at timestamptz;
alter table public.bookings add column if not exists no_show boolean not null default false;
alter table public.bookings alter column code set not null; -- table is empty after the reset

alter table public.bookings drop constraint if exists bookings_spots_check;
alter table public.bookings add constraint bookings_spots_check check (spots between 1 and 100);

-- =====================================================================
-- 4. HELPERS (internal: only the booking functions below use them)
-- =====================================================================

-- A short, hard-to-guess code like LFG-7Q2K9C (6 hex characters = 16.7 million
-- combinations, from gen_random_uuid's secure randomness). Retries on a clash.
create or replace function public.new_booking_code()
returns text
language plpgsql
volatile
set search_path = public, pg_temp
as $$
declare
  v_code text;
begin
  loop
    v_code := 'LFG-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.bookings where code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Adds p_count spot rows using the lowest free spot numbers (1..capacity).
-- The first one is assigned to p_player. Spots are only for counting players.
create or replace function public.add_spots(
  p_slot_id uuid, p_booking_id uuid, p_count int, p_capacity int, p_player uuid
)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_inserted int;
begin
  insert into public.spots (slot_id, booking_id, spot_no, user_id)
  select p_slot_id, p_booking_id, n,
         case when row_number() over (order by n) = 1 then p_player end
  from (
    select n
    from generate_series(1, p_capacity) as n
    where not exists (
      select 1 from public.spots sp
      where sp.slot_id = p_slot_id and sp.spot_no = n and sp.status = 'active'
    )
    order by n
    limit p_count
  ) as free_spots;

  get diagnostics v_inserted = row_count;
  if v_inserted < p_count then
    raise exception 'Sorry, there are not enough spots left.';
  end if;
end;
$$;

revoke execute on function public.new_booking_code() from public, anon, authenticated;
revoke execute on function public.add_spots(uuid, uuid, int, int, uuid) from public, anon, authenticated;

-- =====================================================================
-- 5. BOOK_SLOT: the first booking of a slot (individual or group)
-- =====================================================================
drop function if exists public.book_slot(uuid, int, text, text, text); -- old Step 4 version

create or replace function public.book_slot(
  p_slot_id     uuid,
  p_mode        text,              -- 'individual' or 'group'
  p_players     int,               -- individual: spots you buy; group: people in your group
  p_gender_rule text default 'all',-- who else can join: 'all' | 'men' | 'women'
  p_open_spots  int  default 0,    -- group only: how many others may join (0 = private)
  p_join_price  int  default 0     -- group only: what each joiner pays (0 = free)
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
  v_booking    public.bookings;
begin
  -- Who is booking?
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

  -- Individual slots are always open to others; group slots only if the host opens spots.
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
         t.status, t.max_players, t.price_per_person, t.price_per_hour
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

  if p_mode = 'individual' then
    if p_players is null or p_players < 1 or p_players > v_slot.max_players then
      raise exception 'You can book between 1 and % spots.', v_slot.max_players;
    end if;
    v_amount     := p_players * v_slot.price_per_person;
    v_capacity   := v_slot.max_players;
    v_join_price := v_slot.price_per_person;   -- later individuals pay the same
  else
    if p_players is null or p_players < 1 or p_players > 60 then
      raise exception 'Group size must be between 1 and 60.';
    end if;
    if coalesce(p_open_spots, 0) < 0 or coalesce(p_open_spots, 0) > 40 then
      raise exception 'You can open between 0 and 40 spots to others.';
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
      host_id      = v_user_id
  where id = p_slot_id;

  return v_booking; -- commit releases the lock
end;
$$;

revoke execute on function public.book_slot(uuid, text, int, text, int, int) from public, anon;
grant execute on function public.book_slot(uuid, text, int, text, int, int) to authenticated;

-- =====================================================================
-- 6. JOIN_SLOT: buy spots in an open slot (individual or open group)
-- =====================================================================
create or replace function public.join_slot(p_slot_id uuid, p_spots int default 1)
returns public.bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id    uuid := auth.uid();
  v_profile    record;
  v_slot       record;
  v_spots_left int;
  v_booking    public.bookings;
begin
  if v_user_id is null then
    raise exception 'Please log in to join a game.';
  end if;
  select role, gender into v_profile from public.profiles where id = v_user_id;
  if not found or v_profile.role <> 'player' then
    raise exception 'Only player accounts can join games.';
  end if;
  if p_spots is null or p_spots < 1 then
    raise exception 'Pick at least 1 spot.';
  end if;

  -- LOCK the slot row (same pattern as book_slot).
  select s.id, s.starts_at, s.mode, s.capacity, s.join_price, s.booked_count,
         s.visibility, s.gender_rule, s.host_id, s.tournament_id, t.status
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = p_slot_id
  for update of s;

  if not found then
    raise exception 'This game does not exist.';
  end if;
  if v_slot.status <> 'active' then
    raise exception 'This turf is not taking bookings right now.';
  end if;
  if v_slot.tournament_id is not null then
    raise exception 'This slot is reserved for a tournament.';
  end if;
  if v_slot.mode is null then
    raise exception 'Nobody has booked this slot yet. Book it instead.';
  end if;
  if v_slot.visibility is distinct from 'open' then
    raise exception 'This is a private group booking. Nobody else can join.';
  end if;
  if v_slot.starts_at <= now() then
    raise exception 'This game has already started.';
  end if;
  if v_slot.gender_rule = 'men' and v_profile.gender is distinct from 'male' then
    raise exception 'This game is for men only.';
  end if;
  if v_slot.gender_rule = 'women' and v_profile.gender is distinct from 'female' then
    raise exception 'This game is for women only.';
  end if;
  if v_slot.host_id = v_user_id
     or exists (select 1 from public.bookings b
                where b.slot_id = p_slot_id and b.user_id = v_user_id and b.status = 'confirmed') then
    raise exception 'You are already in this game.';
  end if;

  v_spots_left := v_slot.capacity - v_slot.booked_count;
  if v_spots_left <= 0 then
    raise exception 'Sorry, this game is full.';
  end if;
  if p_spots > v_spots_left then
    raise exception 'Only % % left.', v_spots_left, case when v_spots_left = 1 then 'spot' else 'spots' end;
  end if;

  insert into public.bookings (slot_id, user_id, code, spots, amount, role, status, payment_status)
  values (p_slot_id, v_user_id, public.new_booking_code(), p_spots,
          p_spots * coalesce(v_slot.join_price, 0), 'joiner', 'confirmed', 'paid')
  returning * into v_booking;

  perform public.add_spots(p_slot_id, v_booking.id, p_spots, v_slot.capacity, v_user_id);

  update public.slots set booked_count = booked_count + p_spots where id = p_slot_id;

  return v_booking;
end;
$$;

revoke execute on function public.join_slot(uuid, int) from public, anon;
grant execute on function public.join_slot(uuid, int) to authenticated;
