/**
 * Creeks close to: the banks the water has cut, its bed of stones and the water itself. The land's squares are a metre across, too coarse for a bank a hand high with its lip hanging
 * over, so along a creek they're cut finer (`Cuts`, land.ts), and those pieces are made here, a chunk of the map at a time, with what they wear: turf to the lip, bare earth down the
 * face of it, gravel from the wet edge down. The water lies in it with its depth known at every corner, so it thins out to nothing at its edge, runs the way the creek does, and
 * breaks white where that falls. Looks only.
 */
import * as THREE from 'three';
import { S, clamp, ease, mix } from './kit';
import { mossTone } from './bogs';
import { CUTS, type Relief } from './land';
import { tiered } from './models';
import { stirred, type Lain } from './stones';
import type { Noise } from '../../src/game/art/noise';

const srgb = (v: string) => new THREE.Color(v).toArray() as [number, number, number];
const STONES = srgb('#7a7160'), WEED = srgb('#4f4a2c'), EARTH = srgb('#4b3a29'), PEAT = srgb('#33271c'), MOSS = srgb('#566327'), RUSTY = srgb('#6e3f24'), FACE = [0.17, 0.16, 0.145];

/** How many of their points they're drawn with: every one close to, every other one, every fourth. */
const STEPS = [1, 2, 4];
const tiers = (g: THREE.BufferGeometry, all: number[][]) => { let from = 0; const ix = new Uint32Array(all.reduce((n, l) => n + l.length, 0)); return tiered(g, ix, all.map((l) => { ix.set(l, from); from += l.length; return [from - l.length, l.length]; })); };

/** A corner of the land's squares as `Land.corner` tells it. */
type Corner = (i: number, j: number, out: Float32Array, o: number) => void;

