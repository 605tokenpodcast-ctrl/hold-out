/** Snow lying on what stands about a camp. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DEEP, lies, openTops, ridges } from '../src/ontop';

const places = (g: THREE.BufferGeometry) => { const p = g.attributes.position; return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i)); };
const log = (x: number, y: number, r: number, long = 1.2) => new THREE.CylinderGeometry(r, r, long, 24, 1).rotateX(Math.PI / 2).translate(x, y, 0);

describe('snow along poles', () => {
  it('comes with the snow on the ground, a step at a time', () => {
    expect([0, 0.3, 0.5, 0.8, 1].map(lies)).toEqual([0, 0, 1, 2, 3]); expect([...DEEP]).toEqual([...DEEP].sort((a, b) => a - b));
    const pole = { a: [-1, 1, 0], b: [1, 1, 0], r: 0.03 } as const, high = (n: number) => Math.max(...places(ridges([pole as never], DEEP[n], 2)!).map((p) => p.y)); expect(ridges([pole as never], 0, 2)).toBeNull();
    expect(high(1)).toBeGreaterThan(1.05); expect(high(3)).toBeLessThan(1.03 + 0.09); // (a thin pole holds no more than it's broad)
  });
  it('lies on top, sits down over the wood, and is closed: where there is none of it, all of it is inside', () => {
    const r = 0.03, g = ridges([{ a: [-1, 1, 0], b: [1, 1, 0], r, bare: [0.5] }], DEEP[3], 5)!, at = places(g); g.computeBoundingBox();
    for (const p of at) { expect(Math.abs(p.z)).toBeLessThan(r * 1.5); expect(Math.abs(p.x)).toBeLessThanOrEqual(1.0001); expect(p.y).toBeGreaterThan(1 - r * 0.2); }
    for (const p of at) if (Math.abs(p.x) < 0.04) expect(Math.hypot(p.y - 1, p.z), 'where something hangs').toBeLessThan(r * 1.02);
    const n = g.attributes.normal; let up = 0; for (let i = 0; i < n.count; i++) { expect(Number.isFinite(n.getX(i) + n.getY(i) + n.getZ(i))).toBe(true); if (at[i].y > 1.05) { up++; expect(n.getY(i), 'its top faces up').toBeGreaterThan(0.2); } } expect(up).toBeGreaterThan(5);
  });
  it('stays off posts, and off what leans too much', () => {
    expect(ridges([{ a: [0, 0, 0], b: [0, 2, 0], r: 0.04 }, { a: [0, 0, 0], b: [1, 1.2, 0], r: 0.04 }], DEEP[3], 1)).toBeNull(); expect(ridges([{ a: [0, 0, 0], b: [2, 0.3, 0], r: 0.04 }], DEEP[3], 1)).not.toBeNull();
  });
});
describe('a stack of wood', () => {
  it('has snow on each piece as far as the sky sees it, and on none that lies on the ground or under others', () => {
    const top = openTops([log(0, 0.3, 0.1), log(0, 0.1, 0.1), log(0.3, 0.3, 0.1), log(0.6, -0.06, 0.1)]); expect(top).toHaveLength(2);
    expect(top.map((p) => p.a[0]).sort()).toEqual([expect.closeTo(0, 1), expect.closeTo(0.3, 1)].sort()); for (const p of top) { expect(p.a[1] + p.r).toBeCloseTo(0.4, 1); expect(p.b[2] - p.a[2]).toBeGreaterThan(1.1); }
    const part = openTops([log(0, 0.3, 0.1), log(0.13, 0.12, 0.1)]); expect(part).toHaveLength(2); expect(part[1].a[0], 'only the side that sticks out').toBeGreaterThan(0.13); expect(openTops([])).toEqual([]);
  });
});
