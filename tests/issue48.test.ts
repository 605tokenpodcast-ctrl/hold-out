// #48: isolation you can see and hear (look and sound), and long dark nights that wear on you (rules).
import { describe, it, expect } from 'vitest';
import { longNightHours, longNightDrain, longNightLine, nightShare } from '../src/sim/nights';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { MIN_PER_DAY } from '../src/sim/climate';
import * as B from '../src/sim/balance';

const NONE = { fire: false, company: false, busy: false };
const ALL = { fire: true, company: true, busy: true };

/** A game standing one minute before midnight at the end of `day`. */
function lateOn(day: number, flags: Partial<{ fireEve: number; workMin: number; used: string[] }> = {}) {
  const g = new Game(newGame('issue48', 0, []));
  g.s.minute = day * MIN_PER_DAY - 1;
  g.s.lastDay = day;
  g.s.dayFlags = { day, used: flags.used ?? [], kcalEaten: 0, events: [], reps: {}, fireEve: flags.fireEve ?? 0, workMin: flags.workMin ?? 0 };
  g.s.survivor.morale = 60;
  return g;
}

describe('#48 long dark nights wear on morale', () => {
  it('the extra hours of night are nothing in early fall, grow steadily to midwinter and then ease as the light comes back', () => {
    expect(longNightHours(1)).toBe(0);
    let last = -1;
    for (let d = 1; d <= 35; d++) { expect(longNightHours(d)).toBeGreaterThanOrEqual(last); last = longNightHours(d); }
    expect(longNightHours(35)).toBeCloseTo(5, 5);
    expect(longNightHours(50)).toBeGreaterThan(4.4); expect(longNightHours(50)).toBeLessThan(5); // deep winter, step 1
    expect(longNightDrain(35, NONE)).toBeCloseTo(B.LONG_NIGHT_MORALE * 5, 5);
  });

  it('a fire, company and a full day each take the edge off; all three leave about a seventh', () => {
    expect(nightShare({ ...NONE, fire: true })).toBeLessThan(1);
    expect(nightShare({ ...NONE, company: true })).toBeLessThan(1);
    expect(nightShare({ ...NONE, busy: true })).toBeLessThan(1);
    expect(nightShare(ALL)).toBeLessThanOrEqual(0.15 + 1e-9);
    expect(longNightDrain(35, ALL)).toBeLessThanOrEqual(0.15 * longNightDrain(35, NONE) + 1e-9);
  });

  it('is settled at midnight with no dice, and the comforts count from how the day went', () => {
    const bare = lateOn(32), eased = lateOn(32, { fireEve: 90, workMin: 400, used: ['journal'] });
    const r0 = bare.rng.state, r1 = eased.rng.state;
    bare.longNight(32); eased.longNight(32);
    expect(bare.rng.state).toBe(r0);
    expect(eased.rng.state).toBe(r1);
    expect(60 - bare.s.survivor.morale).toBeCloseTo(longNightDrain(32, NONE), 6);
    expect(60 - eased.s.survivor.morale).toBeCloseTo(longNightDrain(32, ALL), 6);
    // Crossing midnight for real: the evening's fire and the day's work are what's counted.
    const a = lateOn(32), b = lateOn(32, { fireEve: 90, workMin: 400, used: ['journal'] });
    a.advance(2, 1); b.advance(2, 1);
    expect(b.s.survivor.morale - a.s.survivor.morale).toBeCloseTo(longNightDrain(32, NONE) - longNightDrain(32, ALL), 3);
    expect(a.s.dayFlags.day).toBe(33);
    expect(a.s.dayFlags.workMin ?? 0).toBe(0);
  });

  it('only work and walking count as a busy day, and only a fire by you in the evening counts', () => {
    const g = lateOn(20);
    g.s.minute = 19 * MIN_PER_DAY + 18 * 60; // 6 PM, day 20
    g.advance(30, 2);
    expect(g.s.dayFlags.workMin).toBe(30);
    g.advance(30, 1);
    expect(g.s.dayFlags.workMin).toBe(30); // resting doesn't count
    g.advance(30, 1, true);
    expect(g.s.dayFlags.workMin).toBe(30); // nor sleeping
    expect(g.s.dayFlags.fireEve ?? 0).toBe(0); // no fire here
  });

  it('#106: a day of camp chores (smoking, cooking, carving) counts as a full day\'s work; standing about doesn\'t', () => {
    const g = lateOn(20);
    g.s.minute = 19 * MIN_PER_DAY + 8 * 60; // 8 AM, day 20
    g.advance(240, 1.2); // a batch on the smoking rack
    g.advance(60, 1.2); // cooking
    g.advance(60, 1.2); // carving a bone hook
    expect(g.s.dayFlags.workMin).toBe(360);
    expect(g.s.dayFlags.workMin! >= B.LONG_NIGHT_BUSY_MIN).toBe(true);
    const idle = lateOn(20);
    idle.s.minute = 19 * MIN_PER_DAY + 8 * 60;
    idle.advance(240, 1.1); // standing about (realTick, not walking)
    idle.advance(120, 1); // resting, waiting, cards and the harmonica
    idle.advance(60, 1, true); // a nap
    expect(idle.s.dayFlags.workMin ?? 0).toBe(0);
    // The busy day eases the night; the idle one doesn't.
    g.s.minute = 19 * MIN_PER_DAY + 23 * 60 + 58; idle.s.minute = g.s.minute;
    g.advance(4, 1); idle.advance(4, 1);
    expect(g.s.survivor.morale).toBeGreaterThan(idle.s.survivor.morale);
  });

  it('says so in words on the first night it bites, then now and then, never every night', () => {
    let first = 0;
    while (longNightHours(first) < 1) first++;
    expect(longNightLine(7, first, NONE)).not.toBeNull();
    const said = [];
    for (let d = first + 1; d <= 60; d++) said.push(longNightLine(7, d, NONE));
    const n = said.filter(Boolean).length;
    expect(n).toBeGreaterThan(3);
    expect(n).toBeLessThan(25);
    for (const l of said) if (l) expect(l).not.toMatch(/\d/);
    expect(longNightLine(7, first, ALL)).toBeNull(); // well looked after: it doesn't bite enough to mention
  });
});

