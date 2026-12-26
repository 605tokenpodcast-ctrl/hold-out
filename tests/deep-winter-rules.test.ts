import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import { daylightHours, sunSunk, sunTimes, dayClimate, darkness } from '../src/sim/climate';
import { longNightHours } from '../src/sim/nights';
import { sunPos } from '../src/game/sun-shadow';
import { moonlight } from '../src/sim/moon';
import * as LOOK from '../src/game/night-sky';
import { brightMoon } from '../src/sim/deep-winter';
import { hashString } from '../src/sim/rng';
import { winterBlocks } from '../src/sim/winter-days';
import { slushAt } from '../src/sim/winter';
import { aurora } from '../src/sim/camera';
import { snareOdds, huntOdds, tracksIn } from '../src/sim/wildlife';
import { Tile } from '../src/sim/world';
import * as B from '../src/sim/balance';
import type { Twist } from '../src/sim/state';

/** Deep winter, step 1 (owner, Dec 25): the light, the moon, the cold spells, the thaw and its crust, in the rules of both games. */
const KIT10 = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
const at = (day: number, hour: number) => START_MINUTE - 8 * 60 + (day - 1) * 1440 + Math.round(hour * 60);
/** A run put down at a day and hour, warm, fed and well, with nothing booked. */
function on(seed: string, day: number, hour: number, o: { kit?: string[]; twist?: Twist } = {}): Game {
  const s = newGame(seed, 0, o.kit ?? KIT10, 'You', undefined, o.twist);
  s.minute = at(day, hour); s.lastDay = day; s.nextCheckinDay = 999; s.checkinAt = 0; s.lastCheckinDay = day;
  const g = new Game(s);
  well(g);
  return g;
}
function well(g: Game) { Object.assign(g.s.survivor, { core: 98.6, hydration: 90, stomach: 2500, fatigue: 5, morale: 60, wetness: 0 }); }
/** Lets the time go by without anything happening to you. */
function pass(g: Game, minutes: number, sleeping = false) {
  g.sleepingNow = sleeping;
  for (let i = 0; i < minutes && !g.s.exit; i++) { if (i % 30 === 0) well(g); g.step(1, sleeping); }
  g.sleepingNow = false;
}
const said = (g: Game, re: RegExp) => g.s.log.filter((e) => re.test(e.text)).length;

