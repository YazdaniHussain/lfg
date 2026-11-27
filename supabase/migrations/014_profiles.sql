-- 014_profiles.sql  (Step 12b)
-- Player search and profile pages with public / private accounts.
-- Never returns gender, email, phone or full name. Safe to re-run.

-- =====================================================================
-- 1. Stats for ANY player (internal). 013's my_game_slots() / get_my_stats()
--    only work for the logged-in user; profile pages need the same numbers
--    for the player being viewed, so the logic moves into helpers that take
--    a user id. The app can't call these directly.
-- =====================================================================
create or replace function public.game_slots_for(p_user_id uuid)
returns table (slot_id uuid, turf_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select distinct s.id, s.turf_id, s.starts_at, s.ends_at
  from public.spots sp
  join public.bookings b on b.id = sp.booking_id
  join public.slots s on s.id = sp.slot_id
  where sp.user_id = p_user_id
    and sp.status = 'active'
    and b.status = 'confirmed'
    and not b.no_show;
$$;

create or replace function public.player_stats(p_user_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_now       timestamptz := now();
  v_played    int;
  v_upcoming  int;
  v_hours     numeric;
  v_fav_turf  text;
  v_fav_count int;
  v_week      date;
  v_streak    int := 0;
  v_months    json;
begin
  select count(*) filter (where g.ends_at <= v_now),
         count(*) filter (where g.ends_at > v_now),
         coalesce(sum(extract(epoch from g.ends_at - g.starts_at)) filter (where g.ends_at <= v_now), 0) / 3600
  into v_played, v_upcoming, v_hours
  from public.game_slots_for(p_user_id) g;

  select t.name, count(*) into v_fav_turf, v_fav_count
  from public.game_slots_for(p_user_id) g
  join public.turfs t on t.id = g.turf_id
  where g.ends_at <= v_now
  group by t.name
  order by count(*) desc, max(g.starts_at) desc
  limit 1;

  -- Weekly streak (same rules as 013): weeks in a row with a played game,
  -- counting back from this week (or last week, if none yet this week).
  v_week := date_trunc('week', v_now at time zone 'Asia/Kolkata')::date;
  if not exists (
    select 1 from public.game_slots_for(p_user_id) g
    where g.ends_at <= v_now
      and date_trunc('week', g.starts_at at time zone 'Asia/Kolkata')::date = v_week
  ) then
    v_week := v_week - 7;
  end if;
  while exists (
    select 1 from public.game_slots_for(p_user_id) g
    where g.ends_at <= v_now
      and date_trunc('week', g.starts_at at time zone 'Asia/Kolkata')::date = v_week
  ) loop
    v_streak := v_streak + 1;
    v_week := v_week - 7;
  end loop;

  select json_agg(json_build_object('month', to_char(m, 'Mon'), 'games', coalesce(c.games, 0)) order by m)
  into v_months
  from generate_series(
         date_trunc('month', v_now at time zone 'Asia/Kolkata') - interval '5 months',
         date_trunc('month', v_now at time zone 'Asia/Kolkata'),
         interval '1 month') as m
  left join (
    select date_trunc('month', g.starts_at at time zone 'Asia/Kolkata') as month, count(*) as games
    from public.game_slots_for(p_user_id) g
    where g.ends_at <= v_now
    group by 1
  ) c on c.month = m;

  return json_build_object(
    'games_played', v_played,
    'upcoming', v_upcoming,
    'hours_played', round(v_hours, 1),
    'favourite_turf', v_fav_turf,
    'favourite_turf_games', coalesce(v_fav_count, 0),
    'weekly_streak', v_streak,
    'per_month', v_months
  );
end;
$$;

revoke execute on function public.game_slots_for(uuid) from public, anon, authenticated;
revoke execute on function public.player_stats(uuid) from public, anon, authenticated;

-- Your own stats card now uses the shared helper (same output as before).
create or replace function public.get_my_stats()
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;
  return public.player_stats(auth.uid());
end;
$$;

-- =====================================================================
-- 2. SEARCH_PLAYERS: find players by username (logged-in users only).
--    Private accounts still appear (username + avatar), like Instagram;
--    their profile page just shows "private".
-- =====================================================================
create or replace function public.search_players(p_query text)
returns table (username text, avatar_path text, is_private boolean)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_query text := lower(trim(coalesce(p_query, '')));
begin
  if auth.uid() is null then
    raise exception 'Please log in to search players.';
  end if;
  if char_length(v_query) < 2 then
    return; -- too short: no results (avoids listing everyone)
  end if;
  -- Only letters, numbers and _ (usernames can't contain anything else), so
  -- characters like % can't turn the search into "match everything".
  v_query := regexp_replace(v_query, '[^a-z0-9_]', '', 'g');
  if v_query = '' then
    return;
  end if;

  return query
  select p.username, p.avatar_path, not p.is_public
  from public.profiles p
  where p.role = 'player'
    and p.username like '%' || replace(v_query, '_', '\_') || '%'
  order by (p.username like replace(v_query, '_', '\_') || '%') desc, -- starts-with first
           char_length(p.username), p.username
  limit 20;
end;
$$;

revoke execute on function public.search_players(text) from public, anon;
grant execute on function public.search_players(text) to authenticated;

-- =====================================================================
-- 3. GET_PUBLIC_PROFILE: what a profile page shows.
--    Public: username, avatar, bio, member since, stats.
--    Private: username, avatar and is_private = true. Nothing else.
--    Never: gender, email, phone, full name.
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
      'is_me', false
    );
  end if;

  return json_build_object(
    'username', v_profile.username,
    'avatar_path', v_profile.avatar_path,
    'is_private', not v_profile.is_public,
    'is_me', v_profile.id = auth.uid(),
    'bio', v_profile.bio,
    'member_since', to_char(v_profile.created_at at time zone 'Asia/Kolkata', 'Mon YYYY'),
    'stats', public.player_stats(v_profile.id)
  );
end;
$$;

revoke execute on function public.get_public_profile(text) from public, anon;
grant execute on function public.get_public_profile(text) to authenticated;
