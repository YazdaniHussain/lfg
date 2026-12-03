-- 055: turf owners can follow players.
--
-- Why: a player's story for "All followers" goes to people who follow that
-- player. Owners couldn't follow players, so they never saw players' stories
-- (a player following your TURF doesn't make you their follower, same as
-- Instagram: following is one way).
--
--  * set_follow_player: players AND owners can follow a player.
--  * The "new follower" notice names an owner by their name and opens their
--    owner page (owners have no @username).
--  * Followers lists show owners too (kind 'owner', opens /owner/<id>).
--  * "@arjun is playing, spots open" notices go to players only (owners
--    can't join games).
--
-- Run this whole file once in the Supabase SQL Editor.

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
  select id, role, username, full_name into v_me from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Please log in.';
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
        case when v_me.role = 'owner' then v_me.full_name || ' (turf owner)' else '@' || v_me.username end
          || ' started following you.',
        case when v_me.role = 'owner' then '/owner/' || v_me.id else '/u/' || v_me.username end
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

-- Lists: same as 030, but a player's followers can now include owners.
create or replace function public.get_follow_list(p_username text, p_kind text)
returns table (kind text, ref text, label text, avatar_path text, is_private boolean)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_target record;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;

  if p_username is null then
    select pr.id, pr.role, pr.is_public into v_target from public.profiles pr where pr.id = auth.uid();
  else
    select pr.id, pr.role, pr.is_public into v_target from public.profiles pr
    where pr.role = 'player' and pr.username = lower(trim(p_username));
  end if;
  if not found or (not v_target.is_public and v_target.id <> auth.uid()) then
    return; -- unknown, or someone else's private account
  end if;

  if p_kind = 'followers' then
    if v_target.role = 'owner' then
      -- An owner's followers: everyone who follows any of their turfs.
      return query
      select case when p.role = 'owner' then 'owner' else 'player' end::text,
             case when p.role = 'owner' then p.id::text else p.username end,
             case when p.role = 'owner' then p.full_name else '@' || p.username end,
             p.avatar_path, not p.is_public
      from (
        select tf.user_id, max(tf.created_at) as at
        from public.turf_follows tf join public.turfs t on t.id = tf.turf_id
        where t.owner_id = v_target.id
        group by tf.user_id
      ) f
      join public.profiles p on p.id = f.user_id
      order by f.at desc;
    else
      return query
      select case when p.role = 'owner' then 'owner' else 'player' end::text,
             case when p.role = 'owner' then p.id::text else p.username end,
             case when p.role = 'owner' then p.full_name else '@' || p.username end,
             p.avatar_path, not p.is_public
      from public.player_follows f join public.profiles p on p.id = f.follower_id
      where f.followee_id = v_target.id
      order by f.created_at desc;
    end if;
  else
    -- Following: players and turfs, newest first.
    return query
    select x.kind, x.ref, x.label, x.avatar_path, x.is_private
    from (
      select 'player'::text as kind, p.username as ref, '@' || p.username as label, p.avatar_path,
             not p.is_public as is_private, f.created_at as at
      from public.player_follows f join public.profiles p on p.id = f.followee_id
      where f.follower_id = v_target.id
      union all
      select 'turf'::text, t.id::text, t.name, t.photo_paths[1], false, tf.created_at
      from public.turf_follows tf join public.turfs t on t.id = tf.turf_id
      where tf.user_id = v_target.id and t.status = 'active'
    ) x
    order by x.at desc;
  end if;
end;
$$;
revoke execute on function public.get_follow_list(text, text) from public, anon;
grant execute on function public.get_follow_list(text, text) to authenticated;

-- Game notices: players only (owners can't join games).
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
        and p.role = 'player'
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
