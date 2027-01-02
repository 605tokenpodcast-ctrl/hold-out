/**
 * Bare rock broken along its joints. The land's squares are a metre across, so a rocky knoll came out as round as a loaf; real granite comes away in slabs and blocks, each with a
 * top of its own, and a step down from one to the next. Here is how far each point of it goes up or down from the smooth ground (`Cuts` in land.ts holds them). Looks only.
 */
import type { Noise } from '../../src/game/art/noise';
import { S, clamp, ease, mix } from './kit';

/** Blocks of one size: how long and wide (metres), how much of the hill's own slope their tops keep, and how far one stands over the next at most. */
const SETS = [{ long: 3.1, wide: 1.9, keep: 0.5, by: 0.34, edge: 0.11 }, { long: 1.15, wide: 0.75, keep: 0.72, by: 0.12, edge: 0.08 }];
/** One block: where its middle is (metres) and the plane of its top. */
interface Block { x: number; z: number; y: number; gx: number; gz: number }
const hash = (a: number, b: number, c: number) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Joints run the same two ways all over the country, and nearly along the ground's own points: a step at a slant to those comes out fluted like a curtain. */
const A = Math.cos(0.06), B = Math.sin(0.06);

/** Smooth ground: its height and how it leans (metres up a metre) at a place in tiles. */
export interface Smooth { height(x: number, y: number): number; slope(x: number, y: number): [number, number] }
export class Ledges {
  private kept: Map<number, Block>[] = SETS.map(() => new Map());
  constructor(private land: Smooth, private noise: Noise, private seed: number) {}
  private block(set: number, i: number, j: number): Block {
    const all = this.kept[set], key = i * 65536 + j; let b = all.get(key); if (b) return b;
    const { long, wide, by } = SETS[set], r = (n: number) => hash(i, j, this.seed + set * 97 + n), u = (i + 0.5 + (r(1) - 0.5) * 0.5) * long, v = (j + 0.5 * (i & 1) + 0.5 + (r(2) - 0.5) * 0.5) * wide;
    const x = A * u - B * v, z = B * u + A * v, [gx, gz] = this.land.slope(x / S, z / S), keep = Math.max(SETS[set].keep, 1 - 0.55 / (long * Math.hypot(gx, gz) + 1e-3)); // (never a step too high to stride up)
    all.set(key, b = { x, z, y: set ? (r(3) - 0.5) * 2 * by : this.land.height(x / S, z / S) + (r(3) - 0.62) * 2 * by, gx: set ? (r(4) - 0.5) * 0.24 - gx * (1 - keep) : gx * keep + (r(4) - 0.5) * 0.16, gz: set ? (r(5) - 0.5) * 0.24 - gz * (1 - keep) : gz * keep + (r(5) - 0.5) * 0.16 });
    return b;
  }
  /** What one set of blocks comes to at a point (metres), stepping from each to the next over `edge`; and how near that step is, 1 at the joint itself. */
  private tops(set: number, x: number, z: number, out: [number, number]): void {
    const { long, wide, edge } = SETS[set], u = A * x + B * z, v = -B * x + A * z, i0 = Math.floor(u / long); let a: Block | null = null, n = Infinity;
    const near: Block[] = [];
    for (let i = i0 - 1; i < i0 + 2; i++) { const j0 = Math.floor(v / wide - 0.5 * (i & 1)); for (let j = j0 - 1; j < j0 + 2; j++) { const b = this.block(set, i, j), d = (b.x - x) ** 2 + (b.z - z) ** 2; near.push(b); if (d < n) { n = d; a = b; } } }
    const top = (b: Block) => b.y + b.gx * (x - b.x) + b.gz * (z - b.z), own = top(a!); let sum = own, all = 1, by = 1;
    for (const b of near) if (b !== a) {
      // How far it is to the line midway between the two: each is whole up to half a step from it.
      const dx = b.x - a!.x, dz = b.z - a!.z, l = Math.hypot(dx, dz), d = ((a!.x + b.x) / 2 - x) * dx / l + ((a!.z + b.z) / 2 - z) * dz / l; if (d > edge) continue;
      const w = 1 - ease(-edge / 2, edge / 2, d); sum += top(b) * w * 2; all += w * 2; by = Math.min(by, d / (edge * 0.6));
    }
    out[0] = sum / all; out[1] = clamp(1 - by);
  }
  /** How far up or down the rock is from the smooth ground at a place in tiles, where it's all rock. */
  at(x: number, y: number): number {
    const N = this.noise, X = x * S, Z = y * S, wx = (N.at(X * 0.45, Z * 0.45 + 9) - 0.5) * 0.3 + (N.at(X * 1.9 + 4, Z * 1.9) - 0.5) * 0.05, wz = (N.at(X * 0.45 + 31, Z * 0.45) - 0.5) * 0.3 + (N.at(X * 1.9, Z * 1.9 + 17) - 0.5) * 0.05;
    const broken = ease(0.40, 0.56, N.at(X * 0.055 + 3, Z * 0.055 + 40)), fine = ease(0.44, 0.60, N.at(X * 0.11 + 60, Z * 0.11)), h = this.land.height(x, y), o: [number, number] = [0, 0];
    this.tops(0, X + wx, Z + wz, o); let up = (o[0] - h) * mix(0.35, 1, broken) - 0.07 * o[1] ** 2;
    if (fine > 0) { this.tops(1, X + wx, Z + wz, o); up += fine * (o[0] - 0.035 * o[1] ** 2); }
    return 0.5 * Math.tanh(up / 0.5) + (N.at(X * 2.7 + 8, Z * 2.7) - 0.5) * 0.045;
  }
}
