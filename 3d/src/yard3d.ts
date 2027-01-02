/**
 * The moose yard of deep winter and the trails that lead out of it (../../src/sim/yard.ts says where), as they lie in the snow:
 * trenches trodden hard and rough, an uneven floor under the spruces, beds melted into it with ice in the bottom and hair frozen
 * into that, and droppings. It's cut into the ground itself, so feet, prints and shade follow it down. Made once, when you first
 * come near enough, and kept.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Noise } from '../../src/game/art/noise';
import { yardSigns, type YardSigns } from '../../src/game/far-look';
import { hash2 } from '../../src/sim/rng';
import { Tile, type World } from '../../src/sim/world';
import type { Yard } from '../../src/sim/yard';
import type { Print } from '../../src/game/critter-spots';
import { S, clamp, ease, mix, patch, rand } from './kit';
import type { Land, Relief } from './land';
import { PX } from './tracks';
import { STEP, Way, type Post } from './ways';

/** Points to a tile, each way: a quarter of a metre from one to the next. */
const FINE = 8;
/** How deep they've trodden the trails and the yard's own floor, how much deeper they've melted their beds, and the rim thrown up beside a trail (metres). */
export const TROD = { trail: 0.42, yard: 0.28, bed: 0.22, rim: 0.05 };
/** Half as wide as a trail's floor, and as the trench where its sides reach the top (metres). */
const HALF = [0.34, 0.68];
/** Half a bed's length and width (metres): a moose lying with its legs under it. */
export const BED = [0.82, 0.52];
/** How far a trail's middle strays from its tiles' and keeps from a trunk (metres). */
const TRAIL = { wander: 0.24, room: 0.62 };

/** A yard's trails as they lie. */
export const trails = (w: World, yard: Yard, posts: Post[]) => yard.trails.map((t, i) => new Way([yard, ...t], posts, TRAIL, hash2(yardSeed(w, yard), i)));
const yardSeed = (w: World, yard: Yard) => hash2(w.seed ^ 0x3dd1, yard.y * w.w + yard.x);

/** How far down the snow is trodden, by the quarter metre, over all the ground they use. Kept free of the renderer so tests can check it. */
export class Trodden {
  /** Half-tile squares of the ground (as Relief's grid has them) that any of it lies in. */
  readonly squares = new Set<number>();
  private down: Float32Array; private x0: number; private y0: number; private n: number; private m: number;

