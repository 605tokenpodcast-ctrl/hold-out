/** Small things lying about a shelter: what you carry, and what you carve. Built here, each a few hundred corners at the most. */
import * as THREE from 'three';
import { tool } from './gear';
import { bowShape } from './slung';
import { trs, type Build, type Grain, type Stuff } from './kit';

type V = [number, number, number];
/** The camp's stuffs (CampMats), or those of what's in your hands (acts/stuff.ts). */
interface Stuffs { bark: Grain; wood: Grain; cloth: THREE.Material; cut: THREE.Material; hide: THREE.Material; plain: THREE.Material; tool?: THREE.Material | null }
/** A shape turned on a lathe, from [radius, height] points, set down at `at`. */
const turned = (b: Build, m: Stuff, pts: [number, number][], color: string, at: THREE.Matrix4, sides = 18) => {
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.3 + 0.12 * Math.abs(uv.getX(i) * 2 - 1), uv.getY(i) * 0.12);
  b.add(m, g, color, at);
};
/** A bent rod through `pts`, its thickness going from one to the next of `thick`. */
export function bent(b: Build, m: Stuff, pts: V[], thick: number[], color: string, at = new THREE.Matrix4(), n = 12, sides = 6) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, n, 1, sides), p = g.attributes.position, o = new THREE.Vector3(), q = new THREE.Vector3(), uv = g.attributes.uv, len = c.getLength();
  for (let i = 0; i < p.count; i++) { const t = Math.floor(i / (sides + 1)) / n, k = t * (thick.length - 1), j = Math.min(thick.length - 2, Math.floor(k)), r = thick[j] + (thick[j + 1] - thick[j]) * (k - j); c.getPointAt(t, o); q.fromBufferAttribute(p, i).sub(o).multiplyScalar(r).add(o); p.setXYZ(i, q.x, q.y, q.z); uv.setXY(i, 0.3 + 0.16 * Math.abs(uv.getY(i) * 2 - 1), uv.getX(i) * len * 0.8); }
  b.add(m, g, color, at);
}
const into = (at: V, turn: number, more: V = [0, 0, 0]) => trs(at, [more[0], turn, more[2]]);

