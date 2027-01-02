/**
 * Snow on boulders once it lies deep: a pillow on each stone, and a drift run up against its foot, longer on the side away from the wind. It's worked out over
 * the stones as they lie and drawn as the ground itself is, so it runs into it without an edge. Where a side is too steep to hold any, the stone shows (./scans.ts).
 * And the snow along fallen trees, drawn the same way: that was laid on them in Blender (../art/blender/logsnow), and sinks into the wood as it melts.
 */
import * as THREE from 'three';
import { S, clamp, ease, mix } from './kit';
import type { Land } from './land';
import type { Fallen } from './logs';
import { groupShape, model } from './models';
import { Noise } from '../../src/game/art/noise';

/** Metres between the points it's worked out at, and how many of them each way. */
const C = 0.1, N = 49, CLODS = new Noise(0x5a0);
/** Three-point averages both ways, so many times over. */
function soft(a: Float32Array, times: number): Float32Array {
  for (let t = 0; t < times * 2; t++) {
    const d = t & 1 ? N : 1, b = a.slice();
    for (let k = N; k < N * N - N; k++) b[k] = (a[k - d] + 2 * a[k] + a[k + d]) / 4;
    a = b;
  }
  return a;
}

/** How deep snow lies on boulders, 0..1, for how much lies on the ground. */
export const heaped = (snow: number) => clamp((snow - 0.55) / 0.35);
/** Boulders laid together (`heap` in ./scans.ts), or the snow on a fallen tree (`capOf`), and where they stand. */
export interface Boulders { id: number; geo: THREE.BufferGeometry; m: ArrayLike<number>; cap?: boolean; close?: boolean }
interface Skin { pos: number[]; nor: number[]; cover: number[]; color: number[]; ix: number[] }

