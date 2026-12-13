import { WEIGHT_WARN } from '../src/sim/balance';
import { describe, it, expect } from 'vitest';
import { Game, newGame, migrateSave } from '../src/sim/game';

/* Regression tests for GitHub issues #8 and #9. */
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('issue #9', () => {
  it('a campfire build with matches takes 5 min and uses one match', () => {
    const g = new Game(newGame('m9', 0, ['matches']));
    g.s.inv.stick = 10; g.s.inv.bark = 2;
    const a = g.buildOptions().find((x) => x.id === 'build-campfire')!;
    expect(a.minutes).toBe(5);
    const t0 = g.s.minute;
    a.run();
    expect(g.s.minute - t0).toBe(5);
    expect(g.s.gear.matches).toBe(29);
    expect(g.s.structures.find((s) => s.type === 'campfire')!.built).toBe(true);
  });
  it('without matches it takes 15 min and the count stays at 0', () => {
    const g = new Game(newGame('m9b', 0, ['matches']));
    g.s.gear.matches = 0; g.s.inv.stick = 10; g.s.inv.bark = 2;
    const a = g.buildOptions().find((x) => x.id === 'build-campfire')!;
    expect(a.minutes).toBe(15);
    a.run();
    expect(g.s.gear.matches).toBe(0);
  });
  it('v2 saves get their gill net back the right way round', () => {
    const v2 = (placed: boolean) => {
      const s = JSON.parse(JSON.stringify(newGame('m9c', 0, ['net']))) as Any;
      s.version = 2; s.frostbite = false; delete s.resolveMin; delete s.gear.nets; delete s.gear.cord;
      s.structures = placed ? [{ id: 1, type: 'gillnet', x: 1, y: 1, progress: 60, built: true, fuel: 0, lastCheck: 0 }] : [];
      return migrateSave(s)!;
    };
    expect(v2(false).gear.nets).toBe(1);
    expect(v2(true).gear.nets).toBe(0);
  });
});

describe('issue #8: medic check-ins', () => {
  const run = (seed: string) => {
    const g = new Game(newGame(seed, 2, ['bag', 'pemmican']));
    const days: number[] = [];
    let last = g.s.lastCheckinDay;
    for (let i = 0; i < 30 * 24 && !g.s.exit; i++) {
      Object.assign(g.s.survivor, { stomach: 2500, hydration: 90, core: 98.6, morale: 80 });
      g.advance(60, 1);
      if (g.s.lastCheckinDay !== last) { last = g.s.lastCheckinDay; days.push(last); }
    }
    return days;
  };
  it('come 3-5 days apart, not on a fixed schedule', () => {
    const days = run('chk');
    expect(days.length).toBeGreaterThan(4);
    const gaps = days.slice(1).map((d, i) => d - days[i]);
    for (const gp of gaps) { expect(gp).toBeGreaterThanOrEqual(3); expect(gp).toBeLessThanOrEqual(5); }
    expect(new Set(gaps).size).toBeGreaterThan(1);
  });
  it('are the same for the same seed and survive save/load', () => {
    expect(run('chk')).toEqual(run('chk'));
    const g = new Game(newGame('chk2', 0, []));
    g.s.nextCheckinDay = 7;
    const g2 = new Game(JSON.parse(JSON.stringify(g.s)));
    expect(g2.s.nextCheckinDay).toBe(7);
    const old = JSON.parse(JSON.stringify(g.s)) as Any; delete old.nextCheckinDay; old.lastCheckinDay = 9;
    expect(new Game(old).s.nextCheckinDay).toBe(13);
  });
  it('crossing the weight warning (25% since #32) books an extra check-in for the next day (issue #10: never the same minute)', () => {
    const g = new Game(newGame('chk3', 0, []));
    g.s.nextCheckinDay = 9;
    g.s.survivor.weight = g.s.survivor.startWeight * (1 - WEIGHT_WARN - 0.01);
    (g as Any).checkExits();
    expect(g.s.log.some((e) => e.text.includes('extra check-in'))).toBe(true);
    expect(g.s.pendingCheckinDay).toBe(2);
    expect(g.s.nextCheckinDay).toBe(9);
  });
});