describe('the light comes back after midwinter', () => {
  it('the days shorten to midwinter as they always did, then grow, slowly at first', () => {
    for (let d = 1; d <= 35; d++) expect(daylightHours(d)).toBeCloseTo(11 - 5 * (d - 1) / 34, 10);
    expect(daylightHours(60)).toBeCloseTo(7, 1);
    expect(daylightHours(90)).toBeCloseTo(9, 1);
    for (let d = 36; d <= 110; d++) expect(daylightHours(d)).toBeGreaterThan(daylightHours(d - 1));
    expect(daylightHours(45) - 6).toBeLessThan(0.4);
    expect(daylightHours(400)).toBe(12);
  });

  it('the sun climbs again with them, and the long nights weigh less', () => {
    expect([sunSunk(1), sunSunk(35)]).toEqual([0, 1]);
    for (let d = 2; d <= 35; d++) expect(sunSunk(d)).toBeCloseTo((d - 1) / 34, 10); // as the sun has always sunk
    const noon = (d: number) => sunPos(d, 12.5)!.elev * 180 / Math.PI;
    expect(noon(35)).toBeCloseTo(12, 5);
    expect(noon(70)).toBeGreaterThan(16); expect(noon(90)).toBeGreaterThan(noon(70));
    expect(sunSunk(300)).toBe(0);
    expect(longNightHours(90)).toBeLessThan(longNightHours(35) - 2);
  });

  it('midwinter is marked in the log and the journal, and lifts you a little, whatever the season', () => {
    for (const twist of [undefined, 'hard'] as const) {
      const g = on('midwinter', 34, 23.9, { twist });
      const mood = g.s.survivor.morale;
      pass(g, 10);
      expect(g.day).toBe(35);
      expect(said(g, /^Midwinter/)).toBe(1);
      expect(g.s.journal.filter((j) => j.day === 35 && /midwinter/i.test(j.text))).toHaveLength(1);
      expect(g.s.survivor.morale).toBeGreaterThan(mood - 6); // the night's own weight comes off in the same minute
      pass(g, 1440);
      expect(said(g, /^Midwinter/)).toBe(1);
      expect(g.s.log.find((e) => /^Midwinter/.test(e.text))!.text).not.toMatch(/\d/);
    }
  });

  it('later the noon sun reaches your door: once, on a clear day, awake and at home', () => {
    const seed = 'sundoor', g0 = on(seed, 70, 12);
    let day = 70; while (dayClimate(g0.s.seed, day).weather !== 'clear') day++;
    const door = /noon sun/i;
    const home = (g: Game) => { g.s.structures.push({ id: 71, type: 'cabin', x: g.tx, y: g.ty, progress: 999, built: true, fuel: 0, lastCheck: g.s.minute }); g.onStructures?.(); return g; };
    const awake = home(on(seed, day, 12.4)); pass(awake, 20);
    expect(said(awake, door)).toBe(1);
    awake.s.minute += 1440 - 20; pass(awake, 20); expect(said(awake, door)).toBe(1);
    const asleep = home(on(seed, day, 12.4)); pass(asleep, 20, true); expect(said(asleep, door)).toBe(0);
    const away = home(on(seed, day, 12.4)); away.s.structures[0].x += 30; pass(away, 20); expect(said(away, door)).toBe(0);
    let grey = 70; while (dayClimate(g0.s.seed, grey).weather === 'clear') grey++;
    const cloud = home(on(seed, grey, 12.4)); pass(cloud, 20); expect(said(cloud, door)).toBe(0);
    const early = home(on(seed, 36, 12.4)); pass(early, 20); expect(said(early, door)).toBe(0);
  });
});

/** The first day from `from` whose weather is as asked, and whose moon is at every hour from dusk to midnight. */
function night(seed: string, from: number, clear: boolean, moon: (k: number) => boolean): number {
  const n = hashString(seed);
  for (let d = from; d < from + 200; d++) if ((dayClimate(n, d).weather === 'clear') === clear && [18, 20, 22, 23.9].every((h) => moon(moonlight(n, d, h)))) return d;
  throw new Error('no such night');
}
const cabin = (g: Game) => { g.s.structures.push({ id: 72, type: 'cabin', x: g.tx, y: g.ty, progress: 999, built: true, fuel: 0, lastCheck: g.s.minute }); g.onStructures?.(); return g; };

