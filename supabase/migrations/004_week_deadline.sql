-- Hold Out: the challenge week is a hard deadline (owner, Dec 13; GitHub issue #7).
-- Run once in Supabase after 003: SQL Editor > New query > paste > Run. Safe to run more than once.
-- At ends_at, days stop counting, anyone still out there is evacuated, and the leader wins.
-- An exact tie (same days and same weight lost) makes co-winners. Same rule as decideWinners() in src/net/backend.ts.

-- 1. Nothing counts after the deadline.
create or replace function public.report_progress(
  p_code text, p_status text, p_exit_reason text, p_survived_min int, p_weight_lost numeric, p_fish int
) returns void language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  p public.players;
  cap int;
begin
  select * into c from challenges where code = p_code;
  if not found then raise exception 'No such challenge'; end if;
  select * into p from players where challenge_code = p_code and user_id = auth.uid() for update;
  if not found then raise exception 'You are not in this challenge'; end if;
  if p.status <> 'in' then return; end if;                       -- exits are final
  if p_status not in ('in', 'medical', 'evac') then raise exception 'Bad status'; end if;
  if now() < c.starts_at then return; end if;                     -- nothing counts before the start
  if now() >= c.ends_at then return; end if;                      -- or after the deadline
  cap := case when c.pace_limit > 0
    then greatest(1, ceil(extract(epoch from (now() - c.starts_at)) / 86400.0)::int) * c.pace_limit * 1440
    else 120 * 1440 end;
  update players set
    status = p_status,
    exit_reason = case when p_status = 'in' then null else left(p_exit_reason, 300) end,
    survived_min = greatest(p.survived_min, least(greatest(p_survived_min, 0), cap)),
    weight_lost = least(greatest(p_weight_lost, 0), 200),
    fish = greatest(p.fish, least(greatest(p_fish, 0), 10000)),
    updated_at = now()
  where challenge_code = p_code and user_id = auth.uid();
end $$;

-- 2. Settling the win. Any member's call settles it, for whoever the winners are.
--    Before the deadline: once everyone is out, or only the outright leader is still in.
--    At the deadline: everyone still in (except the winners) is evacuated and the leaders win.
create or replace function public.claim_win(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  top public.players;
  n_players int;
  n_tops int;
  n_in int;
  top_in boolean;
begin
  select * into c from challenges where code = p_code for update;      -- one settle at a time
  if not found then return false; end if;
  if not exists (select 1 from players where challenge_code = p_code and user_id = auth.uid()) then return false; end if;
  if exists (select 1 from players where challenge_code = p_code and status = 'won') then
    if now() >= c.ends_at then                                          -- tidy up anyone left after a settle
      update players set status = 'evac', exit_reason = 'The challenge week ended. Everyone still out there was evacuated at the deadline.', updated_at = now()
        where challenge_code = p_code and status = 'in';
    end if;
    return exists (select 1 from players where challenge_code = p_code and user_id = auth.uid() and status = 'won');
  end if;
  if now() < c.starts_at then return false; end if;
  select count(*) into n_players from players where challenge_code = p_code;
  if n_players < 2 then return false; end if;                           -- a challenge needs two players
  select * into top from players where challenge_code = p_code order by survived_min desc, weight_lost asc limit 1;
  if top.survived_min <= 0 then return false; end if;                  -- nobody has played
  select count(*) into n_tops from players where challenge_code = p_code and survived_min = top.survived_min and weight_lost = top.weight_lost;
  if now() < c.ends_at then
    select count(*), coalesce(bool_or(user_id = top.user_id), false) into n_in, top_in from players where challenge_code = p_code and status = 'in';
    if not (n_in = 0 or (n_in = 1 and n_tops = 1 and top_in)) then return false; end if;
  else
    update players set status = 'evac', exit_reason = 'The challenge week ended. Everyone still out there was evacuated at the deadline.', updated_at = now()
      where challenge_code = p_code and status = 'in'
        and not (survived_min = top.survived_min and weight_lost = top.weight_lost);
  end if;
  update players set status = 'won', updated_at = now()
    where challenge_code = p_code and survived_min = top.survived_min and weight_lost = top.weight_lost;
  return exists (select 1 from players where challenge_code = p_code and user_id = auth.uid() and status = 'won');
end $$;
revoke all on function public.claim_win(text) from public, anon;
grant execute on function public.claim_win(text) to authenticated;
revoke all on function public.report_progress(text, text, text, int, numeric, int) from public, anon;
grant execute on function public.report_progress(text, text, text, int, numeric, int) to authenticated;
