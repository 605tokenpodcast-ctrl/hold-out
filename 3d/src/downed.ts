/**
 * A shot moose or deer going down. It's the animal's own bones (./beasts.ts), each with its weight, hung together at joints that bend as its real
 * ones do (./physics.ts), and muscles that hold it up till they fail: all at once where the back is hit, leg by leg otherwise. So no two fall
 * alike: one folds where it stands, one sways and goes over, one that's running ploughs down on its chest. At the end it lies on its left side
 * with its legs let go, as the kill does in camp (LIES). Looks only: the rules know it's dead before it starts.
 */
import * as THREE from 'three';
import { Creature, LIES } from './beasts';
import { Joint, Physics, bend, weigh, type Body, type Touch } from './physics';
import { clamp, ease, mix, rand } from './kit';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Big = 'moose' | 'deer';
/** How it goes: on the spot, over sideways from standing, or down on its chest as it runs. */
export type Way = 'drops' | 'topples' | 'ploughs';
/** What they weigh (kg): a bull in the fall, and a white-tailed buck. */
const WEIGHT: Record<Big, number> = { moose: 430, deer: 80 };
/** What part of that each bone carries. */
const SHARE: Record<string, number> = { pelvis: 0.21, spine: 0.20, chest: 0.27, neck0: 0.05, neck1: 0.04, head: 0.045, H0: 0.045, H1: 0.018, H2: 0.007, H3: 0.003, F0: 0.03, F1: 0.012, F2: 0.005, F3: 0.0025 };
/** How far each joint goes, least and most (radians): forward and back, turned about its length, and out to the side. */
const LIMIT: Record<string, [number, number, number, number, number, number]> = {
  spine: [-0.22, 0.2, -0.16, 0.16, -0.16, 0.16], chest: [-0.2, 0.2, -0.16, 0.16, -0.16, 0.16], neck0: [-0.95, 0.75, -0.6, 0.6, -0.4, 0.4], neck1: [-0.7, 0.6, -0.5, 0.5, -0.4, 0.4], head: [-0.8, 0.6, -0.5, 0.5, -0.45, 0.45],
  H0: [-0.75, 1.35, -0.25, 0.25, -0.4, 0.4], H1: [-1.5, 0.35, -0.06, 0.06, -0.06, 0.06], H2: [-0.35, 1.6, -0.05, 0.05, -0.05, 0.05], H3: [-1.1, 0.9, -0.08, 0.08, -0.08, 0.08],
  F0: [-0.9, 1.1, -0.25, 0.25, -0.35, 0.35], F1: [-0.3, 1.7, -0.06, 0.06, -0.06, 0.06], F2: [-2.1, 0.1, -0.05, 0.05, -0.05, 0.05], F3: [-1.2, 0.9, -0.08, 0.08, -0.08, 0.08],
};
/** When each leg gives (left hind, right hind, left fore, right fore), its neck and its back: after how long it starts to, and how long that takes (s). */
const GIVES: Record<Way, { legs: [number, number][]; neck: [number, number]; roll: number }> = {
  drops: { legs: [[0.04, 0.16], [0.07, 0.2], [0, 0.14], [0.03, 0.18]], neck: [0, 0.25], roll: 0.3 },
  topples: { legs: [[0.15, 0.7], [0.75, 0.5], [0, 0.6], [0.6, 0.5]], neck: [0.3, 0.9], roll: 0 },
  ploughs: { legs: [[0.26, 0.3], [0.34, 0.35], [0, 0.14], [0.06, 0.16]], neck: [0.12, 0.45], roll: 0.05 },
};
/** Seconds of a small step: half as fine as for a tree, whose trunk is stiffer than anything here. */
const STEP = 1 / 480;

/** How a beast's joints are, over the world: to tell from one picture to the next how fast each of them goes. */
export type Pose = { p: THREE.Vector3; q: THREE.Quaternion }[];
export function poseOf(m: Creature): Pose { m.root.updateMatrixWorld(true); return m.built.joints.map((b) => { const p = V(), q = new THREE.Quaternion(); b.matrixWorld.decompose(p, q, _s); return { p, q }; }); }

