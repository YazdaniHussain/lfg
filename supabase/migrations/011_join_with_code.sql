-- 011_join_with_code.sql  (Step 10b)
-- Friends add THEMSELVES to a booking with its code ("I'm playing in this
-- booking"), so they get the game in My games, cancellation notices and
-- credit in stats/streaks. Nobody can be added without tapping themselves.
-- Safe to re-run.

-- =====================================================================
-- 1. Let a friend read the booking they're playing in.
-- spots' read rule already looks at bookings, so a bookings rule that looked
-- at spots directly would loop forever ("infinite recursion"). A small
-- SECURITY DEFINER helper checks spots without going through those rules.
-- =====================================================================
create or replace function public.is_playing_in_booking(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.spots
    where booking_id = p_booking_id and user_id = auth.uid() and status = 'active'
  );
$$;

revoke execute on function public.is_playing_in_booking(uuid) from public, anon;
grant execute on function public.is_playing_in_booking(uuid) to authenticated;

drop policy if exists "bookings: read own" on public.bookings;
drop policy if exists "bookings: read own or playing in" on public.bookings;
create policy "bookings: read own or playing in" on public.bookings
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_playing_in_booking(id));

-- =====================================================================
-- 2. BOOKING_PREVIEW: what a friend sees after opening the link / typing the
-- code, before joining. The code works like a password for this booking.
-- =====================================================================
create or replace function public.booking_preview(p_code text)
returns table (
  booking_id    uuid,
  slot_id       uuid,
  turf_name     text,
  starts_at     timestamptz,
  ends_at       timestamptz,
  payer         text,      -- @username of whoever paid
  players       int,       -- players in this booking
  joined        int,       -- how many of them are on the app (spots with a person)
  status        text,
  i_am_in       boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select b.id, s.id, t.name, s.starts_at, s.ends_at,
         p.username, b.spots,
         (select count(*)::int from public.spots sp
           where sp.booking_id = b.id and sp.status = 'active' and sp.user_id is not null),
         b.status,
         (b.user_id = auth.uid() or exists (
            select 1 from public.spots sp
            where sp.slot_id = s.id and sp.user_id = auth.uid() and sp.status = 'active'))
  from public.bookings b
  join public.slots s on s.id = b.slot_id
  join public.turfs t on t.id = s.turf_id
  join public.profiles p on p.id = b.user_id
  where b.code = upper(trim(p_code));
$$;

revoke execute on function public.booking_preview(text) from public, anon;
grant execute on function public.booking_preview(text) to authenticated;

-- =====================================================================
-- 3. CLAIM_SPOT_BY_CODE: "I'm playing in this booking"
-- =====================================================================
create or replace function public.claim_spot_by_code(p_code text)
returns uuid  -- the booking id
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id  uuid := auth.uid();
  v_profile  record;
  v_booking  public.bookings;
  v_slot     record;
  v_spot_id  uuid;
begin
  if v_user_id is null then
    raise exception 'Please log in.';
  end if;
  select role, gender, username into v_profile from public.profiles where id = v_user_id;
  if not found or v_profile.role <> 'player' then
    raise exception 'Only player accounts can join a booking.';
  end if;

  select * into v_booking from public.bookings where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'No booking found with that code. Check the letters and numbers.';
  end if;

  -- LOCK the slot (same lock as booking/joining/cancelling), so a claim can't
  -- interleave with a cancel, and two friends can't grab the same last spot.
  select s.id, s.starts_at, s.ends_at, s.gender_rule, t.name as turf_name
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = v_booking.slot_id
  for update of s;

  select * into v_booking from public.bookings where id = v_booking.id; -- fresh, under the lock
  if v_booking.status <> 'confirmed' then
    raise exception 'This booking was cancelled.';
  end if;
  if now() > v_slot.ends_at then
    raise exception 'This game is over.';
  end if;
  if v_booking.user_id = v_user_id then
    raise exception 'This is your own booking; you are already in it.';
  end if;
  if exists (select 1 from public.spots
             where slot_id = v_slot.id and user_id = v_user_id and status = 'active') then
    raise exception 'You are already in this game.';
  end if;
  if v_slot.gender_rule = 'men' and v_profile.gender is distinct from 'male' then
    raise exception 'This game is for men only.';
  end if;
  if v_slot.gender_rule = 'women' and v_profile.gender is distinct from 'female' then
    raise exception 'This game is for women only.';
  end if;

  -- A free spot of THIS booking (nobody on the app in it yet).
  select id into v_spot_id
  from public.spots
  where booking_id = v_booking.id and status = 'active' and user_id is null
  order by spot_no
  limit 1
  for update;

  if v_spot_id is null then
    raise exception 'All % players in this booking have already joined.', v_booking.spots;
  end if;

  update public.spots set user_id = v_user_id where id = v_spot_id;

  perform public.notify(
    v_booking.user_id, 'friend_joined_booking', 'A friend joined your booking',
    '@' || coalesce(v_profile.username, 'player') || ' is playing with you at '
      || v_slot.turf_name || ', ' || public.ist_label(v_slot.starts_at) || '.',
    '/pass/' || v_booking.id
  );

  return v_booking.id;
end;
$$;

revoke execute on function public.claim_spot_by_code(text) from public, anon;
grant execute on function public.claim_spot_by_code(text) to authenticated;

-- =====================================================================
-- 4. LEAVE_BOOKING_SPOT: "I'm not playing" (frees the spot for another friend)
-- =====================================================================
create or replace function public.leave_booking_spot(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.bookings;
  v_slot    record;
  v_name    text;
begin
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then
    raise exception 'Booking not found.';
  end if;
  if v_booking.user_id = v_user_id then
    raise exception 'You paid for this booking. Cancel it instead.';
  end if;

  select s.id, s.starts_at, t.name as turf_name into v_slot
  from public.slots s join public.turfs t on t.id = s.turf_id
  where s.id = v_booking.slot_id
  for update of s;

  update public.spots set user_id = null
  where booking_id = p_booking_id and user_id = v_user_id and status = 'active';
  if not found then
    raise exception 'You are not in this booking.';
  end if;

  select username into v_name from public.profiles where id = v_user_id;
  perform public.notify(
    v_booking.user_id, 'friend_left_booking', 'A friend left your booking',
    '@' || coalesce(v_name, 'player') || ' is no longer playing at '
      || v_slot.turf_name || ', ' || public.ist_label(v_slot.starts_at) || '.',
    '/pass/' || v_booking.id
  );
end;
$$;

revoke execute on function public.leave_booking_spot(uuid) from public, anon;
grant execute on function public.leave_booking_spot(uuid) to authenticated;

-- =====================================================================
-- 5. Cancelling now also tells friends who joined with the code.
-- cancel_booking (010) is unchanged: this trigger fires whenever a booking's
-- status changes to 'cancelled' (one booking, or every booking of a
-- cancelled whole-turf game) and notifies the friends in it.
-- =====================================================================
create or replace function public.notify_booking_friends_cancelled()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_friend record;
  v_label  text;
begin
  if old.status = 'confirmed' and new.status = 'cancelled' then
    select t.name || ', ' || public.ist_label(s.starts_at) into v_label
    from public.slots s join public.turfs t on t.id = s.turf_id
    where s.id = new.slot_id;

    for v_friend in
      select distinct sp.user_id from public.spots sp
      where sp.booking_id = new.id and sp.user_id is not null and sp.user_id <> new.user_id
    loop
      perform public.notify(
        v_friend.user_id, 'booking_cancelled_friend', 'Game cancelled',
        'The booking you joined at ' || v_label || ' was cancelled.',
        '/my-games'
      );
    end loop;
  end if;
  return new;
end;
$$;

revoke execute on function public.notify_booking_friends_cancelled() from public, anon, authenticated;

drop trigger if exists booking_cancelled_notify_friends on public.bookings;
create trigger booking_cancelled_notify_friends
  after update of status on public.bookings
  for each row execute function public.notify_booking_friends_cancelled();
