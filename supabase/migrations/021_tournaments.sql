-- 021_tournaments.sql  (Step 16)
-- Tournaments: an owner blocks some hours of their turf for a tournament;
-- players (solo) or teams register and pay an entry fee per spot.
-- Every write goes through a locked function, like bookings. Safe to re-run.

-- =====================================================================
-- 1. TABLES
-- =====================================================================
create table if not exists public.tournaments (
  id               uuid primary key default gen_random_uuid(),
  turf_id          uuid not null references public.turfs (id) on delete cascade,
  owner_id         uuid not null references auth.users (id) on delete cascade,
  title            text not null check (char_length(title) between 3 and 60),
  kind             text not null check (kind in ('practice', 'friendly', 'serious')),
  sport            text not null check (sport in ('cricket', 'football')),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  unit             text not null check (unit in ('team', 'player')), -- what one spot is
  total_spots      int not null check (total_spots between 2 and 64),
  spots_taken      int not null default 0 check (spots_taken >= 0),
  players_per_team int not null default 1 check (players_per_team between 1 and 30),
  entry_fee        int not null check (entry_fee between 0 and 50000), -- per spot, whole rupees
  prize            text check (prize is null or char_length(prize) <= 100),
  rules            text check (rules is null or char_length(rules) <= 1000),
  poster_path      text,                    -- optional, in the public "media" bucket
  status           text not null default 'open' check (status in ('open', 'full', 'cancelled')),
  created_at       timestamptz not null default now(),
  constraint tournaments_time check (ends_at > starts_at),
  constraint tournaments_spots check (spots_taken <= total_spots)
);

create table if not exists public.tournament_entries (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade, -- who registered + paid
  team_name     text check (team_name is null or char_length(team_name) between 2 and 30),
  players       int not null check (players between 1 and 30), -- people in this entry
  amount        int not null check (amount >= 0),
  status        text not null default 'confirmed' check (status in ('confirmed', 'cancelled')), -- cancelled = refunded
  created_at    timestamptz not null default now()
);

-- One live entry per player per tournament.
create unique index if not exists tournament_entries_one_per_user
  on public.tournament_entries (tournament_id, user_id) where status = 'confirmed';

create index if not exists tournaments_turf_time_idx on public.tournaments (turf_id, starts_at);
create index if not exists tournaments_time_idx on public.tournaments (starts_at);

-- The slot -> tournament link promised in 001 (slots.tournament_id).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'slots_tournament_fk') then
    alter table public.slots
      add constraint slots_tournament_fk foreign key (tournament_id)
      references public.tournaments (id) on delete set null;
  end if;
end;
$$;

-- =====================================================================
-- 2. RLS + PRIVILEGES
--    Everyone can read tournaments of active turfs (owners also their own).
--    Players read only their own entries. Nobody writes from the app.
-- =====================================================================
alter table public.tournaments enable row level security;
alter table public.tournament_entries enable row level security;

drop policy if exists "tournaments: read if turf visible" on public.tournaments;
create policy "tournaments: read if turf visible" on public.tournaments
  for select to anon, authenticated
  using (
    owner_id = (select auth.uid())
    or exists (select 1 from public.turfs t where t.id = turf_id and t.status = 'active')
  );

drop policy if exists "tournament_entries: read own" on public.tournament_entries;
create policy "tournament_entries: read own" on public.tournament_entries
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.tournaments, public.tournament_entries from anon, authenticated;
grant select on public.tournaments to anon, authenticated;
grant select on public.tournament_entries to authenticated;

-- Live "X spots left" on the Tournaments tab.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tournaments'
  ) then
    alter publication supabase_realtime add table public.tournaments;
  end if;
end;
$$;