/** The finely cut squares of a piece of the map (half tiles, `size` across), or null if it has none. `skip`: ones somebody else draws. */
export function banks(R: Relief, i0: number, j0: number, size: number, skip?: ReadonlySet<number>): THREE.BufferGeometry | null {
  const C = R.cuts, N = CUTS, W = R.w * 2, pos: number[] = [], nor: number[] = [], all: number[][] = STEPS.map(() => []), at: number[] = [], made = new Int32Array((size * N + 1) ** 2).fill(-1), squares: Squares = { nth: new Map(), runs: STEPS.map(() => [0]) };
  const is = (i: number, j: number) => C.has(i, j) && !skip?.has(j * W + i);
  const G = R.grid, n = R.n, K = S / N; // (`K`: metres between the points either side of one)
  const put = (x: number, y: number, h: number, nx: number, ny: number, nz: number) => { pos.push(x * S, h, y * S); nor.push(nx, ny, nz); at.push(x, y); return pos.length / 3 - 1; };
  const rock = brinks(R, i0, j0, size, is);
  for (let j = j0; j < j0 + size; j++) for (let i = i0; i < i0 + size; i++) {
    if (!is(i, j)) continue;
    const lay = (p: number, q: number): Lie => {
      const u = p / N, t = q / N, o = j * n + i, x = (i + u) / 2, y = (j + t) / 2, a = i * N + p, b = j * N + q; let h = 0, sx = 0, sy = 0;
      h = u + t <= 1 ? G[o] * (1 - u - t) + G[o + 1] * u + G[o + n] * t : G[o + n + 1] * (u + t - 1) + G[o + n] * (1 - u) + G[o + 1] * (1 - t);
      [sx, sy] = R.slope(x, y); sx += (C.fine(a + 1, b) - C.fine(a - 1, b)) / K; sy += (C.fine(a, b + 1) - C.fine(a, b - 1)) / K; const l = 1 / Math.sqrt(1 + sx * sx + sy * sy);
      return [x, y, h + C.point(i, j, p, q), -sx * l, l, -sy * l];
    };
    const point = (p: number, q: number, own = false) => { if (own) return put(...lay(p, q)); const k = ((j - j0) * N + q) * (size * N + 1) + (i - i0) * N + p; return made[k] < 0 ? made[k] = put(...lay(p, q)) : made[k]; };
    const least = R.boggy(i, j) ? 2 : 1, steps = rock?.has(j * W + i);
    STEPS.forEach((s, n) => { const e = Math.max(s, least), idx = all[n]; if (steps) { rock!.draw(i, j, n, point, lay, put, pos, idx); return; } for (let q = 0; q < N; q += e) for (let p = 0; p < N; p += e) { const a = point(p, q), b = point(p + e, q), c = point(p, q + e), d = point(p + e, q + e); idx.push(a, c, b, b, c, d); } });
    // A hem where it meets a plain square, so no light shows through the join.
    const hem = (to: [number, number], f: (k: number) => number) => { if (is(...to) && to[0] >= i0 && to[1] >= j0 && to[0] < i0 + size && to[1] < j0 + size) return; const low = Array.from({ length: N + 1 }, (_, k) => { if (k % least) return -1; const a = f(k); return put(at[a * 2], at[a * 2 + 1], pos[a * 3 + 1] - 0.08, nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2]); }); STEPS.forEach((s, n) => { const e = Math.max(s, least); for (let k = e; k <= N; k += e) { const a = f(k), b = f(k - e); all[n].push(b, low[k - e], a, a, low[k - e], low[k]); } }); };
    hem([i - 1, j], (k) => point(0, k)); hem([i, j + 1], (k) => point(k, N)); hem([i + 1, j], (k) => point(N, N - k)); hem([i, j - 1], (k) => point(N - k, 0));
    squares.nth.set(j * W + i, squares.nth.size); all.forEach((l, n) => squares.runs[n].push(l.length));
  }
  if (!all[0].length) return null;
  const g = new THREE.BufferGeometry(), many = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(many * 3), 3)); g.setAttribute('cover', new THREE.BufferAttribute(new Float32Array(many * 4), 4));
  let o = 0; all.forEach((l, n) => { squares.runs[n] = squares.runs[n].map((k) => k + o); o += l.length; });
  g.userData.at = Float32Array.from(at); g.userData.squares = squares; g.userData.brinks = rock?.moved; g.userData.faces = rock?.faces; return tiers(g, all);
}

/** Which way the corners at steps' brinks face: as the rock does, or, once snow lies, with the low steps rounded off, as it lies over those unbroken and bares only the high ones. */
export function faceBrinks(g: THREE.BufferGeometry, snowy: boolean) {
  const f = g.userData.faces as number[] | undefined, n = g.attributes.normal as THREE.BufferAttribute, out = g.userData.out as Out | undefined; if (!f?.length) return;
  for (let k = 0; k < f.length; k += 7) { const o = k + (snowy ? 4 : 1), at = out?.get(f[k]); if (at) for (let q = 0; q < 3; q++) at.was[3 + q] = f[o + q]; else n.setXYZ(f[k], f[o], f[o + 1], f[o + 2]); } n.needsUpdate = true;
}
/** Those of them that are back where the ground is cut to for now: for how many squares, and where they were and how they faced. */
export type Out = Map<number, { n: number; was: number[] }>;

/** Where a point is (tiles), how high (metres), and which way it faces. */
type Lie = [x: number, y: number, h: number, nx: number, ny: number, nz: number];
/** Of each corner that was moved to a step's brink how it would lie if it hadn't been: for whoever draws one of the squares it's on by the points the ground is cut to (`Land.hole`). */
export type Unmoved = Map<number, Lie>;
/**
 * Broken rock's steps, drawn as the lines they are. They run at any slant across the points the ground's cut to, and go down within less than the space between two of those: drawn with
 * the points where they are, every step came out as the teeth of a saw, the longer the fewer points there were. So the points next to a step go to its brink and its foot, for each of
 * the three steps of detail by itself, and each little square is halved along the step. Those on the edge to a square that isn't all rock, or to the next piece, stay where they are.
 */
