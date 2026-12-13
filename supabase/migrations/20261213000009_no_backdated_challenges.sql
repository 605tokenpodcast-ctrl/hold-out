-- Hold Out: a challenge can't start before it was created (GitHub issue #23).
-- The replay check trusts a challenge's start time to tell runs on retired rules from faked ones,
-- so the server sets created_at itself and moves a start time in the past up to now (keeping the
-- challenge's length). A few minutes of slack covers clocks that are a little off.
-- Hosts already can't edit a challenge after creating it (20261212000003).

create or replace function public.challenge_times() returns trigger
language plpgsql set search_path = public as $$
declare
  late interval;
begin
  new.created_at := now();
  if new.starts_at < now() - interval '5 minutes' then
    late := now() - new.starts_at;
    new.starts_at := new.starts_at + late;
    new.ends_at := new.ends_at + late;
  end if;
  return new;
end $$;

drop trigger if exists challenge_times on public.challenges;
create trigger challenge_times before insert on public.challenges
  for each row execute function public.challenge_times();
