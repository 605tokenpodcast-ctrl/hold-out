// #52: how much of the map you see depends on the ground, high ground, the light and the weather.
import { describe, it, expect } from 'vitest';
import { Tile, type World, generateWorld } from '../src/sim/world';
import { hashSeed, newGame, FOG_CHUNK } from '../src/sim/state';
import { Game } from '../src/sim/game';
import { revealChunks, lookoutBonus, sightIn, SIGHT_CLOSE, type SightCond } from '../src/sim/sight';

const NOON: SightCond = { dark: 0, weather: 'clear' };
const NIGHT: SightCond = { dark: 1, weather: 'clear' };
const BLIZZARD: SightCond = { dark: 0, weather: 'blizzard' };

/** A 64×64 test world: one ground everywhere at one height, then painted in by `fn`. */
function flat(tile: Tile, h: number, fn?: (x: number, y: number) => { t?: Tile; h?: number } | void): World {
  const W = 64, tiles = new Uint8Array(W * W).fill(tile), heights = new Uint8Array(W * W).fill(h);
  if (fn) for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const r = fn(x, y);
    if (r?.t !== undefined) tiles[y * W + x] = r.t;
    if (r?.h !== undefined) heights[y * W + x] = r.h;
  }
  return { seed: 1, gen: 2, w: W, h: W, tiles, objects: [], drops: [], heights };
}
const cw = 16;
const chunkOf = (x: number, y: number) => Math.floor(y / 4) * cw + Math.floor(x / 4);

