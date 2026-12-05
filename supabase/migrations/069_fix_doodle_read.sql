-- 069: fix reading live chat drawings.
-- 059's read rule called public.is_member(), which logged-in users may not run
-- (it is internal), so every read of chat_doodles failed with "permission denied":
-- drawings never loaded and the other person never saw them live (Realtime uses
-- the same rule). Use public.in_chat(), the helper the other chat tables use:
-- true only for members of that chat. Re-runnable.

drop policy if exists "chat_doodles: members read" on public.chat_doodles;
create policy "chat_doodles: members read" on public.chat_doodles
  for select to authenticated
  using (public.in_chat(conversation_id));