const kind = (n: string) => n.replace(/(?<=^[FH])[LR]/, '');
interface Shape { mid: THREE.Vector3; inertia: THREE.Matrix3; feels: THREE.Vector3[]; thick: number }
const shapes = new Map<string, Shape[]>();
/** What of it hangs on each joint: its middle, how it spins for each kilogram, and where it touches the ground (the rump at more places: it's what comes down first when the back end tips over). Worked out once for each kind. */
function shapesOf(m: Creature): Shape[] {
  const had = shapes.get(m.kind); if (had) return had;
  const { joints, skins, inverses } = m.built, pts: number[][] = joints.map(() => []), p = V();
  for (const o of skins) { const at = o.geometry.attributes, I = at.skinIndex, W = at.skinWeight; for (let i = 0; i < at.position.count; i++) { let k = 0, w = 0; for (let j = 0; j < 4; j++) { const q = W.getComponent(i, j); if (q > w) { w = q; k = I.getComponent(i, j); } } p.fromBufferAttribute(at.position, i).applyMatrix4(o.bindMatrix).applyMatrix4(inverses[k]); pts[k].push(p.x, p.y, p.z); } }
  const out = joints.map((b, j): Shape => {
    const l = pts[j], n = b.name, leg = /^[FH][LR]/.test(n), head = n === 'head', around: [number, number, number][] = leg ? [[1, -0.4, 0], [-1, -0.4, 0], [0, -0.5, 1], [0, -0.5, -1]] : [[1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 1, 0], [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], ...(head ? [[0, -1, -1], [0, 0, -1], [1, 1, -1], [-1, 1, -1]] as [number, number, number][] : []), ...(n === 'pelvis' ? [[0, 0, 1], [0, 1, 1], [1, 1, 1], [-1, 1, 1]] as [number, number, number][] : [])];
    if (l.length < 12) return { mid: V(), inertia: new THREE.Matrix3().identity().multiplyScalar(4e-4), feels: [], thick: 0.02 };
    const { mid, inertia } = weigh(l, 1, 0.05), feels: THREE.Vector3[] = []; let thick = 0; for (let i = 0; i < l.length; i += 3) thick += Math.abs(l[i] - mid.x) / (l.length / 3);
    for (const [x, y, z] of around) { let best = -Infinity, at = 0; for (let i = 0; i < l.length; i += 3) { const d = (l[i] - mid.x) * x + (l[i + 1] - mid.y) * y + (l[i + 2] - mid.z) * z; if (d > best) { best = d; at = i; } } const q = V(l[at], l[at + 1], l[at + 2]); if (!feels.some((f) => f.distanceTo(q) < 0.015)) feels.push(q); }
    return { mid, inertia, feels, thick };
  });
  shapes.set(m.kind, out); return out;
}

/** What you'd hear and see of it: a part of its body meeting the ground, `hard` metres a second. */
export interface Thud { at: THREE.Vector3; hard: number }

