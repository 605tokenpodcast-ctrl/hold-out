/**
 * A line that animals keep open through deep snow (a moose trail, a hare's runway), as it lies on the ground. The rules know
 * only the tiles it goes over; here its corners are rounded, it wanders a little, and it goes round what stands in its way.
 */
import { clamp, S } from './kit';
import { Noise } from '../../src/game/art/noise';
import type { Print } from '../../src/game/critter-spots';
import { PX } from './tracks';

/** Something it goes round: its middle and how far that reaches (metres). */
export interface Post { x: number; z: number; r: number }
/** Metres between the points of a way. */
export const STEP = 0.25;

export class Way {
  /** Its points, STEP apart along the tiles (metres). */
  readonly at: { x: number; z: number }[] = [];
  /** The middles of its tiles (metres). */
  readonly tiles: { x: number; z: number }[]; private upTo: number[] = [0];

  /** `wander`: how far it strays from the tiles' middles; `room`: how far it keeps its middle from a post's edge (metres). */
  constructor(tiles: { x: number; y: number }[], posts: Post[], o: { wander: number; room: number }, seed: number) {
    const L = this.tiles = tiles.map((t) => ({ x: (t.x + 0.5) * S, z: (t.y + 0.5) * S }));
    for (let i = 1; i < L.length; i++) this.upTo.push(this.upTo[i - 1] + Math.hypot(L[i].x - L[i - 1].x, L[i].z - L[i - 1].z));
    const noise = new Noise(seed), A = this.at, n = Math.ceil(this.upTo[L.length - 1] / STEP) + 1;
    for (let i = 0; i < n; i++) { const p = this.on(i * STEP); A.push({ x: p.x + (noise.at(i * 0.09, 3) - 0.5) * 2 * o.wander, z: p.z + (noise.at(i * 0.09, 40) - 0.5) * 2 * o.wander }); }
    const by = posts.filter((q) => A.some((p) => Math.abs(p.x - q.x) < q.r + o.room + 1 && Math.abs(p.z - q.z) < q.r + o.room + 1));
    for (let pass = 0; pass < 14; pass++) {
      const was = A.map((p) => ({ ...p }));
      for (let i = 1; i < n - 1; i++) { A[i].x = (was[i - 1].x + 2 * was[i].x + was[i + 1].x) / 4; A[i].z = (was[i - 1].z + 2 * was[i].z + was[i + 1].z) / 4; }
      if (pass > 5) for (const p of A) for (const q of by) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), least = q.r + o.room; if (d < least) { const k = least / Math.max(d, 0.001); p.x = q.x + (d ? dx * k : least); p.z = q.z + dz * k; } }
    }
  }
  /** The place `far` metres along the tiles' own middles, and the way it goes there. */
  private on(far: number) {
    const L = this.tiles, U = this.upTo; let i = 1; while (i < L.length - 1 && U[i] < far) i++;
    const a = L[i - 1], b = L[i], long = U[i] - U[i - 1], t = clamp((far - U[i - 1]) / long);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / long, dz: (b.z - a.z) / long };
  }
  /** Which way it goes at its point `i`: a metre along it. */
  way(i: number) { const A = this.at, a = A[Math.max(0, i - 1)], b = A[Math.min(A.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { dx: (b.x - a.x) / l, dz: (b.z - a.z) / l }; }
  /** A print the rules' side has set by the tiles (world pixels), moved to where the way itself goes; `near`: how far off its middle it stays, of 1. */
  carry(p: Print, near = 1): Print {
    const L = this.tiles, x = p.x / PX * S, z = p.y / PX * S; let best = Infinity, far = 0;
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i], long = this.upTo[i] - this.upTo[i - 1], t = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / long ** 2), d = Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z);
      if (d < best) { best = d; far = this.upTo[i - 1] + long * t; }
    }
    const from = this.on(far), i = Math.min(this.at.length - 1, Math.round(far / STEP)), to = this.at[i], w = this.way(i), side = ((x - from.x) * -from.dz + (z - from.z) * from.dx) * near;
    return { ...p, x: (to.x - w.dz * side) / S * PX, y: (to.z + w.dx * side) / S * PX, rot: p.rot + Math.atan2(w.dz, w.dx) - Math.atan2(from.dz, from.dx) };
  }
}
