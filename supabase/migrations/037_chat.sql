-- In-app chat between a player and a turf (its owner).
--
-- No phone numbers or emails anywhere: the owner sees the player's @username
-- and avatar, the player sees the turf's name and photo.
-- One conversation per player per turf. Owners reply; they can block a player
-- from messaging their turf. Everything is written through the functions
-- below (checked + rate-limited); the app can only READ its own chats.
--
-- 1. Tables: conversations, messages (+ RLS, Realtime)
-- 2. start_conversation   - player opens (or reopens) a chat with a turf
-- 3. send_message         - either side sends (max 1000 characters, 20 a minute)
-- 4. mark_conversation_read
-- 5. set_conversation_blocked (owner)
-- 6. get_my_conversations - the inbox: the other side's name/avatar, last message, unread
-- 7. get_chat_unread_count - the number on the chat icon

-- =====================================================================
-- 1. TABLES
-- =====================================================================
create table if not exists public.conversations (
  id                  uuid primary key default gen_random_uuid(),
  turf_id             uuid not null references public.turfs (id) on delete cascade,
  player_id           uuid not null references auth.users (id) on delete cascade,
  owner_id            uuid not null references auth.users (id) on delete cascade, -- the turf's owner when the chat started
  created_at          timestamptz not null default now(),
  last_message_at     timestamptz,
  last_message        text,          -- short preview for the inbox
  last_sender_id      uuid,
  player_last_read_at timestamptz not null default now(),
  owner_last_read_at  timestamptz not null default now(),
  blocked             boolean not null default false, -- the owner blocked this player
  unique (turf_id, player_id)
);
create index if not exists conversations_player_idx on public.conversations (player_id, last_message_at desc);
create index if not exists conversations_owner_idx on public.conversations (owner_id, last_message_at desc);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references auth.users (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 1000),
  created_at      timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- You read only the chats you're part of (and their messages).
drop policy if exists "conversations: read own" on public.conversations;
create policy "conversations: read own" on public.conversations
  for select to authenticated
  using (player_id = (select auth.uid()) or owner_id = (select auth.uid()));

drop policy if exists "messages: read in own conversations" on public.messages;
create policy "messages: read in own conversations" on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and (c.player_id = (select auth.uid()) or c.owner_id = (select auth.uid()))
  ));

revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations, public.messages to authenticated;

-- Live: new messages + inbox changes (RLS above decides who receives them).
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations') then
    alter publication supabase_realtime add table public.conversations;
  end if;
end;
$$;

