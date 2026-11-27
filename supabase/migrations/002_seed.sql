-- 002_seed.sql
-- 6 FICTIONAL demo turfs around Anantapur (made-up names, not real businesses)
-- plus 14 days of hourly slots. Safe to run more than once.

insert into public.turfs (
  owner_id, name, sports, is_outdoor, address, pincode, lat, lng,
  length_m, width_m, max_players, price_per_person, extra_player_price,
  max_extra_players, open_hour, close_hour, licence_number, status
) values
  (null, 'Tamarind Grove Turf', array['cricket', 'football'], true,
   'Plot 21, Tamarind Grove Layout, Bellary Road, Anantapur', '515001',
   14.7045, 77.5880, 50, 30, 14, 100, 130, 3, 6, 23, 'DEMO-0001', 'active'),

  (null, 'LimeLight Arena', array['football'], false,
   '2nd Floor, Lakshmi Complex, Gooty Road, Anantapur', '515001',
   14.6705, 77.6150, 40, 20, 10, 120, 150, 2, 6, 23, 'DEMO-0002', 'active'),

  (null, 'Red Soil Sports Park', array['cricket'], true,
   'Survey No. 88, Kalyandurg Road, Anantapur', '515002',
   14.6450, 77.5750, 60, 40, 22, 60, 80, 4, 6, 23, 'DEMO-0003', 'active'),

  (null, 'Fifth Gear Turf', array['football'], true,
   'Behind Sunrise Apartments, Hindupur Road, Anantapur', '515004',
   14.7100, 77.6350, 55, 35, 14, 80, 110, 3, 6, 23, 'DEMO-0004', 'active'),

  (null, 'Boundary Box Indoor', array['cricket'], false,
   'Unit 4, Green Valley Commercial Plaza, Subash Road, Anantapur', '515001',
   14.6900, 77.5950, 35, 20, 12, 150, 180, 2, 6, 23, 'DEMO-0005', 'active'),

  (null, 'Night Shift Turf', array['cricket', 'football'], true,
   'Plot 7, Lakeview Colony, Tadipatri Road, Anantapur', '515004',
   14.6550, 77.6500, 45, 28, 16, 90, 120, 4, 6, 23, 'DEMO-0006', 'active')
on conflict (licence_number) do nothing;  -- already seeded? skip

-- Make slots for every active turf. Existing slots are skipped, so this
-- can be re-run any time to top up the next N days.
create or replace function public.seed_slots(days int)
returns int
language plpgsql
set search_path = ''
as $$
declare
  t     record;
  total int := 0;
begin
  for t in select id from public.turfs where status = 'active' loop
    total := total + public.create_slots_for_turf(t.id, days);
  end loop;
  return total;
end;
$$;

revoke execute on function public.seed_slots(int) from public, anon, authenticated;

-- Returns how many NEW slots were created (0 on a second run the same hour).
select public.seed_slots(14) as new_slots_created;
