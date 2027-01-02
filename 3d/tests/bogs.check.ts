/** Bogs as they're shaped and drawn (../src/bogs.ts, land.ts, banks.ts): cushions of moss, and water only where the land is level. */
import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { Tile, generateWorld } from '../../src/sim/world';
import { banks } from '../src/banks';
import { S } from '../src/kit';
import { CUTS, Land, Relief, isLake } from '../src/land';
import type { Textures } from '../src/paint';

describe('bogs', () => {
  const maps = [12345, 7].map((seed) => { const w = generateWorld(seed); return { w, R: new Relief(w) }; });
  const squares = ({ w, R }: (typeof maps)[0]) => Array.from({ length: w.w * w.h * 4 }, (_, k) => [k % (w.w * 2), Math.floor(k / (w.w * 2))]).filter(([i, j]) => R.boggy(i, j));
  it('stand in cushions you can step over, most of the map\'s bogs are made of them, and none is near water or broken rock', () => {
    for (const m of maps) { const { R, w } = m, all = squares(m); let high = 0, low = 0;
      expect(all.length).toBeGreaterThan([...w.tiles].filter((t) => t === Tile.Bog).length * 4 * 0.6);
      for (const [i, j] of all) { for (let k = 0; k < (CUTS + 1) ** 2; k += 2) { const v = R.cuts.point(i, j, k % (CUTS + 1), Math.floor(k / (CUTS + 1))); high = Math.max(high, v); low = Math.min(low, v); }
        expect(R.stony(i, j)).toBe(false); expect(R.inBrook(i / 2 + 0.25, j / 2 + 0.25)).toBe(0); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) expect(isLake(w.tiles[((j >> 1) + b) * w.w + (i >> 1) + a])).toBe(false); }
      expect(high).toBeGreaterThan(0.25); expect(high).toBeLessThan(0.6); expect(low).toBeGreaterThan(-0.16); expect(low).toBeLessThan(-0.05); }
  });
  it('hold water here and there, only on level ground, never on top of a cushion', () => {
    for (const m of maps) { let wet = 0, all = 0;
      for (const [i, j] of squares(m)) { const x = i / 2 + 0.25, y = j / 2 + 0.25, q = m.R.mossAt(x, y); all++; if (q.wet < 0.5) continue; wet++; expect(Math.hypot(...m.R.slope(x, y))).toBeLessThan(0.2); expect(q.up).toBeLessThan(0.05); expect(q.on).toBeLessThan(0.2); }
      expect(wet / all).toBeGreaterThan(0.01); expect(wet / all).toBeLessThan(0.2); }
  });
  it('are drawn with every other point, and lie just where feet and snow think they do', () => {
    const { w } = maps[0], land = new Land(w, {} as Textures), R = land.relief, out = new Float32Array(12 * (CUTS + 1) ** 2); land.setSeason(5); const all = squares({ w, R });
    for (let n = 0; n < all.length; n += 97) { const [i, j] = all[n]; expect(land.points(j * w.w * 2 + i, out)).toBe(true);
      for (let q = 0; q <= CUTS; q++) for (let p = 0; p <= CUTS; p++) { const o = (q * (CUTS + 1) + p) * 12; expect(Math.abs(out[o] - R.at((i + p / CUTS) / 2, (j + q / CUTS) / 2))).toBeLessThan(0.002); expect(Math.hypot(out[o + 1], out[o + 2], out[o + 3])).toBeGreaterThan(0.9); expect(out[o + 4] + out[o + 5] + out[o + 6] + out[o + 7]).toBeGreaterThan(8.55); } }
    const g = banks(R, all[0][0] & ~15, all[0][1] & ~15, 16)!, runs = g.userData.runs as number[][]; expect(runs[0][1]).toBeGreaterThan(0); expect((g.attributes.position as THREE.BufferAttribute).getX(0)).toBeGreaterThanOrEqual((all[0][0] & ~15) / 2 * S);
    // Where you build it has been trodden level and dry, and comes back when that's gone.
    const [i, j] = all.find(([i, j]) => R.mossAt(i / 2 + 0.5, j / 2 + 0.5).up > 0.2 && R.bog(i / 2 + 0.5, j / 2 + 0.5) > 0.9)!, x = (i >> 1), y = (j >> 1), was = R.cuts.at(i / 2 + 0.5, j / 2 + 0.5); expect(was).toBeGreaterThan(0.1);
    land.level([{ x, y, type: 'cabin' }]); expect(R.cuts.at(x + 0.5, y + 0.5)).toBe(0); expect(R.mossAt(x + 0.5, y + 0.5).wet).toBe(0); land.level([]); expect(R.cuts.at(i / 2 + 0.5, j / 2 + 0.5)).toBeCloseTo(was, 6); land.dispose();
  });
});
