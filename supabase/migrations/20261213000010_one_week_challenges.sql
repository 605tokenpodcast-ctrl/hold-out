-- Hold Out: every challenge lasts exactly one real week (GitHub issue #28).
-- The owner's rule is a one-week challenge; the create screen no longer offers other lengths, and the
-- server now sets ends_at itself so no client can make a longer or shorter one. Same trigger as
-- 20261213000009 (no backdating), which still runs first: a past start moves up to now.
-- Only new challenges are affected (BEFORE INSERT); hosts can't edit a challenge after creating it.

create or replace function public.challenge_times() returns trigger
language plpgsql set search_path = public as $$
begin
  new.created_at := now();
  if new.starts_at < now() - interval '5 minutes' then
    new.starts_at := now();
  end if;
  new.ends_at := new.starts_at + interval '7 days';
  return new;
end $$;