/** How far a pillow turns down over the brink it lies on, metres: followed further down the stone it hung there in torn flaps. */
const LIP = 0.05;
/** The snow over one lot of boulders, `deep` 0..1. `fine`: its pillows at every point, not every other one. */
export function settle(land: Pick<Land, 'relief' | 'wears'>, { geo, m }: Boulders, deep: number, fine: boolean): Skin {
  const R = land.relief, x0 = m[12] - (N >> 1) * C, z0 = m[14] - (N >> 1) * C, flat = (): Float32Array => new Float32Array(N * N), g = flat(), top = flat();
  for (let k = 0; k < N * N; k++) g[k] = R.at((x0 + k % N * C) / S, (z0 + Math.floor(k / N) * C) / S);
  // How high stone stands over the ground at each point.
  const p = geo.attributes.position, v = new Float32Array(p.count * 3), [from, count] = (geo.userData.runs as [number, number][])[0], ix = geo.index!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    v[i * 3] = (m[0] * x + m[4] * y + m[8] * z + m[12] - x0) / C; v[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; v[i * 3 + 2] = (m[2] * x + m[6] * y + m[10] * z + m[14] - z0) / C;
  }
  for (let t = from; t < from + count; t += 3) {
    const [a, b, c] = [ix.getX(t) * 3, ix.getX(t + 1) * 3, ix.getX(t + 2) * 3], ax = v[a], az = v[a + 2], bx = v[b] - ax, bz = v[b + 2] - az, cx = v[c] - ax, cz = v[c + 2] - az, det = bx * cz - cx * bz;
    if (Math.abs(det) < 1e-6) continue;
    for (let j = Math.max(0, Math.ceil(az + Math.min(0, bz, cz))); j <= Math.min(N - 1, az + Math.max(0, bz, cz)); j++) for (let i = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx))); i <= Math.min(N - 1, ax + Math.max(0, bx, cx)); i++) {
      const u = ((i - ax) * cz - cx * (j - az)) / det, w = (bx * (j - az) - (i - ax) * bz) / det, k = j * N + i;
      if (u >= 0 && w >= 0 && u + w <= 1) top[k] = Math.max(top[k], v[a + 1] + (v[b + 1] - v[a + 1]) * u + (v[c + 1] - v[a + 1]) * w - g[k]);
    }
  }
  // Snow banks up round a stone's foot, and in the lee of it trails off downwind (the wind blows from the east); and small stones are under it altogether.
  let foot = flat(), tail = flat(), drift = flat();
  for (let k = 0; k < N * N; k++) foot[k] = top[k] > 0.2 ? clamp(top[k] / 0.55, 0.3) : 0;
  const near = Math.exp(-C / 0.2), far = Math.exp(-C * Math.SQRT2 / 0.2);
  for (const way of [1, -1]) for (let q = 0; q < N * N; q++) { const k = way > 0 ? q : N * N - 1 - q, i = k % N, j = Math.floor(k / N); if (i && j && i < N - 1 && j < N - 1) foot[k] = Math.max(foot[k], foot[k - way] * near, foot[k - way * N] * near, foot[k - way * (N - 1)] * far, foot[k - way * (N + 1)] * far); }
  for (let i = N - 2; i > 0; i--) for (let j = 1; j < N - 1; j++) { const k = j * N + i; tail[k] = Math.max(top[k] > 0.2 ? top[k] * 0.4 : 0, (tail[k + 1] + tail[k + 1 - N]) / 2 * 0.93 - 0.026); }
  tail = soft(tail, 3);
  for (let k = 0; k < N * N; k++) drift[k] = Math.max(deep * 0.24 * foot[k], deep * 0.8 * tail[k], top[k] > 0.01 ? (Math.max(top[k], top[k - 1], top[k + 1], top[k - N] ?? 0, top[k + N] ?? 0) + 0.08 * deep) * ease(0.34, 0.2, top[k]) : 0);
  drift = soft(drift, 2).map((h) => h * h / (h + 0.03)); // so it runs out level
  // What's level enough holds a pillow, as far as `rim` is over nothing: rounded off there down to the stone's own face, or thinning out where the drift comes up to it (`bare` says which).
  const even = soft(top, 1), wide = soft(top, 4), bare = soft(top.map((h, k) => ease(0, 0.22, h - drift[k])), 1); let rim = flat();
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; rim[k] = ease(1.25, 0.55, Math.hypot(even[k + 1] - even[k - 1], even[k + N] - even[k - N]) / (2 * C)) * ease(0.02, 0.12, top[k]); }
  rim = soft(rim, 3).map((r, k) => r - 0.4 + (CLODS.at((x0 + k % N * C) * 2.3, (z0 + Math.floor(k / N) * C) * 2.3) - 0.5) * 0.22 * ease(0, 0.3, r)); // it breaks off in clods, not along a line
  const pillow = top.map((h, k) => Math.max(h + 0.03 * deep, wide[k] + 0.2 * deep * clamp(rim[k] / 0.6) ** mix(1.5, 0.5, bare[k])));
  // Where the two meet they make one round shape. The drift ends a little way under the pillow, or inside the stone.
  const B = 0.16, shows = drift.map((h, k) => {
    const w = clamp(rim[k] / 0.1), d = h - pillow[k], both = Math.max(h, pillow[k]) + Math.max(0, B - Math.abs(d)) ** 2 / (4 * B), end = Math.min(h - 0.004, h - mix(top[k] - 0.1, pillow[k], w) + B);
    if (end > 0) { drift[k] = mix(h, both - 0.03 * clamp(-2 * d / B - 1), w); pillow[k] = mix(pillow[k], both, w); }
    return end;
  });
  const out: Skin = { pos: [], nor: [], cover: [], color: [], ix: [] };
  /** One height over the ground, `q` points to a side of its squares, cut off where `is` falls to nothing: turned down on to `edge` there, or run out into the ground or a stone's side. */
  const sheet = (h: Float32Array, is: Float32Array, q: number, edge?: Float32Array) => {
    const at = new Map<number, number>(), add = (x: number, z: number, y: number, sx: number, sz: number) => { // its covers sum to 2 and how steep the ground is that it runs into, which is how land.ts knows it from bare ground
      const [lx, lz] = R.lean(x / S, z / S), dx = lx + sx, dz = lz + sz, l = Math.hypot(dx, 1, dz), worn = land.wears(x / S, z / S), steep = ease(0.88, 0.7, 1 / Math.hypot(lx, 1, lz)) * ease(0.16, 0.01, y);
      out.pos.push(x, R.at(x / S, z / S) + y, z); out.nor.push(-dx / l, 1 / l, -dz / l); out.color.push(...worn.slice(4)); out.cover.push(...worn.slice(0, 4).map((w) => w * (2 + steep)));
      return out.pos.length / 3 - 1;
    };
    const slope = (k: number) => [(h[k + 1] - h[k - 1]) / (2 * C), (h[k + N] - h[k - N]) / (2 * C)];
    const corner = (k: number) => { let n = at.get(k); if (n === undefined) { const [sx, sz] = slope(k); at.set(k, n = add(x0 + k % N * C, z0 + Math.floor(k / N) * C, h[k], sx, sz)); } return n; };
    const cut = (a: number, b: number) => { // where its rim crosses from a point that has it to one that hasn't
      const key = -(Math.min(a, b) * N * N + Math.max(a, b)); let n = at.get(key); if (n !== undefined) return n;
      const t = is[a] / (is[a] - is[b]), i = mix(a % N, b % N, t), j = mix(Math.floor(a / N), Math.floor(b / N), t), [sx, sz] = slope(a), gx = is[a + 1] - is[a - 1], gz = is[a + N] - is[a - N], l = (Math.hypot(gx, gz) || 1) / (1.1 * mix(bare[a], bare[b], t));
      at.set(key, n = edge ? add(x0 + i * C, z0 + j * C, Math.max(mix(edge[a], edge[b], t), edge[a] - LIP), sx + gx / l, sz + gz / l) : h[b] > 0.02 ? add(x0 + i * C, z0 + j * C, mix(h[a], h[b], t), sx, sz) : add(x0 + i * C, z0 + j * C, 0.004, 0, 0)); return n;
    };
    for (let j = 1; j + q < N - 1; j += q) for (let i = 1; i + q < N - 1; i += q) {
      const a = j * N + i, b = a + q, c = a + q * N, d = c + q;
      for (const tri of Math.abs(h[b] - h[c]) < Math.abs(h[a] - h[d]) ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) {
        const ring: number[] = []; tri.forEach((p, e) => { const o = tri[(e + 1) % 3]; if (is[p] > 0) ring.push(corner(p)); if (is[p] > 0 !== is[o] > 0) ring.push(is[p] > 0 ? cut(p, o) : cut(o, p)); });
        for (let e = 2; e < ring.length; e++) out.ix.push(ring[0], ring[e - 1], ring[e]);
      }
    }
  };
  sheet(pillow, rim, fine ? 1 : 2, top); sheet(drift, shows, fine ? 1 : 2);
  return out;
}

