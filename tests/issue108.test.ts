// #108: two fires (or snares) in reach. A tap acts on the one you tapped, and the replay must act on that one too.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { replay, setupOf, verifySave } from '../src/sim/replay';
import { walker } from './bot';
import { mayAct, inReach } from '../src/game/tap';
import { Tile } from '../src/sim/world';

const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];

/** Gathers deadfall and birch bark the honest way until there's enough for two fires. */
function stockUp(g: Game, walk: (x: number, y: number) => boolean, sticks: number, bark: number) {
  for (let tries = 0; tries < 30 && (g.count('stick') < sticks || g.count('bark') < bark); tries++) {
    const want = g.count('stick') < sticks ? 'deadfall' : 'birch';
    const used = new Set<number>();
    const o = g.world.objects
      .filter((o) => o.type === want && g.amountOf(o) > 0 && !used.has(o.id) && g.canWalk(o.x, o.y + 1))
      .sort((a, b) => Math.hypot(a.x - g.s.x, a.y - g.s.y) - Math.hypot(b.x - g.s.x, b.y - g.s.y))[0];
    if (!o) break;
    walk(o.x + 0.5, o.y + 1.2);
    const a = g.actionsHere().find((a) => a.id === (want === 'deadfall' ? 'deadfall' : 'bark') && !a.disabled);
    if (a) a.run(); else used.add(o.id);
  }
}

/** Two built fires two tiles apart on open land near the drop, and the survivor between them, nearer the first. */
function twoFires(seed: string) {
  const g = new Game(newGame(seed, 0, KIT));
  const walk = walker(g);
  stockUp(g, walk, 20, 3);
  // A row of three walkable land tiles without a fire or shelter on it.
  let spot: { x: number; y: number } | null = null;
  for (let r = 0; r < 12 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
    const x = Math.floor(g.s.x) + dx, y = Math.floor(g.s.y) + dy;
    if ([0, 1, 2].every((k) => g.canWalk(x + k, y) && g.tileAt(x + k, y) > 1)) spot = { x, y };
  }
  expect(spot).not.toBeNull();
  const fire = () => { const b = g.buildOptions().find((o) => o.id === 'build-campfire')!; expect(b.disabled).toBeUndefined(); b.run(); };
  walk(spot!.x + 0.5, spot!.y + 0.5); fire();
  walk(spot!.x + 2.5, spot!.y + 0.5); fire();
  // A fire that didn't catch: keep at it, as a player would.
  for (let k = 0; k < 6; k++) { const w = g.actionsHere().find((a) => a.id === 'work' && !a.disabled); if (!w) break; w.run(); }
  const fires = g.s.structures.filter((s) => s.type === 'campfire');
  expect(fires).toHaveLength(2);
  for (const f of fires) expect(f.built).toBe(true);
  walk(spot!.x + 1.35, spot!.y + 0.5); // between them, nearer the first
  const [a, b] = [...fires].sort((p, q) => Math.hypot(p.x + 0.5 - g.s.x, p.y + 0.5 - g.s.y) - Math.hypot(q.x + 0.5 - g.s.x, q.y + 0.5 - g.s.y));
  return { g, walk, near: a, far: b, spot: spot! };
}

const fuelOf = (sts: Structure[], id: number) => sts.find((s) => s.id === id)!.fuel;

describe('#108: two of a kind in reach', () => {
  it('the menu never offers a row the replay would run on the other one', () => {
    const { g } = twoFires('fire2-0');
    const rows = g.actionsHere().filter((a) => a.st !== undefined).map((a) => `${a.id}|${a.label}`);
    expect(new Set(rows).size).toBe(rows.length);
  });

  it('a tapped fire that is not the nearest one gets no menu until you walk to it', () => {
    const { g, walk, near, far } = twoFires('fire2-0');
    expect(inReach(g, 'st', far.id)).toBe(false); // in reach, but the other fire is nearer
    expect(mayAct(g, 'st', far.id)).toEqual([]);
    walk(far.x + 0.5, far.y + 0.5);
    expect(inReach(g, 'st', far.id)).toBe(true);
    const menu = mayAct(g, 'st', far.id);
    expect(menu.length).toBeGreaterThan(0);
    const add = menu.find((a) => a.id.startsWith('fuel') && !a.disabled)!;
    const before = { far: far.fuel, near: near.fuel };
    add.run();
    expect(far.fuel).toBeGreaterThan(before.far); // the tapped fire took the wood
    expect(near.fuel).toBeLessThanOrEqual(before.near);
    const r = replay(setupOf(g.s), g.s.inputs!);
    expect(r.failedAt).toBeNull();
    expect(fuelOf(r.game.s.structures, far.id)).toBe(far.fuel);
    expect(fuelOf(r.game.s.structures, near.id)).toBe(near.fuel);
    expect(verifySave(g.s).ok).toBe(true);
  });

  it('two snares in the same state: the tapped one is the one that replays', () => {
    const g = new Game(newGame('snare2-0', 0, KIT));
    const walk = walker(g);
    stockUp(g, walk, 6, 1);
    // Find forest cover with two free tiles side by side.
    let spot: { x: number; y: number } | null = null;
    for (let r = 0; r < 20 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
      const x = Math.floor(g.s.x) + dx, y = Math.floor(g.s.y) + dy;
      if ([0, 1, 2].every((k) => g.canWalk(x + k, y) && g.tileAt(x + k, y) === Tile.Forest)) spot = { x, y };
    }
    const setSnare = (x: number) => {
      walk(x + 0.5, spot!.y + 0.5);
      const b = g.buildOptions().find((o) => o.id === 'build-snare')!;
      if (b.disabled) return false;
      b.run(); return true;
    };
    expect(setSnare(spot!.x) && setSnare(spot!.x + 1)).toBe(true);
    const snares = g.s.structures.filter((s) => s.type === 'snare');
    walk(spot!.x + 0.3, spot!.y + 0.5);
    const far = snares.find((s) => s.x === spot!.x + 1)!;
    expect(mayAct(g, 'st', far.id)).toEqual([]);
    const rows = g.actionsHere().filter((a) => a.st !== undefined).map((a) => `${a.id}|${a.label}`);
    expect(new Set(rows).size).toBe(rows.length);
    walk(far.x + 0.5, far.y + 0.5);
    expect(mayAct(g, 'st', far.id).length).toBeGreaterThan(0);
    expect(verifySave(g.s).ok).toBe(true);
  });
});
