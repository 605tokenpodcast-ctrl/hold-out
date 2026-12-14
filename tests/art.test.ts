// The painted ground (src/game/art) must agree with the map the sim plays on, and chunks must
// join without seams.
import { describe, it, expect } from 'vitest';
import { generateWorld, Tile } from '../src/sim/world';
import { hashSeed } from '../src/sim/state';
import { CHUNK, CHUNK_PX, GROUND_ART, GroundPainter, groundField, chunkBudget, axisChunks, MIN_CHUNKS } from '../src/game/art/ground';
import { hasInterior } from '../src/game/interior-kinds';

const TS = 16, PER = TS * GROUND_ART;
const world = generateWorld(hashSeed('art-test'), 2);
const painter = new GroundPainter(groundField(world.tiles, world.w, world.h, world.seed));
const look = { snow: 0, ice: 'open' as const, autumn: 0, dormant: 0, preFreeze: 0 };
const isWater = (t: number) => t === Tile.Deep || t === Tile.Water || t === Tile.Creek;

/** Water is blue-dominant in the open-water palette; land never is. */
function wet(buf: Uint8ClampedArray, px: number, py: number) {
  const o = (py * CHUNK_PX + px) * 4;
  return buf[o + 2] > buf[o] + 12 && buf[o + 2] >= buf[o + 1] - 4;
}

describe('painted ground', () => {
  // Find a chunk with both water and land in it.
  let cx = 0, cy = 0;
  outer: for (cy = 0; cy < world.h / CHUNK; cy++) for (cx = 0; cx < world.w / CHUNK; cx++) {
    let w = 0;
    for (let y = 0; y < CHUNK; y++) for (let x = 0; x < CHUNK; x++) if (isWater(world.tiles[(cy * CHUNK + y) * world.w + cx * CHUNK + x])) w++;
    if (w > 40 && w < 200) break outer;
  }
  const buf = painter.paint(cx, cy, look);

  it('shows water exactly where the map has water, at every tile centre', () => {
    let wrong = 0;
    for (let y = 0; y < CHUNK; y++) for (let x = 0; x < CHUNK; x++) {
      const t = world.tiles[(cy * CHUNK + y) * world.w + cx * CHUNK + x];
      if (wet(buf, x * PER + PER / 2, y * PER + PER / 2) !== isWater(t)) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it('joins the next chunk without a seam', () => {
    const right = painter.paint(cx + 1, cy, look);
    let diff = 0;
    for (let py = 0; py < CHUNK_PX; py++) {
      const a = (py * CHUNK_PX + CHUNK_PX - 1) * 4, b = (py * CHUNK_PX) * 4;
      diff += Math.abs(buf[a] - right[b]) + Math.abs(buf[a + 1] - right[b + 1]) + Math.abs(buf[a + 2] - right[b + 2]);
    }
    // Neighbouring texels differ a little (grain), never by a hard line.
    expect(diff / CHUNK_PX / 3).toBeLessThan(14);
  });

  it('paints the same chunk the same way every time', () => {
    expect(painter.paint(cx, cy, look)).toEqual(buf);
  });

  it('only enclosed shelters have an inside', () => {
    expect(['debris', 'aframe', 'cabin'].every(hasInterior)).toBe(true);
    expect(['leanto', 'campfire', 'rack'].some(hasInterior)).toBe(false);
  });
});

// #51: a cap smaller than the chunks a big monitor wants made the layer evict and repaint the
// same chunks every frame. The budget must cover everything the view and its margin touch.
describe('ground chunk budget', () => {
  const wanted = (w: number, h: number) => axisChunks(w) * axisChunks(h);
  it('keeps the old 24 on phones and small windows', () => {
    for (const [w, h] of [[195, 332], [427, 267], [640, 360]]) expect(chunkBudget(w, h)).toBe(MIN_CHUNKS);
  });
  it('covers the whole wanted area on ultrawide and 4K laptops-zoom views', () => {
    // 3440x1440 and 3840x2160 monitors at laptop zoom 3 see 1147x480 and 1280x720 world px.
    for (const [w, h] of [[1147, 480], [1280, 720], [1280, 800], [1720, 720]]) {
      expect(chunkBudget(w, h)).toBeGreaterThanOrEqual(wanted(w, h));
      expect(chunkBudget(w, h)).toBeLessThanOrEqual(48);
    }
  });
  it('past 48 keeps at least what is on screen', () => {
    const w = 3440, h = 1440, onScreen = (Math.ceil(w / 256) + 1) * (Math.ceil(h / 256) + 1);
    expect(chunkBudget(w, h)).toBeGreaterThanOrEqual(onScreen);
  });
});
