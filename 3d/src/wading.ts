/**
 * Wading through late winter's deep snow (../../src/game/far-look.ts, wadeDepth): how far down in it you stand, the furrow your legs plough
 * where you've been, and the loose snow that comes off them. Looks only, and worked out from the prints you've left, so it lasts as they do.
 */
import type { TrailPoint } from '../../src/game/trail';
import type { Game } from '../../src/sim/game';
import { brokenCreek } from '../../src/sim/winter';
import type { Puffs } from './fx';
import { CUTS, type Bed, type Groove } from './grooves';
import { S, clamp } from './kit';
import { PX } from './tracks';

/** How far down you go wading to the full (metres): in boots to over the knee, and on snowshoes, which wade a third as deep, over the ankles. */
const DOWN = 0.43;
/** Kneeling or at work you've trodden yourself a place first. */
export const sunkBy = (depth: number, busy: boolean) => Math.min(busy ? 0.08 : 1, depth * DOWN);
/** How deep the furrow is that you leave (metres), of which the weather has left so much, 0..1. */
export const furrowAt = (depth: number, left: number) => depth * DOWN * (0.3 + 0.55 * left);
/** How high the feet have to come (PersonState's `deep`). */
export const highStep = (depth: number) => depth * 1.9;
/** How wide the hole is where a creek's thin ice broke (metres from its middle to its rim), and how far down in the water you stand there: over the knee. */
export const BROKE = 0.7, KNEE = 0.47;
/** How far down you are in such a hole at a point (tiles): its bed shelves up to the ice about it. */
export function holeDeep(g: Game, x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y); if (!brokenCreek(g).includes(g.idx(i, j))) return 0;
  const k = clamp((BROKE - Math.hypot(x - i - 0.5, y - j - 0.5) * S) / (BROKE * 0.4)); return KNEE * k * k * (3 - 2 * k);
}

/** Steps further apart than this (metres) or longer after one another (minutes) aren't one walk. */
const APART = 3.4, LATER = 25;
/** Metres from newer ones at which old steps lie under them, and cells of that size. */
const UNDER = 0.45;

/** A step that's near you: how deep it went, 0..1 (0: it didn't), how much of it the weather has left, how far along your trail it is (metres), when it was made (seconds of play), and its place in the trail. */
export interface Sunk { p: TrailPoint; deep: number; left: number; far: number; born: number; i: number }
/** The furrows of your steps, given the newest first. `me`: where you stand in the end of the newest (metres). */
export function furrows(steps: Iterable<Sunk>, me: { x: number; z: number }): Groove[] {
  const out: Groove[] = [], taken = new Map<number, number>(), cell = (x: number, z: number) => Math.floor(z / UNDER) * 16384 + Math.floor(x / UNDER);
  let run: Bed[] = [], last: Sunk | null = null, n = 0, marked = -1;
  const end = () => { if (run.length > 1) { for (const b of [run[0], run[run.length - 1]]) b.deep *= 0.15; out.push({ ...(last!.p.shoe ? CUTS.trough : CUTS.plough), at: run.reverse() }); } run = []; last = null; };
  for (const q of steps) {
    const x = q.p.x / PX * S, z = q.p.y / PX * S, ahead = (x - me.x) * Math.cos(q.p.ang) + (z - me.z) * Math.sin(q.p.ang); n++;
    if (q.deep <= 0) { end(); continue; }
    if (n < 3 && ahead > -0.12 && ahead < 1) continue; // your legs are still in it
    if (n - (taken.get(cell(x, z)) ?? n) > 4) { end(); continue; }
    const was = last as Sunk | null, far = was ? Math.hypot(was.p.x - q.p.x, was.p.y - q.p.y) / PX * S : 0;
    if (was && (was.i !== q.i + 1 || far > APART || was.p.minute - q.p.minute > LATER || !!q.p.shoe !== !!was.p.shoe)) end();
    // Each side's steps fall beside its middle, which goes halfway from one to the next. It ends in the snow about your legs, and sinks in behind you.
    const to = last as Sunk | null, X = to ? (x + to.p.x / PX * S) / 2 : x, Z = to ? (z + to.p.y / PX * S) / 2 : z, left = clamp(q.left * 1.5), near = Math.hypot(me.x - x, me.z - z);
    if (!to && n < 4 && near < 1.6) run.push({ x: me.x, z: me.z, deep: 0.03, left, far: q.far + near });
    run.push({ x: X, z: Z, deep: furrowAt(q.deep, q.left), left, born: (to ?? q).born, far: to ? (q.far + to.far) / 2 : q.far }); last = q;
    if (cell(x, z) === marked) continue; // (all of these have it already)
    marked = cell(x, z);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = marked + j * 16384 + i; if (!taken.has(k)) taken.set(k, n); }
  }
  end();
  return out;
}

/** Loose snow about a leg as it comes down or is dragged out: small lumps that fall straight back. `y`: the top of the snow; `c`: how light it is, 0..1. */
export function looseSnow(puffs: Puffs, x: number, y: number, z: number, way: number, depth: number, c: [number, number, number]) {
  const fx = -Math.sin(way), fz = -Math.cos(way), r = () => Math.random() - 0.5;
  for (let i = 0, n = Math.round(3 + 7 * depth); i < n; i++) {
    const v = 0.25 + Math.random() * 0.7 * (0.4 + depth), side = r() * 0.5;
    puffs.add(x + fx * 0.16 + r() * 0.22, y + 0.02 + Math.random() * 0.2 * depth, z + fz * 0.16 + r() * 0.22, fx * v - fz * side, 0.35 + Math.random() * 0.75 * depth, fz * v + fx * side, 0.45 + Math.random() * 0.25, 0.018 + Math.random() * 0.025, 0.05 + 0.05 * Math.random(), 0.75, c, 5);
  }
}
