-- 003_read_grants.sql
-- New Supabase projects don't automatically let the app's roles (anon =
-- logged out, authenticated = logged in) read new tables. 001 granted this
-- only on turfs. This turns on READ access; the RLS policies from 001 still
-- decide which rows each user actually gets. Safe to re-run.

-- Everyone (even logged out) can see slots of visible turfs.
grant select on public.slots to anon, authenticated;

-- Logged-in users can read their OWN rows here (RLS "read own" policies).
grant select on public.profiles, public.bookings, public.spots,
                public.turf_reports, public.waitlist
  to authenticated;
