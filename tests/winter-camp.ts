import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure, type Twist } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { crustDays } from '../src/sim/climate';
import type { StructureType } from '../src/sim/data';

export interface CampSet { seed?: string; slot?: number; kit?: string[]; twist?: Twist; /** Nothing built. */ bare?: boolean }
export const HUNT_KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'bow', 'snare', 'tarp', 'paracord', 'salt'];

/** A camp at the drop with a fire and a cabin, on a given day and hour, its owner well fed and rested. */
export function campOn(day: number, hour: number, o: CampSet = {}): Game {
  const s = newGame(o.seed ?? 'far', o.slot ?? 0, o.kit ?? HUNT_KIT, 'You', undefined, o.twist);
  if (o.twist) s.challenge = 't-far';
  goTo(s, day, hour);
  const g = new Game(s);
  if (!o.bare) { put(g, 'cabin', g.tx, g.ty); put(g, 'campfire', g.tx + 1, g.ty, { fuel: 500 }); }
  return g;
}
function goTo(s: Game['s'], day: number, hour: number) {
  s.minute = START_MINUTE - 8 * 60 + (day - 1) * 1440 + Math.round(hour * 60);
  s.lastDay = day; s.nextCheckinDay = 999; s.lastCheckinDay = day; s.checkinAt = 0; s.dayFlags = { day, used: [], kcalEaten: 0, events: [], reps: {} };
  Object.assign(s.survivor, { core: 98.6, hydration: 90, stomach: 3000, fatigue: 5, wetness: 0, morale: 70 });
}
/** The same run, another time. */
export const when = (g: Game, day: number, hour: number) => goTo(g.s, day, hour);
export function put(g: Game, type: StructureType, x: number, y: number, more: Partial<Structure> = {}): Structure {
  const st: Structure = { id: g.s.nextStructId++, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute, ...more };
  g.s.structures.push(st);
  return st;
}
/** Set down on a tile without walking there. */
export function at(g: Game, x: number, y: number) { g.s.x = x + 0.5; g.s.y = y + 0.5; }
/** Step onto it, as a walk does. */
export function step(g: Game, x: number, y: number) { at(g, x, y); g.enterTile(x, y); }
export const said = (g: Game, from = 0) => g.s.log.slice(from).map((e) => e.text);
export const job = (g: Game, id: string) => g.actionsHere().find((a) => a.id === id);
/** A stretch of the same ground with nothing on it, `far` to `far + 6` tiles from the drop: the first tile of it. */
export function ground(g: Game, tile: Tile, far = 20): { x: number; y: number } {
  const d = g.world.drops[g.s.slot];
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) {
    const q = Math.hypot(x - d.x, y - d.y);
    if (q < far || q > far + 6) continue;
    if ([[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]].every(([a, b]) => g.tileAt(x + a, y + b) === tile)) return { x, y };
  }
  throw new Error('no such ground');
}
/** Pack a straight way between two tiles. */
export function pack(g: Game, a: { x: number; y: number }, b: { x: number; y: number }, n = 6) {
  const t = (g.s.trail ??= {}), k = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  for (let i = 0; i <= k; i++) t[g.idx(Math.round(a.x + (b.x - a.x) * i / Math.max(1, k)), Math.round(a.y + (b.y - a.y) * i / Math.max(1, k)))] = n;
}
/** A day of deep winter with no crust, no spell and quiet weather, from `from` on. */
export function plainDay(g: Game, from = 51): number {
  const crust = crustDays(g.s.seed, g.sky);
  for (let day = from; day < from + 40; day++) {
    when(g, day, 12);
    const c = g.climate;
    if (!c.mark && (day < crust.from || day >= crust.to) && ['clear', 'overcast'].includes(c.weather)) return day;
  }
  throw new Error('no plain day');
}
