// #59: tonight's sky hints at tomorrow's weather (never in words, never wrong), and the weather
// fades across midnight instead of flipping. Looks and sound only.
import { describe, it, expect } from 'vitest';
import { dayClimate, sunTimes, type Weather } from '../src/sim/climate';
import { weatherBlend, skySigns, signStrength, signRamp, SKY_SEEN } from '../src/game/weather-look';
import { weatherMix, blendMix, windAhead, type Where } from '../src/ui/sound-mix';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i * 7919);
const DAYS = Array.from({ length: 70 }, (_, i) => i + 1);
const dusk = (day: number) => sunTimes(day).set - 0.3;
const wx = (seed: number, day: number): Weather => dayClimate(seed, day).weather;

describe('#59 reading tomorrow in tonight\'s sky', () => {
  it('a blizzard is foretold by a halo and a veil the evening before; a clear day by a red sunset', () => {
    let bliz = 0, clear = 0;
    for (const seed of SEEDS) for (const day of DAYS) {
      if (wx(seed, day) !== 'clear') continue; // a sky you can see
      const s = skySigns(seed, day, dusk(day));
      const next = wx(seed, day + 1);
      if (next === 'blizzard') {
        bliz++;
        expect(s.halo).toBeGreaterThan(0.25);
        expect(s.tintA).toBeGreaterThan(0.1);
        expect(s.dusk).toBeLessThan(1); // the sunset glow is muted by the veil
      }
      if (next === 'clear' && dayClimate(seed, day).mark !== 'eve') { // (the evening before a cold spell goes pale instead)
        clear++;
        expect(s.dusk).toBeGreaterThan(1.1);
        expect(s.duskCol[1]).toBeLessThan(140); // redder than the ordinary dusk (255,168,120)
        expect(s.halo).toBe(0);
      }
    }
    expect(bliz).toBeGreaterThan(5);
    expect(clear).toBeGreaterThan(50);
  });

  it('signs never contradict tomorrow', () => {
    for (const seed of SEEDS) for (const day of DAYS) {
      const s = skySigns(seed, day, dusk(day));
      const next = wx(seed, day + 1);
      const snowy = next === 'snow' || next === 'blizzard';
      if (s.halo > 0) expect(snowy || dayClimate(seed, day + 1).mark === 'thaw').toBe(true); // or the winter's one thaw
      if (s.race > 0) expect(['wind', 'blizzard', 'rain']).toContain(next);
      if (s.dusk > 1) expect(['clear', 'wind']).toContain(next);
      if (s.windAhead > 0) expect(['wind', 'blizzard', 'snow', 'rain']).toContain(next);
      if (snowy && s.k > 0) expect(s.halo).toBeGreaterThan(0);
    }
  });

  it('racing cloud shadows mean wind, most of all', () => {
    const at = (next: Weather) => {
      for (const seed of SEEDS) for (const day of DAYS) {
        if (wx(seed, day) === 'clear' && wx(seed, day + 1) === next) return skySigns(seed, day, dusk(day)).race / signStrength(seed, day);
      }
      return -1;
    };
    expect(at('wind')).toBeGreaterThan(at('blizzard'));
    expect(at('blizzard')).toBeGreaterThan(at('rain'));
    expect(at('clear')).toBe(0);
  });

  it('only in the evening: nothing at noon, in from two hours before sunset, gone as the weather turns at midnight', () => {
    for (const day of [3, 20, 45]) {
      const { set } = sunTimes(day);
      expect(signRamp(day, 12)).toBe(0);
      expect(signRamp(day, set - 2.1)).toBe(0);
      expect(signRamp(day, set - 0.4)).toBe(1);
      expect(signRamp(day, 22.5)).toBe(1);
      expect(signRamp(day, 23.5)).toBeCloseTo(0.5);
      expect(signRamp(day, 0.5)).toBe(0);
    }
  });

  it('usually readable: most nights the signs are plain, some nights faint, never missing', () => {
    let plain = 0, n = 0;
    for (const seed of SEEDS) for (const day of DAYS) {
      const k = signStrength(seed, day);
      expect(k).toBeGreaterThanOrEqual(0.3);
      expect(k).toBeLessThanOrEqual(1);
      n++; if (k >= 0.6) plain++;
    }
    expect(plain / n).toBeGreaterThan(0.75);
    expect(plain / n).toBeLessThan(0.95);
    // A storm today hides most of the sky.
    expect(SKY_SEEN.blizzard).toBeLessThan(SKY_SEEN.overcast);
    expect(SKY_SEEN.overcast).toBeLessThan(SKY_SEEN.clear);
  });

  it('the same night always shows the same signs', () => {
    expect(skySigns(SEEDS[3], 17, 18.5)).toEqual(skySigns(SEEDS[3], 17, 18.5));
  });
});

describe('#59 no jump at midnight', () => {
  // Share of a day's weather on screen at a minute (day counted from minute 0 = day 1, 00:00).
  const shareOf = (seed: number, minute: number, target: number) => {
    const day = Math.floor(minute / 1440) + 1, hour = (minute % 1440) / 60;
    const b = weatherBlend(seed, day, hour);
    const dayA = hour >= 23 ? day : hour < 1 && day > 1 ? day - 1 : day;
    const dayB = hour >= 23 ? day + 1 : day;
    return (dayA === target ? 1 - b.t : 0) + (dayB === target ? b.t : 0);
  };

  it('the next day\'s weather comes in over 23:00-01:00, a little each minute', () => {
    const seed = SEEDS[0];
    for (const N of [5, 30]) {
      // The old code flipped from 0 to 1 in one minute; now no minute moves it more than ~1/120.
      let prev = shareOf(seed, (N - 1) * 1440 + 22 * 60, N + 1);
      expect(prev).toBe(0);
      for (let m = (N - 1) * 1440 + 22 * 60 + 1; m <= N * 1440 + 2 * 60; m++) {
        const s = shareOf(seed, m, N + 1);
        expect(Math.abs(s - prev)).toBeLessThanOrEqual(1 / 120 + 1e-9);
        prev = s;
      }
      expect(prev).toBe(1);
    }
  });

  it('half and half at midnight, from both sides', () => {
    const seed = SEEDS[1];
    const before = weatherBlend(seed, 9, 23.9999), after = weatherBlend(seed, 10, 0);
    expect(before.a).toBe(wx(seed, 9)); expect(before.b).toBe(wx(seed, 10));
    expect(after.a).toBe(wx(seed, 9)); expect(after.b).toBe(wx(seed, 10));
    expect(before.t).toBeCloseTo(0.5, 3); expect(after.t).toBeCloseTo(0.5, 3);
    expect(weatherBlend(seed, 10, 12)).toEqual({ a: wx(seed, 10), b: wx(seed, 10), t: 1 });
  });

  it('the sound fades across midnight too, and the wind only rises ahead of a windy day', () => {
    const at: Where = { playing: true, sheltered: false, inside: false, open: 0.5 };
    const calm = weatherMix('clear', at), wind = weatherMix('wind', at), rain = weatherMix('rain', at);
    expect(blendMix(calm, rain, 0)).toEqual(calm);
    expect(blendMix(calm, rain, 1)).toEqual(rain);
    expect(blendMix(calm, rain, 0.5).rain).toBeCloseTo(rain.rain / 2);
    expect(windAhead(calm, wind, 0.6).wind).toBeGreaterThan(calm.wind);
    expect(windAhead(calm, wind, 0.6).wind).toBeLessThan(wind.wind);
    expect(windAhead(wind, calm, 0.6)).toEqual(wind);
    expect(windAhead(calm, wind, 0)).toEqual(calm);
  });
});