describe('moonlit nights', () => {
  const seed = 'moon-a', bright = night(seed, 36, true, (k) => k > 0.67);
  const thin = night(seed, 36, true, (k) => k < 0.4), cloudy = night(seed, 36, false, (k) => k > 0.67);

  it('the moon in the rules is the one both games draw', () => {
    expect(LOOK.moonlight).toBe(moonlight);
  });

  it('a bright moon over snow under a clear sky is light enough to work outside by', () => {
    expect(brightMoon(on(seed, bright, 22))).toBe(true);
    expect(on(seed, bright, 22).inDark()).toBe(false);
    for (const [why, g] of [['a thin moon', on(seed, thin, 22)], ['cloud', on(seed, cloudy, 22)]] as const) { expect(brightMoon(g), why).toBe(false); expect(g.inDark(), why).toBe(true); }
    // By day it is simply day, and before the snow lies the ground throws nothing back.
    expect(brightMoon(on(seed, bright, 12))).toBe(false);
    const bare = night(seed, 1, true, (k) => k > 0.67);
    if (bare < 19) expect(on(seed, bare, 22).inDark()).toBe(true);
    // Under your roof it is as dark as ever.
    expect(cabin(on(seed, bright, 22)).inDark()).toBe(true);
  });

  it('by it you see about as far as at dusk, no further', () => {
    expect(darkness(bright, 22)).toBe(1);
    expect(on(seed, bright, 22).sightCond().dark).toBe(0.5);
    expect(on(seed, thin, 22).sightCond().dark).toBe(1);
  });

  it('work goes at its daytime pace, and the dark does not press on you', () => {
    const lit = on(seed, bright, 22), dark = on(seed, thin, 22);
    expect(lit.dur(100)).toBeLessThan(dark.dur(100));
    const drain = (g: Game) => { g.s.survivor.morale = 80; for (let i = 0; i < 60; i++) { g.s.survivor.core = 98.6; g.step(1, false); } return 80 - g.s.survivor.morale; };
    expect(drain(dark) - drain(lit)).toBeGreaterThan(0.15);
  });

  it('you notice it once a night, awake and out of doors', () => {
    const line = /moon/i, evening = (g: Game) => { pass(g, 8 * 60); return said(g, line); };
    expect(evening(on(seed, bright, 17))).toBe(1);
    expect(evening(on(seed, thin, 17))).toBe(0);
    expect(evening(cabin(on(seed, bright, 17)))).toBe(0);
    const abed = on(seed, bright, 17); pass(abed, 8 * 60, true); expect(said(abed, line)).toBe(0);
    // Indoors till late, then out: that's when you see it.
    const late = cabin(on(seed, bright, 17)); pass(late, 5 * 60); late.s.structures = []; late.onStructures?.(); pass(late, 60); expect(said(late, line)).toBe(1);
  });

  it('comes on a few nights a month', () => {
    let nights = 0, all = 0;
    for (let i = 0; i < 40; i++) {
      const n = hashString('moons' + i);
      for (let d = 36; d < 96; d++) { all++; if (dayClimate(n, d).weather === 'clear' && [18, 20, 22, 23.9].some((h) => darkness(d, h) > 0.5 && moonlight(n, d, h) >= B.MOON_BRIGHT)) nights++; }
    }
    expect(nights / all * 30).toBeGreaterThan(2); expect(nights / all * 30).toBeLessThan(7);
  });
});

/** Days of one winter: the first day of each cold spell and of the thaw, and an ordinary clear day between. */
function winter(seed: string) {
  const n = hashString(seed), [a, thaw, b] = winterBlocks(n);
  let plain = a.start + a.days + 1; while (dayClimate(n, plain).weather !== 'clear' || dayClimate(n, plain).mark) plain++;
  return { cold: a.start, breaks: a.start + a.days, cold2: b.start, breaks2: b.start + b.days, thaw: thaw.start, set: thaw.start + thaw.days, plain };
}
const fire = (g: Game, fuel = 600) => { const st = { id: 73, type: 'campfire' as const, x: g.tx, y: g.ty, progress: 99, built: true, fuel, lastCheck: g.s.minute }; g.s.structures.push(st); g.onStructures?.(); return st; };
/** Lake tiles, some way out from the start. */
const lake = (g: Game) => { const out: [number, number][] = []; for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) if (g.tileAt(x, y) === Tile.Deep || g.tileAt(x, y) === Tile.Water) out.push([x, y]); return out; };

