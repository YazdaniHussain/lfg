-- 012_cancel_cutoff.sql
-- Bookings can now be cancelled until 1 hour before the game (was 2 hours).
-- Same cancel_booking as 010_passes_cancel.sql; only the cutoff changed.
-- Safe to re-run.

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
  if v_slot.starts_at - now() < interval '1 hour' then
    raise exception 'Bookings can only be cancelled up to 1 hour before the game.';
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