export class Downed {
  readonly P: Physics; still = false; /** When its body first met the ground (s). */ down = -1;
  private parts: { bone: THREE.Bone; body: Body; mid: THREE.Vector3; up: number; joint: Joint | null; end: THREE.Vector3; from: THREE.Vector3; leg: number; strong: number; slack: number }[] = [];
  private trunk: Body[] = []; private bulk: { t: Touch; met: boolean }[] = []; private calm = 0; private weight: number; private high: number; private lo = 0; private turn = new THREE.Quaternion(); private delay: number[]; private G: (typeof GIVES)[Way];
  /**
   * `was`, `now`: how its joints were `dt` seconds ago and are now. `floor`: how high the ground is (metres). `grip`: how hard it is to slide on.
   * `trunks`: what stands there that it can't go through.
   */
  constructor(readonly m: Creature, was: Pose, now: Pose, dt: number, readonly way: Way, private floor: (x: number, z: number) => number, { seed = 1, grip = 0.5, trunks = [] as { x: number; z: number; r: number }[], on = null as THREE.Vector3 | null } = {}) {
    const big = m.kind as Big, K = WEIGHT[big], S = shapesOf(m), { joints } = m.built, P = this.P = new Physics(floor, STEP), roll = rand(seed), at = new Map<THREE.Object3D, number>(), W = this.weight = K * 9.81; this.high = big === 'moose' ? 1.5 : 0.9; const H = this.high;
    this.G = GIVES[way]; this.delay = [0, 1, 2, 3].map(() => 0.75 + 0.5 * roll()); m.limp = true; this.turn.copy(m.root.quaternion); P.posts = trunks.map((t) => ({ ...t, r: t.r + 0.04 }));
    const _v = V(), _q = new THREE.Quaternion();
    joints.forEach((bone, i) => {
      const n = bone.name, k = kind(n), share = SHARE[k]; if (!share) return; const sh = S[i], body = P.body(K * share, sh.inertia.clone().multiplyScalar(K * share)), a = now[i], b = was[i];
      body.q.copy(a.q); body.x.copy(sh.mid).applyQuaternion(a.q).add(a.p);
      if (dt > 0) { body.v.copy(body.x).sub(_v.copy(sh.mid).applyQuaternion(b.q).add(b.p)).divideScalar(dt).clampLength(0, 11); bend(_q.copy(b.q).conjugate().premultiply(a.q), body.w).divideScalar(dt).clampLength(0, 14); }
      const up = at.get(bone.parent!) ?? -1, leg = /^[FH][LR]/.test(n) ? (n[0] === 'H' ? 0 : 2) + (n[1] === 'R' ? 1 : 0) : -1; at.set(bone, this.parts.length);
      let joint: Joint | null = null; const end = V(), from = V(); let strong = 0, slack = 0;
      if (up >= 0) {
        const o = this.parts[up]; joint = new Joint(o.body, body, bone.position.clone().sub(o.mid), sh.mid.clone().negate()); const L = LIMIT[k], now0 = joint.bent(), lie = LIES[big].turn[n]; from.copy(now0);
        joint.lo.set(Math.min(L[0], now0.x), Math.min(L[2], now0.y), Math.min(L[4], now0.z)); joint.hi.set(Math.max(L[1], now0.x), Math.max(L[3], now0.y), Math.max(L[5], now0.z));
        if (lie) bend(_q.fromArray(lie), end); joint.aim.copy(now0);
        // As strong as it takes to carry it about, and when that's gone, what its sinews and its hide still hold.
        const far = { 0: 1, 1: 1, 2: 0.6, 3: 0.35 }[+k[1]] ?? 1; strong = leg >= 0 ? W * H * 0.22 * far : k === 'spine' || k === 'chest' ? W * H * 0.5 : W * H * 0.07; slack = leg >= 0 ? W * H * [0.010, 0.004, 0.0012, 0.0004][+k[1]] : k === 'spine' || k === 'chest' ? W * H * 0.14 : W * H * 0.012;
        joint.hold = strong * 6; joint.most = strong; joint.drag = leg >= 0 ? 9 : 7; joint.stop = 0.02 / (W * H); P.joints.push(joint);
      } else this.trunk.push(body);
      if (k === 'spine' || k === 'chest') this.trunk.push(body);
      for (const f of sh.feels) { const fat = this.trunk.includes(body), t = P.touch(body, f.clone().sub(sh.mid), fat ? 0.16 * H * 0.13 / W * 6 : 2e-5 * 80 / K, leg >= 0 && k[1] === '3' ? 0.8 : grip); if (fat) this.bulk.push({ t, met: false }); }
      this.parts.push({ bone, body, mid: sh.mid, up, joint, end, from, leg, strong, slack });
    });
    if (on) for (const q of this.parts) q.body.v.add(on);
    // Already going over a little to the side it will lie on, about the line its feet are on.
    const lean = { drops: 0.15, topples: 0.3, ploughs: 0.9 }[way] * (0.7 + 0.6 * roll()), ahead = V(0, 0, 1).applyQuaternion(this.trunk[2].q).setY(0).normalize().multiplyScalar(lean), foot = V(this.trunk[1].x.x, this.floor(this.trunk[1].x.x, this.trunk[1].x.z), this.trunk[1].x.z); for (const q of this.parts) { q.body.w.add(ahead); q.body.v.add(_v.copy(q.body.x).sub(foot).cross(ahead).negate()); }
    // One leg can't go through the other.
    const of = (n: string) => { const i = joints.findIndex((b) => b.name === n), q = this.parts.find((o) => o.bone.name === n)!; return { b: q.body, from: q.mid.clone().negate(), to: (this.parts.find((o) => o.bone.parent === q.bone)?.bone.position.clone() ?? V(0, -0.1 * H, 0)).sub(q.mid), r: S[i].thick }; };
    for (const e of ['F', 'H']) for (const [i, j] of [[1, 1], [2, 2], [3, 3], [1, 2], [2, 1], [2, 3], [3, 2]]) { const a = of(`${e}L${i}`), b = of(`${e}R${j}`); P.pairs.push({ a: a.b, b: b.b, a0: a.from, a1: a.to, b0: b.from, b1: b.to, r: (a.r + b.r) * 0.9 + 0.01 }); }
    P.extra = () => this.muscles(P.time);
  }
  /** How much of the strength to hold itself a leg still has. */
  private left(i: number, t: number) { const [at, long] = this.G.legs[i], k = this.delay[i]; return 1 - ease(at * k, (at + long) * k, t); }
  private muscles(t: number) {
    const G = this.G, neck = 1 - ease(G.neck[0], G.neck[0] + G.neck[1], t), lies = ease(0.7, 1.8, t);
    for (const q of this.parts) if (q.joint) {
      if (q.leg >= 0) q.body.v.clampLength(0, this.way === 'ploughs' ? 11 : 7);
      const s = q.leg >= 0 ? this.left(q.leg, t) : neck, J = q.joint; J.most = mix(q.slack, q.strong, s * s); J.hold = J.most * mix(3, 6, s);
      J.aim.lerpVectors(q.from, q.end, lies * (1 - s));
    }
    // It's heavier on one side than the other, and goes over on that one: its left, as the kill lies.
    const legs = (this.left(0, t) + this.left(1, t) + this.left(2, t) + this.left(3, t)) / 4, go = ease(G.roll, G.roll + 0.5, t) * (1 - 0.75 * legs); if (go <= 0) return;
    const right = _a.set(1, 0, 0).applyQuaternion(this.trunk[this.trunk.length - 1].q), want = clamp((0.97 - right.y) * 2.5), by = _b.copy(right).cross(_c.set(0, 1, 0)), l = by.length(); if (l < 1e-3) return;
    by.multiplyScalar(this.weight * this.high * 0.17 * go * want / l); let m = 0; for (const b of this.trunk) m += b.mass; for (const b of this.trunk) b.twist.addScaledVector(by, b.mass / m);
  }
  /** Where its chest is and how fast that goes. */
  get chest() { return this.trunk[2].x; }
  get speed() { return this.trunk[2].v; }
  /** Where the middle of it is. */
  get at() { return this.trunk[1].x; }
  /** Which way its right side looks: straight up (1) once it lies on its left. */
  get over() { return _a.set(1, 0, 0).applyQuaternion(this.trunk[1].q).y; }
  /** Goes on by `dt` seconds and puts its bones there; gives what it has struck the ground with. */
  update(dt: number): Thud[] {
    const out: Thud[] = []; if (this.still) return out; const P = this.P, fast = this.bulk.map(({ t }) => t.b.speedAt(t.b.at(t.own, _a), _b).y);
    P.step(dt);
    this.bulk.forEach((q, i) => { const on = q.t.load > 0; if (on && !q.met && fast[i] < -0.4) { out.push({ at: q.t.b.at(q.t.own, V()), hard: -fast[i] }); if (this.down < 0) this.down = P.time; } if (on) q.met = true; else if (q.t.b.at(q.t.own, _a).y - this.floor(_a.x, _a.z) > 0.15) q.met = false; });
    this.calm = this.down >= 0 && P.energy < 0.0011 * this.weight * this.high ? this.calm + dt : 0; if (this.calm > 0.4 || P.time > 7) this.still = true;
    this.put(); return out;
  }
  private put() {
    const R = this.m.root, hip = this.parts[0], o = _a.copy(hip.mid).negate().applyQuaternion(hip.body.q).add(hip.body.x), back = _q.copy(this.turn).conjugate();
    // Its root stays on the ground under its hips, so whoever asks where it is (its fur, the shade under it) is told right.
    R.position.set(o.x, this.floor(o.x, o.z), o.z); R.quaternion.copy(this.turn); hip.bone.position.copy(o).sub(R.position).applyQuaternion(back); hip.bone.quaternion.copy(hip.body.q).premultiply(back);
    for (const q of this.parts) if (q.up >= 0) q.bone.quaternion.copy(this.parts[q.up].body.q).conjugate().multiply(q.body.q);
    const t = clamp(this.P.time / 1.5); for (const b of this.m.built.joints) if (/^ear|^tail/.test(b.name)) { const l = LIES[this.m.kind as Big].turn[b.name]; b.quaternion.slerp(l ? _q.fromArray(l) : _q.identity(), t * 0.1); }
  }
}

