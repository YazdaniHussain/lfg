-- FIX: opening private files (chat photos / files, story photos, drafts)
-- failed with "permission denied for table chat_media_trash".
--
-- 046 wrote the chat-media read rule with a direct look into
-- chat_media_trash, a table logged-in users may not read. Postgres checks
-- table permissions for every rule it evaluates on storage.objects, so EVERY
-- private file read failed, in every bucket. The check now lives in a
-- SECURITY DEFINER function (which may read that table) and the rule only
-- calls the function.

create or replace function public.chat_file_blocked(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
           select 1 from public.messages m
           where m.media_path = p_name
             and ((m.kind = 'snap' and m.expires_at <= now()) or m.disappears_at <= now())
         )
      or exists (select 1 from public.chat_media_trash t where t.path = p_name);
$$;
revoke execute on function public.chat_file_blocked(text) from public, anon;
grant execute on function public.chat_file_blocked(text) to authenticated;

drop policy if exists "chat-media: members read" on storage.objects;
create policy "chat-media: members read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-media'
    and public.is_chat_member((storage.foldername(name))[1])
    and not public.chat_file_blocked(name)
  );
