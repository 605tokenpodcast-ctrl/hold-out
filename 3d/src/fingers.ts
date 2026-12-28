/**
 * Hands that open. The gloves were sculpted closed round a handle (art/blender/survivor/4_sculpt.py, glove3), and no joint bends their fingers: here each finger is
 * straightened out along the joints it was sculpted over, as one more shape the figure can pull (figure.ts), worked out once from the model as it comes.
 */
import * as THREE from 'three';
import type { Group } from './models';

type P = readonly [number, number, number];
/** Where a hand is on the figure as it was made: its wrist, and down the arm, toward the palm and forward (figure.ts). */
export interface Hand { wrist: THREE.Vector3; down: THREE.Vector3; palm: THREE.Vector3; fwd: THREE.Vector3 }
interface Chain { was: P[]; now: P[]; r: number }
/** A hand's own space, as it was sculpted in: x out of the palm, y down the hand from the wrist, z toward the thumb. */
const turnOf = (deg: number): [number, number] => [Math.sin(deg * Math.PI / 180), Math.cos(deg * Math.PI / 180)];
const ROW = [[0.031, 0.0117], [0.0103, 0.0122], [-0.0103, 0.0117], [-0.03, 0.0104]], CURL = [3.25, 2.05, 0.92, -0.3];
const FINGERS: Chain[] = ROW.map(([z, r], i) => {
  const R = (i < 3 ? 0.0262 : 0.0245), was = CURL.map((a, j): P => [0.03 + Math.cos(a) * R * 1.03, 0.088 + Math.sin(a) * R + (i === 1 || i === 2 ? 0.003 : 0), z * (1.03 - 0.05 * j)]), now: P[] = [was[0]];
  // Not flat: eased, the little finger curled a bit more than the first, and spread a little.
  const bent = [12, 27, 44].map((d) => d + 4 * i), out = (0.012 - 0.0085 * i) * 0.5;
  for (let j = 0; j < 3; j++) { const l = Math.hypot(was[j + 1][0] - was[j][0], was[j + 1][1] - was[j][1]) * (j ? 1 : 1.04), [s, c] = turnOf(bent[j]), p = now[j]; now.push([p[0] + s * l, p[1] + c * l, p[2] + out * 0.45]); }
  return { was, now, r };
});
const THUMB: Chain = { was: [[0.004, 0.02, 0.024], [0.02, 0.045, 0.0455], [0.044, 0.064, 0.0405], [0.06, 0.08, 0.0225]], now: [[0.004, 0.02, 0.024], [0.016, 0.043, 0.049], [0.027, 0.068, 0.0605], [0.036, 0.09, 0.0665]], r: 0.0135 };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);
/** Each length of a finger: where it was, how long, and the turn that brings it to where it goes. */
const lengths = ({ was, now }: Chain) => [0, 1, 2].map((j) => {
  const a = _a.fromArray(was[j + 1]).sub(_b.fromArray(was[j])), l = a.length(), b = new THREE.Vector3().fromArray(now[j + 1]).sub(_b.fromArray(now[j])).normalize(), m = (d: THREE.Vector3) => { const y = d.clone().normalize(), x = _c.crossVectors(y, up).normalize().clone(); return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)); };
  return { from: new THREE.Vector3().fromArray(was[j]), to: new THREE.Vector3().fromArray(now[j]), dir: a.clone().normalize(), l, turn: new THREE.Quaternion().setFromRotationMatrix(m(b).multiply(m(a).invert())) };
});
const CHAINS = [...FINGERS, THUMB].map((c, i) => ({ r: c.r, base: i < 4 ? 0.0145 : 0.0162, segs: lengths(c) }));
/** Where a finger comes off the palm: nearer that than the finger itself, a corner stays. */
const off = (p: THREE.Vector3, a: P, b: P) => { const A = _a.fromArray(a), d = _b.fromArray(b).sub(A), t = Math.min(1, Math.max(0, _c.copy(p).sub(A).dot(d) / d.lengthSq())); return p.distanceTo(A.addScaledVector(d, t)); };

/** Which finger a corner of a closed hand (its own space) is on, 4 for the thumb; -1 if it's none of them. */
export function fingerAt(p: THREE.Vector3): number {
  let best = 0.012, chain = -1;
  CHAINS.forEach((c, i) => { for (const s of c.segs) { const e = p.distanceTo(_b.copy(s.from).addScaledVector(s.dir, along(p, s) * s.l)) - c.r; if (e < best) { best = e; chain = i; } } });
  return chain;
}
const along = (p: THREE.Vector3, s: (typeof CHAINS)[number]['segs'][number]) => Math.min(1, Math.max(0, _a.copy(p).sub(s.from).dot(s.dir) / s.l));
/** Moves such a corner to where it is on an open hand, going with that finger, and turns its normal. `tuck`: it's another finger's, and closes this one's side. */
export function open(p: THREE.Vector3, n: THREE.Vector3, chain: number, tuck = false) {
  const C = CHAINS[chain]; let best = 9, at = 0;
  C.segs.forEach((s, j) => { const t = along(p, s), e = p.distanceTo(_b.copy(s.from).addScaledVector(s.dir, t * s.l)) - C.r; if (e < best) { best = e; at = j + t; } });
  if (tuck) { const j = Math.min(2, Math.floor(at)), s = C.segs[j]; _b.copy(s.from).addScaledVector(s.dir, (at - j) * s.l); n.copy(p).sub(_b).normalize(); p.copy(_b).addScaledVector(n, Math.min(C.r * 0.8, best + C.r)); }
  // Near the palm it stays; a corner nearer that than the finger half goes.
  const palm = chain < 4 && at < 0.5 && Math.min(...ROW.map(([z], i) => off(p, FINGERS[i].was[0], [0.001, 0.012, z * 0.55]))) - 0.0145 < best, grown = Math.min(1, Math.max(0, chain < 4 ? (at + 0.06) / 0.42 : (at - 0.25) / 0.7));
  const w = grown * grown * (3 - 2 * grown) * (palm ? 0.5 : 1); if (w <= 0.001) return;
  // Between two lengths the skin follows both.
  const j = Math.min(2, Math.floor(at)), t = at - j, into = (k: number, out: THREE.Vector3) => out.copy(p).sub(C.segs[k].from).applyQuaternion(C.segs[k].turn).add(C.segs[k].to), next = t > 0.72 && j < 2 ? (t - 0.72) / 0.56 : 0, last = t < 0.28 && j > 0 ? (0.28 - t) / 0.56 : 0;
  const q = into(j, new THREE.Vector3()), m = n.clone().applyQuaternion(C.segs[j].turn), k = next ? j + 1 : j - 1, part = next || last; if (part) { q.lerp(into(k, _a), part); m.lerp(_b.copy(n).applyQuaternion(C.segs[k].turn), part); }
  p.lerp(q, w); n.lerp(m, w).normalize();
}

