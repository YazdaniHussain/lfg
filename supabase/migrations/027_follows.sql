-- 027_follows.sql
-- Follow players and turfs.
--   * Follow a player: profile counts + lists; when a PUBLIC player you follow
--     opens a game others can join (and you fit its gender rule), you're told.
--   * Follow a turf: you're told about new tournaments there.
--   * No follow requests: anyone can follow anyone. Following a private account
--     shows nothing more than before (privacy unchanged). Lists show
--     @username + avatar only, never names, gender, email or phone.
-- Safe to re-run.

-- =====================================================================
-- 1. TABLES + RLS (the app reads only rows where YOU are the follower;
--    counts and lists come from the functions below).
-- =====================================================================
create table if not exists public.player_follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  constraint player_follows_not_self check (follower_id <> followee_id)
);
create index if not exists player_follows_followee_idx on public.player_follows (followee_id);

create table if not exists public.turf_follows (
  user_id    uuid not null references auth.users (id) on delete cascade,
  turf_id    uuid not null references public.turfs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, turf_id)
);
create index if not exists turf_follows_turf_idx on public.turf_follows (turf_id);

alter table public.player_follows enable row level security;
alter table public.turf_follows enable row level security;

drop policy if exists "player_follows: read own" on public.player_follows;
create policy "player_follows: read own" on public.player_follows
  for select to authenticated using (follower_id = (select auth.uid()));
drop policy if exists "turf_follows: read own" on public.turf_follows;
create policy "turf_follows: read own" on public.turf_follows
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.player_follows, public.turf_follows from anon, authenticated;
grant select on public.player_follows, public.turf_follows to authenticated;

-- =====================================================================
-- 2. FOLLOW / UNFOLLOW (players only)
-- =====================================================================
create or replace function public.set_follow_player(p_username text, p_follow boolean)
returns boolean -- true = you now follow them
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me     record;
  v_target uuid;
  v_new    int;
begin
  select id, role, username into v_me from public.profiles where id = auth.uid();
  if not found or v_me.role <> 'player' then
    raise exception 'Only player accounts can follow.';
  end if;
  select id into v_target from public.profiles
  where role = 'player' and username = lower(trim(p_username));
  if not found then
    raise exception 'No player called @%.', p_username;
  end if;
  if v_target = v_me.id then
    raise exception 'You can''t follow yourself.';
  end if;

  if p_follow then
    insert into public.player_follows (follower_id, followee_id) values (v_me.id, v_target)
    on conflict do nothing;
    get diagnostics v_new = row_count;
    if v_new > 0 then
      perform public.notify(
        v_target, 'new_follower', 'New follower',
        '@' || v_me.username || ' started following you.',
        '/u/' || v_me.username
      );
    end if;
  else
    delete from public.player_follows where follower_id = v_me.id and followee_id = v_target;
  end if;
  return p_follow;
end;
$$;

revoke execute on function public.set_follow_player(text, boolean) from public, anon;
grant execute on function public.set_follow_player(text, boolean) to authenticated;

create or replace function public.set_follow_turf(p_turf_id uuid, p_follow boolean)
returns int -- the turf's follower count now
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count int;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'player') then
    raise exception 'Only player accounts can follow turfs.';
  end if;
  if not exists (select 1 from public.turfs where id = p_turf_id and status = 'active') then
    raise exception 'This turf isn''t available.';
  end if;

  if p_follow then
    insert into public.turf_follows (user_id, turf_id) values (auth.uid(), p_turf_id) on conflict do nothing;
  else
    delete from public.turf_follows where user_id = auth.uid() and turf_id = p_turf_id;
  end if;
  select count(*) into v_count from public.turf_follows where turf_id = p_turf_id;
  return v_count;
end;
$$;

revoke execute on function public.set_follow_turf(uuid, boolean) from public, anon;
grant execute on function public.set_follow_turf(uuid, boolean) to authenticated;

-- A turf's follower count + whether you follow it (turf page).
create or replace function public.get_turf_follow(p_turf_id uuid)
returns json
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select json_build_object(
    'followers', (select count(*) from public.turf_follows where turf_id = p_turf_id),
    'i_follow', exists (select 1 from public.turf_follows where turf_id = p_turf_id and user_id = auth.uid())
  );
$$;

revoke execute on function public.get_turf_follow(uuid) from public;
grant execute on function public.get_turf_follow(uuid) to anon, authenticated;

-- =====================================================================
-- 3. LISTS: followers / following of a player. A private account's lists
--    stay hidden from others (like the rest of a private profile).
-- =====================================================================
create or replace function public.get_follow_list(p_username text, p_kind text)
returns table (username text, avatar_path text, is_private boolean)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner record;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;
  -- "pr." everywhere: this function also returns a column called username.
  select pr.id, pr.is_public into v_owner from public.profiles pr
  where pr.role = 'player' and pr.username = lower(trim(p_username));
  if not found or (not v_owner.is_public and v_owner.id <> auth.uid()) then
    return; -- private (and not you): nothing
  end if;

  if p_kind = 'followers' then
    return query
    select p.username, p.avatar_path, not p.is_public
    from public.player_follows f join public.profiles p on p.id = f.follower_id
    where f.followee_id = v_owner.id
    order by f.created_at desc;
  else
    return query
    select p.username, p.avatar_path, not p.is_public
    from public.player_follows f join public.profiles p on p.id = f.followee_id
    where f.follower_id = v_owner.id
    order by f.created_at desc;
  end if;
