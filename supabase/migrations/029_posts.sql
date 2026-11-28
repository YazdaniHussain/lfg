-- 029_posts.sql  (Step 17: owner updates)
-- Owners post updates on their turfs (text up to 500 characters + up to 4
-- photos). Everyone can read the updates of active turfs; people who follow
-- the turf get a notification. Writes go through functions, like everything
-- else. Safe to re-run.

-- =====================================================================
-- 1. TABLE
-- =====================================================================
create table if not exists public.turf_posts (
  id          uuid primary key default gen_random_uuid(),
  turf_id     uuid not null references public.turfs (id) on delete cascade,
  owner_id    uuid not null references auth.users (id) on delete cascade,
  body        text check (body is null or char_length(body) between 1 and 500),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 4),
  created_at  timestamptz not null default now(),
  constraint turf_posts_not_empty check (body is not null or cardinality(photo_paths) > 0)
);

create index if not exists turf_posts_turf_idx on public.turf_posts (turf_id, created_at desc);

-- =====================================================================
-- 2. RLS: anyone reads the updates of active turfs (owners also their own
--    hidden turf's). Nobody writes directly; the functions below do.
-- =====================================================================
alter table public.turf_posts enable row level security;

drop policy if exists "turf_posts: read if turf visible" on public.turf_posts;
create policy "turf_posts: read if turf visible" on public.turf_posts
  for select to anon, authenticated
  using (
    owner_id = (select auth.uid())
    or exists (select 1 from public.turfs t where t.id = turf_id and t.status = 'active')
  );

revoke all on public.turf_posts from anon, authenticated;
grant select on public.turf_posts to anon, authenticated;

-- =====================================================================
-- 3. POST AN UPDATE (the turf's owner only)
-- =====================================================================
create or replace function public.create_turf_post(p_turf_id uuid, p_body text, p_photo_paths text[] default '{}')
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_turf     record;
  v_body     text := nullif(trim(coalesce(p_body, '')), '');
  v_photos   text[] := coalesce(p_photo_paths, '{}');
  v_path     text;
  v_id       uuid;
  v_follower record;
begin
  select t.id, t.name, t.status into v_turf
  from public.turfs t where t.id = p_turf_id and t.owner_id = auth.uid();
  if not found then
    raise exception 'This is not your turf.';
  end if;
  if v_turf.status <> 'active' then
    raise exception 'Your turf must be active to post updates.';
  end if;

  if v_body is null and cardinality(v_photos) = 0 then
    raise exception 'Write something or add a photo.';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'Keep the update under 500 characters.';
  end if;
  if cardinality(v_photos) > 4 then
    raise exception 'You can add up to 4 photos.';
  end if;
  -- Each photo must be a file YOU uploaded into your own posts folder.
  foreach v_path in array v_photos loop
    if v_path !~ ('^' || auth.uid()::text || '/posts/[0-9a-f-]{36}\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = v_path) then
      raise exception 'A photo upload didn''t finish. Please add it again.';
    end if;
  end loop;

  -- No spamming followers: at most 10 updates per turf per day.
  if (select count(*) from public.turf_posts
      where turf_id = p_turf_id and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'You can post up to 10 updates a day for one turf.';
  end if;

  insert into public.turf_posts (turf_id, owner_id, body, photo_paths)
  values (p_turf_id, auth.uid(), v_body, v_photos)
  returning id into v_id;

  -- Tell everyone who follows this turf.
  for v_follower in select tf.user_id from public.turf_follows tf where tf.turf_id = p_turf_id loop
    perform public.notify(
      v_follower.user_id, 'turf_post', v_turf.name || ' posted an update',
      coalesce(left(v_body, 90) || case when char_length(v_body) > 90 then '…' else '' end, 'New photos'),
      '/turf/' || p_turf_id
    );
  end loop;

  return v_id;
end;
$$;

revoke execute on function public.create_turf_post(uuid, text, text[]) from public, anon;
grant execute on function public.create_turf_post(uuid, text, text[]) to authenticated;

-- =====================================================================
-- 4. DELETE AN UPDATE (owner only). Returns its photo paths so the app can
--    delete the files from the owner's folder too.
-- =====================================================================
create or replace function public.delete_turf_post(p_post_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_photos text[];
begin
  delete from public.turf_posts
  where id = p_post_id and owner_id = auth.uid()
  returning photo_paths into v_photos;
  if not found then
    raise exception 'Update not found.';
  end if;
  return v_photos;
end;
$$;

revoke execute on function public.delete_turf_post(uuid) from public, anon;
grant execute on function public.delete_turf_post(uuid) to authenticated;