function brinks(R: Relief, i0: number, j0: number, size: number, is: (i: number, j: number) => boolean) {
  const W = R.w * 2, N = CUTS, squares: number[] = []; for (let j = j0; j < j0 + size; j++) for (let i = i0; i < i0 + size; i++) if (is(i, j) && R.broken(i, j)) squares.push(j * W + i); if (!squares.length) return null;
  const own = new Set(squares), inside = (i: number, j: number) => i >= i0 && j >= j0 && i < i0 + size && j < j0 + size && own.has(j * W + i), moved: Unmoved = new Map(), faces: number[] = [] /* (see `faceBrinks`) */, to: [number, number, number, number] = [0, 0, 0, 0], C = R.cuts;
  const bent = (a: number, b: number, e: number) => { const h = 2 * C.fine(a, b); return Math.abs(C.fine(a - e, b) + C.fine(a + e, b) - h) > 0.045 || Math.abs(C.fine(a, b - e) + C.fine(a, b + e) - h) > 0.045; }; // (no step next to it: that's most of them, and quickly told)
  const nets = STEPS.map((e) => {
    const n = N / e, M = size * n + 1, x = new Float64Array(M * M), y = new Float64Array(M * M), up = new Float32Array(M * M).fill(NaN), went = new Uint8Array(M * M), falls = new Float32Array(M * M * 2), cell = S / 2 / n, k0 = (i: number, j: number) => (j - j0) * n * M + (i - i0) * n;
    for (const s of squares) { const i = s % W, j = (s - i) / W; for (let q = 0; q <= n; q++) for (let p = 0; p <= n; p++) {
      const k = k0(i, j) + q * M + p; if (x[k]) continue; x[k] = (i + p / n) / 2; y[k] = (j + q / n) / 2;
      const l = p ? 0 : -1, r = p < n ? 0 : 1, t = q ? 0 : -1, b = q < n ? 0 : 1; if (inside(i + l, j + t) && inside(i + r, j + t) && inside(i + l, j + b) && inside(i + r, j + b) && bent(i * N + p * e, j * N + q * e, e) && R.toBrink(x[k], y[k], cell, to)) { went[k] = 1; x[k] = to[0]; y[k] = to[1]; falls[k * 2] = to[2]; falls[k * 2 + 1] = to[3]; }
    } }
    // No little square may turn over: where points crowd in on a corner they go half as far, or not at all.
    const area = (a: number, b: number, c: number) => (x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a]), least = (0.5 / n) ** 2 * 0.02, home = (k: number, f: number) => { if (!went[k]) return; const p = k % M, q = (k - p) / M, hx = (i0 + p / n) / 2, hy = (j0 + q / n) / 2; x[k] = hx + (x[k] - hx) * f; y[k] = hy + (y[k] - hy) * f; if (!f) went[k] = 0; };
    const halves = (a: number): [boolean, boolean] => { const b = a + 1, c = a + M, d = c + 1; return [area(a, b, c) > least && area(b, d, c) > least, area(a, b, d) > least && area(a, d, c) > least]; };
    for (let pass = 0, bad = true; bad && pass < 4; pass++) { bad = false; for (const s of squares) { const i = s % W, a0 = k0(i, (s - i) / W); for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) { const a = a0 + q * M + p; if (!halves(a).some(Boolean)) { bad = true; for (const k of [a, a + 1, a + M, a + M + 1]) home(k, pass < 2 ? 0.5 : 0); } } } }
    return { n, M, x, y, up, went, falls, k0, halves, made: new Int32Array(M * M).fill(-1) };
  });
  const full = nets[0], near = 0.07 / S;
  return {
    moved, faces, has: (s: number) => own.has(s),
    draw(i: number, j: number, which: number, point: (p: number, q: number, own?: boolean) => number, lay: (p: number, q: number) => Lie, put: (...at: Lie) => number, pos: number[], idx: number[]) {
      const { n, M, x, y, up, went, falls, k0, halves, made } = nets[which], a0 = k0(i, j), e = N / n;
      const at = (p: number, q: number) => {
        const k = a0 + q * M + p; if (made[k] >= 0) return made[k]; const f = ((j - j0) * N + q * e) * full.M + (i - i0) * N + p * e, same = which && went[k] === full.went[f] && x[k] === full.x[f] && y[k] === full.y[f]; let v: number;
        if (!went[k] && (!which || same)) v = point(p * e, q * e); else if (same && full.made[f] >= 0) v = full.made[f]; else if (went[k]) { v = brink(x[k], y[k], falls[k * 2], falls[k * 2 + 1]); moved.set(v, lay(p * e, q * e)); } else v = point(p * e, q * e, true);
        up[k] = pos[v * 3 + 1] - R.plain(x[k], y[k]); return made[k] = v;
      };
      const brink = (X: number, Y: number, a: number, b: number) => { // (asked across the step it stands at, and along it: a higher one may run by)
        const over = (a: number, b: number) => (R.rock(X + a * near, Y + b * near) - R.rock(X - a * near, Y - b * near)) / (2 * near * S), s = over(a, b), t = over(-b, a), rx = a * s - b * t, ry = b * s + a * t, [gx, gy] = R.slope(X, Y);
        const way = (k: number): [number, number, number] => { const sx = gx + rx * k, sy = gy + ry * k, l = 1 / Math.sqrt(1 + sx * sx + sy * sy); return [-sx * l, l, -sy * l]; }, bare = way(1), v = put(X, Y, R.plain(X, Y) + R.rock(X, Y), ...bare);
        faces.push(v, ...bare, ...way(mix(0.3, 1, ease(0.45, 1.1, Math.hypot(rx, ry))))); return v;
      };
      for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) {
        const a = at(p, q), b = at(p + 1, q), c = at(p, q + 1), d = at(p + 1, q + 1), k = a0 + q * M + p, [one, other] = halves(k);
        if (other && (!one || Math.abs(up[k] - up[k + M + 1]) < Math.abs(up[k + 1] - up[k + M]) - 0.02)) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d);
      }
    },
  };
}
/** Where each of them is in its piece: the how manieth it is, and for each step of detail where the corners of that one start (and the last one's end). */
export interface Squares { nth: Map<number, number>; runs: number[][] }

