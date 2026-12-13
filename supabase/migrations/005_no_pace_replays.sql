-- Hold Out: no daily pace limit, spectator day summaries, and run replays (Dec 13).
-- Run once in Supabase after 004: SQL Editor > New query > paste > Run. Safe to run more than once.

-- 1. No pace limit (owner, Dec 12): a whole run may be played on the first real day.
--    Only a sanity cap of 120 in-game days remains.
create or replace function public.report_progress(
  p_code text, p_status text, p_exit_reason text, p_survived_min int, p_weight_lost numeric, p_fish int
) returns void language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  p public.players;
begin
  select * into c from challenges where code = p_code;
  if not found then raise exception 'No such challenge'; end if;
  select * into p from players where challenge_code = p_code and user_id = auth.uid() for update;
  if not found then raise exception 'You are not in this challenge'; end if;
  if p.status <> 'in' then return; end if;                       -- exits are final
  if p_status not in ('in', 'medical', 'evac') then raise exception 'Bad status'; end if;
  if now() < c.starts_at then return; end if;                     -- nothing counts before the start
  if now() >= c.ends_at then return; end if;                      -- or after the deadline
  update players set
    status = p_status,
    exit_reason = case when p_status = 'in' then null else left(p_exit_reason, 300) end,
    survived_min = greatest(p.survived_min, least(greatest(p_survived_min, 0), 120 * 1440)),
    weight_lost = least(greatest(p_weight_lost, 0), 200),
    fish = greatest(p.fish, least(greatest(p_fish, 0), 10000)),
    updated_at = now()
  where challenge_code = p_code and user_id = auth.uid();
end $$;
revoke all on function public.report_progress(text, text, text, int, numeric, int) from public, anon;
grant execute on function public.report_progress(text, text, text, int, numeric, int) to authenticated;
alter table public.challenges alter column pace_limit set default 0;

-- 2. Day summaries for people watching after they're out.
alter table public.events drop constraint if exists events_kind_check;
alter table public.events add constraint events_kind_check check (kind in ('info', 'join', 'exit', 'brag', 'milestone', 'day'));

-- 3. Run replays. Every run keeps a log of the player's inputs. Once a player is out, anyone in
--    the challenge can replay the log in their own browser and check it lands on the reported result.
alter table public.players add column if not exists kit text[];
create table if not exists public.run_inputs (
  challenge_code text not null,
  user_id uuid not null,
  start int not null,            -- index of the first input in this chunk
  data jsonb not null,           -- array of inputs
  primary key (challenge_code, user_id, start),
  foreign key (challenge_code, user_id) references public.players(challenge_code, user_id) on delete cascade
);
alter table public.run_inputs enable row level security;
drop policy if exists "read inputs" on public.run_inputs;
create policy "read inputs" on public.run_inputs for select to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from public.players p where p.challenge_code = run_inputs.challenge_code and p.user_id = run_inputs.user_id and p.status <> 'in')
);
-- No direct writes: chunks go through record_inputs.

create or replace function public.record_inputs(p_code text, p_start int, p_data jsonb, p_kit text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from players where challenge_code = p_code and user_id = auth.uid()) then
    raise exception 'You are not in this challenge';
  end if;
  if p_start < 0 or p_start > 500000 then raise exception 'Bad start'; end if;
  if jsonb_typeof(p_data) <> 'array' or jsonb_array_length(p_data) > 20000 or octet_length(p_data::text) > 1000000 then
    raise exception 'Bad chunk';
  end if;
  -- The kit is fixed once the run starts.
  update players set kit = coalesce(kit, (select array_agg(k) from (select k from unnest(p_kit) k limit 12) t))
    where challenge_code = p_code and user_id = auth.uid();
  -- A reload from an older save rewinds: drop everything from this point on, then store the chunk.
  delete from run_inputs where challenge_code = p_code and user_id = auth.uid() and start >= p_start;
  insert into run_inputs (challenge_code, user_id, start, data) values (p_code, auth.uid(), p_start, p_data);
end $$;
revoke all on function public.record_inputs(text, int, jsonb, text[]) from public, anon;
grant execute on function public.record_inputs(text, int, jsonb, text[]) to authenticated;
