/** Where a creek's thin ice gave way under you (../src/wading.ts, holeDeep): you stand in the water to over the knee, and climb back onto the ice at the rim. */
import { expect, it } from 'vitest';
import { Game } from '../../src/sim/game';
import { newGame } from '../../src/sim/state';
import { Tile } from '../../src/sim/world';
import { BROKE, holeDeep } from '../src/wading';
import { S } from '../src/kit';
import { Relief } from '../src/land';

it('lets you down in the hole you broke, and nowhere else', () => {
  const g = new Game(newGame('creek-hole', 0, ['axe'])), i = g.world.tiles.indexOf(Tile.Creek), { x, y } = g.tileXY(i);
  g.s.minute = 22 * 1440 + 720;
  expect(holeDeep(g, x + 0.5, y + 0.5)).toBe(0);
  g.s.creek = { day: g.day, broke: [i] };
  const mid = holeDeep(g, x + 0.5, y + 0.5), at = (m: number) => holeDeep(g, x + 0.5 + m / S, y + 0.5);
  expect(mid).toBeGreaterThan(0.4); expect(mid).toBeLessThan(0.6);
  expect(at(BROKE * 0.5)).toBeGreaterThan(0.3);
  expect(at(BROKE)).toBe(0); expect(at(0.99)).toBe(0); // the ice about it still holds
  g.s.minute += 1440; expect(holeDeep(g, x + 0.5, y + 0.5)).toBe(0); // skinned over in the night
});

it('knows the height of a creek all over, as its water is drawn: that leans, and the hole lies along it', () => {
  const g = new Game(newGame('creek-hole', 0, ['axe'])), R = new Relief(g.world); let leans = 0;
  g.world.tiles.forEach((t, i) => {
    if (t !== Tile.Creek) return; const { x, y } = g.tileXY(i), at = (a: number, b: number) => R.creekAt(x + a, y + b), v = (a: number, b: number) => R.creek[(y * 2 + b) * R.n + x * 2 + a];
    expect(at(0.5, 0.5)).toBeCloseTo(v(1, 1), 5); expect(at(0.25, 0)).toBeCloseTo((v(0, 0) + v(1, 0)) / 2, 5); expect(at(0.25, 0.25)).toBeCloseTo((v(1, 0) + v(0, 1)) / 2, 5);
    if (Math.abs(v(0, 0) - v(2, 2)) > 0.05) leans++;
  });
  expect(leans).toBeGreaterThan(5);
});
