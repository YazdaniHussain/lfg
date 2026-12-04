-- 068: story stickers (Part A of the story editor's 4.2).
--
-- Stickers live inside the story's layout (stories.layout -> items, type
-- 'sticker'), like text: @mention, location (a turf), #hashtag, link,
-- countdown, emoji, emoji slider, poll and question. This file adds what
-- needs the database:
--  * story_sticker_answers: a viewer's vote on a poll, their slider value
--    and their answer to a question (one per person per sticker; final).
--  * answer_story_sticker: checks you can see the story and that the sticker
--    really is in it (and the poll option exists), then saves it. Answers to
--    questions notify the story's owner.
--  * get_story_sticker_results: poll counts, slider average, your own
--    answers; question answers only for the story's owner.
--  * @mentions: posting a story that mentions someone tells them, but only
--    if they're allowed to see that story.
--
-- Run this whole file once in the Supabase SQL Editor.

create table if not exists public.story_sticker_answers (
  story_id   uuid not null references public.stories (id) on delete cascade,
  sticker_id text not null check (char_length(sticker_id) between 1 and 20),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('poll', 'slider', 'question')),
  choice     int check (choice between 0 and 3),          -- poll option
  value      real check (value between 0 and 1),          -- slider
  body       text check (char_length(btrim(body)) between 1 and 300), -- question
  created_at timestamptz not null default now(),
  primary key (story_id, sticker_id, user_id)
);
alter table public.story_sticker_answers enable row level security;
revoke all on public.story_sticker_answers from anon, authenticated;
-- (no policies: only the functions below read and write it)

-- (internal) The sticker with this id in a story, or null.
create or replace function public.story_sticker(p_story public.stories, p_sticker_id text)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select i from jsonb_array_elements(coalesce(p_story.layout -> 'items', '[]'::jsonb)) i
  where i ->> 'id' = p_sticker_id and i ->> 'type' = 'sticker'
  limit 1;
$$;
revoke execute on function public.story_sticker(public.stories, text) from public, anon, authenticated;

