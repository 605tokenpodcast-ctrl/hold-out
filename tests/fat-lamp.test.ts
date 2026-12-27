import { describe, it, expect } from 'vitest';
import type { Game } from '../src/sim/game';
import { longNightHours } from '../src/sim/nights';
import * as COUNTRY from '../src/sim/country';
import * as B from '../src/sim/balance';
import { campOn, job, said } from './winter-camp';

/** #273: the fat lamp on a long winter night: cheap to fill, and a comfort as long as you sit up by it. */
const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'snare', 'tarp', 'paracord', 'bag', 'salt'];
const camp = (day: number, o: { lamp?: boolean; fire?: boolean } = {}): Game => { const g = campOn(day, 19, { kit: KIT }); Object.assign(g.s.inv, { lamp: 1, tallow: 600 }); g.s.survivor.morale = 50; if (!o.fire) g.s.structures = g.s.structures.filter((s) => s.type === 'cabin'); if (o.lamp) job(g, 'lamp')!.run(); else g.advance(2, 1); return g; };
/** What sitting up for three hours does to your spirits. */
const evening = (day: number, o: { lamp?: boolean; fire?: boolean }) => { const g = camp(day, o), m = g.s.survivor.morale; for (let i = 0; i < 180; i++) g.realTick(1, false); return g.s.survivor.morale - m; };
const lift = (day: number, fire: boolean) => evening(day, { lamp: true, fire }) - evening(day, { fire });

describe('#273 the fat lamp', () => {
  it('a filling costs about half what it did, and still lasts the evening', () => {
    const g = camp(45), t = g.count('tallow'); job(g, 'lamp')!.run(); expect(t - g.count('tallow')).toBeLessThanOrEqual(70); expect(t - g.count('tallow')).toBeGreaterThan(20); expect(B.LAMP_MIN).toBe(300);
  });
  it('on a long winter night it lifts you clearly, with no fire going or with one', () => {
    expect(longNightHours(45)).toBeGreaterThan(2);
    expect(lift(45, false)).toBeGreaterThan(0.75); expect(lift(45, false)).toBeLessThan(1.5); expect(lift(45, true)).toBeGreaterThan(0.3); expect(lift(45, true)).toBeLessThan(lift(45, false));
  });
  it('early in the season, when the nights are short, less', () => { expect(longNightHours(4)).toBeLessThan(1); expect(lift(4, false)).toBeLessThan(lift(45, false) * 0.6); expect(lift(4, false)).toBeGreaterThan(0); });
  it('it never does what a fire does: less comfort, and no heat in a cabin', () => {
    const fire = evening(45, { fire: true }) - evening(45, {}); expect(lift(45, false)).toBeLessThan(fire + 1e-9);
    const a = camp(45, { lamp: true }), b = camp(45); expect(a.feelsLike().temp).toBe(b.feelsLike().temp); expect(COUNTRY.lampWarmth(a)).toBe(0); expect(a.feelsLike(true).temp).toBe(b.feelsLike(true).temp);
  });
  it('asleep, or out of the shelter, it does nothing for you', () => {
    const night = (lamp: boolean) => { const g = camp(45, { lamp }); g.sleepAction(120).run(); return g.s.survivor.morale; }; expect(night(true)).toBeCloseTo(night(false), 6);
    const out = (lamp: boolean) => { const g = camp(45, { lamp }); g.s.x += 9; for (let i = 0; i < 60; i++) g.realTick(1, false); return g.s.survivor.morale; }; expect(out(true)).toBeCloseTo(out(false), 6);
  });
  it('lighting it says what the room is like, not what it is worth', () => {
    for (const day of [4, 45, 46, 47]) { const g = campOn(day, 20, { kit: KIT }); Object.assign(g.s.inv, { lamp: 1, tallow: 600 }); const n = g.s.log.length; job(g, 'lamp')!.run(); const l = said(g, n); expect(l.length).toBe(1); expect(l[0]).toMatch(/light|flame/); expect(l[0]).not.toMatch(/\d|morale|spirits/); }
  });
});
