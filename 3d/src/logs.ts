/** Trees that came down long ago: a trunk that sags where it isn't held, stubs where its limbs were, and ends torn into splinters. Built here, so they cost nothing to fetch. */
import * as THREE from 'three';
import { Build, rand, trs } from './kit';

type V = [number, number, number];
const BARK = new THREE.Color('#8f8478'), TORN = new THREE.Color('#d9b98c'), ROT = new THREE.Color('#5a4030');

/** A round of bark along `line`, `r` thick at each point of it. `torn`: which ends are broken off rather than run to a tip. The bark's picture goes round once a metre of girth, and up it by length. */
export function trunk(line: V[], r: number[], sides: number, torn: [boolean, boolean], seed: number): THREE.BufferGeometry {
  const u = rand(seed), P = line.map((p) => new THREE.Vector3(...p)), pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], w = sides + 1;
  const turns = Math.max(0.25, Math.round(r[0] * 6.283 * 4) / 4), bump = [u() * 6, u() * 6], T = new THREE.Vector3(), A = new THREE.Vector3(0.2, 0.9, 0.35), B = new THREE.Vector3();
  let along = u();
  const ring = (at: THREE.Vector3, rr: number, c: THREE.Color, jag: number, v: number, inner: number) => {
    const first = pos.length / 3, edge = Array.from({ length: sides }, () => u());
    for (let j = 0; j < w; j++) {
      const a = j / sides * 6.283, e = edge[j % sides], k = rr * (1 + 0.07 * Math.sin(2 * a + bump[0] + v * 1.3) + 0.05 * Math.sin(3 * a + bump[1] - v * 2.1)) * (inner ? 0.75 + 0.5 * e : 1), s = jag * (e * e);
      for (const f of ['x', 'y', 'z'] as const) pos.push(at[f] + (A[f] * Math.cos(a) + B[f] * Math.sin(a)) * k + T[f] * s);
      uv.push(j / sides * turns, v); const d = inner ? 0.6 + 0.5 * e : 1; col.push(c.r * d, c.g * d, c.b * d);
    }
    return first;
  };
  const join = (a: number, b: number) => { for (let j = 0; j < sides; j++) ix.push(a + j, a + j + 1, b + j, a + j + 1, b + j + 1, b + j); };
  const frame = (i: number) => { T.copy(P[Math.min(P.length - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize(); A.addScaledVector(T, -A.dot(T)).normalize(); B.crossVectors(T, A); };
  const rings: number[] = [];
  for (let i = 0; i < P.length; i++) { frame(i); if (i) along += P[i].distanceTo(P[i - 1]) / 1.15; rings.push(ring(P[i], r[i], BARK, torn[i ? 1 : 0] && (i === 0 || i === P.length - 1) ? (i ? 1 : -1) * r[i] * 0.9 : 0, along, 0)); }
  for (let i = 1; i < rings.length; i++) join(rings[i - 1], rings[i]);
  const smooth = ix.length;
  for (const end of [0, 1]) if (torn[end]) {
    const i = end ? P.length - 1 : 0, way = end ? 1 : -1; frame(i);
    // The bark's torn edge, the pale wood inside it standing out in splinters, and the rotten heart.
    const c = P[i], a = rings[i], out = pos.length / 3;
    for (let j = 0; j < w; j++) { pos.push(pos[(a + j) * 3], pos[(a + j) * 3 + 1], pos[(a + j) * 3 + 2]); uv.push(uv[(a + j) * 2] * 0.4, uv[(a + j) * 2 + 1]); col.push(TORN.r * 0.7, TORN.g * 0.7, TORN.b * 0.7); }
    const mid = ring(c, r[i] * 0.62, TORN, way * r[i] * 1.5, along + 0.05, 1), heart = ring(c, r[i] * 0.22, ROT, way * r[i] * 0.15, along + 0.1, 1);
    if (end) { join(out, mid); join(mid, heart); } else { join(mid, out); join(heart, mid); }
    for (let j = 1; j < sides - 1; j++) ix.push(...(end ? [heart, heart + j, heart + j + 1] : [heart, heart + j + 1, heart + j]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ix); g.computeVertexNormals();
  // No seam where the bark meets itself.
  const n = g.attributes.normal;
  if (smooth) for (const a of rings) { const b = a + sides; T.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, T.x, T.y, T.z); n.setXYZ(b, T.x, T.y, T.z); }
  return g;
}

/** A fallen spruce and a thinner one across it, lying about the middle of their tile. `low`: for further off. */
export function deadfall(mat: THREE.Material, low: boolean): Build {
  const b = new Build(), white = '#ffffff', q = low ? 6 : 11, put = (g: THREE.BufferGeometry) => b.add(mat, g, white, trs([0, 0, 0], [0, 0, 0], [1, 1, 1]));
  put(trunk([[-1.7, 0.10, 0.10], [-1.1, 0.115, 0.05], [-0.4, 0.12, 0.02], [0.35, 0.13, -0.03], [1.0, 0.15, -0.10], [1.75, 0.19, -0.22]], [0.185, 0.18, 0.172, 0.163, 0.152, 0.14], q, [true, true], 3));
  put(trunk([[-0.95, 0.03, 0.95], [-0.5, 0.18, 0.52], [-0.05, 0.345, 0.08], [0.45, 0.36, -0.42], [0.9, 0.30, -0.9], [1.25, 0.22, -1.3]], [0.088, 0.085, 0.08, 0.072, 0.062, 0.05], low ? 5 : 8, [true, true], 8));
  // Stubs of limbs, most snapped short.
  const stubs: [V, V, number][] = [[[-1.2, 0.2, 0.06], [-1.32, 0.52, 0.12], 0.026], [[-0.75, 0.16, -0.08], [-0.95, 0.24, -0.5], 0.03], [[-0.1, 0.22, 0.1], [0.02, 0.5, 0.3], 0.022], [[0.62, 0.24, 0.0], [0.86, 0.72, 0.16], 0.03], [[0.95, 0.18, -0.2], [1.2, 0.16, -0.62], 0.026], [[1.3, 0.28, -0.1], [1.42, 0.5, 0.02], 0.02]];
  stubs.forEach(([a, c, r], i) => put(trunk([a, [(a[0] + c[0]) / 2 + 0.02, (a[1] + c[1]) / 2 + 0.015, (a[2] + c[2]) / 2], c], [r * 1.35, r, r * 0.75], low ? 3 : 5, [false, !low], 20 + i)));
  return b;
}