import { lonelyOf, cheerOf, vignetteOf, moodOf } from '../src/game/mood';
import { unease, uneaseGap, uneaseLevel, uneasePick, conditionMix } from '../src/ui/sound-mix';
import { ambienceMix, ambTotal, type AmbIn } from '../src/ui/ambience';
import { NO_CUES } from '../src/game/condition';

describe('#48 low spirits you can see and hear (look and sound only)', () => {
  it('above half morale nothing changes; below it the edges close in and darken', () => {
    for (const m of [50, 62, 85, 100]) expect(lonelyOf(m)).toBe(0);
    expect(lonelyOf(0)).toBe(1);
    expect(lonelyOf(25)).toBeCloseTo(0.5, 9);
    for (let m = 0; m <= 100; m += 0.7) expect(Math.round(lonelyOf(m) * 20)).toBeCloseTo(lonelyOf(m) * 20, 9); // 5% steps
    for (const gold of [0, 0.35, 1]) {
      // Exactly the old vignette when spirits are fine (the picture is unchanged at morale 50+).
      expect(vignetteOf(gold, 0)).toEqual({ inner: 0.38, alpha: Number((0.38 + 0.1 * gold).toFixed(3)) });
      const low = vignetteOf(gold, lonelyOf(10));
      expect(low.alpha).toBeGreaterThan(vignetteOf(gold, 0).alpha + 0.15);
      expect(low.inner).toBeLessThan(0.3);
    }
  });

  it('good days read warm: high spirits warm the low sun a touch, and leave noon alone', () => {
    expect(cheerOf(85)).toBe(0);
    expect(cheerOf(100)).toBe(1);
    expect(moodOf(5, 7.2, 'clear', 0.2, 0)).toEqual(moodOf(5, 7.2, 'clear', 0.2));
    expect(moodOf(5, 7.2, 'clear', 0.2, 1).r).toBeGreaterThan(moodOf(5, 7.2, 'clear', 0.2).r);
    expect(moodOf(5, 12.5, 'clear', 0, 1)).toEqual(moodOf(5, 12.5, 'clear', 0));
  });

  it('the dark plays tricks only when you are low, at night and outside: quiet, and a minute apart at least', () => {
    expect(unease(60, 1, false)).toBe(0);
    expect(unease(34, 0.3, false)).toBe(0); // daytime
    expect(unease(10, 1, true)).toBe(0); // inside a shelter
    expect(unease(10, 1, false)).toBeGreaterThan(unease(30, 1, false));
    for (const k of [0.05, 0.5, 1]) for (const u of [0, 0.5, 0.999]) {
      expect(uneaseGap(k, u)).toBeGreaterThanOrEqual(60);
      expect(uneaseGap(k, u)).toBeLessThanOrEqual(120);
      expect(uneaseLevel(k)).toBeLessThan(0.15);
    }
    expect(new Set([0, 0.3, 0.5, 0.7, 0.9].map(uneasePick))).toEqual(new Set(['crack', 'snap', 'murmur']));
  });

  it('at rock bottom the wind drops back so the quiet is noticeable; fine spirits leave it alone', () => {
    expect(conditionMix(NO_CUES).wind).toBe(1);
    expect(conditionMix({ ...NO_CUES, gloom: 0.5 }).wind).toBe(1);
    expect(conditionMix({ ...NO_CUES, gloom: 1 }).wind).toBeLessThan(0.8 + 1e-9);
  });

  it('deep-winter nights are emptier, with the odd tree cracking in the cold', () => {
    const base: AmbIn = { day: 40, hour: 22, dark: 1, place: 'forest', weather: 'clear', air: 0, frozen: true, hushed: false, golden: false };
    const early = ambienceMix({ ...base, longNight: 0 }), deep = ambienceMix({ ...base, longNight: longNightHours(40) });
    expect(early.pop ?? 0).toBe(0); // not cold enough to pop on its own
    expect(deep.pop).toBeGreaterThan(0);
    const shore: AmbIn = { ...base, day: 6, place: 'shore', frozen: false, air: 40 };
    const lapOpen = ambienceMix({ ...shore, longNight: 0 }).lap!, lapLong = ambienceMix({ ...shore, longNight: 5 }).lap!;
    expect(lapLong).toBeLessThan(lapOpen);
    // By day the long nights change nothing.
    const day = { ...base, hour: 12, dark: 0 };
    expect(ambTotal(ambienceMix({ ...day, longNight: 5 }))).toBe(ambTotal(ambienceMix({ ...day, longNight: 0 })));
  });
});
