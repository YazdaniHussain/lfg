-- Chat, part 5: chat details (like Instagram's chat info page).
--
-- 1. Names: a player's real name shows in ACCEPTED chats (big, with
--    @username under it). Message requests and private accounts still show
--    only @username. Owners keep showing their owner name.
-- 2. Nicknames, shared by both people: either person can give a nickname to
--    themselves or to the other one. Both see it.
-- 3. Chat background, shared by both people: one of the app's backgrounds
--    (a key like "aura:orbit") or a photo in this chat's private folder.
-- 4. Changes to nicknames and backgrounds post a small line in the chat
--    (kind 'event'), so nothing changes silently.
-- 5. Search inside a chat (text messages from both people).
-- 6. Shared media: photos, videos, files and saved Pitch Reports.
-- 7. Hidden chats (own table, only you can read it): a hidden chat leaves your list. New
--    messages keep it hidden; the list only shows "Hidden chats · N new"
--    with no name, so nobody looking at your phone sees who wrote.

-- ---------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------
alter table public.conversations add column if not exists nickname_a text check (char_length(nickname_a) between 1 and 30);
alter table public.conversations add column if not exists nickname_b text check (char_length(nickname_b) between 1 and 30);
alter table public.conversations add column if not exists bg_key text check (bg_key ~ '^[a-z0-9-]{1,20}:[a-z0-9-]{1,20}$');
alter table public.conversations add column if not exists bg_path text;

-- Hidden chats live in their OWN table, not on the chat row: both people can
-- read the chat row, and hiding must stay secret from the other person.
create table if not exists public.chat_hidden (
  user_id         uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  hidden_at       timestamptz not null default now(),
  primary key (user_id, conversation_id)
);
alter table public.chat_hidden enable row level security;
drop policy if exists "chat_hidden: read own" on public.chat_hidden;
create policy "chat_hidden: read own" on public.chat_hidden
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.chat_hidden to authenticated; -- writes only through set_chat_hidden

-- 'event' = a small centred line ("@riya set the background to Aura · Orbit").
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text', 'photo', 'video', 'gif', 'sticker', 'drawing', 'booking', 'tournament', 'huddle', 'snap', 'photo_sticker', 'file', 'event'));

alter table public.messages drop constraint if exists messages_shape;
alter table public.messages add constraint messages_shape check (
  deleted_at is not null
  or (kind = 'text' and body is not null and char_length(btrim(body)) >= 1)
  or (kind = 'event' and body is not null)
  or (kind in ('photo', 'video', 'photo_sticker') and media_path is not null)
  or (kind = 'file' and media_path is not null and stamp ? 'name')
  or (kind = 'gif' and gif_url ~ '^https://media[0-9]*\.giphy\.com/')
  or (kind = 'sticker' and sticker ~ '^[a-z0-9-]{1,40}$')
  or (kind = 'drawing' and drawing is not null and pg_column_size(drawing) < 150000)
  or (kind = 'booking' and booking_code ~ '^LFG-[A-Z0-9]{3,10}$')
  or (kind = 'tournament' and tournament_id is not null)
  or (kind = 'huddle' and huddle_id is not null)
  or (kind = 'snap' and media_path is not null and (expires_at is not null or saved_at is not null))
);

