# Hold Out

A slow, realistic 2D top-down wilderness survival game for a group of friends. Each player is dropped alone on the shore of a northern lake with 10 items. Winter sets in a little more every day. There's no quitting: runs end when the medics pull you, a rescue team evacuates you, or the week ends. Whoever holds out longest wins.

Live: https://frolicking-pika-191759.netlify.app (Netlify deploys `main` automatically).

## Play locally

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests, regression tests and the balance bot
npm run build        # type-check and build to dist/
```

Add `?local=1` to the address to use a pretend online backend stored in your browser's localStorage. This is handy for testing challenges without Supabase.

## Controls

Phones and tablets get a touch layout: drag anywhere on the map to walk (a floating joystick), and use the button bar at the bottom (Act, Again, Build, Pack, Sleep, Map, More). Menus slide up from the bottom and close with ✕. The game saves whenever you switch apps.

On a computer:

| Key | Does |
| --- | --- |
| WASD / arrows (or click and drag) | Walk |
| E | Act on what's around you (chop, gather, fish, tend fire) |
| Q | Repeat your last job (never repeats building) |
| 1–9 | Pick an option in a menu |
| B | Build and craft |
| I or Tab | Pack: eat, drink, treat injuries |
| Z | Sleep (naps only during the day) |
| M | Map (unexplored areas stay dark) |
| J | Journal |
| L | Leaderboard (online challenges) |
| H | Help |
| Esc | Close a menu |

## How a run ends

- **Medical check-ins** every 3-5 days (unpredictable), plus surprise check-ins when you cross 20% weight loss or hit rock bottom. Too many red flags means a pull: big weight loss, sickness, an infected wound, frostbite, very low morale, or being too cold.
- **Psych pull** after about 18 hours at rock-bottom morale.
- **Evacuation** for things that would kill you (falling through ice, a bear charge, severe hypothermia).
- **Winning**: whoever survives the most days wins (a tie goes to less weight lost, and an exact tie means co-winners). It's settled early once everyone else is out, or at the end of the week, when anyone still out there is evacuated.

## Online challenges

A challenge lasts one real week, and nothing counts after the deadline. Everyone plays whenever they like, alone at their own drop point (up to 12), and there's an optional pace limit on game days per real day.

- Backend: [Supabase](https://supabase.com) with anonymous sign-ins. The project URL and publishable key are in `src/net/config.ts` (both are public by design).
- Setting up a new Supabase project: run `supabase/schema.sql` in the SQL editor, then every file in `supabase/migrations/` in order, and turn on anonymous sign-ins (Authentication > Sign In / Providers).
- The server enforces the rules. Players can't edit their rows directly. Progress goes through `report_progress`, which only lets time go up, caps it by the pace and week limits, and makes exits final. Wins go through `claim_win`. Event names come from your player row. Saves live in `player_saves`, which isn't broadcast in realtime.

## Saves

Saves are kept in localStorage, with a separate key for each challenge, and also on the server for online challenges. `SAVE_VERSION` is 3, and `migrateSave` in `src/sim/state.ts` upgrades older saves instead of discarding them. Fields added later get defaults in `fillDefaults`.

## How it's built

- `src/sim/`: the survival simulation in plain TypeScript, with no rendering code, so it can be tested and balanced from scripts.
  - `state.ts`: save-game types, new games, migration.
  - `game.ts`: the `Game` class: vitals, morale, actions, building, weather events and exits.
  - `balance.ts`: tuning knobs (morale rates, medical thresholds, fishing, gear wear).
  - `world.ts`: map generation and fair drop points. `climate.ts`: seasons and daily weather (cached per day).
- `src/game/`: draws the world with [Phaser 4](https://phaser.io). All pixel art is generated in code (`textures.ts`).
- `src/ui/`: the HTML interface: title, kit picker, lobby, HUD, touch controls, menus and the end screen. `online.ts` keeps a run in sync with its challenge.
- `src/net/`: the Supabase backend and the local test backend.
- `tests/`: unit tests, regression tests for GitHub issues (`issues.test.ts`), and a balance bot that plays whole runs.

Bugs and requests go in GitHub issues. They're picked up, reproduced, fixed and closed with a note on how the fix was checked.