const caps = new Map<Fallen, THREE.BufferGeometry>();
/** The snow that lies on one of the fallen trees, about the middle of its tile as the tree is; null until it has come. */
export function capOf(name: Fallen): THREE.BufferGeometry | null {
  let geo = caps.get(name); const g = !geo && model('logsnow')?.groups.get(name);
  if (g) caps.set(name, geo = groupShape(g));
  return geo ?? null;
}
const rounds = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same shape with a corner more on every edge, pushed out to where its two ends' own slopes say it bulges: drawn with the corners it has, snow shows its flats against the dark wood close by. */
export function rounded(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  let out = rounds.get(geo); if (out) return out;
  const p = geo.attributes.position, n = geo.attributes.normal, P = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i)), Q = P.map((_, i) => new THREE.Vector3().fromBufferAttribute(n, i)), mid = new Map<number, number>(), ix: number[] = [], old = geo.index!.array, count = p.count;
  const half = (a: number, b: number) => {
    const key = Math.min(a, b) * count + Math.max(a, b); let k = mid.get(key); if (k !== undefined) return k;
    const m = P[a].clone().lerp(P[b], 0.5), q = Q[a].clone().add(Q[b]), most = P[a].distanceTo(P[b]) * 0.18, out = Q[a].clone().multiplyScalar(-Q[a].dot(m.clone().sub(P[a]))).addScaledVector(Q[b], -Q[b].dot(m.clone().sub(P[b]))).multiplyScalar(0.375).clampLength(0, most);
    mid.set(key, k = P.length); P.push(m.add(out)); Q.push(q.lengthSq() > 1e-6 ? q.normalize() : Q[a].clone()); return k;
  };
  for (let t = 0; t < old.length; t += 3) { const [a, b, c] = [old[t], old[t + 1], old[t + 2]], ab = half(a, b), bc = half(b, c), ca = half(c, a); ix.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  out = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((v) => [v.x, v.y, v.z]), 3)).setAttribute('normal', new THREE.Float32BufferAttribute(Q.flatMap((v) => [v.x, v.y, v.z]), 3)).setIndex(ix);
  rounds.set(geo, out); return out;
}
/** How far a tree's snow sinks into it as the last of it goes, metres. */
const SINKS = 0.14;
/** How far its sides are lit as if they faced up: snow lies all round and throws the light back at them, which the light in the game (./sky.ts) doesn't. */
const LIT = 0.45;
/** The snow along a fallen tree, `deep` 0..1. Where it runs down into the ground it takes the ground's slope, so no line shows between them. */
export function capped(land: Pick<Land, 'relief' | 'wears'>, { geo, m }: Boulders, deep: number): Skin {
  const R = land.relief, p = geo.attributes.position, n = geo.attributes.normal, out: Skin = { pos: [], nor: [], cover: [], color: [], ix: [...geo.index!.array] };
  for (let i = 0; i < p.count; i++) {
    const [x, y, z, a, b, c] = [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)], X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13] - SINKS * (1 - deep), Z = m[2] * x + m[6] * y + m[10] * z + m[14];
    const h = Y - R.at(X / S, Z / S), [lx, lz] = R.lean(X / S, Z / S), k = clamp((h - 0.005) / 0.05), u = m[0] * a + m[4] * b + m[8] * c, v = m[1] * a + m[5] * b + m[9] * c, w = m[2] * a + m[6] * b + m[10] * c, l = Math.hypot(u, v, w) || 1;
    const q = [mix(-lx, u / l * (1 - LIT), k), mix(1, mix(v / l, 1, LIT), k), mix(-lz, w / l * (1 - LIT), k)], d = Math.hypot(...q) || 1, worn = land.wears(X / S, Z / S), steep = ease(0.88, 0.7, 1 / Math.hypot(lx, 1, lz)) * ease(0.16, 0.01, h);
    out.pos.push(X, Y, Z); out.nor.push(q[0] / d, q[1] / d, q[2] / d); out.color.push(...worn.slice(4)); out.cover.push(...worn.slice(0, 4).map((g) => g * (2 + steep))); // as in `settle`
  }
  return out;
}

