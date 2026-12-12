# Hold Out

A slow, realistic 2D top-down wilderness survival game for a group of friends. Each player is dropped alone on the shore of a northern lake with 10 items. Winter sets in a little more every day. Whoever holds out longest wins.

## Play locally

```bash
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

## Controls

| Key | Does |
| --- | --- |
| WASD / arrows | Walk |
| E | Act on what's around you (chop, gather, fish, tend fire) |
| 1–9 | Pick an option in a menu |
| B | Build and craft |
| I or Tab | Pack: eat, drink, treat injuries |
| Z | Sleep |
| J | Journal |
| R | Radio (tap out) |
| H | Help |

## How it's built

- `src/sim/` is the survival simulation in plain TypeScript: the world generator, climate and weather, and the survivor's vitals and actions. It has no rendering code, so it can be tested and balanced from scripts.
- `src/game/` draws the world with [Phaser 4](https://phaser.io). All pixel art is generated in code (`textures.ts`).
- `src/ui/` is the HTML interface: title screen, kit picker, HUD, menus and the end screen.
- `tests/` has unit tests and a balance bot that plays whole runs (`npm test`).

Everyone who plays the same challenge code gets the same map and weather, so a group can compare results. Online challenges with a shared leaderboard are the next milestone.

Design doc: https://claude.ai/artifact/L6kZubi7yxt76G5EHnZThu
