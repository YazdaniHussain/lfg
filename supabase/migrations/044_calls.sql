-- Calls: in-app voice and video calls in any accepted chat, like Instagram.
-- No phone numbers anywhere: the phones talk over WebRTC and only these
-- tables tell them how to find each other ("signalling").
--
--   calls         one row per call: who, voice/video, ringing -> accepted ->
--                 ended (or declined / missed). Both people can read it.
--   call_signals  the WebRTC handshake (offer, answer, network candidates)
--                 for one call. Deleted as soon as the call ends, because
--                 it contains network addresses.
--
-- Everything is written through checked functions; the app can only read.
-- A call ends with a small line in the chat: "📞 Voice call · 4 min" or
-- "📞 Missed video call".

create table if not exists public.calls (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  caller_id       uuid not null references auth.users (id) on delete cascade,
  callee_id       uuid not null references auth.users (id) on delete cascade,
  kind            text not null check (kind in ('voice', 'video')),
  status          text not null default 'ringing' check (status in ('ringing', 'accepted', 'declined', 'missed', 'ended')),
  created_at      timestamptz not null default now(),
  answered_at     timestamptz,
  ended_at        timestamptz
);
create index if not exists calls_callee_idx on public.calls (callee_id, created_at desc);
create index if not exists calls_caller_idx on public.calls (caller_id, created_at desc);

create table if not exists public.call_signals (
  id         bigint generated always as identity primary key,
  call_id    uuid not null references public.calls (id) on delete cascade,
  from_user  uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('offer', 'answer', 'ice')),
  payload    jsonb not null check (pg_column_size(payload) < 20000),
  created_at timestamptz not null default now()
);
create index if not exists call_signals_call_idx on public.call_signals (call_id, id);

alter table public.calls enable row level security;
alter table public.call_signals enable row level security;

drop policy if exists "calls: read own" on public.calls;
create policy "calls: read own" on public.calls
  for select to authenticated
  using (caller_id = (select auth.uid()) or callee_id = (select auth.uid()));

-- Signals: only the two people in that call, and only the OTHER person's.
drop policy if exists "call_signals: read the other side" on public.call_signals;
create policy "call_signals: read the other side" on public.call_signals
  for select to authenticated
  using (
    from_user <> (select auth.uid())
    and exists (
      select 1 from public.calls c
      where c.id = call_id and (c.caller_id = (select auth.uid()) or c.callee_id = (select auth.uid()))
    )
  );

grant select on public.calls, public.call_signals to authenticated;

-- Live: incoming calls, answers and hang-ups arrive instantly.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'calls') then
    alter publication supabase_realtime add table public.calls;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'call_signals') then
    alter publication supabase_realtime add table public.call_signals;
  end if;
end $$;

-- A call is "live" while ringing (max 1 minute) or accepted (max 4 hours);
-- older rows are leftovers from an app that was closed mid-call.
create or replace function public.call_is_live(p_call public.calls)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select (p_call.status = 'ringing' and p_call.created_at > now() - interval '1 minute')
      or (p_call.status = 'accepted' and p_call.answered_at > now() - interval '4 hours');
$$;

-- Start a call from a chat. Only in accepted, unblocked chats, and not while
-- either person is already in a call.
create or replace function public.start_call(p_conversation_id uuid, p_kind text)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c     public.conversations%rowtype;
  v_other uuid;
  v_call  public.calls;
begin
  if p_kind not in ('voice', 'video') then
    raise exception 'Pick a voice or video call.';
  end if;
  select * into v_c from public.conversations
  where id = p_conversation_id and (user_a = auth.uid() or user_b = auth.uid())
  for update;
  if not found then
    raise exception 'Chat not found.';
  end if;
  if v_c.blocked_by is not null then
    raise exception 'You can''t call in a blocked chat.';
  end if;
  if v_c.status <> 'active' then
    raise exception 'You can call once they accept your message request.';
  end if;
  v_other := case when v_c.user_a = auth.uid() then v_c.user_b else v_c.user_a end;

  if exists (
    select 1 from public.calls c
    where (c.caller_id in (auth.uid(), v_other) or c.callee_id in (auth.uid(), v_other))
      and public.call_is_live(c)
  ) then
    raise exception 'One of you is already in a call. Try again in a minute.';
  end if;

  insert into public.calls (conversation_id, caller_id, callee_id, kind)
  values (v_c.id, auth.uid(), v_other, p_kind)
  returning * into v_call;
  return v_call;
