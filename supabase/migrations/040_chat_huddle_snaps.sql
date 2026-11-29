-- Chat, part 3: share passes and tournaments, Huddle, Played together,
-- Pitch Report snaps.
--
-- 1. New message kinds: 'tournament' (an invite card), 'huddle', 'snap'
-- 2. send_chat_message v2:
--    * booking passes can be shared with at most (players - 1) different
--      people in total: a 6-player booking = you + 5 friends
--    * snaps must disappear within 12 hours
-- 3. Huddle: plan a real game in chat. Sent to several friends at once,
--    everyone sees the same live card and taps IN / OUT. The creator locks
--    it: the slot is booked as an open game (they pay their spot) and each
--    friend who's IN pays their own spot with the normal Join (row lock).
-- 4. get_played_together: games you and the other person really played
--    together, the last turf, your next game together.
-- 5. Pitch Report snaps: a photo stamped with turf + time + sky that can't
--    be opened once it expires (storage refuses it).

-- =====================================================================
-- 1. Message kinds + columns
-- =====================================================================
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text', 'photo', 'video', 'gif', 'sticker', 'drawing', 'booking', 'tournament', 'huddle', 'snap'));

alter table public.messages add column if not exists tournament_id uuid references public.tournaments (id) on delete set null;
alter table public.messages add column if not exists huddle_id uuid;  -- references huddles (below)
alter table public.messages add column if not exists expires_at timestamptz; -- snaps
alter table public.messages add column if not exists stamp jsonb;          -- snaps: { turf, time, sky }

-- =====================================================================
-- 3a. Huddles (tables first: messages point at them)
-- =====================================================================
create table if not exists public.huddles (
  id         uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade,
  slot_id    uuid not null references public.slots (id) on delete cascade,
  need       int not null check (need between 2 and 30),     -- how many players the plan needs
  status     text not null default 'open' check (status in ('open', 'locked', 'cancelled')),
  booking_id uuid references public.bookings (id) on delete set null, -- the creator's booking once locked
  created_at timestamptz not null default now()
);

create table if not exists public.huddle_votes (
  huddle_id  uuid not null references public.huddles (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  going      boolean not null,
  updated_at timestamptz not null default now(),
  primary key (huddle_id, user_id)
);

alter table public.messages drop constraint if exists messages_huddle_fk;
alter table public.messages add constraint messages_huddle_fk
  foreign key (huddle_id) references public.huddles (id) on delete set null;

alter table public.messages drop constraint if exists messages_shape;
alter table public.messages add constraint messages_shape check (
  deleted_at is not null
  or (kind = 'text' and body is not null and char_length(btrim(body)) >= 1)
  or (kind in ('photo', 'video') and media_path is not null)
  or (kind = 'gif' and gif_url ~ '^https://media[0-9]*\.giphy\.com/')
  or (kind = 'sticker' and sticker ~ '^[a-z0-9-]{1,40}$')
  or (kind = 'drawing' and drawing is not null and pg_column_size(drawing) < 150000)
  or (kind = 'booking' and booking_code ~ '^LFG-[A-Z0-9]{3,10}$')
  or (kind = 'tournament' and tournament_id is not null)
  or (kind = 'huddle' and huddle_id is not null)
  or (kind = 'snap' and media_path is not null and expires_at is not null)
);

-- Can I see this huddle? (I made it, or it was sent into one of my chats.)
create or replace function public.can_see_huddle(p_huddle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.huddles h where h.id = p_huddle_id and h.created_by = auth.uid())
      or exists (
        select 1 from public.messages m
        join public.conversations c on c.id = m.conversation_id
        where m.huddle_id = p_huddle_id and (c.user_a = auth.uid() or c.user_b = auth.uid())
      );
$$;
revoke execute on function public.can_see_huddle(uuid) from public, anon;
grant execute on function public.can_see_huddle(uuid) to authenticated;

alter table public.huddles enable row level security;
alter table public.huddle_votes enable row level security;
drop policy if exists "huddles: read if shared with me" on public.huddles;
create policy "huddles: read if shared with me" on public.huddles
  for select to authenticated using (public.can_see_huddle(id));
drop policy if exists "huddle_votes: read if shared with me" on public.huddle_votes;
create policy "huddle_votes: read if shared with me" on public.huddle_votes
  for select to authenticated using (public.can_see_huddle(huddle_id));
revoke all on public.huddles, public.huddle_votes from anon, authenticated;
grant select on public.huddles, public.huddle_votes to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'huddles') then
    alter publication supabase_realtime add table public.huddles;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'huddle_votes') then
    alter publication supabase_realtime add table public.huddle_votes;
  end if;
