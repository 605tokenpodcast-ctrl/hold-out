/**
 * Paths in the snow, worked out for painting (looks only, read from the sim): your own packed paths (#104), and in deep winter the
 * trenches and beds of the moose's yard and the hares' runways (owner, Dec 26). Phaser-free, so tests can check it.
 */
import type { Game } from '../sim/game';
import { snowCover } from '../sim/climate';
import { TRAIL_PACKED, TRAIL_SNOW } from '../sim/balance';
import { hash2 } from '../sim/rng';
import { runsWorn, runways } from '../sim/trapline';
import { yardOf, yardOn } from '../sim/yard';
import { yardSigns } from './far-look';

/** Tiles along each side of a painted piece of ground, and how far past its edges it looks so that pieces join. */
export const PIECE = 16, PAD = 2;
const TS = 16;
export type P = [number, number];
/** The middle line of a path, over the ground it covers (world px): its stretches, the patches it closes in, and tiles on their own. */
export interface Web { lines: [P, P][]; patches: [P, P, P, P][]; dots: P[]; tiles: P[] }
export interface Piece {
  /** Changes when what's to be painted does. */
  key: string;
  own: Web | null; yard: Web | null; runs: P[][]; beds: { x: number; y: number; a: number }[];
}

/** Tiles that touch run together; each one's middle a little off, so that nothing's ruled with a ruler. */
export function web(tiles: readonly P[], has: (x: number, y: number) => boolean, wob: number, salt: number): Web {
  const mid = (x: number, y: number): P => { const h = hash2(y * 4096 + x, salt); return [(x + 0.5) * TS + ((h & 255) / 255 - 0.5) * wob, (y + 0.5) * TS + (((h >> 8) & 255) / 255 - 0.5) * wob]; };
  const out: Web = { lines: [], patches: [], dots: [], tiles: tiles.map(([x, y]) => mid(x, y)) };
  for (const [x, y] of tiles) {
    const e = has(x + 1, y), s = has(x, y + 1), se = has(x + 1, y + 1), sw = has(x - 1, y + 1);
    if (e) out.lines.push([mid(x, y), mid(x + 1, y)]);
    if (s) out.lines.push([mid(x, y), mid(x, y + 1)]);
    // Across a corner only where there's no way round it.
    if (se && !e && !s) out.lines.push([mid(x, y), mid(x + 1, y + 1)]);
    if (sw && !s && !has(x - 1, y)) out.lines.push([mid(x, y), mid(x - 1, y + 1)]);
    if (e && s && se) out.patches.push([mid(x, y), mid(x + 1, y), mid(x + 1, y + 1), mid(x, y + 1)]);
    if (!e && !s && !se && !sw && !has(x - 1, y) && !has(x, y - 1) && !has(x - 1, y - 1) && !has(x + 1, y - 1)) out.dots.push(mid(x, y));
  }
  return out;
}

/** What there is to paint on the piece whose corner is tile (cx, cy) x PIECE; null for none. */
export function pieceAt(g: Game, cx: number, cy: number): Piece | null {
  if (snowCover(g.season) < TRAIL_SNOW) return null;
  const x0 = cx * PIECE - PAD, y0 = cy * PIECE - PAD, x1 = x0 + PIECE + 2 * PAD, y1 = y0 + PIECE + 2 * PAD, W = g.world.w;
  const within = (p: { x: number; y: number }) => p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1;
  const trail = g.s.trail ?? {}, yd = yardOn(g) ? yardOf(g) : null, own: P[] = [], trod: P[] = [], mine = (x: number, y: number) => g.inBounds(x, y) && (trail[g.idx(x, y)] ?? 0) >= TRAIL_PACKED, theirs = (x: number, y: number) => g.inBounds(x, y) && !!yd?.trod.has(g.idx(x, y));
  for (let y = Math.max(0, y0); y < Math.min(g.world.h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { if (mine(x, y)) own.push([x, y]); if (theirs(x, y)) trod.push([x, y]); }
  const runs = runsWorn(g) ? runways(g.world, g.s.slot).lines.filter((l) => l.some(within)) : [];
  if (!own.length && !trod.length && !runs.length) return null;
  const beds = trod.length ? yardSigns(g.world, g.s.slot).beds.filter(within) : [];
  return {
    key: `${own.map(([x, y]) => y * W + x).join(',')}|${trod.length}|${runs.length}`,
    own: own.length ? web(own, mine, 3, 0x9b) : null, yard: trod.length ? web(trod, theirs, 5, 0x9d) : null,
    runs: runs.map((l) => l.map((p) => web([[p.x, p.y]], () => false, 5, 0x8a).dots[0])),
    beds: beds.map((b) => ({ x: b.x * TS, y: b.y * TS, a: b.a })),
  };
}
