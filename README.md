<div align="center">

# LFG ⚽🏏🏸

### Find a game, split the turf.

**A turf and court booking app where groups open their slot to strangers and every player pays only for their own spot, with chats, stories and posts built in.**

[![Live demo](https://img.shields.io/badge/Live_demo-Open_LFG-C6FF00?style=for-the-badge&logo=expo&logoColor=black)](https://lfg-turf.expo.app)
[![Download APK](https://img.shields.io/badge/Android-Download_APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://expo.dev/artifacts/eas/we9XiCE7eCFx9nMIi1GJPZO2z4ppEU6mXyXnGZOLnCk.apk)

![Expo SDK 58](https://img.shields.io/badge/Expo_SDK-58-000020?logo=expo)
![React Native 0.88](https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres_·_Realtime_·_Edge-3FCF8E?logo=supabase&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-Android_·_Web-C6FF00)

</div>

## 💡 Why LFG

Groups book a whole turf but often can't fill it, so they overpay for empty spots. Solo players can't find a game to join. On LFG a group opens its slot, strangers join and pay their share, and turf owners fill hours that would have stayed empty. It covers cricket, football, badminton, tennis, pickleball, basketball, volleyball, hockey and kabaddi.

One app for both sides, with two kinds of account: **players** and **turf owners**.

## 🔗 Links

| | |
|---|---|
| 🌐 **Live web demo** | **https://lfg-turf.expo.app** (best at phone width) |
| 📱 **Android app (APK)** | **[Download LFG.apk](https://expo.dev/artifacts/eas/we9XiCE7eCFx9nMIi1GJPZO2z4ppEU6mXyXnGZOLnCk.apk)** |
| 💻 **Source code** | https://github.com/YazdaniHussain/lfg |

Create a free player or turf-owner account to try it. Calls, push notifications and home-screen icons work only in the Android app.

> ⚠️ **Payments are not done yet.** The Razorpay integration is built in test mode (order, checkout, signature check, refunds), but going live needs business KYC and UPI activation from the gateway, so it's on hold. Until then LFG runs as a social and chat app for players and turf owners.
>
> 🏟️ **The turfs are fictional.** Every turf you see in the demo is made-up sample data (random names around Anantapur), not a real business.

### Install on Android

1. On your Android phone, open the **[APK link](https://expo.dev/artifacts/eas/we9XiCE7eCFx9nMIi1GJPZO2z4ppEU6mXyXnGZOLnCk.apk)**.
2. When it finishes downloading, tap the file. If Android asks, allow **Install unknown apps** for your browser.
3. Open LFG, create a player or owner account, and allow notifications.

LFG isn't on the Play Store yet. The APK is built by EAS Build from this repository.

## 📸 Screenshots

| | | | |
|:-:|:-:|:-:|:-:|
| <img src="docs/screenshots/01-welcome.png" width="200"><br>Welcome | <img src="docs/screenshots/02-home.png" width="200"><br>Home: turfs near you | <img src="docs/screenshots/03-map.png" width="200"><br>Map: your booking pinned | <img src="docs/screenshots/04-find.png" width="200"><br>Find a game |
| <img src="docs/screenshots/05-turf.png" width="200"><br>Turf page | <img src="docs/screenshots/06-pass.png" width="200"><br>Booking pass | <img src="docs/screenshots/07-my-games.png" width="200"><br>My games | <img src="docs/screenshots/08-tournaments.png" width="200"><br>Tournaments |
| <img src="docs/screenshots/09-sticker.png" width="200"><br>Stats sticker (Chrome style) | <img src="docs/screenshots/10-profile.png" width="200"><br>Profile | <img src="docs/screenshots/11-app-icon.png" width="200"><br>App icon = app theme | <img src="docs/screenshots/12-owner-turf.png" width="200"><br>Owner: my turf |
| <img src="docs/screenshots/13-insights.png" width="200"><br>Owner: insights | | | |

## ✨ Features

### Players
- **Home:** a "Find a game" search, quick sport chips, a tournaments strip, and nearby turfs as a grid or on a map. The map shows your upcoming bookings and tournaments as highlighted pins with the sport's icon and time.
- **Find a game:** pick a sport, day, time, number of hours (1 to 3) and group size. You get live results across all turfs: available, open games with spots left, or full. Sort by nearest, cheapest per person, cheapest whole turf, top rated or most spots. Two- or three-hour bookings take back-to-back hours together, all or nothing.
- **Two ways to book:**
  - **Book a spot:** pay per person, and others fill the rest of the slot like cinema seats.
  - **Whole turf:** pay per hour. Keep it private, or open it to others at a price you set (free is allowed).

  The first booking decides the slot's mode. Both modes let the host choose who can join: everyone, men only or women only.
- **Fair games:** an individual game needs enough players to cover the turf's hourly price. If it isn't full 3 hours before the start, it's called off and everyone is refunded. A scheduled job checks this every 5 minutes.
- **Booking pass and code:** one code (e.g. `LFG-7Q2K`) per booking. Friends with the app can join the booking with the code. The pass can be shared to WhatsApp.
- **Live spots:** spots-left counts update in real time.
- **Cancellation:** free until 6 hours before the game, then 15% is kept. Cancelling closes 1 hour before the game. Withdrawing from a tournament keeps 20%. When it isn't your fault (the owner closes the turf, a game is called off, the host cancels), you get a full refund.
- **My games:** upcoming, past and cancelled games, plus tournaments.
- **Profiles:** a stats card (games, hours, weekly streak, favourite turf), public or private profiles, player search, following players and turfs, and turf photos from reviews.
- **Reviews:** after a game you can rate the turf 1 to 5 stars, add a comment and up to 3 photos.
- **Tournaments:** register as a team or solo, and pay for your spots. You see live spots left, "Filling fast" and "LIVE" labels.
- **Story stickers** (1080×1920 story, or a see-through overlay for your own photo), all drawn from real data:
  - **Game sticker:** the real sky at the hour you play, above the real pitch.
  - **Stats sticker:** your trail across the city's turfs, plus a 12-week play graph.
  - **Tournament sticker:** your team's kit with your real signup number, the real bracket, or your lineup.

  Styles: the original generative art, plus Chrome, Acid, Sticker, Aura, Swiss, Pixel sort and 8-Bit.
- **App icon = app theme:** 15 logos. Choosing one also changes the colours of the whole app, from the loading intro onwards. There are 9 Gen Z themes, 3 of them light.
- **Chats, like Instagram DMs:** chat with anyone on LFG from the Chats tab. Official turf chats go straight to the owner; personal chats from people you don't follow land in Requests. You can send text, photos, videos, GIFs, LFG stickers and drawings, and edit, unsend or delete messages and chats. Share your **booking pass** with up to (players − 1) friends, who tap Join with code. No phone numbers or emails are ever shown.
- **Huddle:** plan a real game inside chats. Pick a free hour and send it to friends; everyone taps IN/OUT on the same live card; lock it and each player pays only their own spot.
- **Played together and Pitch Report:** the top of a chat shows how many games you've really played together and your next one. Pitch Report is a photo stamped with the turf, the time and the sky, and it disappears after the game unless someone taps "Save in chat". Pick one of 9 filters (Normal plus 8 Gen Z styles) before you send it.
- **Files:** send PDFs and Word, Excel, PowerPoint or text files (up to 25 MB). They stay private to the two people in the chat.
- **Calls:** in-app voice and video calls in any accepted chat, and a Call button on turf pages to ring the owner. Like Instagram, no phone numbers are shared (WebRTC; signalling through Supabase Realtime).
- **Chat details:** tap the name in a chat for View profile, search in the chat, nicknames, 50 theme backgrounds or your own blurred photo, everything shared, and hidden chats.
- **Groups and polls:** group chats with admins, invite links and admin-only settings; polls in any chat (several answers, hidden voters, hidden results).
- **Special messages:** screen effects, bubble styles, scheduled messages, wrapped gifts (gift box, love letter, time capsule, view-once secret, bouquet, cake), voice notes, location, and live drawing over the chat.
- **Stories:** a story editor with photos, videos, text, drawing, backgrounds and Gen Z styles; stickers (mention, location, hashtag, link, countdown, emoji slider, poll, questions); music from a free library with the album cover, the song name, or floating lyrics (5 to 60 seconds). Audiences: followers, people you follow, or your own lists.
- **Posts:** photo posts with likes, comments and turf tags, a feed of people and turfs you follow, and reporting for anything that breaks the rules.
- **Rain forecast:** outdoor turfs show the chance of rain on each hour, the pass and upcoming games.
- **Happening now:** a live slideshow on Home of open games with spots left and tournaments open for registration.
- **Notifications:** an in-app inbox with a live unread count. You're notified when someone joins your game, when games are cancelled or called off, about new tournaments, when people follow you, and about turf updates.

### Turf owners
- **List a turf** in 5 steps: basics, an exact map pin, size and both prices, opening hours, and the licence plus photos. The turf goes live straight away if it passes the automatic checks (see below). Players can always book 14 days ahead: a nightly job adds the next day for every turf.
- **Bookings:** each day's bookings per turf, with code, player, amount, an **Arrived** button and a no-show mark.
- **Insights:**
  - earnings for today, this week and this month compared with the period before
  - occupancy
  - a peak-hours heatmap and busiest days
  - 30-day and 12-month charts
  - expenses, and profit or loss
- **Manage the turf:**
  - edit prices and photos (the fair-price rule applies)
  - close for a day or some hours, either refunding or keeping existing bookings
  - post updates with photos, which notify followers
  - create and cancel tournaments; this blocks the turf's hours
- **Chats:** official turf chats from players arrive straight in the owner's Chats tab; block anyone if needed.
- **Owner profile:** turfs, followers, games hosted and players hosted. Never the owner's phone or email.

### Release history
- **v1, core:**
  - database and turf list; turf page with hourly slots
  - player and owner accounts
  - booking and simulated payment with row locking
  - joining open games live, with gender rules and WhatsApp share
  - two booking modes and booking codes
  - the race test
  - maps and navigation
  - owner listing with automatic checks, and reports
  - notifications
  - passes, cancellation and the owner's bookings list
  - joining a booking with a code
  - polish and the first deploy
- **v1.1, stats and business:**
  - profile stats with a weekly streak
  - player search and public/private profiles
  - generative story stickers
  - owner insights, expenses and profit
  - reviews with photos
  - fair booking rules
- **v1.2, community and trust:**
  - tournaments
  - owner updates (posts)
  - the AI document check
  - follows and owner profiles
  - Find a game and multi-hour booking
  - cancellation fees
  - the app icon picker and themes
  - Gen Z sticker styles
  - final polish and the security pass
- **v1.3, social:**
  - chats with groups, polls, special messages, gifts and live drawing
  - stories with an editor, stickers and music; posts and a feed
  - per-sport player counts and prices set by the owner
  - in-app calls, push notifications and the installable Android app
  - delete account, reporting and a privacy policy

## 🏗️ Architecture

### System overview

```mermaid
flowchart LR
    subgraph Device["📱 LFG app (Expo + React Native, Android · Web)"]
      direction TB
      PL["Player screens<br/>Home · Find · Games · Chats · Posts · Profile"]
      OW["Owner screens<br/>My turfs · Bookings · Chats · Insights · Profile"]
      SHARED["Shared<br/>stories · stickers · calls · notifications"]
    end

    subgraph Supabase["☁️ Supabase"]
      direction TB
      AUTH["Auth<br/>player / owner accounts"]
      DB[("Postgres + RLS<br/>turfs · slots · bookings · chats<br/>stories · posts · tournaments")]
      FN["SQL functions<br/>book_slot · join_slot · send_chat_message<br/>row locks, one transaction"]
      RT["Realtime<br/>spots left · messages · calls"]
      ST[("Storage<br/>private: licences · chat-media · stories · posts<br/>public: media")]
      EF["Edge Functions<br/>verify-licence · gif-search · music-search<br/>call-ice · delete-account · pay-*"]
      CRON["pg_cron + pg_net<br/>call-offs · slot window · scheduled messages<br/>push notifications"]
    end

    PL & OW & SHARED <-->|"session"| AUTH
    PL & OW & SHARED -->|"rpc()"| FN --> DB
    PL & OW & SHARED <-->|"read (RLS)"| DB
    RT -->|"live updates"| PL & OW & SHARED
    PL & OW & SHARED <-->|"signed URLs"| ST
    PL & OW & SHARED -->|"invoke"| EF
    CRON --> DB
    CRON -->|"push"| EXPO["Expo Push → FCM"]
    EF --> EXT["Groq vision · GIPHY · Audius + LRCLIB<br/>Cloudflare TURN · Razorpay test"]
```

The app never writes bookings, spots, slots or messages directly: Row Level Security blocks it, and every change goes through a Postgres function that checks the rules.

### Booking a spot without overbooking

```mermaid
sequenceDiagram
    participant A as Player A
    participant B as Player B
    participant F as book_slot()
    participant DB as slots row

    A->>F: book 2 spots
    B->>F: book 2 spots (same moment)
    F->>DB: SELECT … FOR UPDATE (A gets the lock)
    Note over F,DB: B waits for A's transaction
    F->>DB: check mode, gender rule, spots left
    F-->>A: ✅ booked · code LFG-7Q2K
    F->>DB: B gets the lock, re-reads spots left
    F-->>B: ✅ booked, or ❌ "Only 1 spot left"
    DB-->>A: Realtime: spots left updated
    DB-->>B: Realtime: spots left updated
```

### Chat message to a phone notification

```mermaid
flowchart LR
    S["Sender taps Send"] --> F["send_chat_message()<br/>member? blocked? request?"]
    F --> M[("messages")]
    M -->|"Realtime"| OPEN["Open chat updates live"]
    M -->|"trigger"| P{"Receiver muted, hidden<br/>or notifications off?"}
    P -- No --> PUSH["send_push() via pg_net<br/>→ Expo Push → Android"]
    P -- Yes --> SKIP["No push"]
```

Locked chats only say "New message", and message requests say "New message request", so a push never leaks a private chat.

### App start

```mermaid
flowchart TD
    A([App opens]) --> T["Read saved app icon → theme<br/>(before any screen draws)"]
    T --> I["Loading intro: bat → ball → shuttle → LFG"]
    I --> S{"Supabase session?"}
    S -- No --> W["Welcome → Log in / Sign up<br/>I want to play · I own a turf"]
    S -- Yes --> R{"Role"}
    R -- Player --> PT["Player tabs"]
    R -- Owner --> OT["Owner tabs"]
    PT & OT --> PU["Register push token (Android app)"]
```

### Build and deploy

```mermaid
flowchart LR
    CODE["GitHub<br/>YazdaniHussain/lfg"] --> EXP["npx expo export -p web"]
    EXP --> HOST["EAS Hosting<br/>🌐 lfg-turf.expo.app"]
    CODE --> BUILD["EAS Build<br/>profile: preview → APK"]
    ENV[("EAS environment<br/>EXPO_PUBLIC_SUPABASE_* · google-services.json")] --> BUILD
    BUILD --> APK["📱 LFG.apk<br/>direct download"]
    MIG["supabase/migrations/*.sql"] -->|"SQL Editor"| SB[("Supabase project")]
    FNS["supabase/functions/*"] -->|"supabase functions deploy"| SB
```

### Project structure

| Path | What it does |
|---|---|
| `src/app/_layout.tsx` | Root: theme, intro, auth gate, calls, push registration |
| `src/app/(tabs)/` | Both tab bars: player (Home, Games, Chats, Posts, Profile) and owner (My turfs, Bookings, Chats, Insights, Profile) |
| `src/app/find.tsx`, `turf/`, `book/`, `book-hours.tsx`, `join/`, `pass/` | Find a game, turf page, booking, joining, booking pass |
| `src/app/chat/`, `chat-info/`, `new-group.tsx`, `huddle/` | Chats, groups, chat details, Huddle |
| `src/app/story/`, `story-archive.tsx`, `post/`, `feed.tsx` | Stories, the story editor, posts and the feed |
| `src/app/list-turf.tsx`, `edit-turf/`, `close-turf/`, `create-tournament/` | Owner: listing, editing, closing hours, tournaments |
| `src/app/(tabs)/insights.tsx`, `bookings.tsx` | Owner: business stats, expenses, daily bookings |
| `src/components/chat/` | Message kinds, gifts, effects, bubbles, drawing, the orbit "+" menu |
| `src/components/stories/` | Story canvas, editor tools, stickers, music |
| `src/components/stickers/`, `src/lib/sticker-styles.ts` | Generative story stickers and the Gen Z styles |
| `src/lib/` | Data access per feature (`booking.ts`, `chat.tsx`, `stories.ts`, `push.ts`, `weather.ts` …) |
| `src/constants/theme.ts`, `themes.ts` | The app-icon themes (colours and corner radii) |
| `supabase/migrations/` | 69 numbered SQL files: tables, RLS, functions, triggers, cron jobs |
| `supabase/functions/` | Edge Functions: licence AI check, GIF and music search, call relay, account deletion, payments |

## 🛠️ Tech stack

| Area | Used |
|---|---|
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript, Expo Router (file-based routes) |
| UI and motion | StyleSheet + one theme file (no UI library), Reanimated 4 (UI-thread animations), react-native-svg (stickers, charts, intro) |
| Maps | react-native-maps on phones; react-leaflet + OpenStreetMap on web |
| Backend | Supabase: Postgres, Auth, Row Level Security, Realtime, Storage, Edge Functions (Deno), pg_cron |
| AI | Groq vision (`qwen/qwen3.8-27b`), called only from an Edge Function |
| Device | expo-location, expo-image-picker, expo-document-picker, expo-image-manipulator, react-native-view-shot + expo-sharing, expo-haptics, expo-sqlite (key-value store) |
| Hosting | EAS Hosting for the web build |

## 🔒 How overbooking is prevented

Every booking, join, cancellation and tournament registration runs **inside the database**, in one Postgres function and one transaction. The app can't write bookings, spots or slots directly; Row Level Security blocks it.

Each of these functions starts by **locking the slot's row**:

```sql
select ... from slots where id = p_slot_id for update;
```

`FOR UPDATE` means "I'm about to change this row; anyone else who wants to change it must wait until I'm done." Only one transaction at a time can hold the lock on a slot. Everyone else queues, and each one then sees the result of the transaction before it.

**Two people grabbing the last spot at the same moment:**
1. Asha and Ravi both tap **Join**. Both requests reach the database at once, and the slot has 1 spot left.
2. Asha's transaction locks the slot first. Ravi's has to wait at its `FOR UPDATE`.
3. Asha's transaction checks: 1 spot left, so it creates her booking and spot, and sets the count to full. It commits and releases the lock.
4. Ravi's transaction now gets the lock and reads the slot **again**. It sees 0 spots left.
5. Ravi gets "Sorry, this game is full." He paid nothing, and the slot never has more players than its limit.

Without the lock, both would read "1 left" at the same time, and both would get in.

**The race test** ([scripts/race-test.ts](scripts/race-test.ts), full results in [docs/race-test-results.md](docs/race-test-results.md)) runs 20 rounds. In each round a slot has exactly **3 spots left**, and **9 players join at the same moment**:

| | With the lock (`join_slot`) | Without the lock (`join_slot_unsafe`) |
|---|---|---|
| Join attempts (9 at once × 20 rounds) | 180 | 180 |
| Successful joins (should be 60) | **60** | **164** |
| Rounds with exactly 3 winners | **20 of 20** | **0 of 20** |
| Overbooked slots | **0 of 20** | **20 of 20** (26–28 players in 22-player slots) |

Same requests, same timing. The only difference is `FOR UPDATE`. The unsafe demo function existed only for this test and has been removed from the live database.

**The same lock protects:**
- **Booking** a spot or the whole turf, including multi-hour bookings, which lock every hour in time order and book all or none.
- **Joining** open games.
- **Spot assignment:** each player gets a spot number, and a unique index on active spot numbers is a second safety net.
- **Joining a booking with a code.**
- **Cancelling**, and marking arrivals.
- **Tournament registration and withdrawal.**

## 🛡️ Trust and security

**Automatic listing checks.** `submit_turf` runs every check inside the database before a turf goes live. If any check fails, nothing is saved and the owner is told what to fix. It checks that:
- all fields are valid,
- the licence number isn't used by another turf,
- no other active turf is within 30 m,
- the licence file was really uploaded,
- the owner has at most 5 turfs,
- the prices are fair: max players × price per person must be at least the price per hour.

**Player reports.** A player can report a turf once (fake, wrong location, closed, other). Three reports from different players hide the turf automatically and notify the owner.

**AI document check.** The AI only **reads** the licence photo. It returns the licence number, holder name, address, expiry date and whether the photo is readable. Our own code then **compares** those with the database:
- the licence number must match exactly (after removing spaces and separators),
- the name must match the owner's name or the turf name by word overlap (at least 60% of the words),
- the address by word overlap (at least 50%),
- the expiry date, if shown, must not have passed.

A match gives the turf a **Documents checked** badge. A mismatch tells the owner which field to fix. The check never blocks a live turf, and each turf can be checked at most 3 times a day.

**How owners' documents are protected:**
- **Private bucket.** Licences go to a private storage bucket at `{owner_id}/{random uuid}.{ext}`. There are never public URLs.
- **Folder-level rules.** Storage RLS lets an owner upload, read and delete only inside their own folder. Nobody else can list or read it.
- **60-second links.** "View my licence" creates a signed link that stops working after 60 seconds.
- **Masked numbers.** The licence number is shown masked everywhere (last 4 digits only). Players can't read the licence columns at all.
- **The AI key never reaches the app.** It lives only as an Edge Function secret. The function checks your login and that you own the turf. It downloads the file itself, so Groq receives only the photo and the instruction, never a link or any of your details.
- **Only the result is stored.** The database keeps the verdict and short reasons. The image, the extracted text and the AI's reply are never stored or logged.
- **Delete anytime.** "Delete my documents" removes the file and the check result.

**Players' privacy.** Public profiles show only the avatar, @username, bio, stats and turf photos. They **never** show gender, email, phone or full name. A private account shows only the avatar and username, and appears as "Private player" in game lists. Owners' phone numbers and emails are never shown to players.

**Everywhere:**
- RLS is on for every table, with least privilege: users read only their own bookings, entries, follows and notifications.
- All writes go through `SECURITY DEFINER` functions, each with a fixed `search_path`. Server-only functions can't be called from the app at all.
- Only the publishable key is in the app (from `.env`, which is never committed).

## 🗄️ Database design

| Table | What it holds |
|---|---|
| `profiles` | One row per account: role (player or owner), name, username, gender, phone (owners), avatar, bio, public/private. Each user reads only their own row. |
| `turfs` | Listed turfs: sports, location, size, both prices, max players, hours, licence (private columns), photos, status, rating totals, document-check result |
| `slots` | One row per turf per hour: mode (individual or group), players booked, capacity, who can join, open/locked, join price, closed, tournament |
| `bookings` | Who paid, booking code, spots, amount, host or joiner, status, payment status, cancellation fee, arrived, no-show |
| `spots` | One row per player place in a slot (spot number, booking, player who joined with the code). A unique index stops double-assigned spots. |
| `turf_reports` | Player reports, one per player per turf |
| `reviews` | Stars, comment and up to 3 photos, one per player per booking |
| `tournaments` | Title, type, sport, time, team or solo, spots, entry fee, prize, rules, poster, status |
| `tournament_entries` | Registrations: team name, players, amount, status, withdrawal fee |
| `expenses` | Owners' costs per turf (electricity, staff, maintenance, rent, other) |
| `notifications` | Each user's in-app inbox |
| `player_follows`, `turf_follows` | Who follows which player or turf |
| `turf_posts` | Owners' updates (text and up to 4 photos) |
| `conversations`, `messages`, `message_hidden` | Chats (one per pair of people, request status, block, read and "Delete chat" markers), their messages (text, media, GIF, sticker, drawing, pass, tournament, huddle, snap; edited and deleted marks) and "Delete for me". Only the two people in a chat can read it. |
| `huddles`, `huddle_votes` | Game plans sent into chats and who's IN or OUT. Only people it was sent to can see or vote. |
| `doc_check_log` | One row per AI check, for the 3-a-day limit (server only) |

Storage buckets: `licences` (private, per-owner folders), `chat-media` (private, per-chat folders; only the two people in a chat) and `media` (public read; users upload only into their own folder).

## 🚀 Run it locally

1. **Clone and install**
   ```bash
   git clone https://github.com/YazdaniHussain/lfg.git
   cd lfg
   npm install
   ```
2. **Create a Supabase project.** Copy `.env.example` to `.env` and fill in:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the publishable key only, never the secret key)
   - `EXPO_PUBLIC_SITE_URL` (your web address, used in share links)
3. **Set up the database.** In the Supabase SQL Editor, run every file in [`supabase/migrations/`](supabase/migrations) **in order**, from `001_core.sql` to `040_chat_huddle_snaps.sql`. `002_seed.sql` adds the fictional demo turfs and their slots, and `018` turns on pg_cron (it calls off underfilled games every 5 minutes, and `036` keeps every turf bookable 14 days ahead every night).
4. **Start the app**
   ```bash
   npx expo start          # press w for the web, or scan the QR code with Expo Go
   npx expo start --tunnel # if your phone isn't on the same network
   ```
5. **Optional: the AI document check (Edge Function)**
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase secrets set GROQ_API_KEY=<your Groq key> GROQ_MODEL=qwen/qwen3.8-27b
   npx supabase functions deploy verify-licence --use-api   # --use-api: no Docker needed
   npx supabase secrets set GIPHY_API_KEY=<your GIPHY key>   # GIF search in chats
   npx supabase functions deploy gif-search --use-api
   ```
6. **Optional: the race test.** It creates test players `test1..test10@lfg.test`, so turn off "Confirm email" in Supabase Auth first.
   ```bash
   npx tsx scripts/race-test.ts            # with the lock
   ```
   Afterwards, run `scripts/cleanup-test.sql` in the SQL Editor.

## ⚖️ Honest limits

- **Payments are on hold.** Bookings, joins and tournament entries go through Razorpay test mode only; nothing is charged.
- **Demo data.** The turfs are fictional sample turfs; no real turf owner is listed.
- **Android first.** The iPhone app needs an Apple developer account; iPhone users can use the web demo.
- **Some features need the Android app:** calls (WebRTC), push notifications and home-screen icons.
- **The free Supabase plan pauses** after a week with no activity. If sign-in fails on the demo, the project needs to be resumed.
- The APK is for direct install and isn't on the Play Store; free-plan download links can expire, so a new build may be needed.

## 🗺️ Roadmap
- **Payments (paused).** Razorpay is integrated in test mode; going live needs business KYC and UPI activation.
- **iPhone app.** Needs an Apple developer account; the web version works on iPhone today.
- **Phone OTP** at sign-up. Today owners' numbers are only format-checked.
- **More story tools:** frames, cutouts, grid layouts, filters, save to gallery.
- **Government licence verification**, alongside the AI document check.

## 👤 Author

**Yazdani Hussain** · [GitHub](https://github.com/YazdaniHussain) · [Portfolio](https://yazdanihussain.github.io/) · [Email](mailto:yazdanihussain1111@gmail.com)

If you like the idea, a ⭐ on the repo means a lot.

## 📄 License

MIT © 2026 Yazdani Hussain. See [LICENSE](LICENSE).
