-- 028_book_hours.sql
-- Book the whole turf for 2 or 3 hours in a row, in ONE transaction: either
-- every hour is booked, or (if any hour was just taken) none is.
-- Each hour is a normal whole-turf booking made by book_slot (same checks,
-- same row locks, its own code and pass), so cancelling, passes, insights and
-- notifications all work as before. Safe to re-run.

create or replace function public.book_slots(
  p_slot_ids    uuid[],          -- the hours, any order (sorted below)
  p_players     int,             -- people in your group
  p_gender_rule text default 'all',
  p_open_spots  int  default 0,  -- 0 = private
  p_join_price  int  default 0
)
returns setof public.bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot     record;
  v_prev_end timestamptz;  -- end of the previous hour (null before the first)
  v_turf     uuid;
  v_count    int := 0;
begin
  if p_slot_ids is null or cardinality(p_slot_ids) not between 1 and 3 then
    raise exception 'You can book 1 to 3 hours in a row.';
  end if;

  -- The hours must be one turf, back to back. Going through them in time
  -- order also means two people booking overlapping hours lock rows in the
  -- same order, so they can't deadlock.
  for v_slot in
    select s.id, s.turf_id, s.starts_at, s.ends_at
    from public.slots s
    where s.id = any (p_slot_ids)
    order by s.starts_at
  loop
    -- (Plain variables, not a record: Postgres reads every part of an "and",
    -- so a record field would be read before the record has a value.)
    if v_prev_end is not null and (v_slot.turf_id <> v_turf or v_slot.starts_at <> v_prev_end) then
      raise exception 'Pick hours back to back at one turf.';
    end if;
    v_turf := v_slot.turf_id;
    v_prev_end := v_slot.ends_at;
    v_count := v_count + 1;

    -- book_slot locks this hour, checks it's free and books it. If it raises
    -- an error (e.g. someone just booked it), the WHOLE transaction rolls
    -- back, so the earlier hours are not booked either.
    return query
    select * from public.book_slot(v_slot.id, 'group', p_players, p_gender_rule, p_open_spots, p_join_price);
  end loop;

  if v_count <> cardinality(p_slot_ids) then
    raise exception 'One of those hours doesn''t exist.';
  end if;
end;
$$;

revoke execute on function public.book_slots(uuid[], int, text, int, int) from public, anon;
grant execute on function public.book_slots(uuid[], int, text, int, int) to authenticated;
