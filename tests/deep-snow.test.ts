import { describe, it, expect } from 'vitest';
import { Tile } from '../src/sim/world';
import { crustDays } from '../src/sim/climate';
import { deepSnow, deepAt, packed, roadHome, walkEffort } from '../src/sim/winter';
import * as B from '../src/sim/balance';
import { at, campOn, ground, job, pack, plainDay, when } from './winter-camp';

/** Deep winter, step 2 (owner, Dec 26): from about day 48 the snow is deep, and the paths you keep open are your roads. */
describe('deep snow', () => {
  const g = campOn(51, 12), day = plainDay(g), woods = ground(g, Tile.Forest);
  const shoes = (n: number) => { g.s.inv.snowshoes = n; };
  const pace = (d: number, x = woods.x, y = woods.y) => { when(g, d, 12); at(g, x, y); return g.walkSpeed(); };

  it('comes on season day 48, a week early in a hard winter', () => {
    when(g, B.DEEP_SNOW_DAY - 1, 12); expect(deepSnow(g)).toBe(false);
    when(g, B.DEEP_SNOW_DAY, 12); expect(deepSnow(g)).toBe(true);
    const hard = campOn(B.DEEP_SNOW_DAY - 7, 12, { twist: 'hard' });
    expect(deepSnow(hard)).toBe(true);
    when(hard, B.DEEP_SNOW_DAY - 8, 12); expect(deepSnow(hard)).toBe(false);
  });

  it('is slow and hard going even on snowshoes, and worse without', () => {
    shoes(1); const before = pace(40), on = pace(day), work = walkEffort(g);
    shoes(0); const wade0 = pace(40), wade = pace(day), hard = walkEffort(g);
    expect(on).toBeLessThan(before * 0.8); expect(wade).toBeLessThan(wade0 * 0.8); expect(wade).toBeLessThan(on);
    expect(work).toBeGreaterThan(1.9); expect(hard).toBeGreaterThan(B.TRAIL_BREAK_EFFORT);
  });

  it('leaves a path you have packed, the lake and a crust as easy as ever', () => {
    shoes(1); pace(day); expect(deepAt(g, woods.x, woods.y)).toBe(true);
    pack(g, woods, woods);
    expect(packed(g, woods.x, woods.y)).toBe(true); expect(deepAt(g, woods.x, woods.y)).toBe(false);
    expect(pace(day)).toBeCloseTo(3.2, 5); expect(walkEffort(g)).toBe(1.5);
    g.s.trail = {};
    const lake = ground(g, Tile.Deep, 12);
    expect(deepAt(g, lake.x, lake.y)).toBe(false); expect(pace(day, lake.x, lake.y)).toBeCloseTo(3.2, 5);
    const crust = crustDays(g.s.seed, g.sky).from + 1;
    expect(pace(crust)).toBeCloseTo(3.2, 5); expect(deepSnow(g)).toBe(false);
  });
});

describe('a load through deep snow', () => {
  const g = campOn(51, 12), day = plainDay(g), home = { x: g.tx, y: g.ty }, woods = ground(g, Tile.Forest);
  const haul = (d: number) => { when(g, d, 12); at(g, woods.x, woods.y); return g.haulMinutes('heavy'); };

  it('takes longer than it did, unless you have a packed way home', () => {
    g.s.trail = {};
    const before = haul(40), deep = haul(day);
    expect(roadHome(g)).toBe(false); expect(deep).toBeGreaterThan(before);
    pack(g, home, woods);
    when(g, day, 13); // (the way home is looked at again as time passes)
    expect(roadHome(g)).toBe(true); expect(g.haulMinutes('heavy')).toBe(before);
  });

  it('a gap of a few tiles is no matter, a long one is', () => {
    const t = g.s.trail = {} as Record<number, number>; pack(g, home, woods);
    const keys = Object.keys(t).map(Number), mid = Math.floor(keys.length / 2);
    for (const k of keys.slice(mid, mid + 2)) delete t[k];
    haul(day); expect(roadHome(g)).toBe(true);
    for (const k of keys.slice(mid - 5, mid + 6)) delete t[k];
    when(g, day, 14); expect(roadHome(g)).toBe(false);
  });

  it('nothing changes close to camp', () => {
    g.s.trail = {}; when(g, day, 12); at(g, home.x + 4, home.y);
    expect(g.haulMinutes('heavy')).toBe(0); expect(g.haulMinutes('bulky')).toBe(0);
  });

  it('is said in the log', () => {
    g.s.trail = {}; haul(day);
    const n = g.s.log.length; g.s.carcass = { x: woods.x, y: woods.y, kcal: 20000, kind: 'deer' };
    job(g, 'haul')!.run();
    expect(g.s.log.slice(n).some((e) => /thighs|waist/.test(e.text))).toBe(true);
  });
});