  constructor(readonly world: World, readonly yard: Yard, readonly signs: YardSigns, relief: Relief, posts: Post[], readonly ways = trails(world, yard, posts)) {
    const w = world, noise = new Noise(yardSeed(w, yard));
    let [x0, y0, x1, y1] = [w.w, w.h, 0, 0]; for (const t of yard.trod) { const x = t % w.w, y = Math.floor(t / w.w); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    x0 = this.x0 = Math.max(0, x0 - 1); y0 = this.y0 = Math.max(0, y0 - 1); x1 = Math.min(w.w, x1 + 1); y1 = Math.min(w.h, y1 + 1);
    const n = this.n = (x1 - x0) * FINE + 1, m = this.m = (y1 - y0) * FINE + 1, D = this.down = new Float32Array(n * m), off = new Float32Array(n * m).fill(9), heaped = new Float32Array(n * m).fill(1), cell = S / FINE;
    // Every point within `reach` metres of a place, and how far it is from it.
    const round = (p: { x: number; z: number }, reach: number, each: (k: number, d: number) => void) => {
      const u = p.x / cell - x0 * FINE, v = p.z / cell - y0 * FINE, q = reach / cell;
      for (let j = Math.max(0, Math.ceil(v - q)); j <= Math.min(m - 1, v + q); j++) for (let i = Math.max(0, Math.ceil(u - q)); i <= Math.min(n - 1, u + q); i++) { const d = Math.sqrt((i - u) * (i - u) + (j - v) * (j - v)); if (d < q) each(j * n + i, d * cell); }
    };
    // How far each is from the middle of a trail; and round a trunk snow stays heaped.
    for (const way of this.ways) for (const p of way.at) round(p, 1.6, (k, d) => { if (d < off[k]) off[k] = d; });
    for (const p of posts) round(p, p.r + 0.7, (k, d) => { heaped[k] *= mix(0.12, 1, ease(p.r + 0.08, p.r + 0.7, d)); });
    // The floor they stand about on: its own tiles, run into one another.
    const stood = (x: number, y: number) => yard.trod.has(y * w.w + x) && Math.hypot(x - yard.x, y - yard.y) < 4.8, is = (t: Tile) => (x: number, y: number) => x >= 0 && y >= 0 && x < w.w && y < w.h && w.tiles[y * w.w + x] === t;
    const share = (x: number, y: number, on: (x: number, y: number) => boolean) => { const a = Math.floor(x - 0.5), b = Math.floor(y - 0.5), u = x - 0.5 - a, v = y - 0.5 - b, q = (i: number, j: number) => +on(a + i, b + j); return mix(mix(q(0, 0), q(1, 0), u), mix(q(0, 1), q(1, 1), u), v); };
    for (let j = 1; j < m - 1; j++) for (let i = 1; i < n - 1; i++) {
      const x = x0 + i / FINE, y = y0 + j / FINE, X = x * S, Z = y * S, k = j * n + i, yards = Math.hypot(x - yard.x - 0.5, y - yard.y - 0.5) < 7;
      if (off[k] > 1.5 && !yards) continue;
      const rag = noise.at(X * 1.1, Z * 1.1) - 0.5, lump = noise.at(X * 1.9 + 50, Z * 1.9) - 0.5, clod = noise.at(X * 3.7, Z * 3.7 + 90) - 0.5;
      const d = off[k] + rag * 0.42, trail = ease(HALF[1], HALF[0], d), rim = ease(0.72, 1.02, d) * ease(1.4, 1.06, d), floor = yards ? ease(0.28, 0.62, share(x, y, stood) + rag * 0.5) : 0;
      let deep = Math.max(trail * TROD.trail * (1 + rag * 0.5), floor * TROD.yard * (1 + rag * 0.9)), rough = Math.max(trail * 0.8, floor);
      for (const b of floor || trail ? signs.beds : []) {
        const c = Math.cos(b.a), s = Math.sin(b.a), dx = X - b.x * S, dz = Z - b.y * S, q = Math.hypot((dx * c + dz * s) / BED[0], (dz * c - dx * s) / BED[1]); if (q > 1.6) continue;
        // On a slope it's dug into the upper side, and lies nearly level.
        const lain = ease(1.18, 0.78, q), level = clamp((relief.at(x, y) - relief.at(b.x, b.y)) * 0.8, -TROD.yard, 0.5); rough *= 1 - ease(1.6, 1.1, q); deep = mix(deep, TROD.yard + level + TROD.bed * (1 - 0.25 * q * q), lain);
      }
      deep += rough * (lump * 0.13 + clod * 0.08) - rim * (1 - floor) * TROD.rim * (0.6 + rag);
      // On rock and by the water there's little of it to tread.
      deep *= heaped[k] * (1 - 0.8 * share(x, y, is(Tile.Rock))) * (1 - ease(0, 0.4, share(x, y, is(Tile.Creek))));
      deep = Math.min(deep, Math.max(0, relief.at(x, y) - 0.12));
      if (Math.abs(deep) > 0.004) D[k] = deep;
    }
    const q = FINE / 2;
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) if (D[j * n + i] || D[j * n + i + 1] || D[(j + 1) * n + i] || D[(j + 1) * n + i + 1]) this.squares.add((y0 * 2 + Math.floor(j / q)) * w.w * 2 + x0 * 2 + Math.floor(i / q));
  }
  /** How far down it is at a point in tiles (metres): under 0 on the rim beside a trail. */
  at(x: number, y: number): number {
    const fx = (x - this.x0) * FINE, fy = (y - this.y0) * FINE, i = Math.floor(fx), j = Math.floor(fy), n = this.n, D = this.down;
    if (i < 0 || j < 0 || i >= n - 1 || j >= this.m - 1) return 0;
    // The same two triangles it's drawn with.
    const u = fx - i, v = fy - j, k = j * n + i;
    return u + v <= 1 ? D[k] + (D[k + 1] - D[k]) * u + (D[k + n] - D[k]) * v : D[k + n + 1] + (D[k + n] - D[k + n + 1]) * (1 - u) + (D[k + 1] - D[k + n + 1]) * (1 - v);
  }
}

