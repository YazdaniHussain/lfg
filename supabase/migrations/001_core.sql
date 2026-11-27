-- 001_core.sql
-- Core tables, Row Level Security, sign-up trigger, slot generator,
-- storage buckets and realtime.
-- Safe to re-run: every statement uses "if not exists" / "or replace" / "drop ... if exists".

-- =====================================================================
-- 1. TABLES
-- =====================================================================

-- One row per user. Filled automatically by the sign-up trigger (section 3).
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in ('player', 'owner')),
  full_name   text not null check (char_length(full_name) between 2 and 60),
  username    text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  gender      text check (gender in ('male', 'female', 'other')),
  skill_level text check (skill_level in ('casual', 'intermediate', 'competitive')),
  phone       text check (phone ~ '^\+91[6-9][0-9]{9}$'),
  avatar_path text,
  bio         text check (char_length(bio) <= 160),
  is_public   boolean not null default true,
  created_at  timestamptz not null default now(),
  -- Players must have username, gender and skill; owners must have a phone.
  constraint profiles_role_fields check (
    (role = 'player' and username is not null and gender is not null and skill_level is not null)
    or (role = 'owner' and phone is not null)
  )
);

create table if not exists public.turfs (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid references auth.users (id) on delete set null, -- null = seed turf
  name               text not null check (char_length(name) between 3 and 60),
  sports             text[] not null check (
                       cardinality(sports) >= 1 and sports <@ array['cricket', 'football']
                     ),
  is_outdoor         boolean not null,
  address            text not null check (char_length(address) between 10 and 200),
  pincode            text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  lat                double precision not null check (lat between -90 and 90),
  lng                double precision not null check (lng between -180 and 180),
  length_m           numeric(5, 1) not null check (length_m between 10 and 200),
  width_m            numeric(5, 1) not null check (width_m between 10 and 200),
  area_sqm           numeric generated always as (length_m * width_m) stored,
  max_players        int not null check (max_players between 2 and 30),
  price_per_person   int not null check (price_per_person between 1 and 5000),
  extra_player_price int not null check (extra_player_price between 0 and 5000),
  max_extra_players  int not null check (max_extra_players between 0 and 10),
  open_hour          int not null check (open_hour between 0 and 23),
  close_hour         int not null check (close_hour between 1 and 24),
  licence_number     text not null unique,
  licence_path       text,          -- file in the private "licences" bucket
  gstin              text,
  photo_paths        text[] not null default '{}',
  status             text not null default 'active' check (status in ('active', 'hidden')),
  hidden_reason      text,
  doc_check_status   text check (doc_check_status in ('verified', 'mismatch')),
  doc_check_notes    text,
  created_at         timestamptz not null default now(),
  constraint turfs_hours check (close_hour > open_hour)
);

