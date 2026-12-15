// #115: moss you can see on the forest floor and in the bog, and tap for "Gather moss".
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Tile, dampOf } from '../src/sim/world';
import { mossClump, mossShowing, inClump } from '../src/game/art/moss';
import { mayAct } from '../src/game/tap';
import { GroundPainter, groundField, groundLookFor, CHUNK } from '../src/game/art/ground';

const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];

describe('#115: moss clumps', () => {
  const g = new Game(newGame('moss115', 0, KIT));
  const w = g.world;
  const at = (x: number, y: number) => w.tiles[Math.max(0, Math.min(w.h - 1, y)) * w.w + Math.max(0, Math.min(w.w - 1, x))];
  const clumps: { x: number; y: number }[] = [];
  let forest = 0, bog = 0, other = 0;
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const c = mossClump(w.tiles, w.w, w.h, w.seed, x, y, dampOf(at, x, y));
    const t = w.tiles[y * w.w + x];
    if (t === Tile.Forest) forest++; else if (t === Tile.Bog) bog++;
    if (!c) continue;
    clumps.push({ x, y });
    if (t !== Tile.Forest && t !== Tile.Bog) other++;
    expect(Math.floor(c.x)).toBe(x); expect(Math.floor(c.y)).toBe(y);
  }

  it('lie only on forest and bog ground, in the same places every time', () => {
    expect(other).toBe(0);
    // A few in every hundred tiles of woods and bog: easy to come across, not a carpet.
    const share = clumps.length / (forest + bog);
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.2);
    const again = clumps.filter(({ x, y }) => mossClump(w.tiles, w.w, w.h, w.seed, x, y, dampOf(at, x, y)));
    expect(again).toHaveLength(clumps.length);
  });

  it('are painted on the ground, and thin out under the snow', () => {
    expect(mossShowing(0)).toBe(1);
    expect(mossShowing(0.3)).toBeGreaterThan(0.4);
    expect(mossShowing(0.5)).toBe(0);
    // Paint the chunk holding a clump: its heart is mossy green in autumn and white under deep snow.
    const { x, y } = clumps[0];
    const c = mossClump(w.tiles, w.w, w.h, w.seed, x, y, dampOf(at, x, y))!;
    const p = new GroundPainter(groundField(w.tiles, w.w, w.h, w.seed));
    const cx = Math.floor(c.x / CHUNK), cy = Math.floor(c.y / CHUNK);
    const px = (look: ReturnType<typeof groundLookFor>) => {
      const buf = p.paint(cx, cy, look);
      const per = buf.length / 4 / (Math.sqrt(buf.length / 4)); // texels per row
      const tpp = Math.sqrt(buf.length / 4) / CHUNK; // texels per tile
      const ix = Math.floor((c.x - cx * CHUNK) * tpp), iy = Math.floor((c.y - cy * CHUNK) * tpp);
      const o = (iy * per + ix) * 4;
      return [buf[o], buf[o + 1], buf[o + 2]];
    };
    const autumn = px(groundLookFor(6));
    expect(autumn[1]).toBeGreaterThan(autumn[0] + 20); // green
    const winter = px(groundLookFor(60));
    expect(winter[0]).toBeGreaterThan(150); // snow over it
    expect(inClump(c, c.x, c.y)).toBeLessThan(1);
    expect(inClump(c, c.x + c.r * 1.6, c.y)).toBeGreaterThan(1);
  });

  it('a tapped clump\'s menu is the moss; a tree\'s menu never is; tapping yourself still offers it', () => {
    const g2 = new Game(newGame('moss115', 0, KIT));
    // Stand on the nearest clump's tile (looks only: this test doesn't replay).
    const near = [...clumps].sort((a, b) => Math.hypot(a.x - g2.s.x, a.y - g2.s.y) - Math.hypot(b.x - g2.s.x, b.y - g2.s.y))[0];
    const id = g2.idx(near.x, near.y);
    expect(mayAct(g2, 'moss', id)).toEqual([]); // not there yet
    g2.s.x = near.x + 0.5; g2.s.y = near.y + 0.5;
    const menu = mayAct(g2, 'moss', id);
    expect(menu.map((a) => a.label)).toContain('Gather moss');
    expect(g2.actionsHere().some((a) => a.id === 'moss')).toBe(true);
    for (const o of g2.objectsNear()) expect(mayAct(g2, 'obj', o.id).some((a) => a.id === 'moss')).toBe(false);
  });
});