create or replace function public.answer_story_sticker(
  p_story_id   uuid,
  p_sticker_id text,
  p_choice     int default null,
  p_value      real default null,
  p_body       text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s       public.stories%rowtype;
  v_sticker jsonb;
  v_kind    text;
begin
  select * into v_s from public.stories where id = p_story_id;
  if not found or not public.can_see_story(v_s, auth.uid()) then
    raise exception 'This story isn''t available.';
  end if;
  v_sticker := public.story_sticker(v_s, p_sticker_id);
  v_kind := v_sticker ->> 'kind';
  if v_kind is null or v_kind not in ('poll', 'slider', 'question') then
    raise exception 'That sticker isn''t in this story.';
  end if;
  if v_kind = 'poll' and (p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(coalesce(v_sticker -> 'options', '[]'::jsonb))) then
    raise exception 'Pick one of the options.';
  end if;
  if v_kind = 'slider' and (p_value is null or p_value < 0 or p_value > 1) then
    raise exception 'Slide to answer.';
  end if;
  if v_kind = 'question' and char_length(btrim(coalesce(p_body, ''))) not between 1 and 300 then
    raise exception 'Write an answer (up to 300 characters).';
  end if;

  insert into public.story_sticker_answers (story_id, sticker_id, user_id, kind, choice, value, body)
  values (p_story_id, p_sticker_id, auth.uid(), v_kind,
          case when v_kind = 'poll' then p_choice end,
          case when v_kind = 'slider' then p_value end,
          case when v_kind = 'question' then btrim(p_body) end)
  on conflict (story_id, sticker_id, user_id) do nothing; -- your first answer is final

  -- FOUND is false when the answer already existed: no repeat notifications
  if found and v_kind = 'question' and v_s.user_id <> auth.uid() then
    perform public.notify(v_s.user_id, 'story_answer', 'New answer to your question',
      public.story_name(auth.uid()) || ': ' || left(btrim(p_body), 80), '/story/' || v_s.user_id);
  end if;
end;
$$;

-- Results for every sticker of a story:
--   poll     -> { kind, counts: [3, 1], mine: 0 }
--   slider   -> { kind, avg: 0.72, count: 5, mine: 0.8 }
--   question -> { kind, count: 3, mine: "my answer", answers: [...] (owner only) }
create or replace function public.get_story_sticker_results(p_story_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_s      public.stories%rowtype;
  v_owner  boolean;
  v_out    jsonb := '{}'::jsonb;
  v_item   jsonb;
  v_id     text;
  v_kind   text;
begin
  select * into v_s from public.stories where id = p_story_id;
  if not found or not public.can_see_story(v_s, auth.uid()) then
    return '{}'::jsonb;
  end if;
  v_owner := v_s.user_id = auth.uid();

  for v_item in select i from jsonb_array_elements(coalesce(v_s.layout -> 'items', '[]'::jsonb)) i
                where i ->> 'type' = 'sticker' and i ->> 'kind' in ('poll', 'slider', 'question') loop
    v_id := v_item ->> 'id';
    v_kind := v_item ->> 'kind';
    if v_kind = 'poll' then
      v_out := v_out || jsonb_build_object(v_id, jsonb_build_object(
        'kind', 'poll',
        'counts', (select coalesce(jsonb_agg(coalesce(c.n, 0) order by o.i), '[]'::jsonb)
                   from generate_series(0, jsonb_array_length(coalesce(v_item -> 'options', '[]'::jsonb)) - 1) o(i)
                   left join (select choice, count(*)::int n from public.story_sticker_answers
                              where story_id = p_story_id and sticker_id = v_id group by choice) c on c.choice = o.i),
        'mine', (select choice from public.story_sticker_answers where story_id = p_story_id and sticker_id = v_id and user_id = auth.uid())));
    elsif v_kind = 'slider' then
      v_out := v_out || jsonb_build_object(v_id, jsonb_build_object(
        'kind', 'slider',
        'avg', (select avg(value) from public.story_sticker_answers where story_id = p_story_id and sticker_id = v_id),
        'count', (select count(*) from public.story_sticker_answers where story_id = p_story_id and sticker_id = v_id),
        'mine', (select value from public.story_sticker_answers where story_id = p_story_id and sticker_id = v_id and user_id = auth.uid())));
    else
      v_out := v_out || jsonb_build_object(v_id, jsonb_build_object(
        'kind', 'question',
        'count', (select count(*) from public.story_sticker_answers where story_id = p_story_id and sticker_id = v_id),
        'mine', (select body from public.story_sticker_answers where story_id = p_story_id and sticker_id = v_id and user_id = auth.uid()),
        'answers', case when v_owner then (
          select coalesce(jsonb_agg(jsonb_build_object('name', public.story_name(a.user_id), 'avatar_path', p.avatar_path,
                                                       'body', a.body, 'created_at', a.created_at) order by a.created_at desc), '[]'::jsonb)
          from public.story_sticker_answers a join public.profiles p on p.id = a.user_id
          where a.story_id = p_story_id and a.sticker_id = v_id and not public.blocked_between(a.user_id, auth.uid())
        ) end));
    end if;
  end loop;
  return v_out;
end;
$$;

-- @mentions: tell the people mentioned (only those who may see the story).
create or replace function public.notify_story_mentions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_to   uuid;
begin
  for v_name in
    select distinct lower(btrim(i ->> 'text')) from jsonb_array_elements(coalesce(new.layout -> 'items', '[]'::jsonb)) i
    where i ->> 'type' = 'sticker' and i ->> 'kind' = 'mention'
    limit 10
  loop
    select id into v_to from public.profiles where username = ltrim(v_name, '@');
    if v_to is not null and v_to <> new.user_id and public.can_see_story(new, v_to) then
      perform public.notify(v_to, 'story_mention', 'You were mentioned',
        public.story_name(new.user_id) || ' mentioned you in their story.', '/story/' || new.user_id);
    end if;
    v_to := null;
  end loop;
  return new;
end;
$$;
revoke execute on function public.notify_story_mentions() from public, anon, authenticated;
drop trigger if exists stories_mentions on public.stories;
create trigger stories_mentions after insert on public.stories
  for each row execute function public.notify_story_mentions();

do $$
declare
  f text;
begin
  foreach f in array array['answer_story_sticker(uuid, text, int, real, text)', 'get_story_sticker_results(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
