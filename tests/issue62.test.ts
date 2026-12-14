// #62 ice you can read (black thin ice over deep water, milky in the shallows, skim ice before
// freeze-up) and #79 ice you can hear (hollow thin-ice steps, booms on cold nights).
import { describe, it, expect } from 'vitest';
import { generateWorld, Tile } from '../src/sim/world';
import { hashSeed } from '../src/sim/state';
import { CHUNK, GROUND_ART, GroundPainter, groundField, groundLookFor } from '../src/game/art/ground';
import { surfaceAt, STEP, iceBooms } from '../src/ui/sound-mix';

const world = generateWorld(hashSeed('issue62'));
const field = groundField(world.tiles, world.w, world.h, world.seed);
const painter = new GroundPainter(field);
const PX = 16 * GROUND_ART;
const at = (x: number, y: number) => world.tiles[y * world.w + x];

/** A chunk holding both deep water and shallow water away from the shore. */
function lakeChunk(): [number, number] {
  let best: [number, number] = [0, 0], score = -1;
  for (let cy = 0; cy * CHUNK < world.h; cy++) for (let cx = 0; cx * CHUNK < world.w; cx++) {
    let d = 0, w = 0;
    for (let y = cy * CHUNK; y < Math.min(world.h, (cy + 1) * CHUNK); y++) for (let x = cx * CHUNK; x < Math.min(world.w, (cx + 1) * CHUNK); x++) {
      if (at(x, y) === Tile.Deep) d++; else if (at(x, y) === Tile.Water) w++;
    }
    if (Math.min(d, w) > score) { score = Math.min(d, w); best = [cx, cy]; }
  }
  return best;
}

/** Mean brightness at the middle of tiles of a kind whose whole 3x3 is that kind (no blending). */
function brightness(buf: Uint8ClampedArray, cx: number, cy: number, kind: Tile): number {
  const side = CHUNK * PX;
  let sum = 0, n = 0;
  for (let ty = 1; ty < CHUNK - 1; ty++) for (let tx = 1; tx < CHUNK - 1; tx++) {
    const x = cx * CHUNK + tx, y = cy * CHUNK + ty;
    if (x + 1 >= world.w || y + 1 >= world.h) continue;
    let pure = true;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) !== kind) pure = false;
    if (!pure) continue;
    for (let py = ty * PX + 10; py < (ty + 1) * PX - 10; py += 3) for (let px = tx * PX + 10; px < (tx + 1) * PX - 10; px += 3) {
      const i = (py * side + px) * 4;
      sum += (buf[i] + buf[i + 1] + buf[i + 2]) / 3; n++;
    }
  }
  return sum / n;
}

describe('#62 ice you can read', () => {
  it('on day 24, thin ice over deep water is dark and over the shallows milky, at a glance', () => {
    const [cx, cy] = lakeChunk();
    const buf = painter.paint(cx, cy, groundLookFor(24, 12));
    const deep = brightness(buf, cx, cy, Tile.Deep), shallow = brightness(buf, cx, cy, Tile.Water);
    expect(shallow - deep).toBeGreaterThan(90);
    expect(deep).toBeLessThan(70);
    expect(shallow).toBeGreaterThan(150);
  });

  it('solid ice still looks like solid ice everywhere', () => {
    const [cx, cy] = lakeChunk();
    const buf = painter.paint(cx, cy, groundLookFor(40, 12));
    expect(brightness(buf, cx, cy, Tile.Deep)).toBeGreaterThan(150);
  });

  it('skim ice comes on the three mornings before freeze-up only, and is gone by afternoon', () => {
    expect([18, 19, 20, 21, 22].map((d) => groundLookFor(d, 7).preFreeze)).toEqual([0, 0.25, 0.5, 0.75, 0]);
    expect(groundLookFor(20, 15).preFreeze).toBe(0);
    expect(groundLookFor(20, 7).ice).toBe('open'); // the sim's water is still water
  });

  it('skim ice only rims the shore: open water further out is painted the same', () => {
    // Only chunks holding both shore water and water well out from it: painting is the slow
    // part (the build server is ~3x slower than a laptop), and dry chunks prove nothing here.
    const chunks: [number, number][] = [];
    for (let cy = 0; cy * CHUNK < world.h; cy++) for (let cx = 0; cx * CHUNK < world.w; cx++) {
      let shore = 0, far = 0;
      for (let y = cy * CHUNK; y < Math.min(world.h, (cy + 1) * CHUNK); y++) for (let x = cx * CHUNK; x < Math.min(world.w, (cx + 1) * CHUNK); x++) {
        const sd = field.sd[y * world.w + x];
        if (sd < -1.5) far++; else if (sd < 0) shore++;
      }
      if (shore >= 8 && far >= 8) chunks.push([cx, cy]);
    }
    expect(chunks.length).toBeGreaterThan(2);
    let changedShore = 0, changedFar = 0;
    for (const [cx, cy] of chunks.slice(0, 8)) {
      const morning = painter.paint(cx, cy, groundLookFor(21, 7)), noon = painter.paint(cx, cy, groundLookFor(21, 15));
      const side = CHUNK * PX;
      for (let ty = 0; ty < CHUNK; ty++) for (let tx = 0; tx < CHUNK; tx++) {
        const x = cx * CHUNK + tx, y = cy * CHUNK + ty;
        if (x >= world.w || y >= world.h) continue;
        const i = ((ty * PX + PX / 2) * side + tx * PX + PX / 2) * 4;
        const diff = Math.abs(morning[i] - noon[i]) + Math.abs(morning[i + 1] - noon[i + 1]) + Math.abs(morning[i + 2] - noon[i + 2]);
        if (field.sd[y * world.w + x] < -1.5) { if (diff > 0) changedFar++; } else if (field.sd[y * world.w + x] < 0 && diff > 20) changedShore++;
      }
    }
    expect(changedShore).toBeGreaterThan(20);
    expect(changedFar).toBe(0);
  });
});

describe('#79 ice you can hear', () => {
  it('thin ice sounds hollow, hollower over deep water; solid ice keeps its knock', () => {
    expect(surfaceAt(Tile.Water, 0.8, 'thin')).toBe('thinice');
    expect(surfaceAt(Tile.Deep, 0.8, 'thin')).toBe('thindeep');
    expect(surfaceAt(Tile.Deep, 0.2, 'solid')).toBe('ice');
    expect(surfaceAt(Tile.Deep, 0.8, 'solid')).toBe('snow');
    const [ice, thin, deep] = [STEP.ice, STEP.thinice, STEP.thindeep];
    expect(thin.hz).toBeGreaterThan(ice.hz); // a higher, hollow knock
    expect(deep.ms).toBeGreaterThan(thin.ms); // rings on longer over deep water
    expect(deep.zing!).toBeGreaterThan(thin.zing!);
    expect(ice.zing ?? 0).toBe(0);
  });

  it('the lake booms only on cold, clear nights once it is frozen solid', () => {
    expect(iceBooms('solid', -12, 0.9, 'clear')).toBe(true);
    expect(iceBooms('solid', 5, 0.9, 'clear')).toBe(false); // not cold enough
    expect(iceBooms('solid', -12, 0.1, 'clear')).toBe(false); // daytime
    expect(iceBooms('thin', -12, 0.9, 'clear')).toBe(false);
    expect(iceBooms('solid', -12, 0.9, 'blizzard')).toBe(false);
  });
});
