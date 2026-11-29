-- Rolling 14-day booking window.
--
-- Until now a turf got its hourly slots ONCE: 14 days from the day it was
-- listed (submit_turf) or seeded (002). Nothing added new days, so after two
-- weeks a turf had nothing left to book. Now a nightly job tops every active
-- turf up, so there are ALWAYS bookable hours from today to 13 days ahead,
-- and the window moves forward by one day every night.
--
-- It reuses create_slots_for_turf (001), which only ADDS missing hours
-- ("on conflict do nothing"): booked, closed and tournament hours are never
-- touched, and running it twice changes nothing.

-- 1. One clearly named function for the job: fill every active turf to 14 days.
create or replace function public.fill_slot_window()
returns int
language plpgsql
set search_path = ''
as $$
declare
  t     record;
  total int := 0;
begin
  for t in select id from public.turfs where status = 'active' loop
    total := total + public.create_slots_for_turf(t.id, 14);
  end loop;
  return total; -- how many new hourly slots were added
end;
$$;

-- Not callable from the app: only the scheduler (and you, in the SQL Editor).
revoke execute on function public.fill_slot_window() from public, anon, authenticated;

-- 2. Run it every night at 00:01 India time (18:31 UTC), using pg_cron
--    (already turned on in 018 for calling off underfilled games).
select cron.unschedule('lfg-rolling-slot-window')
where exists (select 1 from cron.job where jobname = 'lfg-rolling-slot-window');

select cron.schedule('lfg-rolling-slot-window', '31 18 * * *', 'select public.fill_slot_window()');

-- 3. Fill the window right now as well (turfs listed earlier catch up today).
select public.fill_slot_window() as new_slots_added;
