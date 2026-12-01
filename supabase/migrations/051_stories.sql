-- Stories (like Instagram / WhatsApp status).
--
--  * A story = one photo or video (+ optional caption). It disappears 24 hours
--    after posting.
--  * Who sees it (chosen when posting):
--      followers  = everyone who follows me
--      following  = only people I follow
--      list       = one of my own lists ("Football gang"); any number of lists
--    Blocked people (either way) never see each other's stories.
--  * Viewers: the owner sees who viewed and who liked. Likes and comments are
--    allowed for anyone who can see the story. Comments are visible to the
--    owner and to everyone who can see the story; the owner is notified.
--  * Files live in the PRIVATE "stories" bucket at {owner}/{random}.{ext}; a
--    file can only be opened by someone allowed to see its story, and only
--    until it expires.

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.story_lists (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);
create table if not exists public.story_list_members (
  list_id uuid not null references public.story_lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (list_id, user_id)
);

create table if not exists public.stories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  media_path  text not null,
  media_kind  text not null check (media_kind in ('photo', 'video')),
  width       int,
  height      int,
  duration_ms int check (duration_ms is null or duration_ms between 1000 and 60000), -- videos
  caption     text check (caption is null or char_length(caption) <= 200),
  audience    text not null default 'followers' check (audience in ('followers', 'following', 'list')),
  list_id     uuid references public.story_lists (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours',
  constraint stories_list check (audience <> 'list' or list_id is not null)
);
create index if not exists stories_user_idx on public.stories (user_id, created_at desc);
create index if not exists stories_live_idx on public.stories (expires_at);

