import * as B from '../src/sim/balance';
import type { Game } from '../src/sim/game';
import { finishBuild } from '../src/sim/camp';
import { medicalCheckin } from '../src/sim/medical';
import { dayEnds, wear } from '../src/sim/mind';
import { Tile } from '../src/sim/world';
import { at, campOn, ground, put, said, step, when } from './winter-camp';

/**
 * What the rules make of days shut in at camp (step 3), for the fingerprint in version.test.ts, as far-table.ts does for the
 * far country: what each day takes, what counts as getting out and what doesn't, to the minute and the tile, and what lifts you.
 */
export function mindTable(): string {
  const rows: unknown[] = [Array.from({ length: 24 }, (_, n) => wear(n))];
  const fresh = (day: number, hour = 12, shut = 6) => { const g = campOn(day, hour); g.s.mind!.shut = shut; g.s.mind!.bed = [g.tx, g.ty]; return g; };
  const state = (g: Game) => [g.s.mind!.shut, g.s.dayFlags.got ?? '', g.s.dayFlags.away ?? 0, g.s.dayFlags.fresh ?? 0, Math.round(g.s.survivor.morale * 100)];
  for (const day of [39, 40, 60]) for (const morale of [90, 40, 26, 10]) { const g = fresh(day); g.s.survivor.morale = morale; dayEnds(g, day); rows.push([day, morale, state(g)]); }
  // The nights it is said out loud.
  { const g = fresh(40, 12, 0), nights: number[] = []; for (let n = 1; n < 35; n++) { const from = g.s.log.length; dayEnds(g, 40 + n); if (g.s.log.length > from) nights.push(n); } rows.push(nights); }
  // Out of sight of camp, by the minute and the tile; the same by another roof of yours; and a round far into the night.
  for (const day of [39, 40]) for (const far of [13, 14, 15, 24]) for (const minutes of [29, 30, 45]) { const g = fresh(day), w = g.inBounds(g.tx + 30, g.ty) ? 1 : -1; at(g, g.tx + far * w, g.ty); g.realTick(minutes, false); rows.push([day, far, minutes, state(g)]); }
  { const g = fresh(45), w = g.inBounds(g.tx + 30, g.ty) ? 1 : -1; at(g, g.tx + 24 * w, g.ty); put(g, 'leanto', g.tx, g.ty); g.realTick(60, false); rows.push(state(g)); }
  { const g = fresh(45, 23.8), w = g.inBounds(g.tx + 30, g.ty) ? 1 : -1; at(g, g.tx + 24 * w, g.ty); g.realTick(20, false); rows.push([g.day, state(g)]); }
  // A night somewhere else, and a nap there.
  for (const nap of [60, undefined]) { const g = fresh(45, 20), w = g.inBounds(g.tx + 30, g.ty) ? 1 : -1; at(g, g.tx + 24 * w, g.ty); put(g, 'quinzhee', g.tx, g.ty, { vented: true }); g.s.survivor.fatigue = 60; g.sleepAction(nap).run(); rows.push([g.s.mind!.bed, g.s.mind!.shut]); }
  // Ground you've never walked into.
  for (const day of [39, 40]) { const g = fresh(day), x = g.tx, y = g.ty, w = g.inBounds(x + 60, y) ? 1 : -1, by: unknown[] = []; for (let n = 1; n < 58; n++) { step(g, x + n * w, y); if (n % 3 === 0) by.push([n, state(g)]); } rows.push(by, g.s.mind!.been.match(/1/g)!.length); }
  // Work done: what's big enough.
  for (const day of [39, 40]) for (const k of ['cache', 'cabin', 'leanto', 'debris', 'rack', 'cairn', 'snare'] as const) { const g = fresh(day); finishBuild(g, put(g, k, g.tx - 2, g.ty, { built: false })); rows.push([day, k, state(g).slice(0, 2)]); }
  // A hunt from near home.
  { const g = fresh(50), spot = ground(g, Tile.Forest, 2); when(g, 50, 10); at(g, spot.x, spot.y); const a = g.actionsHere().find((x) => x.id === 'hunt'); a?.run(); rows.push([!a?.disabled, state(g).slice(0, 2)]); }
  for (const shut of [4, 5]) { const g = fresh(50, 12, shut), n = g.s.log.length; medicalCheckin(g); rows.push(/out of sight/.test(said(g, n).join(' '))); }
  return JSON.stringify([rows, B.MIND_GONE]);
}
