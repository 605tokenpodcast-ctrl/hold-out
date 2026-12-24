import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { recipe } from '../src/sim/data';
import { snowCover } from '../src/sim/climate';
import { STRATEGY_KITS } from './bot';

/** Issue #24: small things seen in a live playthrough. */
describe('playthrough polish (#24)', () => {
  it('day 1 inland, nothing carried: the boil action names lake water, not snow', () => {
    const g = new Game(newGame('issue24', 0, STRATEGY_KITS.fisher));
    expect(g.has('pot')).toBe(true);
    expect(snowCover(g.day)).toBeLessThanOrEqual(0.2);
    // Walk (in thought) to a dry tile with no water next to it.
    outer: for (let r = 2; r < 30; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = g.tx + dx, y = g.ty + dy;
          if (!g.canWalk(x, y)) continue;
          const sx = g.s.x, sy = g.s.y; g.s.x = x + 0.5; g.s.y = y + 0.5;
          if (!g.waterNear() && !g.creekNear()) break outer;
          g.s.x = sx; g.s.y = sy;
        }
    expect(g.waterNear()).toBeNull();
    g.s.inv.lakewater = 0;
    g.s.structures.push({ id: 1, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 300, lastCheck: g.s.minute });
    const boil = g.actionsHere().find((a) => a.id === 'boil')!;
    expect(boil.label).toMatch(/^Boil lake water \(2 L\)/);
    expect(boil.disabled).toBe('Fill your pot at the lake first');
    // With snow on the ground it melts snow, as before.
    g.s.minute += 40 * 1440;
    if (snowCover(g.day) > 0.2) expect(g.actionsHere().find((a) => a.id === 'boil')!.label).toMatch(/^Melt and boil snow/);
  });

  it('6 L of clean water is the most you can have: boiling at 5 L tops you up, and leaves what lake water it didn\'t need', () => {
    for (const [kit, carried] of [['pot', 0], ['pot', 3], ['pan', 0]] as const) {
      const g = new Game(newGame('issue24', 0, STRATEGY_KITS.fisher)), inv = g.s.inv;
      g.s.kit = [...g.s.kit.filter((k) => k !== 'pot' && k !== 'pan'), kit];
      g.s.minute += 40 * 1440; inv.water = 5; inv.lakewater = carried; g.s.survivor.hydration = 100;
      g.s.structures.push({ id: 1, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 300, lastCheck: g.s.minute });
      const boil = g.actionsHere().find((a) => a.id === 'boil')!;
      expect(boil.disabled, kit).toBeUndefined();
      expect(g.perform(boil.id, boil.label)).toBe(true);
      expect(inv.water, `${kit}, ${carried} L carried`).toBe(6);
      expect(inv.lakewater).toBe(Math.max(0, carried - 1));
      expect(g.s.log[g.s.log.length - 1].text).toBe('+1 L of clean water.');
    }
  });

  it('a build you can\'t afford says what is missing', () => {
    const g = new Game(newGame('issue24', 0, STRATEGY_KITS.fisher));
    const r = recipe('aframe');
    const cost = g.costOf(r);
    for (const k of Object.keys(cost)) g.s.inv[k] = 0;
    const [k0, n0] = Object.entries(cost)[0];
    g.s.inv[k0] = n0 - 1 > 0 ? n0 - 1 : 0;
    const why = g.buildOptions().find((o) => o.id === 'build-aframe')!.disabled!;
    expect(why).toMatch(/^Needs /);
    expect(why).toContain(`${n0 - g.s.inv[k0]} more`);
    expect(why).not.toMatch(/Not enough materials/);
  });
});
