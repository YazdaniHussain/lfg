# Race test: can LFG overbook a slot?

**Question:** when many players press "Join" at the same moment for the last few
spots, does the app ever sell more spots than the slot has?

**Setup** (`scripts/race-test.ts`): 10 test players. In each round, test1 books
(max players − 3) spots of a fresh slot, so exactly **3 spots are left**. Then
the other **9 players all call `join_slot` at the same moment** (`Promise.all`)
for 1 spot each. Correct result: exactly 3 succeed, 6 are told the game is full.
20 rounds, 20 different slots.

**What counts as overbooked:** `booked_count > capacity`, or `booked_count` not
equal to the number of active spot rows, or two spots with the same number.

**Why it works:** `join_slot` locks the slot row with `SELECT ... FOR UPDATE`
inside one transaction. The 9 requests queue up on that lock; each one checks
the spots left *after* the previous one committed, so the 4th and later see
"full". `join_slot_unsafe` is the same idea without the lock (and with a 0.2 s
pause between check and write), to show what happens without it.

## Summary

| | With lock (`join_slot`) | Without lock (`join_slot_unsafe`) |
|---|---|---|
| Join attempts (9 at once × 20 rounds) | 180 | 180 |
| Successful joins (should be 60) | **60** | **172** |
| Rounds with exactly 3 winners | **20 of 20** | **0 of 20** |
| Overbooked slots | **0 of 20** | **20 of 20** (26-28 players in 22-player slots) |

Same requests, same timing. The only difference is one line: `FOR UPDATE`.

(The unsafe version keeps only a counter, so its "spot rows" don't match
`booked_count`; the real `join_slot` also has a unique index on active spot
numbers as a second safety net.)

<!-- safe:start -->
## With the lock: join_slot (SELECT ... FOR UPDATE)

Run on 2026-11-27 08:31 UTC against Red Soil Sports Park (22 players per slot).

| Measure | Result |
|---|---|
| Rounds (one fresh slot each) | 20 |
| Players joining at the same moment per round | 9 (for 3 spots) |
| Join attempts | 180 |
| Successful joins | 60 (expected 60) |
| Rejected | 120 |
| Rounds with exactly 3 winners | 20 of 20 |
| **Overbooked slots** | **0** |
| Total time | 13.4 s |

Rejection reasons:
  - "Sorry, this game is full.": 120
<!-- safe:end -->

<!-- unsafe:start -->
## Without the lock: join_slot_unsafe

Run on 2026-11-27 08:34 UTC against Red Soil Sports Park (22 players per slot).

| Measure | Result |
|---|---|
| Rounds (one fresh slot each) | 20 |
| Players joining at the same moment per round | 9 (for 3 spots) |
| Join attempts | 180 |
| Successful joins | 172 (expected 60) |
| Rejected | 8 |
| Rounds with exactly 3 winners | 0 of 20 |
| **Overbooked slots** | **20** |
| Total time | 14.0 s |

Rejection reasons:
  - "Sorry, this game is full.": 8

Problems found:
- slot 06c127a2: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 12a4c575: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 1a7cdfd3: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 21374ee4: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 2ae9143b: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 4be12d3e: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 4bfa500d: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 529a74e1: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 566b958e: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 5b465c3e: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 6cd197c3: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 77cf22f8: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 79562db3: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 7fa106c8: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 940d1e2f: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot b1b0d0b7: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot d307e825: booked 26 > capacity 22; booked_count 26 but 19 spot rows
- slot e3197659: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot eb80a673: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot fac3c269: booked 28 > capacity 22; booked_count 28 but 19 spot rows
<!-- unsafe:end -->
