-- 006_join_slot.sql
-- 1) Gender rules enforced by the database (row level security on slots).
-- 2) join_slot: the ONLY way to join an OPEN slot, using the same row lock as book_slot.
-- Safe to re-run.

-- =====================================================================
-- 1. GENDER RULES ON SLOTS
-- =====================================================================

-- The caller's gender, or null when logged out / not a player.
-- SECURITY DEFINER because logged-out users (anon) have no access to
-- profiles at all; this returns only the caller's own gender, nothing else.
create or replace function public.current_user_gender()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select gender from public.profiles where id = auth.uid();
$$;

revoke execute on function public.current_user_gender() from public;
grant execute on function public.current_user_gender() to anon, authenticated;

-- Replace the Step 1 policy. A slot is visible when its turf is visible AND:
--   it's for everyone, or it's men-only and you're male, or women-only and you're female,
--   or you're its host, or you own the turf.
-- Realtime uses this same policy, so hidden slots are never broadcast to you either.
drop policy if exists "slots: read if turf visible" on public.slots;
drop policy if exists "slots: read if turf visible and gender fits" on public.slots;
create policy "slots: read if turf visible and gender fits" on public.slots
  for select to anon, authenticated
  using (
    exists (select 1 from public.turfs t where t.id = slots.turf_id)
    and (
      gender_rule = 'all'
      or (gender_rule = 'men'   and public.current_user_gender() = 'male')
      or (gender_rule = 'women' and public.current_user_gender() = 'female')
      or host_id = (select auth.uid())
      or exists (
        select 1 from public.turfs t
        where t.id = slots.turf_id and t.owner_id = (select auth.uid())
      )
    )
  );

-- =====================================================================
-- 2. JOIN_SLOT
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
  v_cap        int;
  v_spots_left int;
  v_numbers    int[]; -- the spot numbers this joiner gets, e.g. {8,9,10}
  v_amount     int;
  v_booking    public.bookings;
begin
  -- 1. Who is joining?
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

  -- 2. LOCK the slot row (same pattern as book_slot). A second joiner waits here.
  select s.id, s.starts_at, s.booked_count, s.visibility, s.gender_rule, s.host_id,
         s.tournament_id, t.status, t.max_players, t.price_per_person,
         t.extra_player_price, t.max_extra_players
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = p_slot_id
  for update of s;

  if not found then
    raise exception 'This game does not exist.';
  end if;

  -- 3. Checks, all made while holding the lock.
  if v_slot.status <> 'active' then
    raise exception 'This turf is not taking bookings right now.';
  end if;
  if v_slot.tournament_id is not null then
    raise exception 'This slot is reserved for a tournament.';
  end if;
  if v_slot.visibility is distinct from 'open' then
    raise exception 'This game is not open for joining.';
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
                where b.slot_id = p_slot_id and b.user_id = v_user_id and b.status = 'confirmed')
     or exists (select 1 from public.spots sp
                where sp.slot_id = p_slot_id and sp.user_id = v_user_id and sp.status = 'active') then
    raise exception 'You are already in this game.';
  end if;

  v_cap := v_slot.max_players + v_slot.max_extra_players;
  v_spots_left := v_cap - v_slot.booked_count;
  if v_spots_left <= 0 then
    raise exception 'Sorry, this game is full.';
  end if;
  if v_slot.booked_count + p_spots > v_cap then
    raise exception 'Only % % left.', v_spots_left, case when v_spots_left = 1 then 'spot' else 'spots' end;
  end if;

  -- 4. The lowest free spot numbers (normally booked_count+1 onwards; later
  --    steps may leave gaps when someone cancels, and those get reused first).
  select array_agg(n order by n) into v_numbers
  from (
    select n
    from generate_series(1, v_cap) as n
    where not exists (
      select 1 from public.spots sp
      where sp.slot_id = p_slot_id and sp.spot_no = n and sp.status = 'active'
    )
    order by n
    limit p_spots
  ) as free_spots;

  if coalesce(array_length(v_numbers, 1), 0) < p_spots then
    raise exception 'Sorry, this game is full.';
  end if;

  -- 5. Price each spot by its number: 1..max_players normal, the rest extra.
  select sum(case when n <= v_slot.max_players
                  then v_slot.price_per_person
                  else v_slot.extra_player_price end)
  into v_amount
  from unnest(v_numbers) as n;

  -- 6. Save (one transaction: booking + spots + count, or nothing at all).
  insert into public.bookings (slot_id, user_id, spots, amount, role, status, payment_status)
  values (p_slot_id, v_user_id, p_spots, v_amount, 'joiner', 'confirmed', 'paid')
  returning * into v_booking;

  -- The joiner plays in the first of their spots; the others are for friends.
  insert into public.spots (slot_id, booking_id, spot_no, user_id)
  select p_slot_id, v_booking.id, n, case when n = v_numbers[1] then v_user_id end
  from unnest(v_numbers) as n;

  update public.slots
  set booked_count = booked_count + p_spots
  where id = p_slot_id;

  delete from public.waitlist where slot_id = p_slot_id and user_id = v_user_id;

  return v_booking; -- commit releases the lock
end;
$$;

revoke execute on function public.join_slot(uuid, int) from public, anon;
grant execute on function public.join_slot(uuid, int) to authenticated;
