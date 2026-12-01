-- Poll options (like "Allow several answers"):
--   * Hide who voted: everyone sees how many picked each option, never who.
--     The names aren't even sent to the app.
--   * Hide results until you vote: counts stay hidden until you've voted
--     (the person who made the poll always sees them).

alter table public.polls add column if not exists anonymous boolean not null default false;
alter table public.polls add column if not exists hide_results boolean not null default false;

-- create_poll gets two more choices (the old 4-input version is replaced).
drop function if exists public.create_poll(uuid, text, text[], boolean);
create function public.create_poll(
  p_conversation_id uuid,
  p_question        text,
  p_options         text[],
  p_multiple        boolean,
  p_anonymous       boolean default false,
  p_hide_results    boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_c       public.conversations%rowtype;
  v_options text[];
  v_poll    uuid;
  v_q       text := btrim(coalesce(p_question, ''));
  v_at      timestamptz := now();
begin
  select * into v_c from public.conversations where id = p_conversation_id for update;
  if not found or not public.is_member(p_conversation_id, auth.uid()) then
    raise exception 'Chat not found.';
  end if;
  if v_c.blocked_by is not null then
    raise exception 'You can''t message this account.';
  end if;
  if v_c.is_group and v_c.only_admins_message and not public.is_group_admin(v_c.id, auth.uid()) then
    raise exception 'Only admins can send messages in this group.';
  end if;
  select array_agg(btrim(o)) into v_options from unnest(p_options) o where btrim(o) <> '';
  if char_length(v_q) not between 1 and 200 then
    raise exception 'Write a question (up to 200 characters).';
  end if;
  if coalesce(array_length(v_options, 1), 0) not between 2 and 12 then
    raise exception 'A poll needs 2 to 12 options.';
  end if;
  if exists (select 1 from unnest(v_options) o where char_length(o) > 100) then
    raise exception 'Each option can be up to 100 characters.';
  end if;

  insert into public.polls (conversation_id, created_by, question, options, multiple, anonymous, hide_results)
  values (v_c.id, auth.uid(), v_q, v_options, coalesce(p_multiple, false), coalesce(p_anonymous, false), coalesce(p_hide_results, false))
  returning id into v_poll;
  insert into public.messages (conversation_id, sender_id, kind, poll_id, created_at)
  values (v_c.id, auth.uid(), 'poll', v_poll, v_at);
  update public.conversations
  set last_message_at = v_at, last_message = left('📊 ' || v_q, 120), last_sender_id = auth.uid(),
      a_last_read_at = case when user_a = auth.uid() then v_at else a_last_read_at end,
      b_last_read_at = case when user_b = auth.uid() then v_at else b_last_read_at end,
      status = case when status <> 'active' and auth.uid() <> created_by then 'active' else status end
  where id = v_c.id;
  update public.conversation_members set last_read_at = v_at where conversation_id = v_c.id and user_id = auth.uid();
  return v_poll;
end;
$$;
revoke execute on function public.create_poll(uuid, text, text[], boolean, boolean, boolean) from public, anon;
grant execute on function public.create_poll(uuid, text, text[], boolean, boolean, boolean) to authenticated;

-- Results follow the poll's choices. Hidden counts come back as null.
create or replace function public.get_poll(p_poll_id uuid)
returns json
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with p as (
    select pl.*,
           exists (select 1 from public.poll_votes v where v.poll_id = pl.id and v.user_id = auth.uid()) as i_voted
    from public.polls pl
    where pl.id = p_poll_id and public.is_member(pl.conversation_id, auth.uid())
  )
  select json_build_object(
    'id', p.id,
    'question', p.question,
    'multiple', p.multiple,
    'anonymous', p.anonymous,
    'hide_results', p.hide_results,
    -- can I see the counts yet?
    'results_visible', not p.hide_results or p.i_voted or p.created_by = auth.uid(),
    'voters', case when not p.hide_results or p.i_voted or p.created_by = auth.uid()
                   then (select count(distinct v.user_id) from public.poll_votes v where v.poll_id = p.id) end,
    'options', (
      select json_agg(json_build_object(
        'text', o.opt,
        'count', case when not p.hide_results or p.i_voted or p.created_by = auth.uid()
                      then (select count(*) from public.poll_votes v where v.poll_id = p.id and v.option_no = o.no - 1) end,
        'mine', exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.option_no = o.no - 1 and v.user_id = auth.uid()),
        -- names only for polls that show who voted (and only once results are visible)
        'who', case when not p.anonymous and (not p.hide_results or p.i_voted or p.created_by = auth.uid())
                    then (select coalesce(json_agg(public.chat_label(p.conversation_id, v.user_id)), '[]'::json)
                          from public.poll_votes v where v.poll_id = p.id and v.option_no = o.no - 1)
                    else '[]'::json end
      ) order by o.no)
      from unnest(p.options) with ordinality as o(opt, no)
    )
  )
  from p;
$$;
