/**
 * The snow on a cabin's roof (#278): one load from eave to eave, lying on its moss (or on boughs, and over the poles that hold them down). Thin over the
 * ridge pole and thicker toward the eaves, where it creeps out in a soft rounded lip. A fire inside melts it back round the chimney, and in the
 * thaw it lets go of the ridge and slides. In the cabin's own metres (see `shelter` in camp.ts). Looks only.
 */
import * as THREE from 'three';
import { CHIMNEY } from './eye';
import { clamp, ease, mix } from './kit';

/** How much of a load there is, 0..1 by the snow that has fallen this year (`full`); how much of it the thaw has taken, 0..1 (`shed`). */
export interface Load { full: number; shed: number }
export const LOADED: Load = { full: 1, shed: 0 };
/**
 * The roof it lies on: how far out its eaves are and how high they are, how much higher the ridge is, and its front and back edges (z). `poles`: the
 * poles that hold the boughs down, by where they start at the ridge and end at the eaves (z), on the left and on the right.
 */
export interface Roof { out: number; eave: number; rise: number; front: number; back: number; poles: { from: number; to: readonly [number, number] }[]; /** No poles over it, and no log along its ridge: one of moss. */ smooth?: boolean }

/** Out from the plane the roof poles lie in (metres): the under side of the snow, down among the boughs; the least there is of it over them at the ridge (a little more at the eaves), so that nothing comes through; and just over the poles that hold them down, knots and all (`KNOTS`: straight up, at the ridge). */
const SEAT = 0.1, LEAST = 0.27, OVER = 0.39, KNOTS = 0.47;
/** How far up the slope from the ridge's middle the crest rounds over, and how high the snow lies over the ridge pole at the least. */
const CREST = 0.2, RIDGE = 0.5;
const wave = (x: number, y: number, k: number) => 0.55 * Math.sin(x * 1.9 + y * 1.1 + k) + 0.3 * Math.sin(x * 4.3 - y * 3.1 + k * 2.3) + 0.15 * Math.sin(x * 8.7 + y * 7.9 - k * 1.7);