/**
 * Gives a model's gloves two more shapes to pull, `openL` and `openR`. Where a fingertip and the thumb touch on the closed hand they were made as one skin, which would
 * stretch between them as they part: there each gets a skin of its own.
 */
export function spread(g: Group, hands: Hand[]) {
  const glove = g.parts.find((q) => q.name === 'glove'); if (!glove || g.morphs?.position.some((m) => m.name === 'openL')) return;
  const A = g.attributes, pos = A.position, nor = A.normal, own = hands.map((H) => { const m = new THREE.Matrix4().makeBasis(H.palm, H.down, H.fwd); return { H, m, back: m.clone().invert(), side: Math.sign(H.wrist.x) }; });
  const p = new THREE.Vector3(), n = new THREE.Vector3(), on: number[] = [], hand: number[] = [], at: number[][] = [], to: number[][] = [];
  /** One corner's way, going with a finger (or the one it's on). */
  const way = (k: number, chain?: number) => {
    p.fromBufferAttribute(pos, k); const i = p.x < 0 === own[0].side < 0 ? 0 : 1, { H, m, back } = own[i]; p.sub(H.wrist).applyMatrix4(back); n.fromBufferAttribute(nor, k).applyMatrix4(back).normalize();
    const c = chain ?? fingerAt(p); if (c >= 0) open(p, n, c, chain !== undefined); const q = p.applyMatrix4(m).add(H.wrist), r = n.applyMatrix4(m);
    return { i, c, at: [q.x - pos.getX(k), q.y - pos.getY(k), q.z - pos.getZ(k)], to: [r.x - nor.getX(k), r.y - nor.getY(k), r.z - nor.getZ(k)] };
  };
  for (let k = 0; k < glove.corners; k++) { const w = way(glove.at + k); hand.push(w.i); on.push(w.c); at.push(w.at); to.push(w.to); }
  // The skin between two of them: once for each.
  const twin = new Map<string, number>(), from: number[] = [], far = (a: number, b: number, k: number) => Math.hypot(...[0, 1, 2].map((q) => pos.getComponent(a, q) - pos.getComponent(b, q) + k * (at[a - glove.at][q] - at[b - glove.at][q])));
  glove.index = glove.index.map((list) => {
    const out: number[] = [];
    for (let t = 0; t < list.length; t += 3) {
      const T = [list[t], list[t + 1], list[t + 2]], who = [...new Set(T.map((k) => on[k - glove.at]).filter((c) => c >= 0))];
      if (who.length < 2 || !T.some((a, i) => far(a, T[(i + 1) % 3], 1) > far(a, T[(i + 1) % 3], 0) * 1.6 + 0.003)) { out.push(...T); continue; }
      for (const c of who) out.push(...T.map((k) => { if (on[k - glove.at] === c) return k; const key = `${k},${c}`; let v = twin.get(key); if (v === undefined) { v = g.corners + from.length; twin.set(key, v); from.push(k); const w = way(k, c); hand.push(w.i); at.push(w.at); to.push(w.to); } return v; }));
    }
    return Uint16Array.from(out);
  });
  // Those corners go on at the end, alike in all but where they go.
  const had = g.corners, all = had + from.length, longer = (a: THREE.BufferAttribute) => { const { array, itemSize: z } = a, b = new (array.constructor as Float32ArrayConstructor)(all * z); b.set(array as Float32Array); from.forEach((k, i) => { for (let q = 0; q < z; q++) b[(had + i) * z + q] = array[k * z + q]; }); const r = new THREE.BufferAttribute(b, z, a.normalized); r.name = a.name; return r; };
  for (const k of Object.keys(A)) A[k] = longer(A[k]);
  const M = g.morphs, mine = (rows: number[][], i: number) => { const a = new Float32Array(all * 3); rows.forEach((r, k) => { if (hand[k] === i) a.set(r, (k < glove.corners ? glove.at + k : had + k - glove.corners) * 3); }); const t = new THREE.BufferAttribute(a, 3); t.name = `open${own[i].side < 0 ? 'L' : 'R'}`; return t; };
  g.morphs = { position: [...(M?.position ?? []).map(longer), mine(at, 0), mine(at, 1)], normal: [...(M?.normal ?? M?.position.map((m) => { const z = new THREE.BufferAttribute(new Float32Array(had * 3), 3); z.name = m.name; return z; }) ?? []).map(longer), mine(to, 0), mine(to, 1)] };
  if (from.length) g.parts.push({ ...glove, at: had, corners: from.length, index: glove.index.map(() => new Uint16Array(0)) }); g.corners = all;
}
