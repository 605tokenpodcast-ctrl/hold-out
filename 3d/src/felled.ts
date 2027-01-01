/**
 * A felled tree going over. It's a chain of stiff lengths of trunk (./physics.ts), each with its own wood and boughs to carry, held to the
 * stump by a strip of wood left standing on the side it falls to (the hinge). It starts slowly, for hardly any of its weight leans on
 * nothing yet; the hinge tears when the notch has closed, somewhere past halfway; the air holds the crown back, the boughs meet the ground
 * first and give, and then the trunk lies down on them, rocks and is still. Looks only: the rules had their wood before it began.
 */
import * as THREE from 'three';
import { Joint, Physics, TICK, type Body } from './physics';
import { U, clamp, ease, rand } from './kit';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Tree = 'spruce' | 'birch' | 'snag';
/** Of each kind: how heavy its wood is (kg/m³, green; a snag is dry), what its boughs weigh against the trunk, how much of the wind they stop (0..1), how stiff its wood is (Pa), and how high its trunk is cut through and ends (metres, on a tree of size 1). */
const WOOD: Record<Tree, { heavy: number; boughs: number; sail: number; stiff: number; cut: number; top: number }> = {
  spruce: { heavy: 750, boughs: 0.35, sail: 0.5, stiff: 9e9, cut: 0.4, top: 8.4 }, birch: { heavy: 900, boughs: 0.22, sail: 0.3, stiff: 1e10, cut: 0.36, top: 8.2 }, snag: { heavy: 430, boughs: 0.04, sail: 0.8, stiff: 7e9, cut: 0.4, top: 6.4 },
};
/** How many lengths the trunk is made of, and how many ways its boughs reach out from each. */
const LENGTHS = 7, WAYS = 6;
/** The air's weight (kg/m³). */
const AIR = 1.25;
/** How far over it goes before the hinge tears (radians): a common notch closes at about 45 degrees and the wood holds a little longer. */
const TEARS: [number, number] = [0.8, 1.15];
/** How much the hinge's wood holds back, and how much more than that and its own weight the wedge lifts (as a part of the whole tree's weight on an arm as long as it is). */
const HOLDS = 0.012, WEDGE = 0.004;

/** A tree's build: its trunk's radius, and its boughs' reach, at each of its lengths' ends (metres; LENGTHS + 1 of them, from the cut up), and how long it is from the cut. */
export interface Build { kind: Tree; long: number; r: number[]; reach: number[] }

/** Where it goes: of all the ways within `most` radians of straight away from you, the one with the most room between what stands there. `solid`: trees and whatever it mustn't come down on, with how much room each takes. */
export function wayDown(x: number, z: number, away: number, long: number, solid: { x: number; z: number; r: number }[], most = 1.35): number {
  let best = away, least = Infinity; const near = solid.map((o) => ({ dx: o.x - x, dz: o.z - z, r: o.r })).filter((o) => { const d = Math.hypot(o.dx, o.dz); return d > 0.3 && d < long + o.r + 0.6; });
  for (let i = -18; i <= 18; i++) {
    const a = away + i / 18 * most, c = Math.cos(a), s = Math.sin(a); let cost = Math.abs(i / 18) * 0.5;
    for (const o of near) { const along = o.dx * c + o.dz * s, aside = Math.abs(o.dx * s - o.dz * c) - o.r; if (along > 0) cost += aside < 0.15 ? 6 : 0.55 * Math.exp(-(aside - 0.15) * 1.8) * clamp(along / 2); }
    if (cost < least) { least = cost; best = a; }
  }
  return best;
}

/** What happens on the way down: the hinge tearing, or a length of it meeting the ground (`hard`: metres a second). */
export interface Fell { what: 'tears' | 'lands'; at: THREE.Vector3; hard: number; /** How much of the crown is there (metres). */ reach: number }

