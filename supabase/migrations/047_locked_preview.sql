-- Locked chats: no "Locked" label in the chat list. The preview is a neutral
-- "Message", so the real text stays private and nothing shows it's locked.
create or replace function public.chat_list(p_hidden boolean)
returns table (
  id              uuid,
  other_id        uuid,
  other_kind      text,
  title           text,
  avatar_path     text,
  turf_name       text,
  is_request      boolean,
  last_message    text,
  last_message_at timestamptz,
  last_from_me    boolean,
  unread          int,
  blocked_by_me   boolean,
  blocked_me      boolean,
  pinned          boolean,
  archived        boolean,
  favorite        boolean,
  locked          boolean,
  muted           boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with mine as (
    select c.*,
           case when c.user_a = auth.uid() then c.user_b else c.user_a end as other,
           case when c.user_a = auth.uid() then c.a_last_read_at else c.b_last_read_at end as my_read,
           coalesce(case when c.user_a = auth.uid() then c.a_cleared_at else c.b_cleared_at end, '-infinity') as my_cleared,
           exists (select 1 from public.chat_hidden h where h.user_id = auth.uid() and h.conversation_id = c.id) as my_hidden
    from public.conversations c
    where (c.user_a = auth.uid() or c.user_b = auth.uid())
      and c.last_message_at is not null
      and not (c.status = 'declined' and c.created_by <> auth.uid())
  )
  select m.id, m.other, x.kind, public.chat_label(m.id, m.other), x.avatar_path, tf.name,
         m.status = 'request' and m.created_by <> auth.uid(),
         -- a locked chat never shows its last message in the list
         -- a locked chat shows a neutral preview: nothing tells others it's locked
         case when coalesce(p.locked, false) then 'Message' else m.last_message end,
         m.last_message_at, m.last_sender_id = auth.uid(),
         (select count(*)::int from public.messages y
          where y.conversation_id = m.id and y.sender_id <> auth.uid()
            and y.created_at > greatest(m.my_read, m.my_cleared) and y.deleted_at is null
            and (y.disappears_at is null or y.disappears_at > now())),
         m.blocked_by = auth.uid(),
         m.blocked_by is not null and m.blocked_by <> auth.uid(),
         p.pinned_at is not null,
         p.archived_at is not null,
         coalesce(p.favorite, false),
         coalesce(p.locked, false),
         coalesce(p.muted_until > now(), false)
  from mine m
  cross join lateral public.chat_person(m.id, m.other) x
  left join public.chat_prefs p on p.user_id = auth.uid() and p.conversation_id = m.id
  left join public.turfs tf on tf.id = m.turf_id
  where m.last_message_at > m.my_cleared
    and m.my_hidden = p_hidden
  order by (p.pinned_at is not null) desc, p.pinned_at desc, m.last_message_at desc;
$$;
revoke execute on function public.chat_list(boolean) from public, anon, authenticated;
