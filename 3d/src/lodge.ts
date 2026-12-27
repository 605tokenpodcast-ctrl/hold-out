/**
 * The beavers' lodge, built in Blender (../art/blender/lodge): a lopsided heap of mud, and five kinds of peeled, gnawed stick, each running from z 0 to 1 and about one unit
 * thick. art/lodge.json says how 420 of them lie on it and how light each is, down into the water round its foot. In metres, y up, the lake's level at 0.
 */
import * as THREE from 'three';
import lay from './art/lodge.json';
import { lodged } from './gear';

/** All the sticks, as one shape on the camp's own timber. */
export function lodgeSticks(): THREE.BufferGeometry {
  const kinds = [0, 1, 2, 3, 4].map((k) => lodged(`lodgestick${k as 0}`)), n = lay.lie.reduce((a, l) => a + kinds[l[0]].attributes.position.count, 0), out = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), color: new Float32Array(n * 3), uv: new Float32Array(n * 2) }, ix: number[] = [];
  const from = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(), s = new THREE.Vector3(), u = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), v = new THREE.Vector3(); let at = 0;
  for (const [kind, x0, y0, z0, x1, y1, z1, r, roll, tone] of lay.lie) {
    const g = kinds[kind], P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, uv = g.attributes.uv, T = lay.tones[tone];
    const l = w.set(x1, y1, z1).sub(from.set(x0, y0, z0)).length(); w.divideScalar(l);
    s.crossVectors(w, Math.abs(w.y) < 0.9 ? up.set(0, 1, 0) : up.set(1, 0, 0)).normalize(); u.crossVectors(w, s);
    X.copy(s).multiplyScalar(Math.cos(roll)).addScaledVector(u, Math.sin(roll)); Y.copy(u).multiplyScalar(Math.cos(roll)).addScaledVector(s, -Math.sin(roll));
    for (let i = 0; i < P.count; i++) {
      v.copy(from).addScaledVector(X, P.getX(i) * r).addScaledVector(Y, P.getY(i) * r).addScaledVector(w, P.getZ(i) * l).toArray(out.position, (at + i) * 3);
      // (Which way it faces is only turned: drawn out as long and thin as it is, it would come out wrong.)
      v.set(0, 0, 0).addScaledVector(X, N.getX(i)).addScaledVector(Y, N.getY(i)).addScaledVector(w, N.getZ(i)).normalize().toArray(out.normal, (at + i) * 3);
      for (let k = 0; k < 3; k++) out.color[(at + i) * 3 + k] = Math.min(1, C.getComponent(i, k) * T[k]);
      out.uv[(at + i) * 2] = uv.getX(i); out.uv[(at + i) * 2 + 1] = uv.getY(i);
    }
    for (const i of g.index!.array) ix.push(at + i);
    at += P.count;
  }
  const geo = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(out)) geo.setAttribute(k, new THREE.BufferAttribute(a, k === 'uv' ? 2 : 3));
  geo.setIndex(ix); return geo;
}

/** The snow lying on it, `deep` 0 to 1: a hand deep on top and thinner down its sides, with the thicker sticks standing out of it. Where it's steep the mud shows. */
export function lodgeSnow(deep: number): THREE.BufferGeometry {
  const g = lodged('lodgeheap'), P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), lie = THREE.MathUtils.smoothstep(N.getY(i), 0.2, 0.8) * (0.72 + 0.28 * Math.sin(x * 4.3 + z * 5.9) * Math.cos(z * 3.7 - x * 2.1)), up = lie * 0.105 * deep - 0.025;
    P.setXYZ(i, x + N.getX(i) * up * 0.5, P.getY(i) + up, z + N.getZ(i) * up * 0.5);
  }
  g.deleteAttribute('color'); g.computeVertexNormals(); return g;
}
