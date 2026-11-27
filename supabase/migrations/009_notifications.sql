-- 009_notifications.sql  (Step 9)
-- In-app notifications: a table, a notify() helper, triggers for the events
-- that exist so far, and Realtime so new ones appear instantly. Safe to re-run.

-- =====================================================================
-- 1. TABLE + SECURITY
-- =====================================================================
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null,          -- e.g. 'slot_joined', 'turf_live'
  title      text not null,
  body       text not null,
  link       text,                   -- screen to open, e.g. '/owner-turf/<id>'
  read_at    timestamptz,            -- null = unread
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

-- Users read their own, and may only change read_at (mark as read).
-- Nobody inserts from the app: only notify() below does.
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

drop policy if exists "notifications: read own" on public.notifications;
create policy "notifications: read own" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "notifications: mark own read" on public.notifications;
create policy "notifications: mark own read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- =====================================================================
-- 2. NOTIFY(): the one helper every function and trigger uses
-- =====================================================================
create or replace function public.notify(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_link text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    return; -- e.g. a demo turf with no owner
  end if;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, p_kind, p_title, p_body, p_link);
end;
$$;

-- Internal only: the app can't create notifications for other people.
revoke execute on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

-- "Sat 28 Nov, 7 PM" in IST, for messages.
create or replace function public.ist_label(p_time timestamptz)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select to_char(p_time at time zone 'Asia/Kolkata', 'Dy DD Mon, FMHH12 AM');
$$;

-- =====================================================================
-- 3. TRIGGERS ON BOOKINGS: "someone joined your game", "new booking"
-- =====================================================================
create or replace function public.on_booking_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot     record;
  v_username text;
  v_players  text := new.spots || case when new.spots = 1 then ' player' else ' players' end;
begin
  select s.id, s.starts_at, s.host_id, s.mode, t.id as turf_id, t.name as turf_name, t.owner_id
  into v_slot
  from public.slots s
  join public.turfs t on t.id = s.turf_id
  where s.id = new.slot_id;

  select username into v_username from public.profiles where id = new.user_id;

  -- The game's host hears when someone joins.
  if new.role = 'joiner' and v_slot.host_id is not null and v_slot.host_id <> new.user_id then
    perform public.notify(
      v_slot.host_id,
      'slot_joined',
      'Someone joined your game',
      '@' || coalesce(v_username, 'player') || ' joined ' || v_slot.turf_name || ', '
        || public.ist_label(v_slot.starts_at) || ' (' || v_players || ').',
      '/join/' || v_slot.id
    );
  end if;

  -- The turf's owner hears about every booking (demo turfs have no owner).
  perform public.notify(
    v_slot.owner_id,
    'new_booking',
    'New booking at ' || v_slot.turf_name,
    case when new.role = 'host' and v_slot.mode = 'group' then 'Whole turf' else v_players end
      || ' · ' || public.ist_label(v_slot.starts_at)
      || ' · ' || case when new.amount = 0 then 'free' else 'Rs ' || new.amount end
      || ' · code ' || new.code,
    '/bookings'
  );

  return new;
end;
$$;

drop trigger if exists booking_created_notify on public.bookings;
create trigger booking_created_notify
  after insert on public.bookings
  for each row execute function public.on_booking_created();

-- =====================================================================
-- 4. TRIGGERS ON TURFS: "your turf is live", "your turf was hidden"
-- =====================================================================
create or replace function public.on_turf_changed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and new.status = 'active' then
    perform public.notify(
      new.owner_id, 'turf_live', 'Your turf is live',
      new.name || ' passed every check. Players can book it now.',
      '/owner-turf/' || new.id
    );
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'hidden' then
    perform public.notify(
      new.owner_id, 'turf_hidden', 'Your turf was hidden',
      new.name || ': ' || coalesce(new.hidden_reason, 'hidden'),
      '/owner-turf/' || new.id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists turf_changed_notify on public.turfs;
create trigger turf_changed_notify
  after insert or update of status on public.turfs
  for each row execute function public.on_turf_changed();

revoke execute on function public.on_booking_created() from public, anon, authenticated;
revoke execute on function public.on_turf_changed() from public, anon, authenticated;

-- =====================================================================
-- 5. REALTIME: push new notifications to the app instantly
-- =====================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
