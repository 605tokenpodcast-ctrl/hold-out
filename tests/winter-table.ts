import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure, type Twist } from '../src/sim/state';
import { crustDays, darkness, daylightHours } from '../src/sim/climate';
import { winterBlocks } from '../src/sim/winter-days';
import { raiderNight } from '../src/sim/raiders';
import { huntOdds, snareOdds, tracksIn } from '../src/sim/wildlife';
import { slushAt, walkEffort } from '../src/sim/winter';
import { aurora } from '../src/sim/camera';

/**
 * What the rules make of one whole deep winter, for the fingerprint in version.test.ts: a camp with a fire, a cabin some way
 * off and a snow shelter, from the day before midwinter to day 95, with nobody's play in it (a change to a bot must not look
 * like a change of rules). Whoever stands there is kept fed and rested, by day in the open, at noon at the door, at night
 * asleep in the snow shelter. Then what that doesn't reach: the moon over the first snow, the long days late on, how often
 * the cold bites, and who comes over the crust. A tenth more or less on any deep winter number that does something shows in it.
 */
export function winterTable(seed: string, twist?: Twist): string {
  const s = newGame(seed, 0, ['axe', 'bow', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'], 'You', undefined, twist);
  s.minute = START_MINUTE + 33 * 1440 - 8 * 60; s.lastDay = 34; s.nextCheckinDay = 999; s.lastCheckinDay = 34; s.checkinAt = 0;
  const add = (type: 'campfire' | 'cabin' | 'quinzhee', dx: number, dy: number, more = {}) => { const st: Structure = { id: 70 + s.structures.length, type, x: Math.floor(s.x) + dx, y: Math.floor(s.y) + dy, progress: 999, built: true, fuel: 0, lastCheck: s.minute, ...more }; s.structures.push(st); return st; };
  const fire = add('campfire', 3, 0), roof = add('quinzhee', -3, 0, { vented: true, wear: 0 }); add('cabin', 0, -30);
  const g = new Game(s), home = { x: s.x, y: s.y }, rows: unknown[] = [], v = s.survivor;
  for (let hour = 0; hour < 62 * 24 && !s.exit; hour++) {
    const night = g.hour < 7 || g.hour >= 21, noon = Math.floor(g.hour) === 12, open = !noon && g.hour >= 9 && g.hour < 15;
    // By day well out of the fire's reach; the evening by it; the night under the snow.
    s.x = home.x + (night ? -3 : noon ? 0 : open ? 9 : 2); s.y = home.y; g.sleepingNow = night;
    Object.assign(v, { core: !open ? 98.6 : hour % 2 ? 95.7 : 96.4, hydration: 90, stomach: 2500, fatigue: 5, wetness: 0, morale: 60 }); s.frostbite = 0; s.inv.fish_raw = 2000; s.inv.log = 9;
    const before = fire.fuel = 400;
    for (let i = 0; i < 60 && !s.exit; i++) g.step(1, night);
    const at = g.climate;
    rows.push([s.minute, at.mark, at.weather, +g.air.toFixed(2), +darkness(g.day, g.hour).toFixed(4), g.sightCond().dark, g.inDark(), +(before - fire.fuel).toFixed(3), +v.wetness.toFixed(3), +v.morale.toFixed(3), s.frostbite,
      roof.wear ?? 0, +g.shelterWarmth(roof).toFixed(2), +g.walkSpeed().toFixed(3), walkEffort(g), g.haulMinutes('heavy'), s.raider?.kind, s.rng, g.structureActions(roof).filter((a) => a.id === 'upkeep').map((a) => [a.minutes, a.disabled])]);
    if (hour % 24 === 23) rows.push(aurora(g));
    if (hour % 24 === 12) {
      let slush = 0; for (let y = 0; y < g.world.h; y += 2) for (let x = 0; x < g.world.w; x += 2) if (slushAt(g, x, y)) slush++;
      let tracks = 0; for (let c = 0; c < 200; c++) if (tracksIn(g, c, g.day)) tracks++;
      rows.push([slush, tracks, huntOdds(g, 'bow'), snareOdds(g, { ...roof, type: 'snare', x: Math.floor(s.x), y: Math.floor(s.y) })]);
    }
  }
  s.exit = null; s.x = home.x + 9; s.structures = []; g.onStructures?.();
  for (let day = 10; day < 34; day++) for (const hour of [20, 23]) { s.minute = START_MINUTE - 8 * 60 + (day - 1) * 1440 + hour * 60; rows.push(g.sightCond().dark); }
  rows.push([100, 110, 120, 140].map(daylightHours));
  const [cold] = winterBlocks(s.seed, g.sky), noon = START_MINUTE - 8 * 60 + (cold.start - 1) * 1440 + 11 * 60, bites: number[] = [];
  for (let i = 0; i < 12_000; i++) { s.minute = noon; s.frostbite = 0; s.exit = null; Object.assign(v, { core: 95.7, hydration: 90, stomach: 2500, fatigue: 5, wetness: 0, morale: 60 }); g.step(1, false); if (s.frostbite) bites.push(i); }
  rows.push(bites);
  for (let k = 1; k <= 150; k++) { s.seed = k * 7919; s.minute = START_MINUTE - 8 * 60 + crustDays(s.seed, g.sky).from * 1440 + 120; s.raider = null; s.inv.fish_raw = 2000; raiderNight(g, false); rows.push((s.raider as { kind: string } | null)?.kind); }
  return JSON.stringify(rows);
}
