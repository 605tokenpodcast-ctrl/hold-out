// #73: meadows went back to summer green on day 13 (the ground's autumn tint dropped to 0 when the
// leaf fall ended), and wind-scoured meadows showed green grass between the snow all winter.
import { describe, it, expect } from 'vitest';
import { generateWorld, Tile } from '../src/sim/world';
import { hashSeed } from '../src/sim/state';
import { CHUNK, GROUND_ART, GroundPainter, groundField, groundLookFor, type GroundLook } from '../src/game/art/ground';

const world = generateWorld(hashSeed('issue73'));
const field = groundField(world.tiles, world.w, world.h, world.seed);
const painter = new GroundPainter(field);
const PX = 16 * GROUND_ART; // painted pixels per tile

/** The chunk with the most meadow in it. */
function meadowChunk(): [number, number] {
  let best: [number, number] = [0, 0], most = -1;
  for (let cy = 0; cy * CHUNK < world.h; cy++) for (let cx = 0; cx * CHUNK < world.w; cx++) {
    let n = 0;
    for (let y = cy * CHUNK; y < Math.min(world.h, (cy + 1) * CHUNK); y++) for (let x = cx * CHUNK; x < Math.min(world.w, (cx + 1) * CHUNK); x++) if (world.tiles[y * world.w + x] === Tile.Meadow) n++;
    if (n > most) { most = n; best = [cx, cy]; }
  }
  return best;
}

/** Mean colour of the middle of every meadow tile in a chunk, optionally only where no snow lies. */
function meadowColour(cx: number, cy: number, look: GroundLook, keep: (x: number, y: number) => boolean = () => true, bareOnly = false) {
  const buf = painter.paint(cx, cy, look);
  const side = CHUNK * PX;
  let r = 0, g = 0, b = 0, n = 0;
  for (let ty = 0; ty < CHUNK; ty++) for (let tx = 0; tx < CHUNK; tx++) {
    const x = cx * CHUNK + tx, y = cy * CHUNK + ty;
    if (x >= world.w || y >= world.h || world.tiles[y * world.w + x] !== Tile.Meadow || !keep(x, y)) continue;
    for (let py = ty * PX + 8; py < (ty + 1) * PX - 8; py += 2) for (let px = tx * PX + 8; px < (tx + 1) * PX - 8; px += 2) {
      const i = (py * side + px) * 4;
      if (bareOnly && buf[i] + buf[i + 1] + buf[i + 2] > 560) continue; // snow
      r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; n++;
    }
  }
  return { r: r / n, g: g / n, b: b / n, n };
}

describe('#73 the ground through the seasons', () => {
  it('the season look only moves one way through a run', () => {
    let prev = groundLookFor(1);
    for (let d = 2; d <= 90; d++) {
      const l = groundLookFor(d);
      expect(l.autumn, `autumn on day ${d}`).toBeGreaterThanOrEqual(prev.autumn);
      expect(l.dormant, `dormant on day ${d}`).toBeGreaterThanOrEqual(prev.dormant);
      prev = l;
    }
    expect(groundLookFor(1).dormant).toBe(0);
    expect(groundLookFor(20).dormant).toBe(1);
  });

  it('meadow grass goes green to gold to straw from day 1 to 20, never back to green', () => {
    const [cx, cy] = meadowChunk();
    // Snow held off, to see the grass itself.
    const green = (d: number) => { const c = meadowColour(cx, cy, { ...groundLookFor(d), snow: 0 }); return c.g - c.r; };
    let prev = green(1);
    // Owner, Dec 17 (the scene fits the text): day 1 is "Late fall", so already less green than summer grass.
    expect(prev).toBeLessThan(0); // gold, not green
    for (let d = 2; d <= 20; d++) {
      const now = green(d);
      expect(now, `greener on day ${d} than the day before`).toBeLessThanOrEqual(prev + 0.5);
      prev = now;
    }
    expect(green(13)).toBeLessThanOrEqual(green(11));
    expect(green(11)).toBeLessThan(green(3));
    expect(prev).toBeLessThan(-8); // straw by day 20
  });

  it('wind-scoured meadows in deep winter show pale straw, not green, between the snow', () => {
    // Every chunk with open meadow: the grass showing through on day 36.
    let r = 0, g = 0, n = 0;
    for (let cy = 0; cy * CHUNK < world.h; cy++) for (let cx = 0; cx * CHUNK < world.w; cx++) {
      const c = meadowColour(cx, cy, groundLookFor(36), (x, y) => field.expo[y * world.w + x] > 0.7, true);
      if (c.n) { r += c.r * c.n; g += c.g * c.n; n += c.n; }
      if (n > 4000) break;
    }
    expect(n).toBeGreaterThan(200);
    expect(g / n - r / n).toBeLessThan(0);
  });
});
