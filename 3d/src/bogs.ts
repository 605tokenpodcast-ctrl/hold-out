/**
 * Bogs: cushions of peat moss a stride across and knee high at most, green, ochre and wine red, each where it has grown up on the dead moss of the years before, and between them
 * low wet lawns and black peat with the water standing in it. Worked out from the map alone; land.ts cuts the ground to it and banks.ts paints it. Looks only.
 */
import * as THREE from 'three';
import { clamp, ease, mix } from './kit';
import type { Noise } from '../../src/game/art/noise';
import { hash2 } from '../../src/sim/rng';

/** How far apart the cushions stand (tiles), and how high the highest are and how low the water lies in the hollows (metres). */
const APART = 0.74, HIGH = 0.34, LOW = 0.10;
/** What's at a spot: how high it stands (metres), how much of a cushion it is (0..1), which one's (0..1, for its colour), and how wet. */
export interface Moss { up: number; on: number; which: number; wet: number }

/** The cushions of a map: each one's middle, one over how wide it is, how high, and its colour. */
export class Cushions {
  private of: Float32Array; private across: number;
  constructor(w: number, h: number, private seed: number, private N: Noise) { this.across = Math.ceil(w / APART) + 3; this.of = new Float32Array(this.across * (Math.ceil(h / APART) + 3) * 5); }
  /** Worked out as it's first asked for. None: no height. */
  private one(i: number, j: number): number {
    const o = ((j + 1) * this.across + i + 1) * 5, A = this.of; if (A[o + 2]) return o;
    const q = hash2(hash2(this.seed ^ 0xb06, i), j), r = (q & 255) / 255, x = (i + 0.5 + (((q >>> 8) & 255) / 255 - 0.5) * 0.75) * APART, y = (j + 0.5 + (((q >>> 16) & 255) / 255 - 0.5) * 0.75) * APART, many = this.many(x, y);
    A[o] = x; A[o + 1] = y; A[o + 2] = 1 / ((0.40 + 0.24 * r) * (0.8 + 0.2 * many)); A[o + 3] = (q >>> 24) / 255 > 0.35 + 0.6 * many ? 0 : HIGH * (0.42 + 0.58 * ((q >>> 5) & 63) / 63) * (0.55 + 0.45 * many); A[o + 4] = ((q >>> 11) & 127) / 127; return o;
  }
  /** Close together in some places, and in others few and low, on a level lawn. */
  private many(x: number, y: number) { return ease(0.30, 0.52, this.N.at(x * 0.16 + 81, y * 0.16 + 13)); }
  /** What's at a place in tiles; `flat`: how level the land lies there (0..1), for no water stands on a slope. The same each time. */
  at(x: number, y: number, flat: number, out: Moss): Moss {
    const { N, of: A } = this, i = Math.floor(x / APART), j = Math.floor(y / APART), wx = x + (N.at(x * 1.7 + 5, y * 1.7 + 33) - 0.5) * 0.34, wy = y + (N.at(x * 1.7 + 61, y * 1.7 + 8) - 0.5) * 0.34; let sum = 0, best = 0; out.which = 0.5;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const o = this.one(i + a, j + b), dx = (wx - A[o]) * A[o + 2], dy = (wy - A[o + 1]) * A[o + 2], d = dx * dx + dy * dy; if (d >= 1 || !A[o + 3]) continue;
      const h = A[o + 3] * (1 - d) ** 2 * (1 + 0.9 * d); sum += h * h * h; if (h > best) { best = h; out.which = A[o + 4]; }
    }
    const up = Math.cbrt(sum), sunk = up < 0.05 && flat ? ease(0.54, 0.40, N.at(x * 0.55 + 19, y * 0.55 + 47)) * ease(0.05, 0.0, up) * flat : 0;
    out.on = ease(0.03, 0.12, up); out.wet = sunk; out.up = up - LOW * ease(0, 0.62, sunk) + (N.at(x * 2.9 + 3, y * 2.9) - 0.5) * 0.05 * (1 - sunk); return out;
  }
}

const srgb = (v: string) => new THREE.Color(v).toArray() as [number, number, number];
/** Their colours: the lawn between, black peat, and the cushions', each of which is one of these (a few are heaped with dry reindeer moss and heather). */
const LAWN = srgb('#5f5a33'), PEAT = srgb('#2b2018'), TOPS = ['#6a6433', '#7a5b34', '#623026', '#7a4630', '#565b2e', '#80703f'].map(srgb);
/** What colour it is there, into `c`; `f`: lighter and darker by the grain. */
export function mossTone(m: Moss, f: number, c: Float32Array, o: number) {
  const k = clamp(m.which) * (TOPS.length - 0.01), a = TOPS[Math.floor(k)], b = TOPS[(Math.floor(k) + 2) % TOPS.length], t = 0.3 * (k % 1);
  for (let q = 0; q < 3; q++) c[o + q] = mix(mix(LAWN[q], mix(a[q], b[q], t), m.on), PEAT[q], m.wet) * f;
}
