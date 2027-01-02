// Creases at the elbows and knees (src/creases.ts): they face the way the limb bends, are the same on both sides, and come and go without a jump.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ELBOW, KNEE, SHOULDER, crease, creases, creasing, shown } from '../src/creases';
import { BONE, makeBody } from '../src/figure';

const q = (x: number, y: number, z: number, a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z).normalize(), a), deg = Math.PI / 180;
describe('creases', () => {
  const b = makeBody('you'), set = (n: string, r: THREE.Quaternion) => b.bones[BONE[n]].quaternion.copy(r), read = () => { const c = creases(); crease(b.bones, c); return c.value; };
  it('leaves a few on a straight limb, where it mostly folds', () => { for (const v of read()) { expect(Math.abs(v.x)).toBeLessThan(1e-6); expect(Math.abs(v.y)).toBeLessThan(1e-6); expect(v.z).toBeCloseTo(0.3, 5); expect(v.w).toBe(0); } });
  it('puts them behind a knee that bends, above and below it', () => {
    set('shinR', q(-1, 0, 0, 90 * deg)); set('shinL', q(-1, 0, 0, 90 * deg)); const [, , l, r] = read();
    for (const v of [l, r]) { expect(Math.abs(v.x)).toBeLessThan(0.2); expect(Math.abs(v.y)).toBeLessThan(0.2); expect(v.z).toBeCloseTo(0, 5); expect(v.w).toBe(1); }
  });
  it('turns them to whichever side an elbow bends, the same on the left as on the right', () => {
    for (const [x, y, z] of [[1, 0, 0], [0.4, -0.9, -0.2], [0.8, -0.4, 0.4]]) for (const a of [20, 60, 110]) {
      set('foreL', q(x, y, z, a * deg)); set('foreR', q(x, -y, -z, a * deg)); const [l, r] = read(); expect(l.clone().sub(r).length()).toBeLessThan(1e-6);
      // The inside of the bend, worked out another way: of all the places round the arm just above the elbow, the one the wrist comes nearest to.
      const wrist = ELBOW.way.clone().applyQuaternion(b.bones[BONE.foreR].quaternion); let best = 0, near = 9;
      for (let i = 0; i < 360; i++) { const d = ELBOW.fold.clone().multiplyScalar(Math.cos(i * deg)).addScaledVector(ELBOW.side, Math.sin(i * deg)).multiplyScalar(0.07).distanceTo(wrist); if (d < near) { near = d; best = i * deg; } }
      if (a > 30) expect(Math.abs(Math.atan2(Math.sin(r.x - best), Math.cos(r.x - best)))).toBeLessThan(0.25);
    }
  });
  it('draws them from under an arm that hangs, and from in front of one that reaches', () => {
    // As it was made the arm stands out to the side: hanging, it has swung in toward you; reaching, forward and in.
    set('upperR', q(0, 0, -1, 40 * deg)); expect(Math.abs(read()[5].x)).toBeLessThan(0.3); set('upperR', q(0, 1, 0, 80 * deg)); const v = read()[5], d = SHOULDER.fold.clone().multiplyScalar(Math.cos(v.x)).addScaledVector(SHOULDER.side, Math.sin(v.x)); expect(d.z).toBeLessThan(-0.6); set('upperR', new THREE.Quaternion());
  });
  it('comes and goes without a jump', () => {
    let was: THREE.Vector4[] | null = null;
    for (let a = 0; a <= 140; a++) { set('foreR', q(0.8, 0.4, -0.4, a * deg)); set('shinR', q(-1, 0, 0, a * deg)); const v = read().map((x) => x.clone()); if (was) v.forEach((x, i) => { expect(x.clone().sub(was![i]).length()).toBeLessThan(0.16); expect(x.z + x.w).toBeLessThanOrEqual(1.0001); }); was = v; }
  });
  it('is at the elbows and knees only', () => { expect(creasing(0.37, 1.13, 0, true)).toBe(true); expect(creasing(-0.37, 1.13, 0, true)).toBe(true); expect(creasing(0.15, 1.19, 0, true)).toBe(false); expect(creasing(0.1, 0.5, 0.06, false)).toBe(true); expect(creasing(0.1, 0.9, 0, false)).toBe(false); });
  it('shows nothing of the far bend till past the little one', () => { expect(shown(KNEE, KNEE.little)).toEqual([1, 0]); expect(shown(KNEE, 2)).toEqual([0, 1]); });
  it('has a picture laid out as the shader looks for it: two of 129 across, two of 96 down', () => { const f = readFileSync(new URL('../src/art/creases.webp', import.meta.url)), at = f.indexOf('VP8L') + 9, n = f.readUInt32LE(at); expect([(n & 16383) + 1, (n >> 14 & 16383) + 1]).toEqual([258, 192]); });
});
