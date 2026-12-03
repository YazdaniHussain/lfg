-- 061: message bubble styles + two more wrapped gifts.
--
--  * Bubble style (a text message keeps it for good, both people see it):
--      glow   = a soft neon halo round the bubble
--      hearts = little hearts float up out of it
--      tulips = tulips grow out of its top edge
--      fire   = small flames dance along its top
--      cake   = the bubble becomes a cake with candles (birthdays)
--    Picked in Special message (with or without a full-screen effect, now or
--    scheduled). Stored as messages.bubble.
--  * Gifts: + bouquet (flowers that open) and cake (candles you blow out).
--
-- Run this whole file once in the Supabase SQL Editor.

alter table public.messages add column if not exists bubble text
  check (bubble is null or bubble in ('glow', 'hearts', 'tulips', 'fire', 'cake'));
alter table public.scheduled_messages add column if not exists bubble text
  check (bubble is null or bubble in ('glow', 'hearts', 'tulips', 'fire', 'cake'));

-- Send now: + the bubble style.
drop function if exists public.send_effect_message(uuid, text, text, uuid);
create function public.send_effect_message(
  p_conversation_id uuid,
  p_body            text,
  p_effect          text,
  p_reply_to        uuid default null,
  p_bubble          text default null
)
returns public.messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_msg public.messages;
begin
  if p_effect is not null and p_effect not in ('confetti', 'love', 'fire', 'balls', 'sparkles') then
    raise exception 'Pick one of the effects.';
  end if;
  if p_bubble is not null and p_bubble not in ('glow', 'hearts', 'tulips', 'fire', 'cake') then
    raise exception 'Pick one of the bubble styles.';
  end if;
  v_msg := public.send_chat_message(p_conversation_id, 'text', p_body, p_reply_to => p_reply_to);
  update public.messages set effect = p_effect, bubble = p_bubble where id = v_msg.id returning * into v_msg;
  return v_msg;
end;
$$;

-- Schedule: + the bubble style.
drop function if exists public.schedule_message(uuid, text, text, timestamptz);
create function public.schedule_message(p_conversation_id uuid, p_body text, p_effect text, p_send_at timestamptz, p_bubble text default null)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'This chat isn''t yours.';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then
    raise exception 'Write a message first (up to 1000 characters).';
  end if;
  if p_effect is not null and p_effect not in ('confetti', 'love', 'fire', 'balls', 'sparkles') then
    raise exception 'Pick one of the effects.';
  end if;
  if p_bubble is not null and p_bubble not in ('glow', 'hearts', 'tulips', 'fire', 'cake') then
    raise exception 'Pick one of the bubble styles.';
  end if;
  if p_send_at is null or p_send_at < now() + interval '1 minute' or p_send_at > now() + interval '30 days' then
    raise exception 'Pick a time between 1 minute and 30 days from now.';
  end if;
  if (select count(*) from public.scheduled_messages where sender_id = auth.uid() and status = 'pending') >= 25 then
    raise exception 'You can have up to 25 scheduled messages at a time.';
  end if;
  insert into public.scheduled_messages (conversation_id, sender_id, body, effect, bubble, send_at)
  values (p_conversation_id, auth.uid(), btrim(p_body), p_effect, p_bubble, p_send_at)
  returning id into v_id;
  return v_id;
end;
$$;

-- The cron sender: also copies the bubble style.
create or replace function public.deliver_scheduled_messages()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s   public.scheduled_messages%rowtype;
  v_msg public.messages;
begin
  for v_s in
    select * from public.scheduled_messages
    where status = 'pending' and send_at <= now()
    order by send_at
    limit 200
    for update skip locked
  loop
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', v_s.sender_id, 'role', 'authenticated')::text, true);
      v_msg := public.send_chat_message(v_s.conversation_id, 'text', v_s.body);
      if v_s.effect is not null or v_s.bubble is not null then
        update public.messages set effect = v_s.effect, bubble = v_s.bubble where id = v_msg.id;
      end if;
      update public.scheduled_messages set status = 'sent' where id = v_s.id;
    exception when others then
      update public.scheduled_messages set status = 'failed', error = left(sqlerrm, 200) where id = v_s.id;
    end;
  end loop;
  perform set_config('request.jwt.claims', '', true);
  delete from public.scheduled_messages
  where (status = 'sent' and send_at < now() - interval '1 day') or (status = 'failed' and send_at < now() - interval '7 days');
end;
$$;
revoke execute on function public.deliver_scheduled_messages() from public, anon, authenticated;

-- Gifts: same as 058, plus 'bouquet' and 'cake'.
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
    if v_style not in ('box', 'letter', 'capsule', 'secret', 'bouquet', 'cake') then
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
                              when 'capsule' then '⏳ A time capsule' when 'bouquet' then '💐 Flowers for you'
                              when 'cake' then '🎂 A birthday cake' else '🤫 A secret message' end;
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

do $$
declare
  f text;
begin
  foreach f in array array[
    'send_effect_message(uuid, text, text, uuid, text)',
    'schedule_message(uuid, text, text, timestamptz, text)',
    'send_chat_extra(uuid, text, text, jsonb, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
