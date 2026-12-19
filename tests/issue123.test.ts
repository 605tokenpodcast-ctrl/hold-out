// #123: rendering fat took the batch counted before the 45 minutes passed. If a raider took the fat
// meanwhile (fat is perishable, so a 2 AM bear or wolverine can carry it off), inv.fat went negative
// and tallow came from fat that was already gone.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS } from './bot';

function atFire(fat: number) {
  const g = new Game(newGame('issue123', 0, STRATEGY_KITS.fisher, 'You'));
  g.s.structures.push({ id: g.s.nextStructId++, type: 'campfire', x: g.tx, y: g.ty, progress: 9999, built: true, fuel: 600, lastCheck: g.s.minute } as Structure);
  g.s.inv.fat = fat;
  return g;
}
/** A raid during the job: the night's raider carries off all but `left` of the fat while the clock runs. */
function raidDuring(g: Game, left: number) {
  const adv = g.advance.bind(g);
  (g as unknown as { advance: typeof g.advance }).advance = (...a: Parameters<typeof g.advance>) => { const r = adv(...a); g.s.inv.fat = Math.min(g.s.inv.fat ?? 0, left); return r; };
}

describe('#123 rendering fat while a raider takes some', () => {
  it('never takes more fat than is there, and tallow only from what is left', () => {
    const g = atFire(1500);
    raidDuring(g, 400);
    g.actionsHere().find((a) => a.id === 'render')!.run();
    expect(g.count('fat')).toBe(0);
    expect(g.s.inv.fat).toBeGreaterThanOrEqual(0);
    expect(g.count('tallow')).toBe(Math.round(400 * B.RENDER_KEEP));
  });
  it('all of it gone: nothing to render, nothing gained', () => {
    const g = atFire(1500);
    raidDuring(g, 0);
    g.actionsHere().find((a) => a.id === 'render')!.run();
    expect(g.s.inv.fat).toBe(0);
    expect(g.count('tallow')).toBe(0);
    expect(g.s.log[g.s.log.length - 1].text).toBe('Nothing left to render.');
  });
  it('no raid: the whole batch, as before', () => {
    const g = atFire(2000);
    g.actionsHere().find((a) => a.id === 'render')!.run();
    expect(g.count('fat')).toBe(2000 - B.RENDER_BATCH);
    expect(g.count('tallow')).toBe(Math.round(B.RENDER_BATCH * B.RENDER_KEEP));
  });
});
