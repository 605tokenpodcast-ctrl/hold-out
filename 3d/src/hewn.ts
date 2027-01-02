/**
 * The logs of a cabin's walls, as trees are: each as thick as it grew, butt to one end and tip to the other, a little bowed and sagging, and laid butt on tip so that
 * the wall comes out level. What's between two of them is a seam that wanders, with moss driven into it, more here and less there. They're drawn with a picture of
 * peeled trunks (../art/blender/hewn), four of them one over the other, each half way round and LONG metres along.
 */
import * as THREE from 'three';
import { TIMBER, clamp, rand, type Grain } from './kit';

const smooth = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const LONG = 3.125, BANDS = 4;
/** How much of the picture's own brightness is left to them: it's lighter than the strip of wood that all else in camp is made of. */
const SHADE = 0.95;
/** How high the seam under each log of a wall is (the one over it is the next one's), `s` metres along from the middle of the wall. */
export type Seam = (j: number, s: number) => number;
/** `half`: half how long the wall is (metres); `rise`: what a log is high, on the whole; `top`: which seam is level again (a roof or a gable lies on that); `calm`: how much each one wanders, 1 if it isn't said. */
export function seams(seed: number, half: number, top: number, rise = 0.25, calm: (j: number) => number = () => 1, foot = true): Seam {
  const r = rand(seed * 17 + 3), K = Array.from({ length: top + 6 }, () => [r() * 2 - 1, r() * 6.28, r() * 6.28, 0.6 + 0.8 * r()]);
  return (j, s) => {
    const k = (j >= top || foot && j <= 0) ? 0 : calm(j), [e, a, c, lean] = K[j + 3] ?? K[0], t = s / half;
    return j * rise + k * (0.026 * e + (j % 2 ? 0.014 : -0.014) * lean * t + 0.011 * Math.sin(t * 2.2 + a) + 0.0045 * Math.sin(s * 4.7 + c));
  };
}

/** What one is like: its line from end to end (level; its heights come from the seams), and half how thick it is from side to side. */
export interface Hewn {
  from: [x: number, z: number]; to: [x: number, z: number]; low: (s: number) => number; high: (s: number) => number;
  /** How far along its wall it starts (metres from the middle), for the seams. */
  at: number; deep: number; seed: number; color: THREE.ColorRepresentation;
  /** Only the side toward this, if it's seen from there alone. */
  face?: [x: number, z: number];
  /** Metres between its rings, and how many corners each has. */
  ring?: number; sides?: number; bow?: number;
}
/** One log: its side, and its two sawn ends if `ends` says what wood they're of. */
export function hewn(L: Hewn, ends?: Grain): { side: THREE.BufferGeometry; ends: THREE.BufferGeometry | null } {
  const r = rand(L.seed), [x0, z0] = L.from, [x1, z1] = L.to, len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len;
  let ox = -dz, oz = dx; if (L.face && ox * L.face[0] + oz * L.face[1] < 0) { ox = -ox; oz = -oz; } // out: to the one side of it
  const n = L.sides ?? (L.face ? 8 : 12), inner = Math.max(2, Math.ceil(len / (L.ring ?? 0.22))), span = L.face ? Math.PI * 1.06 : Math.PI * 2, band = Math.floor(r() * BANDS), off = r() * LONG, back = r() < 0.5, over = r() < 0.5, bow = (L.bow ?? 0.012) * (r() * 2 - 1), ph = r() * 6.28, lit = 0.86 + 0.26 * r(), warm = r() - 0.5;
  const rows: [s: number, wide: number][] = []; if (ends) rows.push([0, 0.9], [0.014, 0.985]); for (let i = 0; i <= inner; i++) rows.push([ends ? 0.04 + (len - 0.08) * i / inner : len * i / inner, 1]); if (ends) rows.push([len - 0.014, 0.985], [len, 0.9]);
  const pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], c = new THREE.Color(L.color), m = n + 1;
  for (const [s, wide] of rows) {
    const lo = L.low(L.at + s), hi = L.high(L.at + s), mid = (lo + hi) / 2, tall = (hi - lo) / 2 * 1.035 * wide, t = s / len, deep = L.deep * wide * (1 + 0.035 * Math.sin(s * 2.1 + ph) + 0.02 * Math.sin(s * 6.3 + ph * 2)), side = bow * Math.sin(Math.PI * t) + 0.003 * Math.sin(s * 5.1 + ph);
    for (let i = 0; i <= n; i++) {
      const q = (0.5 - i / n) * span, C = Math.cos(q), N = Math.sin(q), lump = 1 + 0.018 * Math.sin(q * 3 + s * 1.7 + ph) + 0.012 * Math.sin(q * 5 - s * 2.9 + ph); // q: 0 straight out, up over it
      const o = deep * C * lump + side; pos.push(x0 + dx * s + ox * o, mid + tall * N * lump, z0 + dz * s + oz * o);
      let f = 0.5 - q / Math.PI; f = f < 0 ? -f : f > 1 ? 2 - f : f; if (over) f = 1 - f; uv.push(((back ? -s : s) + off) / LONG, (band + 0.03 + 0.94 * f) / BANDS);
      // Dark where its neighbours lie on it and under it; and no two of them weathered alike.
      const dark = 1 - 0.58 * clamp((Math.abs(N) - 0.55) / 0.45) ** 1.4, k = SHADE * lit * dark * (0.93 + 0.12 * Math.sin(s * 1.9 + ph)); col.push(c.r * k * (1 + 0.1 * warm), c.g * k, c.b * k * (1 - 0.14 * warm));
    }
  }
  // (Which way round a face's corners go depends on the side it's built to.)
  const flip = (ox * -dz + oz * dx) < 0; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * m + i, b = a + 1, d = a + m, e = d + 1; if (flip) ix.push(a, d, b, b, d, e); else ix.push(a, b, d, b, e, d); }
  const made = (p: number[], u: number[], k: number[], x: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.setIndex(x); g.computeVertexNormals(); g.userData.laid = true; return g; };
  const side = made(pos, uv, col, ix);
  if (!L.face) { const N = side.attributes.normal, p = new THREE.Vector3(), q = new THREE.Vector3(); for (let j = 0; j < rows.length; j++) { const a = j * m, b = a + n; p.fromBufferAttribute(N, a).add(q.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, p.x, p.y, p.z); N.setXYZ(b, p.x, p.y, p.z); } }
  if (!ends) return { side, ends: null };
  const P: number[] = [], U: number[] = [], K: number[] = [], X: number[] = [], e = new THREE.Color(ends.ends);
  for (const s of [0, 1]) {
    const row = (s ? rows.length - 1 : 0) * m, base = P.length / 3, k = 0.72 + 0.4 * r(), turn = r() * 6.28, mid = [0, 0, 0]; for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) mid[d] += pos[(row + i) * 3 + d] / n;
    P.push(mid[0] + dx * (s ? 0.004 : -0.004), mid[1], mid[2] + dz * (s ? 0.004 : -0.004)); U.push(TIMBER.endU, TIMBER.endV[ends.end]); K.push(e.r * k, e.g * k, e.b * k);
    for (let i = 0; i < n; i++) { const p = (row + i) * 3, a = i / n * 6.2832 + turn; P.push(pos[p], pos[p + 1], pos[p + 2]); U.push(TIMBER.endU + Math.cos(a) * TIMBER.endR * 0.2425, TIMBER.endV[ends.end] + Math.sin(a) * TIMBER.endR * 0.485); K.push(e.r * k, e.g * k, e.b * k); }
    for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + (i + 1) % n; if (!!s !== flip) X.push(base, a, b); else X.push(base, b, a); }
  }
  return { side, ends: made(P, U, K, X) };
}