create table if not exists public.story_views (
  story_id  uuid not null references public.stories (id) on delete cascade,
  viewer_id uuid not null references auth.users (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  liked     boolean not null default false,
  primary key (story_id, viewer_id)
);

create table if not exists public.story_comments (
  id         uuid primary key default gen_random_uuid(),
  story_id   uuid not null references public.stories (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists story_comments_story_idx on public.story_comments (story_id, created_at);

-- Everything goes through the functions below; no direct table access.
alter table public.story_lists enable row level security;
alter table public.story_list_members enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.story_comments enable row level security;

-- The private bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stories', 'stories', false, 52428800, -- PRIVATE, 50 MB
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------
-- Who can see a story?
-- ---------------------------------------------------------------------
-- Is there a block between these two people (either way)?
create or replace function public.blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.conversations c
    where not c.is_group and c.blocked_by is not null
      and c.user_a = least(p_a, p_b) and c.user_b = greatest(p_a, p_b)
  );
$$;
revoke execute on function public.blocked_between(uuid, uuid) from public, anon, authenticated;

create or replace function public.can_see_story(p_story public.stories, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_viewer is not null and (
    p_story.user_id = p_viewer
    or (
      p_story.expires_at > now()
      and not public.blocked_between(p_story.user_id, p_viewer)
      and case p_story.audience
            when 'followers' then exists (select 1 from public.player_follows f where f.follower_id = p_viewer and f.followee_id = p_story.user_id)
            when 'following' then exists (select 1 from public.player_follows f where f.follower_id = p_story.user_id and f.followee_id = p_viewer)
            when 'list' then exists (select 1 from public.story_list_members m where m.list_id = p_story.list_id and m.user_id = p_viewer)
            else false
          end
    )
  );
$$;
revoke execute on function public.can_see_story(public.stories, uuid) from public, anon, authenticated;

-- Storage: open a story file only if you may see that story (owner: always).
create or replace function public.can_open_story_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.stories s where s.media_path = p_name and public.can_see_story(s, auth.uid()));
$$;
revoke execute on function public.can_open_story_file(text) from public, anon;
grant execute on function public.can_open_story_file(text) to authenticated;

drop policy if exists "stories: upload own folder" on storage.objects;
create policy "stories: upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'stories' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "stories: read if allowed" on storage.objects;
create policy "stories: read if allowed" on storage.objects
  for select to authenticated
  using (bucket_id = 'stories' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.can_open_story_file(name)));
drop policy if exists "stories: delete own files" on storage.objects;
create policy "stories: delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'stories' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- How a person shows up on stories: @username (owners: their name).
create or replace function public.story_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when p.username is not null then '@' || p.username else p.full_name end from public.profiles p where p.id = p_user;
$$;
revoke execute on function public.story_name(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Posting and deleting
-- ---------------------------------------------------------------------
create or replace function public.post_story(
  p_media_path  text,
  p_media_kind  text,
  p_width       int,
  p_height      int,
  p_duration_ms int,
  p_caption     text,
  p_audience    text,
  p_list_id     uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;
  if p_media_path is null or p_media_path not like auth.uid()::text || '/%' then
    raise exception 'Upload the photo or video first.';
  end if;
  if p_audience = 'list' and not exists (select 1 from public.story_lists where id = p_list_id and owner_id = auth.uid()) then
    raise exception 'Pick one of your lists.';
  end if;
  if (select count(*) from public.stories where user_id = auth.uid() and created_at > now() - interval '24 hours') >= 50 then
    raise exception 'You can post up to 50 stories a day.';
  end if;
  insert into public.stories (user_id, media_path, media_kind, width, height, duration_ms, caption, audience, list_id)
  values (auth.uid(), p_media_path, p_media_kind, p_width, p_height,
          case when p_media_kind = 'video' then least(greatest(coalesce(p_duration_ms, 15000), 1000), 60000) end,
          nullif(btrim(coalesce(p_caption, '')), ''), coalesce(p_audience, 'followers'),
          case when p_audience = 'list' then p_list_id end)
  returning id into v_id;
  return v_id;
end;
$$;

-- Returns the file path, so the app can delete the file too.
create or replace function public.delete_story(p_story_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_path text;
begin
  delete from public.stories where id = p_story_id and user_id = auth.uid() returning media_path into v_path;
  if v_path is null then
    raise exception 'Story not found.';
  end if;
  return v_path;
end;
$$;

-- ---------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------
-- The rings at the top of Chats: me first (if I have a story), then people
-- with stories I haven't seen, newest first, then the rest.
create or replace function public.get_story_feed()
returns table (user_id uuid, name text, avatar_path text, stories int, latest_at timestamptz, all_seen boolean, is_me boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with visible as (
    select s.*,
           exists (select 1 from public.story_views v where v.story_id = s.id and v.viewer_id = auth.uid()) as seen
    from public.stories s
    where s.expires_at > now() and public.can_see_story(s, auth.uid())
  )
  select v.user_id, public.story_name(v.user_id), p.avatar_path, count(*)::int, max(v.created_at),
         bool_and(v.seen or v.user_id = auth.uid()), v.user_id = auth.uid()
  from visible v
  join public.profiles p on p.id = v.user_id
  group by v.user_id, p.avatar_path
  order by (v.user_id = auth.uid()) desc, bool_and(v.seen or v.user_id = auth.uid()), max(v.created_at) desc;
$$;

-- One person's live stories (oldest first, like Instagram), with my view /
-- like state. Owners also get view and like counts.
create or replace function public.get_user_stories(p_user_id uuid)
returns table (
  id          uuid,
  media_path  text,
  media_kind  text,
  width       int,
  height      int,
  duration_ms int,
  caption     text,
  audience    text,
  list_name   text,
  created_at  timestamptz,
  expires_at  timestamptz,
  seen        boolean,
  liked       boolean,
  comments    int,
  views       int,   -- owner only
  likes       int    -- owner only
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id, s.media_path, s.media_kind, s.width, s.height, s.duration_ms, s.caption, s.audience,
         case when s.user_id = auth.uid() then (select l.name from public.story_lists l where l.id = s.list_id) end,
         s.created_at, s.expires_at,
         coalesce(v.viewer_id is not null, false), coalesce(v.liked, false),
         (select count(*)::int from public.story_comments c where c.story_id = s.id),
         case when s.user_id = auth.uid() then (select count(*)::int from public.story_views x where x.story_id = s.id and x.viewer_id <> auth.uid()) end,
         case when s.user_id = auth.uid() then (select count(*)::int from public.story_views x where x.story_id = s.id and x.liked) end
  from public.stories s
  left join public.story_views v on v.story_id = s.id and v.viewer_id = auth.uid()
  where s.user_id = p_user_id and s.expires_at > now() and public.can_see_story(s, auth.uid())
  order by s.created_at;
$$;

create or replace function public.mark_story_viewed(p_story_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.stories%rowtype;
begin
  select * into v_s from public.stories where id = p_story_id;
  if not found or not public.can_see_story(v_s, auth.uid()) then
    return;
  end if;
  insert into public.story_views (story_id, viewer_id) values (p_story_id, auth.uid()) on conflict do nothing;
end;
$$;

create or replace function public.like_story(p_story_id uuid, p_like boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.stories%rowtype;
begin
  select * into v_s from public.stories where id = p_story_id;
  if not found or not public.can_see_story(v_s, auth.uid()) then
    raise exception 'This story isn''t available.';
  end if;
  insert into public.story_views (story_id, viewer_id, liked) values (p_story_id, auth.uid(), p_like)
  on conflict (story_id, viewer_id) do update set liked = excluded.liked;
end;
$$;

create or replace function public.comment_story(p_story_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.stories%rowtype;
begin
  select * into v_s from public.stories where id = p_story_id;
  if not found or not public.can_see_story(v_s, auth.uid()) then
    raise exception 'This story isn''t available.';
  end if;
  if (select count(*) from public.story_comments where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Slow down a little.';
  end if;
  insert into public.story_comments (story_id, user_id, body) values (p_story_id, auth.uid(), btrim(p_body));
  if v_s.user_id <> auth.uid() then
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_s.user_id, 'story_comment', 'New comment on your story',
            public.story_name(auth.uid()) || ': ' || left(btrim(p_body), 80), '/story/' || v_s.user_id);
  end if;
end;
$$;

create or replace function public.get_story_comments(p_story_id uuid)
returns table (id uuid, user_id uuid, name text, avatar_path text, body text, created_at timestamptz, mine boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id, c.user_id, public.story_name(c.user_id), p.avatar_path, c.body, c.created_at, c.user_id = auth.uid()
  from public.story_comments c
  join public.stories s on s.id = c.story_id
  join public.profiles p on p.id = c.user_id
  where c.story_id = p_story_id and public.can_see_story(s, auth.uid())
    and not public.blocked_between(c.user_id, auth.uid())
  order by c.created_at;
$$;

-- Delete a comment: its writer, or the story's owner.
create or replace function public.delete_story_comment(p_comment_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.story_comments c
  using public.stories s
  where c.id = p_comment_id and s.id = c.story_id and (c.user_id = auth.uid() or s.user_id = auth.uid());
$$;

-- Owner only: who viewed (and liked).
create or replace function public.get_story_viewers(p_story_id uuid)
returns table (user_id uuid, name text, avatar_path text, viewed_at timestamptz, liked boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select v.viewer_id, public.story_name(v.viewer_id), p.avatar_path, v.viewed_at, v.liked
  from public.story_views v
  join public.stories s on s.id = v.story_id
  join public.profiles p on p.id = v.viewer_id
  where v.story_id = p_story_id and s.user_id = auth.uid() and v.viewer_id <> auth.uid()
  order by v.liked desc, v.viewed_at desc;
$$;

-- ---------------------------------------------------------------------
-- My lists ("Close friends", "Football gang"...)
-- ---------------------------------------------------------------------
create or replace function public.get_my_story_lists()
returns table (id uuid, name text, members int, usernames text[])
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select l.id, l.name, count(m.user_id)::int, coalesce(array_agg(p.username order by p.username) filter (where p.username is not null), '{}')
  from public.story_lists l
  left join public.story_list_members m on m.list_id = l.id
  left join public.profiles p on p.id = m.user_id
  where l.owner_id = auth.uid()
  group by l.id
  order by l.created_at;
$$;

-- Create (p_list_id null) or update a list: its name and exact members.
create or replace function public.save_story_list(p_list_id uuid, p_name text, p_usernames text[])
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id  uuid := p_list_id;
  v_ids uuid[] := public.users_by_usernames(coalesce(p_usernames, '{}'));
begin
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then
    raise exception 'Give the list a name (up to 40 characters).';
  end if;
  if v_id is null then
    if (select count(*) from public.story_lists where owner_id = auth.uid()) >= 30 then
      raise exception 'You can have up to 30 lists.';
    end if;
    insert into public.story_lists (owner_id, name) values (auth.uid(), btrim(p_name)) returning id into v_id;
  else
    update public.story_lists set name = btrim(p_name) where id = v_id and owner_id = auth.uid();
    if not found then
      raise exception 'List not found.';
    end if;
    delete from public.story_list_members where list_id = v_id;
  end if;
  insert into public.story_list_members (list_id, user_id)
  select v_id, u from unnest(v_ids) u where u <> auth.uid()
  on conflict do nothing;
  return v_id;
end;
$$;

create or replace function public.delete_story_list(p_list_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.story_lists where id = p_list_id and owner_id = auth.uid();
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'post_story(text, text, int, int, int, text, text, uuid)', 'delete_story(uuid)', 'get_story_feed()',
    'get_user_stories(uuid)', 'mark_story_viewed(uuid)', 'like_story(uuid, boolean)', 'comment_story(uuid, text)',
    'get_story_comments(uuid)', 'delete_story_comment(uuid)', 'get_story_viewers(uuid)', 'get_my_story_lists()',
    'save_story_list(uuid, text, text[])', 'delete_story_list(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