-- ---------------------------------------------------------------------
-- Who someone is in a chat: real name only when the chat is accepted and
-- their account is public (owners: always their owner name).
-- ---------------------------------------------------------------------
create or replace function public.chat_person(p_conversation_id uuid, p_user uuid)
returns table (name text, username text, kind text, avatar_path text, nickname text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
           when p.role = 'owner' then p.full_name
           when c.status = 'active' and p.is_public then p.full_name
         end,
         p.username, p.role, p.avatar_path,
         case when c.user_a = p_user then c.nickname_a else c.nickname_b end
  from public.conversations c
  join public.profiles p on p.id = p_user
  where c.id = p_conversation_id and p_user in (c.user_a, c.user_b);
$$;
revoke execute on function public.chat_person(uuid, uuid) from public, anon, authenticated;

-- What the chat list and header call them: nickname, else name, else @username.
create or replace function public.chat_label(p_conversation_id uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(x.nickname, x.name, '@' || x.username, 'LFG user')
  from public.chat_person(p_conversation_id, p_user) x;
$$;
revoke execute on function public.chat_label(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Chat header (v2): + name, username, both nicknames, background, hidden.
-- ---------------------------------------------------------------------
drop function if exists public.get_chat_header(uuid);
create function public.get_chat_header(p_conversation_id uuid)
returns table (
  other_id       uuid,
  other_kind     text,
  title          text,      -- nickname, else name, else @username
  other_name     text,      -- real name (accepted chats, public accounts, owners)
  other_username text,      -- players only
  other_nickname text,      -- nickname given to them
  my_nickname    text,      -- nickname given to me
  avatar_path    text,
  turf_name      text,
  status         text,
  is_request     boolean,   -- a request sent TO me
  i_started      boolean,
  blocked_by_me  boolean,
  blocked_me     boolean,
  other_read_at  timestamptz,
  bg_key         text,
  bg_path        text,
  hidden         boolean    -- hidden by me
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select o.other, x.kind, public.chat_label(c.id, o.other), x.name, x.username, x.nickname,
         case when c.user_a = auth.uid() then c.nickname_a else c.nickname_b end,
         x.avatar_path, tf.name, c.status,
         c.status = 'request' and c.created_by <> auth.uid(),
         c.created_by = auth.uid(),
         c.blocked_by = auth.uid(),
         c.blocked_by is not null and c.blocked_by <> auth.uid(),
         case when c.status = 'active' then (case when c.user_a = auth.uid() then c.b_last_read_at else c.a_last_read_at end) end,
         c.bg_key, c.bg_path,
         exists (select 1 from public.chat_hidden h where h.user_id = auth.uid() and h.conversation_id = c.id)
  from public.conversations c
  cross join lateral (select case when c.user_a = auth.uid() then c.user_b else c.user_a end as other) o
  cross join lateral public.chat_person(c.id, o.other) x
  left join public.turfs tf on tf.id = c.turf_id
  where c.id = p_conversation_id and (c.user_a = auth.uid() or c.user_b = auth.uid());
$$;
revoke execute on function public.get_chat_header(uuid) from public, anon;
grant execute on function public.get_chat_header(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Chat list: the normal list (not hidden) or the hidden list. Same columns
-- as before (039), the title now uses nickname / name / @username.
-- ---------------------------------------------------------------------
create or replace function public.chat_list(p_hidden boolean)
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
           coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity') as my_cleared,
           exists (select 1 from public.chat_hidden h where h.user_id = auth.uid() and h.conversation_id = c.id) as my_hidden
    from public.conversations c
    where (c.user_a = auth.uid() or c.user_b = auth.uid())
      and c.last_message_at is not null
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select m.id, m.other, x.kind, public.chat_label(m.id, m.other), x.avatar_path, tf.name,
         m.status = 'request' and m.created_by <> auth.uid(),
         m.last_message, m.last_message_at, m.last_sender_id = auth.uid(),
         (select count(*)::int from public.messages y
          where y.conversation_id = m.id and y.sender_id <> auth.uid()
            and y.created_at > greatest(m.my_read, m.my_cleared) and y.deleted_at is null),
         m.blocked_by = auth.uid(),
         m.blocked_by is not null and m.blocked_by <> auth.uid()
  from mine m
  cross join lateral public.chat_person(m.id, m.other) x
  left join public.turfs tf on tf.id = m.turf_id
  where m.last_message_at > m.my_cleared
    and m.my_hidden = p_hidden
  order by m.last_message_at desc;
$$;
revoke execute on function public.chat_list(boolean) from public, anon, authenticated;

create or replace function public.get_my_chats()
returns table (
  id uuid, other_id uuid, other_kind text, title text, avatar_path text, turf_name text, is_request boolean,
  last_message text, last_message_at timestamptz, last_from_me boolean, unread int, blocked_by_me boolean, blocked_me boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select * from public.chat_list(false);
$$;

create or replace function public.get_hidden_chats()
returns table (
  id uuid, other_id uuid, other_kind text, title text, avatar_path text, turf_name text, is_request boolean,
  last_message text, last_message_at timestamptz, last_from_me boolean, unread int, blocked_by_me boolean, blocked_me boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select * from public.chat_list(true);
$$;
revoke execute on function public.get_hidden_chats() from public, anon;
grant execute on function public.get_hidden_chats() to authenticated;

-- Badge (v2): hidden chats don't count on the Chats tab; they're only a
-- number for the quiet "Hidden chats · N new" row.
drop function if exists public.get_chat_badge();
create function public.get_chat_badge()
returns table (unread_chats int, requests int, hidden_unread int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with mine as (
    select c.*,
           exists (select 1 from public.chat_hidden h where h.user_id = auth.uid() and h.conversation_id = c.id) as my_hidden,
           exists (
             select 1 from public.messages x
             where x.conversation_id = c.id and x.sender_id <> auth.uid() and x.deleted_at is null
               and x.created_at > greatest(
                 case when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end,
                 coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity'))
           ) as has_unread
    from public.conversations c
    where (c.user_a = auth.uid() or c.user_b = auth.uid())
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select
    count(*) filter (where not my_hidden and has_unread and not (status = 'request' and created_by <> auth.uid()))::int,
    count(*) filter (where not my_hidden and status = 'request' and created_by <> auth.uid() and last_message_at is not null)::int,
    count(*) filter (where my_hidden and has_unread)::int
  from mine;
$$;
revoke execute on function public.get_chat_badge() from public, anon;
grant execute on function public.get_chat_badge() to authenticated;

-- ---------------------------------------------------------------------
-- A small "event" line in the chat (only these functions write them).
-- ---------------------------------------------------------------------
create or replace function public.chat_event(p_conversation_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_at timestamptz := now();
begin
  insert into public.messages (conversation_id, sender_id, kind, body, created_at)
  values (p_conversation_id, auth.uid(), 'event', left(p_text, 200), v_at);
  update public.conversations
  set last_message_at = v_at, last_message = left(p_text, 80), last_sender_id = auth.uid()
  where id = p_conversation_id;
end;
$$;
revoke execute on function public.chat_event(uuid, text) from public, anon, authenticated;

-- Lock my chat row; refuses if I'm not in it or it's blocked.
create or replace function public.chat_for_change(p_conversation_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype;
begin
  select * into v_c from public.conversations
  where id = p_conversation_id and (user_a = auth.uid() or user_b = auth.uid())
  for update;
  if not found then
    raise exception 'Chat not found.';
  end if;
  if v_c.blocked_by is not null then
    raise exception 'This chat is blocked.';
  end if;
  return v_c;
end;
$$;
revoke execute on function public.chat_for_change(uuid) from public, anon, authenticated;

-- Nickname: p_for_me = true sets MY nickname, false sets theirs. Empty = remove.
create or replace function public.set_chat_nickname(p_conversation_id uuid, p_for_me boolean, p_nickname text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c      public.conversations%rowtype := public.chat_for_change(p_conversation_id);
  v_target uuid;
  v_nick   text := nullif(btrim(coalesce(p_nickname, '')), '');
  v_me     text := public.chat_label(p_conversation_id, auth.uid());
begin
  if v_nick is not null and char_length(v_nick) > 30 then
    raise exception 'A nickname can be at most 30 characters.';
  end if;
  v_target := case when p_for_me then auth.uid() when v_c.user_a = auth.uid() then v_c.user_b else v_c.user_a end;
  if v_target = v_c.user_a then
    update public.conversations set nickname_a = v_nick where id = v_c.id;
  else
    update public.conversations set nickname_b = v_nick where id = v_c.id;
  end if;
  perform public.chat_event(v_c.id,
    v_me || case
      when v_nick is null and p_for_me then ' removed their nickname'
      when v_nick is null then ' removed a nickname'
      when p_for_me then ' set their nickname to ' || v_nick
      else ' set a nickname: ' || v_nick
    end);
end;
$$;
revoke execute on function public.set_chat_nickname(uuid, boolean, text) from public, anon;
grant execute on function public.set_chat_nickname(uuid, boolean, text) to authenticated;

-- Background: a built-in one (p_key, with its name for the chat line), a
-- photo already uploaded into MY folder of this chat (p_path), or neither
-- (back to plain).
create or replace function public.set_chat_background(p_conversation_id uuid, p_key text, p_label text, p_path text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c  public.conversations%rowtype := public.chat_for_change(p_conversation_id);
  v_me text := public.chat_label(p_conversation_id, auth.uid());
begin
  if p_key is not null and p_path is not null then
    raise exception 'Pick a background or a photo, not both.';
  end if;
  if p_path is not null and p_path !~ ('^' || v_c.id::text || '/' || auth.uid()::text || '/[0-9a-f-]{36}\.jpg$') then
    raise exception 'That photo isn''t in this chat.';
  end if;
  update public.conversations set bg_key = p_key, bg_path = p_path where id = v_c.id;
  perform public.chat_event(v_c.id,
    v_me || case
      when p_path is not null then ' set a photo as the chat background'
      when p_key is not null then ' set the chat background to ' || left(coalesce(p_label, 'a new look'), 40)
      else ' removed the chat background'
    end);
end;
$$;
revoke execute on function public.set_chat_background(uuid, text, text, text) from public, anon;
grant execute on function public.set_chat_background(uuid, text, text, text) to authenticated;

-- Hide / unhide a chat (just for me; the other person isn't told).
create or replace function public.set_chat_hidden(p_conversation_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.conversations
    where id = p_conversation_id and (user_a = auth.uid() or user_b = auth.uid())
  ) then
    raise exception 'Chat not found.';
  end if;
  if p_hidden then
    insert into public.chat_hidden (user_id, conversation_id) values (auth.uid(), p_conversation_id)
    on conflict do nothing;
  else
    delete from public.chat_hidden where user_id = auth.uid() and conversation_id = p_conversation_id;
  end if;
end;
$$;
revoke execute on function public.set_chat_hidden(uuid, boolean) from public, anon;
grant execute on function public.set_chat_hidden(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Messages I can see in a chat (after my "Delete chat", not hidden by me).
-- ---------------------------------------------------------------------
create or replace function public.visible_messages(p_conversation_id uuid)
returns setof public.messages
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.*
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.conversation_id = p_conversation_id
    and (c.user_a = auth.uid() or c.user_b = auth.uid())
    and m.created_at > coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity')
    and not exists (select 1 from public.message_hidden h where h.user_id = auth.uid() and h.message_id = m.id);
$$;
revoke execute on function public.visible_messages(uuid) from public, anon, authenticated;

-- Search: text messages from both people containing the words (newest first).
create or replace function public.search_chat_messages(p_conversation_id uuid, p_query text)
returns table (id uuid, sender_id uuid, body text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
begin
  if char_length(v_q) < 2 then
    return;
  end if;
  -- % and _ are wildcards in LIKE: escape them so they're searched as text
  v_q := replace(replace(replace(left(v_q, 60), '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select m.id, m.sender_id, m.body, m.created_at
    from public.visible_messages(p_conversation_id) m
    where m.kind = 'text' and m.deleted_at is null and m.body ilike '%' || v_q || '%'
    order by m.created_at desc
    limit 50;
end;
$$;
revoke execute on function public.search_chat_messages(uuid, text) from public, anon;
grant execute on function public.search_chat_messages(uuid, text) to authenticated;

-- Everything from a moment onwards (to jump to an older search result).
create or replace function public.get_chat_messages_since(p_conversation_id uuid, p_since timestamptz)
returns setof public.messages
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select * from public.visible_messages(p_conversation_id) m
  where m.created_at >= p_since
  order by m.created_at
  limit 2000;
$$;
revoke execute on function public.get_chat_messages_since(uuid, timestamptz) from public, anon;
grant execute on function public.get_chat_messages_since(uuid, timestamptz) to authenticated;

-- Shared media: photos, videos, files and SAVED Pitch Reports, newest first.
create or replace function public.get_chat_media(p_conversation_id uuid)
returns setof public.messages
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select * from public.visible_messages(p_conversation_id) m
  where m.deleted_at is null
    and (m.kind in ('photo', 'video', 'file') or (m.kind = 'snap' and m.saved_at is not null))
  order by m.created_at desc
  limit 300;
$$;
revoke execute on function public.get_chat_media(uuid) from public, anon;
grant execute on function public.get_chat_media(uuid) to authenticated;
