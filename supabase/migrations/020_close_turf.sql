-- 020_close_turf.sql  (Step 15b, change)
-- The owner can close the turf for a day or some hours (e.g. going out of
-- town). Free hours close straight away; for hours that already have bookings
-- the owner chooses: cancel them (everyone refunded + notified) or keep them.
-- Closed hours show as "Closed" to players and can't be booked. Reopen any time.
-- Safe to re-run.

-- =====================================================================
-- 1. A "closed" flag on each hourly slot
-- =====================================================================
alter table public.slots add column if not exists closed boolean not null default false;
-- (slots already has a table-wide SELECT grant from 003, which covers this column.)

-- Nobody can book or join a closed hour, whichever function they use: checked
-- when the booking row is inserted. book_slot / join_slot lock the slot row
-- first, so a close and a booking can never slip past each other.
create or replace function public.refuse_closed_slot()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from public.slots where id = new.slot_id and closed) then
    raise exception 'The turf is closed at this time. Please pick another slot.';
  end if;
  return new;
end;
$$;

revoke execute on function public.refuse_closed_slot() from public, anon, authenticated;

drop trigger if exists bookings_refuse_closed_slot on public.bookings;
create trigger bookings_refuse_closed_slot
  before insert on public.bookings
  for each row execute function public.refuse_closed_slot();

-- =====================================================================
-- 2. PREVIEW: what closing this time range would do (nothing changes yet)
-- =====================================================================
create or replace function public.preview_close_turf(p_turf_id uuid, p_from timestamptz, p_to timestamptz)
returns json
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result json;
begin
  if not exists (select 1 from public.turfs where id = p_turf_id and owner_id = auth.uid()) then
    raise exception 'This is not your turf.';
  end if;

  select json_build_object(
    'free_hours',     count(*) filter (where s.booked_count = 0 and not s.closed),
    'booked_hours',   count(*) filter (where s.booked_count > 0),
    'already_closed', count(*) filter (where s.closed and s.booked_count = 0),
    'players',        coalesce(sum(s.booked_count), 0),
    'amount',         coalesce((select sum(b.amount) from public.bookings b
                                join public.slots s2 on s2.id = b.slot_id
                                where s2.turf_id = p_turf_id and b.status = 'confirmed'
                                  and s2.starts_at >= p_from and s2.starts_at < p_to
                                  and s2.starts_at > now()), 0)
  )
  into v_result
  from public.slots s
  where s.turf_id = p_turf_id
    and s.tournament_id is null
    and s.starts_at >= p_from and s.starts_at < p_to
    and s.starts_at > now();

  return v_result;
end;
$$;

