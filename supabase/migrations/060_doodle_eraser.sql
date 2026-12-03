-- 060: the eraser for chat drawing.
-- The eraser wipes whole lines it touches. Like Clear (059), anyone in the
-- chat may erase any line on the shared layer.
--
-- Run this whole file once in the Supabase SQL Editor.

create or replace function public.delete_doodle_strokes(p_conversation_id uuid, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'This chat isn''t yours.';
  end if;
  if coalesce(cardinality(p_ids), 0) > 300 then
    raise exception 'Too many lines at once.';
  end if;
  delete from public.chat_doodles where conversation_id = p_conversation_id and id = any (p_ids);
end;
$$;

revoke execute on function public.delete_doodle_strokes(uuid, uuid[]) from public, anon;
grant execute on function public.delete_doodle_strokes(uuid, uuid[]) to authenticated;
