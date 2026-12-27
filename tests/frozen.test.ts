/** #294: food frozen solid, and what it takes to eat it. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { Tile } from '../src/sim/world';
import { at, campOn, ground, job, put, said, when } from './winter-camp';
import { frozen } from '../src/sim/frozen';
import type { Game } from '../src/sim/game';

const cold = (g: Game, air: number) => { Object.defineProperty(g, 'air', { get: () => air, configurable: true }); return g; };
const alive = (g: Game) => Object.assign(g.s.survivor, { core: 98.6, hydration: 90, stomach: 1500, fatigue: 5, morale: 70 });
const hours = (g: Game, n: number) => { for (let i = 0; i < n; i++) { g.advance(60, 1); alive(g); } };
const out = (air = -5) => { const g = cold(campOn(45, 9), air), w = ground(g, Tile.Forest); at(g, w.x, w.y); g.s.inv = { meat_cooked: 3000, meat_raw: 2000, pemmican: 1000, trailmix: 1000, fat: 500 }; alive(g); return g; };

describe('#294 frozen food', () => {
  it('goes hard after most of a day out in the cold, and says so', () => { const g = out(); hours(g, 3); expect(frozen(g, 'meat_raw')).toBe(false); hours(g, 6); expect(frozen(g, 'meat_raw')).toBe(true); expect(frozen(g, 'pemmican')).toBe(true); expect(frozen(g, 'trailmix')).toBe(false); expect(frozen(g, 'fat')).toBe(false); expect(said(g).some((t) => /hard as a board/.test(t))).toBe(true); });
  it('thaws in a cabin with a fire, but not up in a cache', () => {
    const room = (cache: boolean) => { const g = cold(campOn(45, 9), -5); g.s.inv = { meat_raw: 2000 }; g.s.frost = 1; g.s.structures[1].fuel = 500; g.s.structures[1].x = g.tx; if (cache) put(g, 'cache', g.tx + 3, g.ty); hours(g, 5); return frozen(g, 'meat_raw'); };
    expect(room(false)).toBe(false); expect(room(true)).toBe(true);
  });
  it('never freezes above a hard frost, and a thaw lets it go', () => { const g = out(25); hours(g, 20); expect(frozen(g, 'meat_raw')).toBe(false); const h = out(40); h.s.frost = 1; hours(h, 8); expect(frozen(h, 'meat_raw')).toBe(false); });

  it('by the fire it only takes longer to eat and to cook', () => {
    const at2 = (frost: number) => { const g = cold(campOn(45, 12), -5); g.s.inv = { meat_cooked: 3000, meat_raw: 3000 }; g.s.frost = frost; alive(g); const c = job(g, 'cook')!.minutes, t = g.s.minute; g.eat('meat_cooked'); return { cook: c, eat: g.s.minute - t, core: g.s.survivor.core, left: g.count('meat_cooked') }; };
    const soft = at2(0), hard = at2(1); expect(hard.eat).toBe(soft.eat + B.THAW_EAT); expect(hard.left).toBe(soft.left); expect(hard.cook).toBeGreaterThan(soft.cook * 1.15);
  });
  it('away from one you gnaw at it: little of it, slowly, and it chills you', () => { const g = out(); g.s.frost = 1; const t = g.s.minute, c = g.s.survivor.core; g.eat('meat_cooked'); expect(g.count('meat_cooked')).toBe(3000 - B.GNAW_KCAL); expect(g.s.minute - t).toBe(B.GNAW_MIN); expect(g.s.survivor.core).toBeLessThan(c - 0.3); });
  it('and now and then a tooth goes, which hurts for a couple of days and passes', () => { const g = out(); let n = 0; for (let i = 0; i < 300; i++) { g.s.frost = 1; g.s.toothMin = 0; g.s.inv.meat_cooked = 500; alive(g); when(g, 45, 10); g.s.survivor.stomach = 500; g.eat('meat_cooked'); if (g.s.toothMin) n++; } expect(n).toBeGreaterThan(15); expect(n).toBeLessThan(60); expect(g.s.exit).toBeNull(); g.s.toothMin = 2; g.advance(3, 1); expect(g.s.toothMin).toBe(0); });

  it('a little of it thaws inside your coat, at the cost of some of your warmth', () => {
    const g = out(); g.s.frost = 1; const warm = g.feelsLike().temp, a = job(g, 'tuck')!; a.run(); expect(g.s.tucked).toMatchObject({ res: 'meat_cooked', n: B.TUCK_KCAL }); expect(g.count('meat_cooked')).toBe(3000 - B.TUCK_KCAL); expect(g.feelsLike().temp).toBeCloseTo(warm - B.TUCK_COLD, 0); expect(job(g, 'tucked')).toBeUndefined();
    g.advance(B.TUCK_MIN, 1); alive(g); g.s.survivor.stomach = 200; const eaten = g.s.stats.kcalEaten; job(g, 'tucked')!.run(); expect(g.s.stats.kcalEaten - eaten).toBe(B.TUCK_KCAL); expect(g.s.tucked).toBeNull();
    const h = campOn(45, 12); h.s.inv.meat_cooked = 900; h.s.frost = 1; expect(job(h, 'tuck')).toBeUndefined(); // by the fire there's no need
  });
});
