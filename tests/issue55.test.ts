// #55 the golden hour you can see matches the hunt's good light. Looks only: huntOdds reads the
// same shared window it always had (bit-identical), and the renderer reads it too.
import { describe, it, expect } from 'vitest';
import { goldenWindow, goldenLight, sunTimes, darkness } from '../src/sim/climate';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';

describe('#55 golden hour', () => {
  it('the shared window is exactly the old huntOdds rule', () => {
    for (let day = 1; day <= 70; day += 3) {
      const { rise, set } = sunTimes(day);
      for (let m = 0; m < 1440; m += 5) {
        const h = m / 60;
        expect(goldenWindow(day, h)).toBe(Math.abs(h - rise) < 1.5 || Math.abs(h - set) < 1.5);
      }
    }
  });

  it("huntOdds says 'good light' exactly in the window, unless it's too dark", () => {
    const g = new Game(newGame('golden-55', 0, []));
    for (const day of [1, 12, 30, 50]) for (let m = 0; m < 1440; m += 10) {
      g.s.minute = (day - 1) * 1440 + m;
      const h = m / 60;
      const want = darkness(day, h) > 0.8 ? 'too dark' : goldenWindow(day, h) ? 'good light' : '';
      expect(g.huntOdds('bow').light).toBe(want);
    }
  });

  it('the gold light shows only inside that window, and fully where the hunt is best', () => {
    for (let day = 1; day <= 70; day += 2) {
      const { rise, set } = sunTimes(day);
      for (let m = 0; m < 1440; m += 5) {
        const h = m / 60, k = goldenLight(day, h);
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThanOrEqual(1);
        if (k > 0) expect(goldenWindow(day, h)).toBe(true);
      }
      expect(goldenLight(day, set - 0.75)).toBe(1);
      expect(goldenLight(day, rise + 0.75)).toBe(1);
      expect(goldenLight(day, 12.5)).toBe(0);
    }
  });

  it('day 1: 4:45 PM is gold, noon and 7:30 PM are not', () => {
    const { set } = sunTimes(1);
    expect(set).toBeCloseTo(18, 0);
    expect(goldenLight(1, 12)).toBe(0);
    expect(goldenLight(1, 16.75)).toBeGreaterThan(0.6);
    expect(goldenLight(1, 19.5)).toBe(0);
    // It comes on smoothly over 20 minutes (no jump bigger than 0.4 per 5 minutes).
    for (let h = 15; h < 20; h += 1 / 12) expect(Math.abs(goldenLight(1, h + 1 / 12) - goldenLight(1, h))).toBeLessThan(0.4);
  });
});
