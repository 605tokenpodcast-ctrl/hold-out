// #64 hare runs and bird sign in the snow: the small-game trails the snare odds already assume.
// Looks only (critter-spots is Phaser-free): runs only in snare cover, never in open meadow.
import { describe, it, expect } from 'vitest';
import { generateWorld, Tile } from '../src/sim/world';
import { hashSeed, FOG_CHUNK } from '../src/sim/state';
import { hareChunk, hareRun, birdSign, birdSignChunk, HARE_SHARE, BIRD_SIGN_SHARE } from '../src/game/critter-spots';

const seed = hashSeed('hare-runs');
const world = generateWorld(seed, 2);
const tile = (x: number, y: number) => world.tiles[y * world.w + x];
const cw = Math.ceil(world.w / FOG_CHUNK), chh = Math.ceil(world.h / FOG_CHUNK);
const chunks: { chunk: number; x0: number; y0: number; cover: number }[] = [];
for (let cy = 0; cy < chh; cy++) for (let cx = 0; cx < cw; cx++) {
  const x0 = cx * FOG_CHUNK, y0 = cy * FOG_CHUNK;
  let cover = 0;
  for (let y = y0; y < y0 + FOG_CHUNK; y++) for (let x = x0; x < x0 + FOG_CHUNK; x++) if (x < world.w && y < world.h && (tile(x, y) === Tile.Forest || tile(x, y) === Tile.Bog)) cover++;
  chunks.push({ chunk: cy * cw + cx, x0, y0, cover: cover / (FOG_CHUNK * FOG_CHUNK) });
}

describe('#64 hare runs', () => {
  it('only in good snare cover, about a third of those chunks', () => {
    const covered = chunks.filter((c) => c.cover >= 0.4), open = chunks.filter((c) => c.cover < 0.4);
    const runs = covered.filter((c) => hareChunk(world, seed, c.chunk, c.x0, c.y0, FOG_CHUNK)).length;
    expect(runs / covered.length).toBeGreaterThan(HARE_SHARE - 0.08);
    expect(runs / covered.length).toBeLessThan(HARE_SHARE + 0.08);
    for (const c of open) expect(hareChunk(world, seed, c.chunk, c.x0, c.y0, FOG_CHUNK)).toBe(false);
  });

  it('the prints lie on forest and bog only, packed along one path in both directions', () => {
    let total = 0;
    for (const c of chunks.filter((c) => c.cover >= 0.8).slice(0, 40)) {
      const p = hareRun(world, c.x0, c.y0, FOG_CHUNK, c.chunk);
      expect(hareRun(world, c.x0, c.y0, FOG_CHUNK, c.chunk)).toEqual(p);
      for (const q of p) expect([Tile.Forest, Tile.Bog]).toContain(tile(Math.floor(q.x / 16), Math.floor(q.y / 16)));
      total += p.length;
    }
    expect(total / 40).toBeGreaterThan(8); // a well-used run, not a stray line
  });
});

describe('#64 grouse and ptarmigan sign', () => {
  it('a quarter of chunks; a short line of 3-toed prints ending in a snow roost', () => {
    const n = chunks.filter((c) => birdSignChunk(seed, c.chunk)).length;
    expect(n / chunks.length).toBeGreaterThan(BIRD_SIGN_SHARE - 0.06);
    expect(n / chunks.length).toBeLessThan(BIRD_SIGN_SHARE + 0.06);
    let roosts = 0;
    for (const c of chunks.filter((c) => c.cover >= 0.8).slice(0, 30)) {
      const p = birdSign(world, c.x0, c.y0, FOG_CHUNK, c.chunk);
      for (const q of p.filter((q) => !q.roost)) expect([Tile.Forest, Tile.Meadow, Tile.Bog]).toContain(tile(Math.floor(q.x / 16), Math.floor(q.y / 16)));
      if (p.length && p[p.length - 1].roost) { roosts++; expect(p.length).toBeGreaterThan(8); }
    }
    expect(roosts).toBeGreaterThan(15);
  });

  it('the roost lies in open snow where a tree crown would not hide it', () => {
    const open = (x: number, y: number) => (x * 3 + y * 5) % 4 === 0; // a stand-in for "no tree over it"
    let roosts = 0;
    for (const c of chunks.filter((c) => c.cover >= 0.8).slice(0, 30)) {
      const p = birdSign(world, c.x0, c.y0, FOG_CHUNK, c.chunk, open);
      const last = p[p.length - 1];
      if (last?.roost) { roosts++; expect(open(Math.floor(last.x / 16), Math.floor(last.y / 16))).toBe(true); }
      expect(p.filter((q) => q.roost).length).toBeLessThanOrEqual(1);
    }
    expect(roosts).toBeGreaterThan(10);
  });
});
