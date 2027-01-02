/**
 * Snow lying on what stands about a camp: a ridge along each pole, as far as it's level enough, broken where it has slid off; on a stack of wood, along each piece that the sky sees.
 * How deep it is goes by how much lies on the ground. Shapes only: the camp (./camp.ts) says what has any, and its snow is the ground's own.
 */
import * as THREE from 'three';
import { TARP, lain } from './cloth';
import { clamp, type V } from './kit';

/** A pole: from where to where, how thick at the one end and the other (half of it, metres), and where along it there's none (0 to 1, and how far to either side): what hangs there was put up since. */
export interface Pole { a: V; b: V; r: number; r2?: number; bare?: readonly number[] }
/** How deep it lies on a broad thing, by how much there is on the ground (0 to 1), in steps, so that what stands in it is only made again at each. */
export const lies = (cover: number) => (cover > 0.97 ? 3 : cover > 0.7 ? 2 : cover > 0.4 ? 1 : 0);
export const DEEP = [0, 0.055, 0.11, 0.16] as const;

const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sway = (x: number, k: number) => 0.5 * Math.sin(x * 3.1 + k) + 0.3 * Math.sin(x * 7.7 + k * 2.3) + 0.2 * Math.sin(x * 17.3 - k * 1.7);
/** Its colour: paler than the shade it has at its edge (`low`: 0 on top, 1 there), times the ground's white, which the mesh is given. */
const shade = (low: number): V => [0.72 * (1 - 0.3 * low), 0.77 * (1 - 0.26 * low), 0.85 * (1 - 0.2 * low)];
/** How steep a pole may lie before none stays (its rise over its length). */
const STEEP = [0.35, 0.6] as const;

