# TurfMate: project brief for Claude

## About me
I'm Yazdani, a 3rd-year CSE student building this for my SWE internship portfolio. I know Java best, plus JavaScript, Python and SQL. I must understand every line, because interviewers will ask.

## How to work with me
- Build only the step I ask for. Never start the next step on your own.
- After each step: explain each major piece in simple words (what it does and why), no jargon dumps. Then give me exact steps to test it.
- When I reply "agree": git add, commit with a clear message (e.g. "Step 2: slots screen with date picker"), push, then say "Ready for the next prompt."
- When I ask for a change: make it, then tell me how to re-test.
- When a prompt has Part 1 and Part 2: stop after Part 1 and wait for me to reply "done".
- Simple, readable code over clever code. Small files, clear names, short comments only where the "why" isn't obvious.
- Never put keys in code. The Supabase URL and publishable key live in .env only. Never use the secret / service_role key in the app.
- Everything must work on Expo web (my main preview, phone-width) and in Expo Go on Android.
- Time is tight (finish by tomorrow afternoon). If something is getting big, say so and suggest a simpler way.

## The app
Problem: groups book cricket/football turfs but often don't have enough players, so they overpay for empty spots, while solo players can't find a game.

1. Home: turfs sorted by distance (expo-location). If location is denied or fails, use Anantapur city centre and say so. No in-app map; each turf has a "Directions" button that opens Google Maps.
2. Turf screen: pick a date (next 7 days), see that day's hourly slots.
3. Pricing is set by the turf owner, per turf:
   - max_players: how many can play (owner knows the turf size)
   - price_per_person: what every player pays, whether booking as a group or joining alone. No hourly price, no dividing.
   - extra_player_price: what each player above max_players pays
   - max_extra_players: hard limit on extras. Cap = max_players + max_extra_players.
   Rule: in a slot, spots 1..max_players cost price_per_person each; spots after that cost extra_player_price each, up to the cap. Same for hosts and joiners.
4. Booking (host): pick number of players, choose OPEN (strangers can join the remaining spots) or LOCKED (nobody else can join), and for OPEN who can join: Everyone / Men only / Women only. Then pay.
5. Joining: OPEN slots show spots left. A player picks how many spots (default 1) and pays for them.
6. Gender: each profile has gender (male / female / other). Men-only slots are hidden from women and vice versa; "other" and logged-out users see only Everyone slots.
7. Live: spots-left counts update in real time for everyone viewing (Supabase Realtime on the slots table).
8. Never overbook: all booking and joining goes through Postgres functions (book_slot, join_slot) that lock the slot row with SELECT ... FOR UPDATE inside one transaction, check the cap, then insert. The app never inserts bookings or updates slots directly; RLS blocks it.
9. Payments are simulated: a "Pay ₹X" button shows a short fake "Processing payment...", then the booking is saved as paid. Booking and paying are one action, so unpaid bookings never hold spots.
10. Accounts: sign up / log in with email + password (Supabase Auth). Profile has full name and gender. Bottom tabs: Turfs, My bookings, Profile.
11. Turf-owner screen: only if time allows, at the very end.

Seed data: 6 fictional turfs around Anantapur (made-up names, not real businesses) and hourly slots 6 AM to 11 PM IST, created by a re-runnable function seed_slots(days).

## Tech
- Expo (latest SDK), TypeScript, Expo Router (screens in app/).
- Supabase: Auth, Postgres, Realtime, Row Level Security. Client in lib/supabase.ts reading EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
- Database changes are SQL files in supabase/migrations/ (001_, 002_, ...). I run each one myself in the Supabase SQL Editor, so tell me when a file is ready.
- Styling: plain StyleSheet with one theme file (constants/theme.ts). Gen Z look: dark background, one bright lime accent, rounded cards, big bold numbers. Icons from @expo/vector-icons. No UI library.
- Money is whole rupees (integers). Times stored as timestamptz, shown in IST.

## Database design
- profiles(id uuid PK references auth.users, full_name text, gender text check in ('male','female','other'), created_at). A trigger creates the row on sign-up from the sign-up metadata.
- turfs(id, name, address, lat, lng, sports text[], max_players int, price_per_person int, extra_player_price int, max_extra_players int, owner_id uuid null, created_at)
- slots(id, turf_id references turfs, starts_at timestamptz, ends_at timestamptz, booked_count int default 0, visibility text null check in ('open','locked'), gender_rule text default 'all' check in ('all','men','women'), host_id uuid null, unique(turf_id, starts_at))
- bookings(id, slot_id references slots, user_id references auth.users, players int, amount int, role text check in ('host','joiner'), payment_status text default 'paid', created_at)
- RLS: turfs and slots readable by everyone. profiles: users read/update their own. bookings: users read their own. No direct insert/update on bookings or slots from the app.

## Build steps
Setup -> 1 database + turf list -> 2 slots screen -> 3 sign up/log in -> 4 booking + pay (book_slot with row locking) -> 5 join + live updates + gender rules (join_slot) -> 6 race test proving no overbooking -> 7 My bookings -> 8 polish -> deploy web demo -> README -> resume bullets.
