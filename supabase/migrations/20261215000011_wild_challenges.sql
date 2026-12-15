-- #117: a challenge is 'standard' (skill decides; luck alone never ends a run) or 'wild' (bad luck can).
-- The host picks it when creating the challenge. Nobody can update a challenge row (the host-edit policy
-- was dropped in 20261212000003), so the mode is fixed for the challenge's life. Existing rows are standard.
-- Everyone signed in can read every challenge row, so the browsers that replay a finished run read the
-- rules from here, never from the player's own save.
alter table public.challenges add column if not exists mode text not null default 'standard';
alter table public.challenges drop constraint if exists challenges_mode_check;
alter table public.challenges add constraint challenges_mode_check check (mode in ('standard', 'wild'));
