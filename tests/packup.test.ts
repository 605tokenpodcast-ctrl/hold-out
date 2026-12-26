import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { isWater } from '../src/sim/world';
import { verifySave } from '../src/sim/replay';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS, walker } from './bot';
import { menuRows, suggest } from '../src/ui/menu';

/**
 * Owner, Dec 16: "Is there a way to destroy a campfire you no longer want? Is there a way to move the
 * gill net once you place it?" There wasn't. Now a fire can be put out and scattered, and the net
 * pulled up and set again somewhere else.
 */
const KIT = STRATEGY_KITS.fisher; // has the net
const fresh = (seed = 'packup-a') => new Game(newGame(seed, 0, KIT, 'You'));
const act = (g: Game, id: string) => g.actionsHere().find((a) => a.id === id);

/** Walks (replayably) to a land tile on the shore and returns the walker for later moves. */
function toShore(g: Game) {
  const go = walker(g);
  for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = g.tx + dx, y = g.ty + dy;
    if (!g.inBounds(x, y) || !g.canWalk(x, y) || isWater(g.tileAt(x, y))) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWater(g.tileAt(x + a, y + b)))) continue;
    if (go(x + 0.5, y + 0.5) && g.waterNear()) return go;
  }
  throw new Error('no shore');
}
const setNet = (g: Game) => {
  const b = g.buildOptions().find((o) => o.id === 'build-gillnet');
  expect(b?.disabled).toBeUndefined();
  b!.run();
  return g.s.structures.find((s) => s.type === 'gillnet')!;
};

describe('putting out a fire you don\'t want', () => {
  it('a burning fire can be put out and scattered; it\'s gone, and the time passes', () => {
    const g = fresh();
    g.s.inv.stick = 10; g.s.inv.bark = 2;
    g.buildOptions().find((o) => o.id === 'build-campfire')!.run();
    let fire = g.s.structures.find((s) => s.type === 'campfire')!;
    while (!fire.built) act(g, 'work')!.run();
    fire = g.s.structures.find((s) => s.type === 'campfire')!;
    expect(fire.fuel).toBeGreaterThan(0);
    const a = act(g, 'putout')!;
    expect(a.label).toBe('Put the fire out and scatter it');
    expect(a.disabled).toBeUndefined();
    const m = g.s.minute;
    a.run();
    expect(g.s.structures.some((s) => s.type === 'campfire')).toBe(false);
    expect(g.s.minute - m).toBeGreaterThanOrEqual(B.PUT_OUT_MIN);
    expect(g.s.log.at(-1)!.text).toMatch(/kick (snow and )?dirt over the fire/); // #124: snow only once it lies
    // A new fire can go here again.
    g.s.inv.stick = 10; g.s.inv.bark = 2;
    expect(g.buildOptions().find((o) => o.id === 'build-campfire')!.disabled).toBeUndefined();
  });

  it('a cold pit, or a fire you never got lit, can be cleared too', () => {
    const g = fresh('packup-b');
    const pit: Structure = { id: g.s.nextStructId++, type: 'campfire', x: g.tx, y: g.ty, progress: 30, built: true, fuel: 0, lastCheck: 0 };
    g.s.structures.push(pit);
    expect(act(g, 'putout')!.label).toBe('Clear away the fire pit');
    pit.coals = 60;
    expect(act(g, 'putout')!.label).toBe('Douse the coals and scatter the fire pit');
    pit.coals = 0; pit.built = false; pit.progress = 10;
    expect(g.actionsHere().map((a) => a.id)).toEqual(expect.arrayContaining(['work', 'putout']));
    act(g, 'putout')!.run();
    expect(g.s.structures).not.toContain(pit);
  });
});

describe('moving the gill net', () => {
  it('pull it up, then set it again from the Build menu; its dirt comes with it; it all replays', () => {
    const g = fresh('packup-c');
    toShore(g);
    const net = setNet(g);
    expect(g.s.gear.nets).toBe(0);
    expect(g.buildOptions().find((o) => o.id === 'build-gillnet')!.disabled).toBe('Your net is already set');
    net.foul = 2;
    const pull = act(g, 'netup')!;
    expect(pull.label).toBe('Pull up the gill net to set it somewhere else');
    expect(pull.disabled).toBeUndefined();
    const wet = g.s.survivor.wetness;
    pull.run();
    expect(g.s.structures.some((s) => s.type === 'gillnet')).toBe(false);
    expect(g.s.gear.nets).toBe(1);
    expect(g.s.survivor.wetness).toBeGreaterThan(wet);
    // Set it again: no cordage needed (it's your net), and still as fouled as when you pulled it.
    const again = setNet(g);
    expect(g.s.gear.nets).toBe(0);
    expect(again.foul).toBe(2);
    expect(g.s.netFoul).toBeUndefined();
    expect(verifySave(g.s).ok).toBe(true);
  });

  it('a knotted replacement net moves the same way (it isn\'t lost by pulling it)', () => {
    const g = fresh('packup-d');
    toShore(g);
    setNet(g);
    g.s.gear.nets = 0; // as if this were the cordage net after a storm took the first
    act(g, 'netup')!.run();
    expect(g.s.gear.nets).toBe(1);
    const b = g.buildOptions().find((o) => o.id === 'build-gillnet')!;
    expect(b.disabled).toBeUndefined(); // no 6 cordage asked for
  });

  it('frozen into the ice it won\'t come up until you chop a hole above it, and then it can\'t go back', () => {
    const g = fresh('packup-e');
    toShore(g);
    const net = setNet(g);
    g.s.minute += 30 * 1440; // deep winter: the lake is solid
    expect(g.lakeFrozen()).toBe(true);
    const pull = act(g, 'netup')!;
    expect(pull.label).toBe('Pull the gill net up through the hole (it can\'t be set again under the ice)');
    expect(pull.disabled).toBe('It\'s frozen into the ice. Chop a hole right above it first');
    g.s.iceHoles.push(g.idx(net.x, net.y));
    (g.s.iceUsed ??= {})[g.idx(net.x, net.y)] = g.s.minute;
    expect(g.holeOpen(g.idx(net.x, net.y))).toBe(true);
    expect(act(g, 'netup')!.disabled).toBeUndefined();
    act(g, 'netup')!.run();
    expect(g.s.gear.nets).toBe(1);
    expect(g.buildOptions().find((o) => o.id === 'build-gillnet')!.disabled).toBe('Stand next to open water');
  });

  it('the E hint never suggests pulling the net or scattering the fire', () => {
    // Standing over your net by your fire, both could be packed up; the hint names some other job. (#125: nor pulling a snare.)
    const g = fresh('packup-hint');
    toShore(g);
    g.s.inv.stick = 10; g.s.inv.bark = 2;
    g.buildOptions().find((o) => o.id === 'build-campfire')!.run();
    setNet(g);
    const rows = menuRows(g, g.actionsHere());
    const packing = rows.filter((r) => r.group === 'packup' && !r.disabled).map((r) => r.action!.id);
    expect(packing).toEqual(expect.arrayContaining(['putout', 'netup']));
    expect(packing).not.toContain(suggest(rows)?.action?.id);
    expect(suggest(rows)).not.toBeNull();
    // And when packing up is all there is to do, it names nothing.
    expect(suggest(rows.filter((r) => r.group === 'packup'))).toBeNull();
  });
});