/** What each corner of it carries, and how many numbers that is. */
const PARTS = [['position', 'pos', 3], ['normal', 'nor', 3], ['cover', 'cover', 4], ['color', 'color', 3]] as const;
/** One lot's snow as the graphics card takes it, so putting them all together as you walk is only copying. */
const packed = (s: Skin) => ({ corners: s.pos.length / 3, ix: s.ix, parts: PARTS.map(([, k]) => Float32Array.from(s[k])) });

/** Nothing yet, but with everything the ground's own shader reads: a mesh without a `normal` would have that made a second time, without (it's among the slowest there are to make). */
export const blank = () => { const g = new THREE.BufferGeometry(); for (const [name, , size] of PARTS) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(size * 3), size)); return g; };

/** The snow on all the boulders and fallen trees near you, in one shape. */
export class BoulderSnow {
  readonly mesh: THREE.Mesh;
  /** What's been worked out: for which stone or tree, where it lies, and how much snow. */
  private kept = new Map<number, { skin: ReturnType<typeof packed>; geo: THREE.BufferGeometry; level: string; x: number; z: number }>(); private key = '';
  constructor(private land: Land) { this.mesh = new THREE.Mesh(blank(), land.ground); this.mesh.receiveShadow = true; this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = 4; }
  lay(near: Boulders[], snow: number, fine: boolean) {
    const deep = Math.round(heaped(snow) * 10) / 10;
    if (!(this.mesh.visible = deep > 0 && near.length > 0)) return;
    // As the snow deepens they follow it two at a time, so it never holds up a frame.
    let more = 2, key = '';
    const all = near.map((b) => { const round = fine && b.cap && b.close, level = `${deep}|${fine}|${round}`; let s = this.kept.get(b.id); if (!s || s.geo !== b.geo || s.x !== b.m[12] || s.z !== b.m[14] || s.level !== level && more-- > 0) this.kept.set(b.id, s = { skin: packed(b.cap ? capped(this.land, round ? { ...b, geo: rounded(b.geo) } : b, deep) : settle(this.land, b, deep, fine)), geo: b.geo, level, x: b.m[12], z: b.m[14] }); key += `${b.id}|${s.level}|${s.x}|${s.z} `; return s.skin; });
    if (key === this.key) return;
    this.key = key; if (this.kept.size > 80) for (const id of this.kept.keys()) if (!near.some((b) => b.id === id)) this.kept.delete(id);
    const g = new THREE.BufferGeometry(), ix = new Uint32Array(all.reduce((k, s) => k + s.ix.length, 0)); let n = 0, at = 0;
    for (const s of all) { for (const i of s.ix) ix[at++] = i + n; n += s.corners; }
    PARTS.forEach(([name, , size], k) => { const a = new Float32Array(n * size); let to = 0; for (const s of all) { a.set(s.parts[k], to); to += s.parts[k].length; } g.setAttribute(name, new THREE.BufferAttribute(a, size)); });
    g.setIndex(new THREE.BufferAttribute(ix, 1)); this.mesh.geometry.dispose(); this.mesh.geometry = g;
  }
}
