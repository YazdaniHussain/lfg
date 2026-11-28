-- 025_cancellation_fees.sql  (Step 16, change)
-- Cancellation fees, like movie or bus tickets. The part kept goes to the
-- turf owner and counts as earnings in Insights.
--   * Bookings: free until 6 hours before the game; after that 15% is kept
--     (cancelling still closes 1 hour before).
--   * Tournament withdrawal: 20% is kept, whenever you withdraw.
--   * Not the player's fault = full refund, unchanged: the owner closes the
--     turf, the owner cancels a tournament, a game is called off for too few
--     players, joiners of a game whose host cancelled.
-- Safe to re-run.

-- =====================================================================
-- 1. Where the fee is stored (0 = full refund). Refund = amount - cancel_fee.
-- =====================================================================
alter table public.bookings add column if not exists cancel_fee int not null default 0 check (cancel_fee >= 0);
alter table public.tournament_entries add column if not exists cancel_fee int not null default 0 check (cancel_fee >= 0);

-- =====================================================================
-- 2. HELPERS
-- =====================================================================

-- The fee for cancelling a booking now: 0, or 15% in the last 6 hours.
-- Rounded to whole rupees (15% of Rs 150 = Rs 22.50 -> Rs 23, so Rs 127 back).
create or replace function public.booking_cancel_fee(p_amount int, p_starts_at timestamptz)
returns int
language sql
stable
as $$
  select case when p_starts_at - now() < interval '6 hours' then round(p_amount * 0.15)::int else 0 end;
$$;

grant execute on function public.booking_cancel_fee(int, timestamptz) to authenticated;

-- "Cancelled: Rs 127 refunded (Rs 23 late-cancellation fee)" for the person who cancelled.
create or replace function public.notify_refund(p_user_id uuid, p_turf text, p_when text, p_amount int, p_fee int)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_amount = 0 then
    return; -- a free game: nothing to refund
  end if;
  perform public.notify(
    p_user_id, 'booking_refund', 'Booking cancelled',
    p_turf || ', ' || p_when || ': Rs ' || (p_amount - p_fee) || ' refunded'
      || case when p_fee > 0 then ' (Rs ' || p_fee || ' late-cancellation fee).' else '.' end,
    '/my-games'
  );
end;
$$;

revoke execute on function public.notify_refund(uuid, text, text, int, int) from public, anon, authenticated;

