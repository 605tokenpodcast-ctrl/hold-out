// #124: putting out a fire on bare late-fall ground said you kicked snow over it.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { snowCover } from '../src/sim/climate';
import { STRATEGY_KITS } from './bot';

function putOut(day: number) {
  const g = new Game(newGame('issue124', 0, STRATEGY_KITS.fisher, 'You'));
  g.s.minute = (day - 1) * 1440 + 10 * 60;
  g.s.structures.push({ id: g.s.nextStructId++, type: 'campfire', x: g.tx, y: g.ty, progress: 99999, built: true, fuel: 60, lastCheck: g.s.minute });
  g.actionsHere().find((a) => a.id === 'putout')!.run();
  return { g, text: g.s.log[g.s.log.length - 1].text };
}

describe('#124 putting a fire out', () => {
  it('on bare ground there is no snow to kick over it', () => {
    const { g, text } = putOut(2);
    expect(snowCover(g.season)).toBeLessThanOrEqual(0.2);
    expect(text).not.toMatch(/snow/i);
    expect(text).toMatch(/dirt/);
  });
  it('after snowfall, snow and dirt', () => {
    const { g, text } = putOut(30);
    expect(snowCover(g.season)).toBeGreaterThan(0.2);
    expect(text).toMatch(/snow and dirt/);
  });
});
