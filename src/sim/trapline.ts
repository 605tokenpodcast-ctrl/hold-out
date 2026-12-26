/**
 * Deep winter, step 2: the trapline (owner, Dec 26). In deep snow hares keep to runways, grooves they wear deep
 * between one thicket and the next, and a snare over one does better than a snare anywhere else. But every catch
 * thins the ground round it for a couple of weeks, so a line has to move outward to keep giving. Hare is lean:
 * it fills you and doesn't keep you.
 *
 * The runways come from the map and the drop point alone, and there are none close round the drop.
 */
import type { Game } from './game';
import type { Action } from './state';
import * as B from './balance';
import { Tile, type World } from './world';
import { hash2 } from './rng';

export interface Runways { lines: { x: number; y: number }[][]; on: ReadonlySet<number> }

const cache = new WeakMap<World, Map<number, Runways>>();
/** The runways of this drop's country. Pure: from the map alone. */
export function runways(w: World, slot: number): Runways {
  const k = slot % w.drops.length;
  let by = cache.get(w);
  if (!by) cache.set(w, by = new Map());
  let hit = by.get(k);
  if (!hit) by.set(k, hit = wear(w, w.drops[k]));
  return hit;
}

const WAYS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
function wear(w: World, drop: { x: number; y: number }): Runways {
  const lines: Runways['lines'] = [], on = new Set<number>(), [least, most] = B.RUN_LENGTH;
  const cover = (x: number, y: number) => {
    if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1 || on.has(y * w.w + x)) return false;
    const t = w.tiles[y * w.w + x];
    return (t === Tile.Forest || t === Tile.Bog) && Math.hypot(x - drop.x, y - drop.y) > B.RUN_CLEAR;
  };
  for (let cy = 0; cy < w.h; cy += B.RUN_CELL) for (let cx = 0; cx < w.w; cx += B.RUN_CELL) {
    const h = hash2(w.seed ^ 0x4a2e, cy * w.w + cx);
    if ((h % 1000) / 1000 >= B.RUN_SHARE) continue;
    let x = cx + (h >>> 10) % B.RUN_CELL, y = cy + (h >>> 16) % B.RUN_CELL, way = (h >>> 22) % 8;
    if (!cover(x, y)) continue;
    const line = [{ x, y }], length = least + (h >>> 26) % (most - least + 1), mine = new Set([y * w.w + x]);
    while (line.length < length) {
      // On ahead, bending a little: straight if it can, else the way with cover.
      const bend = hash2(h, line.length) % 5 === 0 ? 1 : hash2(h, line.length) % 5 === 1 ? 7 : 0;
      const go = [bend, 0, 1, 7].map((k) => (way + k) % 8).find((k) => cover(x + WAYS[k][0], y + WAYS[k][1]) && !mine.has((y + WAYS[k][1]) * w.w + x + WAYS[k][0]));
      if (go === undefined) break;
      way = go; x += WAYS[go][0]; y += WAYS[go][1];
      mine.add(y * w.w + x); line.push({ x, y });
    }
    if (line.length < 5) continue;
    lines.push(line); for (const p of line) on.add(p.y * w.w + p.x);
  }
  return { lines, on };
}

/** Is the snow deep enough for hares to keep to their runs? */
export const runsWorn = (g: Game, day = g.day): boolean => g.seasonOf(day) >= B.DEEP_SNOW_DAY;
export const onRunway = (g: Game, x: number, y: number): boolean => runsWorn(g) && runways(g.world, g.s.slot).on.has(g.idx(x, y));

/** How much is left on this ground of what it had, 1 (untouched) down to THIN_FLOOR. */
export function thinned(g: Game, x: number, y: number): number {
  let k = 1;
  for (const [cx, cy, day] of g.s.caught ?? []) if (g.day - day <= B.THIN_DAYS && Math.hypot(cx - x, cy - y) <= B.THIN_R) k *= B.THIN;
  return Math.max(B.THIN_FLOOR, k);
}
/** What the ground does to a snare's odds. */
export const snareGround = (g: Game, x: number, y: number): number => (onRunway(g, x, y) ? B.RUN_ODDS : 1) * thinned(g, x, y);

/** A hare on the wire: that's one fewer round here. */
export function tookHare(g: Game, x: number, y: number) {
  if (!runsWorn(g)) return;
  g.s.caught = [...(g.s.caught ?? []).filter(([, , day]) => g.day - day <= B.THIN_DAYS), [x, y, g.day]];
}
/** Nothing on it, on ground you've trapped hard: say so, once a day. */
export function wornOut(g: Game, x: number, y: number) {
  if (thinned(g, x, y) > B.THIN ** 2 + 1e-9 || g.s.dayFlags.used.includes('thinned')) return;
  g.s.dayFlags.used.push('thinned');
  g.log('No fresh droppings and no new tracks round it either. You have trapped this ground hard, and the hares left are few and wary. There will be more further out.');
}

/** Called on every new tile: the first runway you cross. */
export function runwayStep(g: Game, x: number, y: number) {
  if (g.s.survivor.warned.runway || !onRunway(g, x, y)) return;
  g.s.survivor.warned.runway = true;
  g.log(`A hare runway: a groove worn deep and hard in the snow, from one thicket to the next, with fresh droppings in it. They use the same one night after night.${g.s.gear.snarewire > 0 ? ' A snare over it would stand a better chance than any you have set.' : ' You have no wire to set over it, but a noose of twisted cord might do.'}`, 'good');
}

/** Twist one from cordage, once you know what it's for: for when the wire is gone, or you never had any. */
export function cordSnareOption(g: Game, m: (n: number) => number): Action[] {
  if (!runsWorn(g) || !g.s.survivor.warned.runway) return [];
  const cost = { cordage: B.CORD_SNARE_COST };
  return [g.act('cordsnare', `Twist a snare from cordage (${B.CORD_SNARE_COST} cordage; only good over a hare runway)`, m(B.CORD_SNARE_MIN), 1.2, () => {
    if (!g.canAfford(cost)) { g.log('There isn\'t the cordage for it any more.', 'warn'); return; }
    g.spend(cost);
    g.s.gear.cordsnares = (g.s.gear.cordsnares ?? 0) + 1;
    g.log('You twist a noose thin and hard and rub it with fat so it slides. A hare can bite through cord, so it has to hang where it takes them by surprise: over a runway.', 'good');
  }, g.canAfford(cost) ? undefined : `Needs ${B.CORD_SNARE_COST} cordage`)];
}
/** Why no snare can go here for want of one, or null: wire goes anywhere there is cover, cord over a runway only. */
export function snareBlocker(g: Game): string | null {
  if (g.s.gear.snarewire > 0) return null;
  if ((g.s.gear.cordsnares ?? 0) > 0) return onRunway(g, g.tx, g.ty) ? null : 'A cord snare is only good over a hare runway';
  return runsWorn(g) && g.s.survivor.warned.runway ? 'No snare left. Twist one from cordage' : g.has('snare') ? 'Out of snare wire' : 'Needs: snare';
}