/** A leather notebook, thumbed and swollen, tied with a thong, a pencil beside it. */
export function journal(b: Build, M: Stuffs, at: V, turn: number) {
  const m = into(at, turn), put = (s: V, p: V, c: string, rot: V = [0, 0, 0], mat: Stuff = M.hide) => b.add(mat, new THREE.BoxGeometry(...s), c, trs(p, rot).premultiply(m));
  put([0.165, 0.004, 0.225], [0, 0.004, 0], '#5a3a22').add(M.cut, new THREE.BoxGeometry(0.152, 0.022, 0.212, 1, 1, 1), '#cdbf9f', trs([0.002, 0.017, 0], [0, 0, 0.02]).premultiply(m));
  put([0.167, 0.004, 0.227], [0.001, 0.031, 0], '#6b4528', [0, 0.012, 0.045]);
  b.add(M.hide, new THREE.CylinderGeometry(0.0165, 0.0165, 0.226, 8, 1, false, Math.PI, Math.PI).rotateX(Math.PI / 2), '#53341e', trs([-0.081, 0.0175, 0]).premultiply(m));
  put([0.172, 0.002, 0.007], [0.001, 0.0345, 0.03], '#2f1d12', [0, 0.05, 0.045]); put([0.004, 0.036, 0.007], [0.087, 0.018, 0.026], '#2f1d12');
  b.log(M.cut, [at[0] + 0.12, 0.006, at[2] - 0.07], [at[0] + 0.16, 0.006, at[2] + 0.07], 0.0042, '#b98a2e', 0.0042, 6).log(M.cut, [at[0] + 0.16, 0.006, at[2] + 0.07], [at[0] + 0.1645, 0.006, at[2] + 0.086], 0.0042, '#cfae7c', 0.0008, 6);
}
/** An iron frying pan. */
export function pan(b: Build, M: Stuffs, at: V, turn: number) {
  const m = into(at, turn); if (M.tool) { b.add(M.tool, tool('pan'), 0xffffff, m); return; }
  turned(b, M.cut, [[0, 0.004], [0.095, 0.004], [0.103, 0.009], [0.127, 0.047], [0.131, 0.047], [0.128, 0.04], [0.106, 0.002], [0.098, 0], [0, 0]].reverse() as [number, number][], '#2b2928', m, 26);
  bent(b, M.cut, [[0.125, 0.041, 0], [0.16, 0.05, 0], [0.24, 0.056, 0], [0.31, 0.052, 0]], [0.008, 0.007, 0.009, 0.011], '#262423', m, 8, 6);
}
/** A mouth organ: two bright plates with the wooden comb between. */
export function harmonica(b: Build, M: Stuffs, at: V, turn: number) {
  const m = into(at, turn), cap = (s: number) => new THREE.CylinderGeometry(0.5, 0.5, 0.118, 10, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.02 * s, 0.026);
  b.add(M.cut, new THREE.BoxGeometry(0.122, 0.009, 0.028), '#5c2f1b', trs([0, 0.0125, 0]).premultiply(m)).add(M.cut, cap(1).rotateX(Math.PI / 2 * 0), '#aab2b6', trs([0, 0.016, 0], [-Math.PI / 2, 0, 0], [1, 1.2, 0.4]).premultiply(m));
  b.add(M.cut, new THREE.BoxGeometry(0.108, 0.008, 0.022), '#9da5a9', trs([0, 0.005, 0]).premultiply(m)).add(M.cut, new THREE.BoxGeometry(0.108, 0.007, 0.02), '#b7bfc2', trs([0, 0.0205, 0]).premultiply(m));
}
/** A worn pack of cards, half squared up. */
export function cards(b: Build, M: Stuffs, at: V, turn: number) {
  const m = into(at, turn), one = (p: V, a: number, c: string, s: V = [0.063, 0.0012, 0.088]) => b.add(M.cut, new THREE.BoxGeometry(...s), c, trs(p, [0, a, 0]).premultiply(m));
  one([0, 0.006, 0], 0, '#d5ccb6', [0.063, 0.012, 0.088]); one([0.002, 0.0135, -0.001], 0.05, '#ded6c2'); one([-0.003, 0.0148, 0.002], -0.09, '#d9d0ba'); one([-0.003, 0.0156, 0.002], -0.09, '#8d2a26', [0.054, 0.0008, 0.079]);
  one([0.075, 0.0012, 0.03], 0.7, '#e2dac8'); one([0.075, 0.002, 0.03], 0.7, '#8d2a26', [0.054, 0.0006, 0.079]);
}
/** The little carved companion: a standing man in a long coat, his hands folded in front. */
export function carvedMan(b: Build, M: Stuffs, at: V, turn = 0, k = 1) {
  const m = into(at, turn).multiply(new THREE.Matrix4().makeScale(k, k, k)), W = M.cut;
  turned(b, W, [[0, 0], [0.04, 0], [0.043, 0.008], [0.036, 0.05], [0.031, 0.085], [0.035, 0.118], [0.03, 0.136], [0.013, 0.146], [0.013, 0.152], [0.024, 0.163], [0.026, 0.18], [0.02, 0.196], [0.027, 0.198], [0.022, 0.212], [0, 0.219]], '#d9bd92', m, 9);
  for (const s of [-1, 1]) bent(b, W, [[s * 0.031, 0.126, 0], [s * 0.042, 0.1, 0.008], [s * 0.03, 0.082, 0.028], [s * 0.004, 0.084, 0.036]], [0.01, 0.0105, 0.009, 0.008], '#cbae82', m, 6, 5);
  b.add(W, new THREE.ConeGeometry(0.005, 0.012, 4), '#d9bd92', trs([0, 0.176, 0.026], [1.2, 0, 0]).premultiply(m));
}
/** A hollowed cup with a stub of a handle. */
export function cup(b: Build, M: Stuffs, at: V, turn: number) {
  const m = into(at, turn); turned(b, M.cut, [[0, 0.014], [0.028, 0.016], [0.036, 0.034], [0.039, 0.078], [0.0435, 0.08], [0.046, 0.074], [0.043, 0.03], [0.034, 0.002], [0, 0]].reverse() as [number, number][], '#c9a274', m, 14);
  bent(b, M.cut, [[0.042, 0.064, 0], [0.066, 0.062, 0], [0.068, 0.036, 0], [0.041, 0.028, 0]], [0.007, 0.0075, 0.007, 0.006], '#b98f60', m, 8, 5);
}
export function spoon(b: Build, M: Stuffs, at: V, turn: number) {
  const m = into(at, turn); bent(b, M.cut, [[-0.11, 0.014, 0], [-0.03, 0.01, 0.002], [0.05, 0.014, 0], [0.075, 0.012, 0]], [0.0075, 0.0052, 0.0055, 0.009], '#d3b183', m, 8, 6);
  turned(b, M.cut, [[0, 0.004], [0.015, 0.007], [0.024, 0.017], [0.027, 0.016], [0.018, 0.002], [0, 0]].reverse() as [number, number][], '#cda877', trs([0.098, 0.001, 0], [0, 0, 0], [1.35, 1, 1]).premultiply(m), 12);
}
/** A bow standing on its tip: belly to the room, the string behind. */
export function bowAt(b: Build, M: Stuffs, foot: V, head: V, out: V) {
  if (M.tool) {
    const y = new THREE.Vector3(...head).sub(new THREE.Vector3(...foot)).normalize(), z = new THREE.Vector3(...out).negate(); z.addScaledVector(y, -z.dot(y)).normalize();
    bowShape(b, M.plain, M.tool, new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(new THREE.Vector3(...foot).addScaledVector(y, 0.667).addScaledVector(z, -0.165))); return;
  }
  const at = (t: number, k: number): V => [0, 1, 2].map((i) => foot[i] + (head[i] - foot[i]) * t + out[i] * k) as V, bend = [0, 0.055, 0.115, 0.15, 0.16, 0.15, 0.115, 0.055, 0];
  bent(b, M.wood, bend.map((k, i) => at(i / 8, k)), [0.006, 0.0105, 0.0125, 0.0135, 0.0165, 0.0135, 0.0125, 0.0105, 0.006], '#a87c4c', undefined, 20, 7);
  bent(b, M.hide, [at(0.44, 0.158), at(0.5, 0.16), at(0.56, 0.158)], [0.0185, 0.0195, 0.0185], '#4a2e1c', undefined, 4, 8);
  b.log(M.plain, at(0.01, 0), at(0.99, 0), 0.0016, '#d8d0b8', 0.0016, 3);
}
/** A cut willow pole with its line wound on near the butt. */
export function rod(b: Build, M: Stuffs, foot: V, head: V) {
  const at = (t: number, k = 0): V => [foot[0] + (head[0] - foot[0]) * t, foot[1] + (head[1] - foot[1]) * t, foot[2] + (head[2] - foot[2]) * t + k];
  bent(b, M.bark, [at(0), at(0.3, 0.012), at(0.65, -0.01), at(1, 0.03)], [0.012, 0.0105, 0.0075, 0.0035], '#a08f74', undefined, 12, 6);
  bent(b, M.cloth, [at(0.2, 0.008), at(0.25, 0.011), at(0.3, 0.012)], [0.0125, 0.0165, 0.0125], '#7f8f86', undefined, 4, 7);
  b.log(M.plain, at(0.3, 0.02), at(1, 0.033), 0.0009, '#c9d2cc', 0.0009, 3);
}
/** A folding camp shovel, blade down. */
export function shovel(b: Build, M: Stuffs, foot: V, head: V, side: number) {
  const up = new THREE.Vector3(head[0] - foot[0], head[1] - foot[1], head[2] - foot[2]), len = up.length(), m = new THREE.Matrix4().compose(new THREE.Vector3(...foot), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.normalize()), new THREE.Vector3(1, 1, 1)).multiply(new THREE.Matrix4().makeRotationY(side * Math.PI / 2));
  const g = new THREE.PlaneGeometry(1, 1, 8, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2, t = p.getY(i) + 0.5, w = 0.078 * Math.pow(Math.min(1, t * 2.4 + 0.02), 0.55); p.setXYZ(i, x * w, t * 0.22, 0.018 * x * x - 0.012 * Math.sin(t * 3)); } g.computeVertexNormals();
  const back = g.clone(), ix = back.index!.array; for (let i = 0; i < ix.length; i += 3) { const k = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = k; } back.computeVertexNormals();
  b.add(M.cut, g, '#4d5553', m).add(M.cut, back, '#444b49', m); const h = (y: number): V => new THREE.Vector3(0, y, -0.008).applyMatrix4(m).toArray() as V;
  b.log(M.cut, h(0.2), h(0.27), 0.016, '#2c3031', 0.014, 9).log(M.wood, h(0.25), h(len - 0.03), 0.013, '#a5814f', 0.0125, 8);
  const e = new THREE.Vector3(1, 0, 0).transformDirection(m).multiplyScalar(0.05), q = h(len - 0.015); b.log(M.wood, [q[0] - e.x, q[1] - e.y, q[2] - e.z], [q[0] + e.x, q[1] + e.y, q[2] + e.z], 0.014, '#a5814f', 0.014, 8);
}
/** A spruce spear, shaved to a point and hardened black in the fire. */
export function spear(b: Build, M: Stuffs, foot: V, head: V) {
  const at = (t: number): V => [0, 1, 2].map((i) => foot[i] + (head[i] - foot[i]) * t) as V;
  bent(b, M.wood, [at(0), at(0.3), at(0.62), at(0.9)], [0.0145, 0.0155, 0.014, 0.012], '#b59a72', undefined, 8, 7);
  b.log(M.cut, at(0.9), at(0.965), 0.012, '#6b5138', 0.0065, 7).log(M.cut, at(0.965), at(1), 0.0065, '#231a14', 0.0008, 7);
}