end;
$$;

-- =====================================================================
-- 2. SEND v2 (new kinds, share limit, snaps)
-- =====================================================================
drop function if exists public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int);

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
  if p_kind in ('photo', 'video', 'snap')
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
revoke execute on function public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int, uuid, uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.send_chat_message(uuid, text, text, text, text, text, jsonb, text, int, int, uuid, uuid, timestamptz, jsonb) to authenticated;

-- How many more people can this booking's pass go to? (for the Share sheet)
create or replace function public.booking_share_left(p_code text)
returns table (players int, shared_with int, left_to_share int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with b as (
    select b.spots from public.bookings b
    where b.code = upper(btrim(p_code)) and b.status = 'confirmed'
      and (b.user_id = auth.uid() or public.is_playing_in_booking(b.id))
  ), s as (
    select count(distinct case when c.user_a = m.sender_id then c.user_b else c.user_a end)::int as n
    from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.kind = 'booking' and m.booking_code = upper(btrim(p_code)) and m.deleted_at is null
  )
  select b.spots, s.n, greatest(b.spots - 1 - s.n, 0) from b, s;
$$;
revoke execute on function public.booking_share_left(text) from public, anon;
grant execute on function public.booking_share_left(text) to authenticated;

-- =====================================================================
-- 3b. HUDDLE functions
-- =====================================================================
-- Start a huddle on a free hour. You're IN automatically.
create or replace function public.create_huddle(p_slot_id uuid, p_need int)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null or (select role from public.profiles where id = v_me) is distinct from 'player' then
    raise exception 'Only player accounts can start a huddle.';
  end if;
  if p_need is null or p_need not between 2 and 30 then
    raise exception 'A huddle needs 2 to 30 players.';
  end if;
  if not exists (
    select 1 from public.slots s join public.turfs t on t.id = s.turf_id and t.status = 'active'
    where s.id = p_slot_id and s.starts_at > now() and s.mode is null and not s.closed and s.tournament_id is null
  ) then
    raise exception 'That hour isn''t free any more. Pick another one.';
  end if;
  insert into public.huddles (created_by, slot_id, need) values (v_me, p_slot_id, p_need) returning id into v_id;
  insert into public.huddle_votes (huddle_id, user_id, going) values (v_id, v_me, true);
  return v_id;
end;
$$;

-- IN or OUT (anyone the huddle was sent to).
create or replace function public.vote_huddle(p_huddle_id uuid, p_going boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.can_see_huddle(p_huddle_id) then
    raise exception 'This huddle wasn''t sent to you.';
  end if;
  if not exists (select 1 from public.huddles where id = p_huddle_id and status = 'open') then
    raise exception 'This huddle is closed.';
  end if;
  insert into public.huddle_votes (huddle_id, user_id, going, updated_at)
  values (p_huddle_id, auth.uid(), p_going, now())
  on conflict (huddle_id, user_id) do update set going = excluded.going, updated_at = now();
end;
$$;

-- The creator locks it: books their own spot in an OPEN individual game on
-- that hour (normal book_slot: row lock, fair rules). Friends who are IN then
-- pay their own spots through Join.
create or replace function public.lock_huddle(p_huddle_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_h       public.huddles%rowtype;
  v_booking public.bookings;
begin
  select * into v_h from public.huddles where id = p_huddle_id for update;
  if not found or v_h.created_by <> auth.uid() then
    raise exception 'Only the person who started the huddle can lock it.';
  end if;
  if v_h.status <> 'open' then
    raise exception 'This huddle is already closed.';
  end if;
  v_booking := public.book_slot(v_h.slot_id, 'individual', 1, 'all', 0, 0);
  update public.huddles set status = 'locked', booking_id = v_booking.id where id = p_huddle_id;
  return v_booking.id;
end;
$$;

create or replace function public.cancel_huddle(p_huddle_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.huddles set status = 'cancelled' where id = p_huddle_id and created_by = auth.uid() and status = 'open';
  if not found then
    raise exception 'Only the person who started an open huddle can cancel it.';
  end if;
end;
$$;

-- Everything the huddle card shows, live from the real slot.
create or replace function public.get_huddle(p_huddle_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_h public.huddles%rowtype;
begin
  if not public.can_see_huddle(p_huddle_id) then
    return null;
  end if;
  select * into v_h from public.huddles where id = p_huddle_id;
  return (
    select json_build_object(
      'id', v_h.id,
      'status', v_h.status,
      'need', v_h.need,
      'i_am_creator', v_h.created_by = auth.uid(),
      'creator', (select title from public.chat_title(v_h.created_by)),
      'slot_id', s.id,
      'starts_at', s.starts_at,
      'ends_at', s.ends_at,
      'turf_id', t.id,
      'turf_name', t.name,
      'sport', t.sports[1],
      'price_per_person', t.price_per_person,
      -- Is the hour still free (open huddle) / still joinable (locked)?
      'slot_free', s.mode is null and not s.closed and s.tournament_id is null and s.starts_at > now(),
      'slot_booked', s.booked_count,
      'slot_capacity', s.capacity,
      'my_vote', (select going from public.huddle_votes where huddle_id = v_h.id and user_id = auth.uid()),
      'i_paid', exists (select 1 from public.spots sp where sp.slot_id = s.id and sp.user_id = auth.uid() and sp.status = 'active'),
      'going', coalesce((select json_agg(ct.title order by v.updated_at)
                         from public.huddle_votes v cross join lateral public.chat_title(v.user_id) ct
                         where v.huddle_id = v_h.id and v.going), '[]'::json),
      'not_going', coalesce((select json_agg(ct.title order by v.updated_at)
                             from public.huddle_votes v cross join lateral public.chat_title(v.user_id) ct
                             where v.huddle_id = v_h.id and not v.going), '[]'::json)
    )
    from public.slots s join public.turfs t on t.id = s.turf_id
    where s.id = v_h.slot_id
  );
end;
$$;

revoke execute on function public.create_huddle(uuid, int) from public, anon;
revoke execute on function public.vote_huddle(uuid, boolean) from public, anon;
revoke execute on function public.lock_huddle(uuid) from public, anon;
revoke execute on function public.cancel_huddle(uuid) from public, anon;
revoke execute on function public.get_huddle(uuid) from public, anon;
grant execute on function public.create_huddle(uuid, int) to authenticated;
grant execute on function public.vote_huddle(uuid, boolean) to authenticated;
grant execute on function public.lock_huddle(uuid) to authenticated;
grant execute on function public.cancel_huddle(uuid) to authenticated;
grant execute on function public.get_huddle(uuid) to authenticated;

-- =====================================================================
-- 4. PLAYED TOGETHER (for the top of a chat)
-- =====================================================================
create or replace function public.get_played_together(p_conversation_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_other uuid;
begin
  select case when c.user_a = auth.uid() then c.user_b else c.user_a end into v_other
  from public.conversations c
  where c.id = p_conversation_id and (c.user_a = auth.uid() or c.user_b = auth.uid());
  if v_other is null then
    return null;
  end if;

  return (
    with together as (
      select g.slot_id, g.turf_id, g.starts_at, g.ends_at
      from public.game_slots_for(auth.uid()) g
      join public.game_slots_for(v_other) o on o.slot_id = g.slot_id
    )
    select json_build_object(
      'games', (select count(*) from together where ends_at <= now()),
      'last_turf', (select t.name from together x join public.turfs t on t.id = x.turf_id
                    where x.ends_at <= now() order by x.starts_at desc limit 1),
      'next_at', (select min(starts_at) from together where starts_at > now()),
      'next_turf', (select t.name from together x join public.turfs t on t.id = x.turf_id
                    where x.starts_at > now() order by x.starts_at limit 1)
    )
  );
end;
$$;
revoke execute on function public.get_played_together(uuid) from public, anon;
grant execute on function public.get_played_together(uuid) to authenticated;

-- =====================================================================
-- 5. PITCH REPORT SNAPS: once a snap expires, its photo can't be opened.
-- =====================================================================
drop policy if exists "chat-media: members read" on storage.objects;
create policy "chat-media: members read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-media'
    and public.is_chat_member((storage.foldername(name))[1])
    and not exists (
      select 1 from public.messages m
      where m.media_path = storage.objects.name and m.kind = 'snap' and m.expires_at <= now()
    )
  );
