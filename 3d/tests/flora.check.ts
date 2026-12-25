/** The Blender plants stand on the right squares of their picture, whatever the season, and get simpler further off. */
import { readFileSync } from 'node:fs';
import type * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), read = (n: string) => m.unpackModel(new Uint8Array(readFileSync(new URL(`../src/art/${n}.bin`, import.meta.url)))), kept = { flora: read('flora'), wild: read('wild') };
  return { ...m, model: (n: 'flora' | 'wild') => kept[n] };
});
const { REED_SNOW, SQUARE, floraMats, fallenLeaves, plant, wild } = await import('../src/flora'), { leafLots } = await import('../src/plants');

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
  it('fallen birch leaves lie one by one, thickest under the birch, and fewer are drawn far off', () => {
    const g = fallenLeaves(), uv = g.attributes.uv, at = g.attributes.position, runs = g.userData.runs as [number, number][], n = at.count / 4, span = (get: (i: number) => number, leaf: number) => { const v = [0, 1, 2, 3].map((j) => get(leaf * 4 + j)); return [Math.min(...v), Math.max(...v)]; };
    expect(n).toBeGreaterThanOrEqual(12); expect(runs).toEqual([[0, n * 6], [0, runs[1][1]]]); expect(runs[1][1]).toBeLessThanOrEqual(n * 3); expect(runs[1][1] % 6).toBe(0); expect(g.index!.count).toBe(n * 6);
    let out = 0; const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      // One leaf of the picture each (they're 18 to 31 dots across in a square of 512), not the whole ring of them, and none of it over the square's edge.
      const [u0, u1] = span((k) => uv.getX(k) * 2048 - SQUARE.fallen % 4 * 512, i), [v0, v1] = span((k) => uv.getY(k) * 2048 - Math.floor(SQUARE.fallen / 4) * 512, i);
      for (const [a, b] of [[u0, u1], [v0, v1]]) { expect(a).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(512); expect(b - a).toBeGreaterThan(19); expect(b - a).toBeLessThan(36); }
      // A birch leaf's size, within a stride of the middle, a finger or two over the ground.
      const [x0, x1] = span((k) => at.getX(k), i), [y0, y1] = span((k) => at.getY(k), i), [z0, z1] = span((k) => at.getZ(k), i), far = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2);
      for (const j of [1, 3]) { const side = Math.hypot(at.getX(i * 4 + j) - at.getX(i * 4), at.getY(i * 4 + j) - at.getY(i * 4), at.getZ(i * 4 + j) - at.getZ(i * 4)); expect(side).toBeGreaterThan(0.045); expect(side).toBeLessThan(0.115); }
      expect(far).toBeLessThan(0.75); expect(y0).toBeGreaterThan(0.01); expect(y1).toBeLessThan(0.08);
      if (far > 0.3) out++; seen.add(`${Math.round((x0 + x1) * 20)},${Math.round((z0 + z1) * 20)}`);
    }
    expect(out, 'not all in a heap').toBeGreaterThan(n / 4); expect(seen.size, 'each in a place of its own').toBeGreaterThan(n * 0.8);
    // Handfuls to a tile: most on the birch's own, none past its corners; slow devices get fewer, never none where others have some.
    for (const slow of [false, true]) { expect(leafLots(3, slow)).toBe(0); for (let off = 0; off < 2; off++) expect(leafLots(off, slow)).toBeGreaterThanOrEqual(leafLots(off + 1, slow)); expect(leafLots(2, slow)).toBeGreaterThan(0); }
    for (let off = 0; off <= 2; off++) expect(leafLots(off, true)).toBeLessThan(leafLots(off, false));
  });
  it('#198: snow and rime get to the bulrushes, the made ones and the plain ones', () => {
    for (const w of ['uSnow', 'uRime', 'vUp']) expect(REED_SNOW.color).toContain(w);
    expect(readFileSync(new URL('../src/plants.ts', import.meta.url), 'utf8')).toMatch(/cattail: lam\(.*\.\.\.REED_SNOW/); expect((floraMats().reed as THREE.Material).customProgramCacheKey()).toContain('reed');
  });
  it('each has fewer triangles the further off it is', () => {
    for (const g of [plant('birchwood'), plant('birchcrown', [0, 1]), plant('sapling'), plant('fern'), wild('snag'), wild('stump'), wild('moss')]) {
      const runs = g.userData.runs as [number, number][]; expect(runs.length).toBeGreaterThan(1);
      for (let i = 1; i < runs.length; i++) expect(runs[i][1]).toBeLessThan(runs[i - 1][1]);
      expect(runs.at(-1)![0] + runs.at(-1)![1]).toBe(g.index!.count);
    }
  });
});