-- =====================================================================
-- 2. START A CHAT (players only, with an active turf that has an owner)
-- =====================================================================
create or replace function public.start_conversation(p_turf_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me    uuid := auth.uid();
  v_owner uuid;
  v_id    uuid;
begin
  if v_me is null then
    raise exception 'Please log in to message a turf.';
  end if;
  if (select role from public.profiles where id = v_me) is distinct from 'player' then
    raise exception 'Only player accounts can message turfs.';
  end if;

  select owner_id into v_owner from public.turfs where id = p_turf_id and status = 'active';
  if not found then
    raise exception 'This turf isn''t available.';
  end if;
  if v_owner is null then
    raise exception 'This is a demo turf without an owner to message.';
  end if;

  insert into public.conversations (turf_id, player_id, owner_id)
  values (p_turf_id, v_me, v_owner)
  on conflict (turf_id, player_id) do nothing;

  select id into v_id from public.conversations where turf_id = p_turf_id and player_id = v_me;
  return v_id;
end;
$$;

revoke execute on function public.start_conversation(uuid) from public, anon;
grant execute on function public.start_conversation(uuid) to authenticated;

-- =====================================================================
-- 3. SEND A MESSAGE
-- =====================================================================
create or replace function public.send_message(p_conversation_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me   uuid := auth.uid();
  v_conv public.conversations%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
  v_msg  public.messages;
begin
  select * into v_conv from public.conversations where id = p_conversation_id for update;
  if not found or v_me is null or (v_me <> v_conv.player_id and v_me <> v_conv.owner_id) then
    raise exception 'This chat isn''t yours.';
  end if;
  if v_conv.blocked and v_me = v_conv.player_id then
    raise exception 'This turf isn''t accepting your messages.';
  end if;
  if char_length(v_body) = 0 then
    raise exception 'Type a message first.';
  end if;
  if char_length(v_body) > 1000 then
    raise exception 'Keep messages under 1000 characters.';
  end if;
  -- No spam: at most 20 messages a minute from one person.
  if (select count(*) from public.messages
      where sender_id = v_me and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You''re sending messages too fast. Wait a moment.';
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation_id, v_me, v_body)
  returning * into v_msg;

  update public.conversations
  set last_message_at = v_msg.created_at,
      last_message = left(v_body, 120),
      last_sender_id = v_me,
      player_last_read_at = case when v_me = player_id then v_msg.created_at else player_last_read_at end,
      owner_last_read_at = case when v_me = owner_id then v_msg.created_at else owner_last_read_at end
  where id = p_conversation_id;

  return v_msg;
end;
$$;

revoke execute on function public.send_message(uuid, text) from public, anon;
grant execute on function public.send_message(uuid, text) to authenticated;

-- =====================================================================
-- 4. MARK AS READ (when you open the chat)
-- =====================================================================
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.conversations
  set player_last_read_at = case when player_id = auth.uid() then now() else player_last_read_at end,
      owner_last_read_at = case when owner_id = auth.uid() then now() else owner_last_read_at end
  where id = p_conversation_id and (player_id = auth.uid() or owner_id = auth.uid());
end;
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- =====================================================================
-- 5. BLOCK / UNBLOCK A PLAYER (the turf's owner only)
-- =====================================================================
create or replace function public.set_conversation_blocked(p_conversation_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.conversations set blocked = p_blocked
  where id = p_conversation_id and owner_id = auth.uid();
  if not found then
    raise exception 'Only the turf''s owner can block in this chat.';
  end if;
end;
$$;

revoke execute on function public.set_conversation_blocked(uuid, boolean) from public, anon;
grant execute on function public.set_conversation_blocked(uuid, boolean) to authenticated;

-- =====================================================================
-- 6. MY CHATS (the inbox). The other side: for a player, the turf (name +
--    photo); for an owner, the player (@username + avatar). Never a phone,
--    email, gender or full name.
-- =====================================================================
create or replace function public.get_my_conversations()
returns table (
  id              uuid,
  turf_id         uuid,
  i_am_owner      boolean,
  title           text,   -- turf name (player's view) or @username (owner's view)
  subtitle        text,   -- "Turf owner" or the turf the player messaged
  avatar_path     text,   -- turf photo or the player's avatar
  last_message    text,
  last_message_at timestamptz,
  last_from_me    boolean,
  unread          int,
  blocked         boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id, c.turf_id,
         c.owner_id = auth.uid(),
         case when c.owner_id = auth.uid() then '@' || p.username else t.name end,
         case when c.owner_id = auth.uid() then t.name else 'Turf owner' end,
         case when c.owner_id = auth.uid() then p.avatar_path else t.photo_paths[1] end,
         c.last_message, c.last_message_at,
         c.last_sender_id = auth.uid(),
         (select count(*)::int from public.messages m
          where m.conversation_id = c.id and m.sender_id <> auth.uid()
            and m.created_at > case when c.owner_id = auth.uid() then c.owner_last_read_at else c.player_last_read_at end),
         c.blocked
  from public.conversations c
  join public.turfs t on t.id = c.turf_id
  join public.profiles p on p.id = c.player_id
  where (c.player_id = auth.uid() or c.owner_id = auth.uid())
    and c.last_message_at is not null            -- an opened chat with no messages yet isn't listed
  order by c.last_message_at desc;
$$;

revoke execute on function public.get_my_conversations() from public, anon;
grant execute on function public.get_my_conversations() to authenticated;

-- =====================================================================
-- 7. UNREAD CHATS (the badge on the chat icon)
-- =====================================================================
create or replace function public.get_chat_unread_count()
returns int
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::int from public.conversations c
  where (c.player_id = auth.uid() or c.owner_id = auth.uid())
    and exists (
      select 1 from public.messages m
      where m.conversation_id = c.id and m.sender_id <> auth.uid()
        and m.created_at > case when c.owner_id = auth.uid() then c.owner_last_read_at else c.player_last_read_at end
    );
$$;

revoke execute on function public.get_chat_unread_count() from public, anon;
grant execute on function public.get_chat_unread_count() to authenticated;