describe('a cold spell', () => {
  const seed = 'cold-a', w = winter(seed);

  it('says so the evening before and the morning it comes, and the day it breaks: once each, in words', () => {
    for (const [from, eve, dawn, over] of [[w.cold, /sky has gone hard and pale/, /cold came down/, /cold has broken/], [w.cold2, /colour of old ice/, /deep cold is back/, /cold has broken|cold has let go/]] as const) {
      const g = on(seed, from - 1, 12);
      pass(g, 11 * 60); expect(said(g, eve)).toBe(1); expect(said(g, dawn)).toBe(0);
      pass(g, 7 * 1440); expect(said(g, eve)).toBe(1); expect(said(g, dawn)).toBe(1); expect(said(g, over)).toBe(1);
      for (const e of g.s.log) if (eve.test(e.text) || dawn.test(e.text) || over.test(e.text)) expect(e.text).not.toMatch(/\d/);
    }
  });

  it('makes a fire need more feeding, indoors and out', () => {
    const used = (g: Game) => { const f = fire(g), had = f.fuel; pass(g, 60); return had - f.fuel; };
    expect(used(on(seed, w.cold, 12)) / used(on(seed, w.plain, 12))).toBeCloseTo(B.COLD_FUEL, 5);
    expect(used(cabin(on(seed, w.cold, 12))) / used(cabin(on(seed, w.plain, 12)))).toBeCloseTo(B.COLD_FUEL, 5);
    expect(B.COLD_FUEL).toBeGreaterThan(1.1);
  });

  it('bites sooner out of doors', () => {
    const bitten = (day: number, core: number) => { const g = on(seed, day, 9); let n = 0; for (let i = 0; i < 6000; i++) { well(g); g.s.survivor.core = core; g.s.minute = at(day, 9); g.step(1, false); if (g.s.frostbite) { n++; g.s.frostbite = 0; } } return n; };
    expect(bitten(w.plain, 95.6)).toBe(0);
    expect(bitten(w.cold, 95.6)).toBeGreaterThan(2);
    expect(bitten(w.cold, 94)).toBeGreaterThan(bitten(w.plain, 94) * 1.5);
    expect(bitten(w.cold, 97)).toBe(0);
  });

  it('freezes the slush on the lake solid while it lasts', () => {
    const g = on(seed, w.plain, 12), tiles = lake(g), wet = (day: number) => { g.s.minute = at(day, 12); return tiles.filter(([x, y]) => slushAt(g, x, y)).length; };
    expect(wet(w.plain)).toBeGreaterThan(10);
    expect([wet(w.cold), wet(w.cold + 1), wet(w.cold2)]).toEqual([0, 0, 0]);
    expect(wet(w.breaks)).toBe(wet(w.plain));
  });

  it('gives the northern lights more chances', () => {
    const g = on(seed, w.plain, 22), lights = (mark: 'cold' | undefined) => {
      let seen = 0, all = 0;
      for (let i = 0; i < 260; i++) { g.s.seed = hashString('lights' + i); for (let d = 38; d < 84; d++) { const c = dayClimate(g.s.seed, d); if (c.weather !== 'clear' || c.mark !== mark) continue; g.s.minute = at(d, 22); g.s.luck = {}; all++; if (aurora(g)) seen++; } }
      return seen / all;
    };
    expect(lights('cold') / lights(undefined)).toBeGreaterThan(1.6);
  });

  it('and the day it breaks, for that one day, the animals are on the move', () => {
    const g = on(seed, w.breaks, 12, { kit: ['bow', ...KIT10.slice(0, 9)] }), snare = { id: 74, type: 'snare' as const, x: g.tx, y: g.ty, progress: 99, built: true, fuel: 0, lastCheck: 0 };
    const chunks = Math.ceil(g.world.w / 4) * Math.ceil(g.world.h / 4), count = (day: number) => { let n = 0; for (let c = 0; c < chunks; c++) if (tracksIn(g, c, day)) n++; return n; };
    const today = { snare: snareOdds(g, snare), hunt: huntOdds(g).small, tracks: count(w.breaks) };
    // (Two days on: the same hour under the same kind of light, with no mark on the day. Cloud and clear air hunt alike.)
    let d = w.breaks + 1; while (!['overcast', 'clear'].includes(dayClimate(g.s.seed, d).weather) || dayClimate(g.s.seed, d).mark) d++;
    g.s.minute = at(d, 12);
    expect(today.snare / snareOdds(g, snare)).toBeCloseTo(B.MOVING_FOOD, 2);
    expect(today.hunt / huntOdds(g).small).toBeCloseTo(B.MOVING_FOOD, 2);
    expect(today.tracks / count(d)).toBeGreaterThan(1.5);
  });
});
