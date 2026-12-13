-- Hold Out: fair-play follow-ups (GitHub issues #7 and #8).
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run more than once.

-- 1. Hosts can't move the clock or pace after creating a challenge.
drop policy if exists "host edits challenge" on public.challenges;

-- 2. Blind standings (like the show): on for new challenges, off for existing ones.
--    The client hides rivals' progress from players who are still out there until a winner is decided.
alter table public.challenges add column if not exists blind boolean not null default false;
alter table public.challenges alter column blind set default true;

-- 3. Events: a kind (so blind boards know what to hide), short text, server-set name.
alter table public.events add column if not exists kind text not null default 'info';
alter table public.events drop constraint if exists events_kind_check;
alter table public.events add constraint events_kind_check check (kind in ('info', 'join', 'exit', 'brag', 'milestone'));
create or replace function public.events_set_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select display_name into new.display_name from players where challenge_code = new.challenge_code and user_id = auth.uid();
  new.user_id := auth.uid();
  new.created_at := now();
  new.text := left(new.text, 280);
  return new;
end $$;

-- 4. Progress. The week is only the window to join and start; runs carry on after it.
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
  if now() >= c.ends_at and p.survived_min = 0 then return; end if; -- never started before entries closed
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

-- 5. The winner is whoever survives the most days (ties: less weight lost; an exact tie has no winner).
--    It's decided once everyone except the leader is finished: pulled, evacuated, or, after entries
--    close, never started or quiet for 7 days. Any member's call settles it, for whoever the leader is.
--    Same rule as decideWinner() in src/net/backend.ts.
create or replace function public.claim_win(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  top public.players;
  second public.players;
  open_others int;
begin
  select * into c from challenges where code = p_code for update;      -- one settle at a time
  if not found then return false; end if;
  if not exists (select 1 from players where challenge_code = p_code and user_id = auth.uid()) then return false; end if;
  if exists (select 1 from players where challenge_code = p_code and status = 'won') then
    return exists (select 1 from players where challenge_code = p_code and user_id = auth.uid() and status = 'won');
  end if;
  if now() < c.starts_at then return false; end if;
  select * into top from players where challenge_code = p_code order by survived_min desc, weight_lost asc limit 1;
  select * into second from players where challenge_code = p_code and user_id <> top.user_id order by survived_min desc, weight_lost asc limit 1;
  if not found then return false; end if;                              -- a challenge needs two players
  if second.survived_min = top.survived_min and second.weight_lost = top.weight_lost then return false; end if;
  select count(*) into open_others from players o
    where o.challenge_code = p_code and o.user_id <> top.user_id and o.status = 'in'
      and not (now() >= c.ends_at and (o.survived_min = 0 or now() - o.updated_at > interval '7 days'));
  if open_others > 0 then return false; end if;
  update players set status = 'won', updated_at = now() where challenge_code = p_code and user_id = top.user_id;
  return top.user_id = auth.uid();
end $$;
revoke all on function public.claim_win(text) from public, anon;
grant execute on function public.claim_win(text) to authenticated;
revoke all on function public.report_progress(text, text, text, int, numeric, int) from public, anon;
grant execute on function public.report_progress(text, text, text, int, numeric, int) to authenticated;
