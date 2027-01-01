import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, hashSeed, worldFor } from '../src/sim/state';
import { Tile, WORLD_GEN, isWater, type World } from '../src/sim/world';

/**
 * Owner, Jan 1 2027: a few starts dropped you on a small islet with next to no wood in reach. The fairness check
 * counted what stood within 12 tiles as the crow flies, over the water and all. Now it counts what you can walk to.
 */
const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
/** [seed, slot] of starts found on islets in play-testing (Dec 24) and in a count of 303 maps (Jan 1). */
const ISLETS: [string, number][] = [['dr111', 1], ['dr111', 9], ['dr149', 1], ['tc12', 0], ['q32', 5], ['q68', 11], ['q146', 4], ['q211', 9]];

/** What stands within 12 tiles of a start and within `far` steps of it on foot (four ways, as walking goes), and how much land it's on. */
function onFoot(w: World, d: { x: number; y: number }, far = 24) {
  const dist = new Int32Array(w.w * w.h).fill(-1), q = [d.y * w.w + d.x];
  dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++) for (const k of [q[h] + 1, q[h] - 1, q[h] + w.w, q[h] - w.w]) {
    if (k < 0 || k >= dist.length || Math.abs((k % w.w) - (q[h] % w.w)) > 1 || dist[k] >= 0 || w.tiles[k] === Tile.Water || w.tiles[k] === Tile.Deep) continue;
    dist[k] = dist[q[h]] + 1; q.push(k);
  }
  const n = { trees: 0, wood: 0, food: 0, land: q.length };
  for (const o of w.objects) {
    const s = dist[o.y * w.w + o.x];
    if (s < 0 || s > far || Math.hypot(o.x - d.x, o.y - d.y) > 12) continue;
    if (o.type === 'spruce' || o.type === 'birch') n.trees++; else if (o.type === 'deadfall') n.wood++;
    else if (o.type === 'bush' || o.type === 'cattail' || o.type === 'mushroom') n.food++;
  }
  return n;
}

describe('a fair start is measured on foot', () => {
  it('the starts that were on islets now stand on the mainland, with timber, firewood and food in walking reach', () => {
    for (const [seed, slot] of ISLETS) {
      const was = worldFor(hashSeed(seed), 2), now = worldFor(hashSeed(seed), WORLD_GEN), why = `${seed} start ${slot}`;
      const a = onFoot(was, was.drops[slot]), b = onFoot(now, now.drops[slot]);
      expect(a.trees < 35 || a.land < 200, `${why} was poor`).toBe(true);
      expect(b.land, why).toBeGreaterThan(10_000);
      expect(b.trees, why).toBeGreaterThanOrEqual(35); expect(b.wood, why).toBeGreaterThanOrEqual(8); expect(b.food, why).toBeGreaterThanOrEqual(10);
      const d = now.drops[slot];
      expect(isWater(now.tiles[d.y * now.w + d.x]), why).toBe(false);
      expect(now.objects.some((o) => o.x === d.x && o.y === d.y), `${why}: nothing stands on it`).toBe(false);
      expect(Math.min(...now.drops.filter((_, k) => k !== slot).map((o) => Math.hypot(o.x - d.x, o.y - d.y))), `${why}: not on top of anyone`).toBeGreaterThan(8);
    }
  });

  it('only the poor starts move: everyone else on the map, and the land itself, is as it was', () => {
    for (const seed of ['dr111', 'tc12', 'alpha']) {
      const was = worldFor(hashSeed(seed), 2), now = worldFor(hashSeed(seed), WORLD_GEN), moved = new Set(ISLETS.filter(([s]) => s === seed).map(([, k]) => k));
      expect(Array.from(now.tiles)).toEqual(Array.from(was.tiles));
      expect(now.drops).toHaveLength(12);
      was.drops.forEach((d, k) => { if (!moved.has(k)) expect(now.drops[k], `${seed} start ${k}`).toEqual(d); else expect(now.drops[k]).not.toEqual(d); });
      if (!moved.size) expect(now.objects).toEqual(was.objects);
    }
  });

  it('a run already under way stays where it was dropped, on the map it began on', () => {
    const s = newGame('tc12', 0, KIT); expect(s.worldGen).toBe(WORLD_GEN);
    const old = worldFor(s.seed, 2).drops[0], g = new Game({ ...s, worldGen: 2, x: old.x + 0.5, y: old.y + 0.5 });
    expect(g.world.gen).toBe(2); expect(g.world.drops[0]).toEqual(old); expect([g.tx, g.ty]).toEqual([old.x, old.y]);
  });
});
