-- 015_insights.sql  (Step 14)
-- Owner Insights: expenses, business numbers and profit / loss.
-- Real data only: everything is counted from bookings and expenses.
-- Safe to re-run.
--
-- Rules used everywhere below:
--   * Earnings = paid, confirmed bookings (cancelled + refunded ones don't count).
--     Tournament entry fees are added in Step 16, inside owner_income().
--   * Money is counted on the GAME's day (the slot's date in IST), so a booking
--     made on Monday for Friday's game counts as Friday's earnings.
--   * Expenses count on the day they were spent (spent_on).

-- =====================================================================
-- 1. EXPENSES: what an owner spends on a turf (electricity, staff, ...).
-- =====================================================================
create table if not exists public.expenses (
  id         uuid primary key default gen_random_uuid(),
  turf_id    uuid not null references public.turfs (id) on delete cascade,
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category   text not null check (category in ('electricity', 'staff', 'maintenance', 'rent', 'other')),
  amount     int not null check (amount between 1 and 10000000), -- whole rupees
  spent_on   date not null check (spent_on >= date '2020-01-01'),
  note       text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists expenses_turf_day_idx on public.expenses (turf_id, spent_on);

alter table public.expenses enable row level security;

-- An owner sees, adds and deletes only their own expenses, and only for a
-- turf they own. No updates (delete and add again instead).
drop policy if exists "expenses: read own" on public.expenses;
create policy "expenses: read own" on public.expenses
  for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists "expenses: add own" on public.expenses;
create policy "expenses: add own" on public.expenses
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and exists (select 1 from public.turfs t where t.id = turf_id and t.owner_id = auth.uid())
  );

drop policy if exists "expenses: delete own" on public.expenses;
create policy "expenses: delete own" on public.expenses
  for delete to authenticated
  using (owner_id = auth.uid());

-- Privileges: owner_id is never sent by the app; it defaults to auth.uid().
revoke all on public.expenses from anon, authenticated;
grant select, delete on public.expenses to authenticated;
grant insert (turf_id, category, amount, spent_on, note) on public.expenses to authenticated;

-- =====================================================================
-- 2. HELPERS (internal: the app can't call these directly)
-- =====================================================================

-- The calling owner's turf ids: all of them (p_turf_id null) or just one.
-- Asking for someone else's turf is an error.
create or replace function public.owner_turf_ids(p_turf_id uuid)
returns uuid[]
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ids uuid[];
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;

  select coalesce(array_agg(t.id), '{}') into v_ids
  from public.turfs t
  where t.owner_id = auth.uid()
    and (p_turf_id is null or t.id = p_turf_id);

  if p_turf_id is not null and cardinality(v_ids) = 0 then
    raise exception 'This is not your turf.';
  end if;
  return v_ids;
end;
$$;

-- Every rupee earned on these turfs: one row per paid booking, with the
-- game's start time, its IST day and how many players it brought.
-- Insights and profit both read from here, so their numbers always agree.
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
    and b.payment_status = 'paid';
$$;

revoke execute on function public.owner_turf_ids(uuid) from public, anon, authenticated;
revoke execute on function public.owner_income(uuid[]) from public, anon, authenticated;

-- =====================================================================
-- 3. GET_OWNER_INSIGHTS: everything on the Insights screen, as one JSON.
--    p_turf_id null = all my turfs together.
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
  select json_build_object(
    'booked_hours', count(*) filter (where s.booked_count > 0),
    'total_hours',  count(*))
  into v_occupancy
  from public.slots s
  where s.turf_id = any (v_turfs)
    and s.tournament_id is null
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

-- =====================================================================
-- 4. GET_OWNER_PROFIT: earnings - expenses per day / week / month.
--    day = last 14 days, week = last 12 weeks, month = last 12 months.
--    p_turf_id null = all my turfs.
-- =====================================================================
create or replace function public.get_owner_profit(p_period text, p_turf_id uuid default null)
returns table (period_start date, label text, earnings int, expenses int, profit int)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_turfs   uuid[] := public.owner_turf_ids(p_turf_id);
  v_today   timestamp := date_trunc('day', now() at time zone 'Asia/Kolkata');
  v_step    interval;
  v_last    timestamp; -- start of the current period
  v_first   timestamp; -- start of the oldest period shown
begin
  if p_period is null or p_period not in ('day', 'week', 'month') then
    raise exception 'Period must be day, week or month.';
  end if;

  v_step  := ('1 ' || p_period)::interval;
  v_last  := date_trunc(p_period, v_today);
  v_first := v_last - v_step * (case p_period when 'day' then 13 else 11 end);

  return query
  with periods as (
    select generate_series(v_first, v_last, v_step)::date as p
  ),
  income as (
    select date_trunc(p_period, i.ist_day::timestamp)::date as p, sum(i.amount)::int as amt
    from public.owner_income(v_turfs) i
    where i.ist_day >= v_first::date
    group by 1
  ),
  spent as (
    select date_trunc(p_period, e.spent_on::timestamp)::date as p, sum(e.amount)::int as amt
    from public.expenses e
    where e.turf_id = any (v_turfs)
      and e.owner_id = auth.uid()
      and e.spent_on >= v_first::date
    group by 1
  )
  select pr.p,
         case p_period
           when 'day'   then to_char(pr.p, 'DD Mon')
           when 'week'  then to_char(pr.p, 'DD Mon')   -- the week's Monday
           else              to_char(pr.p, 'Mon YY')
         end,
         coalesce(inc.amt, 0),
         coalesce(sp.amt, 0),
         coalesce(inc.amt, 0) - coalesce(sp.amt, 0)
  from periods pr
  left join income inc on inc.p = pr.p
  left join spent  sp  on sp.p  = pr.p
  order by pr.p;
end;
$$;

revoke execute on function public.get_owner_profit(text, uuid) from public, anon;
grant execute on function public.get_owner_profit(text, uuid) to authenticated;