-- =====================================================================
-- 3. CANCEL_BOOKING: same as 012, plus the late-cancellation fee.
-- =====================================================================
create or replace function public.cancel_booking(p_booking_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id  uuid := auth.uid();
  v_booking  public.bookings;
  v_slot     record;
  v_other    record;
  v_when     text;
  v_fee      int := 0;  -- late-cancellation fee kept by the turf (025)
begin
  if v_user_id is null then
    raise exception 'Please log in.';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id;
  if not found or v_booking.user_id <> v_user_id then
    raise exception 'You can only cancel your own bookings.';
  end if;

  -- LOCK the slot first (same lock as booking/joining), so a cancel and a
  -- join can never interleave and leave booked_count wrong.
  select s.id, s.starts_at, s.mode, s.host_id, s.booked_count,
         t.name as turf_name, t.owner_id
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = v_booking.slot_id
  for update of s;

  -- Re-read the booking now that we hold the lock (it may have just changed).
  select * into v_booking from public.bookings where id = p_booking_id;
  if v_booking.status <> 'confirmed' then
    raise exception 'This booking is already cancelled.';
  end if;
  if v_slot.starts_at - now() < interval '1 hour' then
    raise exception 'Bookings can only be cancelled up to 1 hour before the game.';
  end if;
  -- Free until 6 hours before; after that 15% stays with the turf (025).
  v_fee := public.booking_cancel_fee(v_booking.amount, v_slot.starts_at);

  v_when := public.ist_label(v_slot.starts_at);

  if v_booking.role = 'host' and v_slot.mode = 'group' then
    -- Whole-turf host: cancel the entire game.
    for v_other in
      select b.id, b.user_id from public.bookings b
      where b.slot_id = v_slot.id and b.status = 'confirmed' and b.user_id <> v_user_id
    loop
      perform public.notify(
        v_other.user_id, 'game_cancelled', 'Game cancelled',
        'The host cancelled ' || v_slot.turf_name || ', ' || v_when || '. You have been refunded.',
        '/my-games'
      );
    end loop;

    update public.bookings set status = 'cancelled', payment_status = 'refunded'
    where slot_id = v_slot.id and status = 'confirmed';
    update public.bookings set cancel_fee = v_fee where id = p_booking_id; -- joiners: no fee
    update public.spots set status = 'cancelled'
    where slot_id = v_slot.id and status = 'active';
    update public.slots
    set mode = null, capacity = null, join_price = null, booked_count = 0,
        visibility = null, gender_rule = 'all', host_id = null
    where id = v_slot.id;
    perform public.notify_refund(v_user_id, v_slot.turf_name, v_when, v_booking.amount, v_fee);

    perform public.notify(
      v_slot.owner_id, 'booking_cancelled', 'Game cancelled at ' || v_slot.turf_name,
      'Whole-turf booking for ' || v_when || ' was cancelled (code ' || v_booking.code || ').',
      '/bookings'
    );
    return 'game_cancelled';
  end if;

  -- Everyone else: cancel just this booking and free its spots.
  update public.bookings set status = 'cancelled', payment_status = 'refunded', cancel_fee = v_fee
  where id = p_booking_id;
  perform public.notify_refund(v_user_id, v_slot.turf_name, v_when, v_booking.amount, v_fee);
  update public.spots set status = 'cancelled'
  where booking_id = p_booking_id and status = 'active';
  update public.slots
  set booked_count = greatest(0, booked_count - v_booking.spots)
  where id = v_slot.id;

  -- An individual slot with nobody left goes back to Available.
  if v_slot.mode = 'individual' and v_slot.booked_count - v_booking.spots <= 0 then
    update public.slots
    set mode = null, capacity = null, join_price = null, booked_count = 0,
        visibility = null, gender_rule = 'all', host_id = null
    where id = v_slot.id;
  elsif v_slot.host_id is not null and v_slot.host_id <> v_user_id then
    perform public.notify(
      v_slot.host_id, 'player_left', 'A player left your game',
      v_booking.spots || case when v_booking.spots = 1 then ' spot' else ' spots' end
        || ' freed up at ' || v_slot.turf_name || ', ' || v_when || '.',
      '/join/' || v_slot.id
    );
  end if;

  perform public.notify(
    v_slot.owner_id, 'booking_cancelled', 'Booking cancelled at ' || v_slot.turf_name,
    v_booking.spots || ' player(s) for ' || v_when || ' cancelled (code ' || v_booking.code || ').',
    '/bookings'
  );
  return 'cancelled';
end;
$$;

revoke execute on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- =====================================================================
-- 4. WITHDRAW_TOURNAMENT: same as 024, plus the 20% fee.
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
  v_fee   int;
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

  -- 20% stays with the organiser, whenever you withdraw (025).
  v_fee := round(v_entry.amount * 0.20)::int;
  update public.tournament_entries set status = 'cancelled', cancel_fee = v_fee where id = v_entry.id;
  update public.tournaments
  set spots_taken = greatest(0, spots_taken - 1),
      status = 'open'                                  -- a full tournament has a spot again
  where id = p_tournament_id;

  perform public.notify(
    auth.uid(), 'tournament_withdrawn', 'You withdrew from ' || v_t.title,
    coalesce('Team ' || v_entry.team_name || ' is out. ', '')
      || case when v_entry.amount > 0
           then 'Rs ' || (v_entry.amount - v_fee) || ' refunded (Rs ' || v_fee || ' cancellation fee kept by the organiser).'
           else 'Your spot is free for someone else.' end,
    '/tournament/' || p_tournament_id
  );
  perform public.notify(
    v_t.owner_id, 'tournament_withdrawal', 'Withdrawal: ' || v_t.title,
    coalesce('Team ' || v_entry.team_name, 'A player') || ' withdrew. ' || (v_t.spots_taken - 1) || ' of '
      || v_t.total_spots || ' spots taken.',
    '/tournament/' || p_tournament_id
  );

  return v_entry.amount - v_fee; -- what you got back
end;
$$;

revoke execute on function public.withdraw_tournament(uuid) from public, anon;
grant execute on function public.withdraw_tournament(uuid) to authenticated;

-- =====================================================================
-- 5. INSIGHTS: fees count as earnings (owner_income), but not as bookings.
-- =====================================================================
create or replace function public.owner_income(p_turf_ids uuid[])
returns table (turf_id uuid, starts_at timestamptz, ist_day date, amount int, players int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.turf_id,
         s.starts_at,
         (s.starts_at at time zone 'Asia/Kolkata')::date,
         b.amount,
         b.spots
  from public.bookings b
  join public.slots s on s.id = b.slot_id
  where s.turf_id = any (p_turf_ids)
    and b.status = 'confirmed'
    and b.payment_status = 'paid'
  union all
  select t.turf_id,
         t.starts_at,
         (t.starts_at at time zone 'Asia/Kolkata')::date,
         e.amount,
         e.players
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  where t.turf_id = any (p_turf_ids)
    and e.status = 'confirmed'
  -- Cancellation fees the turf kept (025): money earned, but no players.
  union all
  select s.turf_id, s.starts_at, (s.starts_at at time zone 'Asia/Kolkata')::date, b.cancel_fee, 0
  from public.bookings b
  join public.slots s on s.id = b.slot_id
  where s.turf_id = any (p_turf_ids) and b.status = 'cancelled' and b.cancel_fee > 0
  union all
  select t.turf_id, t.starts_at, (t.starts_at at time zone 'Asia/Kolkata')::date, e.cancel_fee, 0
  from public.tournament_entries e
  join public.tournaments t on t.id = e.tournament_id
  where t.turf_id = any (p_turf_ids) and e.status = 'cancelled' and e.cancel_fee > 0;
$$;

revoke execute on function public.owner_income(uuid[]) from public, anon, authenticated;

create or replace function public.get_owner_insights(p_turf_id uuid default null)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_turfs     uuid[] := public.owner_turf_ids(p_turf_id);
  v_now       timestamptz := now();
  v_today     date := (now() at time zone 'Asia/Kolkata')::date;
  v_week      date := date_trunc('week', (now() at time zone 'Asia/Kolkata'))::date;  -- this Monday
  v_month     date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date; -- the 1st
  v_periods   json;
  v_occupancy json;
  v_hours     json;
  v_heatmap   json;
  v_days      json;
  v_daily     json;
  v_monthly   json;
  v_top       json;
begin
  -- Big number cards: this period vs the one before it.
  select json_build_array(
    json_build_object(
      'key', 'today', 'label', 'Today', 'vs', 'yesterday',
      'earnings',          coalesce(sum(i.amount) filter (where i.ist_day = v_today), 0),
      'previous',          coalesce(sum(i.amount) filter (where i.ist_day = v_today - 1), 0),
      'bookings',          count(*) filter (where i.players > 0 and i.ist_day = v_today),
      'previous_bookings', count(*) filter (where i.players > 0 and i.ist_day = v_today - 1)),
    json_build_object(
      'key', 'week', 'label', 'This week', 'vs', 'last week',
      'earnings',          coalesce(sum(i.amount) filter (where i.ist_day >= v_week and i.ist_day < v_week + 7), 0),
      'previous',          coalesce(sum(i.amount) filter (where i.ist_day >= v_week - 7 and i.ist_day < v_week), 0),
      'bookings',          count(*) filter (where i.players > 0 and i.ist_day >= v_week and i.ist_day < v_week + 7),
      'previous_bookings', count(*) filter (where i.players > 0 and i.ist_day >= v_week - 7 and i.ist_day < v_week)),
    json_build_object(
      'key', 'month', 'label', 'This month', 'vs', 'last month',
      'earnings',          coalesce(sum(i.amount) filter (where i.ist_day >= v_month
                                                         and i.ist_day < (v_month + interval '1 month')::date), 0),
      'previous',          coalesce(sum(i.amount) filter (where i.ist_day >= (v_month - interval '1 month')::date
                                                         and i.ist_day < v_month), 0),
      'bookings',          count(*) filter (where i.players > 0 and i.ist_day >= v_month
                                              and i.ist_day < (v_month + interval '1 month')::date),
      'previous_bookings', count(*) filter (where i.players > 0 and i.ist_day >= (v_month - interval '1 month')::date
                                              and i.ist_day < v_month))
  ) into v_periods
  from public.owner_income(v_turfs) i;

  -- Occupancy: of the hours that already happened in the last 30 days, how
  -- many had at least one booking. (booked_count drops to 0 on cancel.)
  -- Changed in 020: hours the owner closed are left out.
  select json_build_object(
    'booked_hours', count(*) filter (where s.booked_count > 0),
    'total_hours',  count(*))
  into v_occupancy
  from public.slots s
  where s.turf_id = any (v_turfs)
    and s.tournament_id is null
    and (not s.closed or s.booked_count > 0)  -- hours the owner closed aren't "empty" hours
    and s.starts_at >= v_now - interval '30 days'
    and s.starts_at < v_now;

  -- The heatmap's hour range: earliest opening to latest closing.
  select json_build_object('open', coalesce(min(t.open_hour), 6), 'close', coalesce(max(t.close_hour), 23))
  into v_hours
  from public.turfs t
  where t.id = any (v_turfs);

  -- Peak hours (last 90 days + upcoming): players per weekday x hour.
  -- isodow: 1 = Monday ... 7 = Sunday. Only busy cells are returned.
  select coalesce(json_agg(json_build_object('dow', h.dow, 'hour', h.hr, 'players', h.players)), '[]'::json)
  into v_heatmap
  from (
    select extract(isodow from i.starts_at at time zone 'Asia/Kolkata')::int as dow,
           extract(hour   from i.starts_at at time zone 'Asia/Kolkata')::int as hr,
           sum(i.players)::int as players
    from public.owner_income(v_turfs) i
    where i.starts_at >= v_now - interval '90 days'
    group by 1, 2
  ) h;

  -- Busiest days: the same 90 days, per weekday (all 7, zeros included).
  select json_agg(json_build_object('dow', d.dow, 'players', coalesce(x.players, 0), 'bookings', coalesce(x.bookings, 0))
                  order by d.dow)
  into v_days
  from generate_series(1, 7) as d(dow)
  left join (
    select extract(isodow from i.starts_at at time zone 'Asia/Kolkata')::int as dow,
           sum(i.players)::int as players,
           (count(*) filter (where i.players > 0))::int as bookings
    from public.owner_income(v_turfs) i
    where i.starts_at >= v_now - interval '90 days'
    group by 1
  ) x on x.dow = d.dow;

  -- Daily earnings, last 30 days (oldest first, zero days included).
  select json_agg(json_build_object('day', g.day, 'earnings', coalesce(x.earnings, 0)) order by g.day)
  into v_daily
  from (
    select generate_series((v_today - 29)::timestamp, v_today::timestamp, interval '1 day')::date as day
  ) g
  left join (
    select i.ist_day, sum(i.amount)::int as earnings
    from public.owner_income(v_turfs) i
    group by i.ist_day
  ) x on x.ist_day = g.day;

  -- Monthly earnings, last 12 months.
  select json_agg(json_build_object('month', g.month, 'label', to_char(g.month, 'Mon'),
                                    'earnings', coalesce(x.earnings, 0)) order by g.month)
  into v_monthly
  from (
    select generate_series((v_month - interval '11 months')::timestamp, v_month::timestamp, interval '1 month')::date as month
  ) g
  left join (
    select date_trunc('month', i.ist_day::timestamp)::date as month, sum(i.amount)::int as earnings
    from public.owner_income(v_turfs) i
    group by 1
  ) x on x.month = g.month;

  -- Top turf: most earnings in the last 30 days.
  select json_build_object('name', t.name, 'earnings', sum(i.amount)::int, 'bookings', count(*) filter (where i.players > 0))
  into v_top
  from public.owner_income(v_turfs) i
  join public.turfs t on t.id = i.turf_id
  where i.ist_day > v_today - 30 and i.ist_day <= v_today
  group by t.id, t.name
  order by sum(i.amount) desc, count(*) desc
  limit 1;

  return json_build_object(
    'turf_count', cardinality(v_turfs),
    'periods', v_periods,
    'occupancy', v_occupancy,
    'hours', v_hours,
    'heatmap', v_heatmap,
    'busiest_days', v_days,
    'daily', v_daily,
    'monthly', v_monthly,
    'top_turf', v_top
  );
end;
$$;

revoke execute on function public.get_owner_insights(uuid) from public, anon;
grant execute on function public.get_owner_insights(uuid) to authenticated;
