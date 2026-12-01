-- Real payments with Razorpay (test mode first; live later with the same code).
--
-- The booking functions (book_slot, book_slots, join_slot, register_tournament,
-- lock_huddle) stay exactly as they are: they already lock rows and never
-- overbook. Payment is put IN FRONT of them:
--
--   1. start_payment  (app)     the price, worked out by a DRY RUN of the very
--                               same booking function (all its checks run, then
--                               everything is rolled back). A payment row is
--                               saved with that amount. Free (Rs 0) = booked now.
--   2. Edge Function            creates the Razorpay order for that amount.
--   3. Player pays in Razorpay's checkout.
--   4. Edge Function            checks Razorpay's signature AND asks Razorpay
--                               itself that the money arrived, then calls
--   5. fulfil_payment (server)  runs the booking function for real, as that
--                               player. If it fails now (someone took the last
--                               spot meanwhile, price changed), the payment is
--                               refunded in full automatically.
--
-- Refunds: whenever a paid booking or tournament entry is cancelled, a refund
-- job is queued (trigger). The process-refunds Edge Function sends it to
-- Razorpay: amount - cancel_fee, using the fee rules from 025.
--
-- The app can no longer call the booking functions directly (that would be
-- booking without paying); only these payment functions can.

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.payments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  purpose             text not null check (purpose in ('book_slot', 'book_slots', 'join_slot', 'register_tournament', 'lock_huddle')),
  params              jsonb not null,
  amount              int not null check (amount > 0),   -- whole rupees
  status              text not null default 'created'
                      check (status in ('created', 'fulfilled', 'refunded', 'expired')),
  razorpay_order_id   text unique,
  razorpay_payment_id text unique,
  result              jsonb,          -- booking ids / tournament entry id
  error               text,           -- why it was refunded
  created_at          timestamptz not null default now(),
  paid_at             timestamptz
);
create index if not exists payments_user_idx on public.payments (user_id, created_at desc);

-- Which payment paid for which booking / entry (null = free or made before 045).
alter table public.bookings add column if not exists payment_id uuid references public.payments (id) on delete set null;
alter table public.tournament_entries add column if not exists payment_id uuid references public.payments (id) on delete set null;

create table if not exists public.refunds (
  id                 uuid primary key default gen_random_uuid(),
  payment_id         uuid not null references public.payments (id) on delete cascade,
  booking_id         uuid unique references public.bookings (id) on delete set null,
  entry_id           uuid unique references public.tournament_entries (id) on delete set null,
  full_amount        int,   -- set = refund this whole amount (a booking that failed after paying)
  status             text not null default 'pending' check (status in ('pending', 'processing', 'done', 'failed')),
  attempts           int not null default 0,
  amount_refunded    int,
  razorpay_refund_id text,
  error              text,
  created_at         timestamptz not null default now(),
  claimed_at         timestamptz,
  done_at            timestamptz
);
create index if not exists refunds_pending_idx on public.refunds (status, created_at);

alter table public.payments enable row level security;
alter table public.refunds enable row level security;
drop policy if exists "payments: read own" on public.payments;
create policy "payments: read own" on public.payments
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "refunds: read own" on public.refunds;
create policy "refunds: read own" on public.refunds
  for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id and p.user_id = (select auth.uid())));
grant select on public.payments, public.refunds to authenticated;
-- The Edge Functions use the server (service_role) key for these tables.
grant select, insert, update on public.payments, public.refunds to service_role;
grant select on public.bookings, public.tournament_entries to service_role;

