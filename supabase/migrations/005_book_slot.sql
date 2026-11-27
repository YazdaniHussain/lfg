-- 005_book_slot.sql
-- book_slot: the ONLY way a host can book a slot.
-- Everything happens inside one transaction, with the slot row locked,
-- so two people can never book the same slot. Safe to re-run.

create or replace function public.book_slot(
  p_slot_id     uuid,
  p_spots       int,
  p_visibility  text,               -- 'open' (strangers can join) or 'locked'
  p_gender_rule text default 'all', -- 'all' | 'men' | 'women'   (used only when open)
  p_skill_level text default 'any'  -- 'any' | 'casual' | 'intermediate' | 'competitive'
)
returns public.bookings
language plpgsql
security definer                  -- runs with the owner's rights, so it can write tables the app can't
set search_path = public, pg_temp -- fixed lookup path: nobody can swap in their own "slots" table
as $$
declare
  v_user_id     uuid := auth.uid(); -- who is calling (from their login token)
  v_profile     record;
  v_slot        record;
  v_cap         int;
  v_normal      int;
  v_extra       int;
  v_amount      int;
  v_gender_rule text;
  v_skill_level text;
  v_booking     public.bookings;
begin
  -- 1. Who is booking?
  if v_user_id is null then
    raise exception 'Please log in to book a slot.';
  end if;

  select role, gender into v_profile
  from public.profiles
  where id = v_user_id;

  if not found or v_profile.role <> 'player' then
    raise exception 'Only player accounts can book slots.';
  end if;

  -- 2. Check the options before touching any rows.
  if p_visibility is null or p_visibility not in ('open', 'locked') then
    raise exception 'Choose OPEN or LOCKED.';
  end if;

  if p_visibility = 'locked' then
    -- Nobody else can join a locked slot, so join rules don't apply.
    v_gender_rule := 'all';
    v_skill_level := 'any';
  else
    v_gender_rule := coalesce(p_gender_rule, 'all');
    v_skill_level := coalesce(p_skill_level, 'any');
    if v_gender_rule not in ('all', 'men', 'women') then
      raise exception 'Invalid "who can join" choice.';
    end if;
    if v_skill_level not in ('any', 'casual', 'intermediate', 'competitive') then
      raise exception 'Invalid skill level.';
    end if;
    -- The host takes spot 1, so the host must fit their own rule.
    if v_gender_rule = 'men' and v_profile.gender <> 'male' then
      raise exception 'A men-only slot must be booked by a man.';
    end if;
    if v_gender_rule = 'women' and v_profile.gender <> 'female' then
      raise exception 'A women-only slot must be booked by a woman.';
    end if;
  end if;

  -- 3. LOCK the slot row. Any other transaction that tries to lock the
  --    same row now WAITS here until we commit or roll back.
  select s.id, s.starts_at, s.host_id, s.booked_count, s.tournament_id,
         t.status, t.max_players, t.price_per_person,
         t.extra_player_price, t.max_extra_players
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = p_slot_id
  for update of s;            -- lock only the slot row, not the turf

  if not found then
    raise exception 'This slot does not exist.';
  end if;

  -- 4. Now that we hold the lock, these checks can't change under us.
  if v_slot.status <> 'active' then
    raise exception 'This turf is not taking bookings right now.';
  end if;
  if v_slot.starts_at <= now() then
    raise exception 'This slot has already started.';
  end if;
  if v_slot.host_id is not null or v_slot.booked_count > 0 then
    raise exception 'Sorry, someone just booked this slot.';
  end if;
  if v_slot.tournament_id is not null then
    raise exception 'This slot is reserved for a tournament.';
  end if;

  v_cap := v_slot.max_players + v_slot.max_extra_players;
  if p_spots is null or p_spots < 1 or p_spots > v_cap then
    raise exception 'You can book between 1 and % spots.', v_cap;
  end if;

  -- 5. Price: spots 1..max_players at the normal price, the rest at the extra price.
  v_normal := least(p_spots, v_slot.max_players);
  v_extra  := p_spots - v_normal;
  v_amount := v_normal * v_slot.price_per_person + v_extra * v_slot.extra_player_price;

  -- 6. Save everything. Booking and paying are one action (payment is simulated).
  insert into public.bookings (slot_id, user_id, spots, amount, role, status, payment_status)
  values (p_slot_id, v_user_id, p_spots, v_amount, 'host', 'confirmed', 'paid')
  returning * into v_booking;

  -- Numbered spots 1..p_spots: the host plays in spot 1, the rest wait for friends.
  insert into public.spots (slot_id, booking_id, spot_no, user_id)
  select p_slot_id, v_booking.id, n, case when n = 1 then v_user_id end
  from generate_series(1, p_spots) as n;

  update public.slots
  set booked_count = p_spots,
      visibility   = p_visibility,
      gender_rule  = v_gender_rule,
      skill_level  = v_skill_level,
      host_id      = v_user_id
  where id = p_slot_id;

  -- Booking takes you off this slot's waitlist (if you were on it).
  delete from public.waitlist where slot_id = p_slot_id and user_id = v_user_id;

  return v_booking; -- the lock is released when the transaction commits
end;
$$;

-- Logged-in users only. (Postgres lets everyone run new functions by default.)
revoke execute on function public.book_slot(uuid, int, text, text, text) from public, anon;
grant execute on function public.book_slot(uuid, int, text, text, text) to authenticated;
