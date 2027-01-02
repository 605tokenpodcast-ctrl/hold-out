import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { hewn, seams, stuffed } from '../src/hewn';

const WAYS = [[[-2, 0], [2, 0], [0, 1]], [[2, 0], [-2, 0], [0, 1]], [[-2, 0], [2, 0], [0, -1]], [[0, -2], [0, 2], [1, 0]], [[0, 2], [0, -2], [1, 0]], [[0, -2], [0, 2], [-1, 0]]] as [number, number][][];
/** The share of its faces that look away from the line (`axis`) or the way they should. */
const out = (g: THREE.BufferGeometry, way: (p: THREE.Vector3) => THREE.Vector3) => {
  const P = g.attributes.position, ix = g.index!, [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3()); let ok = 0;
  for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(P, ix.getX(i)); b.fromBufferAttribute(P, ix.getX(i + 1)); c.fromBufferAttribute(P, ix.getX(i + 2)); const n = b.clone().sub(a).cross(c.clone().sub(a)), m = a.add(b).add(c).divideScalar(3); if (n.dot(way(m)) > 0) ok++; }
  return ok / (ix.count / 3);
};
describe('a cabin\'s logs', () => {
  it('face out, whichever way they lie and from whichever side they\'re seen', () => {
    for (const [from, to, face] of WAYS) {
      const round = (p: THREE.Vector3) => new THREE.Vector3(from[0] ? 0 : p.x, p.y - 0.125, from[0] ? p.z : 0), base = { from, to, low: () => 0, high: () => 0.25, at: -2, deep: 0.125, seed: 3, color: '#fff' };
      expect(out(hewn({ ...base, face }).side, round)).toBe(1);
      const whole = hewn(base, { mat: null as unknown as THREE.Material, strip: [0, 1], end: 1, ends: '#fff' }); expect(out(whole.side, round)).toBe(1); expect(out(whole.ends!, (p) => new THREE.Vector3(from[0] ? p.x : 0, 0, from[0] ? 0 : p.z))).toBe(1);
      expect(out(stuffed(from, to, -2, () => 0.25, face, 0.04, 0.03, 5), () => new THREE.Vector3(face[0], 0, face[1]))).toBeGreaterThan(0.95);
    }
  });
  it('lie on one another without a gap, differ in thickness, and come out level at the top', () => {
    for (let seed = 0; seed < 40; seed++) {
      const S = seams(seed, 2.1, 8), thick: number[] = [];
      for (const s of [-2, -0.7, 0.9, 2]) { expect(S(0, s)).toBe(0); expect(S(8, s)).toBe(2); for (let j = 0; j < 8; j++) thick.push(S(j + 1, s) - S(j, s)); }
      expect(Math.min(...thick)).toBeGreaterThan(0.14); expect(Math.max(...thick)).toBeLessThan(0.36); expect(Math.max(...thick) / Math.min(...thick)).toBeGreaterThan(1.2);
    }
  });
});
