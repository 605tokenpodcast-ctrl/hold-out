/** Stone: the scanned boulders and loose stones, the rough lumps that stand in till they come, and the shape of open rock. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tile, generateWorld } from '../../src/sim/world';
import { SWELL } from '../src/art/bedrock';

const here = vi.hoisted(() => ({ yes: true }));
vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), kept = m.unpackModel(new Uint8Array(readFileSync(new URL('../src/art/rocks.bin', import.meta.url))));
  return { ...m, model: (n: string) => (here.yes && n === 'rocks' ? kept : null) };
});
const { LAID, heap, rock } = await import('../src/scans'), { BOULDERS, COBBLES, SHARDS } = await import('../src/plants'), { Relief } = await import('../src/land');
afterEach(() => { here.yes = true; });
const runs = (g: THREE.BufferGeometry) => (g.userData.runs as [number, number][]).map((r) => r[1] / 3);

describe('stone', () => {
  it('is light to draw, and lighter the further off it is', () => {
    for (const lay of BOULDERS) { const n = runs(heap(lay)); expect(n[0]).toBeLessThan(1500); expect(n[1]).toBeLessThan(560); expect(n[2]).toBeLessThan(240); }
    for (const lay of [SHARDS, COBBLES]) { const n = runs(heap(lay)); expect(n[0]).toBeLessThan(360); expect(n[1]).toBeLessThan(n[0]); expect(n[2]).toBeLessThan(n[1]); }
  });
  it('to build with is a metre every way, on its middle, scanned or not', () => {
    for (const yes of [true, false]) for (let i = 0; i < LAID.length; i++) {
      here.yes = yes; const g = rock(i), b = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
      for (const k of ['x', 'y', 'z'] as const) { expect(b.min[k], `${LAID[i]} ${k}`).toBeCloseTo(-0.5, 5); expect(b.max[k], `${LAID[i]} ${k}`).toBeCloseTo(0.5, 5); }
    }
  });
  it('has its relief lean square to the way each corner faces, however it is turned', () => {
    for (const yes of [true, false]) {
      here.yes = yes; const g = heap(BOULDERS[0]), n = g.attributes.normal, t = g.attributes.tangent, a = new THREE.Vector3(), b = new THREE.Vector3();
      expect(t.count).toBe(n.count); for (let i = 0; i < n.count; i++) { a.fromBufferAttribute(n, i); b.fromBufferAttribute(t, i); if (a.y < -0.9) continue; expect(b.length()).toBeCloseTo(1, 1); expect(Math.abs(a.dot(b))).toBeLessThan(0.05); } // but right underneath
    }
  });
  it('lies in the ground, not on it: a boulder reaches well under where it stands', () => {
    for (const lay of BOULDERS) { const g = heap(lay); g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeLessThan(-0.1); expect(g.boundingBox!.max.y).toBeGreaterThan(0.5); }
  });
  it('open rock follows the shape of the picture painted on it', () => {
    expect(atob(SWELL.at).length).toBe(SWELL.n ** 2); expect(SWELL.high - SWELL.low).toBeLessThan(1.5);
    // Out on the open rock, slabs and steps, but nothing you couldn't walk up.
    const w = generateWorld(12345), R = new Relief(w), up: number[] = [], around = [0, 1, w.w, w.w + 1, -1, -w.w, -w.w - 1];
    for (let y = 2; y < w.h - 2; y++) for (let x = 2; x < w.w - 2; x++) if (around.every((d) => w.tiles[y * w.w + x + d] === Tile.Rock)) up.push(Math.abs(R.at(x + 0.5, y) - R.at(x, y)), Math.abs(R.at(x, y + 0.5) - R.at(x, y)));
    up.sort((a, b) => a - b); expect(up.length).toBeGreaterThan(200); expect(up[Math.floor(up.length / 2)]).toBeGreaterThan(0.1); expect(up[Math.floor(up.length * 0.99)]).toBeLessThan(1.1);
  });
});
