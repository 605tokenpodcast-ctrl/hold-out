/** The Blender plants stand on the right squares of their picture, whatever the season, and get simpler further off. */
import { readFileSync } from 'node:fs';
import type * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), read = (n: string) => m.unpackModel(new Uint8Array(readFileSync(new URL(`../src/art/${n}.bin`, import.meta.url)))), kept = { flora: read('flora'), wild: read('wild') };
  return { ...m, model: (n: 'flora' | 'wild') => kept[n] };
});
const { REED_SNOW, SQUARE, floraMats, fallenLeaves, fireweed, birchCrown, level, lingonberry, lowShrub, plant, wild } = await import('../src/flora'), { leafLots } = await import('../src/plants');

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
  });
  it('a tuft of grass stands level: the foot of each card lies along the ground, as wide and as tall as it was built', () => {
    for (const k of ['grass', 'sedge']) {
      const was = plant(k).attributes.position, p = level(plant(k)).attributes.position, wide = (q: typeof p, i: number) => Math.hypot(q.getX(i + 1) - q.getX(i), q.getY(i + 1) - q.getY(i), q.getZ(i + 1) - q.getZ(i)), mid = (q: typeof p, i: number) => (q.getY(i) + q.getY(i + 1)) / 2;
      expect(p.count % 2).toBe(0); let tipped = 0;
      for (let i = 0; i < p.count; i += 2) {
        tipped = Math.max(tipped, Math.abs(was.getY(i + 1) - was.getY(i))); expect(p.getY(i + 1)).toBeCloseTo(p.getY(i), 6);
        expect(wide(p, i)).toBeCloseTo(wide(was, i), 4); expect(mid(p, i)).toBeCloseTo(mid(was, i), 4);
      }
      expect(tipped).toBeGreaterThan(0.15); // as it's built it does need it
    }
  });
  it('a birch has a crown twice as thick, in whole cards, lower down than the first and no wider', () => {
    const one = plant('birchcrown', [SQUARE.leafy, SQUARE.leafy2]), two = birchCrown([SQUARE.leafy, SQUARE.leafy2], [SQUARE.leafy2, SQUARE.leafy]), n = one.attributes.position.count, runs = two.userData.runs as [number, number][], was = one.userData.runs as [number, number][];
    expect(squares(two)).toEqual([0, 1]); expect(two.attributes.position.count).toBe(2 * n); expect(runs).toHaveLength(was.length); expect(runs[0][1]).toBe(2 * was[0][1]);
    for (let k = 1; k < runs.length; k++) { expect(runs[k][1]).toBeGreaterThan(was[k][1] * 1.3); expect(runs[k][1], 'fewer more far off').toBeLessThan(was[k][1] * 1.7); expect(runs[k][0]).toBe(runs[k - 1][0] + runs[k - 1][1]); }
    expect(Math.max(...two.index!.array)).toBeLessThan(2 * n); for (let i = 0; i < two.attributes.normal.count; i += 7) expect(Math.hypot(two.attributes.normal.getX(i), two.attributes.normal.getY(i), two.attributes.normal.getZ(i))).toBeCloseTo(Math.hypot(one.attributes.normal.getX(i % n), one.attributes.normal.getY(i % n), one.attributes.normal.getZ(i % n)), 4);
    const a = one.boundingBox!, b = two.boundingBox!; expect(b.min.y).toBeLessThan(a.min.y - 0.5); expect(b.min.y, 'over your head where you walk by').toBeGreaterThan(0.3); expect(b.max.y).toBeLessThan(a.max.y + 0.05);
    expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z)).toBeLessThan(Math.max(-a.min.x, a.max.x, -a.min.z, a.max.z) * 1.1);
    expect(squares(birchCrown([SQUARE.thin], [SQUARE.leafy2, SQUARE.leafy], 0.5))).toEqual([0, 1, 2]);
  });
  it('fallen birch leaves lie one by one, thickest under the birch, and fewer are drawn far off', () => {
    const g = fallenLeaves(), uv = g.attributes.uv, at = g.attributes.position, up = g.attributes.normal, runs = g.userData.runs as [number, number][], n = at.count / 9, span = (get: (i: number) => number, leaf: number) => { const v = [...Array(9).keys()].map((j) => get(leaf * 9 + j)); return [Math.min(...v), Math.max(...v)]; };
    expect(n).toBeGreaterThanOrEqual(12); expect(runs).toEqual([[0, n * 24], [n * 24, runs[1][1]]]); expect(runs[1][1]).toBeLessThanOrEqual(n * 3); expect(runs[1][1] % 6).toBe(0); expect(g.index!.count).toBe(n * 24 + runs[1][1]);
    let out = 0, folded = 0; const seen = new Set<string>(), kinds = new Set<string>();
    for (let i = 0; i < n; i++) {
      // One leaf of the picture each: a whole square of the eight in its upper half.
      const [u0, u1] = span((k) => uv.getX(k) * 4, i), [v0, v1] = span((k) => uv.getY(k) * 4, i);
      for (const [a, b] of [[u0, u1], [v0, v1]]) { expect(a).toBeCloseTo(Math.round(a), 6); expect(b - a).toBeCloseTo(1, 6); } expect(u0).toBeGreaterThanOrEqual(0); expect(u1).toBeLessThanOrEqual(4); expect(v0).toBeGreaterThanOrEqual(0); expect(v1).toBeLessThanOrEqual(2); kinds.add(`${u0},${v0}`);
      // A birch leaf's size, within a stride of the middle, a finger or two over the ground.
      const [x0, x1] = span((k) => at.getX(k), i), [y0, y1] = span((k) => at.getY(k), i), [z0, z1] = span((k) => at.getZ(k), i), far = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2);
      for (const j of [2, 6]) { const side = Math.hypot(at.getX(i * 9 + j) - at.getX(i * 9), at.getY(i * 9 + j) - at.getY(i * 9), at.getZ(i * 9 + j) - at.getZ(i * 9)); expect(side).toBeGreaterThan(0.06); expect(side).toBeLessThan(0.125); }
      expect(far).toBeLessThan(0.8); expect(y0).toBeGreaterThan(0.01); expect(y1).toBeLessThan(0.14);
      for (let j = 0; j < 9; j++) { const k = i * 9 + j; expect(Math.hypot(up.getX(k), up.getY(k), up.getZ(k))).toBeCloseTo(1, 5); expect(up.getY(k), 'no leaf goes black').toBeGreaterThan(0.5); }
      if (y1 - y0 > 0.012) folded++; if (far > 0.3) out++; seen.add(`${Math.round((x0 + x1) * 20)},${Math.round((z0 + z1) * 20)}`);
    }
    expect(out, 'not all in a heap').toBeGreaterThan(n / 4); expect(seen.size, 'each in a place of its own').toBeGreaterThan(n * 0.8); expect(kinds.size, 'not all alike').toBeGreaterThan(4); expect(folded, 'folded and curled').toBeGreaterThan(n / 2);
    // Handfuls to a tile: most on the birch's own, none past its corners; slow devices get fewer, never none where others have some.
    for (const slow of [false, true]) { expect(leafLots(3, slow)).toBe(0); for (let off = 0; off < 2; off++) expect(leafLots(off, slow)).toBeGreaterThanOrEqual(leafLots(off + 1, slow)); expect(leafLots(2, slow)).toBeGreaterThan(0); }
    for (let off = 0; off <= 2; off++) expect(leafLots(off, true)).toBeLessThan(leafLots(off, false));
  });
  it('lingonberry stands in sprigs with their feet on the ground, some with berries, fewer far off', () => {
    const g = lingonberry(), uv = g.attributes.uv, at = g.attributes.position, runs = g.userData.runs as [number, number][], n = at.count / 6, berries = [0, 0];
    expect(runs).toEqual([[0, n * 12], [n * 12, runs[1][1]]]); expect(runs[1][1]).toBeLessThanOrEqual(n * 3); expect(g.index!.count).toBe(n * 12 + runs[1][1]);
    for (let i = 0; i < n; i++) {
      const k = Math.floor((uv.getX(i * 6) + uv.getX(i * 6 + 1)) * 2); berries[k === 0 || k === 3 ? 1 : 0]++;
      for (let j = 0; j < 6; j++) {
        expect(uv.getX(i * 6 + j) * 4).toBeGreaterThanOrEqual(k - 1e-6); expect(uv.getX(i * 6 + j) * 4).toBeLessThanOrEqual(k + 1 + 1e-6); expect(uv.getY(i * 6 + j), 'the foot at the picture\'s').toBeCloseTo(1 - (j >> 1) / 4, 6);
        const y = at.getY(i * 6 + j); if (j < 2) expect(y).toBeLessThan(0.02); else expect(y).toBeGreaterThan(at.getY(i * 6 + j - 2)); expect(y).toBeLessThan(0.25); expect(Math.hypot(at.getX(i * 6 + j), at.getZ(i * 6 + j))).toBeLessThan(0.75);
      }
    }
    expect(berries[0]).toBeGreaterThan(0); expect(berries[1]).toBeGreaterThan(0);
  });
  it('dwarf birch is a knee-high clump out of one square of the picture, with fewer cards far off', () => {
    for (const square of [SQUARE.bushRed, SQUARE.bushBare]) {
      const g = lowShrub(square), uv = g.attributes.uv, at = g.attributes.position, runs = g.userData.runs as [number, number][]; let high = 0;
      for (let i = 0; i < at.count; i++) { high = Math.max(high, at.getY(i)); expect(Math.hypot(at.getX(i), at.getZ(i))).toBeLessThan(1.1); expect(Math.floor(uv.getX(i) * 4)).toBe(square % 4); expect(Math.floor(uv.getY(i) * 4)).toBe(Math.floor(square / 4)); }
      expect(high).toBeGreaterThan(0.35); expect(high).toBeLessThan(0.65); expect(runs[1][1]).toBeLessThan(runs[0][1] / 2);
    }
  });
  it('fireweed stands in single stalks as tall as your waist, all four of them, fewer and flat far off', () => {
    const g = fireweed(), uv = g.attributes.uv, at = g.attributes.position, runs = g.userData.runs as [number, number][], n = at.count / 6, kinds = new Set<number>();
    expect(runs).toEqual([[0, n * 12], [n * 12, runs[1][1]]]); expect(runs[1][1]).toBeLessThanOrEqual(n * 4); expect(g.index!.count).toBe(n * 12 + runs[1][1]);
    for (let i = 0; i < n; i++) {
      const u = [uv.getX(i * 6) * 4, uv.getX(i * 6 + 1) * 4], k = Math.round(Math.min(...u)); kinds.add(k); expect(Math.min(...u)).toBeCloseTo(k, 6); expect(Math.max(...u)).toBeCloseTo(k + 1, 6);
      for (let j = 0; j < 6; j++) { expect(uv.getY(i * 6 + j), 'the foot at the picture\'s').toBeCloseTo(1 - (j >> 1) / 2, 6); if (j < 2) expect(at.getY(i * 6 + j), 'its foot in the ground').toBeLessThan(0); expect(Math.hypot(at.getX(i * 6 + j), at.getZ(i * 6 + j))).toBeLessThan(1); }
      expect(at.getY(i * 6 + 4)).toBeGreaterThan(0.8); expect(at.getY(i * 6 + 4)).toBeLessThan(1.25);
    }
    expect([...kinds].sort()).toEqual([0, 1, 2, 3]);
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