end;
$$;

revoke execute on function public.get_follow_list(text, text) from public, anon;
grant execute on function public.get_follow_list(text, text) to authenticated;

-- =====================================================================
-- 4. "@arjun is playing ... spots open": when a PUBLIC player opens a game
--    others can join, tell their followers who fit the gender rule.
--    Fires when a slot gets its first booking (mode goes from empty to set).
-- =====================================================================
create or replace function public.notify_followers_open_game()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_host     record;
  v_turf     text;
  v_follower record;
begin
  if old.mode is null and new.mode is not null and new.visibility = 'open' and new.host_id is not null then
    select username, is_public into v_host from public.profiles where id = new.host_id;
    if not found or not v_host.is_public then
      return new; -- private players' games aren't announced
    end if;
    select name into v_turf from public.turfs where id = new.turf_id;

    for v_follower in
      select f.follower_id
      from public.player_follows f
      join public.profiles p on p.id = f.follower_id
      where f.followee_id = new.host_id
        and (new.gender_rule = 'all'
             or (new.gender_rule = 'men' and p.gender = 'male')
             or (new.gender_rule = 'women' and p.gender = 'female'))
    loop
      perform public.notify(
        v_follower.follower_id, 'friend_game', '@' || v_host.username || ' is playing',
        v_turf || ', ' || public.ist_label(new.starts_at) || ': spots open. Join them?',
        '/join/' || new.id
      );
    end loop;
  end if;
  return new;
end;
$$;

revoke execute on function public.notify_followers_open_game() from public, anon, authenticated;

drop trigger if exists slots_notify_followers on public.slots;
create trigger slots_notify_followers
  after update of mode on public.slots
  for each row execute function public.notify_followers_open_game();

-- =====================================================================
-- 5. PROFILE PAGES: + followers / following counts and "do I follow them".
--    (Same as 016 otherwise.)
-- =====================================================================
create or replace function public.get_public_profile(p_username text)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile record;
begin
  if auth.uid() is null then
    raise exception 'Please log in to view profiles.';
  end if;

  select p.id, p.username, p.avatar_path, p.bio, p.is_public, p.created_at
  into v_profile
  from public.profiles p
  where p.role = 'player' and p.username = lower(trim(p_username));

  if not found then
    return null;
  end if;

  if not v_profile.is_public and v_profile.id <> auth.uid() then
    return json_build_object(
      'username', v_profile.username,
      'avatar_path', v_profile.avatar_path,
      'is_private', true,
      'is_me', false,
    'followers', (select count(*) from public.player_follows where followee_id = v_profile.id),
    'following', (select count(*) from public.player_follows where follower_id = v_profile.id),
    'i_follow', exists (select 1 from public.player_follows where follower_id = auth.uid() and followee_id = v_profile.id)
    );
  end if;

  return json_build_object(
    'username', v_profile.username,
    'avatar_path', v_profile.avatar_path,
    'is_private', not v_profile.is_public,
    'is_me', v_profile.id = auth.uid(),
    'followers', (select count(*) from public.player_follows where followee_id = v_profile.id),
    'following', (select count(*) from public.player_follows where follower_id = v_profile.id),
    'i_follow', exists (select 1 from public.player_follows where follower_id = auth.uid() and followee_id = v_profile.id),
    'bio', v_profile.bio,
    'member_since', to_char(v_profile.created_at at time zone 'Asia/Kolkata', 'Mon YYYY'),
    'stats', public.player_stats(v_profile.id),
    -- One entry per photo, newest first, tagged with the turf it was taken at.
    'photos', coalesce((
      select json_agg(json_build_object('path', x.path, 'turf_id', x.turf_id, 'turf_name', x.turf_name)
                      order by x.created_at desc, x.n)
      from (
        select ph.path, ph.n, r.turf_id, t.name as turf_name, r.created_at
        from public.reviews r
        join public.turfs t on t.id = r.turf_id
        cross join lateral unnest(r.photo_paths) with ordinality as ph(path, n)
        where r.user_id = v_profile.id
          and (t.status = 'active' or t.owner_id = auth.uid())
        order by r.created_at desc
        limit 30
      ) x
    ), '[]'::json)
  );
end;
$$;

revoke execute on function public.get_public_profile(text) from public, anon;
grant execute on function public.get_public_profile(text) to authenticated;

-- =====================================================================
-- 6. NEW TOURNAMENTS also notify the turf's followers (same as 024 otherwise).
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
  -- Any sport the app supports: a cricket turf can host a badminton or
  -- pickleball tournament too (changed in 024; was "a sport this turf has").
  if p_sport is null or not (p_sport = any (public.allowed_sports())) then
    raise exception 'Pick a sport.';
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
  -- Minutes in INDIAN time: 6:00 PM IST is 12:30 UTC, so checking the UTC
  -- minutes (the bug fixed here) refused every tournament.
  if extract(minute from p_starts_at at time zone 'Asia/Kolkata') <> 0
     or extract(minute from p_ends_at at time zone 'Asia/Kolkata') <> 0 then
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
    select sp.user_id
    from public.spots sp
    join public.bookings b on b.id = sp.booking_id and b.status = 'confirmed'
    join public.slots s on s.id = sp.slot_id
    where s.turf_id = p_turf_id and s.ends_at <= now() and sp.status = 'active' and sp.user_id is not null
    union -- + everyone who follows this turf (027); union drops duplicates
    select tf.user_id from public.turf_follows tf where tf.turf_id = p_turf_id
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