const TONE = new Float32Array(3);
/** What they wear, this season. */
export function dressBanks(g: THREE.BufferGeometry, R: Relief, corner: Corner, N: Noise, damp = 0.25) {
  const at = g.userData.at as Float32Array, { position: P, normal: M, color, cover } = g.attributes, c = color.array as Float32Array, v = cover.array as Float32Array, D = new Float32Array(48), has = new Float32Array(7); let last = -1, bog = false;
  for (let k = 0; k < at.length / 2; k++) {
    const x = at[k * 2], y = at[k * 2 + 1], i = Math.min(R.w * 2 - 1, Math.floor(x * 2)), j = Math.min(R.h * 2 - 1, Math.floor(y * 2)), a = x * 2 - i, b = y * 2 - j;
    if (last !== j * 1000 + i) { last = j * 1000 + i; bog = R.boggy(i, j); for (let q = 0; q < 4; q++) corner(i + (q & 1), j + (q >> 1), D, q * 12); }
    for (let q = 0; q < 7; q++) has[q] = a + b <= 1 ? D[4 + q] * (1 - a - b) + D[16 + q] * a + D[28 + q] * b : D[40 + q] * (a + b - 1) + D[28 + q] * (1 - a) + D[16 + q] * (1 - b);
    if (bog || a === 0 && R.boggy(i - 1, j) || b === 0 && R.boggy(i, j - 1) || a === 0 && b === 0 && R.boggy(i - 1, j - 1)) { // (or its last row's)
      // A bog: moss over all of it, grass and sedge through that on the lawns, and peat where the water stands. (Nine and over: it's moss, and by how much over, how wet; under, how little of it.)
      const m = R.bog(x, y), moss = R.mossAt(x, y), s1 = N.at(x * 4.1 + 20, y * 4.1), sum = has[0] + has[1] + has[2] + has[3] || 1, turf = mix(0.5, 0.12, moss.on) * (1 - moss.wet), all = 9 + moss.wet * 0.9 * m - 0.4 * (1 - m), k0 = k * 4;
      mossTone(moss, 0.8 + 0.4 * s1, TONE, 0); for (let q = 0; q < 3; q++) c[k * 3 + q] = mix(has[4 + q], TONE[q], m);
      v[k0] = mix(has[0] / sum, 1 - turf, m) * all; v[k0 + 1] = mix(has[1] / sum, turf, m) * all; v[k0 + 2] = has[2] / sum * (1 - m) * all; v[k0 + 3] = has[3] / sum * (1 - m) * all; continue;
    }
    const rock = R.stony(i, j); // (broken rock wears what the ground round it does)
    const h = P.getY(k) - R.creekAt(x, y), m = R.inBrook(x, y), up = M.getY(k), by = ease(0.04, 0.2, m), s1 = N.at(x * 4.1 + 20, y * 4.1), s2 = N.at(x * 1.3, y * 1.3 + 60);
    // Gravel from the water up to where a high stream has left it, here more and there less; above that bare earth wherever it's too steep for turf.
    const bed = ease(0.20, 0.02, h + (s1 - 0.5) * 0.16 + (s2 - 0.5) * 0.14) * by, earth = ease(0.90, 0.66, up + (s1 - 0.5) * 0.1) * by * (1 - bed), keep = 1 - bed - earth, wet = ease(0.10, -0.03, h) * by;
    const weed = ease(0.5, 0.75, s2) * ease(-0.08, -0.3, h) * 0.7, sum = has[0] + has[1] + has[2] + has[3] || 1, all = 6 + wet, f = (0.8 + 0.4 * s1) ;
    v[k * 4] = (has[0] / sum * keep + earth * 0.55) * all; v[k * 4 + 1] = has[1] / sum * keep * all; v[k * 4 + 2] = has[2] / sum * keep * all; v[k * 4 + 3] = (has[3] / sum * keep + bed + earth * 0.45) * all;
    const mire = rock || by ? 0 : R.mire(x, y); if (mire) {
      // A pond's edge: black peat in the water and a hand's breadth above it, soaked; then wet moss, green with rusty hummocks in it, which thins out as it gets drier.
      const y0 = P.getY(k) + (s1 - 0.5) * 0.14 + (s2 - 0.5) * 0.12, peat = ease(0.2, 0.06, y0) * mire, soaked = ease(0.24, 0.0, y0) * mire, to = 6 + soaked * 0.75;
      const s3 = N.at(x * 2.6 + 70, y * 2.6 + 10), moss = ease(0.75, 0.3, y0 + (s3 - 0.5) * 0.7) * mire * 0.85, red = ease(0.56, 0.68, N.at(x * 3.4 + 7, y * 3.4 + 90));
      for (let q = 0; q < 3; q++) has[4 + q] = mix(mix(has[4 + q], mix(MOSS[q], RUSTY[q], red) * (0.75 + 0.5 * s1), moss), PEAT[q] * f, peat); v[k * 4] = mix(v[k * 4] / all, 1, peat) * to; for (let q = 1; q < 4; q++) v[k * 4 + q] = v[k * 4 + q] / all * (1 - peat) * to;
    }
    if (!by && !mire && R.pits.in(i, j)) {
      // Where a tree came up with its roots: bare dark soil with stones in it, leaves blown together in the bottom, or a little still water (drawn as a bog's is).
      const d = R.pits.at(x, y), deep = ease(-0.05, -0.28, d.up), raw = d.bare * (0.75 + 0.25 * ease(0.35, 0.6, s1)), leafy = deep * (1 - d.wet) * ease(0.35, 0.6, s2 * 0.5 + s1 * 0.5), to = d.wet > 0.02 ? 9 + 0.9 * d.wet : 6 + 0.35 * deep * (1 - leafy), k0 = k * 4, t = f * (1 - 0.45 * deep);
      for (let q = 0; q < 3; q++) has[4 + q] = mix(has[4 + q], mix(EARTH[q], PEAT[q], 0.6 * deep) * t, raw * (1 - 0.6 * leafy)); const own = [0.42 + 0.55 * leafy, 0, 0, 0.58 - 0.55 * leafy]; for (let q = 0; q < 4; q++) v[k0 + q] = mix(v[k0 + q] / all, d.wet > 0.02 ? +(q === 0) : own[q], d.wet > 0.02 ? 1 : raw) * to;
    }
    if (!by && !rock && v[k * 4 + 3] > 0.05 * all) { const on = R.beach(x, y) * v[k * 4 + 3] / all; if (on > 0) { const f = mix(1, R.sorted(x, y, P.getY(k)), on); for (let q = 0; q < 3; q++) has[4 + q] *= f; } }
    if (rock) {
      // A face too steep for soil is bare, as the ground's own shader has it elsewhere, and damp and dark, the more so late in the year. Soil and shade lie in the crack at its foot, and its brink is worn clean.
      const e = 0.5 / CUTS, C = R.cuts, dip = C.at(x - e, y) + C.at(x + e, y) + C.at(x, y - e) + C.at(x, y + e) - 4 * C.at(x, y), foot = ease(0.05, 0.22, dip), steep = ease(0.88, 0.7, up), t = (1 - 0.62 * foot) * (1 - ease(0.86, 0.6, up) * damp) * (1 + 0.12 * ease(-0.05, -0.2, dip));
      for (let q = 0; q < 3; q++) has[4 + q] = mix(has[4 + q], FACE[q], steep * 0.8) * t; for (const q of [0, 1, 3]) v[k * 4 + q] *= 1 - steep; v[k * 4 + 2] = mix(v[k * 4 + 2], all, steep);
      v[k * 4] += v[k * 4 + 2] * 0.5 * foot; v[k * 4 + 2] *= 1 - 0.5 * foot;
    }
    for (let q = 0; q < 3; q++) c[k * 3 + q] = has[4 + q] * keep + EARTH[q] * earth * f + mix(STONES[q], WEED[q], weed) * bed * f;
  }
  color.needsUpdate = cover.needsUpdate = true;
}