/** `depth`: metres of it half way down the slope. `warm`: a fire is burning inside. `worn`: it lies unevenly on a roof that's going. `burnt`: the chimney has been on fire, and cleared a wide place round it. */
export function roofSnow(R: Roof, depth: number, load: Load, warm: boolean, worn: boolean, seed: number, burnt = false): THREE.BufferGeometry {
  const D = depth * mix(0.5, 1, load.full) * (1 - 0.4 * load.shed), slope = Math.atan2(R.rise, R.out), sn = Math.sin(slope), cs = Math.cos(slope), bare = load.shed * 0.5 * R.out;
  // Across: from the ridge out to near the eave, and then round the lip and in under it.
  const xs = [0, 0.13, 0.3, 0.52, 0.8, 1.05, 1.32, 1.6, 1.88, 2.18, 2.48, R.out - 0.03], lip = [72, 50, 25, -5, -45, -95].map((a) => a * Math.PI / 180), cols = (xs.length - 1 + lip.length) * 2 + 1, half = xs.length - 1 + lip.length;
  // Along: a row either side of each pole and one on it, a few between; and at each end it rounds off and tucks under.
  const rows: { at: (side: 0 | 1, t: number) => number; k: number; pole: number }[] = [], P = R.poles, end = 0.1 + 0.35 * D, caps = [100, 78, 55, 30, 8].map((a) => a * Math.PI / 180);
  const cap = (z: number, out: number, a: number) => rows.push({ at: (side, t) => z + out * (end * (Math.sin(a) - 1) + 0.05 + 0.04 * wave(t * 2.6 + side * 3, 0, seed + 4)), k: Math.max(0, Math.cos(a)) - (a > 1.6 ? 0.1 : 0), pole: 0 });
  for (const a of caps) cap(R.front, 1, a);
  P.forEach((p, i) => {
    const line = (side: 0 | 1, t: number, q = p) => q.from + (q.to[side] - q.from) * t;
    for (const [off, pole] of [[0.17, 0.25], [0, 1], [-0.17, 0.25]]) rows.push({ at: (side, t) => line(side, t) + off, k: 1, pole });
    if (i < P.length - 1) for (const u of [0.32, 0.5, 0.68]) rows.push({ at: (side, t) => mix(line(side, t), line(side, t, P[i + 1]), u), k: 1, pole: 0 });
  });
  for (const a of [...caps].reverse()) cap(R.back, -1, a);
  const pos = new Float32Array(rows.length * cols * 3), index: number[] = [];
  rows.forEach((row, j) => {
    for (let i = 0; i < cols; i++) {
      const c = i - half, side = c < 0 ? 0 : 1, sg = c < 0 ? -1 : 1, n = Math.abs(c), flat = Math.min(n, xs.length - 1), x = xs[flat], t = x / R.out, z = row.at(side, t);
      // How far the stones of a warm chimney have melted it back, further down the slope from them, where the water runs.
      const off = Math.hypot(Math.max(0, Math.abs(sg * x - CHIMNEY.x) - CHIMNEY.half[0] - (x > Math.abs(CHIMNEY.x) && sg === Math.sign(CHIMNEY.x) ? 0.22 : 0)), Math.max(0, Math.abs(z - CHIMNEY.z) - CHIMNEY.half[1])), melt = burnt ? ease(0.4, 0.95, off + 0.14 * wave(x * 3, z * 3, seed)) : warm ? ease(0.1, 0.42, off + 0.07 * wave(x * 3, z * 3, seed)) : 1;
      // Thin at the ridge and thick at the eaves, humped here and there; over a pole it's never less than covers it.
      const lump = D * (worn ? 0.34 : 0.16) * wave(x * 1.3 * sg, z * 1.2, seed + side), thick = Math.max(LEAST + 0.05 * t, 0.24 + D * mix(0.45, 1.2, ease(0, 1, t)) + lump, mix(LEAST, OVER, R.smooth ? 0 : row.pole * (1 - 0.6 * load.shed)));
      const kept = melt * (bare ? ease(bare - 0.18, bare + 0.3, x + 0.22 * wave(z * 1.1, 2, seed + 7)) : 1), up = SEAT + (thick - SEAT) * kept * row.k - (row.k * kept < 0.02 ? 0.05 : 0);
      const crest = ((R.smooth ? 0.36 : RIDGE) + 0.3 * D) * Math.exp(-((x / 0.26) ** 2)) * kept * row.k, low = R.rise / R.out * (Math.sqrt(x * x + CREST * CREST * kept) - x); // the crest rounded over
      let X = x, Y = R.eave + R.rise * (1 - x / R.out) + Math.max(Math.max(up / cs, crest) - low, !R.smooth && row.pole === 1 && kept > 0.5 ? KNOTS * kept : 0);
      if (n > flat) {
        // The lip: half a round, from its top face over and back in under the tips of the boughs.
        const a = lip[n - flat - 1], mid = (up + SEAT - 0.03) / 2, tall = Math.max(0.01, (up - SEAT + 0.03) / 2), reach = (0.13 + 0.55 * D + 0.16 * load.shed) * (1 + 0.3 * wave(z * 1.4, side * 5, seed + 9)) * clamp(row.k * 1.6), s = (x - up * sn) / cs + reach * Math.cos(a), h = mid + tall * Math.sin(a);
        X = s * cs + h * sn; Y = R.eave + R.rise - s * sn + h * cs - (0.12 * D + 0.1 * load.shed) * Math.cos(a) * clamp(row.k);
      }
      pos.set([sg * X, Y, z], (j * cols + i) * 3);
      if (i && j) { const q = j * cols + i; index.push(q - cols - 1, q - cols, q - 1, q - cols, q, q - 1); }
    }
  });
  return made(pos, index);
}

/** Snow capping the top of a chimney nobody has a fire under, `depth` deep on the roof below: heaped on its stones and dipping into its mouth. */
export function chimneySnow(depth: number, load: Load, seed: number): THREE.BufferGeometry | null {
  const h = Math.min(0.24, (0.05 + 0.6 * depth) * mix(0.5, 1, load.full)) * (1 - load.shed); if (h < 0.02) return null;
  const N = 18, rings: [number, number][] = [[1.0, -0.05], [1.05, 0.3], [0.98, 0.68], [0.8, 0.94], [0.58, 1], [0.38, 0.8], [0.24, 0.35], [0.0, 0.1]], [w, d] = CHIMNEY.half, pos = new Float32Array(rings.length * (N + 1) * 3), index: number[] = [];
  rings.forEach(([r, up], j) => { for (let i = 0; i <= N; i++) {
    // Squared off a little, as the stones under it are.
    const a = i % N / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sq = 1 / Math.pow(c ** 4 + s ** 4, 0.25), k = r * (1 + 0.05 * wave(c * 3, s * 3, seed));
    pos.set([CHIMNEY.x + c * sq * k * (w - 0.05), CHIMNEY.top - 0.02 + h * up * (1 + 0.18 * wave(c * 2, s * 2 + j, seed + 2)), CHIMNEY.z + s * sq * k * (d - 0.05)], (j * (N + 1) + i) * 3);
    if (i && j) { const q = j * (N + 1) + i; index.push(q - N - 2, q - 1, q - N - 1, q - N - 1, q - 1, q); }
  } });
  return made(pos, index);
}

function made(pos: Float32Array, index: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
