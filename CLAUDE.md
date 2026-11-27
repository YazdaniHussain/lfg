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
LFG helps cricket/football players fill turf slots. Groups book a turf but often lack players and overpay for empty spots; solo players can't find a game. On LFG, groups open their slot to strangers and each player pays their own share. Turf owners list turfs that go live instantly after automatic checks, run tournaments and see their business stats. Two account types, like Rapido customer vs captain.

## Roles
- Sign-up choice: "I want to play" (player) or "I own a turf" (owner). One account = one role.
- Player tabs: Home, Tournaments, My games, Profile. Owner tabs: My turfs, Bookings, Insights, Profile. Both have a bell icon (notifications) in the header.
- Player sign-up: full name, username (unique, 3-20 chars: letters, numbers, _), gender (male/female/other), skill level (casual/intermediate/competitive), email, password.
- Owner sign-up: full name, email, password, mobile (10 digits starting 6-9, stored as +91XXXXXXXXXX). No OTP (needs a paid SMS service); format checks only.

## Player features
1. Home: "Find me a game" (Quick Match): OPEN slots starting in the next 6 hours within 10 km that I may join, matching my skill or 'any'. A highlighted tournaments strip. Nearby active turfs with a List / Map toggle, sorted by distance (expo-location; if denied or failing, use Anantapur centre and say so). Cards show rating stars.
2. Turf page: photos, sports, size (L x W m and area), indoor/outdoor, price per person, max players, extra player price, rating + reviews, owner posts ("Updates"), tournaments, "Documents checked" badge if any, small map + "Navigate" (Google Maps on Android/web, Apple Maps on iOS), "Report this turf". Date chips (next 7 days) and hourly slots. Outdoor turfs show rain chance per hour.
3. Pricing (owner sets per turf): max_players, price_per_person (everyone pays this; no hourly price, no dividing), extra_player_price, max_extra_players. Cap = max_players + max_extra_players. Spots 1..max_players cost price_per_person; later spots cost extra_player_price, up to the cap. Same for hosts and joiners.
4. Book (host): number of spots; OPEN or LOCKED; for OPEN: who can join (Everyone / Men only / Women only) and skill level (Any / Casual / Intermediate / Competitive). Pay. Then "Share to WhatsApp": message + link to the slot's join page.
5. Spots: every booked spot is a numbered row (spot 1..cap) in that slot. The person who pays fills spot 1 themselves; the other spots they bought can be assigned to friends by LFG username (no names or phone numbers typed). Unassigned spots can be filled later, until the game starts. Assigned friends must fit the slot's gender rule, and get a notification and the game in their My games.
6. Booking pass (in-app): turf, date, time, spot number, players in the booking, amount, Navigate, and "Send to WhatsApp" (opens WhatsApp with the pass text; the user taps send). No QR codes. No automatic WhatsApp messages (needs a paid Meta business account; later).
7. Replacement ("play in my place"): the person in a spot picks a replacement by username -> the replacement gets a request -> only if they ACCEPT, the spot moves to them. Pass, host's list and owner roster then show "@new playing in place of @old". Requests expire when the game starts. A person can also just leave their spot: it becomes unassigned for the payer to refill (and for OPEN slots, available to the public).
8. Join: an OPEN slot shows spots left, price per spot, skill level, and "Who's playing" (usernames, level badges, reliability; private profiles show "Private player"). Pick spots, pay.
9. Gender rule: men-only slots are hidden from women and vice versa; "other" and logged-out users see only Everyone slots.
10. Live: spots-left counts update in real time (Supabase Realtime on slots).
11. Never overbook: booking, joining, cancelling, spot assignment/replacement and tournament registration all go through Postgres functions that lock the row with SELECT ... FOR UPDATE inside one transaction. The app never writes bookings, spots, slots or entries directly; RLS blocks it.
12. Payments are simulated: "Pay Rs X" -> 1 second "Processing payment..." -> saved as paid. Book and pay are one action.
13. Cancel: the payer can cancel until 2 hours before start (simulated refund). A joiner cancelling frees their spots. A host cancelling cancels the whole slot: everyone refunded and notified, slot reset.
14. Waitlist: when a slot is full, join the waitlist. When spots free up, EVERYONE on the waitlist gets a notification ("A spot opened at X, 7 PM. First to book gets it"). Nobody is booked automatically; whoever books first gets it (the row lock makes this fair). Booking removes you from the waitlist.
15. My games: upcoming, past, cancelled; each opens its pass.
16. Profile and stats: games played (past, not cancelled), upcoming, hours played, distinct turfs, favourite turf and sport, hosted vs joined, money spent, weekly streak, level (Rookie 0-4 games, Regular 5-14, Pro 15-29, Legend 30+), achievements (Night Owl: 5 games starting at 9 PM or later; Early Bird: 5 before 8 AM; Explorer: 5 different turfs; Captain: hosted 10; Team Player: joined strangers 10 times; On Fire: 4-week streak), reliability (% of past games not marked no-show by owners; shown after 3 past games), games-per-month bars, avatar, bio.
17. Public profiles like Strava: /u/[username] shows avatar, username, level, achievements, stats, favourite turf, streak, reliability. NEVER gender, email or phone. A "Private profile" switch hides everything except the username.
18. Leaderboard: top 10 public players by games this month.
19. Story stickers: 1080x1920 image cards for Instagram stories (react-native-view-shot + expo-sharing; on web, download the PNG): "I'm playing" card, profile card, achievement card.
20. Reviews: after a past game, rate the turf 1-5 stars + optional text, once per booking. A review can include up to 3 photos (uploaded to the player's own folder in "media"), shown as "Player photos" on the turf page.
21. Tournaments tab: upcoming tournaments (nearly-full highlighted); tournament page; register (team: team name + players, or solo); pay.
22. Notifications: bell with a live unread count and an in-app inbox. (Phone push notifications need a development build; later.)

## Owner features
1. List a turf: a multi-step form, ALL fields required except GSTIN: name, sports, indoor/outdoor, full address, PIN code (6 digits); exact location (draggable map pin + "Use my current location"); length_m and width_m (area shown live); max_players, price_per_person, extra_player_price, max_extra_players; open_hour and close_hour; trade licence number + licence upload (photo or PDF) to the PRIVATE bucket; GSTIN (optional, 15 chars, format + check digit); 1-3 photos; checkbox "I confirm these details are true". Validate each step with clear messages.
2. No manual approval. Submit goes through a database function submit_turf that runs automatic checks: all fields valid, GSTIN check digit, licence number not used by another turf, no other active turf within 30 m, licence file uploaded, at most 5 turfs per owner. Pass -> status 'active' immediately, hourly slots created for 14 days. Fail -> nothing saved, clear message saying what to fix.
3. Reports: players can report a turf once (reason: fake, wrong location, closed, other). 3 reports from different players -> status 'hidden' automatically and the owner is notified.
4. AI document check (v1.2): a Supabase Edge Function reads the licence from the private bucket with server credentials, sends it over HTTPS to an AI vision model, and compares licence number, name, address and expiry with the form. It saves ONLY the result (doc_check_status verified/mismatch + which fields didn't match). Verified -> "Documents checked" badge. Mismatch -> the owner is told what to fix. It never blocks a live turf.
5. My turfs: status (Active / Hidden + reason), Documents checked badge, "View my licence" (60-second signed URL, owner only), "Delete my documents", post updates (text + up to 4 photos), delete own posts.
6. Bookings: pick a turf + date; each slot shows the roster (spot number, username, full name, replacements), players/cap, OPEN/LOCKED, money; the day's total. After a game: mark a player as no-show (feeds reliability). Never shows player phone numbers or emails.
7. Tournaments: create (title, type Practice/Friendly/Serious, sport, start/end time, unit team or player, total spots, players per team, entry fee per spot, prize, rules, poster). Creating one blocks the turf's slots in that time (fails if any are booked). See registrations; cancel (everyone refunded + notified).
8. Insights: earnings today / this week / this month vs previous (%), bookings count, occupancy %, peak-hours heatmap (weekday x hour), busiest days, daily earnings (30 days), monthly (12 months), top turf. Expenses (Electricity, Staff, Maintenance, Rent, Other; amount, date, note). Profit = earnings (bookings + tournament entries) - expenses by day/week/month. Real data only.
9. Owner phone numbers and licence files are never shown to players.

## Document security rules (must follow)
- "licences" bucket is private. Path: {owner_id}/{random uuid}.{ext}. RLS: an owner can upload and read only inside their own folder; nobody else (other users, players) can list or read. No public URLs ever; viewing uses signed URLs that expire in 60 seconds.
- Show the licence number masked (last 4 digits only) everywhere in the app.
- The AI key exists only as an Edge Function secret. The function checks that the caller owns the turf before doing anything. Only the check result is stored.
- "Delete my documents" removes the file and the stored check result.
- RLS on every table, least privilege, no secret keys in the app, .env never committed.

## Notifications (created by database triggers/functions)
Added to a game (spot assigned); replacement request / accepted / declined; someone joined your slot (host); host cancelled (everyone in the slot); a spot opened (everyone on the waitlist); tournament registration confirmed; new tournament at a turf you've played; owner: turf live, turf hidden after reports, new booking, new tournament registration, document check result.

## Seed data
6 fictional active turfs around Anantapur (made-up names, not real businesses, owner_id null), mixed indoor/outdoor, sports, sizes, hours and pricing; slots made by a re-runnable function seed_slots(days). No fake bookings or history.

## Tech
- Expo (latest SDK), TypeScript, Expo Router.
- Supabase: Auth, Postgres, Realtime, Storage, Edge Functions, RLS. lib/supabase.ts reads EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
- Maps: react-native-maps on Android/iOS (works in Expo Go); react-leaflet + OpenStreetMap on web (.web.tsx). Navigation hands off to Google Maps / Apple Maps through a URL.
- Files: expo-image-picker, expo-document-picker -> Storage. Buckets: "licences" (private, see security rules) and "media" (public read; users upload into their own folder: avatars, turf photos, posts, posters).
- Sharing: WhatsApp via https://wa.me/?text=...; stickers via react-native-view-shot + expo-sharing.
- Weather: Open-Meteo hourly precipitation probability (free, no key).
- Charts: drawn with plain Views (bars, heatmap). No chart library.
- SQL files in supabase/migrations/ (001_, 002_, ...). I run each in the Supabase SQL Editor; tell me when one is ready. Stats and analytics are SQL functions.
- Style: StyleSheet + constants/theme.ts. Gen Z look: dark background, one bright lime accent, rounded cards, big bold numbers, @expo/vector-icons. No UI library.
- Money in whole rupees. Times as timestamptz, shown in IST.

## Database (create each table in the step that needs it)
- profiles(id PK -> auth.users, role player/owner, full_name, username unique null, gender null, skill_level null, phone null, avatar_path, bio, is_public bool default true, created_at). Created by a sign-up trigger from metadata.
- turfs(id, owner_id null, name, sports text[], is_outdoor, address, pincode, lat, lng, length_m, width_m, area_sqm generated, max_players, price_per_person, extra_player_price, max_extra_players, open_hour, close_hour, licence_number unique, licence_path, gstin null, photo_paths text[], status active/hidden, hidden_reason, doc_check_status null/verified/mismatch, doc_check_notes, created_at)
- turf_reports(id, turf_id, user_id, reason, created_at, unique(turf_id, user_id))
- slots(id, turf_id, starts_at, ends_at, booked_count default 0, visibility null open/locked, gender_rule all/men/women, skill_level any/casual/intermediate/competitive, host_id null, tournament_id null, unique(turf_id, starts_at))
- bookings(id, slot_id, user_id (payer), spots, amount, role host/joiner, status confirmed/cancelled, payment_status paid/refunded, created_at)
- spots(id, slot_id, booking_id, spot_no, user_id null, replaced_user_id null, no_show bool default false, status active/cancelled, unique(slot_id, spot_no))
- replacement_requests(id, spot_id, from_user, to_user, status pending/accepted/declined/expired, created_at)
- waitlist(id, slot_id, user_id, spots_wanted, created_at, unique(slot_id, user_id))
- reviews(id, turf_id, user_id, booking_id unique, stars 1-5, body, photo_paths text[] (max 3), created_at)
- turf_posts(id, turf_id, owner_id, body, photo_paths, created_at)
- tournaments(id, turf_id, owner_id, title, kind practice/friendly/serious, sport, starts_at, ends_at, unit team/player, total_spots, spots_taken, players_per_team, entry_fee, prize, rules, poster_path, status open/full/cancelled, created_at)
- tournament_entries(id, tournament_id, user_id, team_name null, players, amount, status confirmed/cancelled, created_at)
- expenses(id, turf_id, owner_id, category, amount, spent_on date, note, created_at)
- notifications(id, user_id, kind, title, body, link, read_at null, created_at)
- RLS on every table. Players see active turfs only. Owners manage only their own turfs, posts, tournaments and expenses, and read rosters/bookings for their turfs only through SECURITY DEFINER functions. Public profile data comes through a function that respects is_public and never returns gender, email or phone. Users read only their own bookings, spots, requests, waitlist entries, tournament entries and notifications.

## Releases and steps
v1 core: 1 database + turf list; 2 turf page + slots; 3 accounts with two roles; 4 booking + pay (row locking) + spot numbers; 5 join + live + gender rules + WhatsApp share; 6 race test; 7 maps + navigation; 8 owner listing + automatic checks + reports; 9 notifications; 10 passes, team spots by ID, replacements, cancel, waitlist alerts, owner roster; 11 polish + deploy v1.
v1.1 social + stats: 12 stats, levels, achievements, profiles, leaderboard, reliability; 13 story stickers; 14 owner insights + expenses + profit/loss; 15 reviews + Quick Match + rain alerts.
v1.2 community + trust: 16 tournaments; 17 owner posts; 18 AI document check; 19 final polish + redeploy.
