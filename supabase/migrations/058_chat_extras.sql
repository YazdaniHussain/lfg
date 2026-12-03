-- 058: more kinds of chat messages.
--
--  * voice     : a voice note (audio file in the private "chat-media" bucket,
--                same {chat}/{sender}/... folders, same rules as photos);
--                stamp = { duration_ms }.
--  * location  : where you are right now (only when you tap Send);
--                stamp = { lat, lng, label? }.
--  * gift      : a wrapped message. stamp = { style, wrap, unlock_at? }:
--                  box     = gift box (tap to unwrap)
--                  letter  = love letter (tap to open the envelope)
--                  capsule = time capsule (can't be opened before unlock_at)
--                  secret  = view once (the words are deleted after the
--                            first person opens it)
--                The words are NOT in the message: they live in gift_contents,
--                which nobody can read directly. open_gift hands them out only
--                to people in the chat, only when allowed (capsule time), and
--                deletes a secret after it's opened.
--
-- Run this whole file once in the Supabase SQL Editor.

-- New kinds + their shapes.
alter table public.messages add column if not exists opened_at timestamptz; -- gifts: first opened
alter table public.messages add column if not exists opened_by uuid references auth.users (id) on delete set null;

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text', 'photo', 'video', 'gif', 'sticker', 'drawing', 'booking', 'tournament', 'huddle', 'snap',
                  'photo_sticker', 'file', 'event', 'poll', 'voice', 'location', 'gift'));
alter table public.messages drop constraint if exists messages_shape;
alter table public.messages add constraint messages_shape check (
  deleted_at is not null
  or (kind = 'text' and body is not null and char_length(btrim(body)) >= 1)
  or (kind = 'event' and body is not null)
  or (kind = 'poll' and poll_id is not null)
  or (kind in ('photo', 'video', 'photo_sticker') and media_path is not null)
  or (kind = 'file' and media_path is not null and stamp ? 'name')
  or (kind = 'gif' and gif_url ~ '^https://media[0-9]*\.giphy\.com/')
  or (kind = 'sticker' and sticker ~ '^[a-z0-9-]{1,40}$')
  or (kind = 'drawing' and drawing is not null and pg_column_size(drawing) < 150000)
  or (kind = 'booking' and booking_code ~ '^LFG-[A-Z0-9]{3,10}$')
  or (kind = 'tournament' and tournament_id is not null)
  or (kind = 'huddle' and huddle_id is not null)
  or (kind = 'snap' and media_path is not null and (expires_at is not null or saved_at is not null))
  or (kind = 'voice' and media_path is not null and stamp ? 'duration_ms')
  or (kind = 'location' and stamp ? 'lat' and stamp ? 'lng')
  or (kind = 'gift' and stamp ? 'style')
);

