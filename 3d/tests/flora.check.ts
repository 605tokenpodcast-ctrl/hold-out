/** The Blender plants stand on the right squares of their picture, whatever the season, and get simpler further off. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), read = (n: string) => m.unpackModel(new Uint8Array(readFileSync(new URL(`../src/art/${n}.bin`, import.meta.url)))), kept = { flora: read('flora'), wild: read('wild') };
  return { ...m, model: (n: 'flora' | 'wild') => kept[n] };
});
const { SQUARE, fallenLeaves, plant, wild } = await import('../src/flora');

/** Which squares of the picture a shape's corners look at (a stem's foot is right on the edge of its square). */
const squares = (g: ReturnType<typeof plant>) => { const uv = g.attributes.uv, on = new Set<number>(); for (let i = 0; i < uv.count; i++) on.add(Math.floor(uv.getX(i) * 4 - 1e-3) + 4 * Math.floor(Math.max(0, uv.getY(i) * 4 - 1e-3))); return [...on].sort((a, b) => a - b); };

describe('the Blender plants', () => {
  it('birches and bushes move to the season\'s squares and stay inside them', () => {
    expect(squares(plant('birchcrown', [SQUARE.leafy, SQUARE.leafy2]))).toEqual([0, 1]);
    expect(squares(plant('birchcrown', [SQUARE.bare]))).toEqual([3]);
    for (const n of [SQUARE.bushRed, SQUARE.bushThin, SQUARE.bushBare]) expect(squares(plant('bush', [n]))).toEqual([n]);
    expect(squares(fallenLeaves())).toEqual([15]);
  });
  it('each has fewer triangles the further off it is', () => {
    for (const g of [plant('birchwood'), plant('birchcrown', [0, 1]), plant('sapling'), plant('fern'), wild('snag'), wild('stump'), wild('stones'), wild('moss')]) {
      const runs = g.userData.runs as [number, number][]; expect(runs.length).toBeGreaterThan(1);
      for (let i = 1; i < runs.length; i++) expect(runs[i][1]).toBeLessThan(runs[i - 1][1]);
      expect(runs.at(-1)![0] + runs.at(-1)![1]).toBe(g.index!.count);
    }
  });
});