/** What it does between the arrow and the fall: how it goes, how far it still gets (metres) and how fast (m/s), and how long it stands before it goes over (s). */
export interface Last { way: Way; far: number; fast: number; stands: number }
/**
 * By where it was hit and by chance. High, by the spine: it drops where it stands. Otherwise it's the heart or the lungs, and it has seconds left: a deer runs and goes down running,
 * or goes a few steps, stands and sways; a moose mostly does the second. `high`: how far over the middle of them the arrow went in (-1..1). `runs`: it was off already.
 */
export function lastSteps(kind: Big, high: number, runs: boolean, seed: number): Last {
  const roll = rand(seed * 31 + 7), a = roll(), b = roll(), deer = kind === 'deer';
  if (high > 0.5 && !runs) return { way: 'drops', far: 0, fast: 0, stands: 0 };
  if (runs || a < (deer ? 0.72 : 0.3)) return { way: 'ploughs', far: deer ? 4.5 + 3 * b : 3.5 + 2 * b, fast: deer ? 6.2 + b : 3.6 + 0.6 * b, stands: 0 };
  return { way: 'topples', far: deer ? 1.2 + 1.2 * b : 1 + 1.3 * b, fast: deer ? 1.5 : 1.25, stands: 0.25 + 0.6 * roll() };
}
/**
 * Which way it gets there (radians, as its root is turned) and how far: near the way it's facing, clear of trunks, not at you, and where you'll see it lie.
 * `slides`: how much further it goes as it falls. `eye`: yours; `middle`: the way you look, as a root is turned; `ground`: how high it is.
 */
