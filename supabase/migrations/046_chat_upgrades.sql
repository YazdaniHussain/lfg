-- Chat, part 6: chat upgrades (like WhatsApp).
--
--  * Reply to a message (swipe it), react with an emoji (long-press), pin
--    messages (up to 3 per chat, both see them).
--  * Read receipts: off for everyone (profile) or for one chat. Like
--    WhatsApp, it works both ways: if either person turns them off, neither
--    sees "Seen" in that chat.
--  * Per chat, just for you: mute, pin to the top, archive, favourite, lock.
--  * Chat lock: one chat PIN per account (stored only as a bcrypt hash; the
--    app can't read it), with fingerprint/face on phones. Locked chats show
--    no preview in the list.
--  * Disappearing messages (shared by both, like WhatsApp): off / 24 hours /
--    7 days / 90 days. New messages vanish after that time; files can't be
--    opened any more.
--  * Profile switch: in-app notification banners on/off.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Columns and tables
-- ---------------------------------------------------------------------
alter table public.messages add column if not exists reply_to uuid references public.messages (id) on delete set null;
alter table public.messages add column if not exists pinned_at timestamptz;
alter table public.messages add column if not exists pinned_by uuid references auth.users (id) on delete set null;
alter table public.messages add column if not exists disappears_at timestamptz;
create index if not exists messages_disappear_idx on public.messages (disappears_at) where disappears_at is not null;

alter table public.conversations add column if not exists disappear_seconds int
  check (disappear_seconds is null or disappear_seconds in (86400, 604800, 7776000));

alter table public.profiles add column if not exists read_receipts boolean not null default true;
alter table public.profiles add column if not exists notifications_on boolean not null default true;

create table if not exists public.message_reactions (
  message_id      uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade, -- for live updates
  user_id         uuid not null references auth.users (id) on delete cascade,
  emoji           text not null check (char_length(emoji) between 1 and 16),
  created_at      timestamptz not null default now(),
  primary key (message_id, user_id)   -- one reaction per person per message
);
create index if not exists message_reactions_conv_idx on public.message_reactions (conversation_id);

-- Just-for-me settings of one chat.
create table if not exists public.chat_prefs (
  user_id         uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  muted_until     timestamptz,           -- 'infinity' = always
  pinned_at       timestamptz,           -- pinned to the top of my list
  archived_at     timestamptz,
  favorite        boolean not null default false,
  locked          boolean not null default false,
  read_receipts   boolean,               -- null = follow my profile setting
  primary key (user_id, conversation_id)
);

-- Chat lock PIN (bcrypt hash only). Nobody can read this table directly.
create table if not exists public.chat_lock_pins (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  pin_hash     text not null,
  failed       int not null default 0,
  locked_until timestamptz
);

-- Files of messages that disappeared: can't be opened any more.
create table if not exists public.chat_media_trash (
  path       text primary key,
  created_at timestamptz not null default now()
);

alter table public.message_reactions enable row level security;
alter table public.chat_prefs enable row level security;
alter table public.chat_lock_pins enable row level security;
alter table public.chat_media_trash enable row level security;

drop policy if exists "message_reactions: chat members read" on public.message_reactions;
create policy "message_reactions: chat members read" on public.message_reactions
  for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
  ));
drop policy if exists "chat_prefs: read own" on public.chat_prefs;
create policy "chat_prefs: read own" on public.chat_prefs
  for select to authenticated using (user_id = (select auth.uid()));
-- chat_lock_pins and chat_media_trash: no policies = no direct access at all.

grant select on public.message_reactions, public.chat_prefs to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'message_reactions') then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Sending (042's function + replies). New messages get their disappear
-- time from the chat's setting (trigger below).
-- ---------------------------------------------------------------------
drop function if exists public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int, uuid, uuid, timestamptz, jsonb);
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
  if not found or v_me is null or (v_me <> v_c.user_a and v_me <> v_c.user_b) then
    raise exception 'This chat isn''t yours.';
  end if;
  v_other := case when v_me = v_c.user_a then v_c.user_b else v_c.user_a end;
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

  return v_msg;
