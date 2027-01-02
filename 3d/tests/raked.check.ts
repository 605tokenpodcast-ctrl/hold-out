import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { heaped, looseLeaves } from '../src/raked';

describe('a debris hut\'s heap', () => {
  const ball = new THREE.SphereGeometry(1, 24, 16), g = looseLeaves(ball, 800, 5, (_, y) => y < 0, [[3, 0.2, 0], [3.2, 0.2, 1]]), p = g.attributes.position, c = g.attributes.color, uv = g.attributes.uv;
  it('has single leaves lying close on it, never in it nor off in the air, and mostly on its outside', () => {
    expect(p.count).toBe(802 * 4); expect(g.index!.count).toBe(802 * 6); let below = 0, far = 0;
    for (let i = 0; i < 800 * 4; i++) { const r = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); expect(Number.isFinite(r)).toBe(true); far = Math.max(far, r); if (i % 4 === 0 && p.getY(i) < -0.1) below++; expect(r).toBeGreaterThan(0.92); }
    expect(far).toBeLessThan(1.14); expect(below).toBeLessThan(200);
    for (let i = 800 * 4; i < 802 * 4; i++) { expect(Math.hypot(p.getX(i) - 3, p.getZ(i))).toBeLessThan(1.2); expect(Math.abs(p.getY(i) - 0.2)).toBeLessThan(0.05); }
  });
  it('is made of the eight leaves on their picture, each whole, none of them toned red', () => {
    for (let i = 0; i < p.count; i++) { expect(uv.getY(i)).toBeLessThanOrEqual(0.5); expect(uv.getX(i)).toBeGreaterThan(-0.04); expect(uv.getX(i)).toBeLessThan(1.04); expect(c.getY(i)).toBeGreaterThan(c.getX(i) * 0.6); expect(c.getZ(i)).toBeGreaterThan(c.getX(i) * 0.5); }
  });
  it('looks the same each time it is built, and stands without the picture of leaves', () => {
    expect([...looseLeaves(ball, 50, 5, () => false).attributes.position.array]).toEqual([...looseLeaves(ball, 50, 5, () => false).attributes.position.array]); expect(heaped().uniforms.uHeap.value).toBeTruthy();
  });
});
