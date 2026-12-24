// Animals the camera spots are drawn in the world (looks only): each one must stand somewhere it
// could really be, in view, and the same sighting must always put it in the same place.
import { describe, it, expect } from 'vitest';
import { generateWorld, Tile } from '../src/sim/world';
import { hashSeed } from '../src/sim/state';
import { HABITAT, spotFor, trackTrail, raidTrail, type CritterKind } from '../src/game/critter-spots';

const world = generateWorld(hashSeed('critter-test'), 2);
const tile = (x: number, y: number) => world.tiles[y * world.w + x];
const LAND = [Tile.Sand, Tile.Meadow, Tile.Forest, Tile.Bog] as number[];
const WET = [Tile.Water, Tile.Deep] as number[];
const KINDS = Object.keys(HABITAT) as CritterKind[];

/** Player positions spread over the map: some by water, some deep in the woods. */
const spots: [number, number][] = [];
for (let y = 8; y < world.h - 8; y += 9) for (let x = 8; x < world.w - 8; x += 9) if (LAND.includes(tile(x, y))) spots.push([x + 0.5, y + 0.5]);

describe('while you walk', () => {
  it('stops when you start work or open a menu, as in the 3D game (your breath, the animals and the ground signs go by it)', () => {
    const src = Object.values(import.meta.glob('../src/game/WorldScene.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
    expect(src).toMatch(/if \(g\.s\.exit \|\| this\.busy \|\| this\.ui\.paused\(\)\) \{ this\.walking = false;/);
  });
});

describe('where spotted animals stand', () => {
  it('puts each animal on ground it could be on, within view of the player', () => {
    const trees = new Set(world.objects.filter((o) => o.type === 'spruce' || o.type === 'birch' || o.type === 'snag').map((o) => o.y * world.w + o.x));
    let placed = 0;
    for (const [px, py] of spots) for (const kind of KINDS) {
      const s = spotFor(world, kind, px, py, 12345, { hasTree: (x, y) => trees.has(y * world.w + x) });
      if (!s) continue;
      placed++;
      const t = tile(s.x, s.y);
      const dx = s.x - Math.floor(px), dy = s.y - Math.floor(py);
      expect(Math.abs(dx)).toBeLessThanOrEqual(4);
      expect(dy).toBeGreaterThanOrEqual(-5); expect(dy).toBeLessThanOrEqual(3);
      if (kind === 'moose' || kind === 'fox' || kind === 'hare') expect(LAND).toContain(t);
      if (kind === 'loon') expect(WET).toContain(t);
      if (kind === 'owl') expect(trees.has(s.y * world.w + s.x)).toBe(true);
      if (kind === 'otter') expect(WET.includes(t) || t === Tile.Sand).toBe(true);
    }
    expect(placed).toBeGreaterThan(spots.length * 3);
  });

  it('never puts an animal on top of something built', () => {
    const [px, py] = spots[0];
    const s = spotFor(world, 'moose', px, py, 7)!;
    const again = spotFor(world, 'moose', px, py, 7, { blocked: (x, y) => x === s.x && y === s.y });
    expect(again).not.toEqual(s);
  });

  it('is the same every time for the same sighting', () => {
    for (const [px, py] of spots.slice(0, 40)) expect(spotFor(world, 'fox', px, py, 99)).toEqual(spotFor(world, 'fox', px, py, 99));
  });
});

describe('tracks and a bear raid', () => {
  it('lays fresh tracks across the chunk, only on ground that holds them', () => {
    let n = 0;
    for (let cy = 4; cy < 36; cy += 5) for (let cx = 4; cx < 36; cx += 5) {
      const prints = trackTrail(world, cx * 4, cy * 4, 4, cx * 100 + cy, 'deer');
      for (const p of prints) {
        expect([Tile.Meadow, Tile.Forest, Tile.Bog, Tile.Sand]).toContain(tile(Math.floor(p.x / 16), Math.floor(p.y / 16)));
        // The line crosses the chunk and runs on a couple of tiles either side.
        expect(p.x / 16).toBeGreaterThanOrEqual(cx * 4 - 2.2); expect(p.x / 16).toBeLessThanOrEqual(cx * 4 + 6.2);
      }
      n += prints.length;
    }
    expect(n).toBeGreaterThan(100);
    expect(trackTrail(world, 40, 40, 4, 5, 'moose')).toEqual(trackTrail(world, 40, 40, 4, 5, 'moose'));
  });

  it("brings the bear's prints into camp and out again", () => {
    const [px, py] = spots[Math.floor(spots.length / 2)];
    const cx = Math.floor(px), cy = Math.floor(py);
    const prints = raidTrail(world, cx, cy, 777);
    expect(prints.length).toBeGreaterThan(10);
    const close = prints.filter((p) => Math.hypot(p.x / 16 - cx - 0.5, p.y / 16 - cy - 0.5) < 2.2).length;
    expect(close).toBeGreaterThan(4);
    for (const p of prints) expect(LAND).toContain(tile(Math.floor(p.x / 16), Math.floor(p.y / 16)));
  });
});

describe('#92 animals in cover', () => {
  const trees = new Set(world.objects.filter((o) => o.type === 'spruce' || o.type === 'birch' || o.type === 'snag').map((o) => o.y * world.w + o.x));
  const cover = new Set(world.objects.filter((o) => ['spruce', 'birch', 'snag', 'bush'].includes(o.type)).map((o) => o.y * world.w + o.x));
  const opts = { hasTree: (x: number, y: number) => trees.has(y * world.w + x), cover: (x: number, y: number) => cover.has(y * world.w + x) };

  it('puts a moose or fox behind a tree or bush when there is one, never on a trunk, and the same spot every time', () => {
    let behind = 0, n = 0;
    for (const [px, py] of spots) for (const kind of ['moose', 'fox'] as const) {
      const s = spotFor(world, kind, px, py, 4242, opts);
      if (!s) continue;
      n++;
      expect(trees.has(s.y * world.w + s.x)).toBe(false);
      if (cover.has((s.y + 1) * world.w + s.x)) behind++;
      expect(spotFor(world, kind, px, py, 4242, opts)).toEqual(s);
    }
    expect(n).toBeGreaterThan(20);
    expect(behind / n).toBeGreaterThan(0.6);
  });

  it('leaves a hare out in the open', () => {
    let open = 0, n = 0;
    for (const [px, py] of spots) {
      const s = spotFor(world, 'hare', px, py, 99, opts);
      if (!s) continue;
      n++;
      if (!trees.has((s.y + 1) * world.w + s.x)) open++;
    }
    expect(open / n).toBeGreaterThan(0.9);
  });
});
