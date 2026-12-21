import { describe, expect, it } from 'vitest';
import { generateWorld, Tile } from '../../src/sim/world';
import { Relief, isLake } from '../src/land';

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
  it('has no cliffs a walk would jump on', () => {
    let worst = 0;
    for (let y = 1; y < w.h - 1; y += 0.5) for (let x = 1; x < w.w - 1; x += 0.5) worst = Math.max(worst, Math.abs(R.at(x, y) - R.at(x + 0.1, y)));
    expect(worst).toBeLessThan(0.45);
  });
});