-- ---------------------------------------------------------------------
-- Running a booking function for a payment
-- ---------------------------------------------------------------------
-- (internal) Run the purpose's booking function as the CURRENT user.
-- Returns the total charged and what was created.
create or replace function public.run_purpose(p_purpose text, p_params jsonb, out amount int, out booking_ids uuid[], out entry_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_b public.bookings;
  v_e public.tournament_entries;
begin
  if p_purpose = 'book_slot' then
    v_b := public.book_slot(
      (p_params ->> 'slot_id')::uuid, p_params ->> 'mode', (p_params ->> 'players')::int,
      coalesce(p_params ->> 'gender_rule', 'all'), coalesce((p_params ->> 'open_spots')::int, 0),
      coalesce((p_params ->> 'join_price')::int, 0));
    amount := v_b.amount;
    booking_ids := array[v_b.id];
  elsif p_purpose = 'book_slots' then
    select coalesce(sum(b.amount), 0)::int, array_agg(b.id) into amount, booking_ids
    from public.book_slots(
      array(select jsonb_array_elements_text(p_params -> 'slot_ids')::uuid), (p_params ->> 'players')::int,
      coalesce(p_params ->> 'gender_rule', 'all'), coalesce((p_params ->> 'open_spots')::int, 0),
      coalesce((p_params ->> 'join_price')::int, 0)) b;
  elsif p_purpose = 'join_slot' then
    v_b := public.join_slot((p_params ->> 'slot_id')::uuid, coalesce((p_params ->> 'spots')::int, 1));
    amount := v_b.amount;
    booking_ids := array[v_b.id];
  elsif p_purpose = 'register_tournament' then
    v_e := public.register_tournament((p_params ->> 'tournament_id')::uuid, p_params ->> 'team_name', (p_params ->> 'players')::int);
    amount := v_e.amount;
    entry_id := v_e.id;
  elsif p_purpose = 'lock_huddle' then
    select * into v_b from public.bookings where id = public.lock_huddle((p_params ->> 'huddle_id')::uuid);
    amount := v_b.amount;
    booking_ids := array[v_b.id];
  else
    raise exception 'Unknown payment.';
  end if;
end;
$$;
revoke execute on function public.run_purpose(text, jsonb) from public, anon, authenticated;

-- (internal) The price, by a dry run: the booking function runs with all
-- its checks, then everything it did is undone. (plpgsql keeps the value of
-- a variable even when the block's database changes are rolled back.)
create or replace function public.quote_purpose(p_purpose text, p_params jsonb)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_amount int;
begin
  begin
    select r.amount into v_amount from public.run_purpose(p_purpose, p_params) r;
    raise exception 'lfg-dry-run-undo';
  exception when raise_exception then
    if sqlerrm <> 'lfg-dry-run-undo' then
      raise; -- a real problem (slot full, wrong gender rule...): show it
    end if;
  end;
  return v_amount;
end;
$$;
revoke execute on function public.quote_purpose(text, jsonb) from public, anon, authenticated;

-- (internal) Make auth.uid() return this user for the rest of the transaction
-- (the server fulfils a payment on the player's behalf).
create or replace function public.act_as(p_user uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  select set_config('request.jwt.claim.sub', p_user::text, true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
revoke execute on function public.act_as(uuid) from public, anon, authenticated;

-- (internal) Link created bookings / entry to the payment that paid for them.
create or replace function public.link_payment(p_payment_id uuid, p_booking_ids uuid[], p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.bookings set payment_id = p_payment_id where id = any (coalesce(p_booking_ids, '{}'));
  update public.tournament_entries set payment_id = p_payment_id where id = p_entry_id;
  return jsonb_build_object('booking_ids', to_jsonb(coalesce(p_booking_ids, '{}')), 'entry_id', p_entry_id);
end;
$$;
revoke execute on function public.link_payment(uuid, uuid[], uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Start a payment (the app, through the pay-start Edge Function)
-- ---------------------------------------------------------------------
-- Returns { payment_id, amount } to pay, or { free: true, result } when it
-- costs nothing (it's booked straight away).
create or replace function public.start_payment(p_purpose text, p_params jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_amount int;
  v_run    record;
  v_id     uuid;
begin
  if auth.uid() is null then
    raise exception 'Please log in to pay.';
  end if;
  if pg_column_size(p_params) > 4000 then
    raise exception 'Too much data.';
  end if;
  if (select count(*) from public.payments where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many payment attempts. Try again in a while.';
  end if;

  v_amount := public.quote_purpose(p_purpose, p_params);

  if coalesce(v_amount, 0) = 0 then
    -- Free (e.g. a free open game): nothing to pay, book it now.
    select * into v_run from public.run_purpose(p_purpose, p_params);
    return jsonb_build_object('free', true, 'result',
      jsonb_build_object('booking_ids', to_jsonb(coalesce(v_run.booking_ids, '{}')), 'entry_id', v_run.entry_id));
  end if;

  insert into public.payments (user_id, purpose, params, amount)
  values (auth.uid(), p_purpose, p_params, v_amount)
  returning id into v_id;
  return jsonb_build_object('payment_id', v_id, 'amount', v_amount);
end;
$$;
revoke execute on function public.start_payment(text, jsonb) from public, anon;
grant execute on function public.start_payment(text, jsonb) to authenticated;

-- 2. (server) Remember the Razorpay order made for this payment.
create or replace function public.attach_razorpay_order(p_payment_id uuid, p_order_id text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.payments set razorpay_order_id = p_order_id
  where id = p_payment_id and status = 'created' and razorpay_order_id is null;
$$;
revoke execute on function public.attach_razorpay_order(uuid, text) from public, anon, authenticated;
grant execute on function public.attach_razorpay_order(uuid, text) to service_role;

-- 5. (server) The money arrived (checked with Razorpay): book it for real.
-- Safe to call twice (app + webhook): the second call just returns the result.
create or replace function public.fulfil_payment(p_payment_id uuid, p_razorpay_payment_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_p   public.payments%rowtype;
  v_run record;
  v_err text;
begin
  select * into v_p from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found.';
  end if;
  if v_p.status = 'fulfilled' then
    return jsonb_build_object('ok', true, 'result', v_p.result);
  end if;
  if v_p.status = 'refunded' then
    return jsonb_build_object('ok', false, 'error', v_p.error);
  end if;

  update public.payments set razorpay_payment_id = p_razorpay_payment_id, paid_at = now() where id = v_p.id;

  begin
    perform public.act_as(v_p.user_id);
    select * into v_run from public.run_purpose(v_p.purpose, v_p.params);
    if v_run.amount <> v_p.amount then
      raise exception 'The price changed while you were paying.';
    end if;
    update public.payments
    set status = 'fulfilled', result = public.link_payment(v_p.id, v_run.booking_ids, v_run.entry_id)
    where id = v_p.id;
    return jsonb_build_object('ok', true, 'result', (select result from public.payments where id = v_p.id));
  exception when others then
    -- Booking failed after paying (e.g. the last spot went meanwhile): the
    -- booking work is undone above; refund the whole payment.
    v_err := sqlerrm;
  end;

  update public.payments set status = 'refunded', error = v_err where id = v_p.id;
  insert into public.refunds (payment_id, full_amount) values (v_p.id, v_p.amount);
  insert into public.notifications (user_id, kind, title, body, link)
  values (v_p.user_id, 'booking_refund', 'Payment refunded',
          'Your booking couldn''t be completed (' || left(v_err, 120) || '). Rs ' || v_p.amount || ' is being refunded.', '/my-games');
  return jsonb_build_object('ok', false, 'error', v_err);
end;
$$;
revoke execute on function public.fulfil_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.fulfil_payment(uuid, text) to service_role;

-- Unpaid payments older than an hour expire (no money moved).
create or replace function public.expire_payments()
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.payments set status = 'expired'
  where status = 'created' and razorpay_payment_id is null and created_at < now() - interval '1 hour';
$$;
revoke execute on function public.expire_payments() from public, anon, authenticated;
select cron.unschedule('expire-payments') where exists (select 1 from cron.job where jobname = 'expire-payments');
select cron.schedule('expire-payments', '*/30 * * * *', 'select public.expire_payments()');

-- ---------------------------------------------------------------------
-- Refunds
-- ---------------------------------------------------------------------
-- A paid booking / entry was cancelled (by anyone, any reason): queue its
-- refund. The amount (amount - cancel_fee) is read when it's sent, because
-- cancel_booking sets the fee right after the status.
create or replace function public.queue_booking_refund()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and new.payment_id is not null then
    insert into public.refunds (payment_id, booking_id) values (new.payment_id, new.id)
    on conflict (booking_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists bookings_queue_refund on public.bookings;
create trigger bookings_queue_refund after update of status on public.bookings
  for each row execute function public.queue_booking_refund();

create or replace function public.queue_entry_refund()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and new.payment_id is not null then
    insert into public.refunds (payment_id, entry_id) values (new.payment_id, new.id)
    on conflict (entry_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists entries_queue_refund on public.tournament_entries;
create trigger entries_queue_refund after update of status on public.tournament_entries
  for each row execute function public.queue_entry_refund();

-- (server) Take up to 20 refunds to send. Each is taken by one caller only
-- (skip locked), so two runs never refund twice. Stuck ones retry after 10 min.
create or replace function public.claim_refunds()
returns table (refund_id uuid, razorpay_payment_id text, amount int)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
  with picked as (
    select r.id from public.refunds r
    where (r.status = 'pending' or (r.status = 'processing' and r.claimed_at < now() - interval '10 minutes'))
      and r.attempts < 8
    order by r.created_at
    limit 20
    for update skip locked
  ), claimed as (
    update public.refunds r set status = 'processing', claimed_at = now(), attempts = r.attempts + 1
    from picked where r.id = picked.id
    returning r.*
  )
  select c.id, p.razorpay_payment_id,
         coalesce(c.full_amount,
                  (select b.amount - b.cancel_fee from public.bookings b where b.id = c.booking_id),
                  (select e.amount - e.cancel_fee from public.tournament_entries e where e.id = c.entry_id),
                  0)::int
  from claimed c join public.payments p on p.id = c.payment_id;
end;
$$;
revoke execute on function public.claim_refunds() from public, anon, authenticated;
grant execute on function public.claim_refunds() to service_role;

create or replace function public.finish_refund(p_refund_id uuid, p_ok boolean, p_amount int, p_razorpay_refund_id text, p_error text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.refunds
  set status = case when p_ok then 'done' when attempts >= 8 then 'failed' else 'pending' end,
      amount_refunded = case when p_ok then p_amount end,
      razorpay_refund_id = p_razorpay_refund_id,
      error = p_error,
      done_at = case when p_ok then now() end
  where id = p_refund_id;
$$;
revoke execute on function public.finish_refund(uuid, boolean, int, text, text) from public, anon, authenticated;
grant execute on function public.finish_refund(uuid, boolean, int, text, text) to service_role;

-- ---------------------------------------------------------------------
-- No more booking without paying: the app can't call these directly now.
-- (They still run inside start_payment / fulfil_payment.)
-- ---------------------------------------------------------------------
revoke execute on function public.book_slot(uuid, text, int, text, int, int) from public, anon, authenticated;
revoke execute on function public.book_slots(uuid[], int, text, int, int) from public, anon, authenticated;
revoke execute on function public.join_slot(uuid, int) from public, anon, authenticated;
revoke execute on function public.register_tournament(uuid, text, int) from public, anon, authenticated;
revoke execute on function public.lock_huddle(uuid) from public, anon, authenticated;
