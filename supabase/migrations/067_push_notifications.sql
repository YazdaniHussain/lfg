-- 067: phone push notifications (works in the installable app, not Expo Go).
--
--  * push_tokens: each phone's Expo push token, for the account logged in on
--    it right now (register_push_token / unregister_push_token). One token =
--    one account: switching account moves it, logging out removes it.
--  * The DATABASE sends the pushes, straight to Expo's push service with
--    pg_net (no server of our own, no secret key: Expo push tokens are the
--    only "address"):
--      - every row in notifications (joined your game, called off, new
--        follower, comments...) -> a push with the same title / text, and
--        tapping it opens the same screen (link);
--      - every chat message -> "Name: text" to the others in the chat, unless
--        they muted it, hid it or turned notification pop-ups off; a locked
--        chat only says "New message"; message requests say "New message request";
--      - an incoming call -> "Incoming voice / video call" (unless calls are
--        muted for that chat).
--
-- Run this whole file once in the Supabase SQL Editor.

create extension if not exists pg_net;

create table if not exists public.push_tokens (
  token      text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$'),
  user_id    uuid not null references auth.users (id) on delete cascade,
  platform   text not null check (platform in ('android', 'ios')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;
-- (no policies: only the functions below touch it)

-- This phone now belongs to me (moves it from another account on the phone).
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
$$;

-- Logging out: this phone stops getting my pushes.
create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

-- (internal) Send one push to every phone of a person. channel: 'default',
-- 'messages' or 'calls' (Android sound / importance groups, set up by the app).
create or replace function public.send_push(p_user uuid, p_title text, p_body text, p_link text, p_channel text default 'default')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object(
           'to', token,
           'title', left(coalesce(p_title, 'LFG'), 100),
           'body', left(coalesce(p_body, ''), 180),
           'data', jsonb_build_object('link', p_link),
           'sound', 'default',
           'channelId', p_channel,
           'priority', 'high'))
  into v_msgs
  from public.push_tokens where user_id = p_user;
  if v_msgs is null then
    return; -- no phone with the app installed
  end if;
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := v_msgs,
    headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb
  );
exception when others then
  null; -- a push must never stop the thing that caused it (a booking, a message...)
end;
$$;
revoke execute on function public.send_push(uuid, text, text, text, text) from public, anon, authenticated;

-- 1. Every in-app notification also goes to the phone.
create or replace function public.push_on_notification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.send_push(new.user_id, new.title, new.body, new.link, 'default');
  return new;
end;
$$;
revoke execute on function public.push_on_notification() from public, anon, authenticated;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.push_on_notification();

-- 2. Chat messages, to everyone else in the chat (with their own settings).
create or replace function public.push_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c      public.conversations%rowtype;
  v_to     uuid;
  v_sender text;
  v_text   text;
begin
  if new.kind = 'event' then
    return new;
  end if;
  select * into v_c from public.conversations where id = new.conversation_id;
  if not found or v_c.blocked_by is not null then
    return new;
  end if;
  v_sender := coalesce(public.story_name(new.sender_id), 'Someone');
  v_text := case new.kind
    when 'text' then left(coalesce(new.body, ''), 120)
    when 'photo' then '📷 Photo'
    when 'video' then '🎥 Video'
    when 'voice' then '🎤 Voice note'
    when 'location' then '📍 Location'
    when 'gift' then '🎁 Sent you something'
    when 'gif' then 'GIF'
    when 'sticker' then 'Sticker'
    when 'photo_sticker' then 'Sticker'
    when 'file' then '📄 File'
    when 'poll' then '📊 Poll'
    when 'booking' then '🎟️ Booking pass'
    when 'tournament' then '🏆 Tournament invite'
    when 'huddle' then 'Huddle: who''s in?'
    when 'snap' then '📸 Pitch Report'
    else 'New message'
  end;

  -- who gets it: the group's other members, or the other person
  for v_to in
    select m.user_id from public.conversation_members m where v_c.is_group and m.conversation_id = v_c.id
    union all
    select case when v_c.user_a = new.sender_id then v_c.user_b else v_c.user_a end where not v_c.is_group
  loop
    continue when v_to is null or v_to = new.sender_id;
    -- their own settings: pop-ups off, muted, hidden
    continue when exists (select 1 from public.profiles p where p.id = v_to and not p.notifications_on);
    continue when exists (select 1 from public.chat_prefs cp where cp.user_id = v_to and cp.conversation_id = v_c.id
                          and cp.muted_until is not null and cp.muted_until > now());
    continue when exists (select 1 from public.chat_hidden h where h.user_id = v_to and h.conversation_id = v_c.id);

    if exists (select 1 from public.chat_prefs cp where cp.user_id = v_to and cp.conversation_id = v_c.id and cp.locked) then
      perform public.send_push(v_to, 'LFG', 'New message', '/chat/' || v_c.id, 'messages'); -- locked: no name, no text
    elsif not v_c.is_group and v_c.status = 'request' and v_c.created_by = new.sender_id then
      perform public.send_push(v_to, 'New message request', v_sender || ' wants to chat', '/chat/' || v_c.id, 'messages');
    elsif v_c.is_group then
      perform public.send_push(v_to, coalesce(v_c.group_name, 'Group'), v_sender || ': ' || v_text, '/chat/' || v_c.id, 'messages');
    else
      perform public.send_push(v_to, v_sender, v_text, '/chat/' || v_c.id, 'messages');
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function public.push_on_message() from public, anon, authenticated;
drop trigger if exists messages_push on public.messages;
create trigger messages_push after insert on public.messages
  for each row execute function public.push_on_message();

-- 3. Incoming calls (unless calls are muted for that chat).
create or replace function public.push_on_call()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'ringing' and not exists (
    select 1 from public.chat_prefs cp where cp.user_id = new.callee_id and cp.conversation_id = new.conversation_id and cp.calls_muted
  ) then
    perform public.send_push(new.callee_id,
      'Incoming ' || new.kind || ' call',
      coalesce(public.story_name(new.caller_id), 'Someone') || ' is calling you on LFG',
      '/chat/' || new.conversation_id, 'calls');
  end if;
  return new;
end;
$$;
revoke execute on function public.push_on_call() from public, anon, authenticated;
drop trigger if exists calls_push on public.calls;
create trigger calls_push after insert on public.calls
  for each row execute function public.push_on_call();

do $$
declare
  f text;
begin
  foreach f in array array['register_push_token(text, text)', 'unregister_push_token(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
