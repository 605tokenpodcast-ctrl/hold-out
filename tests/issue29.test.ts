import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { dayClimate } from '../src/sim/climate';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS } from './bot';

const build = (g: Game, type: Structure['type'], fuel = 0): Structure => {
  const st: Structure = { id: g.s.nextStructId++, type, x: g.tx, y: g.ty, progress: 99999, built: true, fuel, lastCheck: g.s.minute };
  g.s.structures.push(st);
  return st;
};
const stormyMorning = (g: Game) => {
  for (let d = 2; d < 60; d++) if (B.STORMY.includes(dayClimate(g.s.seed, d).weather)) { g.s.minute = (d - 1) * 1440 + 7 * 60; return d; }
  throw new Error('no storm');
};

/** Issue #29: shelter life fidelity. */
describe('shelter life fidelity (#29)', () => {
  it('3. Wait is greyed out with a reason when you are too cold or too thirsty to sit', () => {
    const g = new Game(newGame('i29', 0, STRATEGY_KITS.fisher));
    stormyMorning(g);
    build(g, 'aframe');
    g.s.survivor.core = 95;
    expect(g.waitAction().disabled).toBe('Too cold to sit still: warm up first');
    g.s.survivor.core = 98.6; g.s.survivor.hydration = 10;
    expect(g.waitAction().disabled).toBe('Drink something first');
    g.s.survivor.hydration = 80;
    expect(g.waitAction().disabled).toBeUndefined();
  });

  it('1. a stormy day spent waiting it out by the fire is net-negative for morale', () => {
    const g = new Game(newGame('i29', 0, STRATEGY_KITS.fisher));
    stormyMorning(g);
    g.advance(1, 1);
    build(g, 'aframe');
    const fire = build(g, 'campfire', 900);
    g.sparks = () => {}; // just the waiting here
    g.s.survivor.morale = 60; g.s.survivor.hydration = 100; g.s.survivor.stomach = 3000;
    const m0 = g.s.survivor.morale;
    for (let n = 0; n < 5; n++) { fire.fuel = 900; g.s.survivor.hydration = 100; g.waitAction().run(); }
    expect(g.s.survivor.morale).toBeLessThan(m0 - 3);
    expect(g.s.log.at(-1)!.text).toMatch(/walls are closing in/);
  });

  it('2. a fire in or by a bough shelter can catch it, likelier unwatched; a cabin\'s chimney is safe', () => {
    const burns = (type: Structure['type'], watched: boolean) => {
      const g = new Game(newGame('i29', 0, STRATEGY_KITS.fisher));
      g.s.minute = 3 * 1440 + 12 * 60;
      const shelter = build(g, type);
      const fire = build(g, 'campfire', 900);
      if (!watched) g.s.x += 8; // away from camp
      let hours = 0;
      for (; hours < 20000 && shelter.built; hours++) g.sparks(fire, shelter);
      return { hours, built: shelter.built, g };
    };
    expect(burns('cabin', false).built).toBe(true);
    const a = burns('aframe', false), w = burns('aframe', true);
    expect(a.built).toBe(false);
    expect(a.g.s.log.some((l) => /Sparks from the fire caught your a-frame shelter/.test(l.text))).toBe(true);
    expect(w.built).toBe(false);
    // Watched, the odds of a spark catching are a quarter.
    const odds = (away: boolean) => {
      const g = new Game(newGame('i29', 0, STRATEGY_KITS.fisher));
      const shelter = build(g, 'aframe'), fire = build(g, 'campfire', 900);
      if (away) g.s.x += 8;
      const ps: number[] = [];
      g.rng.chance = (p: number) => { ps.push(p); return false; };
      g.sparks(fire, shelter);
      return ps[0];
    };
    expect(odds(true)).toBe(B.SHELTER_FIRE_RISK.aframe);
    expect(odds(false)).toBe(B.SHELTER_FIRE_RISK.aframe * B.FIRE_WATCHED);
    expect(B.SHELTER_FIRE_RISK.cabin ?? 0).toBe(0);
    expect(B.SHELTER_FIRE_RISK.debris).toBeGreaterThan(B.SHELTER_FIRE_RISK.aframe);
  });

  it('2. smoke in a closed shelter costs a little morale, at most once a day', () => {
    const g = new Game(newGame('i29', 0, STRATEGY_KITS.fisher));
    g.s.minute = 3 * 1440 + 12 * 60;
    const shelter = build(g, 'aframe');
    const fire = build(g, 'campfire', 900);
    const saved = B.SHELTER_FIRE_RISK.aframe;
    (B.SHELTER_FIRE_RISK as Record<string, number>).aframe = 0;
    try {
      g.s.survivor.morale = 50;
      for (let n = 0; n < 500; n++) g.sparks(fire, shelter);
      expect(g.s.survivor.morale).toBe(50 + B.SMOKE_MORALE);
    } finally { (B.SHELTER_FIRE_RISK as Record<string, number>).aframe = saved; }
  });

  it('the campfire label at a bough shelter warns about sparks; the cabin\'s doesn\'t', () => {
    const g = new Game(newGame('i29', 0, STRATEGY_KITS.fisher));
    g.s.minute = 2 * 1440 + 12 * 60;
    build(g, 'aframe');
    expect(g.buildOptions().find((b) => b.id === 'build-campfire')!.label).toMatch(/mind the sparks/);
    g.s.structures = [];
    build(g, 'cabin');
    expect(g.buildOptions().find((b) => b.id === 'build-campfire')!.label).not.toMatch(/sparks/);
  });
});
