-- 010_passes_cancel.sql  (Step 10)
-- Cancelling bookings, the owner's bookings list, "Arrived" at the gate and
-- "No-show" after the game. Every write locks the row it changes and sends
-- notifications. Safe to re-run.

-- =====================================================================
-- 1. CANCEL_BOOKING: payer only, until 2 hours before the game
--    - A joiner (or an individual-spot booker) cancels just their booking:
--      refunded, spots freed. If that empties an individual slot, it resets.
--    - The host of a WHOLE-TURF (group) booking cancels the whole game:
--      every booking refunded, everyone notified, slot back to Available.
-- =====================================================================
create or replace function public.cancel_booking(p_booking_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id  uuid := auth.uid();
  v_booking  public.bookings;
  v_slot     record;
  v_other    record;
  v_when     text;
begin
  if v_user_id is null then
    raise exception 'Please log in.';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id;
  if not found or v_booking.user_id <> v_user_id then
    raise exception 'You can only cancel your own bookings.';
  end if;

  -- LOCK the slot first (same lock as booking/joining), so a cancel and a
  -- join can never interleave and leave booked_count wrong.
  select s.id, s.starts_at, s.mode, s.host_id, s.booked_count,
         t.name as turf_name, t.owner_id
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = v_booking.slot_id
  for update of s;

  -- Re-read the booking now that we hold the lock (it may have just changed).
  select * into v_booking from public.bookings where id = p_booking_id;
  if v_booking.status <> 'confirmed' then
    raise exception 'This booking is already cancelled.';
  end if;
  if v_slot.starts_at - now() < interval '2 hours' then
    raise exception 'Bookings can only be cancelled up to 2 hours before the game.';
  end if;

  v_when := public.ist_label(v_slot.starts_at);

  if v_booking.role = 'host' and v_slot.mode = 'group' then
    -- Whole-turf host: cancel the entire game.
    for v_other in
      select b.id, b.user_id from public.bookings b
      where b.slot_id = v_slot.id and b.status = 'confirmed' and b.user_id <> v_user_id
    loop
      perform public.notify(
        v_other.user_id, 'game_cancelled', 'Game cancelled',
        'The host cancelled ' || v_slot.turf_name || ', ' || v_when || '. You have been refunded.',
        '/my-games'
      );
    end loop;

    update public.bookings set status = 'cancelled', payment_status = 'refunded'
    where slot_id = v_slot.id and status = 'confirmed';
    update public.spots set status = 'cancelled'
    where slot_id = v_slot.id and status = 'active';
    update public.slots
    set mode = null, capacity = null, join_price = null, booked_count = 0,
        visibility = null, gender_rule = 'all', host_id = null
    where id = v_slot.id;

    perform public.notify(
      v_slot.owner_id, 'booking_cancelled', 'Game cancelled at ' || v_slot.turf_name,
      'Whole-turf booking for ' || v_when || ' was cancelled (code ' || v_booking.code || ').',
      '/bookings'
    );
    return 'game_cancelled';
  end if;

  -- Everyone else: cancel just this booking and free its spots.
  update public.bookings set status = 'cancelled', payment_status = 'refunded'
  where id = p_booking_id;
  update public.spots set status = 'cancelled'
  where booking_id = p_booking_id and status = 'active';
  update public.slots
  set booked_count = greatest(0, booked_count - v_booking.spots)
  where id = v_slot.id;

  -- An individual slot with nobody left goes back to Available.
  if v_slot.mode = 'individual' and v_slot.booked_count - v_booking.spots <= 0 then
    update public.slots
    set mode = null, capacity = null, join_price = null, booked_count = 0,
        visibility = null, gender_rule = 'all', host_id = null
    where id = v_slot.id;
  elsif v_slot.host_id is not null and v_slot.host_id <> v_user_id then
    perform public.notify(
      v_slot.host_id, 'player_left', 'A player left your game',
      v_booking.spots || case when v_booking.spots = 1 then ' spot' else ' spots' end
        || ' freed up at ' || v_slot.turf_name || ', ' || v_when || '.',
      '/join/' || v_slot.id
    );
  end if;

  perform public.notify(
    v_slot.owner_id, 'booking_cancelled', 'Booking cancelled at ' || v_slot.turf_name,
    v_booking.spots || ' player(s) for ' || v_when || ' cancelled (code ' || v_booking.code || ').',
    '/bookings'
  );
  return 'cancelled';
end;
$$;

revoke execute on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- =====================================================================
-- 2. GET_TURF_BOOKINGS: the owner's bookings list for one turf and day.
--    Owner of that turf only. Never returns phone numbers or emails.
-- =====================================================================
create or replace function public.get_turf_bookings(p_turf_id uuid, p_day date)
returns table (
  slot_id      uuid,
  starts_at    timestamptz,
  ends_at      timestamptz,
  mode         text,
  visibility   text,
  capacity     int,
  booked_count int,
  booking_id   uuid,
  code         text,
  username     text,
  full_name    text,
  players      int,
  role         text,
  amount       int,
  arrived_at   timestamptz,
  no_show      boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.turfs t where t.id = p_turf_id and t.owner_id = auth.uid()) then
    raise exception 'You can only see bookings for your own turfs.';
  end if;

  return query
  select s.id, s.starts_at, s.ends_at, s.mode, s.visibility, s.capacity, s.booked_count,
         b.id, b.code, p.username, p.full_name, b.spots, b.role, b.amount, b.arrived_at, b.no_show
  from public.slots s
  join public.bookings b on b.slot_id = s.id and b.status = 'confirmed'
  join public.profiles p on p.id = b.user_id
  where s.turf_id = p_turf_id
    and (s.starts_at at time zone 'Asia/Kolkata')::date = p_day
  order by s.starts_at, b.role desc, b.created_at; -- host first, then joiners
end;
$$;

revoke execute on function public.get_turf_bookings(uuid, date) from public, anon;
grant execute on function public.get_turf_bookings(uuid, date) to authenticated;

-- =====================================================================
-- 3. MARK_ARRIVED: the watchman checks the booking code once.
--    Owner of the turf only; from 2 hours before the game until it ends.
-- =====================================================================
create or replace function public.mark_arrived(p_booking_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_now timestamptz := now();
begin
  -- LOCK the booking row: two staff tapping "Arrived" at once can't both succeed,
  -- so a forwarded copy of the code is always caught.
  select b.id, b.status, b.arrived_at, s.starts_at, s.ends_at, t.owner_id
  into v_row
  from public.bookings b
  join public.slots s on s.id = b.slot_id
  join public.turfs t on t.id = s.turf_id
  where b.id = p_booking_id
  for update of b;

  if not found or v_row.owner_id is distinct from auth.uid() then
    raise exception 'You can only check in bookings at your own turfs.';
  end if;
  if v_row.status <> 'confirmed' then
    raise exception 'This booking was cancelled.';
  end if;
  if v_row.arrived_at is not null then
    raise exception 'Already arrived at %.',
      to_char(v_row.arrived_at at time zone 'Asia/Kolkata', 'FMHH12:MI AM');
  end if;
  if v_now < v_row.starts_at - interval '2 hours' or v_now > v_row.ends_at then
    raise exception 'Check-in opens 2 hours before the game and closes when it ends.';
  end if;

  update public.bookings set arrived_at = v_now where id = p_booking_id;
  return v_now;
end;
$$;

revoke execute on function public.mark_arrived(uuid) from public, anon;
grant execute on function public.mark_arrived(uuid) to authenticated;

-- =====================================================================
-- 4. MARK_NO_SHOW: owner of the turf, only after the game ended, only if
--    the booking never arrived.
-- =====================================================================
create or replace function public.mark_no_show(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
begin
  select b.id, b.status, b.arrived_at, b.no_show, s.ends_at, t.owner_id
  into v_row
  from public.bookings b
  join public.slots s on s.id = b.slot_id
  join public.turfs t on t.id = s.turf_id
  where b.id = p_booking_id
  for update of b;

  if not found or v_row.owner_id is distinct from auth.uid() then
    raise exception 'You can only mark bookings at your own turfs.';
  end if;
  if v_row.status <> 'confirmed' then
    raise exception 'This booking was cancelled.';
  end if;
  if now() < v_row.ends_at then
    raise exception 'You can mark a no-show only after the game ends.';
  end if;
  if v_row.arrived_at is not null then
    raise exception 'They checked in, so they can''t be a no-show.';
  end if;
  if v_row.no_show then
    raise exception 'Already marked as a no-show.';
  end if;

  update public.bookings set no_show = true where id = p_booking_id;
end;
$$;

revoke execute on function public.mark_no_show(uuid) from public, anon;
grant execute on function public.mark_no_show(uuid) to authenticated;
