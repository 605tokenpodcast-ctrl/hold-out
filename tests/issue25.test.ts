import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { STRATEGY_KITS } from './bot';

const WARN = /almost out of energy/;

/** Issue #25: the low-energy warning shouldn't fire in the middle of a meal. */
describe('eating across the 300-calorie line (#25)', () => {
  const setup = (stomach: number, warned = false) => {
    const g = new Game(newGame('issue25', 0, STRATEGY_KITS.fisher));
    const v = g.s.survivor;
    v.stomach = stomach; v.warned.hungry = warned;
    g.s.inv.pemmican = 4500; g.s.inv.trailmix = 4000;
    g.s.log = [];
    return { g, v, texts: () => g.s.log.map((l) => l.text) };
  };

  it('a big meal started just above 300 calories logs the meal and no warning', () => {
    const { g, v, texts } = setup(305);
    g.eat('pemmican');
    expect(texts().some((t) => /Ate 800 calories of pemmican/.test(t))).toBe(true);
    expect(texts().some((t) => WARN.test(t))).toBe(false);
    expect(v.warned.hungry).toBe(false); // not left latched by a false alarm
  });

  it('a small meal from just above 300 does not leave the warning latched', () => {
    const { g, v, texts } = setup(305);
    g.s.inv.trailmix = 200;
    g.eat('trailmix');
    expect(texts().some((t) => WARN.test(t))).toBe(false);
    expect(v.stomach).toBeGreaterThan(300);
    expect(v.warned.hungry).toBe(false);
  });

  it('the warning still comes when you really are low, and only once', () => {
    const { g, v, texts } = setup(310);
    g.s.inv.trailmix = 0; g.s.inv.pemmican = 0;
    g.realTick(120, false);
    expect(texts().filter((t) => WARN.test(t)).length).toBe(1);
    expect(v.warned.hungry).toBe(true);
    // Already warned: eating a little doesn't repeat it.
    const n = g.s.log.length;
    g.s.inv.trailmix = 50; g.eat('trailmix');
    expect(g.s.log.slice(n).some((l) => WARN.test(l.text))).toBe(false);
  });

  it('a meal too small to get back over 300 gives the warning after the meal', () => {
    const { g, v, texts } = setup(302);
    g.s.inv.trailmix = 2; g.s.inv.pemmican = 0;
    g.eat('trailmix');
    expect(v.stomach).toBeLessThan(300);
    const t = texts();
    const ate = t.findIndex((x) => /Ate 2 calories/.test(x)), warn = t.findIndex((x) => WARN.test(x));
    expect(ate).toBeGreaterThanOrEqual(0);
    expect(warn).toBeGreaterThan(ate);
  });
});
