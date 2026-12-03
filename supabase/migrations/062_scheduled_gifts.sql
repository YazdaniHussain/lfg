-- 062: schedule gifts too (box, letter, time capsule, secret, bouquet, cake).
--
--  * scheduled_messages gets a kind ('text' or 'gift') and the gift's look
--    (style, wrap, unlock time). The words stay in body, which only the
--    writer can see until it's sent (the table has no read policy).
--  * At send time the cron job hands it to send_chat_extra AS the writer, so
--    every chat rule applies then (blocked, left the group...).
--  * A time capsule must open after it's delivered.
--
-- Run this whole file once in the Supabase SQL Editor.

alter table public.scheduled_messages add column if not exists kind text not null default 'text'
  check (kind in ('text', 'gift'));
alter table public.scheduled_messages add column if not exists gift_stamp jsonb;

create or replace function public.schedule_gift(p_conversation_id uuid, p_body text, p_stamp jsonb, p_send_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id     uuid;
  v_style  text := p_stamp ->> 'style';
  v_unlock timestamptz := nullif(p_stamp ->> 'unlock_at', '')::timestamptz;
begin
  if auth.uid() is null or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'This chat isn''t yours.';
  end if;
  if v_style is null or v_style not in ('box', 'letter', 'capsule', 'secret', 'bouquet', 'cake') then
    raise exception 'Pick a gift style.';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then
    raise exception 'Write what''s inside (up to 1000 characters).';
  end if;
  if p_send_at is null or p_send_at < now() + interval '1 minute' or p_send_at > now() + interval '30 days' then
    raise exception 'Pick a time between 1 minute and 30 days from now.';
  end if;
  if v_style = 'capsule' and (v_unlock is null or v_unlock < p_send_at + interval '1 minute' or v_unlock > p_send_at + interval '1 year') then
    raise exception 'The time capsule must open after it''s delivered.';
  end if;
  if (select count(*) from public.scheduled_messages where sender_id = auth.uid() and status = 'pending') >= 25 then
    raise exception 'You can have up to 25 scheduled messages at a time.';
  end if;
  insert into public.scheduled_messages (conversation_id, sender_id, kind, body, gift_stamp, send_at)
  values (p_conversation_id, auth.uid(), 'gift', btrim(p_body),
          jsonb_build_object('style', v_style, 'wrap', left(coalesce(p_stamp ->> 'wrap', 'lime'), 20),
                             'unlock_at', case when v_style = 'capsule' then v_unlock end),
          p_send_at)
  returning id into v_id;
  return v_id;
end;
$$;

-- The list above the message box: + what kind it is.
drop function if exists public.get_scheduled_messages(uuid);
create function public.get_scheduled_messages(p_conversation_id uuid)
returns table (id uuid, kind text, gift_style text, body text, effect text, send_at timestamptz, status text, error text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id, s.kind, s.gift_stamp ->> 'style', s.body, s.effect, s.send_at, s.status, s.error
  from public.scheduled_messages s
  where s.conversation_id = p_conversation_id and s.sender_id = auth.uid()
    and (s.status = 'pending' or (s.status = 'failed' and s.send_at > now() - interval '1 day'))
  order by s.send_at;
$$;

-- The cron sender: texts as before, gifts through send_chat_extra.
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
      if v_s.kind = 'gift' then
        perform public.send_chat_extra(v_s.conversation_id, 'gift', null, v_s.gift_stamp, v_s.body);
      else
        v_msg := public.send_chat_message(v_s.conversation_id, 'text', v_s.body);
        if v_s.effect is not null or v_s.bubble is not null then
          update public.messages set effect = v_s.effect, bubble = v_s.bubble where id = v_msg.id;
        end if;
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

do $$
declare
  f text;
begin
  foreach f in array array['schedule_gift(uuid, text, jsonb, timestamptz)', 'get_scheduled_messages(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