export class Topple {
  readonly P: Physics; readonly lengths: Body[] = []; readonly mids: number[] = []; readonly frame = new THREE.Quaternion();
  private hinge: Joint; private ground = new THREE.Object3D(); private planes: { y: number; up: THREE.Vector3 }[]; private dents: Float32Array; private bears: Float32Array; private landed: boolean[]; private beat = 0; private tears: number; private holds: number; private calmFor = 0;
  readonly weight: number; still = false; /** When the first of the trunk's lengths came down (s). */ down = -1;
  private news: Fell[] = [];
  /** `x`, `y`, `z`: the middle of the cut. `way`: where it goes (radians over the map, 0 along +x). `floor`: how high the ground is, in metres. */
  constructor(readonly T: Build, x: number, y: number, z: number, readonly way: number, private floor: (x: number, z: number) => number, seed = 1) {
    const W = WOOD[T.kind], L = T.long / LENGTHS, dx = Math.cos(way), dz = Math.sin(way), roll = rand(seed);
    // On the stump it stands on the stump; past its edge, on the ground.
    const P = this.P = new Physics((px, pz) => { const g = floor(px, pz); return Math.hypot(px - x, pz - z) < T.r[0] * 0.95 ? Math.max(g, y) : g; });
    this.frame.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(dz, 0, -dx), V(0, 1, 0), V(dx, 0, dz)));
    const trunk = T.r.slice(1).map((r1, i) => { const r0 = T.r[i]; return W.heavy * Math.PI * L * (r0 * r0 + r0 * r1 + r1 * r1) / 3; }), wood = trunk.reduce((a, b) => a + b), spread = T.reach.slice(1).map((b, i) => (T.reach[i] ** 2 + b * b) / 2), all = spread.reduce((a, b) => a + b) || 1;
    for (let i = 0; i < LENGTHS; i++) {
      const m = trunk[i] + wood * W.boughs * spread[i] / all, r = (T.r[i] + T.r[i + 1]) / 2, k = (T.reach[i] + T.reach[i + 1]) / 2 * 0.6, ring = trunk[i] * r * r / 2 + (m - trunk[i]) * k * k / 2, end = m * L * L / 12 + ring / 2;
      const b = P.body(m, new THREE.Matrix3().set(end, 0, 0, 0, ring, 0, 0, 0, end)); b.x.set(x, y + (i + 0.5) * L, z); b.q.copy(this.frame); this.lengths.push(b); this.mids.push((i + 0.5) * L);
      for (const at of i ? [0.5] : [-0.5, 0.5]) for (let a = 0; a < 4; a++) { const w = a * Math.PI / 2 + Math.PI / 4, q = T.r[i + (at > 0 ? 1 : 0)]; P.touch(b, V(Math.cos(w) * q, at * L, Math.sin(w) * q), 1e-6, 0.6); }
      if (i) { const j = new Joint(this.lengths[i - 1], b, V(0, L / 2, 0), V(0, -L / 2, 0)), q = T.r[i]; j.hold = Math.max(300, W.stiff * Math.PI * q ** 4 / 4 / L); j.drag = 30; P.joints.push(j); }
    }
    this.weight = this.lengths.reduce((a, b) => a + b.mass, 0) * 9.81;
    this.hinge = new Joint(null, this.lengths[0], V(x + dx * T.r[0] * 0.55, y, z + dz * T.r[0] * 0.55), V(0, -L / 2, T.r[0] * 0.55)); P.joints.push(this.hinge);
    this.tears = TEARS[0] + (TEARS[1] - TEARS[0]) * roll(); this.dents = new Float32Array(LENGTHS * WAYS); this.landed = this.lengths.map(() => false); this.planes = this.lengths.map(() => ({ y: -1e9, up: V(0, 1, 0) }));
    // No two sides of a crown are alike, so it seldom lies quite as it fell but rolls a little.
    this.bears = Float32Array.from({ length: LENGTHS * WAYS }, (_, i) => this.weight * 1.5 * (0.55 + 0.9 * roll()) * (T.reach[Math.floor(i / WAYS)] + T.reach[Math.floor(i / WAYS) + 1]) / (2 * T.reach.reduce((a, b) => a + b, 0) || 1));
    // The last cut and a push: enough to be going over, against the wood that still holds.
    this.holds = this.weight * T.long * HOLDS; const go = 0.1; for (const [i, b] of this.lengths.entries()) { b.w.set(go, 0, 0).applyQuaternion(this.frame); b.v.set(dx * go * this.mids[i], 0, dz * go * this.mids[i]); }
    P.extra = (h) => this.pushes(h);
  }
  /** How far over the foot of it leans (radians). */
  get lean() { return Math.acos(clamp(_a.set(0, 1, 0).applyQuaternion(this.lengths[0].q).y, -1, 1)); }
  get torn() { return this.hinge.broken; }

  private pushes(h: number) {
    const { T, lengths } = this, W = WOOD[T.kind], L = T.long / LENGTHS;
    if (this.beat++ % 16 === 0) for (const [i, p] of this.planes.entries()) { const b = lengths[i].x, e = 0.4, f = this.floor; p.y = f(b.x, b.z); p.up.set(f(b.x - e, b.z) - f(b.x + e, b.z), 2 * e, f(b.x, b.z - e) - f(b.x, b.z + e)).normalize(); }
    if (!this.hinge.broken) {
      // The wood that's left holds it back, and so does its own weight at first, for the hinge is on the side it goes to: a wedge in the cut gets it over.
      const lean = this.lean, b = lengths[0], turning = _a.copy(b.w).dot(_b.set(1, 0, 0).applyQuaternion(this.frame)), rest = this.weight * T.r[0] * 0.55;
      b.twist.addScaledVector(_b, (rest + this.holds + this.weight * T.long * WEDGE) * clamp(1 - lean / 0.15) - this.holds * Math.exp(-lean / 0.25));
      // Till it tears it bends one way only.
      const side = _c.copy(b.w).addScaledVector(_b, -turning); b.w.addScaledVector(side, -Math.min(1, 40 * h));
      if (lean > this.tears) { this.hinge.broken = true; this.news.push({ what: 'tears', at: b.at(V(0, -L / 2, 0), V()), hard: b.w.length(), reach: 0 }); }
    }
    for (let i = 0; i < LENGTHS; i++) {
      const b = lengths[i], reach = (T.reach[i] + T.reach[i + 1]) / 2, r = (T.r[i] + T.r[i + 1]) / 2, p = this.planes[i], v = b.v.length();
      if (v > 0.01) b.push.addScaledVector(b.v, -0.5 * AIR * v * (2 * reach * W.sail + 2 * r) * L);
      // Once down, snow and soil and broken boughs take what would throw it up again.
      if (this.down >= 0) { if (b.v.y > 0) b.v.y *= 1 - 9 * h; b.w.multiplyScalar(1 - 2 * h); }
      const room = reach - r, high = (b.x.y - p.y) * p.up.y;
      // (Not while it still stands there with its lowest boughs on the ground.)
      if (!this.landed[i] && high < r + Math.max(0.08, (reach - r) * 0.75) && _a.set(0, 1, 0).applyQuaternion(b.q).y < 0.6) { this.landed[i] = true; if (this.down < 0) this.down = this.P.time; this.news.push({ what: 'lands', at: V(b.x.x, p.y, b.x.z), hard: Math.max(0, -b.v.y), reach }); }
      if (room < 0.1 || high > reach + 0.1) continue;
      for (let k = 0; k < WAYS; k++) {
        const a = k / WAYS * 6.2832, n = i * WAYS + k, tip = _a.set(Math.cos(a) * reach, 0, Math.sin(a) * reach).applyQuaternion(b.q), deep = -(high + tip.dot(p.up)); if (deep <= 0) continue;
        // Boughs push back the more the further they're bent, and most of that is spent: they snap and stay down, and springing back they hardly push.
        const c = Math.min(1.3, deep / room), was = this.dents[n]; if (c > was) this.dents[n] = c; let f = this.bears[n] * c * c * (c >= was ? 1 : clamp((c - 0.6 * was) / (0.4 * was)));
        tip.addScaledVector(p.up, deep).add(b.x); const u = b.speedAt(tip, _c), rises = u.dot(p.up); u.addScaledVector(p.up, -rises); f *= clamp(1 - rises * 1.6, 0, 1.8); _d.copy(p.up).multiplyScalar(f).addScaledVector(u, -1.1 * f / (u.length() + 0.05)); b.force(_d, tip);
      }
    }
  }
  /** Goes on by `dt` seconds; gives what has happened meanwhile. */
  step(dt: number): Fell[] {
    this.news = []; if (this.still) return this.news;
    this.P.step(dt); this.calmFor = this.down >= 0 && this.P.energy < 0.0006 * this.weight ? this.calmFor + dt : 0;
    if (this.calmFor > 0.35 || this.P.time > 12) this.still = true;
    return this.news;
  }
}
/** About how long till the middle of it is down (s), for the sound of it to begin in time: the same fall, with the trunk one stiff pole. `slope`: how much the ground climbs that way. */
export function landsIn(T: Build, slope = 0): number {
  const n = LENGTHS, L = T.long / n, W = WOOD[T.kind], wood = T.r.slice(1).map((b, i) => W.heavy * Math.PI * L * (T.r[i] ** 2 + T.r[i] * b + b * b) / 3), sum = wood.reduce((a, b) => a + b), spread = T.reach.slice(1).map((b, i) => (T.reach[i] ** 2 + b * b) / 2), all = spread.reduce((a, b) => a + b) || 1; let I = 0, M = 0, D = 0, m0 = 0;
  for (let i = 0; i < n; i++) { const m = wood[i] + sum * W.boughs * spread[i] / all, y = (i + 0.5) * L, reach = (T.reach[i] + T.reach[i + 1]) / 2; I += m * (y * y + L * L / 12); M += m * 9.81 * y; m0 += m * 9.81; D += 0.5 * AIR * (2 * reach * W.sail + T.r[i] + T.r[i + 1]) * L * y ** 3; }
  const k = n >> 1, y = (k + 0.5) * L, back = m0 * T.r[0] * 0.55, holds = m0 * T.long * HOLDS, thick = (T.r[k] + T.r[k + 1]) / 2, over = thick + Math.max(0.08, ((T.reach[k] + T.reach[k + 1]) / 2 - thick) * 0.75) - T.r[0] * 2.5, h = TICK * 4; let a = 0, w = 0.1, t = 0;
  for (; t < 12 && a < 2 && y * (Math.cos(a) - slope * Math.sin(a)) > over; t += h) { w += (M * Math.sin(a) - back * Math.cos(a) - D * w * w + (back + holds + m0 * T.long * WEDGE) * clamp(1 - a / 0.15) - holds * Math.exp(-a / 0.25)) / I * h; a += w * h; }
  return t;
}
const _a = V(), _b = V(), _c = V(), _d = V();