/** The trodden ground's shape, to draw as the ground itself is: its own squares cut finer, and one more all round, so the two run into each other without a seam. */
export function troddenShape(T: Trodden, land: Land): THREE.BufferGeometry {
  const W = T.world.w * 2, R = land.relief, q = FINE / 2, all = new Set<number>(), pos: number[] = [], nor: number[] = [], col: number[] = [], cov: number[] = [], idx: number[] = [], made = new Map<number, number>(), worn = new Map<number, number[]>();
  for (const s of T.squares) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) all.add(s + j * W + i);
  const wears = (i: number, j: number) => { const k = j * (W + 1) + i; let v = worn.get(k); if (!v) worn.set(k, v = land.wears(i / 2, j / 2)); return v; };
  for (const s of all) {
    const bog = R.boggy(s % W, Math.floor(s / W)); if (bog && !T.squares.has(s)) continue; // (the ground's own are as fine there, and lie just so)
    const si = s % W, sj = Math.floor(s / W), [a, b, c, d] = [wears(si, sj), wears(si + 1, sj), wears(si, sj + 1), wears(si + 1, sj + 1)];
    const corner = (i: number, j: number) => {
      const gi = si * q + i, gj = sj * q + j, k = gj * (W * q + 1) + gi, was = made.get(k); if (was !== undefined) return was;
      const x = gi / FINE, y = gj / FINE, u = i / q, v = j / q, e = 1 / FINE, deep = T.at(x, y), [lx, ly] = R.lean(x, y);
      const nx = -(lx - (T.at(x + e, y) - T.at(x - e, y)) / (2 * e * S)), nz = -(ly - (T.at(x, y + e) - T.at(x, y - e)) / (2 * e * S)), l = Math.hypot(nx, 1, nz);
      const has = a.map((_, n) => (u + v <= 1 ? a[n] + (b[n] - a[n]) * u + (c[n] - a[n]) * v : d[n] + (c[n] - d[n]) * (1 - u) + (b[n] - d[n]) * (1 - v)));
      // Its covers come to more than one in all by how far down it's trodden, which is how the ground's shader knows (land.ts).
      const more = 1 + Math.max(bog ? 0.045 : 0, 0.4 * clamp(deep / TROD.trail)); // (the sides of a bog's cushions wear snow like the rest)
      pos.push(x * S, R.at(x, y) - deep, y * S); nor.push(nx / l, 1 / l, nz / l); cov.push(...has.slice(0, 4).map((h) => h * more)); col.push(...has.slice(4));
      made.set(k, pos.length / 3 - 1); return pos.length / 3 - 1;
    };
    for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const o = corner(i, j), r = corner(i + 1, j), f = corner(i, j + 1), g = corner(i + 1, j + 1); idx.push(o, f, r, r, f, g); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('cover', new THREE.Float32BufferAttribute(cov, 4)); g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The hoof prints in it, as Tracks draws them (world pixels): those along the trails, and where they've stood about in the yard, a few steps this way and that. */
export function hoofprints(T: Trodden): Print[] {
  const { yard, signs, world: w } = T, r = rand(hash2(w.seed, 0x3a77)), out: Print[] = [];
  // Each belongs to the trail it's nearest; it goes where that goes.
  const far = (way: Way, p: Print) => { let d = Infinity; for (const q of way.tiles) d = Math.min(d, Math.hypot(q.x - p.x / PX * S, q.z - p.y / PX * S)); return d; };
  for (const p of signs.prints) { let best = T.ways[0], d = Infinity; for (const way of T.ways) { const q = far(way, p); if (q < d) { d = q; best = way; } } out.push(best.carry(p)); }
  for (let i = 0; i < 70; i++) {
    let a = r() * 6.283, x = (yard.x + 0.5 + (r() - 0.5) * 8) * S, z = (yard.y + 0.5 + (r() - 0.5) * 8) * S; const steps = 3 + Math.floor(r() * 5);
    for (let k = 0; k < steps; k++) {
      const side = (k % 2 ? 1 : -1) * 0.13, px = x - Math.sin(a) * side, pz = z + Math.cos(a) * side;
      if (T.at(px / S, pz / S) > 0.15 && !signs.beds.some((b) => Math.hypot(b.x * S - px, b.y * S - pz) < 0.75)) out.push({ x: px / S * PX, y: pz / S * PX, rot: a + Math.PI / 2 });
      x += Math.cos(a) * 0.62; z += Math.sin(a) * 0.62; a += (r() - 0.5) * 0.7;
    }
  }
  return out;
}

/** Droppings: where each lies (metres), how long it is and which way. */
export interface Pellet { x: number; z: number; size: number; turn: number }
/** The heaps moose have left: one here and there along the trails, more where they stand. */
export function heaps(T: Trodden): Pellet[] {
  const { yard, world: w } = T, r = rand(hash2(w.seed, 0x5d11)), out: Pellet[] = [], put = (x: number, z: number) => { if (T.at(x / S, z / S) < 0.1) return; for (let i = 0, n = 14 + Math.floor(r() * 12); i < n; i++) { const d = 0.24 * r() ** 0.7, a = r() * 6.283; out.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d * 0.7, size: 0.03 + r() * 0.008, turn: r() * 6.283 }); } };
  for (const way of T.ways) for (let i = 20 + Math.floor(r() * 30); i < way.at.length; i += 36 + Math.floor(r() * 50)) put(way.at[i].x + (r() - 0.5) * 0.4, way.at[i].z + (r() - 0.5) * 0.4);
  for (let i = 0; i < 12; i++) put((yard.x + 0.5 + (r() - 0.5) * 6.5) * S, (yard.y + 0.5 + (r() - 0.5) * 6.5) * S);
  return out;
}
/** Round ones hares have left along a runway, a few at a time. */
export function pills(way: Way, seed: number): Pellet[] {
  const r = rand(hash2(seed, 0x9111)), out: Pellet[] = [];
  for (let i = 4 + Math.floor(r() * 8); i < way.at.length - 3; i += 7 + Math.floor(r() * 14)) for (let k = 0, n = 3 + Math.floor(r() * 7), { dx, dz } = way.way(i); k < n; k++) {
    const on = (r() - 0.5) * 0.5, side = (r() - 0.5) * 0.13; out.push({ x: way.at[i].x + dx * on - dz * side, z: way.at[i].z + dz * on + dx * side, size: 0.014 + r() * 0.004, turn: r() * 6.283 });
  }
  return out;
}
/** All the droppings near you, in one draw. */
export class Droppings {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  constructor(private floor: (x: number, y: number) => number, private most = 500) {
    const g = new THREE.IcosahedronGeometry(0.5, 1).scale(0.62, 0.55, 1), n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    this.mesh = new THREE.InstancedMesh(g, patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'droppings', cut: true, fade: [15, 23], color: 'diffuseColor.rgb *= 0.75 + 0.5 * vnoise(vWP.xz * 90.0);' }), most);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false;
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  /** Those within `reach` metres of a place. */
  lay(all: Iterable<Pellet>, x: number, z: number, reach = 24) {
    const M = this.mesh; let n = 0;
    for (const d of all) {
      if (n >= this.most || Math.abs(d.x - x) > reach || Math.abs(d.z - z) > reach) continue;
      const v = d.turn * 7 % 1, moose = d.size > 0.02;
      this.m.compose(this.p.set(d.x, this.floor(d.x / S, d.z / S) + d.size * (0.16 + 0.3 * v), d.z), this.q.setFromEuler(this.e.set((v - 0.5) * 0.8, d.turn, 0)), this.s.setScalar(d.size));
      M.setMatrixAt(n, this.m); M.setColorAt(n++, moose ? this.c.setRGB(0.045 + 0.03 * v, 0.036 + 0.022 * v, 0.026 + 0.014 * v) : this.c.setRGB(0.16 + 0.07 * v, 0.105 + 0.045 * v, 0.052 + 0.02 * v));
    }
    M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = true; M.instanceColor!.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

/** What the ice in their beds is drawn with: it's clear in places, and there's hair caught in it. */
export const iceMat = () => patch(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), {
  key: 'bed-ice', shine: { gloss: '0.75 * diffuseColor.a' }, vpars: 'varying vec2 vAt;', vmain: 'vAt = uv;', pars: 'varying vec2 vAt;',
  color: `{
    float n = vnoise(vWP.xz * 5.0), f = vnoise(vWP.xz * 21.0), r = length(vAt) + (n - 0.5) * 0.35, ice = smoothstep(0.98, 0.62, r);
    diffuseColor.rgb = mix(vec3(0.25, 0.28, 0.295), vec3(0.31, 0.27, 0.205), smoothstep(0.3, 0.8, vnoise(vWP.zx * 7.0 + 3.0))) * (0.7 + 0.5 * f); diffuseColor.a = ice * (0.45 + 0.4 * f);
    // Hair, as long as a finger, lying mostly the way it was slept on.
    if (distance(vWP, uEye) < 16.0) for (int i = 0; i < 3; i++) {
      vec2 p = vWP.xz * (7.0 + 3.0 * float(i)) + float(i) * 5.3, c = floor(p); float a = h21(c), b = h21(c + 31.7), t = (a - 0.5) * 2.2 + vWP.x; vec2 q = fract(p) - 0.5 - (vec2(b, fract(a * 41.0)) - 0.5) * 0.3, d = vec2(cos(t), sin(t));
      float along = dot(q, d), off = abs(dot(q, vec2(-d.y, d.x)) - 1.6 * along * along * (b - 0.3)), w = 0.012 + 1.1 * fwidth(q.x), hair = step(b, 0.6) * smoothstep(0.42, 0.3, abs(along)) * smoothstep(w, w * 0.3, off) * smoothstep(1.1, 0.75, r) * min(1.0, 0.055 / w);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.04, 0.027, 0.016), vec3(0.40, 0.29, 0.17), smoothstep(0.3, 0.7, fract(b * 17.0))), hair); diffuseColor.a = max(diffuseColor.a, hair);
    }
  }`,
});
/** Ice in the bottom of their beds, where the snow has melted under them and frozen again night after night, with hair caught in it. */
export function bedIce(T: Trodden, floor: (x: number, y: number) => number, mat: THREE.Material): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], [L, W] = BED, N = 10, M = 7, e = 0.06;
  for (const b of T.signs.beds) {
    const c = Math.cos(b.a), s = Math.sin(b.a), from = pos.length / 3;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const u = i / N * 2 - 1, v = j / M * 2 - 1, dx = u * L * 1.05, dz = v * W * 1.05, x = b.x + (dx * c - dz * s) / S, y = b.y + (dx * s + dz * c) / S, nx = (floor(x - e, y) - floor(x + e, y)) / (2 * e * S), nz = (floor(x, y - e) - floor(x, y + e)) / (2 * e * S), l = Math.hypot(nx, 1, nz);
      pos.push(x * S, floor(x, y) + 0.012, y * S); nor.push(nx / l, 1 / l, nz / l); uv.push(u, v);
      if (i < N && j < M) { const o = from + j * (N + 1) + i; idx.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

export const stubMat = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'stubs', cut: true, snow: true, lie: [0.7, 1] });
/** What's left of the lower boughs and twigs on the trees they've browsed: stubs bitten and broken off short, pale at the end. `trees`: where each stands (metres), how stout it is, and its turn. */
export function stubs(trees: { x: number; y: number; z: number; s: number; r: number }[], mat: THREE.Material): THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material> {
  const r = rand(61), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4 + r(), y = 0.55 + 2 * r() ** 0.8, long = 0.12 + 0.5 * r() ** 2, up = (r() - 0.6) * 0.5, k = 0.008 + 0.011 * r(), bark = new THREE.Color(['#4d4238', '#5d5146', '#6b6054'][i % 3]), end = new THREE.Color('#b99c74');
    // Three sides and the bitten end are enough for something as thick as a finger.
    const g = new THREE.ConeGeometry(1, 1, 3, 1, true).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let v = 0; v < p.count; v++) (p.getY(v) > 0 ? end : bark).toArray(col, v * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
    parts.push(g.scale(k, long, k).translate(0, long / 2, 0).rotateZ(-Math.PI / 2 + Math.atan(up)).translate(0.08, y, 0).rotateY(-a));
  }
  const m = new THREE.InstancedMesh(mergeGeometries(parts)!, mat, trees.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  trees.forEach((t, i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.r), new THREE.Vector3(t.s, 1, t.s))));
  m.receiveShadow = true; m.computeBoundingSphere();
  return m;
}
