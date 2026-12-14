/**
 * Fast tileable value noise for the art (not the sim): a 256×256 table of random values, sampled
 * with smooth interpolation. Looks only, so it never needs to match between players.
 */
const SIZE = 256, MASK = 255;

export class Noise {
  // Gradient (Perlin-style) noise: no square grain, unlike value noise.
  private perm = new Uint8Array(512);
  private gx = new Float32Array(SIZE);
  private gy = new Float32Array(SIZE);
  constructor(seed: number) {
    let s = (seed >>> 0) || 1;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    const p = Array.from({ length: SIZE }, (_, i) => i);
    for (let i = SIZE - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & MASK];
    for (let i = 0; i < SIZE; i++) { const a = rnd() * Math.PI * 2; this.gx[i] = Math.cos(a); this.gy[i] = Math.sin(a); }
  }
  /** Smooth noise in [0, 1] (mostly 0.2 to 0.8); one unit = one lattice cell. */
  at(x: number, y: number): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), w = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const P = this.perm, GX = this.gx, GY = this.gy;
    const X = xi & MASK, Y = yi & MASK;
    const a = P[P[X] + Y], b = P[P[X + 1] + Y], c = P[P[X] + Y + 1], d = P[P[X + 1] + Y + 1];
    const n00 = GX[a] * fx + GY[a] * fy, n10 = GX[b] * (fx - 1) + GY[b] * fy;
    const n01 = GX[c] * fx + GY[c] * (fy - 1), n11 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    const nx0 = n00 + (n10 - n00) * u, nx1 = n01 + (n11 - n01) * u;
    const v = 0.5 + (nx0 + (nx1 - nx0) * w) * 1.15;
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }
  /** Sampled on a rotated lattice, which hides value noise's square grain when contrast is high. */
  atR(x: number, y: number): number {
    return this.at(0.8 * x - 0.6 * y + 31.7, 0.6 * x + 0.8 * y + 11.3);
  }
  /** Two octaves, still in [0, 1]. */
  at2(x: number, y: number): number {
    return this.at(x, y) * 0.67 + this.at(x * 2.03 + 17.1, y * 2.03 + 5.3) * 0.33;
  }
}

/** A cheap integer hash for scattering little details (flowers, pebbles, sparkles). */
export function hashXY(x: number, y: number, seed = 0): number {
  let h = Math.imul(x ^ 0x27d4eb2d, 0x9e3779b1) ^ Math.imul(y + 0x165667b1 + seed, 0x85ebca77);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return h >>> 0;
}