create table if not exists public.turf_reports (
  id         uuid primary key default gen_random_uuid(),
  turf_id    uuid not null references public.turfs (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  reason     text not null check (reason in ('fake', 'wrong_location', 'closed', 'other')),
  created_at timestamptz not null default now(),
  unique (turf_id, user_id)
);

-- One row per hour per turf. booked_count only changes inside locked
-- database functions (added in Step 4), never from the app.
create table if not exists public.slots (
  id            uuid primary key default gen_random_uuid(),
  turf_id       uuid not null references public.turfs (id) on delete cascade,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  booked_count  int not null default 0 check (booked_count >= 0),
  visibility    text check (visibility in ('open', 'locked')), -- null = nobody booked yet
  gender_rule   text not null default 'all' check (gender_rule in ('all', 'men', 'women')),
  skill_level   text not null default 'any'
                  check (skill_level in ('any', 'casual', 'intermediate', 'competitive')),
  host_id       uuid references auth.users (id) on delete set null,
  tournament_id uuid, -- foreign key added when the tournaments table exists (Step 16)
  unique (turf_id, starts_at),
  constraint slots_time check (ends_at > starts_at)
);

create table if not exists public.bookings (
  id             uuid primary key default gen_random_uuid(),
  slot_id        uuid not null references public.slots (id) on delete restrict,
  user_id        uuid not null references auth.users (id) on delete cascade, -- the payer
  spots          int not null check (spots between 1 and 40),
  amount         int not null check (amount >= 0),
  role           text not null check (role in ('host', 'joiner')),
  status         text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  payment_status text not null default 'paid' check (payment_status in ('paid', 'refunded')),
  created_at     timestamptz not null default now()
);

create table if not exists public.spots (
  id               uuid primary key default gen_random_uuid(),
  slot_id          uuid not null references public.slots (id) on delete cascade,
  booking_id       uuid not null references public.bookings (id) on delete cascade,
  spot_no          int not null check (spot_no >= 1),
  user_id          uuid references auth.users (id) on delete set null, -- null = not assigned yet
  replaced_user_id uuid references auth.users (id) on delete set null,
  no_show          boolean not null default false,
  status           text not null default 'active' check (status in ('active', 'cancelled'))
);

-- Spot numbers are unique among ACTIVE spots only, so a cancelled spot's
-- number can be given to the next person who books.
create unique index if not exists spots_active_spot_no
  on public.spots (slot_id, spot_no) where status = 'active';

create table if not exists public.waitlist (
  id           uuid primary key default gen_random_uuid(),
  slot_id      uuid not null references public.slots (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  spots_wanted int not null default 1 check (spots_wanted between 1 and 40),
  created_at   timestamptz not null default now(),
  unique (slot_id, user_id)
);

-- Indexes for the lookups the app does most.
create index if not exists bookings_user_idx on public.bookings (user_id);
create index if not exists bookings_slot_idx on public.bookings (slot_id);
create index if not exists spots_booking_idx on public.spots (booking_id);
create index if not exists spots_user_idx    on public.spots (user_id);
create index if not exists turfs_owner_idx   on public.turfs (owner_id);

-- =====================================================================
-- 2. ROW LEVEL SECURITY + PRIVILEGES
-- RLS decides WHICH ROWS a user may touch; grants decide WHICH COLUMNS
-- and WHICH ACTIONS. With RLS on and no matching policy, access is denied.
-- =====================================================================

alter table public.profiles     enable row level security;
alter table public.turfs        enable row level security;
alter table public.turf_reports enable row level security;
alter table public.slots        enable row level security;
alter table public.bookings     enable row level security;
alter table public.spots        enable row level security;
alter table public.waitlist     enable row level security;

-- Logged-out visitors (anon) may only read turfs and slots.
revoke all on public.profiles, public.turf_reports, public.bookings,
              public.spots, public.waitlist from anon;

-- Nobody writes these from the app. Later steps add locked functions
-- (book_slot, join_slot, ...) and grant exactly what is needed.
revoke insert, update, delete, truncate
  on public.slots, public.bookings, public.spots, public.turf_reports, public.waitlist
  from anon, authenticated;

-- profiles: read and edit your own row only.
-- "role" is left out of the update grant so nobody can switch player <-> owner.
revoke insert, update, delete, truncate on public.profiles from authenticated;
grant update (full_name, username, gender, skill_level, phone, avatar_path, bio, is_public)
  on public.profiles to authenticated;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- turfs: everyone sees active turfs; owners also see their own hidden ones.
-- Licence number/file, GSTIN, hidden reason and check notes are NOT in the
-- column grant, so players can never read them. Owners will get their own
-- (masked) details through a function in Step 8.
revoke all on public.turfs from anon, authenticated;
grant select (
  id, owner_id, name, sports, is_outdoor, address, pincode, lat, lng,
  length_m, width_m, area_sqm, max_players, price_per_person,
  extra_player_price, max_extra_players, open_hour, close_hour,
  photo_paths, status, doc_check_status, created_at
) on public.turfs to anon, authenticated;

drop policy if exists "turfs: read active or own" on public.turfs;
create policy "turfs: read active or own" on public.turfs
  for select to anon, authenticated
  using (status = 'active' or owner_id = (select auth.uid()));

-- slots: readable when you can see the turf (the turfs policy above applies
-- inside this check). Gender rules are added to this policy in Step 5.
drop policy if exists "slots: read if turf visible" on public.slots;
create policy "slots: read if turf visible" on public.slots
  for select to anon, authenticated
  using (exists (select 1 from public.turfs t where t.id = slots.turf_id));

-- bookings: you see the bookings you paid for.
drop policy if exists "bookings: read own" on public.bookings;
create policy "bookings: read own" on public.bookings
  for select to authenticated
  using (user_id = (select auth.uid()));

-- spots: you see a spot if you play in it or you paid for it.
drop policy if exists "spots: read own or paid" on public.spots;
create policy "spots: read own or paid" on public.spots
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.bookings b
      where b.id = spots.booking_id and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "turf_reports: read own" on public.turf_reports;
create policy "turf_reports: read own" on public.turf_reports
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "waitlist: read own" on public.waitlist;
create policy "waitlist: read own" on public.waitlist
  for select to authenticated
  using (user_id = (select auth.uid()));

-- =====================================================================
-- 3. SIGN-UP TRIGGER: create the profile from the sign-up form data
-- =====================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer          -- runs as the table owner, because the new user can't insert yet
set search_path = ''      -- stops anyone hijacking table names
as $$
declare
  meta     jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  new_role text  := coalesce(nullif(meta ->> 'role', ''), 'player');
begin
  insert into public.profiles (id, role, full_name, username, gender, skill_level, phone)
  values (
    new.id,
    new_role,
    coalesce(trim(meta ->> 'full_name'), ''),
    -- player-only fields
    case when new_role = 'player' then lower(nullif(trim(meta ->> 'username'), '')) end,
    case when new_role = 'player' then nullif(meta ->> 'gender', '') end,
    case when new_role = 'player' then nullif(meta ->> 'skill_level', '') end,
    -- owner-only field
    case when new_role = 'owner' then nullif(meta ->> 'phone', '') end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- 4. SLOT GENERATOR: hourly slots, open_hour..close_hour, in IST
-- =====================================================================

create or replace function public.create_slots_for_turf(p_turf_id uuid, p_days int)
returns int
language plpgsql
set search_path = ''
as $$
declare
  today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  inserted  int;
begin
  if p_days is null or p_days not between 1 and 60 then
    raise exception 'days must be between 1 and 60';
  end if;

  insert into public.slots (turf_id, starts_at, ends_at)
  select
    t.id,
    -- "date + hour" is an IST wall-clock time; "at time zone" turns it into a real instant.
    ((today_ist + d)::timestamp + make_interval(hours => h))     at time zone 'Asia/Kolkata',
    ((today_ist + d)::timestamp + make_interval(hours => h + 1)) at time zone 'Asia/Kolkata'
  from public.turfs t
  cross join generate_series(0, p_days - 1) as d
  cross join lateral generate_series(t.open_hour, t.close_hour - 1) as h
  where t.id = p_turf_id
    and ((today_ist + d)::timestamp + make_interval(hours => h)) at time zone 'Asia/Kolkata' > now()
  on conflict (turf_id, starts_at) do nothing;   -- skip slots that already exist

  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

-- Only the database itself (SQL Editor, other functions) may run this.
revoke execute on function public.create_slots_for_turf(uuid, int) from public, anon, authenticated;

-- =====================================================================
-- 5. STORAGE BUCKETS
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('licences', 'licences', false, 5242880,   -- PRIVATE, 5 MB
     array['image/jpeg', 'image/png', 'application/pdf']),
  ('media', 'media', true, 5242880,          -- public read, 5 MB
     array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- licences: path must be {your user id}/{random uuid}.{ext}.
-- Only owners upload, and each owner can only read / list / delete
-- inside their own folder. No policy for anyone else = no access.
-- No update policy: a new licence is a new file.
drop policy if exists "licences: owner uploads to own folder" on storage.objects;
create policy "licences: owner uploads to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'licences'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'owner'
    )
  );

drop policy if exists "licences: owner reads own folder" on storage.objects;
create policy "licences: owner reads own folder" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'licences'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "licences: owner deletes own files" on storage.objects;
create policy "licences: owner deletes own files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'licences'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- media: anyone can VIEW files through their public URL (bucket is public).
-- Logged-in users upload / replace / delete only inside their own folder.
drop policy if exists "media: upload to own folder" on storage.objects;
create policy "media: upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "media: read own folder" on storage.objects;
create policy "media: read own folder" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "media: update own files" on storage.objects;
create policy "media: update own files" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "media: delete own files" on storage.objects;
create policy "media: delete own files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- =====================================================================
-- 6. REALTIME: broadcast slot changes (spots-left counts) to viewers
-- =====================================================================

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'slots'
  ) then
    alter publication supabase_realtime add table public.slots;
  end if;
end;
$$;
