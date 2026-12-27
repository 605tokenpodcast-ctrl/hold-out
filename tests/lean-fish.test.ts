import { describe, it, expect } from 'vitest';
import { FISH_KCAL_PER_LB } from '../src/sim/data';
import { LEAN_LINES } from '../src/sim/food';
import * as B from '../src/sim/balance';
import { campOn, said, when } from './winter-camp';

/** #271: a big fish has fat to spare, and weeks without fat bite harder, though never to the end of a run. */
const KIT = ['axe', 'saw', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'salt'];
/** Dice that land a pike this heavy. */
const pike = (lb: number) => { const rolls = [0.999, (lb - 3) / 15, 0]; let i = 0; return () => rolls[Math.min(i++, 2)]; };

describe('#271 a big fish', () => {
  const land = (lb: number) => { const g = campOn(12, 12, { kit: KIT }), n = g.s.log.length, got = g.s.stats.kcalGathered; g.landFish(pike(lb)); return { g, lines: said(g, n), got: g.s.stats.kcalGathered - got }; };
  it('gives a little fat out of its own calories, and says so', () => {
    const { g, lines, got } = land(12), all = Math.round(12 * FISH_KCAL_PER_LB);
    expect(g.count('fat')).toBeGreaterThan(all * 0.03); expect(g.count('fat')).toBeLessThan(all * 0.1);
    expect(g.count('fish_raw') + g.count('fat')).toBe(all); expect(got).toBe(all);
    expect(lines.length).toBe(1); expect(lines[0]).toMatch(/fat|roe/); expect(lines[0]).toContain('12 lb pike');
  });
  it('a smaller one does not', () => {
    const { g, lines } = land(7.5); expect(g.count('fat')).toBe(0); expect(lines[0]).not.toMatch(/fat|roe/);
    expect(land(8).g.count('fat')).toBeGreaterThan(0);
  });
});

describe('#271 weeks without fat', () => {
  const at = (n: number) => { const g = campOn(40, 12, { kit: KIT }); g.s.leanDays = n; return g.leanness(); };
  it('bite harder the longer they go on: thirst, spirits and tiredness', () => {
    const [none, ten, two, three] = [0, 10, 14, 20].map(at);
    expect(none).toEqual([1, 1, 0, 1]);
    for (const [less, more] of [[none, ten], [ten, two], [two, three]]) { expect(more[0]).toBeLessThanOrEqual(less[0]); expect(more[1]).toBeGreaterThan(less[1]); expect(more[2]).toBeGreaterThan(less[2]); expect(more[3]).toBeGreaterThanOrEqual(less[3]); }
    expect(three[3]).toBeGreaterThan(1.1); expect(three[0]).toBe(0.8); expect(at(400)).toEqual(three);
  });
  it('you tire sooner, and thirst comes quicker', () => {
    const day = (n: number) => { const g = campOn(40, 9, { kit: KIT }); g.s.leanDays = n; for (let i = 0; i < 300; i++) g.realTick(1, false); return g.s.survivor; };
    expect(day(20).fatigue).toBeGreaterThan(day(0).fatigue + 2); expect(day(20).hydration).toBeLessThan(day(0).hydration - 3);
  });
  it('never end a run by themselves: they stop short of despair', () => {
    const low = (n: number) => { const g = campOn(40, 9, { kit: KIT }); g.s.leanDays = n; g.s.survivor.morale = 20; for (let i = 0; i < 240; i++) g.realTick(1, false); return g.s.survivor.morale; };
    expect(low(30)).toBeCloseTo(low(0), 6);
  });
  it('and are told as they go, each once, in how you feel', () => {
    const g = campOn(40, 23, { kit: KIT }), lines: string[] = [];
    const next = (fat: number) => { const n = g.s.log.length; g.s.dayFlags.kcalEaten = 2500; g.s.dayFlags.fatKcal = 2500 * fat; const d = g.day; while (g.day === d) g.step(1, false); Object.assign(g.s.survivor, { stomach: 2500, hydration: 90, core: 98.6, morale: 70, fatigue: 5, illnessMin: 0 }); return said(g, n).filter((t) => LEAN.some((l) => t === l)); };
    const LEAN: readonly string[] = LEAN_LINES;
    for (let i = 0; i < 24; i++) lines.push(...next(0.03));
    expect(lines).toEqual([...LEAN]); expect(new Set(LEAN).size).toBe(B.LEAN_STAGES.length);
    for (const l of LEAN) expect(l).not.toMatch(/\d/);
    // Fat puts it right, and if it comes round again it is news again.
    for (let i = 0; i < 14; i++) next(0.4); expect(g.s.leanDays).toBe(0); when(g, 60, 23); lines.length = 0; for (let i = 0; i < 11; i++) lines.push(...next(0.03)); expect(lines).toEqual([LEAN[0]]);
  });
});