export function wayOut(x: number, z: number, yaw: number, far: number, slides: number, trunks: { x: number; z: number; r: number; wide?: number }[], eye: THREE.Vector3, middle: number, ground: (x: number, z: number) => number, wet: (x: number, z: number) => boolean): { yaw: number; far: number } {
  const best = { yaw, far }, near0 = Math.hypot(x - eye.x, z - eye.z); let least = Infinity;
  for (const much of [1, 0.7, 0.45]) for (let i = -12; i <= 12; i++) {
    const a = yaw + i * 0.14, dx = -Math.sin(a), dz = -Math.cos(a), all = far * much + slides, ex = x + dx * all, ez = z + dz * all, sx = ex - eye.x, sz = ez - eye.z, l = Math.hypot(sx, sz); let cost = Math.abs(i) * 0.18 + (1 - much) * 1.2 + Math.max(0, l - near0) * 0.2 + Math.max(0, near0 - l - 2) * 0.35 + Math.max(0, 9 - l) * 1.5;
    for (const t of trunks) {
      const ox = t.x - x, oz = t.z - z, on = ox * dx + oz * dz, off = Math.abs(ox * dz - oz * dx) - t.r; if (on > -0.5 && on < all + 1.2) cost += off < 0.45 ? 8 : 0.8 * Math.exp(-(off - 0.45) * 2);
      // One that stands between you and where it ends up.
      const px = t.x - eye.x, pz = t.z - eye.z, k = (px * sx + pz * sz) / l; if (k > 1 && k < l + 0.5) cost += 3.5 * clamp((Math.max(t.r, t.wide ?? 0) + 1 - Math.abs(px * sz - pz * sx) / l) / 0.9);
    }
    const to = Math.atan2(-sx, -sz); cost += Math.max(0, Math.abs(Math.atan2(Math.sin(to - middle), Math.cos(to - middle))) - 0.42) * 12;
    for (let d = 1; d <= all + 1; d += 1) if (wet(x + dx * d, z + dz * d)) cost += 2;
    // Behind a rise, or down in a dip, you'd not see it.
    const low = ground(ex, ez) + 0.35; let hid = 0; for (let d = 2; d < l - 1; d += 1) hid = Math.max(hid, ground(eye.x + sx * d / l, eye.z + sz * d / l) + 0.4 - (eye.y + (low - eye.y) * d / l)); cost += Math.min(9, hid * 14);
    // Nor on a bank so steep that it would slide on down out of sight.
    const e = 1.2, steep = Math.hypot(ground(ex + e, ez) - ground(ex - e, ez), ground(ex, ez + e) - ground(ex, ez - e)) / (2 * e); cost += Math.max(0, steep - 0.25) * 14;
    if (cost < least) { least = cost; best.yaw = a; best.far = far * much; }
  }
  return best;
}

