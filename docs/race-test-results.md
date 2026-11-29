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
| Successful joins (should be 60) | **60** | **164** |
| Rounds with exactly 3 winners | **20 of 20** | **0 of 20** |
| Overbooked slots | **0 of 20** | **20 of 20** (26-28 players in 22-player slots) |

Same requests, same timing. The only difference is one line: `FOR UPDATE`.

Last run: 29 Nov 2026 (Step 19 final check), same result as the first run in Step 6.
Afterwards `join_slot_unsafe` was dropped from the live database (033_final_security.sql);
to repeat the demo, create it again from `scripts/race-unsafe.sql` and drop it when done.

(The unsafe version keeps only a counter, so its "spot rows" don't match
`booked_count`; the real `join_slot` also has a unique index on active spot
numbers as a second safety net.)

<!-- safe:start -->
## With the lock: join_slot (SELECT ... FOR UPDATE)

Run on 2026-11-29 07:45 UTC against Red Soil Sports Park (22 players per slot).

| Measure | Result |
|---|---|
| Rounds (one fresh slot each) | 20 |
| Players joining at the same moment per round | 9 (for 3 spots) |
| Join attempts | 180 |
| Successful joins | 60 (expected 60) |
| Rejected | 120 |
| Rounds with exactly 3 winners | 20 of 20 |
| **Overbooked slots** | **0** |
| Total time | 13.9 s |

Rejection reasons:
  - "Sorry, this game is full.": 120
<!-- safe:end -->

<!-- unsafe:start -->
## Without the lock: join_slot_unsafe

Run on 2026-11-29 07:46 UTC against Red Soil Sports Park (22 players per slot).

| Measure | Result |
|---|---|
| Rounds (one fresh slot each) | 20 |
| Players joining at the same moment per round | 9 (for 3 spots) |
| Join attempts | 180 |
| Successful joins | 164 (expected 60) |
| Rejected | 16 |
| Rounds with exactly 3 winners | 0 of 20 |
| **Overbooked slots** | **20** |
| Total time | 13.2 s |

Rejection reasons:
  - "Sorry, this game is full.": 16

Problems found:
- slot 0ef79e89: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 16c008be: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 1f59fdde: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 244b6b0a: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 3052ec1f: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 3211976d: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot 327e574d: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 338c4e13: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 57e21323: booked 26 > capacity 22; booked_count 26 but 19 spot rows
- slot 653759f4: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 8c40d35f: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot 8f0c7f42: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot b78d58d5: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot c70a66ed: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot d217880e: booked 26 > capacity 22; booked_count 26 but 19 spot rows
- slot de6f16e7: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot e1eda944: booked 26 > capacity 22; booked_count 26 but 19 spot rows
- slot f1dc7691: booked 28 > capacity 22; booked_count 28 but 19 spot rows
- slot f79b3776: booked 27 > capacity 22; booked_count 27 but 19 spot rows
- slot fd1fe5a0: booked 28 > capacity 22; booked_count 28 but 19 spot rows
<!-- unsafe:end -->
