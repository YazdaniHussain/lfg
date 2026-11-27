-- 018_fair_booking.sql  (Step 15b)
-- Fair booking rules, so a turf owner never earns less than his whole-turf
-- price for a game that blocks the hour:
--   1. Players needed = whole-turf price / price per person, rounded UP
--      (Rs 1200 / Rs 150 = 8; Rs 1200 / Rs 140 = 8.57 -> 9), never more than max players.
--   2. An individual game can be LOCKED (private) only once it has that many players.
--   3. An individual game that hasn't reached that many players 3 hours before
--      start is called off: everyone is refunded and the hour is free again.
--   4. When listing, a full individual game must earn at least the whole-turf price.
-- Safe to re-run.

-- =====================================================================
-- 1. THE NUMBER: players needed for an individual game
-- =====================================================================
create or replace function public.players_needed(p_price_per_hour int, p_price_per_person int, p_max_players int)
returns int
language sql
immutable
as $$
  -- ceil = round UP, so needed x price per person is never below the hourly price.
  select least(p_max_players, ceil(p_price_per_hour::numeric / greatest(p_price_per_person, 1)))::int;
$$;

grant execute on function public.players_needed(int, int, int) to anon, authenticated;

-- How long before the start an individual game must have its players.
create or replace function public.min_players_cutoff()
returns interval
language sql
immutable
as $$ select interval '3 hours'; $$;

grant execute on function public.min_players_cutoff() to anon, authenticated;

-- =====================================================================
-- 2. PRICE CHECK WHEN LISTING (and whenever an owner changes prices)
--    max players x price per person must be at least the whole-turf price.
--    The message starts with [step:3] so the form shows it on the pricing step.
-- =====================================================================
create or replace function public.check_fair_prices()
returns trigger
language plpgsql
as $$
begin
  if new.max_players * new.price_per_person < new.price_per_hour then
    raise exception '[step:3] A full individual game earns Rs % (% players x Rs %), less than your whole-turf price of Rs %. Raise the price per person or max players, or lower the whole-turf price.',
      new.max_players * new.price_per_person, new.max_players, new.price_per_person, new.price_per_hour;
  end if;
  return new;
end;
$$;

-- Demo turfs (no owner) whose hourly price was rounded above a full game:
-- bring them down to the nearest Rs 100 below. Real owners' prices are not touched.
update public.turfs
set price_per_hour = greatest(100, floor(max_players * price_per_person / 100.0)::int * 100)
where owner_id is null
  and max_players * price_per_person < price_per_hour;

drop trigger if exists turfs_fair_prices on public.turfs;
create trigger turfs_fair_prices
  before insert or update of max_players, price_per_person, price_per_hour on public.turfs
  for each row execute function public.check_fair_prices();

-- =====================================================================
-- 3. SLOT RULES (a trigger, so EVERY function that changes a slot obeys them)
--    * A locked individual game that drops below the players needed (someone
--      cancelled) opens up again automatically.
--    * When an individual game reaches the players needed, the host hears
--      "Game on!".
-- =====================================================================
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
    select public.players_needed(t.price_per_hour, t.price_per_person, t.max_players), t.name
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

revoke execute on function public.enforce_individual_slot_rules() from public, anon, authenticated;

drop trigger if exists slots_individual_rules on public.slots;
create trigger slots_individual_rules
  before update on public.slots
  for each row execute function public.enforce_individual_slot_rules();

-- =====================================================================
-- 4. SET_SLOT_LOCK: the host of an individual game locks / reopens it.
--    Lock only with at least the players needed. Reopen any time.
-- =====================================================================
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
  select s.id, s.mode, s.host_id, s.booked_count, s.starts_at,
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

  v_needed := public.players_needed(v_slot.price_per_hour, v_slot.price_per_person, v_slot.max_players);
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

revoke execute on function public.set_slot_lock(uuid, boolean) from public, anon;
grant execute on function public.set_slot_lock(uuid, boolean) to authenticated;

-- =====================================================================
-- 5. BOOK_SLOT: same as 007, plus one rule: an individual game starting in
--    under 3 hours must start with the players needed (there's no time left
--    for others to join).
-- =====================================================================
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
  v_needed     int;
  v_booking    public.bookings;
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
    v_needed := public.players_needed(v_slot.price_per_hour, v_slot.price_per_person, v_slot.max_players);
    if v_slot.starts_at - now() < public.min_players_cutoff() and p_players < v_needed then
      raise exception 'This game starts in under 3 hours, so it needs % players now. Book % spots, or book the whole turf.',
        v_needed, v_needed;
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
-- 6. CALL OFF UNDER-FILLED GAMES (runs every 5 minutes, see section 7)
--    Individual games starting within 3 hours that still don't have the
--    players needed: refund everyone, tell them, free the hour.
-- =====================================================================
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
           public.players_needed(t.price_per_hour, t.price_per_person, t.max_players) as needed
    from public.slots s
    join public.turfs t on t.id = s.turf_id
    where s.mode = 'individual'
      and s.starts_at > now()
      and s.starts_at <= now() + public.min_players_cutoff()
      and s.booked_count < public.players_needed(t.price_per_hour, t.price_per_person, t.max_players)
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

-- Only the scheduler runs this, never the app.
revoke execute on function public.release_underfilled_slots() from public, anon, authenticated;

-- =====================================================================
-- 7. THE SCHEDULER: Supabase's built-in pg_cron runs the check every 5 minutes.
--    (Same name each time, so re-running this file doesn't add a second job.)
-- =====================================================================
create extension if not exists pg_cron;

select cron.schedule(
  'lfg-release-underfilled-games',
  '*/5 * * * *',
  'select public.release_underfilled_slots()'
);
