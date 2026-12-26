import { describe, it, expect } from 'vitest';
import { winterBlocks, winterMark } from '../src/sim/winter-days';
import { wildEventOn } from '../src/sim/wild-days';
import { airTemp, baseHigh, crustDays, crustOn, dayClimate, seasonLead, type Sky } from '../src/sim/climate';
import { hashString } from '../src/sim/rng';

/**
 * Deep winter, step 1 (owner, Dec 25): "the returning light, moonlit nights, cold spells and the thaw".
 * Both games play by these; the days are the same for everyone in a challenge.
 */
const SKIES = ['', 'w', 'h', 'wh'] as const;
const seeds = Array.from({ length: 400 }, (_, i) => hashString('deep' + i));
const fnv = (t: string) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const wildSky = (sky: Sky) => String(sky).includes('w');
/** Every seed and kind of season, with its blocks: [seed, sky, first cold spell, thaw, second cold spell]. */
const winters = SKIES.flatMap((sky) => seeds.map((seed) => ({ seed, sky, lead: seasonLead(sky), blocks: winterBlocks(seed, sky) })));

describe('deep winter: when the cold spells and the thaw fall', () => {
  it('every winter has a cold spell, a thaw and a second cold spell, in that order', () => {
    for (const w of winters) expect(w.blocks.map((b) => b.kind)).toEqual(['cold', 'thaw', 'cold']);
  });

  it('on a standard run they fall in their own weeks, and not on the same days on every map', () => {
    const std = winters.filter((w) => w.sky === '').map((w) => w.blocks);
    for (const [a, thaw, b] of std) {
      expect(a.start).toBeGreaterThanOrEqual(40); expect(a.days).toBe(3); expect(a.start + a.days - 1).toBeLessThanOrEqual(52);
      expect(thaw.start).toBeGreaterThanOrEqual(56); expect(thaw.days).toBe(2); expect(thaw.start + thaw.days - 1).toBeLessThanOrEqual(66);
      expect(b.start).toBeGreaterThanOrEqual(66); expect([4, 5]).toContain(b.days); expect(b.start + b.days - 1).toBeLessThanOrEqual(80);
      // The crust the thaw leaves gets its days before the cold comes back.
      expect(b.start - (thaw.start + thaw.days)).toBeGreaterThanOrEqual(3);
    }
    for (const i of [0, 1, 2]) expect(new Set(std.map((b) => b[i].start)).size).toBeGreaterThanOrEqual(9);
  });

  it('a hard winter has them a week early, like the rest of its season', () => {
    for (const seed of seeds) expect(winterBlocks(seed, 'h')).toEqual(winterBlocks(seed, '').map((b) => ({ ...b, start: b.start - 7 })));
  });

  it('in a wild challenge none falls on or beside one of its own shared events, and none on another', () => {
    for (const { seed, sky, blocks } of winters) {
      for (const [i, b] of blocks.entries()) {
        if (i) expect(b.start - 1).toBeGreaterThan(blocks[i - 1].start + blocks[i - 1].days); // its eve comes after the day the last one ended on
        if (wildSky(sky)) for (let d = b.start - 1; d <= b.start + b.days; d++) expect(wildEventOn(seed, d), `${seed} ${sky} day ${d}`).toBeNull();
      }
      expect(blocks[2].start).toBeLessThan(100);
    }
  });

  it('marks the evening before, each day of it and the day after', () => {
    for (const { seed, sky, blocks } of winters.slice(0, 40)) {
      const marks = (b: { start: number; days: number }) => Array.from({ length: b.days + 2 }, (_, i) => winterMark(seed, b.start - 1 + i, sky));
      expect(marks(blocks[0])).toEqual(['eve', 'cold', 'cold', 'cold', 'breaks']);
      expect(marks(blocks[1])).toEqual(['warming', 'thaw', 'thaw', 'set']);
      expect(marks(blocks[2])).toEqual(['eve', ...Array(blocks[2].days).fill('cold'), 'breaks']);
      expect(winterMark(seed, 20, sky)).toBeUndefined();
    }
  });
});

