/**
 * Hands that open. The gloves were sculpted with the hand flat and its fingers spread (../art/blender/survivor/gloves.py, which has the same numbers), so that each finger has a skin of its own all round, and no joint of
 * the figure's bends them. Here they're bent along the joints they were sculpted over, worked out once from the model as it comes: shut round a handle, which is how the figure has them, and loose and open, as
 * more shapes it can pull (figure.ts).
 */
import * as THREE from 'three';
import type { Group } from './models';
import { SLANT } from './wrists';

type P = readonly [number, number, number];
/** Where a hand is on the figure as it was made: its wrist, and down the arm, toward the palm and forward (figure.ts). */
export interface Hand { wrist: THREE.Vector3; down: THREE.Vector3; palm: THREE.Vector3; fwd: THREE.Vector3 }
/** A hand's own space: x out of the palm, y down the hand from the wrist, z toward the thumb. A finger is four places in it: its knuckle, its two joints and the middle of its tip. */
const KNUCKLE: P[] = [[0.0031, 0.0852, 0.0319], [0.0031, 0.0882, 0.0106], [0.0031, 0.0882, -0.0106], [0.0046, 0.0855, -0.0309]], LONG = [0.087, 0.095, 0.089, 0.072], PART = [0.42, 0.31, 0.27], THICK = [0.0115, 0.0119, 0.0115, 0.0103, 0.0142];
const rad = Math.PI / 180;
/** A finger bent so far at each joint (degrees from straight down the hand), and leaning so far to the thumb's side. */
const finger = (i: number, bent: number[], lean: number): P[] => { const out: P[] = [KNUCKLE[i]]; for (let j = 0; j < 3; j++) { const l = LONG[i] * PART[j], s = Math.sin(bent[j] * rad), c = Math.cos(bent[j] * rad), p = out[j]; out.push([p[0] + s * l, p[1] + c * l * Math.cos(lean * rad), p[2] + c * l * Math.sin(lean * rad)]); } return out; };
/** As sculpted; open, eased, the little finger curled a bit more than the first; loose, as a hand hangs; and shut, round a handle that runs through the fist (the joints on a ring about it). */
const LAID = [0, 1, 2, 3].map((i) => finger(i, [8, 17, 25], [10, 3, -4.5, -12.5][i])), OPEN = [0, 1, 2, 3].map((i) => finger(i, [12 + 4 * i, 27 + 4 * i, 42 + 4 * i], [6, 2, -2.5, -7.5][i])), LOOSE = [0, 1, 2, 3].map((i) => finger(i, [24 + 4 * i, 62 + 4 * i, 92 + 4 * i], [2.5, 0.8, -1, -3][i]));
const SHUT = KNUCKLE.map((k, i): P[] => [k, ...[2.05, 0.92, -0.3].map((a, j): P => { const R = i < 3 ? 0.0262 : 0.0245; return [0.03 + Math.cos(a) * R * 1.03, 0.088 + Math.sin(a) * R + (i === 1 || i === 2 ? 0.003 : 0), [0.031, 0.0103, -0.0103, -0.03][i] * (0.98 - 0.05 * j)]; })]);
LAID.push([[0.004, 0.02, 0.024], [0.015, 0.042, 0.05], [0.0235, 0.066, 0.065], [0.03, 0.0885, 0.074]]); OPEN.push([[0.004, 0.02, 0.024], [0.0165, 0.043, 0.0485], [0.028, 0.068, 0.0595], [0.038, 0.091, 0.064]]);
LOOSE.push([[0.004, 0.02, 0.024], [0.019, 0.044, 0.046], [0.036, 0.068, 0.0515], [0.0505, 0.0905, 0.05]]); SHUT.push([[0.004, 0.02, 0.024], [0.019, 0.0445, 0.046], [0.042, 0.065, 0.053], [0.054, 0.089, 0.0505]]);

/** Shut round a handle that lies aslant across the palm, as far as it ever does (`SLANT`, wrists.ts): further down the first finger, and by the heel of the hand at the little one. */
const ASLANT = KNUCKLE.map((k, i): P[] => [k, ...SHUT[i].slice(1).map((p): P => [p[0], 0.088 + (p[1] - 0.088) * 1.1 + p[2] * Math.tan(SLANT), p[2]])]);
ASLANT.push([[0.004, 0.02, 0.024], [0.0175, 0.0465, 0.047], [0.0375, 0.075, 0.0555], [0.0515, 0.104, 0.053]]);

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), SIDE = new THREE.Vector3(0, 0, 1);
const v3 = (p: P) => new THREE.Vector3(...p);
/** Each length of a finger: where it starts as sculpted, which way and how long it runs, and for each way of holding it where it goes, how it turns and how much longer it gets. */
const lengths = (i: number) => [0, 1, 2].map((j) => {
  const way = (pose: P[][]) => { const d = v3(pose[i][j + 1]).sub(v3(pose[i][j])); return { at: v3(pose[i][j]), l: d.length(), d: d.normalize() }; }, basis = (y: THREE.Vector3) => { const x = new THREE.Vector3().crossVectors(y, SIDE).normalize(); return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)); }, was = way(LAID);
  return { from: was.at, d: was.d, l: was.l, to: [SHUT, LOOSE, OPEN, ASLANT].map((q) => { const w = way(q); return { at: w.at, grow: w.l / was.l - 1, turn: new THREE.Quaternion().setFromRotationMatrix(basis(w.d).multiply(basis(was.d).invert())) }; }) };
});
const CHAINS = THICK.map((r, i) => ({ r, segs: lengths(i) }));
/** Ways of holding it, as `bend` counts them. */
export const SHUTS = 0, HANGS = 1, OPENS = 2;