revoke execute on function public.preview_close_turf(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.preview_close_turf(uuid, timestamptz, timestamptz) to authenticated;

-- =====================================================================
-- 3. CLOSE: free hours close; booked hours are cancelled + refunded only
--    when p_cancel_booked is true (otherwise they stay as they are).
--    Every slot in the range is locked (FOR UPDATE) for the whole transaction.
-- =====================================================================
create or replace function public.close_turf_hours(
  p_turf_id       uuid,
  p_from          timestamptz,
  p_to            timestamptz,
  p_cancel_booked boolean
)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_turf      record;
  v_slot      record;
  v_booking   record;
  v_when      text;
  v_closed    int := 0;
  v_cancelled int := 0;
  v_refunded  int := 0;
  v_kept      int := 0;
begin
  select t.id, t.name into v_turf
  from public.turfs t where t.id = p_turf_id and t.owner_id = auth.uid();
  if not found then
    raise exception 'This is not your turf.';
  end if;
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'Pick a time range: "to" must be after "from".';
  end if;
  if p_to > now() + interval '15 days' then
    raise exception 'You can close up to 14 days ahead.';
  end if;

  for v_slot in
    select s.id, s.starts_at, s.booked_count, s.closed
    from public.slots s
    where s.turf_id = p_turf_id
      and s.tournament_id is null
      and s.starts_at >= p_from and s.starts_at < p_to
      and s.starts_at > now()          -- never a game that has already started
    order by s.starts_at
    for update
  loop
    if v_slot.booked_count = 0 then
      if not v_slot.closed then
        update public.slots set closed = true where id = v_slot.id;
        v_closed := v_closed + 1;
      end if;

    elsif p_cancel_booked then
      v_when := public.ist_label(v_slot.starts_at);
      for v_booking in
        select b.id, b.user_id, b.amount from public.bookings b
        where b.slot_id = v_slot.id and b.status = 'confirmed'
      loop
        perform public.notify(
          v_booking.user_id, 'turf_closed', 'Turf closed',
          v_turf.name || ' is closed on ' || v_when || ', so your game was cancelled. Your Rs '
            || v_booking.amount || ' has been refunded.',
          '/my-games'
        );
        v_refunded := v_refunded + v_booking.amount;
      end loop;

      -- Friends who joined with a code are told by the trigger from 011.
      update public.bookings set status = 'cancelled', payment_status = 'refunded'
      where slot_id = v_slot.id and status = 'confirmed';
      update public.spots set status = 'cancelled'
      where slot_id = v_slot.id and status = 'active';
      update public.slots
      set mode = null, capacity = null, join_price = null, booked_count = 0,
          visibility = null, gender_rule = 'all', host_id = null, closed = true
      where id = v_slot.id;
      v_closed := v_closed + 1;
      v_cancelled := v_cancelled + 1;

    else
      v_kept := v_kept + 1;            -- booked, and the owner chose to keep it
    end if;
  end loop;

  return json_build_object('closed', v_closed, 'cancelled', v_cancelled, 'refunded', v_refunded, 'kept', v_kept);
end;
$$;

revoke execute on function public.close_turf_hours(uuid, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.close_turf_hours(uuid, timestamptz, timestamptz, boolean) to authenticated;

-- =====================================================================
-- 4. REOPEN: closed hours in the range become bookable again.
-- =====================================================================
create or replace function public.reopen_turf_hours(p_turf_id uuid, p_from timestamptz, p_to timestamptz)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count int;
begin
  if not exists (select 1 from public.turfs where id = p_turf_id and owner_id = auth.uid()) then
    raise exception 'This is not your turf.';
  end if;

  update public.slots
  set closed = false
  where turf_id = p_turf_id and closed
    and starts_at >= p_from and starts_at < p_to and starts_at > now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.reopen_turf_hours(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.reopen_turf_hours(uuid, timestamptz, timestamptz) to authenticated;

-- =====================================================================
-- 5. INSIGHTS: same as 015, except closed hours no longer count as empty
--    hours in occupancy.
-- =====================================================================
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
      'bookings',          count(*) filter (where i.ist_day = v_today),
      'previous_bookings', count(*) filter (where i.ist_day = v_today - 1)),
    json_build_object(
      'key', 'week', 'label', 'This week', 'vs', 'last week',
      'earnings',          coalesce(sum(i.amount) filter (where i.ist_day >= v_week and i.ist_day < v_week + 7), 0),
      'previous',          coalesce(sum(i.amount) filter (where i.ist_day >= v_week - 7 and i.ist_day < v_week), 0),
      'bookings',          count(*) filter (where i.ist_day >= v_week and i.ist_day < v_week + 7),
      'previous_bookings', count(*) filter (where i.ist_day >= v_week - 7 and i.ist_day < v_week)),
    json_build_object(
      'key', 'month', 'label', 'This month', 'vs', 'last month',
      'earnings',          coalesce(sum(i.amount) filter (where i.ist_day >= v_month
                                                         and i.ist_day < (v_month + interval '1 month')::date), 0),
      'previous',          coalesce(sum(i.amount) filter (where i.ist_day >= (v_month - interval '1 month')::date
                                                         and i.ist_day < v_month), 0),
      'bookings',          count(*) filter (where i.ist_day >= v_month
                                              and i.ist_day < (v_month + interval '1 month')::date),
      'previous_bookings', count(*) filter (where i.ist_day >= (v_month - interval '1 month')::date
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
           count(*)::int as bookings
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
  select json_build_object('name', t.name, 'earnings', sum(i.amount)::int, 'bookings', count(*))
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