end;
$$;
revoke execute on function public.start_call(uuid, text) from public, anon;
grant execute on function public.start_call(uuid, text) to authenticated;

-- The person being called answers (true) or declines (false).
create or replace function public.answer_call(p_call_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls%rowtype;
begin
  select * into v_call from public.calls where id = p_call_id and callee_id = auth.uid() for update;
  if not found then
    raise exception 'Call not found.';
  end if;
  if not public.call_is_live(v_call) or v_call.status <> 'ringing' then
    raise exception 'This call has already ended.';
  end if;
  if p_accept then
    update public.calls set status = 'accepted', answered_at = now() where id = p_call_id;
  else
    perform public.finish_call(p_call_id, 'declined');
  end if;
end;
$$;
revoke execute on function public.answer_call(uuid, boolean) from public, anon;
grant execute on function public.answer_call(uuid, boolean) to authenticated;

-- Hang up (either person). Ringing calls nobody answered become "missed".
create or replace function public.end_call(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls%rowtype;
begin
  select * into v_call from public.calls
  where id = p_call_id and (caller_id = auth.uid() or callee_id = auth.uid())
  for update;
  if not found then
    raise exception 'Call not found.';
  end if;
  if v_call.status in ('declined', 'missed', 'ended') then
    return; -- already over (the other side hung up first)
  end if;
  perform public.finish_call(p_call_id, case when v_call.status = 'ringing' then 'missed' else 'ended' end);
end;
$$;
revoke execute on function public.end_call(uuid) from public, anon;
grant execute on function public.end_call(uuid) to authenticated;

-- (internal) Close a call: set its final status, delete its handshake data
-- and post the call line in the chat.
create or replace function public.finish_call(p_call_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls%rowtype;
  v_mins int;
  v_line text;
  v_at   timestamptz := now();
begin
  update public.calls set status = p_status, ended_at = v_at where id = p_call_id returning * into v_call;
  delete from public.call_signals where call_id = p_call_id;

  if p_status = 'ended' and v_call.answered_at is not null then
    v_mins := greatest(1, ceil(extract(epoch from (v_at - v_call.answered_at)) / 60)::int);
    v_line := '📞 ' || initcap(v_call.kind) || ' call · ' || v_mins || ' min';
  else
    v_line := '📞 Missed ' || v_call.kind || ' call';
  end if;

  -- the line comes from the caller, like a normal message
  insert into public.messages (conversation_id, sender_id, kind, body, created_at)
  values (v_call.conversation_id, v_call.caller_id, 'event', v_line, v_at);
  update public.conversations
  set last_message_at = v_at, last_message = v_line, last_sender_id = v_call.caller_id
  where id = v_call.conversation_id;
end;
$$;
revoke execute on function public.finish_call(uuid, text) from public, anon, authenticated;

-- Send one handshake message to the other phone.
create or replace function public.send_call_signal(p_call_id uuid, p_kind text, p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls%rowtype;
begin
  select * into v_call from public.calls
  where id = p_call_id and (caller_id = auth.uid() or callee_id = auth.uid());
  if not found or not public.call_is_live(v_call) then
    raise exception 'This call has ended.';
  end if;
  insert into public.call_signals (call_id, from_user, kind, payload) values (p_call_id, auth.uid(), p_kind, p_payload);
end;
$$;
revoke execute on function public.send_call_signal(uuid, text, jsonb) from public, anon;
grant execute on function public.send_call_signal(uuid, text, jsonb) to authenticated;

-- Turf page "Call owner": opens (or reuses) the official turf chat and
-- starts a voice call in it. Owner and player never see each other's number.
create or replace function public.call_turf_owner(p_turf_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv uuid := public.open_turf_chat(p_turf_id);
begin
  -- A turf chat is official: the player may call without waiting for the
  -- owner to accept a message request.
  update public.conversations set status = 'active' where id = v_conv and status = 'request';
  return public.start_call(v_conv, 'voice');
end;
$$;
revoke execute on function public.call_turf_owner(uuid) from public, anon;
grant execute on function public.call_turf_owner(uuid) to authenticated;
