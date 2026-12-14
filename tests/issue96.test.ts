// #96: the colour grade of the season, the hour and the weather, in the one camera ColorMatrix the
// #84 cues use. Looks only.
import { describe, it, expect } from 'vitest';
import { moodOf, moodMatrix, plainMood, NO_MOOD } from '../src/game/mood';
import { gradeMatrix } from '../src/game/condition';
import { darkness, sunTimes } from '../src/sim/climate';

const at = (day: number, hour: number, w: Parameters<typeof moodOf>[2] = 'clear') => moodOf(day, hour, w, darkness(day, hour));
const warmth = (m: ReturnType<typeof moodOf>) => m.r - m.b;

describe('#96 mood grade', () => {
  it('is the #84 cue grade exactly when the moment adds nothing', () => {
    for (const d of [0, 0.3, 1]) for (const g of [0, 0.5, 1]) expect(moodMatrix(NO_MOOD, d, g)).toEqual(gradeMatrix(d, g));
    expect(plainMood(NO_MOOD)).toBe(true);
  });

  it('deep winter noon is colder and thinner than late fall noon; day 20 sits between', () => {
    const fall = at(3, 12.5), mid = at(20, 12.5), deep = at(40, 12.5);
    expect(warmth(deep)).toBeLessThan(warmth(mid)); expect(warmth(mid)).toBeLessThan(warmth(fall));
    expect(deep.sat).toBeLessThan(mid.sat); expect(mid.sat).toBeLessThan(fall.sat);
  });

  it('dawn, golden hour, noon and dusk each look different; golden hour is the warmest', () => {
    const day = 9, { rise, set } = sunTimes(day);
    const looks = [rise - 0.3, set - 0.6, 12.5, set + 0.4].map((h) => at(day, h));
    const keys = new Set(looks.map((m) => JSON.stringify(m)));
    expect(keys.size).toBe(4);
    expect(warmth(looks[1])).toBeGreaterThan(warmth(looks[2]));
    expect(looks[3].sat).toBeLessThan(looks[2].sat); // dusk drains the colour
  });

  it('grey weather flattens the look, and a blizzard nearly takes the colour out', () => {
    const clear = at(15, 12, 'clear'), grey = at(15, 12, 'overcast'), snow = at(15, 12, 'snow'), bliz = at(15, 12, 'blizzard');
    expect(grey.sat).toBeLessThan(clear.sat); expect(grey.con).toBeLessThan(clear.con);
    expect(bliz.sat).toBeLessThan(snow.sat); expect(bliz.con).toBeLessThan(snow.con);
    expect(bliz.sat).toBeLessThan(0.75);
  });

  it('changes in small steps, so the filter is reset only a few dozen times a day', () => {
    const seen = new Set<string>();
    for (let m = 0; m < 1440; m++) seen.add(JSON.stringify(at(25, m / 60)));
    expect(seen.size).toBeLessThan(120);
    // The cold drain still goes on top of any moment.
    const cold = moodMatrix(at(40, 12.5), 1, 0), warm = moodMatrix(at(40, 12.5), 0, 0);
    expect(cold[1]).toBeGreaterThan(warm[1]); // more of green in red: less saturated
  });
});
