-- 056: posts (like Instagram posts), for players and owners.
--
--  * A post = 1 to 5 photos + an optional caption + an optional turf tag.
--    Tagged: it also shows on that turf's page. Not tagged: only on the
--    person's profile (and in their followers' feed).
--  * Who sees a post: everyone logged in for public accounts and owners;
--    a private account's posts only for its followers. Blocked people never
--    see each other's posts.
--  * Likes (anyone who can see it), comments (deleted by the writer or the
--    post's author), share = a link (WhatsApp, copy, or into an LFG chat).
--  * A turf's owner can remove their turf's tag from someone's post.
--  * Photos live in the PRIVATE "posts" bucket at {author}/{random}.jpg and
--    open only for people who may see the post (short-lived signed links).
--  * Everything goes through the functions below; no direct table access.
--
-- Run this whole file once in the Supabase SQL Editor.

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  caption     text check (caption is null or char_length(caption) <= 2000),
  media_paths text[] not null check (cardinality(media_paths) between 1 and 5),
  ratio       real not null default 1 check (ratio between 0.5 and 2), -- width / height of the photos
  turf_id     uuid references public.turfs (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists posts_user_idx on public.posts (user_id, created_at desc);
create index if not exists posts_turf_idx on public.posts (turf_id, created_at desc) where turf_id is not null;
create index if not exists posts_created_idx on public.posts (created_at desc);

create table if not exists public.post_likes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
revoke all on public.posts, public.post_likes, public.post_comments from anon, authenticated;

-- The private bucket (photos only, 15 MB each).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', false, 15728640, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------
-- Who can see a post?
-- ---------------------------------------------------------------------
create or replace function public.can_see_post(p_post public.posts, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_viewer is not null and (
    p_post.user_id = p_viewer
    or (
      not public.blocked_between(p_post.user_id, p_viewer)
      and (
        exists (select 1 from public.profiles a where a.id = p_post.user_id and (a.is_public or a.role = 'owner'))
        or exists (select 1 from public.player_follows f where f.follower_id = p_viewer and f.followee_id = p_post.user_id)
      )
    )
  );
$$;
revoke execute on function public.can_see_post(public.posts, uuid) from public, anon, authenticated;

-- Storage: open a post photo only if you may see that post (your own: always).
-- (A SECURITY DEFINER function, because storage rules can't read the tables.)
create or replace function public.can_open_post_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.posts p where p_name = any (p.media_paths) and public.can_see_post(p, auth.uid()));
$$;
revoke execute on function public.can_open_post_file(text) from public, anon;
grant execute on function public.can_open_post_file(text) to authenticated;

drop policy if exists "posts: upload own folder" on storage.objects;
create policy "posts: upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "posts: read if allowed" on storage.objects;
create policy "posts: read if allowed" on storage.objects
  for select to authenticated
  using (bucket_id = 'posts' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.can_open_post_file(name)));
drop policy if exists "posts: delete own files" on storage.objects;
create policy "posts: delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- One post as the app shows it (internal)
-- ---------------------------------------------------------------------
create or replace function public.post_card(p_post public.posts)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.profiles%rowtype;
  v_t public.turfs%rowtype;
begin
  select * into v_a from public.profiles where id = p_post.user_id;
  select * into v_t from public.turfs where id = p_post.turf_id and status = 'active';
  return jsonb_build_object(
    'id', p_post.id,
    'user_id', p_post.user_id,
    'author', public.story_name(p_post.user_id), -- @username, or an owner's name
    'username', v_a.username,
    'is_owner', v_a.role = 'owner',
    'avatar_path', v_a.avatar_path,
    'caption', p_post.caption,
    'media_paths', p_post.media_paths,
    'ratio', p_post.ratio,
    'turf_id', v_t.id,
    'turf_name', v_t.name,
    'likes', (select count(*) from public.post_likes l where l.post_id = p_post.id),
    'comments', (select count(*) from public.post_comments c where c.post_id = p_post.id),
    'liked', exists (select 1 from public.post_likes l where l.post_id = p_post.id and l.user_id = auth.uid()),
    'mine', p_post.user_id = auth.uid(),
    'turf_mine', v_t.owner_id is not null and v_t.owner_id = auth.uid(),
    'created_at', p_post.created_at
  );
end;
$$;
revoke execute on function public.post_card(public.posts) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Post / delete / untag
-- ---------------------------------------------------------------------
create or replace function public.create_post(p_caption text, p_media_paths text[], p_ratio real, p_turf_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me    uuid := auth.uid();
  v_id    uuid;
  v_owner uuid;
  v_name  text;
begin
  if v_me is null then
    raise exception 'Please log in.';
  end if;
  if coalesce(cardinality(p_media_paths), 0) not between 1 and 5 then
    raise exception 'Add 1 to 5 photos.';
  end if;
  if exists (select 1 from unnest(p_media_paths) p where p not like v_me::text || '/%') then
    raise exception 'Upload your photos first.';
  end if;
  if char_length(coalesce(p_caption, '')) > 2000 then
    raise exception 'The caption can be up to 2000 characters.';
  end if;
  if p_turf_id is not null then
    select owner_id, name into v_owner, v_name from public.turfs where id = p_turf_id and status = 'active';
    if not found then
      raise exception 'That turf isn''t available to tag.';
    end if;
  end if;
  if (select count(*) from public.posts where user_id = v_me and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'You can post up to 30 times a day.';
  end if;

  insert into public.posts (user_id, caption, media_paths, ratio, turf_id)
  values (v_me, nullif(btrim(coalesce(p_caption, '')), ''), p_media_paths,
          least(greatest(coalesce(p_ratio, 1), 0.8), 1.91), p_turf_id)
  returning id into v_id;

  -- tell the turf's owner they were tagged (not when it's their own post)
  if v_owner is not null and v_owner <> v_me then
    perform public.notify(v_owner, 'post_tag', 'Your turf was tagged',
      public.story_name(v_me) || ' tagged ' || v_name || ' in a post.', '/post/' || v_id);
  end if;
  return v_id;
end;
$$;

-- Delete my post; returns its photo paths so the app removes the files.
create or replace function public.delete_post(p_post_id uuid)
returns text[]
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.posts where id = p_post_id and user_id = auth.uid() returning media_paths;
$$;

-- The tagged turf's owner removes the tag (the post stays on the profile).
create or replace function public.untag_post(p_post_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.posts p set turf_id = null
  from public.turfs t
  where p.id = p_post_id and t.id = p.turf_id and t.owner_id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------
create or replace function public.get_post(p_post_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.post_card(p) from public.posts p where p.id = p_post_id and public.can_see_post(p, auth.uid());
$$;

-- Someone's posts (by id for owners, by @username for players), newest first.
create or replace function public.get_user_posts(p_user_id uuid, p_username text)
returns setof jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.post_card(p)
  from public.posts p
  where p.user_id = coalesce(p_user_id, (select id from public.profiles where username = lower(btrim(p_username))))
    and public.can_see_post(p, auth.uid())
  order by p.created_at desc
  limit 120;
$$;

-- Posts tagged with a turf, newest first.
create or replace function public.get_turf_posts(p_turf_id uuid, p_limit int default 30)
returns setof jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.post_card(p)
  from public.posts p
  where p.turf_id = p_turf_id and public.can_see_post(p, auth.uid())
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

-- My feed: my posts + people I follow + owners of turfs I follow + posts
-- tagged with turfs I follow. 20 at a time, older ones with p_before.
create or replace function public.get_feed(p_before timestamptz default null, p_limit int default 20)
returns setof jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.post_card(p)
  from public.posts p
  where p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and (
      p.user_id = auth.uid()
      or p.user_id in (select f.followee_id from public.player_follows f where f.follower_id = auth.uid())
      or p.user_id in (select t.owner_id from public.turf_follows tf join public.turfs t on t.id = tf.turf_id where tf.user_id = auth.uid())
      or p.turf_id in (select tf.turf_id from public.turf_follows tf where tf.user_id = auth.uid())
    )
    and public.can_see_post(p, auth.uid())
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- ---------------------------------------------------------------------
-- Likes and comments
-- ---------------------------------------------------------------------
create or replace function public.like_post(p_post_id uuid, p_like boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_p   public.posts%rowtype;
  v_new int;
begin
  select * into v_p from public.posts where id = p_post_id;
  if not found or not public.can_see_post(v_p, auth.uid()) then
    raise exception 'This post isn''t available.';
  end if;
  if p_like then
    insert into public.post_likes (post_id, user_id) values (p_post_id, auth.uid()) on conflict do nothing;
    get diagnostics v_new = row_count;
    -- only the first like tells the author (liking again after unliking doesn't spam)
    if v_new > 0 and v_p.user_id <> auth.uid() and not exists (
      select 1 from public.notifications n
      where n.user_id = v_p.user_id and n.kind = 'post_like' and n.link = '/post/' || p_post_id
        and n.body like public.story_name(auth.uid()) || ' %'
    ) then
      perform public.notify(v_p.user_id, 'post_like', 'New like',
        public.story_name(auth.uid()) || ' liked your post.', '/post/' || p_post_id);
    end if;
  else
    delete from public.post_likes where post_id = p_post_id and user_id = auth.uid();
  end if;
end;
$$;

create or replace function public.get_post_likers(p_post_id uuid)
returns table (user_id uuid, name text, username text, is_owner boolean, avatar_path text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select l.user_id, public.story_name(l.user_id), a.username, a.role = 'owner', a.avatar_path
  from public.post_likes l
  join public.posts p on p.id = l.post_id
  join public.profiles a on a.id = l.user_id
  where l.post_id = p_post_id and public.can_see_post(p, auth.uid())
    and not public.blocked_between(l.user_id, auth.uid())
  order by l.created_at desc
  limit 500;
$$;

create or replace function public.comment_post(p_post_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_p public.posts%rowtype;
begin
  select * into v_p from public.posts where id = p_post_id;
  if not found or not public.can_see_post(v_p, auth.uid()) then
    raise exception 'This post isn''t available.';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 500 then
    raise exception 'Write a comment (up to 500 characters).';
  end if;
  if (select count(*) from public.post_comments where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Slow down a little.';
  end if;
  insert into public.post_comments (post_id, user_id, body) values (p_post_id, auth.uid(), btrim(p_body));
  if v_p.user_id <> auth.uid() then
    perform public.notify(v_p.user_id, 'post_comment', 'New comment',
      public.story_name(auth.uid()) || ': ' || left(btrim(p_body), 80), '/post/' || p_post_id);
  end if;
end;
$$;

create or replace function public.get_post_comments(p_post_id uuid)
returns table (id uuid, user_id uuid, name text, username text, is_owner boolean, avatar_path text,
               body text, created_at timestamptz, can_delete boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id, c.user_id, public.story_name(c.user_id), a.username, a.role = 'owner', a.avatar_path, c.body, c.created_at,
         c.user_id = auth.uid() or p.user_id = auth.uid()
  from public.post_comments c
  join public.posts p on p.id = c.post_id
  join public.profiles a on a.id = c.user_id
  where c.post_id = p_post_id and public.can_see_post(p, auth.uid())
    and not public.blocked_between(c.user_id, auth.uid())
  order by c.created_at
  limit 500;
$$;

-- Delete a comment: its writer, or the post's author.
create or replace function public.delete_post_comment(p_comment_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.post_comments c
  using public.posts p
  where c.id = p_comment_id and p.id = c.post_id and (c.user_id = auth.uid() or p.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- Grants (logged-in users only)
-- ---------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'create_post(text, text[], real, uuid)',
    'delete_post(uuid)',
    'untag_post(uuid)',
    'get_post(uuid)',
    'get_user_posts(uuid, text)',
    'get_turf_posts(uuid, int)',
    'get_feed(timestamptz, int)',
    'like_post(uuid, boolean)',
    'get_post_likers(uuid)',
    'comment_post(uuid, text)',
    'get_post_comments(uuid)',
    'delete_post_comment(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
