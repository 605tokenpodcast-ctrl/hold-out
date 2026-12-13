-- Review #5: the server refuses an input log that goes backwards.
--
-- Before, a chunk that started earlier than the end of the stored log simply replaced
-- everything from that point on ("a reload from an older save rewinds"). That let a player
-- restore an old save, replay days they had already played with hindsight, and upload a
-- clean log that checked out on the board.
--
-- Now a chunk may still resend entries the server already has (the client always resends
-- the newest one, and a retry after a lost reply resends more), but they must be the same
-- entries. The one exception is the newest stored entry: standing still folds more minutes
-- into a tick, so a 't' entry there may come back with more minutes and nothing else changed.
-- Anything else that differs is a rewind and the whole chunk is refused, and so is a chunk
-- that would leave the log shorter than it already is.
--
-- Same limits and checks as 20261213000006 otherwise. src/net/backend.ts rewindAt() is the
-- same rule for the local test backend.

create or replace function public.record_inputs(p_code text, p_start int, p_data jsonb, p_kit text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  stored int;
  total bigint;
  i int;
  was jsonb;
  now_ jsonb;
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
  -- The log only grows: a chunk that would end before it does comes from an older save.
  if p_start + jsonb_array_length(p_data) < stored then
    raise exception 'Rewind refused: the log already has % inputs', stored;
  end if;
  -- Entries the server already has must come back unchanged (see above).
  -- (Chunks overlap; as in joinChunks, the one that starts latest holds the current entry.)
  for i in p_start .. least(stored, p_start + jsonb_array_length(p_data)) - 1 loop
    select data -> (i - start) into was from run_inputs
      where challenge_code = p_code and user_id = auth.uid() and start <= i and start + jsonb_array_length(data) > i
      order by start desc limit 1;
    now_ := p_data -> (i - p_start);
    if was = now_ then continue; end if;
    if i = stored - 1 and jsonb_typeof(was) = 'array' and jsonb_typeof(now_) = 'array'
       and was ->> 0 = 't' and now_ ->> 0 = 't' and (was - 1) = (now_ - 1)
       and jsonb_typeof(now_ -> 1) = 'number' and (now_ ->> 1)::numeric >= (was ->> 1)::numeric then
      continue;
    end if;
    raise exception 'Rewind refused: input % differs from the log already sent', i;
  end loop;
  -- The kit is fixed once the run starts.
  update players set kit = coalesce(kit, p_kit) where challenge_code = p_code and user_id = auth.uid();
  delete from run_inputs where challenge_code = p_code and user_id = auth.uid() and start >= p_start;
  insert into run_inputs (challenge_code, user_id, start, data) values (p_code, auth.uid(), p_start, p_data);
  select coalesce(sum(octet_length(data::text)), 0) into total
    from run_inputs where challenge_code = p_code and user_id = auth.uid();
  if total > 8000000 then raise exception 'Log too big'; end if;   -- rolls back this chunk
end $$;
revoke all on function public.record_inputs(text, int, jsonb, text[]) from public, anon;
grant execute on function public.record_inputs(text, int, jsonb, text[]) to authenticated;