end;
$$;
revoke execute on function public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int, uuid, uuid, timestamptz, jsonb, uuid) from public, anon;
grant execute on function public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int, uuid, uuid, timestamptz, jsonb, uuid) to authenticated;

create or replace function public.set_disappear_time()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_seconds int;
begin
  if new.kind in ('event', 'snap') then
    return new; -- small lines stay; Pitch Reports have their own timer
  end if;
  select disappear_seconds into v_seconds from public.conversations where id = new.conversation_id;
  if v_seconds is not null then
    new.disappears_at := now() + make_interval(secs => v_seconds);
  end if;
  return new;
end;
$$;
drop trigger if exists messages_disappear on public.messages;
create trigger messages_disappear before insert on public.messages
  for each row execute function public.set_disappear_time();

-- Reading: disappeared messages are gone (and so are their files).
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
  join public.conversations c on c.id = m.conversation_id
  where m.conversation_id = p_conversation_id
    and (c.user_a = auth.uid() or c.user_b = auth.uid())
    and m.created_at > coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity')
    and not exists (select 1 from public.message_hidden h where h.user_id = auth.uid() and h.message_id = m.id)
    and (m.disappears_at is null or m.disappears_at > now());
$$;
revoke execute on function public.visible_messages(uuid) from public, anon, authenticated;

drop policy if exists "chat-media: members read" on storage.objects;
create policy "chat-media: members read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-media'
    and public.is_chat_member((storage.foldername(name))[1])
    and not exists (
      select 1 from public.messages m
      where m.media_path = storage.objects.name
        and ((m.kind = 'snap' and m.expires_at <= now()) or m.disappears_at <= now())
    )
    and not exists (select 1 from public.chat_media_trash t where t.path = storage.objects.name)
  );

-- Every 15 minutes: delete disappeared messages for good (files stay locked).
create or replace function public.purge_disappeared_messages()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.chat_media_trash (path)
  select media_path from public.messages
  where disappears_at <= now() and media_path is not null
  on conflict do nothing;
  delete from public.messages where disappears_at <= now();
end;
$$;
revoke execute on function public.purge_disappeared_messages() from public, anon, authenticated;
select cron.unschedule('purge-disappeared') where exists (select 1 from cron.job where jobname = 'purge-disappeared');
select cron.schedule('purge-disappeared', '*/15 * * * *', 'select public.purge_disappeared_messages()');

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
-- I'm in this chat (and get the row).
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
  select * into v_c from public.conversations
  where id = p_conversation_id and (user_a = auth.uid() or user_b = auth.uid());
  if not found then
    raise exception 'Chat not found.';
  end if;
  return v_c;
end;
$$;
revoke execute on function public.my_chat(uuid) from public, anon, authenticated;

-- Does this person allow read receipts in this chat?
create or replace function public.receipts_on(p_user uuid, p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select read_receipts from public.chat_prefs where user_id = p_user and conversation_id = p_conversation_id),
    (select read_receipts from public.profiles where id = p_user),
    true);
$$;
revoke execute on function public.receipts_on(uuid, uuid) from public, anon, authenticated;

