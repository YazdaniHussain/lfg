-- Favourite turf v2 (replaces the rule from 034): recency-weighted repeats.
-- 034 gave no favourite on a tie (e.g. 2 games at each of two turfs). Now
-- every game counts by how recent it is (halves every 30 days), the highest
-- total wins, and the turf needs at least 2 games. Always one clear answer,
-- and it follows where you play now. The rest of player_stats is unchanged.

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

  -- Favourite turf = the turf you keep going back to, these days.
  -- Each played game counts by how recent it is: 1 today, 1/2 after 30 days,
  -- 1/4 after 60 days... The turf with the highest total wins, and you must
  -- have played there at least twice (a repeat turf). So 2 games at each of
  -- two turfs is not a clash: the one you've been playing at more recently
  -- wins. Exact ties (practically impossible) go to more games, then the
  -- most recent game.
  select t.name, p.games into v_fav_turf, v_fav_count
  from (
    select g.turf_id,
           count(*) as games,
           sum(power(0.5, extract(epoch from v_now - g.ends_at) / (30 * 86400))) as score,
           max(g.ends_at) as last_played
    from public.game_slots_for(p_user_id) g
    where g.ends_at <= v_now
    group by g.turf_id
  ) p
  join public.turfs t on t.id = p.turf_id
  where p.games >= 2
  order by p.score desc, p.games desc, p.last_played desc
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

revoke execute on function public.player_stats(uuid) from public, anon, authenticated;
