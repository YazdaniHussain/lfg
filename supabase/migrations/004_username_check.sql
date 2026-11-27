-- 004_username_check.sql
-- Lets the sign-up form check "is this username free?" while typing.
-- profiles is private (RLS: read your own row only), so the app can't just
-- search it. This function runs with the owner's rights but only ever
-- returns true/false, never any profile data. Safe to re-run.

create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select lower(p_username) ~ '^[a-z0-9_]{3,20}$'
     and not exists (
       select 1 from public.profiles where username = lower(p_username)
     );
$$;

revoke execute on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;