/** The same material with switches of its own (`own`): the graphics card makes nothing new for it. */
export function twin<M extends THREE.Material>(mat: M, own: Record<string, THREE.IUniform>): M {
  const t = mat.clone() as M; t.customProgramCacheKey = mat.customProgramCacheKey; t.onBeforeCompile = (sh, r) => { mat.onBeforeCompile(sh, r); Object.assign(sh.uniforms, own); }; return t;
}

/** One of a tree's shapes: `wood` is cut through at the stump, the rest is boughs and leaves. */
export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; wood: boolean }
/** How thick its trunk is and how far its boughs reach, measured off its shapes as they stand (`m`: how big, and where). */
export function buildOf(kind: Tree, parts: Part[], m: THREE.Matrix4, thick: (y: number) => number): Build {
  const W = WOOD[kind], e = m.elements, high = Math.hypot(e[4], e[5], e[6]), wide = Math.hypot(e[0], e[1], e[2]), from = W.cut * high, long = W.top * high - from, L = long / LENGTHS, bins: number[][] = Array.from({ length: LENGTHS + 1 }, () => []);
  for (const { geo, wood } of parts) { if (wood && kind !== 'snag' && parts.length > 1) continue; const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.round((p.getY(i) * high - from) / L); if (k >= 0 && k <= LENGTHS) bins[k].push(Math.hypot(p.getX(i), p.getZ(i)) * wide); } }
  const r = Array.from({ length: LENGTHS + 1 }, (_, i) => Math.max(0.012, thick((from + i * L) / high)));
  return { kind, long, r, reach: bins.map((b, i) => { b.sort((p, q) => p - q); return Math.max(r[i] * 1.2, b.length > 5 ? b[Math.floor(b.length * 0.85)] : 0); }) };
}

