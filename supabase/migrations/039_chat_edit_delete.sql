-- Chat: edit, delete for me, delete for everyone (unsend), delete a chat.
--
-- * Edit: your own TEXT messages, within 15 minutes of sending (like
--   Instagram). Both sides see the new text and "edited".
-- * Delete for everyone: your own messages, anytime. The content is wiped
--   (the app also removes the photo/video file) and both sides see
--   "Message deleted".
-- * Delete for me: any message in your chats, hidden only for you.
-- * Delete chat: hides the whole chat for you only. If a new message comes
--   later, the chat returns with just the messages after that.
-- Messages are now read through get_chat_messages, which leaves out what
-- you've deleted for yourself.

-- =====================================================================
-- 1. Columns + "hidden for me"
-- =====================================================================
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted_at timestamptz; -- deleted for everyone

-- A deleted-for-everyone message keeps no content, so the shape rule allows it empty.
alter table public.messages drop constraint if exists messages_shape;
alter table public.messages add constraint messages_shape check (
  deleted_at is not null
  or (kind = 'text' and body is not null and char_length(btrim(body)) >= 1)
  or (kind in ('photo', 'video') and media_path is not null)
  or (kind = 'gif' and gif_url ~ '^https://media[0-9]*\.giphy\.com/')
  or (kind = 'sticker' and sticker ~ '^[a-z0-9-]{1,40}$')
  or (kind = 'drawing' and drawing is not null and pg_column_size(drawing) < 150000)
  or (kind = 'booking' and booking_code ~ '^LFG-[A-Z0-9]{3,10}$')
);

alter table public.conversations add column if not exists a_cleared_at timestamptz; -- "Delete chat" for user_a
alter table public.conversations add column if not exists b_cleared_at timestamptz; -- ... for user_b