/** Moss and clay driven into a seam between two logs, from one place along the wall to another: it bulges where there was much of it, and here and there it has dropped out. `out`: how far from the logs' middle line its edges lie (metres), and it stands out from there by as much again, or hardly. */
export function stuffed(from: [x: number, z: number], to: [x: number, z: number], at: number, y: (s: number) => number, face: [x: number, z: number], out: number, bulge: number, seed: number): THREE.BufferGeometry {
  const r = rand(seed), len = Math.hypot(to[0] - from[0], to[1] - from[1]), dx = (to[0] - from[0]) / len, dz = (to[1] - from[1]) / len, n = Math.max(4, Math.round(len / 0.075)), pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], c = new THREE.Color(), dry = new THREE.Color('#4a3a26'), a = r() * 6, b = r() * 6, turn = -dz * face[0] + dx * face[1] < 0;
  for (let i = 0; i <= n; i++) {
    const s = len * i / n, much = clamp(0.55 + 0.33 * Math.sin(s * 3.1 + a) + 0.3 * Math.sin(s * 7.7 + b) + 0.5 * (r() - 0.5)), gone = smooth(much * 3), h = y(at + s), k = 0.62 + 0.6 * r();
    for (const q of [1, 0.45, -0.3, -1]) {
      const inn = Math.abs(q) === 1, o = out + (inn ? -0.012 : bulge * much * (0.7 + 0.6 * r()) - 0.02 * (1 - gone)), v = h + q * (0.02 + 0.016 * much) + (inn ? 0 : (r() - 0.6) * 0.012);
      pos.push(from[0] + dx * s + face[0] * o, v, from[1] + dz * s + face[1] * o); uv.push(s * 2, q); c.set('#5e5836').lerp(dry, clamp(0.5 + 0.5 * Math.sin(s * 1.9 + b) + 0.4 * (r() - 0.5))); const f = k * (inn ? 0.5 : q < 0 ? 0.8 : 1.05) * (0.45 + 0.55 * gone); col.push(c.r * f, c.g * f, c.b * f);
    }
  }
  for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { const p = i * 4 + q; if (turn) ix.push(p, p + 4, p + 1, p + 1, p + 4, p + 5); else ix.push(p, p + 1, p + 4, p + 1, p + 5, p + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
