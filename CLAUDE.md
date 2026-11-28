# LFG (Looking For Game): project brief for Claude

## About me
I'm Yazdani, a 3rd-year CSE student building this for my SWE internship portfolio. I know Java best, plus JavaScript, Python and SQL. I must understand every line, because interviewers will ask.

## How to work with me
- Build only the step I ask for. Never start the next step on your own. The design below is the target; create tables and screens only in the step that needs them.
- After each step: explain each major piece in simple words (what it does and why), no jargon dumps. Then give me exact steps to test it.
- When I reply "agree": git add, commit with a clear message (e.g. "Step 2: turf page with slots"), push, then say "Ready for the next prompt."
- When I ask for a change: make it, then tell me how to re-test.
- When a prompt has Part 1 and Part 2: stop after Part 1 and wait for me to reply "done".
- Simple, readable code over clever code. Small files, clear names, short comments only where the "why" isn't obvious.
- Never put keys in code. The Supabase URL and publishable key live in .env only. Never use the secret / service_role key in the app. Server secrets (AI key) live only in Supabase Edge Function secrets.
- A phone app for BOTH Android and iPhone, also previewed on Expo web at phone width. Everything must work on all three. Where a library doesn't support web, make a .web.tsx version.
- Security and privacy come first, especially for owners' documents. If something is getting big, say so and suggest a simpler way.

## The idea
LFG helps players of cricket, football, badminton, tennis, pickleball, basketball, volleyball, hockey and kabaddi fill turf and court slots (one list: src/constants/sports.ts = public.allowed_sports(); courts can be as small as 5 m). Groups book a turf but often lack players and overpay for empty spots; solo players can't find a game. On LFG, groups open their slot to strangers and each player pays their own share. Turf owners list turfs that go live instantly after automatic checks, run tournaments and see their business stats. Two account types, like Rapido customer vs captain.

## Roles
- Sign-up choice: "I want to play" (player) or "I own a turf" (owner). One account = one role.
- Player tabs: Home, Tournaments, My games, Profile. Owner tabs: My turfs, Bookings, Insights, Profile. Both have a bell icon (notifications) in the header.
- Player sign-up: full name, username (unique, 3-20 chars: letters, numbers, _), gender (male/female/other), email, password. (Username is suggested from the name.)
- Owner sign-up: full name, email, password, mobile (10 digits starting 6-9, stored as +91XXXXXXXXXX). No OTP (needs a paid SMS service); format checks only.

## Player features
1. Home: a highlighted tournaments strip. Nearby active turfs as a 2-column grid of compact tiles (sport icon, distance, name, indoor/outdoor, price) with a List / Map toggle, sorted by distance (expo-location; if denied or failing, use Anantapur centre and say so). Tiles show rating stars.
   - Home starts with a "Find a game" search bar + quick sport chips -> Find screen (/find): sport, day (7 days), time (any or one hour), how many of you; live results across all turfs for that sport and time: Available (per person / whole turf), Game on or Group game with spots left, or Full/Private/Closed/Tournament greyed; "Fits N" badge; sort Nearest / Cheapest per person / Cheapest whole turf / Top rated / Most spots. Tapping opens Book or Join with the group size filled in. A 1 / 2 / 3 hours choice: 2-3 hours shows turfs with that many back-to-back free hours, booked as the whole turf on /book-hours via book_slots (028: all hours or none in one transaction, locked in time order; one booking code + pass per hour).
2. Turf page: photos, sports, size (L x W m and area), indoor/outdoor, both prices (per person + per hour), max players, rating + reviews, tournaments, "Documents checked" badge if any, small map + "Navigate" (Google Maps on Android/web, Apple Maps on iOS), "Report this turf". Date chips (next 7 days) and hourly slots.
3. Pricing: every turf has TWO prices, both set by the owner:
   - Individual: price_per_person, up to max_players people in the slot.
   - Group: price_per_hour for the whole turf for that hour, any number of people.
   (extra_player_price and max_extra_players are no longer used.)
