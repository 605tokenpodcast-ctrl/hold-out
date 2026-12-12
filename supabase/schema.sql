-- Hold Out: multiplayer challenge tables.
-- Paste this whole file into Supabase: SQL Editor > New query > Run.
-- Safe to run more than once. Then run every file in supabase/migrations/ in order.

create table if not exists public.challenges (
  code text primary key,
  name text not null,
  host_id uuid not null default auth.uid(),
  seed_text text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  pace_limit int not null default 6,
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  challenge_code text not null references public.challenges(code) on delete cascade,
  user_id uuid not null default auth.uid(),
  display_name text not null,
  slot int not null,
  status text not null default 'in',      -- in | tapout | medical | evac
  exit_reason text,
  survived_min int not null default 0,     -- in-game minutes survived
  weight_lost numeric not null default 0,
  fish int not null default 0,
  save jsonb,                               -- latest game state, so you can continue on any browser later
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (challenge_code, user_id),
  unique (challenge_code, slot)
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  challenge_code text not null references public.challenges(code) on delete cascade,
  user_id uuid not null default auth.uid(),
  display_name text not null,
  text text not null,
  created_at timestamptz not null default now()
);

alter table public.challenges enable row level security;
alter table public.players enable row level security;
alter table public.events enable row level security;

-- Anyone signed in (including anonymous guests) can see challenges, so a join link works.
drop policy if exists "read challenges" on public.challenges;
create policy "read challenges" on public.challenges for select to authenticated using (true);
drop policy if exists "create challenges" on public.challenges;
create policy "create challenges" on public.challenges for insert to authenticated with check (host_id = auth.uid());
drop policy if exists "host edits challenge" on public.challenges;
create policy "host edits challenge" on public.challenges for update to authenticated using (host_id = auth.uid());

drop policy if exists "read players" on public.players;
create policy "read players" on public.players for select to authenticated using (true);
drop policy if exists "join" on public.players;
create policy "join" on public.players for insert to authenticated with check (
  user_id = auth.uid()
  and (select count(*) from public.players p where p.challenge_code = players.challenge_code) < 12
);
drop policy if exists "update own player" on public.players;
create policy "update own player" on public.players for update to authenticated using (user_id = auth.uid());

drop policy if exists "read events" on public.events;
create policy "read events" on public.events for select to authenticated using (true);
drop policy if exists "post own events" on public.events;
create policy "post own events" on public.events for insert to authenticated with check (user_id = auth.uid());

-- Live updates for the leaderboard.
do $$ begin
  alter publication supabase_realtime add table public.players, public.events;
exception when others then null; end $$;
