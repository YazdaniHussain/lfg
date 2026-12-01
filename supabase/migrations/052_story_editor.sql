-- Story editor, part 1.
--
--  * A story is now a LAYOUT: a background + pieces (photos / videos placed,
--    zoomed and turned anywhere, text, drawings) that every phone redraws the
--    same way. The files of all pieces are listed in media_paths; a story's
--    files can only be opened by people allowed to see it.
--  * Drafts: unfinished stories, kept 7 days, then gone.
--  * Archive: every story I posted (also after the 24 hours), with views and
--    likes.

alter table public.stories add column if not exists layout jsonb check (layout is null or pg_column_size(layout) < 200000);
alter table public.stories add column if not exists media_paths text[] not null default '{}';
alter table public.stories alter column media_path drop not null;   -- "Create" stories have no photo
alter table public.stories drop constraint if exists stories_media_kind_check;
alter table public.stories add constraint stories_media_kind_check check (media_kind in ('photo', 'video', 'layout'));
update public.stories set media_paths = array[media_path] where media_path is not null and media_paths = '{}';

create table if not exists public.story_drafts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  layout      jsonb not null check (pg_column_size(layout) < 200000),
  media_paths text[] not null default '{}',
  updated_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days'
);
create index if not exists story_drafts_user_idx on public.story_drafts (user_id, updated_at desc);
alter table public.story_drafts enable row level security;
drop policy if exists "story_drafts: own" on public.story_drafts;
create policy "story_drafts: own" on public.story_drafts
  for select to authenticated using (user_id = (select auth.uid()) and expires_at > now());
grant select on public.story_drafts to authenticated;

-- Story files: any piece of a story I may see (owner: own folder, always).
create or replace function public.can_open_story_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.stories s
    where (s.media_path = p_name or p_name = any (s.media_paths)) and public.can_see_story(s, auth.uid())
  );
$$;

-- Post a layout story (also used for plain photo / video stories).
create or replace function public.post_story_layout(
  p_layout      jsonb,
  p_media_paths text[],
  p_duration_ms int,
  p_caption     text,
  p_audience    text,
  p_list_id     uuid,
  p_draft_id    uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id    uuid;
  v_paths text[] := coalesce(p_media_paths, '{}');
  v_video boolean := exists (select 1 from jsonb_array_elements(coalesce(p_layout -> 'items', '[]')) i where i ->> 'kind' = 'video');
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;
  if exists (select 1 from unnest(v_paths) p where p not like auth.uid()::text || '/%') then
    raise exception 'Upload your photos first.';
  end if;
  if p_audience = 'list' and not exists (select 1 from public.story_lists where id = p_list_id and owner_id = auth.uid()) then
    raise exception 'Pick one of your lists.';
  end if;
  if (select count(*) from public.stories where user_id = auth.uid() and created_at > now() - interval '24 hours') >= 50 then
    raise exception 'You can post up to 50 stories a day.';
  end if;
  insert into public.stories (user_id, media_path, media_paths, media_kind, layout, duration_ms, caption, audience, list_id)
  values (auth.uid(), v_paths[1], v_paths, 'layout', p_layout,
          case when v_video then least(greatest(coalesce(p_duration_ms, 15000), 1000), 60000) end,
          nullif(btrim(coalesce(p_caption, '')), ''), coalesce(p_audience, 'followers'),
          case when p_audience = 'list' then p_list_id end)
  returning id into v_id;
  if p_draft_id is not null then
    delete from public.story_drafts where id = p_draft_id and user_id = auth.uid();
  end if;
  return v_id;
end;
$$;

-- get_user_stories also returns the layout and all files.
drop function if exists public.get_user_stories(uuid);
create function public.get_user_stories(p_user_id uuid)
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
  views       int,
  likes       int,
  layout      jsonb,
  media_paths text[]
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
         case when s.user_id = auth.uid() then (select count(*)::int from public.story_views x where x.story_id = s.id and x.liked) end,
         s.layout, s.media_paths
  from public.stories s
  left join public.story_views v on v.story_id = s.id and v.viewer_id = auth.uid()
  where s.user_id = p_user_id and s.expires_at > now() and public.can_see_story(s, auth.uid())
  order by s.created_at;
$$;

-- My archive: every story I posted, newest first (one story by id too).
create or replace function public.get_my_story_archive(p_story_id uuid default null)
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
  comments    int,
  views       int,
  likes       int,
  layout      jsonb,
  media_paths text[]
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id, s.media_path, s.media_kind, s.width, s.height, s.duration_ms, s.caption, s.audience,
         (select l.name from public.story_lists l where l.id = s.list_id),
         s.created_at, s.expires_at,
         (select count(*)::int from public.story_comments c where c.story_id = s.id),
         (select count(*)::int from public.story_views x where x.story_id = s.id and x.viewer_id <> auth.uid()),
         (select count(*)::int from public.story_views x where x.story_id = s.id and x.liked),
         s.layout, s.media_paths
  from public.stories s
  where s.user_id = auth.uid() and (p_story_id is null or s.id = p_story_id)
  order by s.created_at desc
  limit 500;
$$;

-- Drafts (7 days).
create or replace function public.save_story_draft(p_draft_id uuid, p_layout jsonb, p_media_paths text[])
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid := p_draft_id;
begin
  if exists (select 1 from unnest(coalesce(p_media_paths, '{}')) p where p not like auth.uid()::text || '/%') then
    raise exception 'Upload your photos first.';
  end if;
  if v_id is null then
    if (select count(*) from public.story_drafts where user_id = auth.uid() and expires_at > now()) >= 30 then
      raise exception 'You can keep up to 30 drafts.';
    end if;
    insert into public.story_drafts (user_id, layout, media_paths) values (auth.uid(), p_layout, coalesce(p_media_paths, '{}'))
    returning id into v_id;
  else
    update public.story_drafts
    set layout = p_layout, media_paths = coalesce(p_media_paths, '{}'), updated_at = now(), expires_at = now() + interval '7 days'
    where id = v_id and user_id = auth.uid();
    if not found then
      raise exception 'Draft not found.';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.delete_story_draft(p_draft_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_paths text[];
begin
  delete from public.story_drafts where id = p_draft_id and user_id = auth.uid() returning media_paths into v_paths;
  return coalesce(v_paths, '{}');
end;
$$;

-- Old drafts disappear (every hour).
create or replace function public.purge_story_drafts()
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.story_drafts where expires_at <= now();
$$;
revoke execute on function public.purge_story_drafts() from public, anon, authenticated;
select cron.unschedule('purge-story-drafts') where exists (select 1 from cron.job where jobname = 'purge-story-drafts');
select cron.schedule('purge-story-drafts', '7 * * * *', 'select public.purge_story_drafts()');

do $$
declare
  f text;
begin
  foreach f in array array[
    'post_story_layout(jsonb, text[], int, text, text, uuid, uuid)', 'get_user_stories(uuid)', 'get_my_story_archive(uuid)',
    'save_story_draft(uuid, jsonb, text[])', 'delete_story_draft(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
