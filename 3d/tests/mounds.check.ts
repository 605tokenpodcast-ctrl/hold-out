import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { S } from '../src/kit';
import { Heaps, Mounds, moundsOn, standing, type Mound } from '../src/mounds';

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
  const bank = { at: (x: number) => (x < 5 ? 1 : x > 5.3 ? 0 : 1 - (x - 5) / 0.3), slope: (): [number, number] => [0, 0] }, one = (x: number) => standing(bank, [{ x, y: 5, turn: 1, long: 0.8, wide: 0.7, high: 0.3 }]).length;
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

it('one that somebody has walked over is heaped up in the ground, marks and all, and isn\'t laid over them as well', () => {
  const m = new Mounds(new THREE.MeshBasicMaterial()), c = moundsOn(ground, list), g = m.mesh.geometry, ink = m.ink.inks.geometry, foot = ink.attributes.foot, each = c.length / 6 / list.length;
  const s = { on: true, began: 0, up: [] as number[][], begin() { s.began++; s.up = []; }, take: () => 9, rise(x: number, z: number, r: number) { s.up.push([x, z, r]); } }; let told = 0;
  m.snow = s; m.onSend = () => told++; m.add(c, true, list); m.send(); expect(told).toBe(1); const both = g.drawRange.count, [a, b] = list, at = (q: Mound) => (x: number, z: number) => x === q.x * S && z === q.y * S;
  m.press(7, 7, () => false); expect(ink.instanceCount).toBe(0); expect(s.began).toBe(0);
  m.press(7, 7, at(b)); expect(ink.instanceCount).toBe(1); expect([foot.getX(0), foot.getY(0), foot.getZ(0), foot.getW(0)].map((v) => +v.toFixed(4))).toEqual([b.x * S, b.y * S, b.long, -b.high]); expect(s.up).toHaveLength(1); expect(s.up[0][2]).toBeGreaterThan(b.long * 1.21);
  expect(g.drawRange.count).toBe(both / 2); for (let i = 0; i < g.drawRange.count; i++) expect(g.index!.getX(i)).toBeLessThan(each);
  m.press(7, 7, at(b)); expect(s.began, 'nothing is laid again while nothing has changed').toBe(1);
  m.clear(); m.add(c, false, list); m.send(); for (let i = 0; i < g.drawRange.count; i++) expect(g.index!.getX(i)).toBeLessThan(each); // (nor when the plants about you are laid out afresh)
  m.press(7, 7, () => true); expect(ink.instanceCount).toBe(2); expect(m.mesh.visible).toBe(false);
  m.press(40, 7, () => true); expect(ink.instanceCount, 'so far off the ground is drawn plainly').toBe(0); m.press(a.x * S, a.y * S, at(a)); expect(ink.instanceCount).toBe(1);
  s.on = false; m.press(a.x * S, a.y * S, at(a)); expect(ink.instanceCount).toBe(0); expect(m.mesh.visible).toBe(true);
});

it('and it has the same shape there, so nothing jumps at the first step on it', () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}.ts`, import.meta.url), 'utf8'), m = src('mounds'), w = src('wells'), nums = (t: string) => (t.replace(/vec\d/g, '').match(/\d*\.?\d+/g) ?? []).map(Number).filter((v) => ![0, 1, 2].includes(v)).sort();
  const own = m.slice(m.indexOf('function high'), m.indexOf('export const standing')), ink = w.slice(w.indexOf('vec2 q = vec2( w.x'), w.indexOf('gl_FragColor = vec4( 0.0, - g.w')) + w.slice(w.indexOf('gl_FragColor = vec4( 0.0, - g.w'), w.indexOf('return;', w.indexOf('gl_FragColor = vec4( 0.0, - g.w')));
  expect(nums(ink)).toEqual(nums(own.replace(/\/\*\*.*?\*\//gs, ''))); expect(nums(ink).length).toBeGreaterThan(4);
});

it('what lies flat on the snow lies on a mound of it, just as high as it stands', () => {
  const H = new Heaps(), c = moundsOn(ground, list); let told = 0; H.onNew = () => told++; H.put(3, ground, []); expect(told).toBe(0); H.put(3, ground, list); expect(told).toBe(1); let most = 0;
  for (let i = 0; i < c.length; i += 6) { const up = c[i + 1] - ground.at(c[i] / S, c[i + 2] / S), h = H.high(c[i] / S, c[i + 2] / S); most = Math.max(most, h); expect(Math.abs(Math.max(0, up) - h)).toBeLessThan(0.005); }
  expect(most).toBeGreaterThan(0.19); expect(H.high(9, 9)).toBe(0); H.put(3, ground, []); expect(H.high(list[0].x, list[0].y)).toBe(0);
});
