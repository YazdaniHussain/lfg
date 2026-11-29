-- Chat with anyone, like Instagram DMs (replaces the turf-only chat of 037,
-- which only held demo test messages).
--
-- * One chat per pair of people (players and owners alike).
-- * Message requests: if the other person doesn't follow you, your chat
--   lands in their "Requests" until they Accept (or reply). Chats started
--   from a turf page go straight to the owner (it's a business chat).
-- * Block: either person can block; the other can't send any more.
-- * Message kinds: text, photo, video, gif, sticker, drawing, booking (pass).
--   Photos/videos live in the PRIVATE "chat-media" bucket; only the two
--   people in the chat can upload into / read from that chat's folder.
-- * Identity: players appear as @username, owners by their owner name
--   (both already public). Never a phone number, email, gender or full
--   name of a player.
-- * Every write goes through the functions below; the app only reads.

-- =====================================================================
-- 0. Remove the turf-only chat from 037 (demo messages only)
-- =====================================================================
drop function if exists public.start_conversation(uuid);
drop function if exists public.send_message(uuid, text);
drop function if exists public.mark_conversation_read(uuid);
drop function if exists public.set_conversation_blocked(uuid, boolean);
drop function if exists public.get_my_conversations();
drop function if exists public.get_chat_unread_count();
drop table if exists public.messages;
drop table if exists public.conversations;

-- =====================================================================
-- 1. TABLES
-- =====================================================================
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references auth.users (id) on delete cascade, -- the two people,
  user_b          uuid not null references auth.users (id) on delete cascade, -- stored in id order
  created_by      uuid not null references auth.users (id) on delete cascade,
  turf_id         uuid references public.turfs (id) on delete set null,      -- set for chats started from a turf page
  status          text not null default 'active' check (status in ('active', 'request', 'declined')),
  blocked_by      uuid references auth.users (id) on delete set null,
  a_last_read_at  timestamptz not null default now(),
  b_last_read_at  timestamptz not null default now(),
  last_message_at timestamptz,
  last_message    text,  -- short preview for the chat list
  last_sender_id  uuid,
  created_at      timestamptz not null default now(),
  constraint conversations_pair_order check (user_a < user_b),
  unique (user_a, user_b)
);
create index conversations_a_idx on public.conversations (user_a, last_message_at desc);
create index conversations_b_idx on public.conversations (user_b, last_message_at desc);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references auth.users (id) on delete cascade,
  kind            text not null default 'text'
                  check (kind in ('text', 'photo', 'video', 'gif', 'sticker', 'drawing', 'booking')),
  body            text check (body is null or char_length(body) <= 1000), -- the text, or a caption
  media_path      text,   -- photo / video: {conversation}/{sender}/{uuid}.{ext} in "chat-media"
  gif_url         text,   -- gif: a GIPHY media link
  sticker         text,   -- sticker: an id from the app's sticker pack
  drawing         jsonb,  -- drawing: the strokes (redrawn by the app; no image file)
  booking_code    text,   -- booking: a shared pass ("LFG-7Q2K")
  width           int,
  height          int,
  created_at      timestamptz not null default now(),
  constraint messages_shape check (
    (kind = 'text' and body is not null and char_length(btrim(body)) >= 1)
    or (kind in ('photo', 'video') and media_path is not null)
    or (kind = 'gif' and gif_url ~ '^https://media[0-9]*\.giphy\.com/')
    or (kind = 'sticker' and sticker ~ '^[a-z0-9-]{1,40}$')
    or (kind = 'drawing' and drawing is not null and pg_column_size(drawing) < 150000)
    or (kind = 'booking' and booking_code ~ '^LFG-[A-Z0-9]{3,10}$')
  )
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);
create index messages_sender_idx on public.messages (sender_id, created_at desc);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Only the two people in a chat can read it and its messages.
create policy "conversations: read own" on public.conversations
  for select to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

create policy "messages: read in own chats" on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
  ));

revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations, public.messages to authenticated;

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
-- 2. PRIVATE MEDIA: photos and videos sent in chats
--    Path: {conversation id}/{sender id}/{random uuid}.{ext}
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', false, 26214400, -- PRIVATE, 25 MB
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Is the caller one of the two people in the chat named by this folder?
create or replace function public.is_chat_member(p_folder text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.conversations c
    where c.id::text = p_folder and (c.user_a = auth.uid() or c.user_b = auth.uid())
  );
