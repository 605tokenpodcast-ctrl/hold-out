// #90: high ground you can see. World generation keeps a quantised height per tile (no extra random
// numbers, so tiles, objects and drops are byte-identical to before), the ground painter draws bank
// faces where the land steps down towards you, and the view eases out a little on high ground.
import { describe, it, expect } from 'vitest';
import { generateWorld, Tile, HEIGHT_STEPS } from '../src/sim/world';
import { hashSeed } from '../src/sim/state';
import { CHUNK, GROUND_ART, GroundPainter, groundField, groundLookFor, bankAt } from '../src/game/art/ground';
import { lookout, LOOKOUT_MAX } from '../src/game/lookout';

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('#90 heights from world generation', () => {
  it('tiles, objects and drops are exactly what they were before heights were kept', () => {
    // Recorded from the generator before #90 (fe0a1ec).
    const before = [
      '1:1:56c3afdd:308526e7:51404498', '1:42:d55202dc:c6c715de:9baacaf2', '1:123456789:481ae621:84659acd:5dcb190b', '1:3735928559:5f5c6aa5:dcd48119:eeea9bd8',
      '2:1:c2753736:1bd0e31f:da358ae0', '2:42:c29f0bca:0483566b:c147ae9a', '2:123456789:0a747c2c:a1053126:32a29aac', '2:3735928559:fce0468b:be0640aa:51f8f350',
    ];
    const now: string[] = [];
    for (const gen of [1, 2]) for (const seed of [1, 42, 123456789, 0xdeadbeef]) {
      const w = generateWorld(seed, gen);
      now.push(`${gen}:${seed}:${fnv(Array.from(w.tiles).join(','))}:${fnv(JSON.stringify(w.objects))}:${fnv(JSON.stringify(w.drops))}`);
    }
    expect(now).toEqual(before);
  });

  it('water is level 0, land 1..max, rock stands proud of the land round it, the same every time', () => {
    for (const gen of [1, 2]) {
      const w = generateWorld(hashSeed('heights90'), gen), H = w.heights!;
      expect(H.length).toBe(w.tiles.length);
      expect(Array.from(generateWorld(hashSeed('heights90'), gen).heights!)).toEqual(Array.from(H));
      let rockUp = 0, rocks = 0;
      for (let i = 0; i < H.length; i++) {
        const t = w.tiles[i];
        if (t === Tile.Water || t === Tile.Deep) expect(H[i]).toBe(0);
        else { expect(H[i]).toBeGreaterThanOrEqual(1); expect(H[i]).toBeLessThanOrEqual(HEIGHT_STEPS); }
        const x = i % w.w, y = Math.floor(i / w.w);
        if (t === Tile.Rock && x > 0 && y > 0 && x < w.w - 1 && y < w.h - 1) {
          const land = [i + 1, i - 1, i + w.w, i - w.w].filter((j) => w.tiles[j] !== Tile.Rock);
          if (!land.length) continue;
          rocks++;
          if (land.every((j) => H[i] > H[j])) rockUp++;
        }
      }
      if (rocks) expect(rockUp / rocks).toBeGreaterThan(0.9);
      // Some real relief: several levels of land on the map.
      expect(new Set(Array.from(H)).size).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('#90 banks on the ground', () => {
  const w = generateWorld(hashSeed('banks90'));
  const f = groundField(w.tiles, w.w, w.h, w.seed, undefined, w.heights);
  it('a step down towards you shows a face at the bottom of the higher tile, flat ground shows none', () => {
    let steps = 0, flats = 0;
    for (let y = 2; y < w.h - 2; y++) for (let x = 2; x < w.w - 2; x++) {
      const h0 = w.heights![y * w.w + x], below = w.heights![(y + 1) * w.w + x];
      const b = bankAt(f, x + 0.5, y + 0.95, x, y, 0);
      if (h0 && h0 > below) { steps++; expect(b.face).toBeGreaterThan(0.5); expect(bankAt(f, x + 0.5, y + 0.3, x, y, 0).face).toBe(0); }
      const flat = [w.heights![(y + 1) * w.w + x], w.heights![(y - 1) * w.w + x], w.heights![y * w.w + x + 1], w.heights![y * w.w + x - 1]].every((v) => v === h0);
      if (h0 && flat) { flats++; expect(b).toEqual({ face: 0, lip: 0, rim: 0, crest: 0 }); }
    }
    expect(steps).toBeGreaterThan(100); expect(flats).toBeGreaterThan(1000);
  });

  it('the painter draws the face darker than the ground just above it', () => {
    const painter = new GroundPainter(f), flat = new GroundPainter(groundField(w.tiles, w.w, w.h, w.seed));
    const look = groundLookFor(3), PX = 16 * GROUND_ART, side = CHUNK * PX;
    const cache = new Map<string, Uint8ClampedArray>();
    const at = (p: GroundPainter, tag: string, wx: number, wy: number) => {
      const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK), k = `${tag}${cx},${cy}`;
      if (!cache.has(k)) cache.set(k, p.paint(cx, cy, look));
      const b = cache.get(k)!, o = (Math.floor((wy - cy * CHUNK) * PX) * side + Math.floor((wx - cx * CHUNK) * PX)) * 4;
      return (b[o] + b[o + 1] + b[o + 2]) / 3;
    };
    let n = 0, darker = 0;
    for (let y = 18; y < 46 && n < 40; y++) for (let x = 18; x < 46 && n < 40; x++) {
      const i = y * w.w + x;
      if (!w.heights![i] || w.heights![i] <= w.heights![i + w.w] || w.tiles[i] === Tile.Water) continue;
      n++;
      if (at(painter, 'a', x + 0.5, y + 0.92) < at(flat, 'b', x + 0.5, y + 0.92) - 8) darker++;
    }
    expect(n).toBeGreaterThan(5);
    expect(darker / n).toBeGreaterThan(0.85);
  });
});

describe('#90 the view from high ground', () => {
  const W = 30;
  const make = (fn: (x: number, y: number) => number) => { const a = new Uint8Array(W * W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) a[y * W + x] = fn(x, y); return a; };
  const none = () => false;
  it('eases out on a knoll or a bluff over the lake, not on flat ground, in a hollow or in thick timber', () => {
    const knoll = make((x, y) => Math.max(1, 5 - Math.round(Math.hypot(x - 15, y - 15) / 1.5)));
    const flat = make(() => 2);
    const hollow = make((x, y) => 1 + Math.min(4, Math.round(Math.hypot(x - 15, y - 15) / 1.5)));
    const bluff = make((x) => (x < 14 ? 0 : 3)); // lake to the west
    expect(lookout(knoll, W, W, 15, 15, none)).toBeLessThan(0.92);
    expect(lookout(knoll, W, W, 15, 15, none)).toBeGreaterThanOrEqual(1 - LOOKOUT_MAX);
    expect(lookout(bluff, W, W, 14, 15, none)).toBeLessThan(0.95);
    expect(lookout(flat, W, W, 15, 15, none)).toBe(1);
    expect(lookout(hollow, W, W, 15, 15, none)).toBe(1);
    expect(lookout(knoll, W, W, 15, 15, () => true)).toBe(1); // thick timber closes the view in
    expect(lookout(knoll, W, W, 15, 15, none)).toBeLessThan(lookout(knoll, W, W, 17, 15, none) + 1e-9);
    expect(lookout(undefined, W, W, 15, 15, none)).toBe(1);
  });
});
