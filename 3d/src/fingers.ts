/**
 * Hands with joints in them. The gloves were sculpted with the hand flat and its fingers spread (../art/blender/survivor/gloves.py, which has the same numbers), so that each finger has a skin of its own all
 * round. None of the figure's own joints is in a finger, so each finger is given three here, over the places it was sculpted over, and its skin is shared out between them as the model comes in. How far each is
 * bent: as a hand hangs, or opens, or as far as it takes to close on what's in it (grasp.ts).
 */
import * as THREE from 'three';
import { shares, type Group } from './models';

type P = readonly [number, number, number];
/** Where a hand is on the figure as it was made: its wrist, and down the arm, toward the palm and forward (figure.ts). */
export interface Hand { wrist: THREE.Vector3; down: THREE.Vector3; palm: THREE.Vector3; fwd: THREE.Vector3 }
/** A hand's own space: x out of the palm, y down the hand from the wrist, z toward the thumb. A finger is four places in it: its knuckle, its two joints and the middle of its tip; the last of them is the thumb. */
export const KNUCKLE: P[] = [[0.0031, 0.0852, 0.0319], [0.0031, 0.0882, 0.0106], [0.0031, 0.0882, -0.0106], [0.0046, 0.0855, -0.0309], [0.004, 0.02, 0.024]], THICK = [0.0115, 0.0119, 0.0115, 0.0103, 0.0142];
const LONG = [0.087, 0.095, 0.089, 0.072], PART = [0.42, 0.31, 0.27], rad = Math.PI / 180;
/** How a hand is held: each finger bent so far at its three joints (radians from straight down the hand) and leaning so far to the thumb's side; and which way each length of the thumb points. */
export interface Pose { bent: number[][]; lean: number[]; thumb: THREE.Vector3[] }
const way = (...p: P[]) => p.slice(1).map((q, i) => new THREE.Vector3(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2])), T0 = KNUCKLE[4];
const pose = (bent: (i: number) => number[], lean: number[], thumb: THREE.Vector3[]): Pose => ({ bent: [0, 1, 2, 3].map((i) => bent(i).map((b) => b * rad)), lean: lean.map((l) => l * rad), thumb: thumb.map((d) => d.clone().normalize()) });
/** The thumb as sculpted; how long each length of it is, and of the fingers. */
const FLAT = way(T0, [0.015, 0.042, 0.05], [0.0235, 0.066, 0.065], [0.03, 0.0885, 0.074]);
export const LENGTH = [...LONG.map((l) => PART.map((p) => l * p)), FLAT.map((d) => d.length())];
/** As sculpted; open, eased, the little finger curled a bit more than the first; loose, as a hand hangs; and shut round nothing much, from where a hand closes on what it has hold of. */
const LAID = pose(() => [8, 17, 25], [10, 3, -4.5, -12.5], FLAT);
export const OPEN = pose((i) => [12 + 4 * i, 27 + 4 * i, 42 + 4 * i], [6, 2, -2.5, -7.5], way(T0, [0.0165, 0.043, 0.0485], [0.028, 0.068, 0.0595], [0.038, 0.091, 0.064])), LOOSE = pose((i) => [24 + 4 * i, 62 + 4 * i, 92 + 4 * i], [2.5, 0.8, -1, -3], way(T0, [0.019, 0.044, 0.046], [0.036, 0.068, 0.0515], [0.0505, 0.0905, 0.05])), SHUT = pose(() => [40, 130, 185], [1, 0.3, -0.3, -1], way(T0, [0.019, 0.0445, 0.046], [0.042, 0.065, 0.053], [0.054, 0.089, 0.0505]));
export const like = (p: Pose): Pose => ({ bent: p.bent.map((b) => [...b]), lean: [...p.lean], thumb: p.thumb.map((d) => d.clone()) });
/** From one way of holding it toward another, in place. */
export function toward(p: Pose, q: Pose, k: number): Pose {
  p.bent.forEach((b, i) => b.forEach((v, j) => { b[j] = v + (q.bent[i][j] - v) * k; })); p.lean.forEach((v, i) => { p.lean[i] = v + (q.lean[i] - v) * k; }); p.thumb.forEach((d, j) => d.lerp(q.thumb[j], k).normalize()); return p;
}
/** Which way a length of a finger points (4: the thumb). */
export const points = (p: Pose, i: number, j: number, out: THREE.Vector3): THREE.Vector3 => { if (i > 3) return out.copy(p.thumb[j]); const b = p.bent[i][j], c = Math.cos(b); return out.set(Math.sin(b), c * Math.cos(p.lean[i]), c * Math.sin(p.lean[i])); };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), SIDE = new THREE.Vector3(0, 0, 1);
/** Each length of a finger as sculpted: where it starts and which way it runs. */
const CHAINS = KNUCKLE.map((k, i) => { const at = new THREE.Vector3(...k); return [0, 1, 2].map((j) => { const d = points(LAID, i, j, new THREE.Vector3()), from = at.clone(); at.addScaledVector(d, LENGTH[i][j]); return { from, d, l: LENGTH[i][j] }; }); });
/** Which finger a place on the sculpted hand is on (4 the thumb) and how far along it, in lengths: below 0 it's still the palm. */
export function fingerAt(p: THREE.Vector3): { chain: number; at: number } {
  let best = 9, chain = 0, at = -9;
  CHAINS.forEach((c, i) => c.forEach((s, j) => { const t = _a.copy(p).sub(s.from).dot(s.d) / s.l, k = Math.min(1, Math.max(0, t)), e = p.distanceTo(_b.copy(s.from).addScaledVector(s.d, k * s.l)) - THICK[i] * (i === 4 ? 1.12 - 0.12 * (j + k) : 1); if (e < best - 1e-7) { best = e; chain = i; at = j + (j ? Math.max(0, t) : t); } }));
  return { chain, at };
}
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** What share of a place goes with which two lengths of its finger, one after the other, and the rest with the hand. Round a joint the skin follows both its lengths, a good way to either side. */
export function shared(on: { chain: number; at: number }): { near: number; first: number; second: number } {
  const w = on.chain === 4 ? ease(0.1, 0.95, on.at) : ease(-0.22, 0.42, on.at), near = on.at < 1.5 ? 0 : 1, k = ease(near + 0.66, near + 1.34, on.at); return { near, first: w * (1 - k), second: w * k };
}

