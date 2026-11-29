-- Chat, part 4: share files (PDF, Word, Excel, PowerPoint, text) and save
-- Pitch Reports so they don't disappear.
--
-- 1. "chat-media" (still PRIVATE, per-chat folders) also accepts document
--    types. Only safe document types; no apps or scripts. 25 MB max.
-- 2. Message kind 'file': the file in the chat's folder + { name, size, type }
--    (kept in the "stamp" column).
-- 3. Save a Pitch Report: either person in the chat can save it before it
--    disappears. It then stays, and both see who saved it (no secret saves).
--    Snap filters (Chrome, Acid, ...) are just a setting in the snap's stamp
--    and need nothing new here.

-- 1. -------------------------------------------------------------------
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv'
]
where id = 'chat-media';

-- 2 + 3. ------------------------------------------------------------------
alter table public.messages add column if not exists saved_by uuid references auth.users (id) on delete set null;
alter table public.messages add column if not exists saved_at timestamptz;

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text', 'photo', 'video', 'gif', 'sticker', 'drawing', 'booking', 'tournament', 'huddle', 'snap', 'photo_sticker', 'file'));

alter table public.messages drop constraint if exists messages_shape;
alter table public.messages add constraint messages_shape check (
  deleted_at is not null
  or (kind = 'text' and body is not null and char_length(btrim(body)) >= 1)
  or (kind in ('photo', 'video', 'photo_sticker') and media_path is not null)
  or (kind = 'file' and media_path is not null and stamp ? 'name')
  or (kind = 'gif' and gif_url ~ '^https://media[0-9]*\.giphy\.com/')
  or (kind = 'sticker' and sticker ~ '^[a-z0-9-]{1,40}$')
  or (kind = 'drawing' and drawing is not null and pg_column_size(drawing) < 150000)
  or (kind = 'booking' and booking_code ~ '^LFG-[A-Z0-9]{3,10}$')
  or (kind = 'tournament' and tournament_id is not null)
  or (kind = 'huddle' and huddle_id is not null)
  -- a snap disappears (expires_at) unless someone saved it (saved_at)
  or (kind = 'snap' and media_path is not null and (expires_at is not null or saved_at is not null))
);

-- Same function as 041, now also taking 'file' (in this chat's folder, in
-- the sender's own subfolder, with its name).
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
  p_stamp           jsonb default null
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
                               booking_code, width, height, tournament_id, huddle_id, expires_at, stamp)
  values (p_conversation_id, v_me, p_kind, v_body, p_media_path, p_gif_url, p_sticker, p_drawing,
          nullif(v_code, ''), p_width, p_height, p_tournament_id, p_huddle_id, p_expires_at, p_stamp)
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

-- Save a Pitch Report (either person in the chat, before it disappears).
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
  join public.conversations c on c.id = m.conversation_id
  where m.id = p_message_id and (c.user_a = auth.uid() or c.user_b = auth.uid())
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

revoke execute on function public.save_snap(uuid) from public, anon;
grant execute on function public.save_snap(uuid) to authenticated;

-- Delete for everyone (039) now also wipes the extra details: a file's
-- name, a snap's stamp, shared tournament / huddle links, who saved it.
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
      drawing = null, booking_code = null, edited_at = null,
      stamp = null, tournament_id = null, huddle_id = null, saved_by = null, saved_at = null
  where id = p_message_id;

  update public.conversations set last_message = 'Message deleted'
  where id = v_msg.conversation_id and last_message_at = v_msg.created_at;
  return v_msg.media_path;
end;
$$;
