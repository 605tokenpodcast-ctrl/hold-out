// #94: under the canopy. Bare snow wells with a bed of needles under spruce, drifts in the lee (west)
// of rock and shelters, and trunks lit on the side facing a fire at night. Looks only.
import { describe, it, expect } from 'vitest';
import { generateWorld, Tile } from '../src/sim/world';
import { hashSeed } from '../src/sim/state';
import { CHUNK, GROUND_ART, GroundPainter, groundField, groundLookFor, spruceMask, wellAt, leeAt } from '../src/game/art/ground';
import { firelit } from '../src/game/firelit';

const world = generateWorld(hashSeed('issue94'));
const W = world.w;
const mask = spruceMask(world.objects, world.w, world.h);
const field = groundField(world.tiles, world.w, world.h, world.seed, mask);
const painter = new GroundPainter(field);
const plain = new GroundPainter(groundField(world.tiles, world.w, world.h, world.seed));
const PX = 16 * GROUND_ART;
const deep = groundLookFor(60);

/** Brightness of the painted ground at (wx, wy) in tiles. */
function bright(p: GroundPainter, buf: Map<string, Uint8ClampedArray>, wx: number, wy: number) {
  const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK), k = `${p === painter ? 'a' : 'b'}${cx},${cy}`;
  if (!buf.has(k)) buf.set(k, p.paint(cx, cy, deep));
  const b = buf.get(k)!, side = CHUNK * PX;
  const px = Math.floor((wx - cx * CHUNK) * PX), py = Math.floor((wy - cy * CHUNK) * PX);
  const o = (py * side + px) * 4;
  return (b[o] + b[o + 1] + b[o + 2]) / 3;
}

describe('#94 snow wells under spruce', () => {
  it('a spruce keeps most snow off the ground round its foot in deep winter, and the open snow is untouched', () => {
    const buf = new Map<string, Uint8ClampedArray>();
    // The two chunks with the most spruce (painting is slow: keep to a few chunks).
    const per = new Map<string, number>();
    for (const o of world.objects) if (o.type === 'spruce') { const k = `${Math.floor(o.x / CHUNK)},${Math.floor(o.y / CHUNK)}`; per.set(k, (per.get(k) ?? 0) + 1); }
    const top = new Set([...per].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k));
    const inTop = (x: number, y: number) => top.has(`${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`);
    const spruce = world.objects.filter((o) => o.type === 'spruce' && inTop(o.x, o.y) && inTop(o.x + 0.5, o.y + 0.8)).slice(0, 60);
    expect(spruce.length).toBeGreaterThan(30);
    let darker = 0;
    for (const o of spruce) {
      const wx = o.x + 0.5, wy = o.y + 0.8;
      expect(wellAt(field, wx, wy, o.x, o.y)).toBeGreaterThan(0.5);
      if (bright(painter, buf, wx, wy) < bright(plain, buf, wx, wy) - 25) darker++;
    }
    expect(darker / spruce.length).toBeGreaterThan(0.8);
    // Away from any spruce, the painting is exactly as before.
    let same = 0, n = 0;
    for (let y = 4; y < world.h - 4 && n < 80; y++) for (let x = 4; x < W - 4 && n < 80; x++) {
      if (!inTop(x, y)) continue;
      let near = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (mask[(y + dy) * W + x + dx]) near = true;
      if (near || field.rockEast[y * W + x] || [Tile.Water, Tile.Deep].includes(world.tiles[y * W + x])) continue;
      n++;
      if (bright(painter, buf, x + 0.5, y + 0.5) === bright(plain, buf, x + 0.5, y + 0.5)) same++;
    }
    expect(n).toBeGreaterThan(8);
    expect(same).toBe(n);
  });
});

describe('#94 drifts in the lee of rock', () => {
  it('snow lies deeper and brighter on the drift\'s back just west of a rock than without the drift', () => {
    const buf = new Map<string, Uint8ClampedArray>(), flatBuf = new Map<string, Uint8ClampedArray>();
    const flat = new GroundPainter({ ...field, rockEast: new Uint8Array(field.rockEast.length) });
    const at = (p: GroundPainter, cache: Map<string, Uint8ClampedArray>, wx: number, wy: number) => {
      const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK), k = `${cx},${cy}`;
      if (!cache.has(k)) cache.set(k, p.paint(cx, cy, deep));
      const b = cache.get(k)!, side = CHUNK * PX;
      const o = (Math.floor((wy - cy * CHUNK) * PX) * side + Math.floor((wx - cx * CHUNK) * PX)) * 4;
      return (b[o] + b[o + 1] + b[o + 2]) / 3;
    };
    let found = 0, brighter = 0;
    for (let y = 2; y < world.h - 2 && found < 24; y++) for (let x = 2; x < W - 3 && found < 24; x++) {
      if (flatBuf.size >= 3 && !flatBuf.has(`${Math.floor((x + 0.4) / CHUNK)},${Math.floor((y + 0.5) / CHUNK)}`)) continue;
      if (field.rockEast[y * W + x] !== 1 || field.spruce[y * W + x] || world.tiles[y * W + x] === Tile.Rock) continue;
      found++;
      expect(leeAt(field, x + 0.4, x, y)).toBeGreaterThan(0.5);
      if (at(painter, buf, x + 0.4, y + 0.5) >= at(flat, flatBuf, x + 0.4, y + 0.5)) brighter++;
    }
    expect(found).toBeGreaterThan(3);
    expect(brighter / found).toBeGreaterThan(0.9);
  });
});

describe('#94 firelit trunks', () => {
  const r = 100;
  it('lights trees within reach, stronger close in, none past it', () => {
    expect(firelit(0, 0, 0, 30, r)!.a).toBeGreaterThan(firelit(0, 0, 0, 80, r)!.a);
    expect(firelit(0, 0, 0, 101, r)).toBeNull();
  });
  it('lights the side facing the fire', () => {
    expect(firelit(0, 0, 50, 10, r)!.side).toBe('right'); // fire to the east
    expect(firelit(0, 0, -50, 10, r)!.side).toBe('left');
    expect(firelit(0, 0, 5, 40, r)!.side).toBe('full'); // fire in front of it: you see the lit face
    // Fire behind the tree: only a thin rim, and fainter.
    const behind = firelit(0, 0, 30, -40, r)!, beside = firelit(0, 0, 30, 40, r)!;
    expect(behind.keep).toBeLessThan(beside.keep);
    expect(behind.a).toBeLessThan(beside.a);
  });
});
