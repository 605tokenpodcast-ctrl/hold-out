import type { Game } from '../src/sim/game';
import { FISH, RESOURCES } from '../src/sim/data';
import { Tile } from '../src/sim/world';
import * as ALONE from '../src/sim/alone';
import * as CABIN from '../src/sim/cabin';
import { patience } from '../src/sim/wildlife';
import * as B from '../src/sim/balance';
import { at, campOn, job, put, said, when } from './winter-camp';

/**
 * What rules v35 brought (#267 to #273, #286 to #288), for the fingerprint in version.test.ts: the bots of its other
 * tables never shut a door, fish on at one hole, wreck a snare with pliers in hand or light a lamp.
 */
export function v35Table(): string {
  const rows: unknown[] = [], KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'snare', 'tarp', 'paracord', 'bag', 'salt'], r = (n: number) => Math.round(n * 1000) / 1000;
  const cabin = (g: Game) => g.s.structures[0], fire = (g: Game) => g.s.structures[1], you = (g: Game) => { const v = g.s.survivor; return [v.core, v.morale, v.fatigue, v.hydration, v.stomach].map(r); };
  // Salt, one kind at a time.
  { const g = campOn(20, 12, { kit: KIT }); Object.assign(g.s.inv, { fish_raw: 900, fish_cooked: 400, meat_raw: 2600 }); for (const id of ['salt', 'salt-fish', 'salt']) { const a = g.craftOptions().find((x) => x.id === id)!; a.run(); rows.push([a.label, g.s.inv.fish_salted ?? 0, g.s.inv.meat_salted ?? 0, g.s.gear.salt]); } }
  rows.push(Object.keys(RESOURCES).map((k) => B.FAT_SHARE[k] ?? 0));
  // A shut cabin: by the hour, tight and worn, then aired; and nights in it.
  for (const wear of [0, 70]) { const g = campOn(30, 10, { kit: KIT }); Object.assign(cabin(g), { doorShut: true, wear }); fire(g).fuel = 720; for (let h = 0; h < 7; h++) { g.realTick(60, false); rows.push([r(cabin(g).stale ?? 0), you(g)]); } job(g, 'door')!.run(); g.realTick(9, false); rows.push([r(cabin(g).stale ?? 0), said(g, 2)]); }
  // The hours before dawn, by the air and the hearth; a whole night with each bed and fire.
  for (const air of [-10, -20, -30, -45]) for (const hour of [1, 3, 5, 7, 9]) for (const h of [0, 1, 2]) { const g = campOn(60, hour, { kit: KIT }); Object.defineProperty(g, 'air', { get: () => air }); fire(g).fuel = h === 2 ? 99 : 0; if (h === 1) cabin(g).warmUntil = g.s.minute + 60; rows.push(r(CABIN.dawnLoss(g, cabin(g)))); }
  for (const bed of ['bag', 'blanket']) for (const fuel of [40, 700]) for (const shut of [false, true]) { const g = campOn(68, 22, { kit: KIT.map((k) => (k === 'bag' ? bed : k)) }); fire(g).fuel = fuel; if (shut) cabin(g).doorShut = true; g.sleepAction().run(); rows.push([g.s.minute, you(g), said(g, 1)]); }
  // Staying at a hole in the ice, with and without a shovel, and then off for a while.
  for (const kit of [KIT, [...KIT.slice(0, 9), 'shovel']]) {
    const g = campOn(45, 9, { kit }), d = g.world.drops[0]; let best = { x: 0, y: 0 }, far = Infinity; for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) { const q = Math.hypot(x - d.x, y - d.y); if (q < far && g.tileAt(x, y) === Tile.Deep) { best = { x, y }; far = q; } }
    at(g, best.x, best.y); const chop = job(g, 'icehole')!; rows.push([chop.minutes, chop.activity]); chop.run(); for (const away of [0, 10, 0, 60, 0]) { g.realTick(away, false); job(g, 'fish')!.run(); rows.push([g.s.sit?.n, g.s.stats.fishCaught, you(g)]); }
  }
  rows.push([0, 1, 2, 3, 9].map((n) => r(patience(n))));
  // A big fish and a small one; weeks without fat; wire; a keen knife; broth; the lamp.
  for (const lb of [7.9, 8, 14]) { const g = campOn(12, 12, { kit: KIT }), dice = [0.999, (lb - FISH[3].minLb) / (FISH[3].maxLb - FISH[3].minLb), 0]; let i = 0; g.landFish(() => dice[Math.min(i++, 2)]); rows.push([g.s.inv.fish_raw, g.s.inv.fat ?? 0]); }
  for (const n of [0, 9, 10, 14, 20, 60]) { const g = campOn(40, 9, { kit: KIT }); g.s.leanDays = n; g.realTick(240, false); rows.push([g.leanness(), you(g)]); }
  for (const kit of [KIT, [...KIT.slice(0, 8), 'multitool', 'stone']]) { const g = campOn(20, 12, { kit }); put(g, 'snare', g.tx, g.ty, { result: 'lost', bent: true }); const n = g.s.gear.snarewire; job(g, 'clear')!.run(); rows.push([g.s.gear.snarewire - n, g.dressed(10_000)]); }
  { const g = campOn(20, 18, { kit: [...KIT.slice(0, 9), 'flour'] }); Object.assign(g.s.inv, { fish_raw: 700, flour: 900, water: 2 }); g.s.survivor.stomach = 100; job(g, 'broth')!.run(); rows.push([you(g), g.s.inv.fish_raw, g.s.inv.flour, g.s.inv.water]); }
  for (const day of [4, 45]) for (const fuel of [0, 500]) { const g = campOn(day, 20, { kit: KIT }); Object.assign(g.s.inv, { lamp: 1, tallow: 400 }); fire(g).fuel = fuel; job(g, 'lamp')!.run(); g.realTick(120, false); rows.push([g.s.inv.tallow, you(g)]); }
  // The nights you dream, and the hours a word goes missing.
  { const g = campOn(20, 13, { kit: KIT }); for (const thin of [0, 0.14]) for (let d = 20; d < 95; d++) { when(g, d, 13); g.s.survivor.weight = g.s.survivor.startWeight * (1 - thin); const n = g.s.log.length; if (ALONE.dream(g, 480, true)) rows.push([d, said(g, n)]); } }
  { const g = campOn(44, 9, { kit: KIT }); for (let d = 44; d < 90; d++) { when(g, d, 9); const n = g.s.log.length; for (let i = 0; i < 600; i++) { g.s.minute++; ALONE.minute(g, true); } if (g.s.log.length > n) rows.push([d, said(g, n)]); } }
  return JSON.stringify(rows);
}
