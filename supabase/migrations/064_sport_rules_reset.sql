-- 064: ONLY if you ran the FIRST version of 063 (the one with built-in
-- per-sport limits like badminton 6). That version lowered some sports'
-- players and raised their price per person. This puts every sport back to
-- the turf's own numbers, so the owner decides from there in Edit turf.
-- (Skip it if you only ran the current 063: it would change nothing anyway,
-- unless owners already saved their own numbers per sport.)

update public.turf_sports r
set max_players = least(greatest(t.max_players, 2), 60),
    price_per_person = t.price_per_person
from public.turfs t
where t.id = r.turf_id;
