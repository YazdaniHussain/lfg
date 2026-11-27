-- cleanup-test.sql
-- Removes everything the race test created in slots: the bookings and spots of
-- slots that test players (test1..test10@lfg.test) booked, and resets those
-- slots to Available. The test accounts stay, so the test can run again.
-- Run in the Supabase SQL Editor.

do $$
declare
  v_test_slots uuid[];
begin
  select array_agg(distinct b.slot_id) into v_test_slots
  from public.bookings b
  join auth.users u on u.id = b.user_id
  where u.email like 'test%@lfg.test';

  if v_test_slots is null then
    raise notice 'No test bookings found.';
    return;
  end if;

  delete from public.spots    where slot_id = any (v_test_slots);
  delete from public.bookings where slot_id = any (v_test_slots);
  update public.slots
  set mode = null, capacity = null, join_price = null, booked_count = 0,
      visibility = null, gender_rule = 'all', host_id = null
  where id = any (v_test_slots);

  raise notice 'Reset % slots.', array_length(v_test_slots, 1);
end;
$$;

-- Optional: also delete the 10 test accounts (their profiles go with them):
-- delete from auth.users where email like 'test%@lfg.test';
