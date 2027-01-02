/** How much sky a place sees through the wood (canopy.ts): the map in the shader and the same sum for the eye. */
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CANOPY, CROWNS, GIVEN, canopyMap, overheadAt, taken, type Crown } from '../src/canopy';

const spruce = (x: number, z: number): Crown => ({ x, z, h: 9, r: 1.5, thick: 0.85 }), flat = () => 0;
const wood = (step: number) => { const l: Crown[] = []; for (let x = 20; x < 60; x += step) for (let z = 20; z < 60; z += step) l.push(spruce(x, z)); return l; };
const set = (crowns: Crown[], k = 1, ground: (x: number, z: number) => number = flat) => { CANOPY.map.value = canopyMap(80, 80, crowns, ground, CANOPY.map.value); CANOPY.k.value.set(1 / 80, 1 / 80, k, GIVEN); };
afterEach(() => { CANOPY.map.value = null; CANOPY.k.value.set(1, 1, 0, GIVEN); });

describe('the sky seen through a wood', () => {
  it('a crown takes less the further off it stands, and nothing absurd', () => {
    const at = [0, 1, 2, 4, 8, 12].map((d) => taken(spruce(0, 0), d));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeLessThan(at[i - 1]);
    expect(at[0]).toBeLessThan(1.11); expect(at[5]).toBeLessThan(0.01);
  });
  it('is all of it in the open, less in a wood, least in a close one, and never none', () => {
    set([spruce(40, 40)]); expect(overheadAt(70, 70)).toBeGreaterThan(0.97);
    set(wood(5)); const thin = overheadAt(42, 42); set(wood(2.5)); const close = overheadAt(42, 42);
    expect(thin).toBeLessThan(0.95); expect(close).toBeLessThan(thin - 0.1); expect(close).toBeGreaterThanOrEqual(GIVEN);
  });
  it('counts for nothing in a room, or before there is a map', () => {
    expect(overheadAt(40, 40)).toBe(1); set(wood(2.5), 0); expect(overheadAt(40, 40)).toBe(1);
  });
  it('keeps one picture from tree to tree, with the ground under it, and its edge is neither bare nor black', () => {
    set(wood(2.5), 1, (x) => x / 10); const t = CANOPY.map.value!, before = overheadAt(40, 40); set([], 1, (x) => x / 10);
    expect(CANOPY.map.value).toBe(t); expect(overheadAt(40, 40)).toBe(1); expect(before).toBeLessThan(0.9);
    set(wood(2.5), 1, (x) => x / 10); const d = t.image.data as unknown as Uint16Array; expect(THREE.DataUtils.fromHalfFloat(d[(30 * 80 + 50) * 2 + 1])).toBeCloseTo(5.05, 2);
    expect(overheadAt(-50, 40)).toBeGreaterThan(GIVEN + 0.05); expect(overheadAt(-50, 40)).toBeLessThan(0.95); expect(CROWNS).toBeGreaterThan(5);
  });
});