$$;
revoke execute on function public.is_chat_member(text) from public, anon;
grant execute on function public.is_chat_member(text) to authenticated;

drop policy if exists "chat-media: members upload to own folder" on storage.objects;
create policy "chat-media: members upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and public.is_chat_member((storage.foldername(name))[1])
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

drop policy if exists "chat-media: members read" on storage.objects;
create policy "chat-media: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat-media' and public.is_chat_member((storage.foldername(name))[1]));

drop policy if exists "chat-media: delete own files" on storage.objects;
create policy "chat-media: delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[2] = (select auth.uid())::text);

-- =====================================================================
-- 3. OPEN A CHAT (internal helper + three ways in)
-- =====================================================================
create or replace function public.chat_ensure(p_me uuid, p_other uuid, p_turf uuid, p_direct boolean)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_a  uuid := least(p_me, p_other);
  v_b  uuid := greatest(p_me, p_other);
  v_id uuid;
begin
  if p_me is null then
    raise exception 'Please log in to chat.';
  end if;
  if p_other is null or p_other = p_me then
    raise exception 'You can''t chat with yourself.';
  end if;

  select id into v_id from public.conversations where user_a = v_a and user_b = v_b;
  if v_id is not null then
    if p_turf is not null then
      update public.conversations set turf_id = p_turf where id = v_id;
    end if;
    return v_id;
  end if;

  insert into public.conversations (user_a, user_b, created_by, turf_id, status)
  values (
    v_a, v_b, p_me, p_turf,
    -- Straight into their chats if it's a turf (business) chat or they follow you;
    -- otherwise it's a message request, like Instagram.
    case when p_direct or exists (
      select 1 from public.player_follows f where f.follower_id = p_other and f.followee_id = p_me
    ) then 'active' else 'request' end
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.chat_ensure(uuid, uuid, uuid, boolean) from public, anon, authenticated;

-- From a player's profile (or New message): by @username.
create or replace function public.open_chat_with_player(p_username text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_other uuid;
begin
  select id into v_other from public.profiles where username = lower(btrim(p_username)) and role = 'player';
  if v_other is null then
    raise exception 'No player with that username.';
  end if;
  return public.chat_ensure(auth.uid(), v_other, null, false);
end;
$$;

-- From a turf owner's page.
create or replace function public.open_chat_with_owner(p_owner_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.profiles where id = p_owner_id and role = 'owner') then
    raise exception 'This owner isn''t on LFG.';
  end if;
  return public.chat_ensure(auth.uid(), p_owner_id, null, false);
end;
$$;

-- From a turf page: a business chat with its owner (always straight to them).
create or replace function public.open_turf_chat(p_turf_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.turfs where id = p_turf_id and status = 'active';
  if not found then
    raise exception 'This turf isn''t available.';
  end if;
  if v_owner is null then
    raise exception 'This is a demo turf without an owner to message.';
  end if;
  return public.chat_ensure(auth.uid(), v_owner, p_turf_id, true);
end;
$$;

revoke execute on function public.open_chat_with_player(text) from public, anon;
revoke execute on function public.open_chat_with_owner(uuid) from public, anon;
revoke execute on function public.open_turf_chat(uuid) from public, anon;
grant execute on function public.open_chat_with_player(text) to authenticated;
grant execute on function public.open_chat_with_owner(uuid) to authenticated;
grant execute on function public.open_turf_chat(uuid) to authenticated;

-- =====================================================================
-- 4. SEND
-- =====================================================================
create or replace function public.send_chat_message(
  p_conversation_id uuid,
  p_kind            text,
  p_body            text default null,
  p_media_path      text default null,
  p_gif_url         text default null,
  p_sticker         text default null,
  p_drawing         jsonb default null,
  p_booking_code    text default null,
  p_width           int default null,
  p_height          int default null
)
returns public.messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me   uuid := auth.uid();
  v_c    public.conversations%rowtype;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_msg  public.messages;
begin
  select * into v_c from public.conversations where id = p_conversation_id for update;
  if not found or v_me is null or (v_me <> v_c.user_a and v_me <> v_c.user_b) then
    raise exception 'This chat isn''t yours.';
  end if;
  if v_c.blocked_by is not null then
    if v_c.blocked_by = v_me then
      raise exception 'You blocked this account. Unblock to send messages.';
    end if;
    raise exception 'You can''t message this account.';
  end if;
  if (select count(*) from public.messages where sender_id = v_me and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You''re sending messages too fast. Wait a moment.';
  end if;
  -- Photos/videos must be in this chat's folder, in the sender's own subfolder.
  if p_kind in ('photo', 'video') and (p_media_path is null or p_media_path not like p_conversation_id::text || '/' || v_me::text || '/%') then
    raise exception 'Upload the file to this chat first.';
  end if;
  -- You can only share passes of bookings you're in.
  if p_kind = 'booking' and not exists (
    select 1 from public.bookings b
    where b.code = upper(btrim(p_booking_code)) and b.status = 'confirmed'
      and (b.user_id = v_me or public.is_playing_in_booking(b.id))
  ) then
    raise exception 'You can only share your own bookings.';
  end if;

  insert into public.messages (conversation_id, sender_id, kind, body, media_path, gif_url, sticker, drawing, booking_code, width, height)
  values (p_conversation_id, v_me, p_kind, v_body, p_media_path, p_gif_url, p_sticker, p_drawing,
          upper(btrim(p_booking_code)), p_width, p_height)
  returning * into v_msg;

  update public.conversations
  set last_message_at = v_msg.created_at,
      last_message = case p_kind
        when 'text' then left(v_body, 120)
        when 'photo' then 'Photo'
        when 'video' then 'Video'
        when 'gif' then 'GIF'
        when 'sticker' then 'Sticker'
        when 'drawing' then 'Drawing'
        else 'Booking pass ' || upper(btrim(p_booking_code))
      end,
      last_sender_id = v_me,
      a_last_read_at = case when v_me = user_a then v_msg.created_at else a_last_read_at end,
      b_last_read_at = case when v_me = user_b then v_msg.created_at else b_last_read_at end,
      -- Replying to a request accepts it (like Instagram).
      status = case when status <> 'active' and v_me <> created_by then 'active' else status end
  where id = p_conversation_id;

  return v_msg;
end;
$$;
revoke execute on function public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int) from public, anon;
grant execute on function public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int) to authenticated;

-- =====================================================================
-- 5. READ, REQUESTS, BLOCK
-- =====================================================================
create or replace function public.mark_chat_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.conversations
  set a_last_read_at = case when user_a = auth.uid() then now() else a_last_read_at end,
      b_last_read_at = case when user_b = auth.uid() then now() else b_last_read_at end
  where id = p_conversation_id and (user_a = auth.uid() or user_b = auth.uid());
end;
$$;

-- The person who RECEIVED a request: accept it, or delete it (hidden from
-- them; the sender isn't told, like Instagram).
create or replace function public.respond_chat_request(p_conversation_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.conversations
  set status = case when p_accept then 'active' else 'declined' end
  where id = p_conversation_id
    and (user_a = auth.uid() or user_b = auth.uid())
    and created_by <> auth.uid()
    and status <> 'active';
  if not found then
    raise exception 'There''s no request to answer here.';
  end if;
end;
$$;

-- Block / unblock (either person; only the one who blocked can unblock).
create or replace function public.set_chat_blocked(p_conversation_id uuid, p_block boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_block then
    update public.conversations set blocked_by = auth.uid()
    where id = p_conversation_id and (user_a = auth.uid() or user_b = auth.uid()) and blocked_by is null;
  else
    update public.conversations set blocked_by = null
    where id = p_conversation_id and blocked_by = auth.uid();
  end if;
  if not found then
    raise exception 'Couldn''t change the block on this chat.';
  end if;
end;
$$;

revoke execute on function public.mark_chat_read(uuid) from public, anon;
revoke execute on function public.respond_chat_request(uuid, boolean) from public, anon;
revoke execute on function public.set_chat_blocked(uuid, boolean) from public, anon;
grant execute on function public.mark_chat_read(uuid) to authenticated;
grant execute on function public.respond_chat_request(uuid, boolean) to authenticated;
grant execute on function public.set_chat_blocked(uuid, boolean) to authenticated;

-- =====================================================================
-- 6. LISTS + HEADER (the other person's public identity only)
-- =====================================================================
create or replace function public.chat_title(p_user uuid)
returns table (title text, kind text, avatar_path text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when p.role = 'player' then '@' || p.username else p.full_name end,
         p.role, p.avatar_path
  from public.profiles p where p.id = p_user;
$$;
revoke execute on function public.chat_title(uuid) from public, anon, authenticated;

-- My chat list: chats + requests sent to me (declined ones hidden from me).
create or replace function public.get_my_chats()
returns table (
  id              uuid,
  other_id        uuid,
  other_kind      text,    -- 'player' or 'owner'
  title           text,    -- @username or the owner's name
  avatar_path     text,
  turf_name       text,    -- set for chats started from a turf page
  is_request      boolean, -- a request sent TO me, waiting for my answer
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
           case when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end as my_read
    from public.conversations c
    where (c.user_a = auth.uid() or c.user_b = auth.uid())
      and c.last_message_at is not null
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select m.id, m.other, t.kind, t.title, t.avatar_path, tf.name,
         m.status = 'request' and m.created_by <> auth.uid(),
         m.last_message, m.last_message_at, m.last_sender_id = auth.uid(),
         (select count(*)::int from public.messages x
          where x.conversation_id = m.id and x.sender_id <> auth.uid() and x.created_at > m.my_read),
         m.blocked_by = auth.uid(),
         m.blocked_by is not null and m.blocked_by <> auth.uid()
  from mine m
  cross join lateral public.chat_title(m.other) t
  left join public.turfs tf on tf.id = m.turf_id
  order by m.last_message_at desc;
$$;

-- One chat's header: who, and what state it's in ("Seen" uses their read time).
create or replace function public.get_chat_header(p_conversation_id uuid)
returns table (
  other_id      uuid,
  other_kind    text,
  title         text,
  avatar_path   text,
  turf_name     text,
  status        text,
  is_request    boolean,   -- a request sent TO me
  i_started     boolean,
  blocked_by_me boolean,
  blocked_me    boolean,
  other_read_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select o.other, t.kind, t.title, t.avatar_path, tf.name, c.status,
         c.status = 'request' and c.created_by <> auth.uid(),
         c.created_by = auth.uid(),
         c.blocked_by = auth.uid(),
         c.blocked_by is not null and c.blocked_by <> auth.uid(),
         -- "Seen" only once the chat is accepted (requests don't show it)
         case when c.status = 'active' then (case when c.user_a = auth.uid() then c.b_last_read_at else c.a_last_read_at end) end
  from public.conversations c
  cross join lateral (select case when c.user_a = auth.uid() then c.user_b else c.user_a end as other) o
  cross join lateral public.chat_title(o.other) t
  left join public.turfs tf on tf.id = c.turf_id
  where c.id = p_conversation_id and (c.user_a = auth.uid() or c.user_b = auth.uid());
$$;

-- Badge on the Chats tab: unread chats, and requests waiting for me.
create or replace function public.get_chat_badge()
returns table (unread_chats int, requests int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    count(*) filter (where not (c.status = 'request' and c.created_by <> auth.uid()) and exists (
      select 1 from public.messages x
      where x.conversation_id = c.id and x.sender_id <> auth.uid()
        and x.created_at > case when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end))::int,
    count(*) filter (where c.status = 'request' and c.created_by <> auth.uid() and c.last_message_at is not null)::int
  from public.conversations c
  where (c.user_a = auth.uid() or c.user_b = auth.uid())
    and not (c.status = 'declined' and c.created_by <> auth.uid());
$$;

revoke execute on function public.get_my_chats() from public, anon;
revoke execute on function public.get_chat_header(uuid) from public, anon;
revoke execute on function public.get_chat_badge() from public, anon;
grant execute on function public.get_my_chats() to authenticated;
grant execute on function public.get_chat_header(uuid) to authenticated;
grant execute on function public.get_chat_badge() to authenticated;
