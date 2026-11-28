-- 030_follows_v2.sql
-- 1. "Following" counts turfs too (players followed + turfs followed), and the
--    Following list shows the turfs.
-- 2. Owners have followers: everyone who follows any of their turfs.
-- 3. Owners can follow turfs too (not their own); turf owners are told when
--    someone follows their turf (so their counts update straight away).
-- Safe to re-run.

-- =====================================================================
-- 1. COUNTS for the Profile tab (yours): followers, following, turfs.
-- =====================================================================
create or replace function public.get_my_follow_counts()
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Please log in.';
  end if;

  return json_build_object(
    'followers', case
      when v_role = 'owner' then (
        select count(distinct tf.user_id) from public.turf_follows tf
        join public.turfs t on t.id = tf.turf_id where t.owner_id = auth.uid())
      else (select count(*) from public.player_follows where followee_id = auth.uid())
    end,
    'following', (select count(*) from public.player_follows where follower_id = auth.uid())
               + (select count(*) from public.turf_follows where user_id = auth.uid()),
    'turfs', (select count(*) from public.turfs where owner_id = auth.uid())
  );
end;
$$;

revoke execute on function public.get_my_follow_counts() from public, anon;
grant execute on function public.get_my_follow_counts() to authenticated;

-- =====================================================================
-- 2. LISTS: players and turfs. p_username null = you (owners have no
--    username). Rows: kind 'player' (ref = username) or 'turf' (ref = turf id).
-- =====================================================================
drop function if exists public.get_follow_list(text, text);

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
      select 'player'::text, p.username, '@' || p.username, p.avatar_path, not p.is_public
      from (
        select tf.user_id, max(tf.created_at) as at
        from public.turf_follows tf join public.turfs t on t.id = tf.turf_id
        where t.owner_id = v_target.id
        group by tf.user_id
      ) f
      join public.profiles p on p.id = f.user_id and p.role = 'player'
      order by f.at desc;
    else
      return query
      select 'player'::text, p.username, '@' || p.username, p.avatar_path, not p.is_public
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

-- =====================================================================
-- 3. FOLLOW A TURF: players and owners (not your own turf). The turf's owner
--    is told about a new follower.
-- =====================================================================
create or replace function public.set_follow_turf(p_turf_id uuid, p_follow boolean)
returns int -- the turf's follower count now
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me    record;
  v_turf  record;
  v_new   int;
  v_count int;
begin
  select id, role, username into v_me from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Please log in.';
  end if;
  select id, name, owner_id, status into v_turf from public.turfs where id = p_turf_id;
  if not found or v_turf.status <> 'active' then
    raise exception 'This turf isn''t available.';
  end if;
  if v_turf.owner_id = v_me.id then
    raise exception 'You can''t follow your own turf.';
  end if;

  if p_follow then
    insert into public.turf_follows (user_id, turf_id) values (v_me.id, p_turf_id) on conflict do nothing;
    get diagnostics v_new = row_count;
    if v_new > 0 then
      perform public.notify(
        v_turf.owner_id, 'turf_follower', 'New follower for ' || v_turf.name,
        coalesce('@' || v_me.username, 'A turf owner') || ' started following ' || v_turf.name || '.',
        '/owner-turf/' || p_turf_id
      );
    end if;
  else
    delete from public.turf_follows where user_id = v_me.id and turf_id = p_turf_id;
  end if;
  select count(*) into v_count from public.turf_follows where turf_id = p_turf_id;
  return v_count;
end;
$$;

revoke execute on function public.set_follow_turf(uuid, boolean) from public, anon;
grant execute on function public.set_follow_turf(uuid, boolean) to authenticated;

-- The turf page's Follow button: count, do I follow, is it mine.
create or replace function public.get_turf_follow(p_turf_id uuid)
returns json
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select json_build_object(
    'followers', (select count(*) from public.turf_follows where turf_id = p_turf_id),
    'i_follow', exists (select 1 from public.turf_follows where turf_id = p_turf_id and user_id = auth.uid()),
    'is_own', exists (select 1 from public.turfs where id = p_turf_id and owner_id = auth.uid())
  );
$$;

revoke execute on function public.get_turf_follow(uuid) from public;
grant execute on function public.get_turf_follow(uuid) to anon, authenticated;

-- =====================================================================
-- 4. PROFILE PAGES: "following" now includes turfs (same as 027 otherwise).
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
    'following', (select count(*) from public.player_follows where follower_id = v_profile.id)
               + (select count(*) from public.turf_follows where user_id = v_profile.id),
    'i_follow', exists (select 1 from public.player_follows where follower_id = auth.uid() and followee_id = v_profile.id)
    );
  end if;

  return json_build_object(
    'username', v_profile.username,
    'avatar_path', v_profile.avatar_path,
    'is_private', not v_profile.is_public,
    'is_me', v_profile.id = auth.uid(),
    'followers', (select count(*) from public.player_follows where followee_id = v_profile.id),
    'following', (select count(*) from public.player_follows where follower_id = v_profile.id)
               + (select count(*) from public.turf_follows where user_id = v_profile.id),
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
