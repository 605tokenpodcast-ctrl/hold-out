// #125 (owner feature request, Dec 18): pull up an intact snare to get the wire back and set it elsewhere.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { verifySave } from '../src/sim/replay';
import { mayAct } from '../src/game/tap';
import { STRATEGY_KITS, walker } from './bot';
import * as B from '../src/sim/balance';

/** A fresh game standing in cover (forest), with a snare kit. */
function inCover() {
  const g = new Game(newGame('issue125', 0, STRATEGY_KITS.trapper, 'You'));
  let spot: { x: number; y: number } | null = null;
  for (let r = 0; r < 30 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = g.tx + dx, y = g.ty + dy;
    if (g.inBounds(x, y) && g.tileAt(x, y) === Tile.Forest && !g.objIndex.get(g.idx(x, y))?.length) { spot = { x, y }; break; }
  }
  expect(walker(g)(spot!.x, spot!.y)).toBe(true); // walked, so the run replays
  return g;
}
const snares = (g: Game) => g.s.structures.filter((s) => s.type === 'snare');
function setSnare(g: Game) {
  g.buildOptions().find((o) => o.id === 'build-snare')!.run();
  for (let i = 0; i < 10 && snares(g).some((s) => !s.built); i++) g.actionsHere().find((a) => a.id === 'work')?.run();
  return snares(g)[0];
}

describe('#125 pulling up a snare', () => {
  it('an intact snare comes up: the wire back, the snare gone, set again with a fresh wait', () => {
    const g = inCover();
    const wire = g.s.gear.snarewire;
    const st = setSnare(g);
    expect(st.built).toBe(true);
    expect(g.s.gear.snarewire).toBe(wire - 1);
    const up = g.actionsHere().find((a) => a.id === 'snareup')!;
    expect(up.label).toBe('Pull up the snare to move it');
    expect(up.disabled).toBeUndefined();
    // By tapping the snare too.
    expect(mayAct(g, 'st', st.id).map((a) => a.id)).toContain('snareup');
    const t0 = g.s.minute;
    up.run();
    expect(g.s.minute - t0).toBe(B.SNARE_PULL_MIN);
    expect(snares(g)).toHaveLength(0);
    expect(g.s.gear.snarewire).toBe(wire);
    // Set again: a new snare, not checkable for 12 hours.
    const again = setSnare(g);
    expect(again.lastCheck).toBeGreaterThan(t0);
    expect(g.actionsHere().find((a) => a.id === 'check')!.disabled).toMatch(/^Too soon/);
    expect(verifySave(g.s).ok).toBe(true);
  });

  it('baited: the bait is lost, not refunded; and no catch is rolled', () => {
    const g = inCover();
    g.s.inv.berries = 300;
    setSnare(g);
    g.actionsHere().find((a) => a.id === 'bait')!.run();
    expect(g.count('berries')).toBe(200);
    const caught = g.s.stats.gameCaught;
    g.actionsHere().find((a) => a.id === 'snareup')!.run();
    expect(g.count('berries')).toBe(200);
    expect(g.s.stats.gameCaught).toBe(caught);
  });

  it('a wrecked snare offers no pull-up, and clearing it returns no wire', () => {
    const g = inCover();
    const st = setSnare(g) as Structure;
    st.result = 'lost';
    const wire = g.s.gear.snarewire;
    const ids = g.actionsHere().map((a) => a.id);
    expect(ids).not.toContain('snareup');
    g.actionsHere().find((a) => a.id === 'clear')!.run();
    expect(snares(g)).toHaveLength(0);
    expect(g.s.gear.snarewire).toBe(wire);
  });
});
