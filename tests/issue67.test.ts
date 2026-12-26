// #67 cold you can see: breath, hoarfrost on the trees after a bitter clear night, and sea smoke
// over open water on cold dawns before freeze-up. Looks only: cold-look.ts is Phaser-free and reads
// the sim's own weather, never its random numbers.
import { describe, it, expect } from 'vitest';
import { airTemp, dayClimate, sunTimes, iceState } from '../src/sim/climate';
import { hashSeed } from '../src/sim/state';
import { breathGap, breathLook, rimeAt, seaSmoke, rimeTint, BREATH_BELOW, RIME_GONE } from '../src/game/cold-look';

const seeds = Array.from({ length: 40 }, (_, i) => hashSeed(`cold-${i}`));
const at = (day: number, hour: number) => (day - 1) * 1440 + Math.round(hour * 60);

describe('#67 breath', () => {
  it('none on a warm day-1 afternoon; there below freezing, quicker when you walk or work', () => {
    for (const seed of seeds) expect(breathGap(airTemp(seed, at(1, 15)), 'rest')).toBeNull();
    let cold = 0;
    for (const seed of seeds) {
      const air = airTemp(seed, at(40, 8));
      if (air < 32) { cold++; expect(breathGap(air, 'rest')).not.toBeNull(); }
    }
    expect(cold).toBeGreaterThan(30);
    expect(breathGap(BREATH_BELOW, 'rest')).toBeNull();
    const rest = breathGap(20, 'rest')!, walk = breathGap(20, 'walk')!, work = breathGap(20, 'work')!;
    expect(work).toBeLessThan(walk);
    expect(walk).toBeLessThan(rest);
    expect(rest).toBeGreaterThan(1.5); // about every two seconds standing still
  });

  it('thicker and slower to clear the colder it gets', () => {
    const mild = breathLook(30), bitter = breathLook(-20);
    expect(bitter.alpha).toBeGreaterThan(mild.alpha);
    expect(bitter.size).toBeGreaterThan(mild.size);
    expect(bitter.life).toBeGreaterThan(mild.life);
    expect(bitter.alpha).toBeLessThan(0.9);
  });
});

describe('#67 hoarfrost', () => {
  it('on a clear dawn below about -10 °F, thinning through the late morning, gone just after midday', () => {
    let found = 0;
    for (const seed of seeds) for (let day = 20; day <= 70; day++) {
      const c = dayClimate(seed, day);
      if (c.weather !== 'clear' || c.low > -10 || c.mark === 'cold') continue; // (in deep winter's cold spells it stays: deep-winter-look.test.ts)
      found++;
      const rise = sunTimes(day).rise;
      const dawn = rimeAt(seed, day, rise), late = rimeAt(seed, day, 11.5);
      expect(dawn).toBeGreaterThan(0.6);
      expect(late).toBeLessThan(dawn);
      expect(rimeAt(seed, day, 12.5)).toBeLessThan(dawn * 0.3);
      expect(rimeAt(seed, day, RIME_GONE)).toBe(0);
      expect(rimeAt(seed, day, 15)).toBe(0);
    }
    expect(found).toBeGreaterThan(20);
  });

  it('never after a cloudy, windy or snowy night, nor on a mild one', () => {
    for (const seed of seeds) for (let day = 1; day <= 70; day++) {
      const c = dayClimate(seed, day);
      const r = rimeAt(seed, day, sunTimes(day).rise);
      if ((c.weather !== 'clear' || c.low >= 0) && c.mark !== 'breaks') expect(r).toBe(0);
    }
    // The early fall never has it.
    for (const seed of seeds) for (let day = 1; day <= 15; day++) expect(rimeAt(seed, day, 7)).toBe(0);
  });

  it('the frost tint is no change at none and a pale blue-grey at full', () => {
    expect(rimeTint(0)).toBe(0);
    expect(rimeTint(1)).toBe(0x96a6ba);
    expect(rimeTint(0.5)).toBeLessThan(rimeTint(1));
  });
});

describe('#67 sea smoke', () => {
  it('on some cold dawns before freeze-up, never once the ice is in, never at noon', () => {
    let days = 0;
    for (const seed of seeds) for (let day = 1; day <= 60; day++) {
      const rise = sunTimes(day).rise;
      const v = seaSmoke(seed, day, rise + 0.5);
      if (iceState(day) !== 'open') expect(v).toBe(0);
      if (v > 0) { days++; expect(dayClimate(seed, day).low).toBeLessThan(24); }
      expect(seaSmoke(seed, day, 12.5)).toBe(0);
      expect(seaSmoke(seed, day, 21)).toBe(0);
    }
    expect(days).toBeGreaterThan(40); // a regular sight in the last open-water weeks
  });

  it('none in a gale or rain', () => {
    for (const seed of seeds) for (let day = 1; day <= 21; day++) {
      const w = dayClimate(seed, day).weather;
      if (w === 'wind' || w === 'blizzard' || w === 'rain') expect(seaSmoke(seed, day, sunTimes(day).rise)).toBe(0);
    }
  });
});
