-- 024_tournament_withdraw.sql  (Step 16, change)
-- 1. Players can withdraw from a tournament (full refund) until 24 hours
--    before it starts. Their spot opens up again; the organiser is told.
-- 2. A tournament can be any sport the app supports, not only the sports the
--    turf is listed with (a cricket turf can host a badminton tournament).
-- Safe to re-run.

-- =====================================================================
-- 1. WITHDRAW: same locking idea as register_tournament. Lock the
--    tournament row, check, give the spot back, commit.
-- =====================================================================
create or replace function public.withdraw_tournament(p_tournament_id uuid)
returns int  -- the amount refunded
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_t     record;
  v_entry record;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;

  select t.*, tu.name as turf_name into v_t
  from public.tournaments t
  join public.turfs tu on tu.id = t.turf_id
  where t.id = p_tournament_id
  for update of t;
  if not found then
    raise exception 'This tournament isn''t available.';
  end if;

  select e.id, e.team_name, e.amount into v_entry
  from public.tournament_entries e
  where e.tournament_id = p_tournament_id and e.user_id = auth.uid() and e.status = 'confirmed';
  if not found then
    raise exception 'You''re not registered for this tournament.';
  end if;

  if v_t.status = 'cancelled' then
    raise exception 'This tournament was cancelled; everyone was already refunded.';
  end if;
  if v_t.starts_at - now() < interval '24 hours' then
    raise exception 'Withdrawals close 24 hours before the tournament starts.';
  end if;

  update public.tournament_entries set status = 'cancelled' where id = v_entry.id; -- cancelled = refunded
  update public.tournaments
  set spots_taken = greatest(0, spots_taken - 1),
      status = 'open'                                  -- a full tournament has a spot again
  where id = p_tournament_id;

  perform public.notify(
    auth.uid(), 'tournament_withdrawn', 'You withdrew from ' || v_t.title,
    coalesce('Team ' || v_entry.team_name || ' is out. ', '')
      || case when v_entry.amount > 0 then 'Your Rs ' || v_entry.amount || ' has been refunded.' else 'Your spot is free for someone else.' end,
    '/tournament/' || p_tournament_id
  );
  perform public.notify(
    v_t.owner_id, 'tournament_withdrawal', 'Withdrawal: ' || v_t.title,
    coalesce('Team ' || v_entry.team_name, 'A player') || ' withdrew. ' || (v_t.spots_taken - 1) || ' of '
      || v_t.total_spots || ' spots taken.',
    '/tournament/' || p_tournament_id
  );

  return v_entry.amount;
end;
$$;

revoke execute on function public.withdraw_tournament(uuid) from public, anon;
grant execute on function public.withdraw_tournament(uuid) to authenticated;

