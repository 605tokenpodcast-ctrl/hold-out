import { describe, it, expect } from 'vitest';
import { crustDays, dayClimate, sunTimes, winterNow } from '../src/sim/climate';
import { winterBlocks } from '../src/sim/winter-days';
import { hashString } from '../src/sim/rng';
import { skySigns, signStrength } from '../src/game/weather-look';
import { seasonLine } from '../src/ui/words';
import { glazeNow, hardSky, meltNow, shedNow } from '../src/game/winter-look';
import { rimeAt } from '../src/game/cold-look';
import { plumeFor } from '../src/game/plume';
import { fireLook } from '../src/game/fire-look';
import { moodOf } from '../src/game/mood';
import { FillClock, packTrail, printAlpha, unpackTrail } from '../src/game/trail';
import { structKey } from '../src/game/struct-look';
import { ambienceMix } from '../src/ui/ambience';
import { STEP, surfaceAt, wolvesIn } from '../src/ui/sound-mix';
import { Tile } from '../src/sim/world';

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

/** The same, hour by hour, 0..1 each: the look and the sound of both games go by these. */
describe('how the days of deep winter look', () => {
  const each = (f: (seed: number, a: ReturnType<typeof winterBlocks>[number], thaw: ReturnType<typeof winterBlocks>[number], b: ReturnType<typeof winterBlocks>[number], to: number) => void) => {
    for (const seed of seeds.slice(0, 20)) { const [a, thaw, b] = winterBlocks(seed); f(seed, a, thaw, b, crustDays(seed).to); }
  };
  const all = [hardSky, meltNow, glazeNow, shedNow];

  it('nothing shows before the first of them, and none of it ever jumps from one hour to the next', () => {
    for (const seed of seeds.slice(0, 20)) {
      const [a, , b] = winterBlocks(seed);
      for (let d = 1; d < a.start - 1; d++) for (const f of all) expect(f(seed, d, 12)).toBe(0);
      for (const f of all) {
        let was = f(seed, a.start - 1, 0);
        for (let h = 0.25; h < (b.start + b.days + 3 - a.start) * 24; h += 0.25) {
          const now = f(seed, a.start - 1 + Math.floor(h / 24), h % 24);
          expect(now).toBeGreaterThanOrEqual(0); expect(now).toBeLessThanOrEqual(1);
          expect(Math.abs(now - was), `${f.name} hour ${h}`).toBeLessThan(0.2); was = now;
        }
      }
    }
  });
  it('a cold spell has its hard sky from the evening before till the morning it breaks', () => each((seed, a) => {
    expect(hardSky(seed, a.start - 1, 11)).toBe(0); expect(hardSky(seed, a.start - 1, 22)).toBeGreaterThan(0.9);
    for (let d = a.start; d < a.start + a.days; d++) expect(hardSky(seed, d, 12)).toBe(1);
    expect(hardSky(seed, a.start + a.days, 11)).toBe(0);
  }));
  it('the thaw drips by day, takes the snow off the boughs, and leaves a glaze that lasts till snow falls', () => each((seed, _a, thaw, b, to) => {
    expect(meltNow(seed, thaw.start, 13)).toBe(1); expect(meltNow(seed, thaw.start + 1, 13)).toBe(1); expect(meltNow(seed, thaw.start + 2, 13)).toBe(0);
    expect(shedNow(seed, thaw.start, 1)).toBeLessThan(0.1); expect(shedNow(seed, thaw.start + 2, 12)).toBe(1);
    expect(glazeNow(seed, thaw.start + 1, 12)).toBe(0); expect(glazeNow(seed, thaw.start + 2, 12)).toBe(1); expect(glazeNow(seed, to, 20)).toBe(0);
    expect(shedNow(seed, to + 1, 12)).toBe(0);
    if (to < b.start) expect(glazeNow(seed, to - 1, 12)).toBe(1);
  }));

  it('frost stays on the trees all through a cold spell: that sun has no warmth in it', () => each((seed, a) => {
    for (let d = a.start; d < a.start + a.days; d++) expect(rimeAt(seed, d, 15)).toBeGreaterThan(0.6);
    expect(rimeAt(seed, a.start + a.days, 15)).toBe(0); // and it goes the morning the cold breaks, not all at once
    expect(rimeAt(seed, a.start + a.days, 4)).toBeGreaterThan(0.2);
  }));

  it('smoke stands straight up in it, and higher', () => {
    const look = fireLook(300, 0), usual = plumeFor(look, true, 'clear', 0), still = plumeFor(look, true, 'clear', 0, 1);
    expect(Math.abs(still.lean)).toBeLessThan(Math.abs(usual.lean) / 3); expect(still.high).toBeGreaterThan(usual.high);
    expect(plumeFor(look, true, 'clear', 0, 0)).toEqual(usual);
  });

  it('the colours go thin and hard in the cold and grey in the thaw, and are untouched otherwise', () => {
    const usual = moodOf(45, 12, 'clear', 0, 0, 45), hard = moodOf(45, 12, 'clear', 0, 0, 45, { hard: 1 }), melt = moodOf(45, 12, 'overcast', 0, 0, 45, { melt: 1 });
    expect(hard.sat).toBeLessThan(usual.sat); expect(hard.b / hard.r).toBeGreaterThan(usual.b / usual.r); expect(hard.con).toBeGreaterThan(usual.con);
    expect(melt.sat).toBeLessThan(moodOf(45, 12, 'overcast', 0, 0, 45).sat);
    expect(moodOf(45, 12, 'clear', 0, 0, 45, { hard: 0, melt: 0 })).toEqual(usual);
  });

  it('on the crust your boots hardly mark, and those prints are kept as they were', () => {
    const clock = new FillClock(seeds[0]), p = { x: 10, y: 10, ang: 0, minute: 60 * 1440, soft: false };
    expect(printAlpha(clock, { ...p, crust: true }, p.minute)).toBeLessThan(printAlpha(clock, p, p.minute) / 2);
    const pts = [{ ...p, crust: true }, { ...p, shoe: true }, p];
    expect(unpackTrail('r', packTrail('r', pts))).toEqual(pts);
  });

  it('a snow shelter the thaw has got at looks sunk till it is mended, with its air hole or without', () => {
    const st = (o: object) => ({ id: 1, type: 'quinzhee' as const, x: 0, y: 0, progress: 99, built: true, fuel: 0, lastCheck: 0, ...o });
    expect(structKey(st({ wear: 0 }), 1, false)).toBe('quinzhee'); expect(structKey(st({ wear: 40 }), 1, false)).toBe('quinzhee_sag');
    expect(structKey(st({ wear: 80, vented: true }), 1, false)).toBe('quinzhee_vent_sag');
  });
});

