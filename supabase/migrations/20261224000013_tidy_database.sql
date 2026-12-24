-- A clean-up of the online database: what a check of all the code turned up (Dec 24). No table is rewritten and no row is changed, and it can
-- be run more than once. Tested on a copy (PGlite, all 12 earlier migrations) with whole challenges played over it, and part 4 also on
-- Postgres 16 with two connections at once.

-- 1. The security warning. events_set_name() is a trigger function: called directly, by anyone, it only
--    answers "trigger functions can only be called as triggers", so nothing could be done with it. Taking the
--    right to call it away silences the warning; the trigger keeps working, since that right is only looked at
--    when a trigger is made.
revoke execute on function public.events_set_name() from public, anon, authenticated;

-- 2. The performance warning on eight policies: auth.uid() was worked out again for every row looked at.
--    Inside "(select ...)" it is worked out once for each query. Who may see and do what stays exactly the same.
alter policy "create challenges" on public.challenges with check (host_id = (select auth.uid()));
alter policy "own save read" on public.player_saves using (user_id = (select auth.uid()));
alter policy "own save insert" on public.player_saves with check (user_id = (select auth.uid()));
alter policy "own save update" on public.player_saves using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "post own events" on public.events with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.players p where p.challenge_code = events.challenge_code and p.user_id = (select auth.uid()))
);
alter policy "read events" on public.events using (
  kind <> 'day'
  or user_id = (select auth.uid())
  or exists (
    select 1 from public.players p
    where p.challenge_code = events.challenge_code and p.user_id = (select auth.uid()) and p.status <> 'in'
  )
);
alter policy "read inputs" on public.run_inputs using (
  user_id = (select auth.uid())
  or exists (select 1 from public.players p where p.challenge_code = run_inputs.challenge_code and p.user_id = run_inputs.user_id and p.status <> 'in')
);
-- (The eighth, "join", is in part 5.)

-- 3. The missing index. Every board asks for the newest events of one challenge; without this the database reads
--    the events of all challenges to find them, and reads them all again when a challenge is deleted.
create index if not exists events_challenge_code_id_idx on public.events (challenge_code, id);

-- 4. Two uploads of one run at the same moment (the page is hidden while the regular one is on its way) could both
--    look at the stored log before either had added to it, and the one that finished last then left the shorter log:
--    every upload after that was refused with "Gap in the log", and the finished run didn't check out.
--    Now the second waits for the first. The same as 20261216000012 except for the two places marked "new".
create or replace function public.record_inputs(p_code text, p_start int, p_data jsonb, p_kit text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  stored int;
  total bigint;
  i int;
  was jsonb;
  now_ jsonb;
  want int;
begin
  -- new: one upload of a run at a time. This holds the player's row until this one is done.
  perform 1 from players where challenge_code = p_code and user_id = auth.uid() for no key update;
  if not found then
    raise exception 'You are not in this challenge';
  end if;
  if p_start < 0 or p_start > 500000 then raise exception 'Bad start'; end if;
  if jsonb_typeof(p_data) <> 'array' or jsonb_array_length(p_data) > 20000 or octet_length(p_data::text) > 1000000 then
    raise exception 'Bad chunk';
  end if;
  -- A light-pack challenge carries 7 kit items; every other challenge 10.
  select coalesce(max(case when twist = 'light' then 7 else 10 end), 10) into want from challenges where code = p_code;
  if p_kit is null or cardinality(p_kit) <> want or (select count(distinct k) from unnest(p_kit) k) <> want then
    raise exception 'Bad kit';
  end if;
  select coalesce(max(start + jsonb_array_length(data)), 0) into stored
    from run_inputs where challenge_code = p_code and user_id = auth.uid();
  if p_start > stored then raise exception 'Gap in the log'; end if;
  -- The log only grows: a chunk that would end before it does comes from an older save.
  if p_start + jsonb_array_length(p_data) < stored then
    raise exception 'Rewind refused: the log already has % inputs', stored;
  end if;
  -- Entries the server already has must come back unchanged (see 20261213000008).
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
  -- new: "and kit is null". Writing the same kit again told every open board of the challenge that something had changed.
  update players set kit = p_kit where challenge_code = p_code and user_id = auth.uid() and kit is null;
  delete from run_inputs where challenge_code = p_code and user_id = auth.uid() and start >= p_start;
  insert into run_inputs (challenge_code, user_id, start, data) values (p_code, auth.uid(), p_start, p_data);
  select coalesce(sum(octet_length(data::text)), 0) into total
    from run_inputs where challenge_code = p_code and user_id = auth.uid();
  if total > 8000000 then raise exception 'Log too big'; end if;   -- rolls back this chunk
end $$;
revoke all on function public.record_inputs(text, int, jsonb, text[]) from public, anon;
grant execute on function public.record_inputs(text, int, jsonb, text[]) to authenticated;

-- 5. Joining. Someone calling the server directly could join with any drop point number (it is part of a run's
--    dice, so they could try numbers at home until one was lucky), with a kit or an exit reason already filled in,
--    under a name of any length, or join a challenge that is already over, which puts them on its final board.
--    The game itself never does any of these. Twelve drop points also mean twelve players at most, even when two join at once.
alter policy "join" on public.players with check (
  user_id = (select auth.uid()) and status = 'in' and survived_min = 0 and fish = 0 and weight_lost = 0 and save is null
  and kit is null and exit_reason is null
  and slot between 0 and 11
  and char_length(display_name) between 1 and 40
  and exists (select 1 from public.challenges c where c.code = players.challenge_code and now() < c.ends_at)
  and (select count(*) from public.players p where p.challenge_code = players.challenge_code) < 12
);
