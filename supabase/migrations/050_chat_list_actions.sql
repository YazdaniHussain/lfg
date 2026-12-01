-- Chat list long-press + blocked accounts.
--   * Mute calls for one chat (just for you): its calls don't ring for you;
--     the caller sees them go unanswered, like a missed call.
--   * Blocked accounts: the chats you blocked, to unblock from one place.

alter table public.chat_prefs add column if not exists calls_muted boolean not null default false;

create or replace function public.set_chat_calls_muted(p_conversation_id uuid, p_muted boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.touch_chat_prefs(p_conversation_id);
  update public.chat_prefs set calls_muted = p_muted where user_id = auth.uid() and conversation_id = p_conversation_id;
end;
$$;
revoke execute on function public.set_chat_calls_muted(uuid, boolean) from public, anon;
grant execute on function public.set_chat_calls_muted(uuid, boolean) to authenticated;

-- People I blocked (one row per blocked chat).
create or replace function public.get_blocked_chats()
returns table (id uuid, other_id uuid, title text, username text, avatar_path text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id, o.other, public.chat_label(c.id, o.other), x.username, x.avatar_path
  from public.conversations c
  cross join lateral (select case when c.user_a = auth.uid() then c.user_b else c.user_a end as other) o
  left join lateral public.chat_person(c.id, o.other) x on true
  where not c.is_group and c.blocked_by = auth.uid() and (c.user_a = auth.uid() or c.user_b = auth.uid())
  order by c.last_message_at desc nulls last;
$$;
revoke execute on function public.get_blocked_chats() from public, anon;
grant execute on function public.get_blocked_chats() to authenticated;