4. Book: tapping an Available slot shows two side-by-side choices, "Book a spot" (individual) and "Whole turf" (group). The FIRST booking of a slot decides its mode; after that the other mode isn't possible for that slot.
   - Individual: pick spots (1..max_players), pay spots x price_per_person. Other players can then book the remaining spots of that slot (like movie seats) until max_players. The first booker picks who can join.
   - Group: enter players in your group (headcount only, 1-60) and pay price_per_hour. Private (only your group) or Open to others: the host sets how many others can join and what each pays (Rs 0 = free, or a set price).
   - Who can join (Everyone / Men only / Women only) applies whenever others can join; all three are always shown, the one the booker doesn't fit is greyed out with a reason.
   - Fair rules (so the owner never earns less than price_per_hour for a game that blocks the hour): players needed = price_per_hour / price_per_person rounded UP, at most max_players (Rs 1200 / Rs 150 = 8). An individual game can be made Private (locked) by its host only once it has that many players; if it drops below, it reopens automatically. If an individual game hasn't reached that many players 3 hours before start, it is called off (everyone refunded + notified, owner told, slot Available again; pg_cron every 5 minutes). Booking an individual game that starts in under 3 hours needs that many spots at once. Listing: max_players x price_per_person must be at least price_per_hour. Screens show "5 / 8 players" (pills) and "3/8 to confirm" on slot rows.
   - After booking, if others can join: "Share to WhatsApp" with a link to the slot's join page.