-- Change one of my settings for a chat (creates the row the first time).
create or replace function public.touch_chat_prefs(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.my_chat(p_conversation_id);
  insert into public.chat_prefs (user_id, conversation_id) values (auth.uid(), p_conversation_id)
  on conflict do nothing;
end;
$$;
revoke execute on function public.touch_chat_prefs(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Reactions and pinned messages
-- ---------------------------------------------------------------------
-- React with an emoji ('' or null = remove my reaction).
create or replace function public.react_message(p_message_id uuid, p_emoji text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_m public.messages%rowtype;
begin
  select * into v_m from public.messages where id = p_message_id;
  if not found or v_m.deleted_at is not null then
    raise exception 'That message isn''t there any more.';
  end if;
  perform public.my_chat(v_m.conversation_id);
  if coalesce(btrim(p_emoji), '') = '' then
    delete from public.message_reactions where message_id = p_message_id and user_id = auth.uid();
  else
    insert into public.message_reactions (message_id, conversation_id, user_id, emoji)
    values (p_message_id, v_m.conversation_id, auth.uid(), btrim(p_emoji))
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
end;
$$;
revoke execute on function public.react_message(uuid, text) from public, anon;
grant execute on function public.react_message(uuid, text) to authenticated;

-- Pin / unpin a message for both people (up to 3 pinned per chat).
create or replace function public.pin_message(p_message_id uuid, p_pin boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_m public.messages%rowtype;
begin
  select * into v_m from public.messages where id = p_message_id for update;
  if not found or v_m.deleted_at is not null or v_m.kind = 'event' then
    raise exception 'That message can''t be pinned.';
  end if;
  perform public.my_chat(v_m.conversation_id);
  if p_pin then
    if (select count(*) from public.messages where conversation_id = v_m.conversation_id and pinned_at is not null) >= 3 then
      raise exception 'You can pin up to 3 messages. Unpin one first.';
    end if;
    update public.messages set pinned_at = now(), pinned_by = auth.uid() where id = p_message_id;
    perform public.chat_event(v_m.conversation_id, public.chat_label(v_m.conversation_id, auth.uid()) || ' pinned a message');
  else
    update public.messages set pinned_at = null, pinned_by = null where id = p_message_id;
  end if;
end;
$$;
revoke execute on function public.pin_message(uuid, boolean) from public, anon;
grant execute on function public.pin_message(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- My settings for one chat
-- ---------------------------------------------------------------------
-- Mute until a time ('infinity' = always), null = unmute.
create or replace function public.set_chat_muted(p_conversation_id uuid, p_until timestamptz)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.touch_chat_prefs(p_conversation_id);
  update public.chat_prefs set muted_until = p_until where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;

-- Pin to the top of my list (up to 3).
create or replace function public.set_chat_pinned(p_conversation_id uuid, p_pinned boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.touch_chat_prefs(p_conversation_id);
  if p_pinned and (select count(*) from public.chat_prefs where user_id = auth.uid() and pinned_at is not null) >= 3 then
    raise exception 'You can pin up to 3 chats. Unpin one first.';
  end if;
  update public.chat_prefs set pinned_at = case when p_pinned then now() end
  where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;

create or replace function public.set_chat_archived(p_conversation_id uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.touch_chat_prefs(p_conversation_id);
  update public.chat_prefs set archived_at = case when p_archived then now() end, pinned_at = case when p_archived then null else pinned_at end
  where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;

create or replace function public.set_chat_favorite(p_conversation_id uuid, p_favorite boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.touch_chat_prefs(p_conversation_id);
  update public.chat_prefs set favorite = p_favorite where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;

-- Lock / unlock (needs a chat PIN first).
create or replace function public.set_chat_locked(p_conversation_id uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_locked and not exists (select 1 from public.chat_lock_pins where user_id = auth.uid()) then
    raise exception 'Set your chat lock PIN first.';
  end if;
  perform public.touch_chat_prefs(p_conversation_id);
  update public.chat_prefs set locked = p_locked where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;

-- Read receipts for this chat: true / false, or null = like my profile setting.
create or replace function public.set_chat_read_receipts(p_conversation_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.touch_chat_prefs(p_conversation_id);
  update public.chat_prefs set read_receipts = p_on where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;

-- Disappearing messages (shared, both see the change).
create or replace function public.set_chat_disappearing(p_conversation_id uuid, p_seconds int)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_c public.conversations%rowtype := public.chat_for_change(p_conversation_id);
begin
  update public.conversations set disappear_seconds = p_seconds where id = v_c.id;
  perform public.chat_event(v_c.id, public.chat_label(v_c.id, auth.uid()) || case p_seconds
    when 86400 then ' turned on disappearing messages: 24 hours'
    when 604800 then ' turned on disappearing messages: 7 days'
    when 7776000 then ' turned on disappearing messages: 90 days'
    else ' turned off disappearing messages' end);
end;
$$;

-- Profile switches: read receipts for all chats, in-app notification banners.
create or replace function public.set_my_chat_settings(p_read_receipts boolean, p_notifications_on boolean)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.profiles
  set read_receipts = coalesce(p_read_receipts, read_receipts),
      notifications_on = coalesce(p_notifications_on, notifications_on)
  where id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Chat lock PIN (4-6 digits; 5 wrong tries = locked for 5 minutes)
-- ---------------------------------------------------------------------
create or replace function public.has_chat_pin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.chat_lock_pins where user_id = auth.uid());
$$;

create or replace function public.set_chat_pin(p_old text, p_new text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_new !~ '^[0-9]{4,6}$' then
    raise exception 'The PIN must be 4 to 6 digits.';
  end if;
  if exists (select 1 from public.chat_lock_pins where user_id = auth.uid()) and not public.check_chat_pin(p_old) then
    raise exception 'Your current PIN is wrong.';
  end if;
  insert into public.chat_lock_pins (user_id, pin_hash) values (auth.uid(), extensions.crypt(p_new, extensions.gen_salt('bf')))
  on conflict (user_id) do update set pin_hash = excluded.pin_hash, failed = 0, locked_until = null;
end;
$$;

create or replace function public.check_chat_pin(p_pin text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row public.chat_lock_pins%rowtype;
begin
  select * into v_row from public.chat_lock_pins where user_id = auth.uid() for update;
  if not found then
    return false;
  end if;
  if v_row.locked_until > now() then
    raise exception 'Too many wrong tries. Try again in a few minutes.';
  end if;
  if v_row.pin_hash = extensions.crypt(coalesce(p_pin, ''), v_row.pin_hash) then
    update public.chat_lock_pins set failed = 0 where user_id = auth.uid();
    return true;
  end if;
  update public.chat_lock_pins
  set failed = failed + 1,
      locked_until = case when failed + 1 >= 5 then now() + interval '5 minutes' end
  where user_id = auth.uid();
  return false;
end;
$$;

-- Forgot the PIN: remove it (and unlock all my chats). Needs the account
-- login, which the app has already checked.
create or replace function public.reset_chat_pin()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.chat_lock_pins where user_id = auth.uid();
  update public.chat_prefs set locked = false where user_id = auth.uid();
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'set_chat_muted(uuid, timestamptz)', 'set_chat_pinned(uuid, boolean)', 'set_chat_archived(uuid, boolean)',
    'set_chat_favorite(uuid, boolean)', 'set_chat_locked(uuid, boolean)', 'set_chat_read_receipts(uuid, boolean)',
    'set_chat_disappearing(uuid, int)', 'set_my_chat_settings(boolean, boolean)', 'has_chat_pin()',
    'set_chat_pin(text, text)', 'check_chat_pin(text)', 'reset_chat_pin()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Header, list and badge with the new settings
-- ---------------------------------------------------------------------
drop function if exists public.get_chat_header(uuid);
create function public.get_chat_header(p_conversation_id uuid)
returns table (
  other_id          uuid,
  other_kind        text,
  title             text,
  other_name        text,
  other_username    text,
  other_nickname    text,
  my_nickname       text,
  avatar_path       text,
  turf_name         text,
  status            text,
  is_request        boolean,
  i_started         boolean,
  blocked_by_me     boolean,
  blocked_me        boolean,
  other_read_at     timestamptz,  -- only when BOTH allow read receipts here
  bg_key            text,
  bg_path           text,
  hidden            boolean,
  muted_until       timestamptz,
  pinned            boolean,
  archived          boolean,
  favorite          boolean,
  locked            boolean,
  my_receipts       boolean,      -- my per-chat choice (null = profile setting)
  receipts_shown    boolean,      -- are "Seen" ticks on in this chat?
  disappear_seconds int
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
         case when c.status = 'active' and r.shown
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
         c.disappear_seconds
  from public.conversations c
  cross join lateral (select case when c.user_a = auth.uid() then c.user_b else c.user_a end as other) o
  cross join lateral public.chat_person(c.id, o.other) x
  cross join lateral (select public.receipts_on(auth.uid(), c.id) and public.receipts_on(o.other, c.id) as shown) r
  left join public.chat_prefs p on p.user_id = auth.uid() and p.conversation_id = c.id
  left join public.turfs tf on tf.id = c.turf_id
  where c.id = p_conversation_id and (c.user_a = auth.uid() or c.user_b = auth.uid());
$$;
revoke execute on function public.get_chat_header(uuid) from public, anon;
grant execute on function public.get_chat_header(uuid) to authenticated;

drop function if exists public.get_my_chats();
drop function if exists public.get_hidden_chats();
drop function if exists public.chat_list(boolean);
create function public.chat_list(p_hidden boolean)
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
         -- a locked chat never shows its last message in the list
         case when coalesce(p.locked, false) then '🔒 Locked chat' else m.last_message end,
         m.last_message_at, m.last_sender_id = auth.uid(),
         (select count(*)::int from public.messages y
          where y.conversation_id = m.id and y.sender_id <> auth.uid()
            and y.created_at > greatest(m.my_read, m.my_cleared) and y.deleted_at is null
            and (y.disappears_at is null or y.disappears_at > now())),
         m.blocked_by = auth.uid(),
         m.blocked_by is not null and m.blocked_by <> auth.uid(),
         p.pinned_at is not null,
         p.archived_at is not null,
         coalesce(p.favorite, false),
         coalesce(p.locked, false),
         coalesce(p.muted_until > now(), false)
  from mine m
  cross join lateral public.chat_person(m.id, m.other) x
  left join public.chat_prefs p on p.user_id = auth.uid() and p.conversation_id = m.id
  left join public.turfs tf on tf.id = m.turf_id
  where m.last_message_at > m.my_cleared
    and m.my_hidden = p_hidden
  order by (p.pinned_at is not null) desc, p.pinned_at desc, m.last_message_at desc;
$$;
revoke execute on function public.chat_list(boolean) from public, anon, authenticated;

create function public.get_my_chats()
returns table (
  id uuid, other_id uuid, other_kind text, title text, avatar_path text, turf_name text, is_request boolean,
  last_message text, last_message_at timestamptz, last_from_me boolean, unread int, blocked_by_me boolean, blocked_me boolean,
  pinned boolean, archived boolean, favorite boolean, locked boolean, muted boolean
)
language sql stable security definer set search_path = public, pg_temp as $$
  select * from public.chat_list(false);
$$;
create function public.get_hidden_chats()
returns table (
  id uuid, other_id uuid, other_kind text, title text, avatar_path text, turf_name text, is_request boolean,
  last_message text, last_message_at timestamptz, last_from_me boolean, unread int, blocked_by_me boolean, blocked_me boolean,
  pinned boolean, archived boolean, favorite boolean, locked boolean, muted boolean
)
language sql stable security definer set search_path = public, pg_temp as $$
  select * from public.chat_list(true);
$$;
revoke execute on function public.get_my_chats() from public, anon;
grant execute on function public.get_my_chats() to authenticated;
revoke execute on function public.get_hidden_chats() from public, anon;
grant execute on function public.get_hidden_chats() to authenticated;

-- Badge: muted and archived chats don't count (hidden ones only in their row).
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
                 case when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end,
                 coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity'))
           ) as has_unread
    from public.conversations c
    where (c.user_a = auth.uid() or c.user_b = auth.uid())
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select
    count(*) filter (where not my_hidden and not quiet and has_unread and not (status = 'request' and created_by <> auth.uid()))::int,
    count(*) filter (where not my_hidden and status = 'request' and created_by <> auth.uid() and last_message_at is not null)::int,
    count(*) filter (where my_hidden and has_unread)::int
  from mine;
$$;