/** How many tiles to a side of the pieces the water is drawn in. */
const PIECE = 8;
/** How high the lowest of a creek's water stands over a lake's (metres): see `runs` in land.ts. */
const RUNS = 0.03;
/** The water over them, in pieces (`userData.parts`) that share one lot of corners: its height, and at each corner how deep it is, which way it runs and how fast (`aRun`), and how much the stones in it stir it (`aStir`). */
export function stream(R: Relief, stones: Lain[]): THREE.BufferGeometry | null {
  const parts = new Map<number, number[][]>(), across = Math.ceil(R.w / PIECE), C = R.cuts, N = CUTS, W = R.w * 2, H = R.h * 2, pos: number[] = [], run: number[] = [], all: number[][] = STEPS.map(() => []), wide = W * N + 1, made = new Int32Array(wide * (N + 1)).fill(-1), way = [0, 0, 0], stir: number[] = [], by = new Map<number, Lain[]>();
  for (const s of stones) if (s.top > -0.05) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const k = (Math.floor(s.y) + b) * R.w + Math.floor(s.x) + a, l = by.get(k); if (l) l.push(s); else by.set(k, [s]); }
  const runs = new Map<number, number[]>(), flow = (i: number, j: number) => { let v = runs.get(j * R.n + i); if (!v) { v = [0, 0, 0]; R.flowAt(i / 2, j / 2, v); runs.set(j * R.n + i, v); } return v; };
  // Where it comes out into a lake it runs on over that for a bit, always a little lower, and the shader thins it out by that: it mixes in, and doesn't end along a line.
  const level = (i: number, j: number) => { const v = R.creek[j * R.n + i]; return v < RUNS - 1e-4 ? RUNS * ease(0.1, 0.62, R.inBrook(i / 2, j / 2)) : v; };
  for (let j = 0; j < H; j++) { made.copyWithin(0, wide * N); made.fill(-1, wide); for (let i = 0; i < W; i++) { // (the row of points it shares with the squares before is kept)
    if (!C.has(i, j)) continue;
    // Which way it runs is asked at the square's corners only, and whether there's water in it at all.
    const o = j * R.n + i, E = [level(i, j), level(i + 1, j), level(i, j + 1), level(i + 1, j + 1)], L = [R.grid[o], R.grid[o + 1], R.grid[o + R.n], R.grid[o + R.n + 1]], F = [flow(i, j), flow(i + 1, j), flow(i, j + 1), flow(i + 1, j + 1)], here = by.get((j >> 1) * R.w + (i >> 1)) ?? [];
    if (Math.max(R.inBrook(i / 2, j / 2), R.inBrook(i / 2 + 0.5, j / 2), R.inBrook(i / 2, j / 2 + 0.5), R.inBrook(i / 2 + 0.5, j / 2 + 0.5), R.inBrook(i / 2 + 0.25, j / 2 + 0.25)) < 0.2) continue;
    const point = (p: number, q: number) => {
      const k = q * wide + i * N + p; if (made[k] >= 0) return made[k];
      const u = p / N, t = q / N, x = (i + u) / 2, y = (j + t) / 2, of = (a: number, b: number, c: number, d: number) => (u + t <= 1 ? a * (1 - u - t) + b * u + c * t : d * (u + t - 1) + c * (1 - u) + b * (1 - t)), top = of(E[0], E[1], E[2], E[3]);
      for (let m = 0; m < 3; m++) way[m] = of(F[0][m], F[1][m], F[2][m], F[3][m]);
      made[k] = pos.length / 3; pos.push(x * S, top, y * S); run.push(clamp(top - of(L[0], L[1], L[2], L[3]) - C.point(i, j, p, q), -1, 2), way[0], way[1], way[2]); stir.push(here.length ? stirred(here, x * S, y * S, way) : 0); return pos.length / 3 - 1;
    };
    const key = Math.floor(j / 2 / PIECE) * across + Math.floor(i / 2 / PIECE), part = parts.get(key) ?? parts.set(key, STEPS.map(() => [])).get(key)!;
    STEPS.forEach((e, n) => { for (let q = 0; q < N; q += e) for (let p = 0; p < N; p += e) {
      const a = point(p, q), b = point(p + e, q), c = point(p, q + e), d = point(p + e, q + e), deep = Math.max(run[a * 4], run[b * 4], run[c * 4], run[d * 4]), high = Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]);
      if (deep > -0.03 && high > -0.05) { all[n].push(a, c, b, b, c, d); part[n].push(a, c, b, b, c, d); }
    } });
  } }
  if (!all[0].length) return null;
  const g = new THREE.BufferGeometry(), up = new Float32Array(pos.length); for (let k = 1; k < up.length; k += 3) up[k] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 4)); g.setAttribute('aStir', new THREE.Float32BufferAttribute(stir, 1));
  g.userData.parts = [...parts.values()].filter((l) => l[0].length).map((l) => {
    const one = new THREE.BufferGeometry(), box = one.boundingBox = new THREE.Box3(), v = new THREE.Vector3(); for (const [k, a] of Object.entries(g.attributes)) one.setAttribute(k, a);
    for (const list of l) for (const k of list) box.expandByPoint(v.fromArray(pos, k * 3)); one.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return tiers(one, l);
  });
  return tiers(g, all);
}
