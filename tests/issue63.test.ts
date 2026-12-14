// #63 living water: lapping, cat's-paws, rain rings and fish rises that follow the season.
import { describe, it, expect } from 'vitest';
import { riseRate, lapStrength, catspawRate, rainRingRate, BEST_FISH_RATE } from '../src/game/water-rates';
import { sunTimes } from '../src/sim/climate';
import { FISH_RATE_BY_PHASE } from '../src/sim/balance';

const rateOn = (day: number) => FISH_RATE_BY_PHASE[day <= 10 ? 0 : day <= 21 ? 1 : day <= 30 ? 2 : 3];

describe('#63 living water', () => {
  it('fish rise far more on day 5 at dawn than on day 20 at noon', () => {
    const dawn5 = riseRate(5, sunTimes(5).rise, rateOn(5));
    const noon20 = riseRate(20, 12.5, rateOn(20));
    expect(dawn5).toBeGreaterThan(noon20 * 5);
    expect(noon20).toBeGreaterThan(0); // the odd one still comes up
  });

  it('rises peak at sunrise and sunset, and thin out as the fishing gets harder', () => {
    const { rise, set } = sunTimes(8);
    const r = (h: number) => riseRate(8, h, rateOn(8));
    expect(r(rise)).toBeGreaterThan(r(rise + 3));
    expect(r(set)).toBeGreaterThan(r(set - 3));
    expect(r(rise)).toBeGreaterThan(r(12.5) * 3);
    expect(riseRate(15, sunTimes(15).rise, rateOn(15))).toBeLessThan(riseRate(5, sunTimes(5).rise, rateOn(5)));
    expect(BEST_FISH_RATE).toBe(Math.max(...FISH_RATE_BY_PHASE));
  });

  it('waves lap harder in wind and on exposed shores', () => {
    expect(lapStrength('wind', 0.5)).toBeGreaterThan(lapStrength('clear', 0.5));
    expect(lapStrength('clear', 1)).toBeGreaterThan(lapStrength('clear', 0));
    expect(lapStrength('blizzard', 1)).toBeLessThanOrEqual(1);
  });

  it('wind gives streaks, rain gives rings, and a calm day neither', () => {
    expect(catspawRate('wind')).toBeGreaterThan(0);
    expect(catspawRate('clear')).toBe(0);
    expect(catspawRate('rain')).toBe(0);
    expect(rainRingRate('rain')).toBeGreaterThan(0);
    expect(rainRingRate('overcast')).toBe(0);
  });
});