-- =====================================================================
-- 2. CREATE_TOURNAMENT: same as 023, but any supported sport is allowed.
-- =====================================================================
create or replace function public.create_tournament(
  p_turf_id          uuid,
  p_title            text,
  p_kind             text,
  p_sport            text,
  p_starts_at        timestamptz,
  p_ends_at          timestamptz,
  p_unit             text,
  p_total_spots      int,
  p_players_per_team int,
  p_entry_fee        int,
  p_prize            text,
  p_rules            text,
  p_poster_path      text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_turf     record;
  v_hours    int;
  v_slots    int;
  v_booked   int;
  v_closed   int;
  v_taken    int;
  v_title    text := trim(coalesce(p_title, ''));
  v_ppt      int := case when p_unit = 'team' then p_players_per_team else 1 end;
  v_id       uuid;
  v_player   record;
begin
  select t.id, t.name, t.sports, t.status into v_turf
  from public.turfs t
  where t.id = p_turf_id and t.owner_id = auth.uid();
  if not found then
    raise exception 'This is not your turf.';
  end if;
  if v_turf.status <> 'active' then
    raise exception 'Your turf must be active to run a tournament.';
  end if;

  -- The details.
  if char_length(v_title) not between 3 and 60 then
    raise exception 'Title must be 3 to 60 characters.';
  end if;
  if p_kind is null or p_kind not in ('practice', 'friendly', 'serious') then
    raise exception 'Pick a type: Practice, Friendly or Serious.';
  end if;
  -- Any sport the app supports: a cricket turf can host a badminton or
  -- pickleball tournament too (changed in 024; was "a sport this turf has").
  if p_sport is null or not (p_sport = any (public.allowed_sports())) then
    raise exception 'Pick a sport.';
  end if;
  if p_unit is null or p_unit not in ('team', 'player') then
    raise exception 'Choose team spots or player spots.';
  end if;
  if p_total_spots is null or p_total_spots not between 2 and 64 then
    raise exception 'Total spots must be between 2 and 64.';
  end if;
  if p_unit = 'team' and (p_players_per_team is null or p_players_per_team not between 2 and 30) then
    raise exception 'Players per team must be between 2 and 30.';
  end if;
  if p_entry_fee is null or p_entry_fee not between 0 and 50000 then
    raise exception 'Entry fee must be between Rs 0 and Rs 50,000.';
  end if;
  if char_length(p_prize) > 100 then
    raise exception 'Keep the prize under 100 characters.';
  end if;
  if char_length(p_rules) > 1000 then
    raise exception 'Keep the rules under 1000 characters.';
  end if;
  if p_poster_path is not null and (
       p_poster_path !~ ('^' || auth.uid()::text || '/posters/[0-9a-f-]{36}\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = p_poster_path)) then
    raise exception 'The poster upload didn''t finish. Please add it again.';
  end if;

  -- The time: whole hours, in the future, at most 12 hours long.
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'The end time must be after the start time.';
  end if;
  if p_starts_at <= now() then
    raise exception 'The tournament must start in the future.';
  end if;
  -- Minutes in INDIAN time: 6:00 PM IST is 12:30 UTC, so checking the UTC
  -- minutes (the bug fixed here) refused every tournament.
  if extract(minute from p_starts_at at time zone 'Asia/Kolkata') <> 0
     or extract(minute from p_ends_at at time zone 'Asia/Kolkata') <> 0 then
    raise exception 'Start and end on the hour (e.g. 6:00 PM).';
  end if;
  v_hours := (extract(epoch from p_ends_at - p_starts_at) / 3600)::int;
  if v_hours > 12 then
    raise exception 'A tournament can be at most 12 hours long.';
  end if;

  -- LOCK every slot in the range, then check them all while we hold the locks.
  perform 1 from public.slots s
  where s.turf_id = p_turf_id and s.starts_at >= p_starts_at and s.starts_at < p_ends_at
  order by s.starts_at
  for update;

  select count(*),
         count(*) filter (where s.booked_count > 0 or s.mode is not null),
         count(*) filter (where s.closed),
         count(*) filter (where s.tournament_id is not null)
  into v_slots, v_booked, v_closed, v_taken
  from public.slots s
  where s.turf_id = p_turf_id and s.starts_at >= p_starts_at and s.starts_at < p_ends_at;

  if v_slots <> v_hours then
    raise exception 'Your turf isn''t open for all of those hours (or they''re more than 14 days ahead).';
  end if;
  if v_booked > 0 then
    raise exception '% of those hours already % bookings. Pick another time, or cancel those bookings first.',
      v_booked, case when v_booked = 1 then 'has' else 'have' end;
  end if;
  if v_closed > 0 then
    raise exception 'Some of those hours are closed. Reopen them first.';
  end if;
  if v_taken > 0 then
    raise exception 'Another tournament is already at that time.';
  end if;

  insert into public.tournaments (
    turf_id, owner_id, title, kind, sport, starts_at, ends_at, unit, total_spots,
    players_per_team, entry_fee, prize, rules, poster_path
  ) values (
    p_turf_id, auth.uid(), v_title, p_kind, p_sport, p_starts_at, p_ends_at, p_unit, p_total_spots,
    v_ppt, p_entry_fee, nullif(trim(coalesce(p_prize, '')), ''), nullif(trim(coalesce(p_rules, '')), ''), p_poster_path
  )
  returning id into v_id;

  update public.slots
  set tournament_id = v_id
  where turf_id = p_turf_id and starts_at >= p_starts_at and starts_at < p_ends_at;

  -- "New tournament at a turf you've played": everyone who played a past game here.
  for v_player in
    select distinct sp.user_id
    from public.spots sp
    join public.bookings b on b.id = sp.booking_id and b.status = 'confirmed'
    join public.slots s on s.id = sp.slot_id
    where s.turf_id = p_turf_id and s.ends_at <= now() and sp.status = 'active' and sp.user_id is not null
  loop
    perform public.notify(
      v_player.user_id, 'new_tournament', 'New tournament at ' || v_turf.name,
      v_title || ' · ' || public.ist_label(p_starts_at) || ' · '
        || case when p_entry_fee = 0 then 'free entry' else 'Rs ' || p_entry_fee || ' per ' || p_unit end,
      '/tournament/' || v_id
    );
  end loop;

  return v_id;
end;
$$;

revoke execute on function public.create_tournament(uuid, text, text, text, timestamptz, timestamptz, text, int, int, int, text, text, text) from public, anon;
grant execute on function public.create_tournament(uuid, text, text, text, timestamptz, timestamptz, text, int, int, int, text, text, text) to authenticated;
