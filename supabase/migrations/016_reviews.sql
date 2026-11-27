-- 016_reviews.sql  (Step 15)
-- Reviews: optional, only after a game you actually played. 1-5 stars,
-- optional text and up to 3 photos (in your own folder of the "media" bucket).
-- Photos show on the turf page ("Players who played here") and your profile.
-- Safe to re-run.

-- =====================================================================
-- 1. TABLE
--    One review per player per booking: the payer and each friend who joined
--    that booking with its code can each rate the game once.
-- =====================================================================
create table if not exists public.reviews (
  id          uuid primary key default gen_random_uuid(),
  turf_id     uuid not null references public.turfs (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  stars       int not null check (stars between 1 and 5),
  body        text check (body is null or char_length(body) between 1 and 500),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 3),
  created_at  timestamptz not null default now(),
  unique (booking_id, user_id)
);

create index if not exists reviews_turf_idx on public.reviews (turf_id, created_at desc);
create index if not exists reviews_user_idx on public.reviews (user_id, created_at desc);

alter table public.reviews enable row level security;

-- The app reads only YOUR reviews directly (to know which games you've rated).
-- Everyone else's come through get_turf_reviews(), which hides private
-- players' names. All writes go through add_review / delete_review.
drop policy if exists "reviews: read own" on public.reviews;
create policy "reviews: read own" on public.reviews
  for select to authenticated
  using (user_id = auth.uid());

revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to authenticated;

-- =====================================================================
-- 2. RATING ON EACH TURF
--    Kept as a running total (sum + count) on the turf row, so Home tiles
--    get the average with the turfs they already load: average = sum / count.
--    Only changed inside add_review / delete_review.
-- =====================================================================
alter table public.turfs add column if not exists rating_sum   int not null default 0 check (rating_sum >= 0);
alter table public.turfs add column if not exists rating_count int not null default 0 check (rating_count >= 0);

grant select (rating_sum, rating_count) on public.turfs to anon, authenticated;

-- =====================================================================
-- 3. ADD_REVIEW
-- =====================================================================
create or replace function public.add_review(
  p_booking_id  uuid,
  p_stars       int,
  p_body        text default null,
  p_photo_paths text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_body   text := nullif(trim(coalesce(p_body, '')), '');
  v_photos text[] := coalesce(p_photo_paths, '{}');
  v_turf   uuid;
  v_path   text;
  v_id     uuid;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;
  if p_stars is null or p_stars not between 1 and 5 then
    raise exception 'Pick 1 to 5 stars.';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'Keep your review under 500 characters.';
  end if;
  if cardinality(v_photos) > 3 then
    raise exception 'You can add up to 3 photos.';
  end if;

  -- You must have held a spot in this booking, and the game must be over.
  select s.turf_id into v_turf
  from public.bookings b
  join public.slots s on s.id = b.slot_id
  where b.id = p_booking_id
    and b.status = 'confirmed'
    and not b.no_show
    and s.ends_at <= now()
    and exists (
      select 1 from public.spots sp
      where sp.booking_id = b.id and sp.user_id = auth.uid() and sp.status = 'active'
    );
  if not found then
    raise exception 'You can rate a turf only after a game you played there.';
  end if;

  -- Each photo must be a file YOU uploaded into your own reviews folder.
  foreach v_path in array v_photos loop
    if v_path !~ ('^' || auth.uid()::text || '/reviews/[0-9a-f-]{36}\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = v_path) then
      raise exception 'One of the photos didn''t upload. Please add it again.';
    end if;
  end loop;

  begin
    insert into public.reviews (turf_id, user_id, booking_id, stars, body, photo_paths)
    values (v_turf, auth.uid(), p_booking_id, p_stars, v_body, v_photos)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'You already rated this game.';
  end;

  -- "+ stars, + 1" in one UPDATE: the row lock makes two reviews at the same
  -- moment add up correctly instead of overwriting each other.
  update public.turfs
  set rating_sum = rating_sum + p_stars, rating_count = rating_count + 1
  where id = v_turf;

  return v_id;
end;
$$;

revoke execute on function public.add_review(uuid, int, text, text[]) from public, anon;
grant execute on function public.add_review(uuid, int, text, text[]) to authenticated;

-- =====================================================================
-- 4. DELETE_REVIEW: remove your own review. Returns its photo paths so the
--    app can delete the files from your folder too.
-- =====================================================================
create or replace function public.delete_review(p_review_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_review record;
begin
  delete from public.reviews
  where id = p_review_id and user_id = auth.uid()
  returning turf_id, stars, photo_paths into v_review;

  if not found then
    raise exception 'Review not found.';
  end if;

  update public.turfs
  set rating_sum = greatest(0, rating_sum - v_review.stars),
      rating_count = greatest(0, rating_count - 1)
  where id = v_review.turf_id;

  return v_review.photo_paths;
end;
$$;

revoke execute on function public.delete_review(uuid) from public, anon;
grant execute on function public.delete_review(uuid) to authenticated;

-- =====================================================================
-- 5. GET_TURF_REVIEWS: latest reviews for a turf page (anyone, even logged
--    out). Shows @username + avatar, or "Private player" for private accounts.
--    Never names, gender, email or phone.
-- =====================================================================
create or replace function public.get_turf_reviews(p_turf_id uuid, p_limit int default 30)
returns table (
  id uuid, stars int, body text, photo_paths text[], created_at timestamptz,
  username text, avatar_path text, is_private boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id, r.stars, r.body, r.photo_paths, r.created_at,
         case when p.is_public then p.username end,
         case when p.is_public then p.avatar_path end,
         not p.is_public
  from public.reviews r
  join public.turfs t on t.id = r.turf_id
  join public.profiles p on p.id = r.user_id
  where r.turf_id = p_turf_id
    and (t.status = 'active' or t.owner_id = auth.uid())
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

revoke execute on function public.get_turf_reviews(uuid, int) from public;
grant execute on function public.get_turf_reviews(uuid, int) to anon, authenticated;

-- =====================================================================
-- 6. PROFILE PAGES now include the player's review photos (public accounts,
--    or your own). Same as 014 otherwise.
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