/** Which finger a place on the sculpted hand is on (4 the thumb) and how far along it, in lengths: below 0 it's still the palm. */
export function fingerAt(p: THREE.Vector3): { chain: number; at: number } {
  let best = 9, chain = 0, at = -9;
  CHAINS.forEach((c, i) => c.segs.forEach((s, j) => { const t = _a.copy(p).sub(s.from).dot(s.d) / s.l, k = Math.min(1, Math.max(0, t)), e = p.distanceTo(_b.copy(s.from).addScaledVector(s.d, k * s.l)) - c.r * (i === 4 ? 1.12 - 0.12 * (j + k) : 1); if (e < best - 1e-7) { best = e; chain = i; at = j + (j ? Math.max(0, t) : t); } }));
  return { chain, at };
}
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Moves a place on the sculpted hand, and the way its skin faces, to where they are when it's held one way or another. */
export function bend(p: THREE.Vector3, n: THREE.Vector3, on: { chain: number; at: number }, pose: number) {
  const C = CHAINS[on.chain], thumb = on.chain === 4, w = thumb ? ease(0.1, 0.95, on.at) : ease(-0.22, 0.42, on.at); if (w <= 0) return;
  // Round a joint the skin follows both its lengths, a good way to either side.
  const near = on.at < 1.5 ? 1 : 2, k = ease(near - 0.34, near + 0.34, on.at), into = (j: number, out: THREE.Vector3, turned: THREE.Vector3) => { const s = C.segs[j], t = s.to[pose]; out.copy(p).sub(s.from); const along = out.dot(s.d); out.addScaledVector(s.d, t.grow * Math.min(s.l, Math.max(0, along))).applyQuaternion(t.turn).add(t.at); turned.copy(n).applyQuaternion(t.turn); };
  into(near - 1, _b, _c); if (k > 0) { const q = _a, m = _d; into(near, q, m); _b.lerp(q, k); _c.lerp(m, k); }
  p.lerp(_b, w); n.lerp(_c, w).normalize();
}

/** Shuts a model's gloves, and gives them more shapes to pull, three a hand: `looseL`, `openL`, `slantL` (round a handle that lies aslant), and so for the right. */
export function spread(g: Group, hands: Hand[]) {
  const glove = g.parts.find((q) => q.name === 'glove'); if (!glove || g.morphs?.position.some((m) => m.name === 'openL')) return;
  const A = g.attributes, pos = A.position, nor = A.normal, n3 = g.corners * 3, own = hands.map((H) => { const m = new THREE.Matrix4().makeBasis(H.palm, H.down, H.fwd); return { H, m, back: m.clone().invert(), side: Math.sign(H.wrist.x) }; });
  const p = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3(), shape = (name: string) => { const t = new THREE.BufferAttribute(new Float32Array(n3), 3); t.name = name; return t; }, at = own.map((h) => ['loose', 'open', 'slant'].map((s) => shape(s + (h.side < 0 ? 'L' : 'R')))), to = own.map((h) => ['loose', 'open', 'slant'].map((s) => shape(s + (h.side < 0 ? 'L' : 'R'))));
  for (let k = glove.at; k < glove.at + glove.corners; k++) {
    const i = pos.getX(k) < 0 === own[0].side < 0 ? 0 : 1, { H, m, back } = own[i]; o.fromBufferAttribute(pos, k).sub(H.wrist).applyMatrix4(back); q.fromBufferAttribute(nor, k).applyMatrix4(back).normalize(); const on = fingerAt(o);
    const held = (pose: number) => { p.copy(o); n.copy(q); bend(p, n, on, pose); p.applyMatrix4(m).add(H.wrist); n.applyMatrix4(m); };
    held(SHUTS); const x = p.x, y = p.y, z = p.z, nx = n.x, ny = n.y, nz = n.z;
    for (const s of [0, 1, 2]) { held(s + HANGS); at[i][s].setXYZ(k, p.x - x, p.y - y, p.z - z); to[i][s].setXYZ(k, n.x - nx, n.y - ny, n.z - nz); }
    pos.setXYZ(k, x, y, z); nor.setXYZ(k, nx, ny, nz);
  }
  const M = g.morphs; g.morphs = { position: [...(M?.position ?? []), ...at.flat()], normal: [...(M?.normal ?? M?.position.map((m) => shape(m.name)) ?? []), ...to.flat()] };
}
/** How far to pull a hand's two shapes for it to be `open` by so much: from shut to loose, and then from loose to open. */
export const unclench = (open: number): [loose: number, open: number] => (open < 0.5 ? [open * 2, 0] : [2 - open * 2, open * 2 - 1]);
