-- Chat stickers made from your own photos ("photo_sticker").
-- The square photo is uploaded once into the chat's private folder; the
-- sticker look (shape, white die-cut border, meme text on top/bottom) is
-- saved as a few settings in the "stamp" column and redrawn by the app, so
-- it's sharp on every phone and on the web. (GIPHY stickers are sent as
-- 'gif' messages, so they need nothing new.)

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text', 'photo', 'video', 'gif', 'sticker', 'drawing', 'booking', 'tournament', 'huddle', 'snap', 'photo_sticker'));

alter table public.messages drop constraint if exists messages_shape;
alter table public.messages add constraint messages_shape check (
  deleted_at is not null
  or (kind = 'text' and body is not null and char_length(btrim(body)) >= 1)
  or (kind in ('photo', 'video', 'photo_sticker') and media_path is not null)
  or (kind = 'gif' and gif_url ~ '^https://media[0-9]*\.giphy\.com/')
  or (kind = 'sticker' and sticker ~ '^[a-z0-9-]{1,40}$')
  or (kind = 'drawing' and drawing is not null and pg_column_size(drawing) < 150000)
  or (kind = 'booking' and booking_code ~ '^LFG-[A-Z0-9]{3,10}$')
  or (kind = 'tournament' and tournament_id is not null)
  or (kind = 'huddle' and huddle_id is not null)
  or (kind = 'snap' and media_path is not null and expires_at is not null)
);

-- Same function as 040, now also accepting 'photo_sticker' (its file must be
-- in this chat's folder, in the sender's own subfolder, like photos).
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
  if p_kind in ('photo', 'video', 'snap', 'photo_sticker')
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