/** All the ridges on these poles in one shape; null where there are none. */
export function ridges(poles: readonly Pole[], deep: number, seed: number): THREE.BufferGeometry | null {
  const pos: number[] = [], col: number[] = [], ix: number[] = []; if (!deep) return null;
  poles.forEach(({ a, b, r, r2 = r, bare = [] }, n) => {
    const d = b.map((v, i) => v - a[i]) as V, long = Math.hypot(...d), flat = Math.hypot(d[0], d[2]), lean = 1 - ease(STEEP[0], STEEP[1], Math.abs(d[1]) / long); if (lean < 0.05 || long < 0.1) return;
    const k = seed * 1.7 + n * 2.9, sx = -d[2] / flat, sz = d[0] / flat, N = Math.max(4, Math.round(long / 0.075)), from = pos.length / 3; // (sx, sz: level, across it)
    for (let i = 0; i <= N; i++) {
      // Close at the ends, where it rounds off.
      const t = 0.5 - 0.5 * Math.cos(Math.PI * i / N) * (0.25 + 0.75 * Math.abs(Math.cos(Math.PI * i / N)) ** 0.4), s = t * long, R = r + (r2 - r) * t, full = Math.min(deep, 1.5 * R + 0.014), w = sway(s * 1.6, k), gone = ease(0.3, 0.62, sway(s * 0.95, k + 4)) * (deep > 0.1 ? 0.85 : 1);
      let much = lean * (1 - gone) * Math.sqrt(clamp(Math.min(s, long - s) / (full * 0.9))); for (const q of bare) much *= ease(0.045, 0.1, Math.abs(q - t) * long);
      // Up it goes on the wood from either side, a little out over it, and round. Where there's none all of it is inside the wood.
      const h = full * (0.86 + 0.3 * w) * much, off = 0.12 * full * Math.sin(s * 9 + k), wide = R * 0.9 + 0.18 * h, low = R * 0.42, top = R * 0.55 + (R * 0.45 + h) * Math.min(1, much * 3);
      const across: [number, number, number][] = [[-R * 0.8 * (much > 0.02 ? 1 : 0.5), low - 0.1 * h, 1], [-wide * (0.3 + 0.7 * Math.min(1, much * 2.5)), low + 0.42 * (top - low), 0.55], [-wide * 0.62, low + 0.86 * (top - low), 0.1], [off * 0.4, top, 0]];
      for (const [x, y, e] of [...across, ...across.slice(0, 3).reverse().map(([x, y, e]): [number, number, number] => [-x, y, e])]) { pos.push(a[0] + d[0] * t + sx * x, a[1] + d[1] * t + y, a[2] + d[2] * t + sz * x); col.push(...shade(e)); }
      if (i) for (let j = 0; j < 6; j++) { const q = from + i * 7 + j, p = q - 7; ix.push(p, p + 1, q, q, p + 1, q + 1); }
    }
  });
  return ix.length ? made(pos, col, ix) : null;
}
function made(pos: number[], col: number[], ix: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/** How high a shape's top is over a place (`x`, `z`); -Infinity where it isn't. */
function topAt(g: THREE.BufferGeometry, x: number, z: number): number {
  const p = g.attributes.position, I = g.index, n = I ? I.count : p.count; let top = -Infinity;
  for (let t = 0; t < n; t += 3) {
    const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2, ax = p.getX(a) - x, bx = p.getX(b) - x, cx = p.getX(c) - x; if (ax > 0 && bx > 0 && cx > 0 || ax < 0 && bx < 0 && cx < 0) continue;
    const az = p.getZ(a) - z, bz = p.getZ(b) - z, cz = p.getZ(c) - z, area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(area) < 1e-9) continue;
    const u = (bx * cz - cx * bz) / area, v = (cx * az - ax * cz) / area; if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) top = Math.max(top, p.getY(a) * u + p.getY(b) * v + p.getY(c) * (1 - u - v));
  }
  return top;
}
/** Of a stack of wood that runs along z, what the sky sees of each piece: as poles, for snow to lie along. None right down on the ground, where the ground's own lies. */
export function openTops(stack: readonly THREE.BufferGeometry[]): Pole[] {
  const out: Pole[] = [], STEP = 0.02, boxes = stack.map((g) => { g.computeBoundingBox(); return g.boundingBox!; }); if (!stack.length) return out;
  const x0 = Math.min(...boxes.map((b) => b.min.x)), x1 = Math.max(...boxes.map((b) => b.max.x)); let on = -1, from = x0;
  const end = (to: number) => {
    if (on < 0 || to - from < 0.055) return; const b = boxes[on], x = (from + to) / 2, R = (to - from) / 1.8, [y, w] = [b.min.z + 0.12, b.max.z - 0.12].map((z) => topAt(stack[on], x, z)); if (Math.min(y, w) < 0.07) return;
    const rise = (w - y) / (b.max.z - b.min.z - 0.24); out.push({ a: [x, y - R - 0.12 * rise, b.min.z + 0.012], b: [x, w - R + 0.12 * rise, b.max.z - 0.012], r: R });
  };
  for (let x = x0 + STEP / 2; x < x1 + STEP; x += STEP) {
    let best = -1, high = -Infinity; stack.forEach((g, i) => { if (x < boxes[i].min.x || x > boxes[i].max.x || boxes[i].max.y < high) return; const y = topAt(g, x, (boxes[i].min.z + boxes[i].max.z) / 2); if (y > high) { high = y; best = i; } });
    if (best !== on) { end(x - STEP / 2); on = best; from = x - STEP / 2; }
  }
  return out;
}

/**
 * The snow on a pitched tarp, as `lain` in ./cloth.ts has it lie, as thick as it is: one sheet with a rounded edge, standing off the cloth. `g`: the tarp as `sheet` in ./camp.ts
 * makes it. It lies still: with that on it the cloth hardly stirs (./pitched.ts).
 */
