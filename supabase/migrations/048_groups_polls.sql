-- Chat, part 7: GROUPS and POLLS.
--
-- Groups (like WhatsApp / Instagram):
--   * a group is a conversation with is_group = true and a member list
--     (conversation_members). Two-person chats keep working as before.
--   * several admins (any admin can make others admin; at least one stays),
--     name, description, photo, invite link (admins can reset it),
--     "only admins can send messages" (asked when creating), "only admins can
--     edit group info" (default on). Admins add and remove members.
--   * Anyone can leave a group at any time (trapping people in a group is a
--     safety problem); if the last admin leaves, the longest member becomes admin.
--   * Group "Seen": each member's own read marker; shown only between people
--     who both allow read receipts.
-- Polls (groups AND normal chats): a question, 2-12 options, one or several
-- answers; everyone in the chat sees live counts and who voted for what.
--
-- Every chat function now asks one question, "is this person in this chat?"
-- (public.in_chat), instead of checking the two people of a chat.

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
alter table public.conversations add column if not exists is_group boolean not null default false;
alter table public.conversations add column if not exists group_name text check (group_name is null or char_length(group_name) between 1 and 60);
alter table public.conversations add column if not exists group_description text check (group_description is null or char_length(group_description) <= 500);
alter table public.conversations add column if not exists group_avatar_path text; -- public "media" bucket, the uploader's folder
alter table public.conversations add column if not exists only_admins_message boolean not null default false;
alter table public.conversations add column if not exists only_admins_edit boolean not null default true;
alter table public.conversations add column if not exists invite_code text unique;

-- groups have no "two people"
alter table public.conversations alter column user_a drop not null;
alter table public.conversations alter column user_b drop not null;
alter table public.conversations drop constraint if exists conversations_pair_order;
alter table public.conversations add constraint conversations_pair_order
  check (is_group or (user_a is not null and user_b is not null and user_a < user_b));
alter table public.conversations drop constraint if exists conversations_group_name;
alter table public.conversations add constraint conversations_group_name check (not is_group or group_name is not null);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            text not null default 'member' check (role in ('admin', 'member')),
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz not null default now(),
  cleared_at      timestamptz,
  added_by        uuid references auth.users (id) on delete set null,
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);

alter table public.messages add column if not exists poll_id uuid;

create table if not exists public.polls (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  created_by      uuid not null references auth.users (id) on delete cascade,
  question        text not null check (char_length(btrim(question)) between 1 and 200),
  options         text[] not null check (array_length(options, 1) between 2 and 12),
  multiple        boolean not null default false,
  created_at      timestamptz not null default now()
);
alter table public.messages drop constraint if exists messages_poll_fk;
alter table public.messages add constraint messages_poll_fk foreign key (poll_id) references public.polls (id) on delete set null;

create table if not exists public.poll_votes (
  poll_id    uuid not null references public.polls (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  option_no  int not null check (option_no between 0 and 11),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id, option_no)
);

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text', 'photo', 'video', 'gif', 'sticker', 'drawing', 'booking', 'tournament', 'huddle', 'snap', 'photo_sticker', 'file', 'event', 'poll'));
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
);

-- ---------------------------------------------------------------------
-- "Is this person in this chat?" (used everywhere below)
-- ---------------------------------------------------------------------
create or replace function public.is_member(p_conversation_id uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.conversations c
                 where c.id = p_conversation_id and not c.is_group and p_user in (c.user_a, c.user_b))
      or exists (select 1 from public.conversation_members m
                 where m.conversation_id = p_conversation_id and m.user_id = p_user);
$$;
revoke execute on function public.is_member(uuid, uuid) from public, anon, authenticated;

-- The logged-in person (for row security rules).
create or replace function public.in_chat(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_member(p_conversation_id, auth.uid());
$$;
revoke execute on function public.in_chat(uuid) from public, anon;
grant execute on function public.in_chat(uuid) to authenticated;

create or replace function public.is_group_admin(p_conversation_id uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.conversation_members
                 where conversation_id = p_conversation_id and user_id = p_user and role = 'admin');
$$;
revoke execute on function public.is_group_admin(uuid, uuid) from public, anon, authenticated;

-- My read marker / my "Delete chat" time in any chat.
create or replace function public.my_read_at(p_conversation_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when c.is_group
              then (select m.last_read_at from public.conversation_members m where m.conversation_id = c.id and m.user_id = auth.uid())
              when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end
  from public.conversations c where c.id = p_conversation_id;
$$;
create or replace function public.my_cleared_at(p_conversation_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when c.is_group
              then (select m.cleared_at from public.conversation_members m where m.conversation_id = c.id and m.user_id = auth.uid())
              when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end
  from public.conversations c where c.id = p_conversation_id;
$$;
revoke execute on function public.my_read_at(uuid) from public, anon, authenticated;
revoke execute on function public.my_cleared_at(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Row security, storage and helpers now use in_chat
-- ---------------------------------------------------------------------
alter table public.conversation_members enable row level security;
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;

drop policy if exists "conversations: read own" on public.conversations;
create policy "conversations: read own" on public.conversations
  for select to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()) or public.in_chat(id));

drop policy if exists "messages: read in own chats" on public.messages;
create policy "messages: read in own chats" on public.messages
  for select to authenticated using (public.in_chat(conversation_id));

drop policy if exists "message_reactions: chat members read" on public.message_reactions;
create policy "message_reactions: chat members read" on public.message_reactions
  for select to authenticated using (public.in_chat(conversation_id));

drop policy if exists "conversation_members: members read" on public.conversation_members;
create policy "conversation_members: members read" on public.conversation_members
  for select to authenticated using (public.in_chat(conversation_id));

drop policy if exists "polls: members read" on public.polls;
create policy "polls: members read" on public.polls
  for select to authenticated using (public.in_chat(conversation_id));

drop policy if exists "poll_votes: members read" on public.poll_votes;
create policy "poll_votes: members read" on public.poll_votes
  for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and public.in_chat(p.conversation_id)));

