-- 031_owner_profile.sql
-- A public profile page for turf owners (like the players' one): photo, name,
-- bio, Turfs · Followers · Players hosted, games hosted, and their turfs.
-- Never the owner's phone or email. Safe to re-run.

create or replace function public.get_owner_profile(p_owner_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner record;
begin
  select p.id, p.full_name, p.avatar_path, p.bio, p.created_at into v_owner
  from public.profiles p
  where p.id = p_owner_id and p.role = 'owner';
  if not found then
    return null;
  end if;

  return json_build_object(
    'id', v_owner.id,
    'name', v_owner.full_name,
    'avatar_path', v_owner.avatar_path,
    'bio', v_owner.bio,
    'member_since', to_char(v_owner.created_at at time zone 'Asia/Kolkata', 'Mon YYYY'),
    'is_me', v_owner.id = auth.uid(),
    -- Everyone following any of their turfs (each person once).
    'followers', (
      select count(distinct tf.user_id) from public.turf_follows tf
      join public.turfs t on t.id = tf.turf_id
      where t.owner_id = v_owner.id),
    -- Past games at their turfs that had players, and how many players came.
    'games_hosted', (
      select count(*) from public.slots s
      join public.turfs t on t.id = s.turf_id
      where t.owner_id = v_owner.id and s.ends_at <= now() and s.booked_count > 0),
    'players_hosted', (
      select count(*) from public.spots sp
      join public.bookings b on b.id = sp.booking_id and b.status = 'confirmed'
      join public.slots s on s.id = sp.slot_id
      join public.turfs t on t.id = s.turf_id
      where t.owner_id = v_owner.id and s.ends_at <= now() and sp.status = 'active'),
    -- Their active turfs (what players can open), with photo and rating.
    'turfs', coalesce((
      select json_agg(json_build_object(
               'id', t.id, 'name', t.name, 'sports', t.sports, 'photo_path', t.photo_paths[1],
               'rating_sum', t.rating_sum, 'rating_count', t.rating_count)
             order by t.created_at)
      from public.turfs t
      where t.owner_id = v_owner.id and (t.status = 'active' or v_owner.id = auth.uid())
    ), '[]'::json)
  );
end;
$$;

revoke execute on function public.get_owner_profile(uuid) from public;
grant execute on function public.get_owner_profile(uuid) to anon, authenticated;