describe('deep winter: what the weather does on those days', () => {
  it('leaves every day before the first of them as it was', () => {
    const was: Record<string, string> = { '': '570916a5', w: 'ffcdbd78', h: '82c177e8', wh: '4a41564c' };
    for (const sky of SKIES) {
      let t = '';
      for (let i = 0; i < 40; i++) for (let d = 1; d <= 38 - seasonLead(sky); d++) { const c = dayClimate(seeds[i], d, sky); t += `${c.weather}${c.high}/${c.low};`; }
      expect(fnv(t), sky).toBe(was[sky]);
    }
  });

  it('a cold spell is clear and still, and about twelve degrees colder than the season, day and night', () => {
    let sum = 0, n = 0;
    for (const { seed, sky, lead, blocks } of winters) for (const b of [blocks[0], blocks[2]]) {
      expect(dayClimate(seed, b.start - 1, sky).weather).toBe('clear');
      for (let d = b.start; d < b.start + b.days; d++) {
        const c = dayClimate(seed, d, sky);
        expect(c.mark).toBe('cold'); expect(c.weather).toBe('clear');
        const under = baseHigh(d + lead) + 3 - c.high; // an ordinary clear day is 3 above the season
        expect(under).toBeGreaterThan(5); expect(under).toBeLessThan(19);
        expect(c.high - c.low).toBeGreaterThanOrEqual(19);
        sum += under; n++;
      }
    }
    expect(sum / n).toBeGreaterThan(11); expect(sum / n).toBeLessThan(13);
  });

  it('the day it breaks comes in under cloud and milder', () => {
    let sum = 0, n = 0;
    for (const { seed, sky, lead, blocks } of winters) for (const b of [blocks[0], blocks[2]]) {
      const d = b.start + b.days, c = dayClimate(seed, d, sky);
      expect(c.mark).toBe('breaks'); expect(c.weather).toBe('overcast');
      sum += c.high - baseHigh(d + lead); n++;
      expect(c.high).toBeGreaterThan(dayClimate(seed, d - 1, sky).high);
    }
    expect(sum / n).toBeGreaterThan(6);
  });

  it('the thaw is two days above freezing on a warm wind, with a clear evening before it', () => {
    for (const { seed, sky, blocks } of winters) {
      const d = blocks[1].start, [eve, one, two, set] = [d - 1, d, d + 1, d + 2].map((x) => dayClimate(seed, x, sky));
      expect(eve.weather).toBe('clear'); expect(eve.mark).toBe('warming');
      expect([one.weather, two.weather]).toEqual(['wind', 'overcast']);
      for (const c of [one, two]) { expect(c.mark).toBe('thaw'); expect(c.high).toBeGreaterThanOrEqual(35); expect(c.high).toBeLessThanOrEqual(40); expect(c.low).toBeGreaterThanOrEqual(26); }
      expect(set.mark).toBe('set'); expect(set.high).toBeLessThan(20); expect(set.low).toBeLessThan(5);
    }
  });

  it('the wet snow sets into a crust that lasts till the next snowfall, and never less than three days', () => {
    const lasted: number[] = [];
    for (const { seed, sky, blocks } of winters) {
      const { from, to } = crustDays(seed, sky), thawed = blocks[1].start + blocks[1].days;
      expect(from).toBe(thawed);
      expect(to - from).toBeGreaterThanOrEqual(3); expect(to - from).toBeLessThan(60);
      for (let d = from; d < to; d++) expect(['snow', 'blizzard']).not.toContain(dayClimate(seed, d, sky).weather);
      expect(['snow', 'blizzard']).toContain(dayClimate(seed, to, sky).weather);
      expect([from - 1, from, to - 1, to].map((d) => crustOn(seed, d, sky))).toEqual([false, true, true, false]);
      expect(crustOn(seed, 30, sky)).toBe(false);
      lasted.push(to - from);
    }
    expect(lasted.reduce((a, b) => a + b, 0) / lasted.length).toBeLessThan(9);
  });

  it('the air never jumps at midnight, into or out of any of it', () => {
    for (const { seed, sky, blocks } of winters.filter((_, i) => i % 5 === 0)) for (const b of blocks) for (let d = b.start - 1; d <= b.start + b.days + 1; d++) {
      const m = (d - 1) * 1440;
      expect(Math.abs(airTemp(seed, m, sky) - airTemp(seed, m - 1, sky))).toBeLessThan(1);
    }
  });
});
