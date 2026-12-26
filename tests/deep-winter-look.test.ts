import { describe, it, expect } from 'vitest';
import { crustDays, dayClimate, sunTimes, winterNow } from '../src/sim/climate';
import { winterBlocks } from '../src/sim/winter-days';
import { hashString } from '../src/sim/rng';
import { skySigns, signStrength } from '../src/game/weather-look';
import { seasonLine } from '../src/ui/words';

/** Deep winter, step 1 (owner, Dec 25): how you can tell. Words and sky only, the same in both games, and nothing here touches the rules. */
const seeds = Array.from({ length: 60 }, (_, i) => hashString('look' + i));

describe('deep winter in the season line', () => {
  it('names a cold spell, the thaw and the crust while they last, never what is coming, and never with a number', () => {
    for (const seed of seeds.slice(0, 12)) {
      const [a, thaw, b] = winterBlocks(seed), { to } = crustDays(seed), now = (d: number) => winterNow(seed, d);
      for (const s of [a, b]) for (let d = s.start; d < s.start + s.days; d++) expect(now(d)).toBe('cold');
      for (const d of [thaw.start, thaw.start + 1]) expect(now(d)).toBe('thaw');
      for (let d = thaw.start + thaw.days; d < Math.min(to, b.start); d++) expect(now(d)).toBe('crust');
      for (const d of [20, a.start - 1, a.start + a.days, thaw.start - 1, b.start + b.days]) if (d < thaw.start || d >= to) expect(now(d)).toBeUndefined();
    }
    const line = (n?: 'cold' | 'thaw' | 'crust') => seasonLine('Deep winter', 'solid', -20, n);
    expect(line()).toBe('Deep winter · lake frozen');
    expect(line('cold')).toMatch(/^Deep winter · .*cold/); expect(line('thaw')).toMatch(/^Deep winter · .*thaw/); expect(line('crust')).toMatch(/^Deep winter · .*crust/);
    for (const n of ['cold', 'thaw', 'crust'] as const) { expect(line(n)).not.toMatch(/\d/); expect(line(n).length).toBeLessThanOrEqual(34); } // it has to fit beside the clock on a phone
  });
});

describe('the sky the evening before', () => {
  const evening = (day: number) => sunTimes(day).set + 1;

  it('has a ring round the moon before the thaw, as it has before snow', () => {
    for (const seed of seeds) {
      const thaw = winterBlocks(seed)[1], eve = thaw.start - 1, s = skySigns(seed, eve, evening(eve));
      expect(dayClimate(seed, eve).weather).toBe('clear');
      expect(s.halo).toBeCloseTo(signStrength(seed, eve), 5); // a clear evening: as plain as that night's signs are
      expect(skySigns(seed, eve, 12).halo).toBe(0);
    }
  });

  it('goes hard, pale and still before a cold spell: no red sunset, no racing cloud, no ring', () => {
    for (const seed of seeds) for (const b of [winterBlocks(seed)[0], winterBlocks(seed)[2]]) {
      const s = skySigns(seed, b.start - 1, evening(b.start - 1));
      expect(s.dusk).toBeLessThan(1); expect(s.halo).toBe(0); expect(s.race).toBe(0); expect(s.windAhead).toBe(0);
      expect(s.nightA).toBeGreaterThan(0); expect(Math.min(...s.duskCol)).toBeGreaterThan(150); // pale, not red
    }
  });
});
