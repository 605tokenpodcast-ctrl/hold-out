-- Hold Out: deadline clean-up and replay-log limits (GitHub issues #15 and #17).
-- Run once after 20261213000005: SQL Editor > New query > paste > Run. Safe to run more than once.

-- 1. At the deadline everyone still out there is evacuated, even when no winner can be decided
--    (a one-player challenge, or nobody played). Otherwise the same rules as 004.
create or replace function public.claim_win(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  top public.players;
  n_players int;
  n_tops int;
  n_in int;
  top_in boolean;
  reason constant text := 'The challenge week ended. Everyone still out there was evacuated at the deadline.';
begin
  select * into c from challenges where code = p_code for update;      -- one settle at a time
  if not found then return false; end if;
  if not exists (select 1 from players where challenge_code = p_code and user_id = auth.uid()) then return false; end if;
  if exists (select 1 from players where challenge_code = p_code and status = 'won') then
    if now() >= c.ends_at then                                          -- tidy up anyone left after a settle
      update players set status = 'evac', exit_reason = reason, updated_at = now() where challenge_code = p_code and status = 'in';
    end if;
    return exists (select 1 from players where challenge_code = p_code and user_id = auth.uid() and status = 'won');
  end if;
  if now() < c.starts_at then return false; end if;
  select count(*) into n_players from players where challenge_code = p_code;
  select * into top from players where challenge_code = p_code order by survived_min desc, weight_lost asc limit 1;
  if n_players < 2 or top.survived_min <= 0 then                       -- no winner possible
    if now() >= c.ends_at then
      update players set status = 'evac', exit_reason = reason, updated_at = now() where challenge_code = p_code and status = 'in';
    end if;
    return false;
  end if;
  select count(*) into n_tops from players where challenge_code = p_code and survived_min = top.survived_min and weight_lost = top.weight_lost;
  if now() < c.ends_at then
    select count(*), coalesce(bool_or(user_id = top.user_id), false) into n_in, top_in from players where challenge_code = p_code and status = 'in';
    if not (n_in = 0 or (n_in = 1 and n_tops = 1 and top_in)) then return false; end if;
  else
    update players set status = 'evac', exit_reason = reason, updated_at = now()
      where challenge_code = p_code and status = 'in'
        and not (survived_min = top.survived_min and weight_lost = top.weight_lost);
  end if;
  update players set status = 'won', updated_at = now()
    where challenge_code = p_code and survived_min = top.survived_min and weight_lost = top.weight_lost;
  return exists (select 1 from players where challenge_code = p_code and user_id = auth.uid() and status = 'won');
end $$;
revoke all on function public.claim_win(text) from public, anon;
grant execute on function public.claim_win(text) to authenticated;

-- 2. Replay logs (issue #17): the kit must be one the game allows (10 different items), chunks
--    must join onto what's already stored with no gaps, and one player's log has a size cap.
create or replace function public.record_inputs(p_code text, p_start int, p_data jsonb, p_kit text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  stored int;
  total bigint;
begin
  if not exists (select 1 from players where challenge_code = p_code and user_id = auth.uid()) then
    raise exception 'You are not in this challenge';
  end if;
  if p_start < 0 or p_start > 500000 then raise exception 'Bad start'; end if;
  if jsonb_typeof(p_data) <> 'array' or jsonb_array_length(p_data) > 20000 or octet_length(p_data::text) > 1000000 then
    raise exception 'Bad chunk';
  end if;
  if p_kit is null or cardinality(p_kit) <> 10 or (select count(distinct k) from unnest(p_kit) k) <> 10 then
    raise exception 'Bad kit';
  end if;
  select coalesce(max(start + jsonb_array_length(data)), 0) into stored
    from run_inputs where challenge_code = p_code and user_id = auth.uid();
  if p_start > stored then raise exception 'Gap in the log'; end if;
  -- The kit is fixed once the run starts.
  update players set kit = coalesce(kit, p_kit) where challenge_code = p_code and user_id = auth.uid();
  -- A reload from an older save rewinds: drop everything from this point on, then store the chunk.
  delete from run_inputs where challenge_code = p_code and user_id = auth.uid() and start >= p_start;
  insert into run_inputs (challenge_code, user_id, start, data) values (p_code, auth.uid(), p_start, p_data);
  select coalesce(sum(octet_length(data::text)), 0) into total
    from run_inputs where challenge_code = p_code and user_id = auth.uid();
  if total > 8000000 then raise exception 'Log too big'; end if;   -- rolls back this chunk
end $$;
revoke all on function public.record_inputs(text, int, jsonb, text[]) from public, anon;
grant execute on function public.record_inputs(text, int, jsonb, text[]) to authenticated;
