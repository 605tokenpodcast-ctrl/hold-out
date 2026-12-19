// #126: snare jobs check the snare and your food when they finish, not only when they start: a
// night raid can land inside the job (the clock runs before the job's effect).
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { STRATEGY_KITS, walker } from './bot';

function snareHere() {
  const g = new Game(newGame('issue126', 0, STRATEGY_KITS.trapper, 'You'));
  let spot: { x: number; y: number } | null = null;
  for (let r = 0; r < 30 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = g.tx + dx, y = g.ty + dy;
    if (g.inBounds(x, y) && g.tileAt(x, y) === Tile.Forest && !g.objIndex.get(g.idx(x, y))?.length) { spot = { x, y }; break; }
  }
  expect(walker(g)(spot!.x, spot!.y)).toBe(true);
  g.buildOptions().find((o) => o.id === 'build-snare')!.run();
  for (let i = 0; i < 10 && g.s.structures.some((s) => s.type === 'snare' && !s.built); i++) g.actionsHere().find((a) => a.id === 'work')?.run();
  const st = g.s.structures.find((s) => s.type === 'snare')!;
  return { g, st };
}
/** Something happens while the job's clock runs (a 2 AM raid). */
function during(g: Game, what: () => void) {
  const adv = g.advance.bind(g);
  (g as unknown as { advance: typeof g.advance }).advance = (...a: Parameters<typeof g.advance>) => { const r = adv(...a); what(); return r; };
}

describe('#126 snare jobs and a raid in the middle of them', () => {
  it('pulling up a snare that a raider tore up meanwhile gives no wire back', () => {
    const { g, st } = snareHere();
    const wire = g.s.gear.snarewire;
    const up = g.actionsHere().find((a) => a.id === 'snareup')!;
    during(g, () => { st.result = 'lost'; }); // raiders.ts: a wolf or wolverine tears the snare apart
    up.run();
    expect(g.s.gear.snarewire).toBe(wire);
    expect(g.s.structures.includes(st)).toBe(false); // nothing left worth saving: it's cleared
    expect(g.s.log.at(-1)!.text).not.toMatch(/coil the wire/);
  });

  it('baiting with raw meat a raider took meanwhile never drives it below zero', () => {
    const { g } = snareHere();
    g.s.inv.meat_raw = 100;
    const bait = g.actionsHere().find((a) => a.id === 'bait')!;
    expect(bait.label).toMatch(/raw/);
    during(g, () => { g.s.inv.meat_raw = 0; });
    bait.run();
    expect(g.s.inv.meat_raw).toBe(0);
    expect(g.s.structures.find((s) => s.type === 'snare')!.baited).toBeFalsy();
  });

  it('checking a snare a raider tore up meanwhile catches nothing', () => {
    const { g, st } = snareHere();
    g.s.minute += 13 * 60; // past the 12-hour wait
    const check = g.actionsHere().find((a) => a.id === 'check')!;
    expect(check.disabled).toBeUndefined();
    const caught = g.s.stats.gameCaught;
    during(g, () => { st.result = 'lost'; });
    check.run();
    expect(g.s.stats.gameCaught).toBe(caught);
    expect(st.result).toBe('lost');
    expect(g.actionsHere().map((a) => a.id)).toContain('clear');
  });
});