describe('#52 what you see depends on where you stand', () => {
  it('timber hems you in; meadow, rock and open ice see further, the ice furthest', () => {
    const n = (t: Tile) => revealChunks(flat(t, t === Tile.Water ? 0 : 2), 32, 32, NOON).length;
    expect(n(Tile.Forest)).toBeLessThan(n(Tile.Meadow));
    expect(n(Tile.Meadow)).toBeLessThan(n(Tile.Rock));
    expect(n(Tile.Rock)).toBeLessThan(n(Tile.Water));
    expect(n(Tile.Forest)).toBeLessThanOrEqual(9);
  });

  it('night and a blizzard close it in to about the chunk you are in, on any ground', () => {
    for (const t of [Tile.Forest, Tile.Meadow, Tile.Rock, Tile.Water]) {
      const w = flat(t, t === Tile.Water ? 0 : 2);
      for (const c of [NIGHT, BLIZZARD]) {
        const seen = revealChunks(w, 33, 33, c);
        for (const k of seen) expect(Math.hypot((k % cw) + 0.5 - 33.5 / 4, Math.floor(k / cw) + 0.5 - 33.5 / 4)).toBeLessThanOrEqual(SIGHT_CLOSE + 1e-9);
        expect(seen.length).toBeLessThanOrEqual(5);
      }
    }
    // Snow or rain take a little off; dusk is in between.
    expect(sightIn(3, { dark: 0, weather: 'snow' })).toBeLessThan(3);
    expect(sightIn(3, { dark: 0.5, weather: 'clear' })).toBeGreaterThan(SIGHT_CLOSE);
    expect(sightIn(3, { dark: 0.5, weather: 'clear' })).toBeLessThan(3);
  });

  it('always shows the chunk you stand in, and a fire still shows at night', () => {
    const w = flat(Tile.Meadow, 2);
    expect(revealChunks(w, 10, 10, BLIZZARD)).toContain(chunkOf(10, 10));
    const fire = { x: 18, y: 10 }; // two chunks off: out of night sight, in day sight
    expect(revealChunks(w, 10, 10, NIGHT)).not.toContain(chunkOf(18, 10));
    expect(revealChunks(w, 10, 10, { ...NIGHT, fires: [fire] })).toContain(chunkOf(18, 10));
  });

  it('from the shore you see across open water as far as from out on the ice', () => {
    // Timber on the west, a lake from x 20 east, more timber on the far shore at x 36+.
    const w = flat(Tile.Water, 0, (x) => (x < 20 || x >= 36 ? { t: Tile.Forest, h: 2 } : undefined));
    const shore = revealChunks(w, 19, 30, NOON);
    expect(shore).toContain(chunkOf(31, 30)); // three chunks out across the water
    expect(revealChunks(w, 19, 30, NOON)).not.toContain(chunkOf(19, 30 - 12)); // not three chunks into the timber
    expect(revealChunks(w, 10, 30, NOON)).not.toContain(chunkOf(31, 30)); // deep in the trees: no view
  });

  it('a knoll is a lookout; a valley and flat high ground are not', () => {
    const knoll = flat(Tile.Meadow, 2, (x, y) => (Math.hypot(x - 32, y - 32) < 3 ? { h: 6 } : undefined));
    const plain = flat(Tile.Meadow, 2);
    const valley = flat(Tile.Meadow, 4, (x, y) => (Math.hypot(x - 32, y - 32) < 6 ? { h: 1 } : undefined));
    const plateau = flat(Tile.Meadow, 6);
    const top = revealChunks(knoll, 32, 32, NOON).length, base = revealChunks(plain, 32, 32, NOON).length;
    expect(lookoutBonus(knoll, 32, 32)).toBeGreaterThan(1);
    expect(top).toBeGreaterThan(base);
    expect(lookoutBonus(valley, 32, 32)).toBe(0);
    expect(revealChunks(valley, 32, 32, NOON).length).toBeLessThanOrEqual(base);
    expect(lookoutBonus(plateau, 32, 32)).toBe(0);
    // High ground stacks with the conditions: a blizzard on the knoll is still a blizzard.
    expect(revealChunks(knoll, 32, 32, BLIZZARD).length).toBeLessThanOrEqual(5);
    expect(revealChunks(knoll, 32, 32, NIGHT).length).toBeLessThanOrEqual(5);
  });

  it('a ridge hides what is behind it, until you stand on it', () => {
    // A ridge wall (height 6) along x 34..35; you stand low (height 1) at x 31.
    const w = flat(Tile.Meadow, 1, (x) => (x === 34 || x === 35 ? { h: 6 } : undefined));
    const behind = chunkOf(38, 30), open = chunkOf(26, 30), further = chunkOf(22, 30);
    const seen = revealChunks(w, 31, 30, NOON);
    expect(seen).not.toContain(behind);
    expect(seen).toEqual(expect.arrayContaining([open, further]));
    expect(revealChunks(w, 34, 30, NOON)).toEqual(expect.arrayContaining([behind, open]));
  });

  it('the raised rim at the map edge is no lookout', () => {
    const rim = flat(Tile.Meadow, 2, (x) => (x < 4 ? { h: 6 } : undefined));
    expect(lookoutBonus(rim, 2, 32)).toBe(0);
  });

  it('is deterministic, draws no dice, and seen ground stays seen', () => {
    const src = import.meta.glob('../src/sim/{sight,nights}.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(src)).toHaveLength(2);
    for (const text of Object.values(src)) expect(text).not.toMatch(/Rng|rng\.|Math\.random/);
    const w = generateWorld(hashSeed('issue52'));
    expect(revealChunks(w, 80, 80, NOON)).toEqual(revealChunks(w, 80, 80, NOON));
    const g = new Game(newGame('issue52', 0, []));
    const rng = g.rng.state;
    g.explore();
    expect(g.rng.state).toBe(rng);
    const count = () => [...(g.s.explored ?? '')].filter((c) => c === '1').length;
    const before = count();
    expect(before).toBeGreaterThan(0);
    expect(g.isExplored(g.tx, g.ty)).toBe(true); // the drop point shows from the start
    g.advance(15 * 60, 1); // into the night
    expect(count()).toBeGreaterThanOrEqual(before);
    const g2 = new Game(newGame('issue52', 0, []));
    g2.advance(15 * 60, 1);
    expect(g2.s.explored).toBe(g.s.explored);
    expect(g2.s.rng).toBe(g.s.rng);
  });

  it('on a real map, timber shows less than rock or the open ice', () => {
    const w = generateWorld(hashSeed('issue52-map'));
    const avg: Partial<Record<Tile, number[]>> = {};
    for (let y = 6; y < w.h - 6; y += 5) for (let x = 6; x < w.w - 6; x += 5) {
      const t = w.tiles[y * w.w + x] as Tile;
      (avg[t] ??= []).push(revealChunks(w, x, y, NOON).length);
    }
    const m = (t: Tile) => avg[t]!.reduce((a, b) => a + b, 0) / avg[t]!.length;
    expect(m(Tile.Forest)).toBeLessThan(m(Tile.Meadow));
    expect(m(Tile.Meadow)).toBeLessThan(m(Tile.Rock));
    expect(m(Tile.Meadow)).toBeLessThan(m(Tile.Deep));
    expect(FOG_CHUNK).toBe(4);
  });
});
