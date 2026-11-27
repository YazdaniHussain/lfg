-- 019_edit_turf.sql  (Step 15b, change)
-- Owners can change their turf's prices, max players and photos any time.
-- Same checks as listing (submit_turf, 008) plus the fair-price rule (018,
-- enforced by its trigger). Bookings already made keep the price they paid;
-- new bookings use the new prices. Safe to re-run.

create or replace function public.update_turf_details(
  p_turf_id          uuid,
  p_max_players      int,
  p_price_per_person int,
  p_price_per_hour   int,
  p_photo_paths      text[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_path text;
begin
  if auth.uid() is null then
    raise exception 'Please log in.';
  end if;

  -- Only the owner of this turf. (Lock the row so two saves can't mix.)
  perform 1 from public.turfs where id = p_turf_id and owner_id = auth.uid() for update;
  if not found then
    raise exception 'This is not your turf.';
  end if;

  if p_max_players is null or p_max_players not between 2 and 30 then
    raise exception 'Max players must be between 2 and 30.';
  end if;
  if p_price_per_person is null or p_price_per_person not between 1 and 5000 then
    raise exception 'Price per person must be between Rs 1 and Rs 5,000.';
  end if;
  if p_price_per_hour is null or p_price_per_hour not between 1 and 50000 then
    raise exception 'Price per hour must be between Rs 1 and Rs 50,000.';
  end if;

  -- 1 to 3 photos, each a real file in YOUR turfs folder of the media bucket.
  if p_photo_paths is null or cardinality(p_photo_paths) not between 1 and 3 then
    raise exception 'Keep 1 to 3 photos of the turf.';
  end if;
  foreach v_path in array p_photo_paths loop
    if v_path !~ ('^' || auth.uid()::text || '/turfs/[0-9a-f-]{36}\.(jpg|png|webp)$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = v_path) then
      raise exception 'A photo upload didn''t finish. Please add it again.';
    end if;
  end loop;

  -- The fair-price trigger (018) refuses prices where a full individual game
  -- earns less than the whole-turf price.
  update public.turfs
  set max_players      = p_max_players,
      price_per_person = p_price_per_person,
      price_per_hour   = p_price_per_hour,
      photo_paths      = p_photo_paths
  where id = p_turf_id;
end;
$$;

revoke execute on function public.update_turf_details(uuid, int, int, int, text[]) from public, anon;
grant execute on function public.update_turf_details(uuid, int, int, int, text[]) to authenticated;
