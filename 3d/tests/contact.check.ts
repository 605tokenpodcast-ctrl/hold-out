import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { CUTS, Relief } from '../src/land';
import { Contact, LIFT, OVER, pressed, type Patch } from '../src/contact';
import { WHOLE, patch, plainly } from '../src/kit';
import { roots } from '../src/plants';

/** A sheet's corners: where each lies, and where that is on its patch (0, 0 the middle, 1 the edge). */
function laid(c: Contact, which: number) {
  const g = (c.group.children[which] as THREE.Mesh).geometry, P = g.getAttribute('position'), A = g.getAttribute('at');
  return Array.from({ length: g.drawRange.count }, (_, i) => ({ x: P.getX(i), y: P.getY(i), z: P.getZ(i), u: A.getX(i), v: A.getY(i), dark: A.getZ(i) }));
}
const one = (q: Partial<Patch>): Patch => ({ x: 4, z: 6, long: 1, wide: 0.5, turn: 0, dark: 0.6, ...q });

describe('shade where things meet the ground (#168)', () => {
  it('lies on the ground under its owner, turned as it is, and moves with it', () => {
    const c = new Contact((x, y) => x * 0.2 + y * 0.1, new THREE.Fog(0, 10, 200)), o = new THREE.Object3D();
    for (const [x, z, turn] of [[4, 6, 0], [9.3, 2.7, 0.7]]) {
      o.position.set(x, 0, z); o.rotation.y = turn; o.updateMatrixWorld();
      c.move([one({ x, z, turn })]);
      const p = laid(c, 1); expect(p.length).toBeGreaterThan(5);
      for (const q of p) {
        const l = o.worldToLocal(new THREE.Vector3(q.x, 0, q.z));
        expect(q.u * 0.5).toBeCloseTo(l.x, 4); expect(q.v).toBeCloseTo(l.z, 4);
        expect(q.y - (q.x / 2 * 0.2 + q.z / 2 * 0.1)).toBeCloseTo(OVER, 3);
      }
      // All of it is covered, to the edge.
      for (const k of ['x', 'z'] as const) { const at = k === 'x' ? x : z, r = k === 'x' ? Math.hypot(0.5 * Math.cos(turn), Math.sin(turn)) : Math.hypot(0.5 * Math.sin(turn), Math.cos(turn)); expect(Math.min(...p.map((q) => q[k]))).toBeLessThanOrEqual(at - r); expect(Math.max(...p.map((q) => q[k]))).toBeGreaterThanOrEqual(at + r); }
    }
    c.dispose();
  });
  it('is cut from the same triangles as the ground, so neither pokes through the other', () => {
    const g = new Game(newGame('shade', 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'])), R = new Relief(g.world), c = new Contact((x, y) => R.at(x, y), new THREE.Fog(0, 10, 200), (x, y) => (R.cuts.has(Math.floor(x * 2), Math.floor(y * 2)) ? CUTS : 0));
    for (let k = 0; k < 40; k++) {
      c.move([one({ x: 60 + k * 3.7, z: 90 + k * 2.3, long: 1.6, wide: 1.4, turn: k })]);
      const p = laid(c, 1);
      for (let i = 0; i < p.length; i += 3) { const m = (f: 'x' | 'y' | 'z') => p[i][f] * 0.5 + p[i + 1][f] * 0.3 + p[i + 2][f] * 0.2; expect(Math.abs(m('y') - R.at(m('x') / 2, m('z') / 2) - OVER)).toBeLessThan(0.0021); } // (a finely cut square may end up to 2 mm off the plain one next to it, with a hem between: half of OVER)
    }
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
    c.stand('a', all); c.stand('a', all); expect(n).toBe(1); const len = laid(c, 0).length; expect(len).toBeGreaterThan(0); c.stand('a', all); expect(laid(c, 0)).toHaveLength(len);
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
