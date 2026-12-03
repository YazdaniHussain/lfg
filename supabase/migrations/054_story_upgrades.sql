-- 054: story upgrades.
--
--  * Story length: the poster picks 1 to 24 hours (24 is the most).
--  * Live comments: the poster can let comments float over the story, like a
--    live stream (turn on when posting, or later from the ⋯ menu).
--  * Comments and replies also land in the chat between the two people, so
--    the story's owner sees them in Chats (a message request if they don't
--    follow the commenter, same as any new chat).
--  * Viewers list: people who liked first, and who commented.
--  * Owners: "All followers" also means everyone who follows one of their
--    turfs (owners' followers are turf followers).
--
-- Run this whole file once in the Supabase SQL Editor.

alter table public.stories add column if not exists live_comments boolean not null default false;

-- ---------------------------------------------------------------------
-- Who can see a story (same as 051, plus turf followers for owners)
-- ---------------------------------------------------------------------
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
            when 'followers' then
              exists (select 1 from public.player_follows f where f.follower_id = p_viewer and f.followee_id = p_story.user_id)
              -- an owner's followers = people following any of their turfs
              or exists (
                select 1 from public.turf_follows tf join public.turfs t on t.id = tf.turf_id
                where tf.user_id = p_viewer and t.owner_id = p_story.user_id
              )
            when 'following' then exists (select 1 from public.player_follows f where f.follower_id = p_story.user_id and f.followee_id = p_viewer)
            when 'list' then exists (select 1 from public.story_list_members m where m.list_id = p_story.list_id and m.user_id = p_viewer)
            else false
          end
    )
  );
$$;
revoke execute on function public.can_see_story(public.stories, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Posting: + how many hours (1-24) and live comments on / off
-- ---------------------------------------------------------------------
drop function if exists public.post_story_layout(jsonb, text[], int, text, text, uuid, uuid);
create function public.post_story_layout(
  p_layout        jsonb,
  p_media_paths   text[],
  p_duration_ms   int,
  p_caption       text,
  p_audience      text,
  p_list_id       uuid,
  p_draft_id      uuid,
  p_hours         int default 24,
  p_live_comments boolean default false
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
  if coalesce(p_hours, 24) not between 1 and 24 then
    raise exception 'A story can stay up for 1 to 24 hours.';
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
  insert into public.stories (user_id, media_path, media_paths, media_kind, layout, duration_ms, caption, audience, list_id,
                              expires_at, live_comments)
  values (auth.uid(), v_paths[1], v_paths, 'layout', p_layout,
          case when v_video then least(greatest(coalesce(p_duration_ms, 15000), 1000), 60000) end,
          nullif(btrim(coalesce(p_caption, '')), ''), coalesce(p_audience, 'followers'),
          case when p_audience = 'list' then p_list_id end,
          now() + make_interval(hours => coalesce(p_hours, 24)), coalesce(p_live_comments, false))
  returning id into v_id;
  if p_draft_id is not null then
    delete from public.story_drafts where id = p_draft_id and user_id = auth.uid();
  end if;
  return v_id;
end;
$$;

-- Turn live comments on / off on my own story.
create or replace function public.set_story_live_comments(p_story_id uuid, p_on boolean)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.stories set live_comments = coalesce(p_on, false) where id = p_story_id and user_id = auth.uid();
$$;

-- get_user_stories: + live_comments
drop function if exists public.get_user_stories(uuid);
create function public.get_user_stories(p_user_id uuid)
returns table (
  id            uuid,
  media_path    text,
  media_kind    text,
  width         int,
  height        int,
  duration_ms   int,
  caption       text,
  audience      text,
  list_name     text,
  created_at    timestamptz,
  expires_at    timestamptz,
  seen          boolean,
  liked         boolean,
  comments      int,
  views         int,
  likes         int,
  layout        jsonb,
  media_paths   text[],
  live_comments boolean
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
         s.layout, s.media_paths, s.live_comments
  from public.stories s
  left join public.story_views v on v.story_id = s.id and v.viewer_id = auth.uid()
  where s.user_id = p_user_id and s.expires_at > now() and public.can_see_story(s, auth.uid())
  order by s.created_at;
$$;

-- ---------------------------------------------------------------------
-- Viewers (owner only): likers first, + who commented
-- ---------------------------------------------------------------------
drop function if exists public.get_story_viewers(uuid);
create function public.get_story_viewers(p_story_id uuid)
returns table (user_id uuid, name text, avatar_path text, viewed_at timestamptz, liked boolean, commented boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select v.viewer_id, public.story_name(v.viewer_id), p.avatar_path, v.viewed_at, v.liked,
         exists (select 1 from public.story_comments c where c.story_id = v.story_id and c.user_id = v.viewer_id)
  from public.story_views v
  join public.stories s on s.id = v.story_id
  join public.profiles p on p.id = v.viewer_id
  where v.story_id = p_story_id and s.user_id = auth.uid() and v.viewer_id <> auth.uid()
  order by v.liked desc, v.viewed_at desc;
$$;

-- ---------------------------------------------------------------------
-- Story -> chat (internal): a text message from me to the story's owner.
-- Uses the normal chat rules (new chat = request if they don't follow me).
-- ---------------------------------------------------------------------
create or replace function public.story_to_chat(p_owner uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv uuid := public.chat_ensure(auth.uid(), p_owner, null, false);
begin
  perform public.send_chat_message(v_conv, 'text', left(p_text, 1000));
end;
$$;
revoke execute on function public.story_to_chat(uuid, text) from public, anon, authenticated;

-- Comment: saved on the story AND sent to the owner's chat.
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
    -- The comment is already saved; if the chat copy can't be sent (e.g. the
    -- chat is blocked), the comment still counts.
    begin
      perform public.story_to_chat(v_s.user_id, '💬 Commented on your story: ' || btrim(p_body));
    exception when others then
      null;
    end;
  end if;
end;
$$;

-- Private reply: only to the chat (works for owners' stories too).
create or replace function public.reply_story(p_story_id uuid, p_body text)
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
  if v_s.user_id = auth.uid() then
    raise exception 'That''s your own story.';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 500 then
    raise exception 'Write a reply first (up to 500 characters).';
  end if;
  perform public.story_to_chat(v_s.user_id, '↩️ Replied to your story: ' || btrim(p_body));
end;
$$;

-- ---------------------------------------------------------------------
-- Grants (logged-in users only)
-- ---------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'post_story_layout(jsonb, text[], int, text, text, uuid, uuid, int, boolean)',
    'set_story_live_comments(uuid, boolean)',
    'get_user_stories(uuid)',
    'get_story_viewers(uuid)',
    'comment_story(uuid, text)',
    'reply_story(uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
