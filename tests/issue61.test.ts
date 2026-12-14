// #61 whiteout: a blizzard closes the world in round you, tighter in the open.
import { describe, it, expect } from 'vitest';
import { whiteoutRing } from '../src/game/weather-look';

describe('#61 whiteout', () => {
  it('a blizzard leaves a clear ring of about 3 to 5 tiles, then white', () => {
    const timber = whiteoutRing(true, 0), open = whiteoutRing(true, 1);
    expect(timber.clear).toBeGreaterThanOrEqual(3);
    expect(timber.clear).toBeLessThanOrEqual(5);
    expect(open.clear).toBeGreaterThanOrEqual(2.9);
    expect(open.clear).toBeLessThan(timber.clear); // the open closes in tighter
    expect(timber.white).toBeGreaterThan(0.8); // mostly white by the screen edge
    expect(timber.clear + timber.fade).toBeLessThan(10); // a laptop screen is ~11 tiles from centre to side
  });

  it('heavy snow is gentler and wider than a blizzard', () => {
    const snow = whiteoutRing(false, 0.5), bliz = whiteoutRing(true, 0.5);
    expect(snow.clear).toBeGreaterThan(bliz.clear);
    expect(snow.white).toBeLessThan(bliz.white / 2);
  });
});