-- Voice notes are audio files in the same private bucket.
update storage.buckets
set allowed_mime_types = array(
  select distinct unnest(coalesce(allowed_mime_types, '{}') || array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/mpeg'])
)
where id = 'chat-media';

-- The hidden words of wrapped messages.
create table if not exists public.gift_contents (
  message_id uuid primary key references public.messages (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000)
);
alter table public.gift_contents enable row level security;
revoke all on public.gift_contents from anon, authenticated;
-- (no policies: only open_gift reads it)

-- ---------------------------------------------------------------------
-- Send one of the new kinds. Same rules as send_chat_message: you must be
-- in the chat, not blocked, allowed to send in the group, not too fast.
-- ---------------------------------------------------------------------
create or replace function public.send_chat_extra(
  p_conversation_id uuid,
  p_kind            text,
  p_media_path      text,
  p_stamp           jsonb,
  p_gift_body       text default null
)
returns public.messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me    uuid := auth.uid();
  v_c     public.conversations%rowtype;
  v_msg   public.messages;
  v_stamp jsonb := coalesce(p_stamp, '{}'::jsonb);
  v_style text := v_stamp ->> 'style';
  v_preview text;
begin
  select * into v_c from public.conversations where id = p_conversation_id for update;
  if not found or v_me is null or not public.is_member(p_conversation_id, v_me) then
    raise exception 'This chat isn''t yours.';
  end if;
  if v_c.is_group and v_c.only_admins_message and not public.is_group_admin(v_c.id, v_me) then
    raise exception 'Only admins can send messages in this group.';
  end if;
  if v_c.blocked_by is not null then
    raise exception 'You can''t message this account.';
  end if;
  if (select count(*) from public.messages where sender_id = v_me and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You''re sending messages too fast. Wait a moment.';
  end if;

  if p_kind = 'voice' then
    if p_media_path is null or p_media_path not like p_conversation_id::text || '/' || v_me::text || '/%' then
      raise exception 'Upload the voice note to this chat first.';
    end if;
    if coalesce((v_stamp ->> 'duration_ms')::int, 0) not between 500 and 300000 then
      raise exception 'Voice notes can be up to 5 minutes.';
    end if;
    v_stamp := jsonb_build_object('duration_ms', (v_stamp ->> 'duration_ms')::int);
    v_preview := '🎤 Voice note';
  elsif p_kind = 'location' then
    if coalesce((v_stamp ->> 'lat')::float, 999) not between -90 and 90 or coalesce((v_stamp ->> 'lng')::float, 999) not between -180 and 180 then
      raise exception 'That location isn''t valid.';
    end if;
    v_stamp := jsonb_build_object('lat', round((v_stamp ->> 'lat')::numeric, 6), 'lng', round((v_stamp ->> 'lng')::numeric, 6),
                                  'label', left(nullif(btrim(coalesce(v_stamp ->> 'label', '')), ''), 120));
    v_preview := '📍 Location';
  elsif p_kind = 'gift' then
    if v_style not in ('box', 'letter', 'capsule', 'secret') then
      raise exception 'Pick a gift style.';
    end if;
    if char_length(btrim(coalesce(p_gift_body, ''))) not between 1 and 1000 then
      raise exception 'Write what''s inside (up to 1000 characters).';
    end if;
    if v_style = 'capsule' and (
      (v_stamp ->> 'unlock_at') is null
      or (v_stamp ->> 'unlock_at')::timestamptz < now() + interval '1 minute'
      or (v_stamp ->> 'unlock_at')::timestamptz > now() + interval '1 year'
    ) then
      raise exception 'Pick when the time capsule opens (1 minute to 1 year from now).';
    end if;
    v_stamp := jsonb_build_object('style', v_style, 'wrap', left(coalesce(v_stamp ->> 'wrap', 'lime'), 20),
                                  'unlock_at', case when v_style = 'capsule' then v_stamp ->> 'unlock_at' end);
    v_preview := case v_style when 'box' then '🎁 A gift' when 'letter' then '💌 A letter'
                              when 'capsule' then '⏳ A time capsule' else '🤫 A secret message' end;
  else
    raise exception 'Unknown message kind.';
  end if;

  insert into public.messages (conversation_id, sender_id, kind, media_path, stamp)
  values (p_conversation_id, v_me, p_kind, case when p_kind = 'voice' then p_media_path end, v_stamp)
  returning * into v_msg;
  if p_kind = 'gift' then
    insert into public.gift_contents (message_id, body) values (v_msg.id, btrim(p_gift_body));
  end if;

  -- same bookkeeping as send_chat_message
  update public.conversations
  set last_message_at = v_msg.created_at,
      last_message = v_preview,
      last_sender_id = v_me,
      a_last_read_at = case when v_me = user_a then v_msg.created_at else a_last_read_at end,
      b_last_read_at = case when v_me = user_b then v_msg.created_at else b_last_read_at end,
      status = case when status <> 'active' and v_me <> created_by then 'active' else status end
  where id = p_conversation_id;
  update public.conversation_members set last_read_at = v_msg.created_at
  where conversation_id = p_conversation_id and user_id = v_me;

  return v_msg;
end;
$$;

-- Open a wrapped message: returns its words (or why not).
--  * the sender can always peek at their own (a secret only until it's opened)
--  * a time capsule stays shut until its time
--  * the first time someone else opens it, opened_at / opened_by are set
--    (the sender sees "Opened"); a secret's words are then deleted for good
create or replace function public.open_gift(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_m    public.messages%rowtype;
  v_body text;
begin
  select * into v_m from public.messages where id = p_message_id and kind = 'gift' and deleted_at is null for update;
  if not found or not public.is_member(v_m.conversation_id, auth.uid()) then
    raise exception 'This gift isn''t available.';
  end if;
  if v_m.stamp ->> 'style' = 'capsule' and (v_m.stamp ->> 'unlock_at')::timestamptz > now() and v_m.sender_id <> auth.uid() then
    raise exception 'Not yet! This time capsule opens later.';
  end if;
  select body into v_body from public.gift_contents where message_id = p_message_id;
  if v_body is null then
    raise exception 'This secret was already opened. It''s gone now.';
  end if;
  if v_m.sender_id <> auth.uid() and v_m.opened_at is null then
    update public.messages set opened_at = now(), opened_by = auth.uid() where id = p_message_id;
    if v_m.stamp ->> 'style' = 'secret' then
      delete from public.gift_contents where message_id = p_message_id; -- view once
    end if;
  elsif v_m.sender_id <> auth.uid() and v_m.stamp ->> 'style' = 'secret' then
    raise exception 'This secret was already opened. It''s gone now.';
  end if;
  return v_body;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'send_chat_extra(uuid, text, text, jsonb, text)',
    'open_gift(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