create table if not exists public.message_hidden (
  user_id    uuid not null references auth.users (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  primary key (user_id, message_id)
);
alter table public.message_hidden enable row level security;
revoke all on public.message_hidden from anon, authenticated; -- only the functions below use it

-- =====================================================================
-- 2. Read a chat's messages (minus what I deleted for myself)
-- =====================================================================
create or replace function public.get_chat_messages(p_conversation_id uuid, p_limit int default 200)
returns setof public.messages
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select * from (
    select m.*
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation_id
      and (c.user_a = auth.uid() or c.user_b = auth.uid())
      and m.created_at > coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity')
      and not exists (select 1 from public.message_hidden h where h.user_id = auth.uid() and h.message_id = m.id)
    order by m.created_at desc
    limit least(greatest(p_limit, 1), 500)
  ) x
  order by x.created_at;
$$;
revoke execute on function public.get_chat_messages(uuid, int) from public, anon;
grant execute on function public.get_chat_messages(uuid, int) to authenticated;

-- =====================================================================
-- 3. Edit (own text, within 15 minutes)
-- =====================================================================
create or replace function public.edit_chat_message(p_message_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_msg  public.messages;
begin
  select * into v_msg from public.messages where id = p_message_id for update;
  if not found or v_msg.sender_id <> auth.uid() then
    raise exception 'You can only edit your own messages.';
  end if;
  if v_msg.kind <> 'text' or v_msg.deleted_at is not null then
    raise exception 'Only text messages can be edited.';
  end if;
  if v_msg.created_at < now() - interval '15 minutes' then
    raise exception 'Messages can be edited for 15 minutes after sending.';
  end if;
  if char_length(v_body) = 0 or char_length(v_body) > 1000 then
    raise exception 'A message needs 1 to 1000 characters.';
  end if;

  update public.messages set body = v_body, edited_at = now() where id = p_message_id returning * into v_msg;
  -- Keep the chat list preview in step if this is the latest message.
  update public.conversations set last_message = left(v_body, 120)
  where id = v_msg.conversation_id and last_message_at = v_msg.created_at;
  return v_msg;
end;
$$;

-- =====================================================================
-- 4. Delete for everyone (own messages, anytime). Returns the photo/video
--    path (if any) so the app can delete the file from storage too.
-- =====================================================================
create or replace function public.unsend_chat_message(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_msg public.messages;
begin
  select * into v_msg from public.messages where id = p_message_id for update;
  if not found or v_msg.sender_id <> auth.uid() then
    raise exception 'You can only delete your own messages for everyone.';
  end if;
  if v_msg.deleted_at is not null then
    return null;
  end if;

  update public.messages
  set deleted_at = now(), body = null, media_path = null, gif_url = null, sticker = null,
      drawing = null, booking_code = null, edited_at = null
  where id = p_message_id;

  update public.conversations set last_message = 'Message deleted'
  where id = v_msg.conversation_id and last_message_at = v_msg.created_at;
  return v_msg.media_path;
end;
$$;

-- =====================================================================
-- 5. Delete for me (any message in my chats)
-- =====================================================================
create or replace function public.hide_chat_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.id = p_message_id and (c.user_a = auth.uid() or c.user_b = auth.uid())
  ) then
    raise exception 'This message isn''t in your chats.';
  end if;
  insert into public.message_hidden (user_id, message_id) values (auth.uid(), p_message_id)
  on conflict do nothing;
end;
$$;

-- =====================================================================
-- 6. Delete chat (for me)
-- =====================================================================
create or replace function public.clear_chat_for_me(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.conversations
  set a_cleared_at = case when user_a = auth.uid() then now() else a_cleared_at end,
      b_cleared_at = case when user_b = auth.uid() then now() else b_cleared_at end,
      a_last_read_at = case when user_a = auth.uid() then now() else a_last_read_at end,
      b_last_read_at = case when user_b = auth.uid() then now() else b_last_read_at end
  where id = p_conversation_id and (user_a = auth.uid() or user_b = auth.uid());
  if not found then
    raise exception 'This chat isn''t yours.';
  end if;
end;
$$;

revoke execute on function public.edit_chat_message(uuid, text) from public, anon;
revoke execute on function public.unsend_chat_message(uuid) from public, anon;
revoke execute on function public.hide_chat_message(uuid) from public, anon;
revoke execute on function public.clear_chat_for_me(uuid) from public, anon;
grant execute on function public.edit_chat_message(uuid, text) to authenticated;
grant execute on function public.unsend_chat_message(uuid) to authenticated;
grant execute on function public.hide_chat_message(uuid) to authenticated;
grant execute on function public.clear_chat_for_me(uuid) to authenticated;

-- =====================================================================
-- 7. Chat list: a chat I deleted stays hidden until a newer message
--    arrives; unread counts start after my "Delete chat" too.
-- =====================================================================
create or replace function public.get_my_chats()
returns table (
  id              uuid,
  other_id        uuid,
  other_kind      text,
  title           text,
  avatar_path     text,
  turf_name       text,
  is_request      boolean,
  last_message    text,
  last_message_at timestamptz,
  last_from_me    boolean,
  unread          int,
  blocked_by_me   boolean,
  blocked_me      boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with mine as (
    select c.*,
           case when c.user_a = auth.uid() then c.user_b else c.user_a end as other,
           case when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end as my_read,
           coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity') as my_cleared
    from public.conversations c
    where (c.user_a = auth.uid() or c.user_b = auth.uid())
      and c.last_message_at is not null
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select m.id, m.other, t.kind, t.title, t.avatar_path, tf.name,
         m.status = 'request' and m.created_by <> auth.uid(),
         m.last_message, m.last_message_at, m.last_sender_id = auth.uid(),
         (select count(*)::int from public.messages x
          where x.conversation_id = m.id and x.sender_id <> auth.uid()
            and x.created_at > greatest(m.my_read, m.my_cleared) and x.deleted_at is null),
         m.blocked_by = auth.uid(),
         m.blocked_by is not null and m.blocked_by <> auth.uid()
  from mine m
  cross join lateral public.chat_title(m.other) t
  left join public.turfs tf on tf.id = m.turf_id
  where m.last_message_at > m.my_cleared
  order by m.last_message_at desc;
$$;
