import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Tile } from '../src/sim/world';

/** #43: the first thin-ice step is a free warning (once a day since #44), and you can test the ice from the bank. */
const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
const atDay = (day: number, kit = KIT) => {
  const g = new Game(newGame('i43', 0, kit));
  g.s.minute = (day - 1) * 1440 + 12 * 60;
  return g;
};
/** A land tile with lake ice beside it, and a second lake tile beyond that. */
const lakeTile = (t: Tile) => t === Tile.Water || t === Tile.Deep;
const deepRun = (g: Game) => {
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 3; x++) {
    if (!g.canWalk(x, y) || lakeTile(g.tileAt(x, y)) || g.tileAt(x, y) === Tile.Creek) continue;
    if (lakeTile(g.tileAt(x + 1, y)) && lakeTile(g.tileAt(x + 2, y))) return { land: [x, y], a: [x + 1, y], b: [x + 2, y] };
  }
  throw new Error('no shore beside the lake');
};
const odds = (g: Game, [x, y]: number[]) => (g.tileAt(x, y) === Tile.Deep ? 0.03 : 0.012);
const stand = (g: Game, [x, y]: number[]) => { g.s.x = x + 0.5; g.s.y = y + 0.5; };
const step = (g: Game, [x, y]: number[]) => { g.enterTile(x, y); stand(g, [x, y]); };
const creaks = (g: Game) => g.s.log.filter((l) => l.text.startsWith('The ice creaks')).length;

describe('#43 thin ice', () => {
  it('the first step onto thin ice never rolls; the second one does', () => {
    const g = atDay(23);
    const r = deepRun(g);
    stand(g, r.land);
    const rolls: number[] = [];
    g.rng.chance = (p: number) => { rolls.push(p); return true; }; // every roll would drop you through
    step(g, r.a);
    expect(g.s.exit).toBeNull();
    expect(creaks(g)).toBe(1);
    expect(rolls.filter((p) => p === 0.03 || p === 0.012)).toEqual([]);
    step(g, r.b);
    expect(rolls).toContain(odds(g, r.b));
    expect(g.s.exit?.kind).toBe('evac');
  });

  // #44: the free step is once per in-game day, so stepping off and back on doesn't buy another one.
  it('a second outing the same day rolls from its first step (#44)', () => {
    const g = atDay(24);
    const r = deepRun(g);
    stand(g, r.land);
    g.rng.chance = () => false;
    step(g, r.a);
    step(g, r.land);
    g.rng.chance = () => true;
    step(g, r.a);
    expect(g.s.exit?.kind).toBe('evac');
    expect(creaks(g)).toBe(1);
  });

  it('testing the ice from the bank is deterministic and right on days 21, 23 and 27', () => {
    const on = (day: number) => {
      const g = atDay(day);
      stand(g, deepRun(g).land);
      g.rng.chance = () => { throw new Error('no randomness in an ice test'); };
      return g;
    };
    expect(on(21).actionsHere().find((a) => a.id === 'icetest')).toBeUndefined(); // open water: nothing to test
    const thin = on(23);
    const t = thin.actionsHere().find((a) => a.id === 'icetest')!;
    expect(t.disabled).toBeUndefined();
    t.run();
    expect(thin.s.log.at(-1)!.text).toContain("It won't hold you");
    const solid = on(27);
    solid.actionsHere().find((a) => a.id === 'icetest')!.run();
    expect(solid.s.log.at(-1)!.text).toContain("It'll hold");
  });

  it('a bare-handed player can test with a stick, and needs one', () => {
    const kit = ['knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican', 'journal'];
    const g = atDay(23, kit);
    stand(g, deepRun(g).land);
    g.s.inv.stick = 0;
    expect(g.actionsHere().find((a) => a.id === 'icetest')!.disabled).toBe('Needs an axe, hatchet or a stick');
    g.gain('stick', 1);
    const a = g.actionsHere().find((a) => a.id === 'icetest')!;
    expect(a.disabled).toBeUndefined();
    a.run();
    expect(g.s.log.at(-1)!.text).toContain('stick');
  });
});
