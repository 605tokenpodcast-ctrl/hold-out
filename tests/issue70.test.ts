// #70 the night sky: the moon's phases and height, how light the night is with moon, stars, cloud and
// snow, and where the glints sit. Looks only: night-sky.ts is Phaser-free. (The aurora's brightness is
// checked in the browser, on the rendered frame.)
import { describe, it, expect } from 'vitest';
import { hashSeed } from '../src/sim/state';
import { moonAge, moonLit, moonHigh, moonlight, nightLevel, nightColour, glintAt, LUNAR, DARKEST, MOONLIT } from '../src/game/night-sky';

const seed = hashSeed('moon-test');
const sum = (c: number[]) => c[0] + c[1] + c[2];

describe('#70 moon', () => {
  it('runs a 29.5-day cycle: two full and two new moons in 60 days, the start set by the seed', () => {
    const lit = Array.from({ length: 60 * 4 }, (_, i) => moonLit(moonAge(seed, 1 + Math.floor(i / 4), (i % 4) * 6)));
    let fulls = 0, news = 0;
    for (let i = 1; i < lit.length - 1; i++) {
      if (lit[i] > 0.98 && lit[i] >= lit[i - 1] && lit[i] >= lit[i + 1]) fulls++;
      if (lit[i] < 0.02 && lit[i] <= lit[i - 1] && lit[i] <= lit[i + 1]) news++;
    }
    expect(fulls).toBe(2);
    expect(news).toBe(2);
    expect(moonAge(seed, 1, 0)).not.toBeCloseTo(moonAge(hashSeed('another'), 1, 0), 1);
    expect(moonAge(seed, 31, 0)).toBeCloseTo((moonAge(seed, 1, 0) + 30) % LUNAR, 6);
  });

  it('a full moon is high at midnight and down at noon; a new moon is down at midnight', () => {
    const full = LUNAR / 2;
    expect(moonHigh(full, 0)).toBeGreaterThan(0.99);
    expect(moonHigh(full, 12)).toBe(0);
    expect(moonHigh(0, 0)).toBe(0);
    expect(moonHigh(0, 12)).toBeGreaterThan(0.99);
    // A first-quarter moon sets around midnight.
    expect(moonHigh(LUNAR / 4, 18)).toBeGreaterThan(0.99);
    expect(moonHigh(LUNAR / 4, 0.5)).toBeLessThan(0.15);
  });
});

describe('#70 how dark the night is', () => {
  it('a full moon on clear snow is far lighter and bluer than an overcast new-moon night', () => {
    const full = nightColour(nightLevel(1, 0, 1)), black = nightColour(nightLevel(0, 1, 1));
    expect(sum(full) - sum(black)).toBeGreaterThan(150);
    expect(full[2]).toBeGreaterThan(full[0] + 40); // blue
    expect(nightLevel(1, 0, 1)).toBeGreaterThan(0.9);
    expect(nightLevel(0, 1, 0)).toBeLessThan(0.1);
  });

  it('cloud, a missing moon and bare ground each make it darker', () => {
    expect(nightLevel(1, 0, 1)).toBeGreaterThan(nightLevel(1, 1, 1)); // cloud
    expect(nightLevel(1, 0, 1)).toBeGreaterThan(nightLevel(0.2, 0, 1)); // thin moon
    expect(nightLevel(1, 0, 1)).toBeGreaterThan(nightLevel(1, 0, 0)); // no snow to throw it back
    expect(nightLevel(0, 0, 1)).toBeGreaterThan(nightLevel(0, 1, 1)); // starlight on a clear night
    for (const l of [0, 0.5, 1]) for (const i of [0, 1, 2]) {
      const c = nightColour(l)[i];
      expect(c).toBeGreaterThanOrEqual(DARKEST[i]);
      expect(c).toBeLessThanOrEqual(MOONLIT[i]);
    }
  });

  it('moonlight over a month on clear nights: some bright, some black', () => {
    const nights = Array.from({ length: 30 }, (_, d) => moonlight(seed, d + 1, 23));
    expect(Math.max(...nights)).toBeGreaterThan(0.8);
    expect(Math.min(...nights)).toBeLessThan(0.05);
  });
});

describe('#70 glints', () => {
  it('about one cell in six, always the same cells', () => {
    let n = 0;
    for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) {
      const g = glintAt(seed, x, y, 6);
      expect(g).toBe(glintAt(seed, x, y, 6));
      if (g !== null) { n++; expect(g).toBeGreaterThanOrEqual(0); expect(g).toBeLessThan(1); }
    }
    expect(n / 10000).toBeGreaterThan(0.13);
    expect(n / 10000).toBeLessThan(0.2);
  });
});
