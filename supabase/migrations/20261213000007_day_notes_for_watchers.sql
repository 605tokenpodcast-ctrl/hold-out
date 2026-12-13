-- Hold Out: day notes are only for players whose run has ended (GitHub issue #19).
-- Run once after 20261213000006: SQL Editor > New query > paste > Run. Safe to run more than once.
-- Everything else in public.events stays readable as before. A 'day' row is readable by the player
-- who wrote it, or by a member of that challenge who is already out (medical, evac or won).
drop policy if exists "read events" on public.events;
create policy "read events" on public.events for select to authenticated using (
  kind <> 'day'
  or user_id = auth.uid()
  or exists (
    select 1 from public.players p
    where p.challenge_code = events.challenge_code and p.user_id = auth.uid() and p.status <> 'in'
  )
);