grant select on public.conversation_members, public.polls, public.poll_votes to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['conversation_members', 'poll_votes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Storage folders ({chat}/...): anyone in the chat.
create or replace function public.is_chat_member(p_folder text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.conversations c where c.id::text = p_folder and public.is_member(c.id, auth.uid()));
$$;

create or replace function public.my_chat(p_conversation_id uuid)
returns public.conversations
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype;
begin
  select * into v_c from public.conversations where id = p_conversation_id;
  if not found or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'Chat not found.';
  end if;
  return v_c;
end;
$$;

-- Changing shared things (background, disappearing): in a group, only admins
-- when "only admins can edit group info" is on.
create or replace function public.chat_for_change(p_conversation_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype;
begin
  select * into v_c from public.conversations where id = p_conversation_id for update;
  if not found or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'Chat not found.';
  end if;
  if v_c.blocked_by is not null then
    raise exception 'This chat is blocked.';
  end if;
  if v_c.is_group and v_c.only_admins_edit and not public.is_group_admin(v_c.id, auth.uid()) then
    raise exception 'Only group admins can change this.';
  end if;
  return v_c;
end;
$$;

-- How a person is called in a chat. Groups: their name if their account is
-- public, else @username (owners: owner name).
create or replace function public.chat_person(p_conversation_id uuid, p_user uuid)
returns table (name text, username text, kind text, avatar_path text, nickname text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
           when p.role = 'owner' then p.full_name
           when c.is_group and p.is_public then p.full_name
           when not c.is_group and c.status = 'active' and p.is_public then p.full_name
         end,
         p.username, p.role, p.avatar_path,
         case when c.is_group then null when c.user_a = p_user then c.nickname_a else c.nickname_b end
  from public.conversations c
  join public.profiles p on p.id = p_user
  where c.id = p_conversation_id and public.is_member(c.id, p_user);
$$;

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
  where id = p_conversation_id and not is_group and (user_a = auth.uid() or user_b = auth.uid());
  update public.conversation_members set last_read_at = now()
  where conversation_id = p_conversation_id and user_id = auth.uid();
end;
$$;

create or replace function public.hide_chat_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.messages m where m.id = p_message_id and public.is_member(m.conversation_id, auth.uid())) then
    raise exception 'This message isn''t in your chats.';
  end if;
  insert into public.message_hidden (user_id, message_id) values (auth.uid(), p_message_id)
  on conflict do nothing;
end;
$$;

create or replace function public.clear_chat_for_me(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'This chat isn''t yours.';
  end if;
  update public.conversations
  set a_cleared_at = case when user_a = auth.uid() then now() else a_cleared_at end,
      b_cleared_at = case when user_b = auth.uid() then now() else b_cleared_at end,
      a_last_read_at = case when user_a = auth.uid() then now() else a_last_read_at end,
      b_last_read_at = case when user_b = auth.uid() then now() else b_last_read_at end
  where id = p_conversation_id and not is_group;
  update public.conversation_members set cleared_at = now(), last_read_at = now()
  where conversation_id = p_conversation_id and user_id = auth.uid();
end;
$$;

create or replace function public.set_chat_hidden(p_conversation_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'Chat not found.';
  end if;
  if p_hidden then
    insert into public.chat_hidden (user_id, conversation_id) values (auth.uid(), p_conversation_id) on conflict do nothing;
  else
    delete from public.chat_hidden where user_id = auth.uid() and conversation_id = p_conversation_id;
  end if;
end;
$$;

create or replace function public.can_see_huddle(p_huddle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.huddles h where h.id = p_huddle_id and h.created_by = auth.uid())
      or exists (select 1 from public.messages m where m.huddle_id = p_huddle_id and public.is_member(m.conversation_id, auth.uid()));
$$;

-- Nicknames are for two-person chats only.
create or replace function public.refuse_group_nickname()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.is_group and (new.nickname_a is not null or new.nickname_b is not null) then
    raise exception 'Nicknames are for chats with one person.';
  end if;
  return new;
end;
$$;
drop trigger if exists conversations_group_nickname on public.conversations;
create trigger conversations_group_nickname before update of nickname_a, nickname_b on public.conversations
  for each row execute function public.refuse_group_nickname();

-- ---------------------------------------------------------------------
-- Reading and sending messages (group-aware)
-- ---------------------------------------------------------------------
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
    where m.conversation_id = p_conversation_id
      and public.is_member(p_conversation_id, auth.uid())
      and m.created_at > coalesce(public.my_cleared_at(p_conversation_id), '-infinity')
      and not exists (select 1 from public.message_hidden h where h.user_id = auth.uid() and h.message_id = m.id)
      and (m.disappears_at is null or m.disappears_at > now())
    order by m.created_at desc
    limit least(greatest(p_limit, 1), 500)
  ) x
  order by x.created_at;
$$;

create or replace function public.visible_messages(p_conversation_id uuid)
returns setof public.messages
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.*
  from public.messages m
  where m.conversation_id = p_conversation_id
    and public.is_member(p_conversation_id, auth.uid())
    and m.created_at > coalesce(public.my_cleared_at(p_conversation_id), '-infinity')
    and not exists (select 1 from public.message_hidden h where h.user_id = auth.uid() and h.message_id = m.id)
    and (m.disappears_at is null or m.disappears_at > now());
$$;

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
  p_height          int default null,
  p_tournament_id   uuid default null,
  p_huddle_id       uuid default null,
  p_expires_at      timestamptz default null,
  p_stamp           jsonb default null,
  p_reply_to        uuid default null   -- 046: the message this one replies to
)
returns public.messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me        uuid := auth.uid();
  v_c         public.conversations%rowtype;
  v_other     uuid;
  v_body      text := nullif(btrim(coalesce(p_body, '')), '');
  v_code      text := upper(btrim(coalesce(p_booking_code, '')));
  v_spots     int;
  v_shared    uuid[];
  v_msg       public.messages;
begin
  select * into v_c from public.conversations where id = p_conversation_id for update;
  if not found or v_me is null or not public.is_member(p_conversation_id, v_me) then
    raise exception 'This chat isn''t yours.';
  end if;
  if v_c.is_group then
    -- 048: groups
    if v_c.only_admins_message and not public.is_group_admin(v_c.id, v_me) then
      raise exception 'Only admins can send messages in this group.';
    end if;
    if p_kind = 'booking' then
      raise exception 'Share a booking pass in a chat with one friend (each pass is for a few people).';
    end if;
  else
    v_other := case when v_me = v_c.user_a then v_c.user_b else v_c.user_a end;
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
  if p_kind in ('photo', 'video', 'snap', 'photo_sticker', 'file')
     and (p_media_path is null or p_media_path not like p_conversation_id::text || '/' || v_me::text || '/%') then
    raise exception 'Upload the file to this chat first.';
  end if;

  if p_reply_to is not null and not exists (
    select 1 from public.messages r where r.id = p_reply_to and r.conversation_id = p_conversation_id and r.deleted_at is null
  ) then
    raise exception 'The message you replied to isn''t in this chat any more.';
  end if;

  if p_kind = 'booking' then
    -- Only bookings you're in, and only (players - 1) different people in total.
    select b.spots into v_spots from public.bookings b
    where b.code = v_code and b.status = 'confirmed'
      and (b.user_id = v_me or public.is_playing_in_booking(b.id));
    if v_spots is null then
      raise exception 'You can only share your own bookings.';
    end if;
    select coalesce(array_agg(distinct case when c.user_a = m.sender_id then c.user_b else c.user_a end), '{}')
      into v_shared
    from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.kind = 'booking' and m.booking_code = v_code and m.deleted_at is null;
    if not (v_other = any (v_shared)) and coalesce(array_length(v_shared, 1), 0) >= greatest(v_spots - 1, 0) then
      raise exception 'This booking is for % players, so it can be shared with % people. It already has been.',
        v_spots, greatest(v_spots - 1, 0);
    end if;
  elsif p_kind = 'tournament' then
    if not exists (select 1 from public.tournaments t where t.id = p_tournament_id and t.status <> 'cancelled') then
      raise exception 'This tournament isn''t available.';
    end if;
  elsif p_kind = 'huddle' then
    if not exists (select 1 from public.huddles h where h.id = p_huddle_id and h.created_by = v_me and h.status = 'open') then
      raise exception 'You can only send your own open huddles.';
    end if;
  elsif p_kind = 'file' then
    if p_stamp is null or coalesce(p_stamp ->> 'name', '') = '' then
      raise exception 'A file needs its name.';
    end if;
  elsif p_kind = 'snap' then
    if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '12 hours' then
      raise exception 'A Pitch Report must disappear within 12 hours.';
    end if;
  end if;

  insert into public.messages (conversation_id, sender_id, kind, body, media_path, gif_url, sticker, drawing,
                               booking_code, width, height, tournament_id, huddle_id, expires_at, stamp, reply_to)
  values (p_conversation_id, v_me, p_kind, v_body, p_media_path, p_gif_url, p_sticker, p_drawing,
          nullif(v_code, ''), p_width, p_height, p_tournament_id, p_huddle_id, p_expires_at, p_stamp, p_reply_to)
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
        when 'booking' then 'Booking pass ' || v_code
        when 'tournament' then 'Tournament invite'
        when 'huddle' then 'Huddle: who''s in?'
        when 'photo_sticker' then 'Sticker'
        when 'file' then 'File: ' || left(coalesce(p_stamp ->> 'name', 'document'), 60)
        else 'Pitch Report'
      end,
      last_sender_id = v_me,
      a_last_read_at = case when v_me = user_a then v_msg.created_at else a_last_read_at end,
      b_last_read_at = case when v_me = user_b then v_msg.created_at else b_last_read_at end,
      status = case when status <> 'active' and v_me <> created_by then 'active' else status end
  where id = p_conversation_id;

  -- groups: my own read marker moves with what I send
  update public.conversation_members set last_read_at = v_msg.created_at
  where conversation_id = p_conversation_id and user_id = v_me;

  return v_msg;
end;
$$;

create or replace function public.save_snap(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_m public.messages%rowtype;
begin
  select m.* into v_m from public.messages m
  where m.id = p_message_id and public.is_member(m.conversation_id, auth.uid())
  for update of m;
  if not found or v_m.kind <> 'snap' or v_m.deleted_at is not null then
    raise exception 'There''s no Pitch Report to save here.';
  end if;
  if v_m.saved_at is not null then
    return; -- already saved
  end if;
  if v_m.expires_at <= now() then
    raise exception 'This Pitch Report has already disappeared.';
  end if;
  update public.messages set saved_by = auth.uid(), saved_at = now(), expires_at = null where id = p_message_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------
-- (internal) players by @username -> user ids (unknown names are an error)
create or replace function public.users_by_usernames(p_usernames text[])
returns uuid[]
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ids     uuid[];
  v_missing text;
begin
  select array_agg(p.id) into v_ids
  from public.profiles p
  where lower(p.username) = any (select lower(btrim(u, ' @')) from unnest(p_usernames) u);
  select string_agg(u, ', ') into v_missing
  from unnest(p_usernames) u
  where not exists (select 1 from public.profiles p where lower(p.username) = lower(btrim(u, ' @')));
  if v_missing is not null then
    raise exception 'No player called %.', v_missing;
  end if;
  return coalesce(v_ids, '{}');
end;
$$;
revoke execute on function public.users_by_usernames(text[]) from public, anon, authenticated;

-- Make a group: me (admin) + the people I pick.
create or replace function public.create_group(p_name text, p_description text, p_usernames text[], p_only_admins_message boolean)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id   uuid;
  v_ids  uuid[] := public.users_by_usernames(coalesce(p_usernames, '{}'));
  v_name text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'Give the group a name (up to 60 characters).';
  end if;
  if coalesce(array_length(v_ids, 1), 0) > 255 then
    raise exception 'A group can have up to 256 people.';
  end if;
  if (select count(*) from public.conversations where is_group and created_by = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You''ve made a lot of groups today. Try again tomorrow.';
  end if;

  insert into public.conversations (is_group, created_by, status, group_name, group_description, only_admins_message)
  values (true, auth.uid(), 'active', v_name, nullif(btrim(coalesce(p_description, '')), ''), coalesce(p_only_admins_message, false))
  returning id into v_id;

  insert into public.conversation_members (conversation_id, user_id, role, added_by) values (v_id, auth.uid(), 'admin', auth.uid());
  insert into public.conversation_members (conversation_id, user_id, added_by)
  select v_id, u, auth.uid() from unnest(v_ids) u where u <> auth.uid()
  on conflict do nothing;

  perform public.chat_event(v_id, public.chat_label(v_id, auth.uid()) || ' created the group "' || v_name || '"');
  return v_id;
end;
$$;

create or replace function public.require_group_admin(p_conversation_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype;
begin
  select * into v_c from public.conversations where id = p_conversation_id and is_group for update;
  if not found or not public.is_group_admin(p_conversation_id, auth.uid()) then
    raise exception 'Only group admins can do this.';
  end if;
  return v_c;
end;
$$;
revoke execute on function public.require_group_admin(uuid) from public, anon, authenticated;

create or replace function public.add_group_members(p_conversation_id uuid, p_usernames text[])
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c     public.conversations%rowtype := public.require_group_admin(p_conversation_id);
  v_ids   uuid[] := public.users_by_usernames(coalesce(p_usernames, '{}'));
  v_new   uuid[];
  v_added int;
  v_names text;
begin
  if (select count(*) from public.conversation_members where conversation_id = v_c.id) + coalesce(array_length(v_ids, 1), 0) > 256 then
    raise exception 'A group can have up to 256 people.';
  end if;
  with ins as (
    insert into public.conversation_members (conversation_id, user_id, added_by)
    select v_c.id, u, auth.uid() from unnest(v_ids) u
    on conflict do nothing
    returning user_id
  )
  select array_agg(user_id) into v_new from ins;
  v_added := coalesce(array_length(v_new, 1), 0);
  -- (names in a second step: the new rows are visible from here on)
  select string_agg(public.chat_label(v_c.id, u), ', ') into v_names from unnest(v_new) u;
  if v_added > 0 then
    perform public.chat_event(v_c.id, public.chat_label(v_c.id, auth.uid()) || ' added ' || v_names);
  end if;
  return v_added;
end;
$$;

create or replace function public.remove_group_member(p_conversation_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c    public.conversations%rowtype := public.require_group_admin(p_conversation_id);
  v_name text := public.chat_label(p_conversation_id, p_user);
begin
  if p_user = auth.uid() then
    raise exception 'Use "Leave group" to leave.';
  end if;
  delete from public.conversation_members where conversation_id = v_c.id and user_id = p_user;
  if found then
    perform public.chat_event(v_c.id, public.chat_label(v_c.id, auth.uid()) || ' removed ' || coalesce(v_name, 'someone'));
  end if;
end;
$$;

create or replace function public.set_group_admin(p_conversation_id uuid, p_user uuid, p_admin boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype := public.require_group_admin(p_conversation_id);
begin
  if not p_admin and (select count(*) from public.conversation_members where conversation_id = v_c.id and role = 'admin' and user_id <> p_user) = 0 then
    raise exception 'A group needs at least one admin.';
  end if;
  update public.conversation_members set role = case when p_admin then 'admin' else 'member' end
  where conversation_id = v_c.id and user_id = p_user;
  if not found then
    raise exception 'They''re not in this group.';
  end if;
  perform public.chat_event(v_c.id, public.chat_label(v_c.id, p_user) || case when p_admin then ' is now an admin' else ' is no longer an admin' end);
end;
$$;

-- Anyone can leave. If no admin is left, the longest member becomes admin.
create or replace function public.leave_group(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := public.chat_label(p_conversation_id, auth.uid());
  v_next uuid;
begin
  if not exists (select 1 from public.conversations where id = p_conversation_id and is_group)
     or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'You''re not in this group.';
  end if;
  perform public.chat_event(p_conversation_id, coalesce(v_name, 'Someone') || ' left');
  delete from public.conversation_members where conversation_id = p_conversation_id and user_id = auth.uid();
  if not exists (select 1 from public.conversation_members where conversation_id = p_conversation_id and role = 'admin') then
    select user_id into v_next from public.conversation_members where conversation_id = p_conversation_id order by joined_at limit 1;
    if v_next is not null then
      update public.conversation_members set role = 'admin' where conversation_id = p_conversation_id and user_id = v_next;
    end if;
  end if;
  delete from public.chat_prefs where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;

-- Name / description / photo (admins, or anyone if admins allow it).
create or replace function public.update_group(p_conversation_id uuid, p_name text, p_description text, p_avatar_path text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype;
begin
  select * into v_c from public.conversations where id = p_conversation_id and is_group for update;
  if not found or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'Group not found.';
  end if;
  if v_c.only_admins_edit and not public.is_group_admin(v_c.id, auth.uid()) then
    raise exception 'Only group admins can edit the group info.';
  end if;
  if p_name is not null and char_length(btrim(p_name)) not between 1 and 60 then
    raise exception 'The group name must be 1 to 60 characters.';
  end if;
  if p_avatar_path is not null and p_avatar_path not like auth.uid()::text || '/%' then
    raise exception 'Upload the photo first.';
  end if;
  update public.conversations
  set group_name = coalesce(nullif(btrim(p_name), ''), group_name),
      group_description = case when p_description is null then group_description else nullif(btrim(p_description), '') end,
      group_avatar_path = coalesce(p_avatar_path, group_avatar_path)
  where id = v_c.id;
  perform public.chat_event(v_c.id, public.chat_label(v_c.id, auth.uid()) || ' updated the group info');
end;
$$;

create or replace function public.set_group_permissions(p_conversation_id uuid, p_only_admins_message boolean, p_only_admins_edit boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype := public.require_group_admin(p_conversation_id);
begin
  update public.conversations
  set only_admins_message = coalesce(p_only_admins_message, only_admins_message),
      only_admins_edit = coalesce(p_only_admins_edit, only_admins_edit)
  where id = v_c.id;
  if p_only_admins_message is not null and p_only_admins_message <> v_c.only_admins_message then
    perform public.chat_event(v_c.id, case when p_only_admins_message then 'Only admins can send messages now' else 'Everyone can send messages now' end);
  end if;
end;
$$;

-- Invite link: lfg://group/<code>. Admins see it; resetting makes old links stop working.
create or replace function public.group_invite_code(p_conversation_id uuid, p_reset boolean)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c    public.conversations%rowtype := public.require_group_admin(p_conversation_id);
  v_code text := v_c.invite_code;
begin
  if v_code is null or p_reset then
    v_code := encode(extensions.gen_random_bytes(9), 'base64');
    v_code := translate(v_code, '+/=', 'xyz');
    update public.conversations set invite_code = v_code where id = v_c.id;
  end if;
  return v_code;
end;
$$;

-- What the invite shows before joining.
create or replace function public.group_by_invite(p_code text)
returns table (id uuid, name text, description text, avatar_path text, members int, already_in boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id, c.group_name, c.group_description, c.group_avatar_path,
         (select count(*)::int from public.conversation_members m where m.conversation_id = c.id),
         public.is_member(c.id, auth.uid())
  from public.conversations c
  where c.is_group and c.invite_code = p_code and auth.uid() is not null;
$$;

create or replace function public.join_group_by_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype;
begin
  select * into v_c from public.conversations where is_group and invite_code = p_code for update;
  if not found or auth.uid() is null then
    raise exception 'This invite link isn''t valid any more.';
  end if;
  if public.is_member(v_c.id, auth.uid()) then
    return v_c.id;
  end if;
  if (select count(*) from public.conversation_members where conversation_id = v_c.id) >= 256 then
    raise exception 'This group is full.';
  end if;
  insert into public.conversation_members (conversation_id, user_id) values (v_c.id, auth.uid());
  perform public.chat_event(v_c.id, public.chat_label(v_c.id, auth.uid()) || ' joined using the invite link');
  return v_c.id;
end;
$$;

-- Members (for the group page, names on messages and "Seen by").
create or replace function public.get_chat_members(p_conversation_id uuid)
returns table (user_id uuid, label text, username text, avatar_path text, role text, joined_at timestamptz, last_read_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.user_id, public.chat_label(m.conversation_id, m.user_id), p.username, p.avatar_path, m.role, m.joined_at,
         -- "Seen" only between people who both allow read receipts
         case when public.receipts_on(auth.uid(), m.conversation_id) and public.receipts_on(m.user_id, m.conversation_id)
              then m.last_read_at end
  from public.conversation_members m
  join public.profiles p on p.id = m.user_id
  where m.conversation_id = p_conversation_id and public.is_member(p_conversation_id, auth.uid())
  order by m.role, m.joined_at;
$$;

-- ---------------------------------------------------------------------
-- Polls (any chat)
-- ---------------------------------------------------------------------
create or replace function public.create_poll(p_conversation_id uuid, p_question text, p_options text[], p_multiple boolean)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c       public.conversations%rowtype;
  v_options text[];
  v_poll    uuid;
  v_q       text := btrim(coalesce(p_question, ''));
  v_at      timestamptz := now();
begin
  select * into v_c from public.conversations where id = p_conversation_id for update;
  if not found or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'Chat not found.';
  end if;
  if v_c.blocked_by is not null then
    raise exception 'You can''t message this account.';
  end if;
  if v_c.is_group and v_c.only_admins_message and not public.is_group_admin(v_c.id, auth.uid()) then
    raise exception 'Only admins can send messages in this group.';
  end if;
  select array_agg(btrim(o)) into v_options from unnest(p_options) o where btrim(o) <> '';
  if char_length(v_q) not between 1 and 200 then
    raise exception 'Write a question (up to 200 characters).';
  end if;
  if coalesce(array_length(v_options, 1), 0) not between 2 and 12 then
    raise exception 'A poll needs 2 to 12 options.';
  end if;
  if exists (select 1 from unnest(v_options) o where char_length(o) > 100) then
    raise exception 'Each option can be up to 100 characters.';
  end if;

  insert into public.polls (conversation_id, created_by, question, options, multiple)
  values (v_c.id, auth.uid(), v_q, v_options, coalesce(p_multiple, false))
  returning id into v_poll;
  insert into public.messages (conversation_id, sender_id, kind, poll_id, created_at)
  values (v_c.id, auth.uid(), 'poll', v_poll, v_at);
  update public.conversations
  set last_message_at = v_at, last_message = left('📊 ' || v_q, 120), last_sender_id = auth.uid(),
      a_last_read_at = case when user_a = auth.uid() then v_at else a_last_read_at end,
      b_last_read_at = case when user_b = auth.uid() then v_at else b_last_read_at end,
      status = case when status <> 'active' and auth.uid() <> created_by then 'active' else status end
  where id = v_c.id;
  update public.conversation_members set last_read_at = v_at where conversation_id = v_c.id and user_id = auth.uid();
  return v_poll;
end;
$$;

-- My answer(s): a single-choice poll keeps one; empty = take my vote back.
create or replace function public.vote_poll(p_poll_id uuid, p_options int[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_p public.polls%rowtype;
begin
  select * into v_p from public.polls where id = p_poll_id;
  if not found or not public.is_member(v_p.conversation_id, auth.uid()) then
    raise exception 'Poll not found.';
  end if;
  if not v_p.multiple and coalesce(array_length(p_options, 1), 0) > 1 then
    raise exception 'This poll allows one answer.';
  end if;
  if exists (select 1 from unnest(p_options) o where o < 0 or o >= array_length(v_p.options, 1)) then
    raise exception 'That option isn''t in the poll.';
  end if;
  delete from public.poll_votes where poll_id = p_poll_id and user_id = auth.uid();
  insert into public.poll_votes (poll_id, user_id, option_no)
  select p_poll_id, auth.uid(), o from unnest(coalesce(p_options, '{}')) o
  on conflict do nothing;
end;
$$;

create or replace function public.get_poll(p_poll_id uuid)
returns json
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select json_build_object(
    'id', p.id,
    'question', p.question,
    'multiple', p.multiple,
    'voters', (select count(distinct v.user_id) from public.poll_votes v where v.poll_id = p.id),
    'options', (
      select json_agg(json_build_object(
        'text', o.opt,
        'count', (select count(*) from public.poll_votes v where v.poll_id = p.id and v.option_no = o.no - 1),
        'mine', exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.option_no = o.no - 1 and v.user_id = auth.uid()),
        'who', (select coalesce(json_agg(public.chat_label(p.conversation_id, v.user_id)), '[]'::json)
                from public.poll_votes v where v.poll_id = p.id and v.option_no = o.no - 1)
      ) order by o.no)
      from unnest(p.options) with ordinality as o(opt, no)
    )
  )
  from public.polls p
  where p.id = p_poll_id and public.is_member(p.conversation_id, auth.uid());
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'create_group(text, text, text[], boolean)', 'add_group_members(uuid, text[])', 'remove_group_member(uuid, uuid)',
    'set_group_admin(uuid, uuid, boolean)', 'leave_group(uuid)', 'update_group(uuid, text, text, text)',
    'set_group_permissions(uuid, boolean, boolean)', 'group_invite_code(uuid, boolean)', 'group_by_invite(text)',
    'join_group_by_invite(text)', 'get_chat_members(uuid)', 'create_poll(uuid, text, text[], boolean)',
    'vote_poll(uuid, int[])', 'get_poll(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Header, list and badge (groups included)
-- ---------------------------------------------------------------------
drop function if exists public.get_chat_header(uuid);
create function public.get_chat_header(p_conversation_id uuid)
returns table (
  other_id            uuid,
  other_kind          text,     -- 'player' | 'owner' | 'group'
  title               text,
  other_name          text,
  other_username      text,
  other_nickname      text,
  my_nickname         text,
  avatar_path         text,
  turf_name           text,
  status              text,
  is_request          boolean,
  i_started           boolean,
  blocked_by_me       boolean,
  blocked_me          boolean,
  other_read_at       timestamptz,
  bg_key              text,
  bg_path             text,
  hidden              boolean,
  muted_until         timestamptz,
  pinned              boolean,
  archived            boolean,
  favorite            boolean,
  locked              boolean,
  my_receipts         boolean,
  receipts_shown      boolean,
  disappear_seconds   int,
  is_group            boolean,  -- 048
  group_description   text,
  member_count        int,
  i_am_admin          boolean,
  only_admins_message boolean,
  only_admins_edit    boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select o.other,
         case when c.is_group then 'group' else x.kind end,
         case when c.is_group then c.group_name else public.chat_label(c.id, o.other) end,
         x.name, x.username, x.nickname,
         case when c.is_group then null when c.user_a = auth.uid() then c.nickname_a else c.nickname_b end,
         case when c.is_group then c.group_avatar_path else x.avatar_path end,
         tf.name, c.status,
         c.status = 'request' and c.created_by <> auth.uid(),
         c.created_by = auth.uid(),
         coalesce(c.blocked_by = auth.uid(), false),
         c.blocked_by is not null and c.blocked_by <> auth.uid(),
         case when not c.is_group and c.status = 'active' and r.shown
              then (case when c.user_a = auth.uid() then c.b_last_read_at else c.a_last_read_at end) end,
         c.bg_key, c.bg_path,
         exists (select 1 from public.chat_hidden h where h.user_id = auth.uid() and h.conversation_id = c.id),
         p.muted_until,
         p.pinned_at is not null,
         p.archived_at is not null,
         coalesce(p.favorite, false),
         coalesce(p.locked, false),
         p.read_receipts,
         r.shown,
         c.disappear_seconds,
         c.is_group,
         c.group_description,
         case when c.is_group then (select count(*)::int from public.conversation_members m where m.conversation_id = c.id) else 2 end,
         public.is_group_admin(c.id, auth.uid()),
         c.only_admins_message,
         c.only_admins_edit
  from public.conversations c
  cross join lateral (select case when c.is_group then null when c.user_a = auth.uid() then c.user_b else c.user_a end as other) o
  left join lateral public.chat_person(c.id, o.other) x on true
  cross join lateral (select public.receipts_on(auth.uid(), c.id) and (c.is_group or public.receipts_on(o.other, c.id)) as shown) r
  left join public.chat_prefs p on p.user_id = auth.uid() and p.conversation_id = c.id
  left join public.turfs tf on tf.id = c.turf_id
  where c.id = p_conversation_id and public.is_member(c.id, auth.uid());
$$;
revoke execute on function public.get_chat_header(uuid) from public, anon;
grant execute on function public.get_chat_header(uuid) to authenticated;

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
  blocked_me      boolean,
  pinned          boolean,
  archived        boolean,
  favorite        boolean,
  locked          boolean,
  muted           boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with mine as (
    select c.*,
           case when c.is_group then null when c.user_a = auth.uid() then c.user_b else c.user_a end as other,
           case when c.is_group then gm.last_read_at when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end as my_read,
           coalesce(case when c.is_group then gm.cleared_at when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity') as my_cleared,
           exists (select 1 from public.chat_hidden h where h.user_id = auth.uid() and h.conversation_id = c.id) as my_hidden
    from public.conversations c
    left join public.conversation_members gm on gm.conversation_id = c.id and gm.user_id = auth.uid()
    where ((not c.is_group and (c.user_a = auth.uid() or c.user_b = auth.uid())) or (c.is_group and gm.user_id is not null))
      and c.last_message_at is not null
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select m.id, m.other,
         case when m.is_group then 'group' else x.kind end,
         case when m.is_group then m.group_name else public.chat_label(m.id, m.other) end,
         case when m.is_group then m.group_avatar_path else x.avatar_path end,
         tf.name,
         m.status = 'request' and m.created_by <> auth.uid(),
         -- a locked chat shows a neutral preview: nothing tells others it's locked
         case when coalesce(p.locked, false) then 'Message' else m.last_message end,
         m.last_message_at, m.last_sender_id = auth.uid(),
         (select count(*)::int from public.messages y
          where y.conversation_id = m.id and y.sender_id <> auth.uid()
            and y.created_at > greatest(m.my_read, m.my_cleared) and y.deleted_at is null
            and (y.disappears_at is null or y.disappears_at > now())),
         coalesce(m.blocked_by = auth.uid(), false),
         m.blocked_by is not null and m.blocked_by <> auth.uid(),
         p.pinned_at is not null,
         p.archived_at is not null,
         coalesce(p.favorite, false),
         coalesce(p.locked, false),
         coalesce(p.muted_until > now(), false)
  from mine m
  left join lateral public.chat_person(m.id, m.other) x on true
  left join public.chat_prefs p on p.user_id = auth.uid() and p.conversation_id = m.id
  left join public.turfs tf on tf.id = m.turf_id
  where m.last_message_at > m.my_cleared
    and m.my_hidden = p_hidden
  order by (p.pinned_at is not null) desc, p.pinned_at desc, m.last_message_at desc;
$$;
revoke execute on function public.chat_list(boolean) from public, anon, authenticated;

create or replace function public.get_chat_badge()
returns table (unread_chats int, requests int, hidden_unread int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with mine as (
    select c.*,
           exists (select 1 from public.chat_hidden h where h.user_id = auth.uid() and h.conversation_id = c.id) as my_hidden,
           exists (select 1 from public.chat_prefs p where p.user_id = auth.uid() and p.conversation_id = c.id
                   and (p.muted_until > now() or p.archived_at is not null)) as quiet,
           exists (
             select 1 from public.messages x
             where x.conversation_id = c.id and x.sender_id <> auth.uid() and x.deleted_at is null
               and (x.disappears_at is null or x.disappears_at > now())
               and x.created_at > greatest(
                 case when c.is_group then gm.last_read_at when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end,
                 coalesce(case when c.is_group then gm.cleared_at when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity'))
           ) as has_unread
    from public.conversations c
    left join public.conversation_members gm on gm.conversation_id = c.id and gm.user_id = auth.uid()
    where ((not c.is_group and (c.user_a = auth.uid() or c.user_b = auth.uid())) or (c.is_group and gm.user_id is not null))
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select
    count(*) filter (where not my_hidden and not quiet and has_unread and not (status = 'request' and created_by <> auth.uid()))::int,
    count(*) filter (where not my_hidden and status = 'request' and created_by <> auth.uid() and last_message_at is not null)::int,
    count(*) filter (where my_hidden and has_unread)::int
  from mine;
$$;
