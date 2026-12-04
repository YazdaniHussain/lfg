-- 066: report from more places.
--  * Groups can be reported (from the Chats list long-press and the group's
--    details); they wait in the review list like messages and accounts.
--  * An account can be reported from its profile page (/u/<username>), which
--    knows the @username but not the hidden account id: report_user looks it up.
--
-- Run this whole file once in the Supabase SQL Editor (after 065).

alter table public.content_reports drop constraint if exists content_reports_kind_check;
alter table public.content_reports add constraint content_reports_kind_check
  check (kind in ('post', 'story', 'post_comment', 'story_comment', 'message', 'profile', 'group'));

create or replace function public.report_content(p_kind text, p_target_id uuid, p_reason text, p_details text default null)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me    uuid := auth.uid();
  v_ok    boolean := false;
  v_count int;
  v_post  public.posts%rowtype;
  v_story public.stories%rowtype;
begin
  if v_me is null then
    raise exception 'Please log in.';
  end if;
  if p_reason not in ('spam', 'nudity', 'harassment', 'violence', 'scam', 'false_info', 'other') then
    raise exception 'Pick a reason.';
  end if;

  -- You can only report what you can actually see (and not your own).
  if p_kind = 'post' then
    select * into v_post from public.posts where id = p_target_id;
    v_ok := found and v_post.user_id <> v_me and public.can_see_post(v_post, v_me);
  elsif p_kind = 'story' then
    select * into v_story from public.stories where id = p_target_id;
    v_ok := found and v_story.user_id <> v_me and public.can_see_story(v_story, v_me);
  elsif p_kind = 'post_comment' then
    select exists (
      select 1 from public.post_comments c join public.posts p on p.id = c.post_id
      where c.id = p_target_id and c.user_id <> v_me and public.can_see_post(p, v_me)
    ) into v_ok;
  elsif p_kind = 'story_comment' then
    select exists (
      select 1 from public.story_comments c join public.stories s on s.id = c.story_id
      where c.id = p_target_id and c.user_id <> v_me and public.can_see_story(s, v_me)
    ) into v_ok;
  elsif p_kind = 'message' then
    select exists (
      select 1 from public.messages m
      where m.id = p_target_id and m.sender_id <> v_me and public.is_member(m.conversation_id, v_me)
    ) into v_ok;
  elsif p_kind = 'profile' then
    select exists (select 1 from public.profiles where id = p_target_id and id <> v_me) into v_ok;
  elsif p_kind = 'group' then -- 066: a group you're in
    select exists (select 1 from public.conversations where id = p_target_id and is_group) and public.is_member(p_target_id, v_me)
    into v_ok;
  end if;
  if not v_ok then
    raise exception 'You can''t report that.';
  end if;
  if (select count(*) from public.content_reports where reporter_id = v_me and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That''s a lot of reports. Try again later.';
  end if;

  insert into public.content_reports (reporter_id, kind, target_id, reason, details)
  values (v_me, p_kind, p_target_id, p_reason, nullif(btrim(coalesce(p_details, '')), ''))
  on conflict (reporter_id, kind, target_id) do nothing;

  -- 3 different people: hide it (posts, stories) or remove it (comments).
  select count(*) into v_count from public.content_reports where kind = p_kind and target_id = p_target_id;
  if v_count >= 3 then
    if p_kind = 'post' then
      update public.posts set hidden_at = coalesce(hidden_at, now()) where id = p_target_id;
    elsif p_kind = 'story' then
      update public.stories set hidden_at = coalesce(hidden_at, now()) where id = p_target_id;
    elsif p_kind = 'post_comment' then
      delete from public.post_comments where id = p_target_id;
    elsif p_kind = 'story_comment' then
      delete from public.story_comments where id = p_target_id;
    end if;
    if p_kind in ('post', 'story', 'post_comment', 'story_comment') then
      update public.content_reports set status = 'actioned' where kind = p_kind and target_id = p_target_id;
      return 'hidden';
    end if;
  end if;
  return 'reported';
end;
$$;
revoke execute on function public.report_content(text, uuid, text, text) from public, anon;
grant execute on function public.report_content(text, uuid, text, text) to authenticated;

-- Report a player by @username (the profile page).
create or replace function public.report_user(p_username text, p_reason text, p_details text default null)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.profiles where username = lower(btrim(p_username));
  if v_id is null then
    raise exception 'No player with that username.';
  end if;
  return public.report_content('profile', v_id, p_reason, p_details);
end;
$$;
revoke execute on function public.report_user(text, text, text) from public, anon;
grant execute on function public.report_user(text, text, text) to authenticated;
