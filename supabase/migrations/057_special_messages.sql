-- 057: special messages (like Instagram's "send with effect" and scheduled
-- messages), in one-to-one chats and groups.
--
--  * Effects: a text message can carry an effect that plays full screen
--    when it arrives: confetti, love (hearts), fire, game on (sports balls)
--    or sparkles. Stored as messages.effect.
--  * Scheduled: write it now, it's sent later (1 minute to 30 days ahead).
--    Only you see your scheduled messages until they're sent; you can cancel
--    them. A pg_cron job sends due messages every minute through the normal
--    send_chat_message, AS you, so every chat rule still applies at that
--    moment (blocked, left the group, only admins can send...). If a rule
--    stops it, it's marked failed and you see why.
--
-- Run this whole file once in the Supabase SQL Editor.

alter table public.messages add column if not exists effect text
  check (effect is null or effect in ('confetti', 'love', 'fire', 'balls', 'sparkles'));

-- ---------------------------------------------------------------------
-- Send with an effect: the normal send, then the effect on that message.
-- ---------------------------------------------------------------------
create or replace function public.send_effect_message(p_conversation_id uuid, p_body text, p_effect text, p_reply_to uuid default null)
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
  v_msg := public.send_chat_message(p_conversation_id, 'text', p_body, p_reply_to => p_reply_to);
  update public.messages set effect = p_effect where id = v_msg.id returning * into v_msg;
  return v_msg;
end;
$$;

-- ---------------------------------------------------------------------
-- Scheduled messages
-- ---------------------------------------------------------------------
create table if not exists public.scheduled_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references auth.users (id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 1000),
  effect          text check (effect is null or effect in ('confetti', 'love', 'fire', 'balls', 'sparkles')),
  send_at         timestamptz not null,
  status          text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  error           text,
  created_at      timestamptz not null default now()
);
create index if not exists scheduled_messages_due_idx on public.scheduled_messages (send_at) where status = 'pending';
create index if not exists scheduled_messages_mine_idx on public.scheduled_messages (sender_id, conversation_id);

alter table public.scheduled_messages enable row level security;
revoke all on public.scheduled_messages from anon, authenticated;
-- (no policies: only the functions below read or write it)

create or replace function public.schedule_message(p_conversation_id uuid, p_body text, p_effect text, p_send_at timestamptz)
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
  if p_send_at is null or p_send_at < now() + interval '1 minute' or p_send_at > now() + interval '30 days' then
    raise exception 'Pick a time between 1 minute and 30 days from now.';
  end if;
  if (select count(*) from public.scheduled_messages where sender_id = auth.uid() and status = 'pending') >= 25 then
    raise exception 'You can have up to 25 scheduled messages at a time.';
  end if;
  insert into public.scheduled_messages (conversation_id, sender_id, body, effect, send_at)
  values (p_conversation_id, auth.uid(), btrim(p_body), p_effect, p_send_at)
  returning id into v_id;
  return v_id;
end;
$$;

-- My scheduled messages in a chat (pending, plus ones that failed in the last day).
create or replace function public.get_scheduled_messages(p_conversation_id uuid)
returns table (id uuid, body text, effect text, send_at timestamptz, status text, error text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id, s.body, s.effect, s.send_at, s.status, s.error
  from public.scheduled_messages s
  where s.conversation_id = p_conversation_id and s.sender_id = auth.uid()
    and (s.status = 'pending' or (s.status = 'failed' and s.send_at > now() - interval '1 day'))
  order by s.send_at;
$$;

create or replace function public.cancel_scheduled_message(p_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.scheduled_messages where id = p_id and sender_id = auth.uid() and status <> 'sent';
$$;

-- Every minute (pg_cron): send what's due. Each one is sent AS its writer
-- (auth.uid() reads the request's JWT claims, set here for this transaction
-- only), so send_chat_message checks everything as if they tapped Send now.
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
      if v_s.effect is not null then
        update public.messages set effect = v_s.effect where id = v_msg.id;
      end if;
      update public.scheduled_messages set status = 'sent' where id = v_s.id;
    exception when others then
      update public.scheduled_messages set status = 'failed', error = left(sqlerrm, 200) where id = v_s.id;
    end;
  end loop;
  perform set_config('request.jwt.claims', '', true);
  -- tidy up: sent ones after a day, failed ones after a week
  delete from public.scheduled_messages
  where (status = 'sent' and send_at < now() - interval '1 day') or (status = 'failed' and send_at < now() - interval '7 days');
end;
$$;
revoke execute on function public.deliver_scheduled_messages() from public, anon, authenticated;

select cron.unschedule('deliver-scheduled-messages') where exists (select 1 from cron.job where jobname = 'deliver-scheduled-messages');
select cron.schedule('deliver-scheduled-messages', '* * * * *', 'select public.deliver_scheduled_messages()');

-- ---------------------------------------------------------------------
-- Grants (logged-in users only)
-- ---------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'send_effect_message(uuid, text, text, uuid)',
    'schedule_message(uuid, text, text, timestamptz)',
    'get_scheduled_messages(uuid)',
    'cancel_scheduled_message(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
