import { describe, expect, it } from 'vitest';
import { generateWorld, Tile } from '../../src/sim/world';
import { Land, Relief, isLake } from '../src/land';
import type { Textures } from '../src/paint';

describe('the 3D ground', () => {
  const w = generateWorld(12345), R = new Relief(w);
  it('puts the lake under water and the land above it, wherever you can stand', () => {
    let lake = 0, land = 0;
    for (let y = 1; y < w.h - 1; y++) for (let x = 1; x < w.w - 1; x++) {
      const t = w.tiles[y * w.w + x], v = R.at(x + 0.5, y + 0.5);
      if (isLake(t)) { lake++; expect(v).toBeLessThan(0.05); } else if (t !== Tile.Creek) { land++; expect(v).toBeGreaterThan(0); }
    }
    expect(lake).toBeGreaterThan(100); expect(land).toBeGreaterThan(100);
  });
  it('lays a shingle beach along the lakes, and none further in or on bogs and bare rock', () => {
    let shore = 0, beach = 0;
    for (let y = 1; y < w.h - 1; y++) for (let x = 1; x < w.w - 1; x++) {
      const i = y * w.w + x, t = w.tiles[i], b = R.beach(x + 0.5, y + 0.5); expect(b).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(1);
      if (R.toLake[i] > 2 || t === Tile.Bog || t === Tile.Rock) expect(b).toBe(0); else if (R.toLake[i] === 1) { const pond = R.soft(x + 0.5, y + 0.5); if (pond > 0.99) expect(b, 'a soft pond edge has peat and moss there').toBeLessThan(0.02); else if (pond < 0.01) { shore++; if (b > 0.5) beach++; } }
    }
    expect(shore).toBeGreaterThan(50); expect(beach / shore).toBeGreaterThan(0.5);
  });
  it('has no cliffs a walk would jump on', () => {
    let worst = 0; const land = new Land(w, {} as Textures), at = (x: number, y: number) => R.at(x, y) + land.eased(x, y);
    for (let y = 1; y < w.h - 1; y += 0.5) for (let x = 1; x < w.w - 1; x += 0.5) worst = Math.max(worst, Math.abs(at(x, y) - at(x + 0.1, y)), R.stony(x * 2, y * 2) ? Math.abs(at(x, y) - at(x, y + 0.1)) : 0);
    expect(worst).toBeLessThan(0.45); land.dispose();
  });
});
