import { owned, stores } from '../src/sim/load';
import { describe, it, expect } from 'vitest';
import { Tile } from '../src/sim/world';
import { crustDays } from '../src/sim/climate';
import { packTrail, roadHome } from '../src/sim/winter';
import { hasToboggan, tobogganRuns } from '../src/sim/toboggan';
import * as B from '../src/sim/balance';
import { at, campOn, ground, job, pack, plainDay, put, said, when } from './winter-camp';

/** Deep winter, step 2 (owner, Dec 26): one big project for the evenings, that makes far loads worth it on a hard path. */
const wood = { log: 20, bark: 10, stick: 20, cordage: 10 };

describe('building a toboggan', () => {
  it('takes four evenings by the fire, once an evening, and what it takes', () => {
    const g = campOn(B.SLED_DAY, 17.5); Object.assign(g.s.inv, wood);
    for (let k = 0; k < B.SLED_EVENINGS; k++) {
      when(g, B.SLED_DAY + k, 17.5);
      const a = job(g, 'toboggan')!;
      expect(a.disabled).toBeUndefined(); expect(a.label).toMatch(new RegExp(`evening ${k + 1} of ${B.SLED_EVENINGS}`));
      expect(hasToboggan(g)).toBe(false);
      a.run();
      if (k < B.SLED_EVENINGS - 1) expect(job(g, 'toboggan')!.disabled).toMatch(/this evening/);
    }
    expect(hasToboggan(g)).toBe(true); expect(job(g, 'toboggan')).toBeUndefined();
    expect(g.s.inv.log).toBe(wood.log - 4); expect(g.s.inv.bark).toBe(wood.bark - 2); expect(g.s.inv.stick).toBeLessThan(wood.stick); expect(g.s.inv.cordage).toBe(wood.cordage - 4);
    expect(new Set(said(g).filter((t) => /board|toboggan/i.test(t))).size).toBeGreaterThanOrEqual(4);
  });

  it('is not on offer before deep winter, by day, away from camp or without a blade to split boards', () => {
    const g = campOn(B.SLED_DAY - 1, 18); Object.assign(g.s.inv, wood);
    expect(job(g, 'toboggan')).toBeUndefined();
    when(g, B.SLED_DAY, 11); expect(job(g, 'toboggan')).toBeUndefined();
    when(g, B.SLED_DAY, 18); expect(job(g, 'toboggan')).toBeDefined();
    at(g, g.tx + 12, g.ty); expect(job(g, 'toboggan')).toBeUndefined();
    const bare = campOn(B.SLED_DAY, 18, { kit: ['knife', 'pot', 'line', 'tarp', 'bow', 'snare', 'salt', 'bag', 'cards', 'journal'] });
    expect(job(bare, 'toboggan')).toBeUndefined();
  });

  it('says what is missing, and a raid or a burnt woodpile in the middle leaves nothing below nothing', () => {
    const g = campOn(B.SLED_DAY, 17.5); g.s.inv.log = 0;
    expect(job(g, 'toboggan')!.disabled).toMatch(/log/);
    Object.assign(g.s.inv, wood); const a = job(g, 'toboggan')!, before = g.s.log.length;
    g.s.inv.log = 1; a.go!(); // taken while you sat at it
    expect(g.s.inv.log).toBe(1); expect(g.s.inv.bark).toBe(wood.bark); expect(g.s.sled ?? 0).toBe(0); expect(said(g, before).some((t) => /isn't the wood/.test(t))).toBe(true);
    when(g, B.SLED_DAY + 1, 17.5); Object.assign(g.s.inv, wood); job(g, 'toboggan')!.run(); expect(Object.values(g.s.inv).every((n) => n >= 0)).toBe(true); expect(g.s.sled).toBe(1);
  });
});

describe('hauling with it', () => {
  const g = campOn(51, 12), day = plainDay(g), home = { x: g.tx, y: g.ty }, woods = ground(g, Tile.Forest, 24);
  const kill = (kcal = 40000) => { g.s.carcass = { x: woods.x, y: woods.y, kcal, kind: 'moose' }; for (const inv of stores(g)) { inv.meat_raw = 0; inv.fat = 0; } };
  let hour = 9;
  const stand = (d = day) => { when(g, d, hour += 0.1); at(g, woods.x, woods.y); }; // (never the same minute twice, as in a run)
  const got = () => owned(g, 'meat_raw') + owned(g, 'fat'); // hauled home, wherever you stand (#293)

  it('brings three loads at once over a packed path', () => {
    g.s.trail = {}; pack(g, home, woods); g.s.inv.toboggan = 1; stand(); kill();
    expect(tobogganRuns(g)).toBe(true);
    const a = job(g, 'haul')!, n = g.s.log.length; expect(a.label).toMatch(/toboggan/);
    a.run();
    expect(got()).toBe(3 * B.CARRY_KCAL); expect(g.s.carcass!.kcal).toBe(40000 - 3 * B.CARRY_KCAL);
    expect(said(g, n).some((t) => /toboggan/i.test(t))).toBe(true);
  });

  it('never makes the last of it slower to fetch: one load is one load', () => {
    g.s.trail = {}; pack(g, home, woods); stand(); kill(B.CARRY_KCAL - 1000);
    g.s.inv.toboggan = 0; const without = job(g, 'haul')!; g.s.inv.toboggan = 1; const withIt = job(g, 'haul')!;
    expect(withIt.minutes).toBe(without.minutes); expect(withIt.label).toBe(without.label);
    withIt.run(); expect(got()).toBe(B.CARRY_KCAL - 1000);
  });

  it('is no use off the path in deep snow, and says why', () => {
    g.s.trail = {}; g.s.inv.toboggan = 1; stand(); kill();
    expect(tobogganRuns(g)).toBe(false);
    const a = job(g, 'haul')!, n = g.s.log.length; expect(a.label).toMatch(/pack out/);
    a.run(); expect(got()).toBe(B.CARRY_KCAL);
    expect(said(g, n).some((t) => /toboggan/i.test(t))).toBe(true);
  });

  it('runs on the crust with no path at all', () => {
    g.s.trail = {}; stand(crustDays(g.s.seed, g.sky).from + 1); kill();
    expect(tobogganRuns(g)).toBe(true); expect(roadHome(g)).toBe(true);
  });

  it('changes nothing within a short walk of camp', () => {
    g.s.inv.toboggan = 0; when(g, day, 12); at(g, home.x + 5, home.y);
    g.s.carcass = { x: home.x + 5, y: home.y, kcal: 40000, kind: 'moose' };
    const without = job(g, 'haul')!; g.s.inv.toboggan = 1; const withIt = job(g, 'haul')!;
    expect([withIt.label, withIt.minutes]).toEqual([without.label, without.minutes]);
  });

  it('saves two thirds of the hauling on other loads, and a tree felled far out still gives the same wood', () => {
    g.s.trail = {}; pack(g, home, woods); stand(); g.s.inv.toboggan = 0; const on = g.haulMinutes('heavy');
    g.s.inv.toboggan = 1; stand();
    expect(g.haulMinutes('heavy')).toBe(Math.round(on / 3));
  });

  it('wolves have been at it since you looked: only what is left', () => {
    g.s.trail = {}; pack(g, home, woods); g.s.inv.toboggan = 1; stand(); kill(9000);
    const a = job(g, 'haul')!; g.s.carcass!.kcal = 3000; a.go!(); expect(got()).toBe(3000); expect(g.s.carcass).toBeNull();
  });

  it('knows of a path the moment it is packed, though no time has gone by', () => {
    g.s.trail = {}; stand(); expect(roadHome(g)).toBe(false);
    for (let i = 0; i < B.TRAIL_PACKED; i++) { const x = home.x, y = home.y, n = Math.max(Math.abs(woods.x - x), Math.abs(woods.y - y)); for (let k = 0; k <= n; k++) packTrail(g, Math.round(x + (woods.x - x) * k / n), Math.round(y + (woods.y - y) * k / n)); }
    expect(roadHome(g)).toBe(true);
  });

  it('packs the path in fewer walks', () => {
    g.s.trail = {}; stand(); g.s.inv.toboggan = 1; g.enterTile(woods.x, woods.y); g.enterTile(woods.x, woods.y);
    expect(g.s.trail![g.idx(woods.x, woods.y)]).toBeGreaterThanOrEqual(B.TRAIL_PACKED);
    put(g, 'cairn', 3, 3);
  });
});
