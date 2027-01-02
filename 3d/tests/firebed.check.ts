import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import ring from '../src/art/firering.json';
import { lie } from '../src/burning';
import { unpackModel } from '../src/models';

const groups = unpackModel(new Uint8Array(readFileSync(new URL('../src/art/roofs.bin', import.meta.url)))).groups, box = (n: string) => new THREE.Box3().setFromBufferAttribute(groups.get(n)!.attributes.position as THREE.BufferAttribute);

describe('what a fire burns in', () => {
  it('a ring of stones with room in it for the wood and the coals, each standing in the ground', () => {
    expect(ring.stones.length).toBeGreaterThan(10);
    for (const { at, size } of ring.stones) { const r = Math.hypot(at[0], at[2]); expect(r).toBeGreaterThan(0.47); expect(r + Math.max(size[0], size[2]) / 2).toBeLessThan(0.8); expect(at[1] - size[1] / 2).toBeLessThan(0); expect(at[1]).toBeGreaterThan(0); }
    const turns = ring.stones.map(({ at }) => Math.atan2(at[2], at[0])).sort((a, b) => a - b), gaps = turns.map((a, i) => (i ? a - turns[i - 1] : a + 2 * Math.PI - turns[turns.length - 1])); expect(Math.max(...gaps), 'no way through it').toBeLessThan(0.75);
    for (let i = 0; i < 6; i++) for (const p of lie(i)) expect(Math.hypot(p[0], p[2])).toBeLessThan(0.44);
  });
  it('its coals lie within the stones and a log is as long as it is laid', () => {
    const c = box('coals'); expect(Math.max(c.max.x, -c.min.x, c.max.z, -c.min.z)).toBeLessThan(0.44); expect(c.max.y).toBeLessThan(0.2); for (const n of ['brand1', 'brand2']) { expect(box(n).max.y).toBeGreaterThan(0.2); expect(box(n).max.y).toBeLessThan(0.28); }
  });
  it('the ring keeps the fire off the ground close behind it, and hardly at all a metre on', () => {
    const many = ring.fire.length / ring.out.length, mean = (j: number, l: number[]) => l.slice(j * many, (j + 1) * many).reduce((a, v) => a + v, 0) / many / 99; expect(Number.isInteger(many)).toBe(true); expect(ring.sky).toHaveLength(ring.fire.length);
    expect(mean(ring.out.findIndex((r) => r >= 0.6), ring.fire)).toBeLessThan(0.3); expect(mean(ring.out.length - 1, ring.fire)).toBeGreaterThan(0.8); expect(mean(ring.out.length - 1, ring.sky)).toBeGreaterThan(0.95);
  });
});
