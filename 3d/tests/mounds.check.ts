import { expect, it } from 'vitest';
import * as THREE from 'three';
import { S } from '../src/kit';
import { Mounds, moundsOn, type Mound } from '../src/mounds';

/** Ground as uneven as the woods'. */
const ground = { at: (x: number, y: number) => 0.4 * Math.sin(x * 1.3) + 0.3 * Math.cos(y * 1.7 + x), slope: (x: number, y: number): [number, number] => { const e = 1e-3; return [(ground.at(x + e, y) - ground.at(x - e, y)) / (2 * e * S), (ground.at(x, y + e) - ground.at(x, y - e)) / (2 * e * S)]; } };
const list: Mound[] = [{ x: 3.2, y: 4.1, turn: 2, long: 1.5, wide: 0.5, high: 0.2 }, { x: 5, y: 2, turn: 0.4, long: 0.8, wide: 0.7, high: 0.1 }];

it('a mound of snow lies on the ground all round and goes down to it at no angle', () => {
  const c = moundsOn(ground, list), each = c.length / 6 / list.length; let top = 0;
  for (let i = 0; i < c.length; i += 6) {
    const [x, y, z, nx, ny, nz] = c.subarray(i, i + 6), up = y - ground.at(x / S, z / S), k = (i / 6) % each, rim = k >= each - 14; top = Math.max(top, up);
    expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 4); expect(up).toBeGreaterThan(-0.01); expect(up).toBeLessThan(0.25);
    if (!rim) continue; const [gx, gz] = ground.slope(x / S, z / S), l = Math.hypot(gx, 1, gz);
    expect(up).toBeLessThan(0); expect((nx * -gx + ny - nz * gz) / l).toBeGreaterThan(0.9999);
  }
  expect(top).toBeCloseTo(0.204, 2);
});

it('none lies over the edge of a bank, where it stood up as a tall cone', () => {
  const bank = { at: (x: number) => (x < 5 ? 1 : x > 5.3 ? 0 : 1 - (x - 5) / 0.3), slope: (): [number, number] => [0, 0] }, one = (x: number) => moundsOn(bank, [{ x, y: 5, turn: 1, long: 0.8, wide: 0.7, high: 0.3 }]).length;
  expect(one(5)).toBe(0); expect(one(3)).toBeGreaterThan(0); expect(one(8)).toBeGreaterThan(0);
});

it('mounds are drawn near in full and further off with fewer triangles, all facing up, and never more than there is room for', () => {
  const m = new Mounds(new THREE.MeshBasicMaterial()), c = moundsOn(ground, list), g = m.mesh.geometry, p = g.attributes.position, each = c.length / 6 / list.length;
  m.add(c, true); const near = (m.send(), g.drawRange.count); m.clear(); m.add(c, false); m.send(); expect(g.drawRange.count).toBeLessThan(near / 2);
  m.clear(); m.add(c, true); m.add(c, false); m.send();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < g.drawRange.count; i += 3) { [a, b, d].forEach((v, k) => v.fromBufferAttribute(p, g.index!.getX(i + k))); expect(b.sub(a).cross(d.sub(a)).y).toBeGreaterThan(0); }
  const v = g.attributes.cover, sum = v.getX(0) + v.getY(0) + v.getZ(0) + v.getW(0); expect(sum).toBeGreaterThan(1.5); expect(sum).toBeLessThan(1.9); // (land.ts: snow, however steep, and it stays where the camera looks through a boulder's or a log's)
  for (let i = 0; i < 400; i++) m.add(c, true); m.send();
  expect(Array.from(g.index!.array).reduce((a, b) => Math.max(a, b), 0)).toBe(600 * each - 1); m.clear(); m.send(); expect(m.mesh.visible).toBe(false);
});
