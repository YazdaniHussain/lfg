-- 013_stats.sql  (Step 12)
-- Your stats card (games, hours, favourite turf, weekly streak, last 6 months)
-- and "Who's playing" (usernames only). Safe to re-run.

-- =====================================================================
-- 1. MY GAMES: the slots I actually played in. One helper so every number
--    below agrees on what "a game" is: a slot where I hold an active spot of a
--    confirmed booking (booked it, joined it, or joined a friend's booking
--    with its code). Not marked no-show.
-- =====================================================================
create or replace function public.my_game_slots()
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
  where sp.user_id = auth.uid()
    and sp.status = 'active'
    and b.status = 'confirmed'
    and not b.no_show;
$$;

revoke execute on function public.my_game_slots() from public, anon, authenticated;

-- =====================================================================
-- 2. GET_MY_STATS: everything on the stats card, for the logged-in user only.
-- =====================================================================
create or replace function public.get_my_stats()
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_now        timestamptz := now();
  v_played     int;
  v_upcoming   int;
  v_hours      numeric;
  v_fav_turf   text;
  v_fav_count  int;
  v_week       date;     -- Monday of a week, in IST
  v_streak     int := 0;
  v_months     json;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;

  -- Played = the game has ended. Upcoming = it hasn't.
  select count(*) filter (where g.ends_at <= v_now),
         count(*) filter (where g.ends_at > v_now),
         coalesce(sum(extract(epoch from g.ends_at - g.starts_at)) filter (where g.ends_at <= v_now), 0) / 3600
  into v_played, v_upcoming, v_hours
  from public.my_game_slots() g;

  -- Favourite turf: where you've played most (ties: the most recent one).
  select t.name, count(*) into v_fav_turf, v_fav_count
  from public.my_game_slots() g
  join public.turfs t on t.id = g.turf_id
  where g.ends_at <= v_now
  group by t.name
  order by count(*) desc, max(g.starts_at) desc
  limit 1;

  -- Weekly streak: how many weeks in a row (Monday-Sunday, IST) you played at
  -- least once, counting back from this week. If you haven't played yet this
  -- week the streak is still alive, so start counting from last week.
  v_week := date_trunc('week', v_now at time zone 'Asia/Kolkata')::date;
  if not exists (
    select 1 from public.my_game_slots() g
    where g.ends_at <= v_now
      and date_trunc('week', g.starts_at at time zone 'Asia/Kolkata')::date = v_week
  ) then
    v_week := v_week - 7;
  end if;
  while exists (
    select 1 from public.my_game_slots() g
    where g.ends_at <= v_now
      and date_trunc('week', g.starts_at at time zone 'Asia/Kolkata')::date = v_week
  ) loop
    v_streak := v_streak + 1;
    v_week := v_week - 7;
  end loop;

  -- Games per month for the last 6 months (oldest first), zeros included.
  select json_agg(json_build_object('month', to_char(m, 'Mon'), 'games', coalesce(c.games, 0)) order by m)
  into v_months
  from generate_series(
         date_trunc('month', v_now at time zone 'Asia/Kolkata') - interval '5 months',
         date_trunc('month', v_now at time zone 'Asia/Kolkata'),
         interval '1 month') as m
  left join (
    select date_trunc('month', g.starts_at at time zone 'Asia/Kolkata') as month, count(*) as games
    from public.my_game_slots() g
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

revoke execute on function public.get_my_stats() from public, anon;
grant execute on function public.get_my_stats() to authenticated;

-- =====================================================================
-- 3. GET_SLOT_PLAYERS: "Who's playing" (usernames only)
--    Only for slots you're allowed to see (same gender rule as the slots
--    table). Never returns names, gender, email or phone. Players who turned
--    off "Show my username in games" appear as "Private player". Friends
--    without the app appear only in the count.
-- =====================================================================
create or replace function public.get_slot_players(p_slot_id uuid)
returns table (username text, avatar_path text, is_private boolean, guests int)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rule  text;
  v_host  uuid;
begin
  select s.gender_rule, s.host_id into v_rule, v_host
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = p_slot_id and (t.status = 'active' or t.owner_id = auth.uid());

  if not found
     or (v_rule = 'men' and public.current_user_gender() is distinct from 'male' and v_host is distinct from auth.uid())
     or (v_rule = 'women' and public.current_user_gender() is distinct from 'female' and v_host is distinct from auth.uid()) then
    return; -- not visible to you: nothing
  end if;

  return query
  with active as (
    select sp.user_id
    from public.spots sp
    join public.bookings b on b.id = sp.booking_id and b.status = 'confirmed'
    where sp.slot_id = p_slot_id and sp.status = 'active'
  )
  select case when p.is_public then p.username end,
         case when p.is_public then p.avatar_path end,
         not p.is_public,
         (select count(*)::int from active where user_id is null) -- friends not on the app
  from (select distinct user_id from active where user_id is not null) a
  join public.profiles p on p.id = a.user_id
  order by p.is_public desc, p.username;

  -- Nobody on the app yet but spots are taken: still report the guests.
  if not found then
    return query select null::text, null::text, false, (select count(*)::int from public.spots sp
      join public.bookings b on b.id = sp.booking_id and b.status = 'confirmed'
      where sp.slot_id = p_slot_id and sp.status = 'active' and sp.user_id is null)
    where exists (select 1 from public.spots where slot_id = p_slot_id and status = 'active');
  end if;
end;
$$;

revoke execute on function public.get_slot_players(uuid) from public, anon;
grant execute on function public.get_slot_players(uuid) to authenticated;