5. Booking code (like a movie ticket): one booking = one short code (e.g. LFG-7Q2K) for all its players. Friends don't need accounts; the booker brings them or forwards the code. Spot rows count players and prevent overbooking. No assigning friends by username, no replacements, no phone numbers.
   - Join with code: a friend who has the app opens the shared pass link (or types the code) and taps "I'm playing in this booking". The database attaches them to one free spot of that booking (row lock; never more than the booking's players; must fit the gender rule; until the game ends). They then see the game in My games, get cancellation notices and get credit for it in stats and streaks. They can leave again ("I'm not playing"). The payer is notified. Only the payer can cancel.
6. Booking pass (in-app): turf, date, time, booking code, players in the booking, amount, Navigate, and "Send to WhatsApp" (opens WhatsApp with the pass text; the user taps send). No QR codes. No automatic WhatsApp or SMS messages (need paid business accounts).
7. At the turf: the owner/watchman finds the code in the owner's Bookings screen and taps "Arrived" once (a forwarded copy then shows "Already arrived").
8. Join: an open slot (individual spots, or an open group game) shows spots left, the price per spot (individual price, or the group host's join price, may be free), who can join, and "Who's playing" (usernames only). Pick spots, pay.
9. Gender rule: men-only slots are hidden from women and vice versa; "other" and logged-out users see only Everyone slots.
10. Live: spots-left counts update in real time (Supabase Realtime on slots).
11. Never overbook: booking, joining, cancelling, marking arrival and tournament registration all go through Postgres functions that lock the row with SELECT ... FOR UPDATE inside one transaction. The app never writes bookings, spots, slots or entries directly; RLS blocks it.
12. Payments are simulated: "Pay Rs X" -> 1 second "Processing payment..." -> saved as paid. Book and pay are one action.
13. Cancel: the payer can cancel until 1 hour before start (simulated refund). A joiner cancelling frees their spots. A host cancelling cancels the whole slot: everyone refunded and notified, slot reset.
   - Cancellation fees (like movie/bus tickets; the kept part is the owner's earnings in Insights): bookings are free to cancel until 6 hours before the game, then 15% is kept (cancel still closes 1 hour before); tournament withdrawal always keeps 20%. Full refund when it isn't the player's fault: owner closes the turf, owner cancels a tournament, a game is called off for too few players, joiners of a host-cancelled game. Stored as cancel_fee on bookings / tournament_entries (refund = amount - cancel_fee). Screens show the fee before confirming.
14. (Removed: no waitlist. A full game is just full.)
15. My games: upcoming, past, cancelled; each opens its pass.
16. Profile stats: one card with games played (past, not cancelled; booked or joined with a code), hours played, favourite turf and a weekly streak (played at least once in each of the last N weeks). (Removed: levels, achievements, reliability, leaderboard.)
17. Story stickers: after a game, "Share to story" makes a 1080x1920 image that is GENERATED on the spot and unique to that game: generative art (react-native-svg) drawn from a seeded random generator keyed by the booking, so no two stickers look alike, plus the game's real details (turf, date, sport, game number, streak). Phones: share sheet (react-native-view-shot + expo-sharing); web: download the PNG. Not a plain template card.
   - Overlay mode (transparent 1080x1350 PNG to place on your own photo/video; Copy sticker via expo-clipboard or Share/Download PNG), drawn ONLY from real data: game stickers = Sky Clock (sun/moon at its real position and phase for that hour in Anantapur, src/lib/sky.ts) above The Pitch (real length x width, that sport's markings, one dot per player, hollow = open spot, glowing = you); stats sticker = Turf Trail (turfs at real map positions in first-played order) above a 12-week Play Graph with the streak outlined. Remix only applies to the full-story art.
   - Tournament reward (button on the tournament page's "You're in" ticket): three designs from real data, picked with a Kit / Bracket / Lineup bar, each as full story and overlay. Kit = your team's sport-specific shirt from the back on a hanger, full team name + your real signup number, colours/design seeded from the entry. Bracket = two-sided knockout with the real registered team names in signup order (get_tournament_board: team names, solo @username or "Private player"), your path glowing to the trophy. Lineup = your real number of players in the sport's formation on the real turf (Pitch with positions), you glowing. Sticker text uses STICKER_FONT (sans-serif on web).
18. Players and profiles: search players by username; a profile page /u/[username]. Public account: avatar, @username, bio, stats card, favourite turf, streak and the player's turf photos. Private account: only avatar, @username and "This account is private". NEVER gender, email, phone or full name. One "Private account" switch controls the profile page and Who's playing (private players show as "Private player"). Follow players and turfs (027): Followers / Following counts (on the Profile tab and the profile page) + lists (@username + avatar only; a private account's lists stay hidden) and a Follow button; no follow requests, following a private account reveals nothing more. Following a PUBLIC player tells you when they open a game you can join (gender rule respected); following a turf tells you about its new tournaments; you're told when someone follows you.
20. Reviews: OPTIONAL and only after a game the player was in: rate the turf 1-5 stars + optional text, once per booking, plus up to 3 photos (player's own folder in "media"). The turf is tagged automatically. Photos appear in two places: the turf page section "Players who played here" and the player's profile (the Profile tab's grid and the public page /u/[username]).
21. Tournaments tab: a sliding sport bar (All + every sport, sports with tournaments first), cards with sport, type badge, LIVE while it's on, "Filling fast" when 75%+ full; tournament page; register (team: team name + players, or solo); pay.
22. Notifications: bell with a live unread count and an in-app inbox. (Phone push notifications need a development build; later.)

## Owner features
1. List a turf: a multi-step form, ALL fields required: name, sports, indoor/outdoor, full address; exact location (draggable map pin + "Use my current location"); length_m and width_m (area shown live); prices: price_per_person + max_players (individual) and price_per_hour (group); open_hour and close_hour; trade licence number + licence upload (photo or PDF) to the PRIVATE bucket; 1-3 photos; checkbox "I confirm these details are true". Validate each step with clear messages.
2. No manual approval. Submit goes through a database function submit_turf that runs automatic checks: all fields valid, licence number not used by another turf, no other active turf within 30 m, licence file uploaded, at most 5 turfs per owner. Pass -> status 'active' immediately, hourly slots created for 14 days. Fail -> nothing saved, clear message saying what to fix.
3. Reports: players can report a turf once (reason: fake, wrong location, closed, other). 3 reports from different players -> status 'hidden' automatically and the owner is notified.
4. AI document check (v1.2): a Supabase Edge Function reads the licence from the private bucket with server credentials, sends it over HTTPS to an AI vision model, and compares licence number, name, address and expiry with the form. It saves ONLY the result (doc_check_status verified/mismatch + which fields didn't match). Verified -> "Documents checked" badge. Mismatch -> the owner is told what to fix. It never blocks a live turf.
5. My turfs: status (Active / Hidden + reason), Documents checked badge, "View my licence" (60-second signed URL, owner only), "Delete my documents".
   - Edit prices & photos any time (max players, price_per_person, price_per_hour, 1-3 photos) through update_turf_details; the fair-price rule applies; bookings already made keep their price. (Opening hours and location are not editable.)
   - Close for a day / some hours (next 14 days): free hours close at once; for booked hours the owner chooses "Cancel & refund" (every player refunded + notified, no 1-hour limit) or "Keep them". Closed hours show "Closed" to players and can't be booked (trigger on bookings); a fully closed day's date chip says "Closed". "Reopen" per closed period. Closed hours don't count in occupancy.
   - Uploads read files with expo-file-system on phones (read-file.ts); fetch(fileUri) does not work on React Native.
6. Bookings: pick a turf + date; each slot shows its bookings (booking code, @username and full name of the booker, number of players, host/joiner, amount, Arrived button), players/cap, OPEN/LOCKED, money; the day's total. After a game: mark a booking as no-show. Never shows player phone numbers or emails.
7. Tournaments: create (title, type Practice/Friendly/Serious, sport, start/end time, unit team or player, total spots, players per team, entry fee per spot, prize, rules, poster). Creating one blocks the turf's slots in that time (fails if any are booked, closed or another tournament; whole hours, max 12 h, within 14 days). See registrations; cancel (everyone refunded + notified, hours bookable again). One entry = one spot = entry_fee. Players can withdraw (⋯ menu on their "You're in" ticket) until 24 hours before the start: 80% refund (20% fee), spot reopens, organiser notified (withdraw_tournament). A tournament can be any supported sport, not only the turf's listed sports. Reserved slots show "Tournament" on the turf page. Entry fees count as earnings in Insights (owner_income).
8. Insights: earnings today / this week / this month vs previous (%), bookings count, occupancy %, peak-hours heatmap (weekday x hour), busiest days, daily earnings (30 days), monthly (12 months), top turf. Expenses (Electricity, Staff, Maintenance, Rent, Other; amount, date, note). Profit = earnings (bookings + tournament entries) - expenses by day/week/month. Real data only.
9. Owner phone numbers and licence files are never shown to players.

## Document security rules (must follow)
- "licences" bucket is private. Path: {owner_id}/{random uuid}.{ext}. RLS: an owner can upload and read only inside their own folder; nobody else (other users, players) can list or read. No public URLs ever; viewing uses signed URLs that expire in 60 seconds.
- Show the licence number masked (last 4 digits only) everywhere in the app.
- The AI key exists only as an Edge Function secret. The function checks that the caller owns the turf before doing anything. Only the check result is stored.
- "Delete my documents" removes the file and the stored check result.
- RLS on every table, least privilege, no secret keys in the app, .env never committed.

## Notifications (created by database triggers/functions)
Someone joined your slot (host); host cancelled (everyone in the slot); tournament registration confirmed; new tournament at a turf you've played; owner: turf live, turf hidden after reports, new booking, new tournament registration, document check result.

## Seed data
6 fictional active turfs around Anantapur (made-up names, not real businesses, owner_id null), mixed indoor/outdoor, sports, sizes, hours and pricing; slots made by a re-runnable function seed_slots(days). No fake bookings or history.

## Tech
- Expo (latest SDK), TypeScript, Expo Router.
- Supabase: Auth, Postgres, Realtime, Storage, Edge Functions, RLS. lib/supabase.ts reads EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
- Maps: react-native-maps on Android/iOS (works in Expo Go); react-leaflet + OpenStreetMap on web (.web.tsx). Navigation hands off to Google Maps / Apple Maps through a URL.
- Files: expo-image-picker, expo-document-picker -> Storage. Buckets: "licences" (private, see security rules) and "media" (public read; users upload into their own folder: avatars, turf photos, posts, posters).
- Sharing: WhatsApp via https://wa.me/?text=... (the user taps send). Stickers: react-native-svg + react-native-view-shot + expo-sharing.
- Weather: Open-Meteo hourly precipitation probability (free, no key).
- Charts: drawn with plain Views (bars, heatmap). No chart library.
- SQL files in supabase/migrations/ (001_, 002_, ...). I run each in the Supabase SQL Editor; tell me when one is ready. Stats and analytics are SQL functions.
- Style: StyleSheet + constants/theme.ts. Gen Z look: dark background, one bright lime accent, rounded cards, big bold numbers, @expo/vector-icons. No UI library.
- Keep screens simple without hiding features: prefer compact controls (sliding segmented bar for 2-3 short choices, tap-to-pick sheet for longer lists, grids for browsing) over rows of big buttons or "More options" links. Every front-end step includes smooth animations (press feedback, staggered entrances, screen transitions) and at least one creative transition.
- Money in whole rupees. Times as timestamptz, shown in IST.

## Database (create each table in the step that needs it)
- profiles(id PK -> auth.users, role player/owner, full_name, username unique null, gender null, skill_level null (unused, no skill levels in the app), phone null, avatar_path, bio, is_public bool default true, created_at). Created by a sign-up trigger from metadata.
- turfs(id, owner_id null, name, sports text[], is_outdoor, address, pincode, lat, lng, length_m, width_m, area_sqm generated, max_players, price_per_person (individual), price_per_hour (group), extra_player_price + max_extra_players (unused), open_hour, close_hour, licence_number unique, licence_path, gstin null, photo_paths text[], status active/hidden, hidden_reason, doc_check_status null/verified/mismatch, doc_check_notes, created_at)
- turf_reports(id, turf_id, user_id, reason, created_at, unique(turf_id, user_id))
- slots(id, turf_id, starts_at, ends_at, booked_count default 0, visibility null open/locked, gender_rule all/men/women, skill_level (unused, always 'any'), host_id null, tournament_id null, mode null individual/group (set by the first booking), capacity null (most players: max_players for individual; group size + open spots for group), join_price null (what each joiner pays: price_per_person for individual, host's choice for open group, 0 = free), unique(turf_id, starts_at))
- bookings(id, slot_id, user_id (payer), code unique (e.g. LFG-7Q2K), spots (players), amount, role host/joiner, status confirmed/cancelled, payment_status paid/refunded, arrived_at null, no_show bool default false, created_at)
- spots(id, slot_id, booking_id, spot_no, user_id null, status active/cancelled; unique spot_no among active spots). Internal counting only. (The 001 columns replaced_user_id and no_show are unused.)
- reviews(id, turf_id, user_id, booking_id, stars 1-5, body, photo_paths text[] (max 3), created_at, unique(booking_id, user_id): each player in a booking rates it once). turfs.rating_sum + rating_count keep the average (sum / count), changed only by add_review / delete_review.
- tournaments(id, turf_id, owner_id, title, kind practice/friendly/serious, sport, starts_at, ends_at, unit team/player, total_spots, spots_taken, players_per_team, entry_fee, prize, rules, poster_path, status open/full/cancelled, created_at)
- tournament_entries(id, tournament_id, user_id, team_name null, players, amount, status confirmed/cancelled, created_at)
- expenses(id, turf_id, owner_id, category, amount, spent_on date, note, created_at)
- notifications(id, user_id, kind, title, body, link, read_at null, created_at)
- RLS on every table. Players see active turfs only. Owners manage only their own turfs, posts, tournaments and expenses, and read rosters/bookings for their turfs only through SECURITY DEFINER functions. Users read only their own bookings, spots, tournament entries and notifications.

## Releases and steps
v1 core: 1 database + turf list; 2 turf page + slots; 3 accounts with two roles; 4 booking + pay (row locking) + spot numbers; 5 join + live + gender rules + WhatsApp share; 5b two booking modes (individual / whole turf) + booking codes; 6 race test; 7 maps + navigation; 8 owner listing + automatic checks + reports; 9 notifications; 10 booking passes (code + Send to WhatsApp), cancel, owner bookings list with Arrived; 10b join with code (friends add themselves to a booking); 11 polish + deploy v1.
v1.1 stats + business: 12 profile stats card (with weekly streak); 12b player search + public/private profiles; 13 generative story stickers; 14 owner insights + expenses + profit/loss; 15 reviews (stars, text, up to 3 photos; delete via the ⋯ menu); 15b fair booking rules (players needed, lock rule, call-off 3 h before, price check).
v1.2 community + trust: 16 tournaments; 18 AI document check; 19 final polish + redeploy. (17 removed.)
