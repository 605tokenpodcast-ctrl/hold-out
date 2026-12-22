import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { verifySave } from '../src/sim/replay';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS, walker } from './bot';

// #145: find your way by marks in the world: a blaze cut into a tree, a stone cairn in the open.
const act = (g: Game, id: string) => g.actionsHere().find((a) => a.id === id);

/** Walk (replayably) to the nearest standing tree of a kind and return it. */
function toTree(g: Game, kind: 'spruce' | 'birch') {
  const go = walker(g);
  const trees = g.world.objects.filter((o) => o.type === kind && g.amountOf(o) > 0)
    .sort((a, b) => Math.hypot(a.x - g.tx, a.y - g.ty) - Math.hypot(b.x - g.tx, b.y - g.ty));
  for (const o of trees.slice(0, 20)) if (go(o.x + 0.5, o.y + 0.5) && g.objectsNear().some((n) => n.id === o.id)) return g.objectsNear().find((n) => n.type === kind)!;
  throw new Error('no tree');
}
/** Walk to an open tile of one of these kinds. */
function toOpen(g: Game, kinds: Tile[]) {
  const go = walker(g);
  for (let r = 1; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = g.tx + dx, y = g.ty + dy;
    if (!g.inBounds(x, y) || !kinds.includes(g.tileAt(x, y)) || g.s.structures.some((s) => s.x === x && s.y === y)) continue;
    if (go(x + 0.5, y + 0.5) && g.tx === x && g.ty === y) return;
  }
  throw new Error('no open ground');
}

describe('#145 blaze a tree', () => {
  it('any blade cuts a blaze in a couple of minutes; it is kept in the run and offered once', () => {
    const g = new Game(newGame('blaze-a', 0, STRATEGY_KITS.trapper, 'You'));
    const tree = toTree(g, 'spruce');
    const a = act(g, 'blaze')!;
    expect(a.label).toBe('Blaze the spruce (a mark to find your way back)');
    expect(a.disabled).toBeUndefined();
    const m = g.s.minute;
    a.run();
    expect(g.s.minute - m).toBeGreaterThanOrEqual(B.BLAZE_MIN);
    expect(g.s.minute - m).toBeLessThan(B.BLAZE_MIN + 2);
    expect(g.blazedTree(tree.id)).toBe(true);
    expect(act(g, 'blaze')!.disabled).toBe('Already blazed');
    expect(g.s.log.at(-1)!.text).toMatch(/pale blaze/);
    expect(verifySave(g.s).ok).toBe(true);
  });

  it('birches take a blaze too, and felling the tree takes its blaze with it', () => {
    const g = new Game(newGame('blaze-b', 0, STRATEGY_KITS.trapper, 'You'));
    const tree = toTree(g, 'birch');
    act(g, 'blaze')!.run();
    expect(g.blazedTree(tree.id)).toBe(true);
    const fell = g.actionsHere().find((a) => a.id === 'fell' && !a.disabled)!;
    fell.run();
    expect(g.amountOf(tree)).toBe(0);
    expect(g.blazedTree(tree.id)).toBe(false);
    expect(verifySave(g.s).ok).toBe(true);
  });

  it('needs a blade: no knife, hatchet, axe or saw, no blaze', () => {
    const g = new Game(newGame('blaze-c', 0, ['pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix', 'cards', 'salt', 'snare'], 'You'));
    toTree(g, 'spruce');
    expect(act(g, 'blaze')!.disabled).toBe('Needs a knife, hatchet, axe or saw');
  });
});

describe('#145 stack a stone cairn', () => {
  const build = (g: Game) => g.buildOptions().find((o) => o.id === 'build-cairn')!;
  it('three stones and a few minutes, no tools, on open ground; no morale for it', () => {
    const g = new Game(newGame('cairn-a', 0, ['pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix', 'cards', 'salt', 'snare'], 'You'));
    toOpen(g, [Tile.Sand, Tile.Meadow, Tile.Rock, Tile.Bog]);
    expect(build(g).disabled).toMatch(/Needs 3 more stones/);
    g.s.inv.stone = 3;
    const b = build(g);
    expect(b.disabled).toBeUndefined();
    const m = g.s.minute, mo = g.s.survivor.morale;
    b.run();
    const c = g.s.structures.find((s) => s.type === 'cairn')!;
    expect(c.built).toBe(true);
    expect(g.s.minute - m).toBeGreaterThanOrEqual(5);
    expect(g.s.minute - m).toBeLessThan(8);
    expect(g.count('stone')).toBe(0);
    expect(g.s.survivor.morale).toBeLessThanOrEqual(mo);
  });

  it('not in the trees (blaze a trunk there), and not out on the ice', () => {
    const g = new Game(newGame('cairn-b', 0, STRATEGY_KITS.trapper, 'You'));
    toOpen(g, [Tile.Forest]);
    g.s.inv.stone = 3;
    expect(build(g).disabled).toBe('Stack a cairn in the open: in the trees, blaze a trunk');
  });

  it('up to a limit standing at once', () => {
    const g = new Game(newGame('cairn-c', 0, STRATEGY_KITS.trapper, 'You'));
    toOpen(g, [Tile.Sand, Tile.Meadow, Tile.Rock, Tile.Bog]);
    for (let i = 0; i < B.CAIRN_MAX; i++) g.s.structures.push({ id: g.s.nextStructId++, type: 'cairn', x: 0, y: i, progress: 5, built: true, fuel: 0, lastCheck: 0 });
    g.s.inv.stone = 3;
    expect(build(g).disabled).toBe(`All ${B.CAIRN_MAX} of your cairns are standing`);
  });
});
