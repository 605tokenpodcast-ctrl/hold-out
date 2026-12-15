/**
 * #115: moss you can see and tap. Clumps of feather and sphagnum moss lie on the forest floor and in
 * the bog, in the same places every time for a map (a hash of the tile, no randomness), more of them
 * where the ground is damp. They're painted into the ground (no sprites) and thin out under snow.
 * Looks only: gathering moss is still the ground action "Gather moss" on any forest or bog tile.
 */
import { hashXY } from './noise';

// Tile ids (src/sim/world.ts Tile).
const FOREST = 4, BOG = 6;

export interface Clump {
  /** Centre, in tiles (world tile units). */
  x: number; y: number;
  /** Radius across, in tiles (down is 0.8 of it). */
  r: number;
}

/** The moss clump on tile (tx, ty), if it has one. `damp` 0..1 is the sim's ground damp there (#42). */
export function mossClump(tiles: ArrayLike<number>, w: number, h: number, seed: number, tx: number, ty: number, damp = 0): Clump | null {
  if (tx < 0 || ty < 0 || tx >= w || ty >= h) return null;
  const t = tiles[ty * w + tx];
  if (t !== FOREST && t !== BOG) return null;
  const hh = hashXY(tx, ty, seed ^ 0x3055);
  const odds = (t === BOG ? 0.13 : 0.07) + 0.08 * Math.min(1, Math.max(0, damp));
  if ((hh & 1023) / 1024 >= odds) return null;
  const u = ((hh >>> 10) & 255) / 255, v = ((hh >>> 18) & 255) / 255;
  return { x: tx + 0.3 + 0.4 * u, y: ty + 0.3 + 0.4 * v, r: 0.2 + 0.1 * (((hh >>> 26) & 63) / 63) };
}

/** How much of the clumps still shows through the snow (1 bare ground .. 0 buried). */
export function mossShowing(snow: number): number {
  return Math.min(1, Math.max(0, 1 - (snow - 0.15) / 0.35));
}

/**
 * Where on a clump a point is: < 1 inside (0 at the heart), lumpy at the edge. `lump` is 0..1 noise
 * at the point, so the outline isn't a perfect oval.
 */
export function inClump(c: Clump, x: number, y: number, lump = 0.5): number {
  const dx = (x - c.x) / c.r, dy = (y - c.y) / (c.r * 0.8);
  return Math.hypot(dx, dy) + (lump - 0.5) * 0.45;
}
