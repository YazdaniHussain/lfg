-- 026_tournament_board.sql  (Step 16, change)
-- The registered entries of a tournament, in signup order, for the
-- tournament stickers (the bracket and the number on your team's kit).
-- Shows team names only; solo players as @username, or "Private player"
-- for private accounts. Never real names, gender, email or phone.
-- Safe to re-run.

create or replace function public.get_tournament_board(p_tournament_id uuid)
returns table (entry_no int, label text, is_me boolean)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;
  -- Only tournaments you can see (active turf, or your own).
  if not exists (
    select 1 from public.tournaments t
    join public.turfs tu on tu.id = t.turf_id
    where t.id = p_tournament_id and (tu.status = 'active' or t.owner_id = auth.uid())
  ) then
    return;
  end if;

  return query
  select (row_number() over (order by e.created_at))::int,
         coalesce(e.team_name, case when p.is_public then '@' || p.username else 'Private player' end),
         e.user_id = auth.uid()
  from public.tournament_entries e
  join public.profiles p on p.id = e.user_id
  where e.tournament_id = p_tournament_id and e.status = 'confirmed'
  order by e.created_at;
end;
$$;

revoke execute on function public.get_tournament_board(uuid) from public, anon;
grant execute on function public.get_tournament_board(uuid) to authenticated;
