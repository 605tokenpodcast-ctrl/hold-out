/**
 * The hole a tree leaves when the wind pulls it over, roots and all: as wide as the earth that stands up in those (logs.ts), steep under that and shallower on its far side, with what fell off it heaped
 * along its edge. Bare dark soil and last year's leaves in it, and in some a little black water. Worked out from the map alone; land.ts cuts the ground to it and banks.ts paints it. Looks only.
 */
import { ease } from './kit';
import { hashXY, type Noise } from '../../src/game/art/noise';
import type { WorldObject } from '../../src/sim/world';

const S = 2;
/** Where on its tile a thing stands (in tiles), which way it's turned, its bits of luck, and how big a fallen tree is. */
export function lie(o: Pick<WorldObject, 'x' | 'y' | 'id'>) {
  const h = hashXY(o.x, o.y, o.id), k = 0.27;
  return { h, x: o.x + 0.5 + ((h & 15) / 15 - 0.5) * 2 * k, z: o.y + 0.5 + (((h >>> 4) & 15) / 15 - 0.5) * 2 * k, r: ((h >>> 13) & 63) / 63 * 6.283, s: 0.85 + (((h >>> 8) & 31) / 31) * 0.35 };
}
/** Whether a fallen tree was pulled up by its roots (`torn` in logs.ts). */
export const uprooted = (id: number) => id % 5 === 4;

/** What's at a spot: how far down it goes (metres; above nought: what was thrown out), how bare it is, and how deep in the water (0..1 each). */
export interface Dug { up: number; bare: number; wet: number }
interface Pit { x: number; y: number; c: number; n: number; s: number; floor: number; wet: boolean }
/** How deep it goes, and its middle's place along the tree and half its length and width (metres, in a tree of size one). */
const DEEP = 0.36, AT = -1.98, LONG = 0.74, WIDE = 1.12, REACH = 1.75;

export class Pits {
  readonly all: Pit[] = []; private near = new Map<number, Pit[]>(); private out: Dug = { up: 0, bare: 0, wet: 0 };
  /** `ok`: whether a tile may be dug in. `land`: how high it lies there without this. */
  constructor(private w: number, objects: readonly WorldObject[], ok: (x: number, y: number) => boolean, private land: (x: number, y: number) => number, private N: Noise) {
    for (const o of objects) {
      if (o.type !== 'deadfall' || !uprooted(o.id)) continue;
      const { x: x0, z: y0, r, s, h } = lie(o), c = Math.cos(r), n = Math.sin(r), x = x0 + AT * s * c / S, y = y0 - AT * s * n / S; let fine = true; const e = REACH * s / S;
      for (let b = Math.floor(y - e); fine && b <= y + e; b++) for (let a = Math.floor(x - e); fine && a <= x + e; a++) fine = ok(a, b);
      if (!fine || this.all.some((p) => Math.hypot(p.x - x, p.y - y) < 2 * REACH * 1.2 / S)) continue; const d = 0.35, sx = (land(x + d, y) - land(x - d, y)) / (2 * d * S), sy = (land(x, y + d) - land(x, y - d)) / (2 * d * S), steep = Math.hypot(sx, sy); if (steep > 0.34) continue;
      const pit: Pit = { x, y, c, n, s, floor: land(x, y) - DEEP * s - steep * 0.35, wet: steep < 0.17 && (h >>> 27) % 5 < 3 }; this.all.push(pit);
      for (let b = Math.floor((y - e) * 2); b <= (y + e) * 2; b++) for (let a = Math.floor((x - e) * 2); a <= (x + e) * 2; a++) { const k = b * w * 2 + a, l = this.near.get(k); if (l) l.push(pit); else this.near.set(k, [pit]); }
    }
  }
  /** Whether a square (half tiles) has any of one in it. */
  in(i: number, j: number): boolean { return this.near.has(j * this.w * 2 + i); }
  /** What's at a place in tiles. The same object each time. */
  at(x: number, y: number): Dug {
    const D = this.out, N = this.N; D.up = D.bare = D.wet = 0; const list = this.near.get(Math.floor(y * 2) * this.w * 2 + Math.floor(x * 2)); if (!list) return D;
    for (const p of list) {
      const dx = (x - p.x) * S / p.s, dy = (y - p.y) * S / p.s, along = dx * p.c - dy * p.n, across = dx * p.n + dy * p.c, rag = (N.at(x * 2.3 + 14, y * 2.3 + 5) - 0.5) * 0.44 + (N.at(x * 6.1 + 3, y * 6.1 + 44) - 0.5) * 0.22;
      const d = Math.hypot(along / LONG, across / WIDE) + rag, under = ease(0.66, 0.44, along) * ease(REACH - 0.02, REACH - 0.30, Math.hypot(along, across)); if (d > 1.6 || under <= 0) continue; // (`under`: the ground under the trunk itself never came up)
      const in_ = ease(1.10, 0.48, d) * under, base = this.land(x, y), lumps = (N.at(x * 9 + 50, y * 9) - 0.5) * 0.07 * (1 - ease(0.75, 0.95, in_) * (p.wet ? 1 : 0.4)), heap = 0.085 * ease(0.80, 1.15, d) * ease(1.6, 1.15, d) * under * (0.1 + 1.5 * N.at(x * 3.1 + 9, y * 3.1 + 61));
      D.up += Math.max(-0.6, (p.floor - base) * in_) + lumps * ease(1.3, 0.9, d) * under + heap; D.bare = Math.max(D.bare, ease(1.42, 0.98, d) * under); if (p.wet) D.wet = Math.max(D.wet, ease(0.60, 0.94, in_));
    }
    return D;
  }
}