export function onCloth(g: THREE.BufferGeometry, deep: number): THREE.BufferGeometry | null {
  if (!deep) return null;
  const { nx, ny } = g.userData.hangs as { nx: number; ny: number }, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, F = g.attributes.uv, K = Math.max(1, Math.round(TARP[0] / nx / 0.055)), W = nx * K, H = ny * K;
  type Spot = { at: V; n: V; x: number; y: number; down: number; lies: number };
  const spot = (i: number, j: number): Spot => {
    const a = Math.min(nx - 1, Math.floor(i / K)), b = Math.min(ny - 1, Math.floor(j / K)), u = i / K - a, v = j / K - b, k = b * (nx + 1) + a, of = (A: { getComponent(i: number, c: number): number }, c: number) => (A.getComponent(k, c) * (1 - u) + A.getComponent(k + 1, c) * u) * (1 - v) + (A.getComponent(k + nx + 1, c) * (1 - u) + A.getComponent(k + nx + 2, c) * u) * v;
    const x = of(C, 0) * TARP[0], y = of(C, 1) * TARP[1], down = of(F, 1), n: V = [of(N, 0), of(N, 1), of(N, 2)], rim = Math.min(x, TARP[0] - x, y, TARP[1] - y); return { at: [of(P, 0), of(P, 1), of(P, 2)], n, x, y, down, lies: Math.min(lain(x, y, down), (rim - 0.012) * 9, (Math.abs(n[1]) - 0.15) * 4) };
  };
  const all: Spot[] = []; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) all.push(spot(i, j));
  const pos: number[] = [], col: number[] = [], ix: number[] = [], seen = new Map<number, number>();
  const own = (i: number, j: number) => {
    const q = j * (W + 1) + i, had = seen.get(q); if (had !== undefined) return had;
    let S = all[q]; if (S.lies <= 0) {
      // Past its edge: drawn in to where that is, on the way to those of its neighbours that have some, or it would go in steps from square to square.
      let u = 0, v = 0, m = 0; for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const a = i + di, b = j + dj, L = a < 0 || b < 0 || a > W || b > H ? 0 : all[b * (W + 1) + a].lies; if (L > 0) { const t = S.lies / (S.lies - L); u += di * t; v += dj * t; m++; } }
      S = { ...spot(clamp(i + u / m, 0, W), clamp(j + v / m, 0, H)), lies: 0 };
    }
    // It broke off above with an edge as high as it's deep, and has crept down since, so it's thickest low down, and wrinkled across.
    const { x, y } = S, e = clamp(S.lies / 0.4), w = sway(x * 1.9 + y * 0.7, 3) * 0.6 + sway(y * 2.3 - x * 1.1, 8) * 0.5, m = sway(x * 5.3 + y * 2.1, 5) * sway(y * 4.1 - x * 1.7, 2) + 0.3 * sway(y * 5.5 + 0.9 * Math.sin(x * 2.3 + y), 6), h = e > 0 ? 0.004 + deep * (0.55 + 0.75 * S.down) * Math.sqrt(e * (2 - e)) * (1 + 0.4 * w + 0.7 * m) : 0.004 /* (on it, not in it: a tarp's seen from beneath too) */, d: V = [S.n[0], S.n[1] + 0.25, S.n[2]], l = h / Math.hypot(...d);
    const n = pos.length / 3; pos.push(S.at[0] + d[0] * l, S.at[1] + d[1] * l, S.at[2] + d[2] * l); const low = 0.18 * (1 - e) ** 1.4 + 0.09 * clamp(-w - m); col.push(0.86 * (1 - low), 0.88 * (1 - 0.87 * low), 0.91 * (1 - 0.67 * low)) /* (the ground's own white: steep as it lies, it has the snow before it to light it as well as the sky) */; seen.set(q, n); return n;
  };
  const on = (i: number, j: number) => all[j * (W + 1) + i].lies > 0;
  for (let j = 1; j <= H; j++) for (let i = 1; i <= W; i++) if (on(i, j) || on(i - 1, j) || on(i, j - 1) || on(i - 1, j - 1)) { const a = own(i - 1, j - 1), b = own(i, j - 1), c = own(i - 1, j), d = own(i, j); ix.push(a, b, c, b, d, c); }
  // So that the cloth's shader knows that it's here, and where; and it lies still under it (./pitched.ts), freer the further from it: what's built on it doesn't go with it.
  const { inn, out } = g.userData.hangs as { inn: Float32Array; out: Float32Array };
  for (let i = 0; i < F.count; i++) { const { lies } = all[Math.floor(i / (nx + 1)) * K * (W + 1) + i % (nx + 1) * K], free = 0.003 + 0.3 * clamp(-0.1 - lies); F.setXY(i, clamp(lies, -1, 1), F.getY(i) + 2); inn[i] = Math.min(inn[i], free); out[i] = Math.min(out[i], free); }
  return ix.length ? made(pos, col, ix) : null;
}