/** A bird that's hit: it's thrown over, or falls out of the air, and beats about for a moment before it's still. */
export class Dropped {
  readonly P: Physics; still = false; down = -1; private body: Body; private mid = V(); private beat = 0; private next = 0.05; private side: number; private legs = 0; private roll: () => number; private calm = 0;
  /** `v`: how fast it goes (m/s). */
  constructor(readonly m: Creature, v: THREE.Vector3, private floor: (x: number, z: number) => number, seed = 1) {
    const { joints, skins, inverses } = m.built, pts: number[] = [], p = V(), R = m.root, roll = this.roll = rand(seed), side = this.side = roll() < 0.5 ? -1 : 1, on = new Set(['body', 'tail'].map((n) => joints.findIndex((b) => b.name === n)));
    const o = skins[0], at = o.geometry.attributes; for (let i = 0; i < at.position.count; i++) if (on.has(at.skinIndex.getX(i))) { const k = at.skinIndex.getX(i); p.fromBufferAttribute(at.position, i).applyMatrix4(o.bindMatrix).applyMatrix4(inverses[k]).add(_b.setFromMatrixPosition(_m.copy(inverses[k]).invert())); pts.push(p.x, p.y, p.z); }
    const { mid, inertia } = weigh(pts, 0.6, 0.03), P = this.P = new Physics(floor, STEP), b = this.body = P.body(0.6, inertia); this.mid.copy(mid); m.limp = true; this.legs = m.look.legs?.value.y ?? 0;
    b.q.copy(R.quaternion); b.x.copy(mid).applyQuaternion(b.q).add(R.position); b.v.copy(v); b.w.set(roll() - 0.5, roll() - 0.5, roll() - 0.5).multiplyScalar(9);
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) { let best = -Infinity, k = 0; for (let i = 0; i < pts.length; i += 3) { const d = pts[i] * x + pts[i + 1] * y + pts[i + 2] * z; if (d > best) { best = d; k = i; } } P.touch(b, V(pts[k], pts[k + 1], pts[k + 2]).sub(mid), 3e-4, 0.6); }
    P.extra = () => { const s = b.v.length(); b.push.addScaledVector(b.v, -0.03 * s); b.w.multiplyScalar(1 - (this.down < 0 ? 1.5 : 7) * STEP);
      // Nothing holds it up on its feet any more: over it goes, onto its side.
      if (this.down >= 0) { const up = _c.set(0, 1, 0).applyQuaternion(b.q).y; if (up > 0.05) b.twist.addScaledVector(_s.set(0, 0, -1).applyQuaternion(b.q), side * Math.min(1, up * 2) * 0.42); const f = _s.set(0, 0, -1).applyQuaternion(b.q), n = f.y; if (Math.abs(n) > 0.3) b.twist.addScaledVector(_c.set(f.x, 0, f.z).cross(f).normalize(), (0.3 - Math.abs(n)) * 1.6); } };
  }
  get at() { return this.body.x; }
  update(dt: number): Thud[] {
    if (this.still) return []; const { P, body: b, m } = this, out: Thud[] = [], had = b.v.y; P.step(dt);
    if (this.down < 0 && P.touches.some((t) => t.load > 0)) { this.down = P.time; out.push({ at: b.x.clone(), hard: -had }); }
    // Its nerves go on for a second: the wings beat, and throw it about.
    const k = clamp(1 - P.time / 1.5); this.beat += dt * 62; if (this.down >= 0 && P.time > this.next && k > 0.1) { this.next = P.time + 0.07 + 0.1 * this.roll(); b.v.y += 0.7 * k; b.v.x += (this.roll() - 0.5) * 0.8 * k; b.v.z += (this.roll() - 0.5) * 0.8 * k; b.w.add(_a.set(this.roll() - 0.5, this.roll() - 0.5, this.roll() - 0.5).multiplyScalar(11 * k)); }
    m.root.quaternion.copy(b.q); m.root.position.copy(b.x).sub(_a.copy(this.mid).applyQuaternion(b.q)); m.fly(this.beat, 1.5 * k, k > 0.02, 0.15, 0); if (m.look.legs) m.tuck(this.legs += (0.8 - this.legs) * Math.min(1, dt * 5));
    this.calm = this.down >= 0 && k <= 0 && P.energy < 0.004 ? this.calm + dt : 0; if (this.calm > 0.25 || P.time > 6) this.still = true; return out;
  }
}
const _a = V(), _b = V(), _c = V(), _s = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