/** Seconds it takes to be gone once it's no longer wanted there. */
const GONE = 1.6;
/** How boughs swing on their trunk: how quick (radians a second), how soon they're still again, and how far each way they give at most (metres, a metre out). */
const SWING = { w: 9.5, drag: 0.22, most: 0.55 };

/** The tree itself as it's drawn, its corners carried along by the lengths of the trunk they're on. */
export class Felled {
  readonly group = new THREE.Group(); readonly fall: Topple; readonly hitsIn: number;
  private meshes: { m: THREE.InstancedMesh; seg: Uint8Array; mix: Float32Array; at: Float32Array; out: Float32Array; wood: boolean; low: Float32Array }[] = [];
  private own = { shed: { value: 0 }, wind: { value: 0 } }; private mats: THREE.Material[] = []; private A = new THREE.Matrix4(); private stand = new THREE.Matrix4(); private leaves = -1; private shed = 0; private settled = 0; private swings = Array.from({ length: LENGTHS }, () => ({ s: V(), v: V(), was: V() })); private sunk = 0; private deep: number;
  /** How long it has lain there (s). */
  lain = 0;
  /** `m`, `c`: how it stood and its colour. `cap`: what the cut is drawn with. */
  constructor(kind: Tree, parts: Part[], m: THREE.Matrix4, c: readonly number[], thick: (y: number) => number, way: number, private floor: (x: number, z: number) => number, seed: number, cap: THREE.Material) {
    const T = buildOf(kind, parts, m, thick), e = m.elements, high = Math.hypot(e[4], e[5], e[6]), wide = Math.hypot(e[0], e[1], e[2]), cut = WOOD[kind].cut, x = e[12], y = e[13] + cut * high, z = e[14];
    this.fall = new Topple(T, x, y, z, way, floor, seed); const far = T.long; this.hitsIn = landsIn(T, (floor(x + Math.cos(way) * far, z + Math.sin(way) * far) - floor(x, z)) / far);
    this.stand.copy(m); this.deep = 0.7 + (parts.length > 1 && kind === 'spruce' ? 0 : 1.7 * Math.max(...T.reach)); const back = this.fall.frame.clone().conjugate(), p = V(), L = T.long / LENGTHS, r0 = T.r[0] / wide, roll = rand(seed + 5);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, wood: boolean) => {
      const own = new THREE.BufferGeometry(), src = geo.attributes.position, n = src.count, seg = new Uint8Array(n), mix = new Float32Array(n), at = new Float32Array(n * 3), out = new Float32Array(n), low = new Float32Array(n), pos = new Float32Array(n * 3);
      for (const [k, a] of Object.entries(geo.attributes)) if (k !== 'position') own.setAttribute(k, a as THREE.BufferAttribute); own.setIndex(geo.index); own.userData.runs = geo.userData.runs; own.setDrawRange(geo.drawRange.start, geo.drawRange.count);
      const buf = new THREE.BufferAttribute(pos, 3); buf.setUsage(THREE.DynamicDrawUsage); own.setAttribute('position', buf);
      for (let i = 0; i < n; i++) {
        p.set(src.getX(i), src.getY(i), src.getZ(i));
        // Below the cut there's nothing left of it: the foot is drawn up to where it was sawn through, no wider than it was there.
        if (p.y < cut) { if (wood) { const d = Math.hypot(p.x, p.z), k = d > r0 * 1.04 ? r0 * 1.04 / d : 1; p.x *= k; p.z *= k; } p.y = wood ? cut + 0.012 * (p.x * Math.cos(way) + p.z * Math.sin(way)) / r0 : p.y; }
        p.toArray(pos, i * 3); p.applyMatrix4(m); p.x -= x; p.y -= y; p.z -= z; p.applyQuaternion(back);
        const h = clamp(p.y / L - 0.5, 0, LENGTHS - 1.001), k = Math.floor(h); seg[i] = k; mix[i] = h - k; p.toArray(at, i * 3); const d = Math.hypot(p.x, p.z) - (wood ? T.r[Math.round(h)] * 1.3 : 0); out[i] = d > 0 ? d * d / (d + 0.6) : 0; low[i] = 0.02 + 0.09 * roll() * clamp(d);
      }
      const o = new THREE.InstancedMesh(own, mat, 1); o.setMatrixAt(0, m); o.setColorAt(0, new THREE.Color().fromArray(c as number[])); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push({ m: o, seg, mix, at, out, wood, low }); this.group.add(o); return o;
    };
    const mine = { uShed: this.own.shed, ...(typeof U.wind.value === 'number' ? { uWind: this.own.wind } : {}) };
    for (const q of parts) { const t = twin(q.mat, mine); this.mats.push(t); const o = add(q.geo, t, q.wood), runs = q.geo.userData.runs as [number, number][] | undefined; if (runs) { o.onBeforeRender = () => o.geometry.setDrawRange(...runs[0]); o.onBeforeShadow = () => o.geometry.setDrawRange(...runs[runs.length - 1]); } }
    add(cutFace(r0, cut, kind === 'snag'), cap, true).setColorAt(0, new THREE.Color(1, 1, 1));
    this.own.wind.value = typeof U.wind.value === 'number' ? U.wind.value : 0; this.own.shed.value = U.shed.value;
  }
  /** It has been cut up and carried off, or time has gone by: it makes way. */
  leave() { if (this.leaves < 0) this.leaves = 0; }
  get gone() { return this.leaves >= GONE; }
  /** Where the middle of it lies. */
  get mid() { return this.fall.lengths[LENGTHS >> 1].x; }

  update(dt: number): Fell[] {
    const F = this.fall, news = F.step(dt), first = F.lengths[0]; if (F.down >= 0) this.lain += dt;
    // Its snow comes off as it goes, and nearly all that's left as it lands.
    const go = F.down < 0 ? 0.35 * ease(0.15, 1.2, F.lean) : 0.35 + 0.55 * ease(0, 0.7, this.lain); this.shed = Math.max(this.shed, go); this.own.shed.value = Math.max(U.shed.value, this.shed); if (typeof U.wind.value === 'number') this.own.wind.value = U.wind.value * Math.cos(Math.min(1.57, F.lean)) ** 2;
    if (this.leaves >= 0) { this.leaves += dt; const k = this.leaves / GONE; this.mats.forEach((m, i) => { if (!this.meshes[i].wood) m.opacity = 1 - 0.75 * ease(0, 0.8, k); }); this.sunk = this.deep * ease(0.35, 1, k); }
    if (!this.settled) { this.swing(dt); this.carry(first); if (F.still && this.swings.every((s) => s.v.lengthSq() < 4e-4)) this.settled = 1; } else if (this.sunk) for (const { m } of this.meshes) { m.setMatrixAt(0, _m.makeTranslation(0, -this.sunk, 0).multiply(this.A)); m.instanceMatrix.needsUpdate = true; }
    return news;
  }
  /** Boughs trail behind as their trunk goes, hang the way down now is, and swing on when it stops. */
  private swing(dt: number) {
    const h = Math.min(dt, 0.05), n = 4;
    for (const [i, q] of this.swings.entries()) {
      const b = this.fall.lengths[i], v = b.v.length(), up = _a.set(0, 1, 0).applyQuaternion(b.q), to = _b.copy(b.v).multiplyScalar(-0.006 * v).addScaledVector(up, 0.10).add(_c.set(0, -0.10, 0)), jerk = _d.subVectors(b.v, q.was).clampLength(0, 7); q.was.copy(b.v);
      q.v.addScaledVector(jerk, -0.32); for (let k = 0; k < n; k++) { q.v.addScaledVector(_c.subVectors(to, q.s), SWING.w * SWING.w * h / n).multiplyScalar(Math.max(0, 1 - 2 * SWING.drag * SWING.w * h / n)); q.s.addScaledVector(q.v, h / n); } q.s.clampLength(0, SWING.most);
    }
  }
  private carry(first: Body) {
    // The whole of it goes with the foot of its trunk, and what the rest does besides is put into its corners.
    const F = this.fall, e = this.stand.elements, T = this.A.makeRotationFromQuaternion(_q.copy(F.frame).conjugate().premultiply(first.q)), foot = _a.set(0, -F.mids[0], 0).applyQuaternion(first.q).add(first.x), y0 = e[13] + WOOD[F.T.kind].cut * Math.hypot(e[4], e[5], e[6]);
    T.multiply(_m.makeTranslation(-e[12], -y0, -e[14])).multiply(this.stand); T.elements[12] += foot.x; T.elements[13] += foot.y; T.elements[14] += foot.z;
    const inv = _m.copy(T).invert().elements, R = F.lengths.map((b) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(b.q).elements; return m; }), low = F.lean > 0.5, S = this.swings;
    for (const g of this.meshes) {
      const pos = g.m.geometry.attributes.position as THREE.BufferAttribute, out = pos.array as Float32Array, { at, seg, mix, low: lift } = g;
      for (let i = 0; i < seg.length; i++) {
        const k = seg[i], t = mix[i], x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2], a = R[k], b = R[k + 1], p = F.lengths[k].x, q = F.lengths[k + 1].x, ya = y - F.mids[k], yb = y - F.mids[k + 1], o = g.out[i], s = S[k].s, u = S[k + 1].s;
        let X = (p.x + a[0] * x + a[4] * ya + a[8] * z + s.x * o) * (1 - t) + (q.x + b[0] * x + b[4] * yb + b[8] * z + u.x * o) * t, Y = (p.y + a[1] * x + a[5] * ya + a[9] * z + s.y * o) * (1 - t) + (q.y + b[1] * x + b[5] * yb + b[9] * z + u.y * o) * t, Z = (p.z + a[2] * x + a[6] * ya + a[10] * z + s.z * o) * (1 - t) + (q.z + b[2] * x + b[6] * yb + b[10] * z + u.z * o) * t;
        // Boughs that would go into the ground are laid along it, and out to the sides.
        if (low && !g.wood && Y < Math.max(p.y, q.y) - 0.02) { const cx = p.x + (q.x - p.x) * t, cz = p.z + (q.z - p.z) * t, y0 = this.floor(X, Z) + lift[i], deep = y0 - Y; if (deep > 0) { Y = y0 + 0.02 * Math.min(1, deep); const w = X - cx, v = Z - cz, l = Math.hypot(w, v) + 0.05, more = 0.35 * Math.min(0.8, deep) / l; X += w * more; Z += v * more; } }
        out[i * 3] = inv[0] * X + inv[4] * Y + inv[8] * Z + inv[12]; out[i * 3 + 1] = inv[1] * X + inv[5] * Y + inv[9] * Z + inv[13]; out[i * 3 + 2] = inv[2] * X + inv[6] * Y + inv[10] * Z + inv[14];
      }
      pos.needsUpdate = true; g.m.setMatrixAt(0, T); g.m.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() {
    this.group.removeFromParent(); for (const m of this.mats) m.dispose();
    // All but where its corners are belongs to the trees still standing, so that's all it takes with it.
    for (const { m } of this.meshes) { const g = m.geometry; for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.setIndex(null); g.dispose(); m.dispose(); }
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

/** The face of the cut: pale wood in rings, darker toward the bark, with the torn strip of the hinge standing out of it on one side. */
function cutFace(r: number, y: number, old: boolean): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], nor: number[] = [], index: number[] = [], c = new THREE.Color(), rows = [0, 0.3, 0.55, 0.8, 0.97, 1.05], n = 14, tone = old ? ['#8d8375', '#a0937f', '#8f8472', '#9c907c', '#857a69', '#4a4038'] : ['#cda878', '#e2c493', '#d6b482', '#e6cc9e', '#d9bb8b', '#6e5138'];
  for (const [j, q] of rows.entries()) for (let i = 0; i < n; i++) { const a = i / n * 6.2832; pos.push(Math.cos(a) * r * q, y - 0.004 + (j === rows.length - 1 ? 0.012 : 0), Math.sin(a) * r * q); nor.push(0, -1, 0); c.set(tone[j]).multiplyScalar(0.94 + 0.12 * ((i * 7 + j * 3) % 5) / 4).toArray(col, col.length); }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; index.push(a, b, a + n, b, b + n, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(index); return g;
}
