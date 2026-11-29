-- Favourite turf fix: it showed the LATEST turf when games were tied
-- (1 game at each of two turfs picked the most recent one). Now a turf is
-- your favourite only when you've played there at least twice and more than
-- anywhere else. Everything else in player_stats is unchanged (014).
-- Used by the Profile tab stats card, public profiles and the stats sticker.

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

  -- Favourite turf = where you REGULARLY play: at least 2 played games
  -- there, and more than at any other turf. A tie (e.g. 1 game each at two
  -- turfs) means no favourite yet, instead of just the latest turf.
  with per_turf as (
    select g.turf_id, count(*) as games
    from public.game_slots_for(p_user_id) g
    where g.ends_at <= v_now
    group by g.turf_id
  ), ranked as (
    select turf_id, games, rank() over (order by games desc) as place
    from per_turf
  )
  select t.name, r.games into v_fav_turf, v_fav_count
  from ranked r
  join public.turfs t on t.id = r.turf_id
  where r.place = 1
    and r.games >= 2
    and (select count(*) from ranked where place = 1) = 1;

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

revoke execute on function public.player_stats(uuid) from public, anon, authenticated;
