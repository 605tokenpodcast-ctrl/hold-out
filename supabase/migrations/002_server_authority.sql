-- Hold Out: server-side authority for challenges (GitHub issue #6).
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run more than once.

-- 1. Only known statuses. ('tapout' stays valid for old rows; the game no longer has tap-out.)
alter table public.players drop constraint if exists players_status_check;
alter table public.players add constraint players_status_check
  check (status in ('in', 'tapout', 'medical', 'evac', 'won'));

-- 2. Saves live in their own table, outside realtime, so the leaderboard stays light.
create table if not exists public.player_saves (
  challenge_code text not null,
  user_id uuid not null default auth.uid(),
  save jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (challenge_code, user_id),
  foreign key (challenge_code, user_id) references public.players(challenge_code, user_id) on delete cascade
);
alter table public.player_saves enable row level security;
drop policy if exists "own save read" on public.player_saves;
create policy "own save read" on public.player_saves for select to authenticated using (user_id = auth.uid());
drop policy if exists "own save insert" on public.player_saves;
create policy "own save insert" on public.player_saves for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "own save update" on public.player_saves;
create policy "own save update" on public.player_saves for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Move existing saves over, then stop sending the big blob through realtime.
insert into public.player_saves (challenge_code, user_id, save)
  select challenge_code, user_id, save from public.players where save is not null
  on conflict (challenge_code, user_id) do nothing;
update public.players set save = null where save is not null;

-- 3. Players can no longer edit their row directly; progress goes through checked functions.
drop policy if exists "update own player" on public.players;
-- Joining always starts from zero.
drop policy if exists "join" on public.players;
create policy "join" on public.players for insert to authenticated with check (
  user_id = auth.uid() and status = 'in' and survived_min = 0 and fish = 0 and weight_lost = 0 and save is null
  and (select count(*) from public.players p where p.challenge_code = players.challenge_code) < 12
);

create or replace function public.report_progress(
  p_code text, p_status text, p_exit_reason text, p_survived_min int, p_weight_lost numeric, p_fish int
) returns void language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  p public.players;
  real_days int;
  cap int;
begin
  select * into c from challenges where code = p_code;
  if not found then raise exception 'No such challenge'; end if;
  select * into p from players where challenge_code = p_code and user_id = auth.uid() for update;
  if not found then raise exception 'You are not in this challenge'; end if;
  if p.status <> 'in' then return; end if;                       -- exits are final
  if p_status not in ('in', 'medical', 'evac') then raise exception 'Bad status'; end if;
  if now() < c.starts_at then return; end if;                     -- nothing counts before the start
  -- Pace and week caps, in game minutes (one game day = 1440).
  real_days := greatest(1, least(ceil(extract(epoch from (least(now(), c.ends_at) - c.starts_at)) / 86400.0)::int,
                                  ceil(extract(epoch from (c.ends_at - c.starts_at)) / 86400.0)::int));
  cap := case when c.pace_limit > 0 then real_days * c.pace_limit * 1440 else 120 * 1440 end;
  update players set
    status = p_status,
    exit_reason = case when p_status = 'in' then null else left(p_exit_reason, 300) end,
    survived_min = greatest(p.survived_min, least(greatest(p_survived_min, 0), cap)),
    weight_lost = least(greatest(p_weight_lost, 0), 200),
    fish = greatest(p.fish, least(greatest(p_fish, 0), 10000)),
    updated_at = now()
  where challenge_code = p_code and user_id = auth.uid();
end $$;

create or replace function public.claim_win(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  me public.players;
  ahead boolean;
  all_gone boolean;
begin
  select * into c from challenges where code = p_code;
  if not found then return false; end if;
  select * into me from players where challenge_code = p_code and user_id = auth.uid() for update;
  if not found or me.status <> 'in' or now() < c.starts_at then return false; end if;
  select bool_and(me.survived_min > o.survived_min), bool_and(o.status in ('tapout', 'medical', 'evac'))
    into ahead, all_gone
    from players o where o.challenge_code = p_code and o.user_id <> auth.uid();
  if ahead is null then return false; end if;                     -- nobody else joined
  if not ahead then return false; end if;
  if now() < c.ends_at and not all_gone then return false; end if;
  update players set status = 'won', exit_reason = null, updated_at = now()
    where challenge_code = p_code and user_id = auth.uid();
  return true;
end $$;

revoke all on function public.report_progress(text, text, text, int, numeric, int) from public, anon;
grant execute on function public.report_progress(text, text, text, int, numeric, int) to authenticated;
revoke all on function public.claim_win(text) from public, anon;
grant execute on function public.claim_win(text) to authenticated;

-- 4. Events: only members post, and the name always comes from your player row.
drop policy if exists "post own events" on public.events;
create policy "post own events" on public.events for insert to authenticated with check (
  user_id = auth.uid()
  and exists (select 1 from public.players p where p.challenge_code = events.challenge_code and p.user_id = auth.uid())
);
create or replace function public.events_set_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select display_name into new.display_name from players where challenge_code = new.challenge_code and user_id = auth.uid();
  new.user_id := auth.uid();
  new.created_at := now();
  return new;
end $$;
drop trigger if exists events_set_name on public.events;
create trigger events_set_name before insert on public.events for each row execute function public.events_set_name();
