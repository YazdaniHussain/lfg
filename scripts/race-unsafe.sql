-- race-unsafe.sql  (for the Step 6 demo only; NOT a migration, NOT used by the app)
--
-- join_slot_unsafe: what a first, naive attempt looks like.
--   * NO "FOR UPDATE": every caller reads the slot at the same time and sees
--     the same old booked_count.
--   * pg_sleep(0.2) between the check and the write: widens the gap where the
--     race happens, so the bug shows up every time instead of once in a while.
--   * Keeps only the counter (no spot rows), like most naive versions.
-- Run this in the SQL Editor, then: npx tsx scripts/race-test.ts --unsafe
-- Drop it afterwards with the statement at the bottom.

create or replace function public.join_slot_unsafe(p_slot_id uuid, p_spots int default 1)
returns public.bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_slot    record;
  v_booking public.bookings;
begin
  if v_user_id is null then
    raise exception 'Please log in to join a game.';
  end if;

  -- CHECK (no lock!)
  select s.capacity, s.booked_count, s.join_price, s.visibility
  into v_slot
  from public.slots s
  where s.id = p_slot_id;

  if v_slot.visibility is distinct from 'open' then
    raise exception 'This game is not open for joining.';
  end if;
  if v_slot.booked_count + p_spots > v_slot.capacity then
    raise exception 'Sorry, this game is full.';
  end if;

  perform pg_sleep(0.2); -- the gap: everyone else passes the same check meanwhile

  -- WRITE (based on a check that is now out of date)
  insert into public.bookings (slot_id, user_id, code, spots, amount, role, status, payment_status)
  values (p_slot_id, v_user_id, public.new_booking_code(), p_spots,
          p_spots * coalesce(v_slot.join_price, 0), 'joiner', 'confirmed', 'paid')
  returning * into v_booking;

  update public.slots set booked_count = booked_count + p_spots where id = p_slot_id;

  return v_booking;
end;
$$;

revoke execute on function public.join_slot_unsafe(uuid, int) from public, anon;
grant execute on function public.join_slot_unsafe(uuid, int) to authenticated;

-- ===== After the demo, remove it: =====
-- drop function if exists public.join_slot_unsafe(uuid, int);
