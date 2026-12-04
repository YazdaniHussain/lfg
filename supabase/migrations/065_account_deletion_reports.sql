-- 065: store readiness. (1) Delete my account. (2) Report content.
--
-- (1) DELETE MY ACCOUNT (Play Store / App Store rule: from inside the app).
--     The app calls the delete-account Edge Function, which first runs
--     prepare_account_deletion() AS the user, then removes their files and the
--     login itself (only the server key can do that). prepare_account_deletion:
--      * refuses while something is still running: an upcoming game you're
--        in, a tournament entry, a payment in progress or a refund not yet
--        sent (so nobody loses money); owners: upcoming bookings or open
--        tournaments at their turfs.
--      * past bookings, tournament entries and payments STAY (turf owners'
--        earnings history) but no longer point to the person (user_id = null).
--      * reviews are removed the proper way (the turf's stars recalculated).
--      * groups: they leave every group (a new admin is picked if needed) and
--        a group they created is handed to another member, so it survives.
--      * owners: their turfs are hidden ("the owner closed their account").
--     Everything else of theirs (profile, posts, stories, messages, follows,
--     notifications...) goes with the account (on delete cascade).
--
-- (2) REPORTS (rule for apps where people post): posts, stories, post and
--     story comments, chat messages and profiles can be reported once per
--     person. 3 reports from different people hide a post / story / comment
--     automatically (like turfs, 008); messages and profiles go to the review
--     list (content_reports, read in the Supabase dashboard). Reporters can't
--     read the table; nobody else can either.
--
-- Run this whole file once in the Supabase SQL Editor. Then deploy the
-- function: npx supabase functions deploy delete-account --use-api

-- ---------------------------------------------------------------------
-- 1a. Keep money records when a person leaves
-- ---------------------------------------------------------------------
alter table public.bookings alter column user_id drop not null;
alter table public.bookings drop constraint if exists bookings_user_id_fkey;
alter table public.bookings add constraint bookings_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

alter table public.tournament_entries alter column user_id drop not null;
alter table public.tournament_entries drop constraint if exists tournament_entries_user_id_fkey;
alter table public.tournament_entries add constraint tournament_entries_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

alter table public.payments alter column user_id drop not null;
alter table public.payments drop constraint if exists payments_user_id_fkey;
alter table public.payments add constraint payments_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

-- ---------------------------------------------------------------------
-- 1b. Get ready to delete (run as the user by the delete-account function)
-- ---------------------------------------------------------------------
create or replace function public.prepare_account_deletion()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me   uuid := auth.uid();
  v_role text;
  v_id   uuid;
  v_conv uuid;
  v_next uuid;
begin
  select role into v_role from public.profiles where id = v_me;
  if v_me is null or v_role is null then
    raise exception 'Please log in.';
  end if;

  -- Still running? Finish or cancel these first.
  if exists (
    select 1 from public.bookings b join public.slots s on s.id = b.slot_id
    where b.user_id = v_me and b.status = 'confirmed' and s.ends_at > now()
  ) or exists (
    select 1 from public.spots sp join public.slots s on s.id = sp.slot_id
    where sp.user_id = v_me and sp.status = 'active' and s.ends_at > now()
  ) then
    raise exception 'You have upcoming games. Cancel them (or leave the bookings you joined) first.';
  end if;
  if exists (
    select 1 from public.tournament_entries e join public.tournaments t on t.id = e.tournament_id
    where e.user_id = v_me and e.status = 'confirmed' and t.ends_at > now()
  ) then
    raise exception 'You''re in an upcoming tournament. Withdraw first.';
  end if;
  if exists (select 1 from public.payments where user_id = v_me and status = 'created' and created_at > now() - interval '1 hour') then
    raise exception 'A payment is still in progress. Try again in a little while.';
  end if;
  if exists (
    select 1 from public.refunds r join public.payments p on p.id = r.payment_id
    where p.user_id = v_me and r.status in ('pending', 'processing', 'failed')
  ) then
    raise exception 'A refund to you hasn''t gone through yet. Try again once it has (usually within a day).';
  end if;
  if v_role = 'owner' then
    if exists (
      select 1 from public.bookings b join public.slots s on s.id = b.slot_id join public.turfs t on t.id = s.turf_id
      where t.owner_id = v_me and b.status = 'confirmed' and s.starts_at > now()
    ) then
      raise exception 'Your turfs have upcoming bookings. Close those days with "Cancel & refund" first.';
    end if;
    if exists (select 1 from public.tournaments where owner_id = v_me and status <> 'cancelled' and ends_at > now()) then
      raise exception 'Cancel your upcoming tournaments first.';
    end if;
  end if;

  -- Reviews: the proper way, so each turf's stars stay right.
  for v_id in select id from public.reviews where user_id = v_me loop
    perform public.delete_review(v_id);
  end loop;

  -- Groups: leave each (a new admin is picked); hand over the ones I created.
  for v_conv in select m.conversation_id from public.conversation_members m join public.conversations c on c.id = m.conversation_id
                where m.user_id = v_me and c.is_group loop
    perform public.leave_group(v_conv);
  end loop;
  for v_conv in select id from public.conversations where is_group and created_by = v_me loop
    select user_id into v_next from public.conversation_members where conversation_id = v_conv order by role = 'admin' desc, joined_at limit 1;
    if v_next is not null then
      update public.conversations set created_by = v_next where id = v_conv;
    end if; -- (nobody left: the group goes with the account)
  end loop;

  -- Owners: their turfs go out of sight; the licence file is removed by the function.
  if v_role = 'owner' then
    update public.turfs
    set status = 'hidden', hidden_reason = 'The owner closed their LFG account.', licence_path = null,
        doc_check_status = null, doc_check_notes = null
    where owner_id = v_me;
  end if;
end;
$$;
revoke execute on function public.prepare_account_deletion() from public, anon;
grant execute on function public.prepare_account_deletion() to authenticated;

-- ---------------------------------------------------------------------
-- 2. Reports
-- ---------------------------------------------------------------------
alter table public.posts add column if not exists hidden_at timestamptz;
alter table public.stories add column if not exists hidden_at timestamptz;

create table if not exists public.content_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  kind        text not null check (kind in ('post', 'story', 'post_comment', 'story_comment', 'message', 'profile')),
  target_id   uuid not null,
  reason      text not null check (reason in ('spam', 'nudity', 'harassment', 'violence', 'scam', 'false_info', 'other')),
  details     text check (details is null or char_length(details) <= 500),
  status      text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at  timestamptz not null default now(),
  unique (reporter_id, kind, target_id)
);
create index if not exists content_reports_open_idx on public.content_reports (status, created_at);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;
-- (no policies: only report_content writes; the team reads it in the dashboard)

-- Who can see a story / a post now also leaves out hidden ones (except the author).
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
      and p_story.hidden_at is null -- 065: hidden after reports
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
      p_post.hidden_at is null -- 065: hidden after reports
      and not public.blocked_between(p_post.user_id, p_viewer)
      and (
        exists (select 1 from public.profiles a where a.id = p_post.user_id and (a.is_public or a.role = 'owner'))
        or exists (select 1 from public.player_follows f where f.follower_id = p_viewer and f.followee_id = p_post.user_id)
      )
    )
  );
$$;
revoke execute on function public.can_see_post(public.posts, uuid) from public, anon, authenticated;

-- Report something you can see. 3 different people -> hidden / removed.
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