-- =====================================================================
-- 3. CREATE_TOURNAMENT
--    Locks every hourly slot in the time range (FOR UPDATE, same as booking),
--    fails if any is booked, closed or already a tournament, then marks them
--    with tournament_id so book_slot refuses them.
-- =====================================================================
create or replace function public.create_tournament(
  p_turf_id          uuid,
  p_title            text,
  p_kind             text,
  p_sport            text,
  p_starts_at        timestamptz,
  p_ends_at          timestamptz,
  p_unit             text,
  p_total_spots      int,
  p_players_per_team int,
  p_entry_fee        int,
  p_prize            text,
  p_rules            text,
  p_poster_path      text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_turf     record;
  v_hours    int;
  v_slots    int;
  v_booked   int;
  v_closed   int;
  v_taken    int;
  v_title    text := trim(coalesce(p_title, ''));
  v_ppt      int := case when p_unit = 'team' then p_players_per_team else 1 end;
  v_id       uuid;
  v_player   record;
begin
  select t.id, t.name, t.sports, t.status into v_turf
  from public.turfs t
  where t.id = p_turf_id and t.owner_id = auth.uid();
  if not found then
    raise exception 'This is not your turf.';
  end if;
  if v_turf.status <> 'active' then
    raise exception 'Your turf must be active to run a tournament.';
  end if;

  -- The details.
  if char_length(v_title) not between 3 and 60 then
    raise exception 'Title must be 3 to 60 characters.';
  end if;
  if p_kind is null or p_kind not in ('practice', 'friendly', 'serious') then
    raise exception 'Pick a type: Practice, Friendly or Serious.';
  end if;
  if p_sport is null or not (p_sport = any (v_turf.sports)) then
    raise exception 'Pick a sport this turf has.';
  end if;
  if p_unit is null or p_unit not in ('team', 'player') then
    raise exception 'Choose team spots or player spots.';
  end if;
  if p_total_spots is null or p_total_spots not between 2 and 64 then
    raise exception 'Total spots must be between 2 and 64.';
  end if;
  if p_unit = 'team' and (p_players_per_team is null or p_players_per_team not between 2 and 30) then
    raise exception 'Players per team must be between 2 and 30.';
  end if;
  if p_entry_fee is null or p_entry_fee not between 0 and 50000 then
    raise exception 'Entry fee must be between Rs 0 and Rs 50,000.';
  end if;
  if char_length(p_prize) > 100 then
    raise exception 'Keep the prize under 100 characters.';
  end if;
  if char_length(p_rules) > 1000 then
    raise exception 'Keep the rules under 1000 characters.';
  end if;
  if p_poster_path is not null and (
       p_poster_path !~ ('^' || auth.uid()::text || '/posters/[0-9a-f-]{36}\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = p_poster_path)) then
    raise exception 'The poster upload didn''t finish. Please add it again.';
  end if;

  -- The time: whole hours, in the future, at most 12 hours long.
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'The end time must be after the start time.';
  end if;
  if p_starts_at <= now() then
    raise exception 'The tournament must start in the future.';
  end if;
  if extract(minute from p_starts_at) <> 0 or extract(minute from p_ends_at) <> 0 then
    raise exception 'Start and end on the hour (e.g. 6:00 PM).';
  end if;
  v_hours := (extract(epoch from p_ends_at - p_starts_at) / 3600)::int;
  if v_hours > 12 then
    raise exception 'A tournament can be at most 12 hours long.';
  end if;

  -- LOCK every slot in the range, then check them all while we hold the locks.
  perform 1 from public.slots s
  where s.turf_id = p_turf_id and s.starts_at >= p_starts_at and s.starts_at < p_ends_at
  order by s.starts_at
  for update;

  select count(*),
         count(*) filter (where s.booked_count > 0 or s.mode is not null),
         count(*) filter (where s.closed),
         count(*) filter (where s.tournament_id is not null)
  into v_slots, v_booked, v_closed, v_taken
  from public.slots s
  where s.turf_id = p_turf_id and s.starts_at >= p_starts_at and s.starts_at < p_ends_at;

  if v_slots <> v_hours then
    raise exception 'Your turf isn''t open for all of those hours (or they''re more than 14 days ahead).';
  end if;
  if v_booked > 0 then
    raise exception '% of those hours already % bookings. Pick another time, or cancel those bookings first.',
      v_booked, case when v_booked = 1 then 'has' else 'have' end;
  end if;
  if v_closed > 0 then
    raise exception 'Some of those hours are closed. Reopen them first.';
  end if;
  if v_taken > 0 then
    raise exception 'Another tournament is already at that time.';
  end if;

  insert into public.tournaments (
    turf_id, owner_id, title, kind, sport, starts_at, ends_at, unit, total_spots,
    players_per_team, entry_fee, prize, rules, poster_path
  ) values (
    p_turf_id, auth.uid(), v_title, p_kind, p_sport, p_starts_at, p_ends_at, p_unit, p_total_spots,
    v_ppt, p_entry_fee, nullif(trim(coalesce(p_prize, '')), ''), nullif(trim(coalesce(p_rules, '')), ''), p_poster_path
  )
  returning id into v_id;

  update public.slots
  set tournament_id = v_id
  where turf_id = p_turf_id and starts_at >= p_starts_at and starts_at < p_ends_at;

  -- "New tournament at a turf you've played": everyone who played a past game here.
  for v_player in
    select distinct sp.user_id
    from public.spots sp
    join public.bookings b on b.id = sp.booking_id and b.status = 'confirmed'
    join public.slots s on s.id = sp.slot_id
    where s.turf_id = p_turf_id and s.ends_at <= now() and sp.status = 'active' and sp.user_id is not null
  loop
    perform public.notify(
      v_player.user_id, 'new_tournament', 'New tournament at ' || v_turf.name,
      v_title || ' · ' || public.ist_label(p_starts_at) || ' · '
        || case when p_entry_fee = 0 then 'free entry' else 'Rs ' || p_entry_fee || ' per ' || p_unit end,
      '/tournament/' || v_id
    );
  end loop;

  return v_id;
end;
$$;

revoke execute on function public.create_tournament(uuid, text, text, text, timestamptz, timestamptz, text, int, int, int, text, text, text) from public, anon;
grant execute on function public.create_tournament(uuid, text, text, text, timestamptz, timestamptz, text, int, int, int, text, text, text) to authenticated;

-- =====================================================================
-- 4. REGISTER_TOURNAMENT
--    Same locking idea as join_slot: lock the tournament row, check the
--    spots while holding the lock, then take one. Two people racing for the
--    last spot: the second waits, then sees it's full.
-- =====================================================================
create or replace function public.register_tournament(
  p_tournament_id uuid,
  p_team_name     text,
  p_players       int
)
returns public.tournament_entries
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_t       record;
  v_role    text;
  v_team    text := nullif(trim(coalesce(p_team_name, '')), '');
  v_players int;
  v_entry   public.tournament_entries;
begin
  if auth.uid() is null then
    raise exception 'Please log in to register.';
  end if;
  select role into v_role from public.profiles where id = auth.uid();
  if v_role is distinct from 'player' then
    raise exception 'Only player accounts can register for tournaments.';
  end if;

  -- LOCK the tournament row (like the slot row in join_slot).
  select t.*, tu.name as turf_name, tu.status as turf_status
  into v_t
  from public.tournaments t
  join public.turfs tu on tu.id = t.turf_id
  where t.id = p_tournament_id
  for update of t;

  if not found or v_t.turf_status <> 'active' then
    raise exception 'This tournament isn''t available.';
  end if;
  if v_t.status = 'cancelled' then
    raise exception 'This tournament was cancelled.';
  end if;
  if v_t.starts_at <= now() then
    raise exception 'Registration has closed: the tournament has started.';
  end if;
  if v_t.status = 'full' or v_t.spots_taken >= v_t.total_spots then
    raise exception 'Sorry, this tournament is full.';
  end if;
  if exists (select 1 from public.tournament_entries
             where tournament_id = p_tournament_id and user_id = auth.uid() and status = 'confirmed') then
    raise exception 'You''re already registered for this tournament.';
  end if;

  if v_t.unit = 'team' then
    if v_team is null or char_length(v_team) not between 2 and 30 then
      raise exception 'Team name must be 2 to 30 characters.';
    end if;
    if p_players is null or p_players not between 1 and v_t.players_per_team then
      raise exception 'A team has 1 to % players.', v_t.players_per_team;
    end if;
    v_players := p_players;
  else
    v_team := null;
    v_players := 1;
  end if;

  -- One entry = one spot = entry_fee.
  insert into public.tournament_entries (tournament_id, user_id, team_name, players, amount)
  values (p_tournament_id, auth.uid(), v_team, v_players, v_t.entry_fee)
  returning * into v_entry;

  update public.tournaments
  set spots_taken = spots_taken + 1,
      status = case when spots_taken + 1 >= total_spots then 'full' else 'open' end
  where id = p_tournament_id;

  perform public.notify(
    auth.uid(), 'tournament_registered', 'You''re in: ' || v_t.title,
    coalesce('Team ' || v_team || ' · ', '') || v_t.turf_name || ', ' || public.ist_label(v_t.starts_at)
      || case when v_t.entry_fee > 0 then ' · Rs ' || v_t.entry_fee || ' paid' else '' end,
    '/tournament/' || p_tournament_id
  );
  perform public.notify(
    v_t.owner_id, 'tournament_registration', 'New registration: ' || v_t.title,
    coalesce('Team ' || v_team, 'A player') || ' registered (' || (v_t.spots_taken + 1) || ' of '
      || v_t.total_spots || ' spots).',
    '/tournament/' || p_tournament_id
  );

  return v_entry;
end;
$$;

revoke execute on function public.register_tournament(uuid, text, int) from public, anon;
grant execute on function public.register_tournament(uuid, text, int) to authenticated;

-- =====================================================================
-- 5. CANCEL_TOURNAMENT: owner only, before it starts. Refunds every entry,
--    frees the hours for normal bookings, tells everyone.
-- =====================================================================
create or replace function public.cancel_tournament(p_id uuid)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_t     record;
  v_entry record;
  v_count int := 0;
begin
  select t.* into v_t from public.tournaments t
  where t.id = p_id and t.owner_id = auth.uid()
  for update;
  if not found then
    raise exception 'This is not your tournament.';
  end if;
  if v_t.status = 'cancelled' then
    raise exception 'This tournament is already cancelled.';
  end if;
  if v_t.starts_at <= now() then
    raise exception 'This tournament has already started.';
  end if;

  for v_entry in
    select e.id, e.user_id, e.amount from public.tournament_entries e
    where e.tournament_id = p_id and e.status = 'confirmed'
  loop
    perform public.notify(
      v_entry.user_id, 'tournament_cancelled', 'Tournament cancelled',
      v_t.title || ' (' || public.ist_label(v_t.starts_at) || ') was cancelled by the turf.'
        || case when v_entry.amount > 0 then ' Your Rs ' || v_entry.amount || ' has been refunded.' else '' end,
      '/tournaments'
    );
    v_count := v_count + 1;
  end loop;

  update public.tournament_entries set status = 'cancelled'
  where tournament_id = p_id and status = 'confirmed';
  update public.tournaments set status = 'cancelled' where id = p_id;
  update public.slots set tournament_id = null where tournament_id = p_id; -- bookable again

  return v_count;
end;
$$;

revoke execute on function public.cancel_tournament(uuid) from public, anon;
grant execute on function public.cancel_tournament(uuid) to authenticated;

-- =====================================================================
-- 6. REGISTRATIONS LIST (owner only): who registered, never phone or email.
-- =====================================================================
create or replace function public.get_tournament_entries(p_id uuid)
returns table (
  id uuid, team_name text, players int, amount int, status text, created_at timestamptz,
  username text, full_name text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.tournaments where tournaments.id = p_id and owner_id = auth.uid()) then
    raise exception 'This is not your tournament.';
  end if;
  return query
  select e.id, e.team_name, e.players, e.amount, e.status, e.created_at, p.username, p.full_name
  from public.tournament_entries e
  join public.profiles p on p.id = e.user_id
  where e.tournament_id = p_id
  order by e.created_at;
end;
$$;

revoke execute on function public.get_tournament_entries(uuid) from public, anon;
grant execute on function public.get_tournament_entries(uuid) to authenticated;

-- =====================================================================
-- 7. INSIGHTS: tournament entry fees now count as earnings (on the
--    tournament's day), as promised in 015. Same columns as before.
-- =====================================================================
create or replace function public.owner_income(p_turf_ids uuid[])
returns table (turf_id uuid, starts_at timestamptz, ist_day date, amount int, players int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.turf_id,
         s.starts_at,
         (s.starts_at at time zone 'Asia/Kolkata')::date,
         b.amount,
         b.spots
  from public.bookings b
  join public.slots s on s.id = b.slot_id
  where s.turf_id = any (p_turf_ids)
    and b.status = 'confirmed'
    and b.payment_status = 'paid'
  union all
  select t.turf_id,
         t.starts_at,
         (t.starts_at at time zone 'Asia/Kolkata')::date,
         e.amount,
         e.players
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  where t.turf_id = any (p_turf_ids)
    and e.status = 'confirmed';
$$;

revoke execute on function public.owner_income(uuid[]) from public, anon, authenticated;
