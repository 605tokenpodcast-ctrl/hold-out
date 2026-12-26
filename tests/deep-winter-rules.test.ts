import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import { crustDays, daylightHours, sunSunk, sunTimes, dayClimate, darkness } from '../src/sim/climate';
import { longNightHours } from '../src/sim/nights';
import { sunPos } from '../src/game/sun-shadow';
import { moonlight } from '../src/sim/moon';
import * as LOOK from '../src/game/night-sky';
import { brightMoon } from '../src/sim/deep-winter';
import { hashString } from '../src/sim/rng';
import { winterBlocks } from '../src/sim/winter-days';
import { aurora } from '../src/sim/camera';
import { slushAt, walkEffort } from '../src/sim/winter';
import { raiderNight } from '../src/sim/raiders';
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

  it('is no light to shoot by: a hunt has night\'s odds, and says what light there is', () => {
    const g = on(seed, bright, 22), dark = on(seed, thin, 22);
    expect(huntOdds(g, 'bow').light).toBe('only the moon to aim by'); expect(huntOdds(dark, 'bow').light).toBe('too dark');
    expect(huntOdds(g, 'bow').small).toBeCloseTo(huntOdds(dark, 'bow').small, 5);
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

  it('and that day is never called bitterly or brutally cold in the same breath as the cold breaking', () => {
    for (let i = 0; i < 12; i++) {
      const w = winter('breaks' + i);
      for (const day of [w.breaks, w.breaks2].filter(Boolean) as number[]) {
        const g = on('breaks' + i, day - 1, 23.9); pass(g, 20);
        const line = g.s.log.map((e) => e.text).find((t) => t.startsWith(`Day ${day}.`))!;
        expect(line).toMatch(/milder than it has been/); expect(line).not.toMatch(/cold/);
      }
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

const quinzhee = (g: Game) => { const st = { id: 75, type: 'quinzhee' as const, x: g.tx, y: g.ty, progress: 999, built: true, fuel: 0, lastCheck: g.s.minute, vented: true, wear: 0 }; g.s.structures.push(st); g.onStructures?.(); return st; };
/** Your clothes after so many minutes of it, begun dry (or as wet as said). */
const soaked = (g: Game, minutes: number, wet = 0, sleeping = false) => { g.s.survivor.wetness = wet; for (let i = 0; i < minutes; i++) { g.s.survivor.core = 98.6; g.step(1, sleeping); } return g.s.survivor.wetness; };

describe('the thaw', () => {
  const seed = 'thaw-a', w = winter(seed);

  it('gives a sign the evening before, a ring round the moon if there is one, and says when it comes', () => {
    const eves = new Set<string>();
    for (let i = 0; i < 14; i++) {
      const at0 = winter('thaw' + i).thaw - 1, g = on('thaw' + i, at0, 12);
      pass(g, 11 * 60);
      const eve = g.s.log.filter((e) => /air has gone soft/.test(e.text)); expect(eve).toHaveLength(1);
      const up = moonlight(g.s.seed, at0, sunTimes(at0).set + 1) > 0.15;
      expect(/moon/.test(eve[0].text)).toBe(up); eves.add(eve[0].text);
      if (i > 2) continue;
      pass(g, 4 * 1440);
      expect(said(g, /air has gone soft/)).toBe(1); expect(said(g, /running off every branch/)).toBe(1);
      for (const e of g.s.log) if (/gone soft|every branch/.test(e.text)) expect(e.text).not.toMatch(/\d/);
    }
    expect(eves.size).toBe(2);
  });

  it('wets you out of doors, unless you have a fire or a roof', () => {
    expect(soaked(on(seed, w.thaw, 11), 120)).toBeCloseTo(120 * B.THAW_WET, 5);
    const byFire = on(seed, w.thaw, 11); fire(byFire); expect(soaked(byFire, 60, 50)).toBeLessThan(20);
    expect(soaked(cabin(on(seed, w.thaw, 11)), 120, 50)).toBeLessThan(45);
    expect(soaked(on(seed, w.thaw - 1, 11), 120)).toBe(0);
    // The cold is back by the last night of it: nothing drips any more.
    expect(soaked(on(seed, w.set - 1, 22), 60, 10)).toBeLessThan(10);
  });

  it('spreads the slush on the lake', () => {
    const g = on(seed, w.plain, 12), tiles = lake(g), wet = (day: number) => { g.s.minute = at(day, 12); return tiles.filter(([x, y]) => slushAt(g, x, y)); };
    const usual = wet(w.plain), thaw = wet(w.thaw);
    expect(thaw.length / usual.length).toBeGreaterThan(3);
    // It spreads from the patches you know.
    const now = new Set(thaw.map(String)); for (const t of usual) expect(now.has(String(t))).toBe(true);
    expect(wet(w.set + crustDays(g.s.seed).to - crustDays(g.s.seed).from)).toEqual(usual);
  });

  it('spoils fresh fish and meat, as days above freezing always have', () => {
    const left = (day: number) => { const g = on(seed, day - 1, 23.9); g.s.inv.fish_raw = 1000; pass(g, 10); return g.s.inv.fish_raw; };
    expect(left(w.thaw)).toBe(800); expect(left(w.thaw + 1)).toBe(800); expect(left(w.thaw - 1)).toBe(1000); expect(left(w.set)).toBe(1000);
  });

  it('makes a snow shelter sag and drip, and it is colder till you mend it with fresh snow', () => {
    const g = on(seed, w.thaw, 11), st = quinzhee(g), mend = () => g.structureActions(st).find((a) => a.id === 'upkeep');
    expect(mend()).toBeUndefined();
    expect(soaked(g, 120, 0, true)).toBeCloseTo(120 * B.THAW_DRIP_IN, 5); // on your bedding
    pass(g, 14 * 60); expect(st.wear).toBe(B.THAW_SAG);
    expect(said(g, /roof of the quinzhee has sagged/)).toBe(1);
    g.s.minute = at(w.thaw + 1, 13); expect(mend()!.disabled).toMatch(/too wet/);
    pass(g, 1440); expect(st.wear).toBe(2 * B.THAW_SAG); expect(said(g, /roof of the quinzhee has sagged/)).toBe(1);
    g.s.minute = at(w.set, 12);
    const cold = g.shelterWarmth(st); expect(mend()!.disabled).toBeUndefined(); expect(mend()!.label).not.toMatch(/\d/);
    g.perform('upkeep', mend()!.label);
    expect(st.wear).toBe(0); expect(g.shelterWarmth(st)).toBeGreaterThan(cold * 1.3); expect(mend()).toBeUndefined();
    // Any other winter day leaves it alone, and so does a thaw with nobody's quinzhee standing.
    const dry = on(seed, w.plain, 12), other = quinzhee(dry); pass(dry, 1440); expect(other.wear).toBe(0);
  });
});

describe('snow work in the thaw', () => {
  const seed = 'thaw-a', w = winter(seed);
  it('waits till the thaw is over: heaped on a cold evening of it, the roof would only sag again by morning', () => {
    const g = on(seed, w.thaw, 11), st = quinzhee(g), mend = () => g.structureActions(st).find((a) => a.id === 'upkeep'); pass(g, 14 * 60);
    for (const [day, hour] of [[w.thaw + 1, 1], [w.thaw + 1, 19], [w.thaw + 1, 23]]) { g.s.minute = at(day, hour); expect(mend()!.disabled, `${day} ${hour}`).toMatch(/too wet/); }
    g.s.minute = at(w.thaw + 1, 23.9); pass(g, 20); expect(mend()!.disabled).toBeUndefined();
    g.perform('upkeep', mend()!.label); pass(g, 1440); expect(st.wear).toBe(0);
  });

  it('and so does a new snow shelter, or the rest of its heap', () => {
    const g = on(seed, w.thaw - 1, 12), option = () => g.buildOptions().find((o) => /quinzhee/i.test(o.label))!;
    expect(option().disabled ?? '').not.toMatch(/wet/);
    const st = quinzhee(g); Object.assign(st, { built: false, progress: 10 });
    const heap = () => g.structureActions(st).find((a) => a.id === 'work')!; expect(heap().disabled).toBeUndefined();
    for (const hour of [12, 21]) { g.s.minute = at(w.thaw, hour); expect(heap().disabled).toMatch(/too wet/); }
    // A heap that has settled can still be dug out: that's no job for dry snow.
    Object.assign(st, { progress: B.QUINZHEE_HEAP, settleAt: g.s.minute - 1 }); expect(heap().disabled).toBeUndefined();
    g.s.structures.length = 0; expect(option().disabled).toMatch(/too wet/);
    g.s.minute = at(w.set, 12); expect(option().disabled ?? '').not.toMatch(/wet/);
  });
});

describe('the crust', () => {
  const seed = 'crust-a', w = winter(seed), n = hashString(seed), { to } = crustDays(n);

  it('says so the morning it sets, and when fresh snow buries it', () => {
    const g = on(seed, w.set - 1, 20);
    pass(g, 5 * 60); expect(said(g, /frozen into a crust/)).toBe(1); expect(said(g, /buried the crust/)).toBe(0);
    pass(g, (to - w.set) * 1440); expect(g.day).toBe(to); expect(said(g, /frozen into a crust/)).toBe(1); expect(said(g, /buried the crust/)).toBe(1);
    for (const e of g.s.log) if (/crust/.test(e.text)) expect(e.text).not.toMatch(/\d/);
  });

  it('carries you anywhere, without snowshoes, and a load drags as easily as on bare ground', () => {
    const g = on(seed, w.plain, 12), on1 = (day: number) => { g.s.minute = at(day, 12); return { speed: g.walkSpeed(), effort: walkEffort(g), haul: g.haulMinutes('heavy') }; };
    let far = 0; while (g.tileAt(g.tx + far + 1, g.ty) !== Tile.Water && far < 5) far++;
    g.s.structures.push({ id: 76, type: 'cabin', x: g.tx, y: Math.max(1, g.ty - 25), progress: 999, built: true, fuel: 0, lastCheck: 0 });
    const before = on1(B.DEEP_SNOW_DAY - 1), crust = on1(w.set), last = on1(to - 1), buried = on1(to);
    expect(crust.speed).toBeGreaterThan(before.speed * 1.5); expect(crust.effort).toBe(1.5); expect(before.effort).toBe(B.TRAIL_BREAK_EFFORT);
    expect(before.haul / crust.haul).toBeCloseTo(B.HAUL_DEEP, 1);
    expect(last).toEqual(crust);
    // And then it's the deep snow of late winter again (step 2).
    expect(buried.effort).toBe(B.DEEP_WADE_EFFORT); expect(buried.speed / crust.speed).toBeCloseTo(B.DEEP_WADE, 5); expect(buried.haul).toBeGreaterThanOrEqual(before.haul);
  });

  it('a haul begun on it is told as one, even if the snow that buries it comes before you are back', () => {
    const g = on(seed, to - 1, 23.5);
    let x = g.tx, y = g.ty; while (g.inBounds(x, y) && g.tileAt(x, y) !== Tile.Forest) y--; g.s.x = x + 0.5; g.s.y = y + 0.5;
    g.s.structures.push({ id: 76, type: 'cabin', x, y: Math.max(1, y - 60), progress: 999, built: true, fuel: 0, lastCheck: 0 });
    const job = g.actionsHere().find((a) => ['boughs', 'moss', 'stones', 'fell'].includes(a.id) && !a.disabled)!; expect(job).toBeDefined();
    g.perform(job.id, job.label); expect(g.day).toBe(to);
    expect(said(g, /slides along on top of the crust/)).toBe(1); expect(said(g, /through the deep snow/)).toBe(0);
  });

  it('has no slush under it', () => {
    const g = on(seed, w.set, 12); expect(lake(g).filter(([x, y]) => slushAt(g, x, y))).toHaveLength(0);
  });

  it('carries the wolves too: what you leave out is found oftener, and by them', () => {
    const g = on(seed, w.plain, 2), nights = (day: (k: number) => number) => {
      let found = 0, wolves = 0; const all = 1500;
      for (let i = 0; i < all; i++) { g.s.seed = hashString('raid' + i); g.s.minute = at(day(g.s.seed), 2); g.s.raider = null; g.s.inv.fish_raw = 2000; raiderNight(g, false); const r = g.s.raider as { kind: string } | null; if (r) { found++; if (r.kind === 'wolves') wolves++; } }
      g.s.log.length = 0; return { found: found / all, wolves: wolves / found };
    };
    const usual = nights(() => 48), crust = nights((k) => crustDays(k).from + 1);
    expect(usual.found).toBeCloseTo(B.RAIDER_FIND, 1); expect(crust.found).toBeGreaterThan(usual.found + 0.12);
    expect(crust.wolves).toBeGreaterThan(usual.wolves + 0.2);
  });

  it('is loud underfoot: a hunt does worse, and the label says why', () => {
    const g = on(seed, w.set, 12, { kit: ['bow', 'slingshot', ...KIT10.slice(0, 8)] }), hunts = () => { const h = huntOdds(g, 'bow'), s = huntOdds(g, 'sling'); return [h.small, s.small]; };
    const loud = hunts(), labels = () => g.actionsHere().filter((a) => a.id === 'hunt' || a.id === 'sling').map((a) => a.label);
    const [x, y] = (() => { for (let r = 0; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (g.inBounds(g.tx + dx, g.ty + dy) && g.tileAt(g.tx + dx, g.ty + dy) === Tile.Forest) return [g.tx + dx, g.ty + dy]; throw new Error('no forest'); })();
    g.s.x = x + 0.5; g.s.y = y + 0.5;
    expect(labels()).toHaveLength(2); for (const l of labels()) expect(l).toMatch(/crust is loud underfoot/);
    let d = to + 1; while (!['overcast', 'clear'].includes(dayClimate(n, d).weather) || dayClimate(n, d).mark) d++;
    g.s.minute = at(d, 12); const quiet = hunts();
    for (const i of [0, 1]) expect(loud[i] / quiet[i]).toBeCloseTo(B.CRUST_LOUD, 2);
    for (const l of labels()) expect(l).not.toMatch(/crust/);
  });
});