/** How many joints a hand has in its fingers. */
export const JOINTS = 15;
const own = (H: Hand) => new THREE.Matrix4().makeBasis(H.palm, H.down, H.fwd);
/** Shares the skin of a model's gloves out between the joints of their fingers, which come after the figure's own `bones`: the left hand's, then the right's, finger by finger from the knuckle. */
export function jointed(g: Group, hands: Hand[], bones: number) {
  const glove = g.parts.find((q) => q.name === 'glove'), A = g.attributes, J = A.skinIndex, W = A.skinWeight; if (!glove || !J || !W) return; const back = hands.map((H) => own(H).invert()), o = new THREE.Vector3(), turned = glove as typeof glove & { jointed?: boolean }; if (turned.jointed) return; turned.jointed = true;
  for (let k = glove.at; k < glove.at + glove.corners; k++) {
    const i = A.position.getX(k) < 0 === hands[0].wrist.x < 0 ? 0 : 1, on = fingerAt(o.fromBufferAttribute(A.position, k).sub(hands[i].wrist).applyMatrix4(back[i])), { near, first, second } = shared(on), rest = 1 - first - second; if (rest >= 0.999) continue;
    const all = [0, 1, 2, 3].map((q) => [J.getComponent(k, q), W.getComponent(k, q) * rest]).filter((q) => q[1] > 0), at = bones + i * JOINTS + on.chain * 3 + near; all.push([at, first], [at + 1, second]); all.sort((a, b) => b[1] - a[1]); all.length = Math.min(4, all.length);
    const w = shares([0, 1, 2, 3].map((q) => all[q]?.[1] ?? 0)); for (let q = 0; q < 4; q++) { J.setComponent(k, q, all[q]?.[0] ?? 0); (W.array as Uint8Array)[k * 4 + q] = w[q]; }
  }
}
/** The fingers of one hand, as joints that hang from the hand's own. */
export class Fingers {
  readonly joints: THREE.Bone[] = []; private m: THREE.Matrix4; private back: THREE.Matrix4;
  constructor(H: Hand, hand: THREE.Object3D, name: string) {
    this.m = own(H); this.back = this.m.clone().invert();
    CHAINS.forEach((c, i) => { let on = hand, was = new THREE.Vector3(); c.forEach((s, j) => { const b = new THREE.Bone(); b.name = `finger${i}${j}${name}`; b.position.copy(s.from).sub(was).applyMatrix4(this.m); was = s.from; on.add(b); on = b; this.joints.push(b); }); });
  }
  /** Holds them so. */
  hold(p: Pose) {
    for (let i = 0; i < 5; i++) { _q.identity(); for (let j = 0; j < 3; j++) { const s = CHAINS[i][j]; basis(s.d, _m).invert(); _n.copy(this.m).multiply(basis(points(p, i, j, _a), _o)).multiply(_m).multiply(this.back); _p.setFromRotationMatrix(_n); this.joints[i * 3 + j].quaternion.copy(_q.invert()).multiply(_p); _q.copy(_p); } }
  }
}
const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _o = new THREE.Matrix4(), _p = new THREE.Quaternion(), _q = new THREE.Quaternion(), _x = new THREE.Vector3(), _z = new THREE.Vector3();
const basis = (y: THREE.Vector3, out: THREE.Matrix4) => { _x.crossVectors(y, SIDE).normalize(); return out.makeBasis(_x, y, _z.crossVectors(_x, y)); };
