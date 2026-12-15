// #104: no camp out on the frozen lake. Tip-ups and the gill net still work as before.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { iceState } from '../src/sim/climate';

const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'pemmican'];

function onLake(day: number) {
  const g = new Game(newGame('ICE', 2, KIT));
  g.s.minute = (day - 1) * 1440 + 12 * 60;
  Object.assign(g.s.inv, { stick: 99, bark: 9, log: 99, bough: 99, moss: 99, stone: 99, cordage: 20 });
  // A lake tile at least 2 tiles from any shore.
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) {
    let open = true;
    for (let dy = -2; dy <= 2 && open; dy++) for (let dx = -2; dx <= 2 && open; dx++) if (g.tileAt(x + dx, y + dy) > Tile.Water) open = false;
    if (open) { g.s.x = x + 0.5; g.s.y = y + 0.5; return g; }
  }
  throw new Error('no lake');
}

describe('#104: can\'t build on the ice', () => {
  for (const day of [23, 30]) {
    it(`day ${day} (${iceState(day)} ice): no fire, shelter or cabin out on the lake`, () => {
      const g = onLake(day);
      expect(g.lakeFrozen()).toBe(true);
      expect(g.canWalk(g.tx, g.ty)).toBe(true);
      for (const id of ['build-campfire', 'build-leanto', 'build-debris', 'build-aframe', 'build-cabin', 'build-snare']) {
        const b = g.buildOptions().find((o) => o.id === id)!;
        expect(b.disabled, id).toBe('Can\'t build on the ice');
      }
    });
  }

  it('on the shore you can still build', () => {
    const g = onLake(30);
    // Walk back to the nearest land tile.
    let best: [number, number] | null = null;
    for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) {
      if (g.tileAt(x, y) !== Tile.Sand && g.tileAt(x, y) !== Tile.Meadow) continue;
      if (!best || Math.hypot(x - g.s.x, y - g.s.y) < Math.hypot(best[0] - g.s.x, best[1] - g.s.y)) best = [x, y];
    }
    g.s.x = best![0] + 0.5; g.s.y = best![1] + 0.5;
    expect(g.buildOptions().find((o) => o.id === 'build-campfire')!.disabled).toBeUndefined();
  });
});
