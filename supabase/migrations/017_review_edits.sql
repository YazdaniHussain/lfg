-- 017_review_edits.sql  (Step 15, change)
-- Remove one photo or the comment from YOUR review, without deleting the
-- whole review (the stars stay, so the turf's rating doesn't change).
-- Safe to re-run.

-- Takes one photo off your review. The app then deletes the file itself
-- (it's in your own folder, which only you can delete from).
create or replace function public.remove_review_photo(p_review_id uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.reviews
  set photo_paths = array_remove(photo_paths, p_path)
  where id = p_review_id
    and user_id = auth.uid()
    and p_path = any (photo_paths);

  if not found then
    raise exception 'That photo isn''t on your review.';
  end if;
end;
$$;

-- Clears the text of your review (stars and photos stay).
create or replace function public.remove_review_comment(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.reviews
  set body = null
  where id = p_review_id and user_id = auth.uid();

  if not found then
    raise exception 'Review not found.';
  end if;
end;
$$;

revoke execute on function public.remove_review_photo(uuid, text) from public, anon;
grant execute on function public.remove_review_photo(uuid, text) to authenticated;
revoke execute on function public.remove_review_comment(uuid) from public, anon;
grant execute on function public.remove_review_comment(uuid) to authenticated;