describe('how deep winter sounds', () => {
  const at = { day: 58, hour: 12, dark: 0, place: 'forest' as const, weather: 'overcast' as const, air: 25, frozen: true, hushed: false, golden: false };

  it('the woods drip in the thaw, and are quiet of it otherwise', () => {
    expect(ambienceMix(at).drip).toBeUndefined();
    expect(ambienceMix({ ...at, air: 37, melt: 1 }).drip).toBeGreaterThan(2);
    expect(ambienceMix({ ...at, place: 'ice', air: 37, melt: 1 }).drip).toBeUndefined();
  });
  it('trees crack the evening before a cold spell and all through it, however cold it has got yet', () => {
    expect(ambienceMix({ ...at, weather: 'clear', air: -8 }).pop ?? 0).toBeLessThan(0.1);
    expect(ambienceMix({ ...at, weather: 'clear', air: -8, hard: 1 }).pop).toBeGreaterThan(1);
  });
  it('the crust crunches underfoot, on land and out on the snow of the lake, whatever the air', () => {
    for (const air of [-20, 5, 28]) { expect(surfaceAt(Tile.Forest, 1, 'solid', air, true)).toBe('crust'); expect(surfaceAt(Tile.Deep, 1, 'solid', air, true)).toBe('crust'); }
    expect(surfaceAt(Tile.Forest, 1, 'solid', -20)).toBe('squeak');
    expect(STEP.crust.gain).toBeGreaterThan(STEP.snow.gain); // it's loud: the hunt says so too
  });
});

describe('the wolves you hear', () => {
  it('answer lines about wolves, and not the morning the snow bears them', () => {
    for (const t of ['Wolves are working over the carcass.', 'A wolf howls across the lake, and is answered.']) expect(wolvesIn(t)).toBe(true);
    expect(wolvesIn('The cold came back in the night, and the wet snow has frozen into a crust that carries your weight. You can walk anywhere. So can the wolves.')).toBe(false);
    expect(wolvesIn('Caught a 1.5 lb trout!')).toBe(false);
  });
});
