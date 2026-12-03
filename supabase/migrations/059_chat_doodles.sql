-- 059: live drawing over a chat (like Instagram's draw-in-chat).
--
--  * Everyone in the chat can draw on a shared layer that lies over the
--    messages. Each stroke is one row; while you draw, the app saves the
--    stroke every ~0.25 s, so the other person sees it grow live (Realtime).
--  * Points are stored in a 1000 x 1000 box over the chat window, so it
--    lands in the same place on any phone size.
--  * Undo = delete your last stroke; Clear = wipe the whole layer (anyone
--    in the chat, like a shared whiteboard). Doodles also fade away on their
--    own after 24 hours (cron).
--  * Reading needs chat membership (RLS + Realtime); writing goes through the
--    functions below (blocked chats can't draw).
--
-- Run this whole file once in the Supabase SQL Editor.

create table if not exists public.chat_doodles (
  id              uuid primary key,  -- made by the app, so it can keep saving the same stroke
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  stroke          jsonb not null check (pg_column_size(stroke) < 60000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists chat_doodles_chat_idx on public.chat_doodles (conversation_id, created_at);

alter table public.chat_doodles enable row level security;
revoke all on public.chat_doodles from anon, authenticated;
grant select on public.chat_doodles to authenticated;
drop policy if exists "chat_doodles: members read" on public.chat_doodles;
create policy "chat_doodles: members read" on public.chat_doodles
  for select to authenticated
  using (public.is_member(conversation_id, (select auth.uid())));

-- Live updates for the chat screen.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_doodles') then
    alter publication supabase_realtime add table public.chat_doodles;
  end if;
end;
$$;

-- Save (or keep growing) one of my strokes.
create or replace function public.save_doodle_stroke(p_id uuid, p_conversation_id uuid, p_stroke jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c public.conversations%rowtype;
begin
  select * into v_c from public.conversations where id = p_conversation_id;
  if not found or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'This chat isn''t yours.';
  end if;
  if v_c.blocked_by is not null then
    raise exception 'You can''t draw in this chat.';
  end if;
  if jsonb_typeof(p_stroke -> 'points') <> 'array' or jsonb_array_length(p_stroke -> 'points') > 3000 then
    raise exception 'That stroke is too long.';
  end if;
  if not exists (select 1 from public.chat_doodles where id = p_id)
     and (select count(*) from public.chat_doodles where conversation_id = p_conversation_id) >= 300 then
    raise exception 'The drawing is full. Clear it to draw more.';
  end if;
  insert into public.chat_doodles (id, conversation_id, user_id, stroke)
  values (p_id, p_conversation_id, auth.uid(), p_stroke)
  on conflict (id) do update set stroke = excluded.stroke, updated_at = now()
  where chat_doodles.user_id = auth.uid(); -- only my own stroke
end;
$$;

-- Undo: my last stroke.
create or replace function public.undo_doodle(p_conversation_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.chat_doodles
  where id = (select id from public.chat_doodles
              where conversation_id = p_conversation_id and user_id = auth.uid()
              order by created_at desc limit 1);
$$;

-- Clear: the whole layer (anyone in the chat).
create or replace function public.clear_doodles(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'This chat isn''t yours.';
  end if;
  delete from public.chat_doodles where conversation_id = p_conversation_id;
end;
$$;

-- Old doodles fade away after a day.
create or replace function public.purge_old_doodles()
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.chat_doodles where created_at < now() - interval '24 hours';
$$;
revoke execute on function public.purge_old_doodles() from public, anon, authenticated;
select cron.unschedule('purge-old-doodles') where exists (select 1 from cron.job where jobname = 'purge-old-doodles');
select cron.schedule('purge-old-doodles', '17 * * * *', 'select public.purge_old_doodles()');

do $$
declare
  f text;
begin
  foreach f in array array['save_doodle_stroke(uuid, uuid, jsonb)', 'undo_doodle(uuid)', 'clear_doodles(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
