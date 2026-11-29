-- Step 19: final security pass. Fixes from reviewing every table, policy and
-- SECURITY DEFINER function on the live database (and Supabase's advisor).
--
-- 1. Drop join_slot_unsafe: the deliberately broken race-test demo (no row
--    lock) was still callable by any logged-in user and could overbook a
--    slot. To re-run the demo, create it again from scripts/race-unsafe.sql
--    and drop it afterwards.
-- 2. Fixed search_path on the 3 helper functions that didn't have one
--    (so a function can never pick up a same-named object from another schema).
-- 3. Policies on reviews and expenses: (select auth.uid()) is worked out
--    once per query instead of once per row (same rule, faster).
-- 4. Drop the unused waitlist table (the feature was removed; 0 rows, no
--    function uses it).

-- 1. ----------------------------------------------------------------------
drop function if exists public.join_slot_unsafe(uuid, int);

-- 2. ----------------------------------------------------------------------
alter function public.players_needed(int, int, int) set search_path = public, pg_temp;
alter function public.min_players_cutoff() set search_path = public, pg_temp;
alter function public.check_fair_prices() set search_path = public, pg_temp;

-- 3. ----------------------------------------------------------------------
drop policy if exists "reviews: read own" on public.reviews;
create policy "reviews: read own" on public.reviews
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "expenses: read own" on public.expenses;
create policy "expenses: read own" on public.expenses
  for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "expenses: add own" on public.expenses;
create policy "expenses: add own" on public.expenses
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.turfs t where t.id = turf_id and t.owner_id = (select auth.uid()))
  );

drop policy if exists "expenses: delete own" on public.expenses;
create policy "expenses: delete own" on public.expenses
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- 4. ----------------------------------------------------------------------
drop table if exists public.waitlist;
