import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Contact, LIFT, pressed, type Patch } from '../src/contact';
import { WHOLE, patch, plainly } from '../src/kit';
import { roots } from '../src/plants';

/** Where a sheet's patches lie: the middle of each, and how far it reaches. */
function laid(c: Contact, which: number) {
  const g = (c.group.children[which] as THREE.Mesh).geometry, idx = g.index!, P = g.getAttribute('position'), A = g.getAttribute('at'), n = g.drawRange.count;
  const pts = new Set<number>(); for (let i = 0; i < n; i++) pts.add(idx.getX(i));
  return [...pts].map((i) => ({ x: P.getX(i), y: P.getY(i), z: P.getZ(i), u: A.getX(i), v: A.getY(i), dark: A.getZ(i) }));
}
const one = (q: Partial<Patch>): Patch => ({ x: 4, z: 6, long: 1, wide: 0.5, turn: 0, dark: 0.6, ...q });

describe('shade where things meet the ground (#168)', () => {
  it('lies on the ground under its owner and moves with it', () => {
    const c = new Contact((x, y) => x * 0.2 + y * 0.1, new THREE.Fog(0, 10, 200));
    for (const at of [{ x: 4, z: 6 }, { x: 9, z: 2 }]) {
      c.move([one(at)]);
      const p = laid(c, 1), mid = p.find((q) => q.u === 0 && q.v === 0)!;
      expect(mid.x).toBeCloseTo(at.x); expect(mid.z).toBeCloseTo(at.z);
      for (const q of p) expect(q.y - (q.x / 2 * 0.2 + q.z / 2 * 0.1)).toBeCloseTo(0.015, 3);
    }
    c.dispose();
  });
  it('turns the way its owner faces', () => {
    const c = new Contact(() => 0, new THREE.Fog(0, 10, 200)), o = new THREE.Object3D(); o.rotation.y = 0.7; o.position.set(4, 0, 6); o.updateMatrixWorld();
    c.move([one({ turn: 0.7 })]);
    const nose = o.localToWorld(new THREE.Vector3(0, 0, 1)), got = laid(c, 1).find((q) => q.u === 0 && q.v === 1)!;
    expect(got.x).toBeCloseTo(nose.x, 5); expect(got.z).toBeCloseTo(nose.z, 5);
    c.dispose();
  });
  it('fades as a foot lifts, and is gone under anything in the air', () => {
    expect(pressed(one({ up: 0 }))).toBeCloseTo(0.6); expect(pressed(one({ up: LIFT / 2 }))).toBeCloseTo(0.3); expect(pressed(one({ up: LIFT }))).toBe(0);
    const c = new Contact(() => 0, new THREE.Fog(0, 10, 200));
    c.move([one({ up: 3 })]); expect(laid(c, 1)).toHaveLength(0); expect(c.group.children[1].visible).toBe(false);
    c.dispose();
  });
  it('works out what stands still only when it changes', () => {
    const c = new Contact(() => 0, new THREE.Fog(0, 10, 200)); let n = 0; const all = () => { n++; return [one({}), one({ x: 8 })]; };
    c.stand('a', all); c.stand('a', all); expect(n).toBe(1); expect(laid(c, 0)).toHaveLength(50);
    c.stand('b', all); expect(n).toBe(2); c.dispose();
  });
});

describe('fading out of the way (#169)', () => {
  it('thins every fading material, and leaves whole ones plain for the shadow pass', () => {
    const bark = patch(new THREE.MeshLambertMaterial(), { key: 't-bark', cut: true }), leaf = patch(new THREE.MeshLambertMaterial({ alphaTest: 0.42 }), { key: 't-leaf', cut: true });
    expect(bark.alphaToCoverage && leaf.alphaToCoverage).toBe(true);
    expect(WHOLE.has(bark)).toBe(true); expect(WHOLE.has(leaf)).toBe(false);
    let during = [true, false]; plainly(() => { during = [bark.alphaToCoverage, leaf.alphaToCoverage]; });
    expect(during).toEqual([false, true]); expect(bark.alphaToCoverage).toBe(true);
    bark.dispose(); expect(WHOLE.has(bark)).toBe(false);
  });
});

describe('the foot of a trunk (#176)', () => {
  it('spreads as it nears the ground and goes into it', () => {
    const g = roots(0.141, 0.85, 5, 0.62, 1), P = g.getAttribute('position'); let low = 0, high = 0, y0 = 9;
    g.computeBoundingBox();
    const top = g.boundingBox!.max.y;
    for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)), y = P.getY(i); y0 = Math.min(y0, y); if (y < 0.05) low = Math.max(low, r); if (y > top - 0.02) high = Math.max(high, r); }
    expect(y0).toBeLessThan(0); expect(low).toBeGreaterThan(high * 2);
  });
});
