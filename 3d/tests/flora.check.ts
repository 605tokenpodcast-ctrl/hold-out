/** The Blender plants stand on the right squares of their picture, whatever the season, and get simpler further off. */
import { readFileSync } from 'node:fs';
import type * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), read = (n: string) => m.unpackModel(new Uint8Array(readFileSync(new URL(`../src/art/${n}.bin`, import.meta.url)))), kept = { flora: read('flora'), wild: read('wild') };
  return { ...m, model: (n: 'flora' | 'wild') => kept[n] };
});
const { REED_SNOW, SQUARE, floraMats, fallenLeaves, plant, wild } = await import('../src/flora');

/** Which squares of the picture a shape's triangles look at, by their middles (their edges lie right on a square's). */
const squares = (g: THREE.BufferGeometry) => {
  const uv = g.attributes.uv, ix = g.index!, on = new Set<number>(), mid = (i: number, get: 'getX' | 'getY') => Math.floor((uv[get](ix.getX(i)) + uv[get](ix.getX(i + 1)) + uv[get](ix.getX(i + 2))) / 3 * 4);
  for (let i = 0; i < ix.count; i += 3) on.add(mid(i, 'getX') + 4 * mid(i, 'getY'));
  return [...on].sort((p, q) => p - q);
};

describe('the Blender plants', () => {
  it('birches and bushes move to the season\'s squares and stay inside them', () => {
    expect(squares(plant('birchcrown', [SQUARE.leafy, SQUARE.leafy2]))).toEqual([0, 1]);
    expect(squares(plant('birchcrown', [SQUARE.bare]))).toEqual([3]);
    for (const n of [SQUARE.bushRed, SQUARE.bushThin, SQUARE.bushBare]) expect(squares(plant('bush', [n]))).toEqual([n]);
    expect(squares(fallenLeaves())).toEqual([15]);
  });
  it('#198: snow and rime get to the bulrushes, the made ones and the plain ones', () => {
    for (const w of ['uSnow', 'uRime', 'vUp']) expect(REED_SNOW.color).toContain(w);
    expect(readFileSync(new URL('../src/plants.ts', import.meta.url), 'utf8')).toMatch(/cattail: lam\(.*\.\.\.REED_SNOW/); expect((floraMats().reed as THREE.Material).customProgramCacheKey()).toContain('reed');
  });
  it('each has fewer triangles the further off it is', () => {
    for (const g of [plant('birchwood'), plant('birchcrown', [0, 1]), plant('sapling'), plant('fern'), wild('snag'), wild('stump'), wild('stones'), wild('moss')]) {
      const runs = g.userData.runs as [number, number][]; expect(runs.length).toBeGreaterThan(1);
      for (let i = 1; i < runs.length; i++) expect(runs[i][1]).toBeLessThan(runs[i - 1][1]);
      expect(runs.at(-1)![0] + runs.at(-1)![1]).toBe(g.index!.count);
    }
  });
});
