// #109: tap to act goes by what you can see (#52 sight) and walks only over ground you've seen.
// #110: a gap in a front tree lets the tap through to the trunk behind; the finger is sized across and down.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, FOG_CHUNK } from '../src/sim/state';
import { findPath, pickSprite, sightNow, tapWalk } from '../src/game/tap';
import { Tile } from '../src/sim/world';

const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];

describe('#109: only what you can see', () => {
  it('at full dark a far tree is out of sight; in daylight the tree beside you is in it', () => {
    const g = new Game(newGame('sight109', 0, KIT));
    const far = g.world.objects.find((o) => (o.type === 'spruce' || o.type === 'birch') && Math.hypot(o.x - g.s.x, o.y - g.s.y) > 12 && Math.hypot(o.x - g.s.x, o.y - g.s.y) < 20)!;
    const near = g.world.objects.filter((o) => o.type === 'spruce' || o.type === 'birch')
      .sort((a, b) => Math.hypot(a.x - g.s.x, a.y - g.s.y) - Math.hypot(b.x - g.s.x, b.y - g.s.y))[0];
    g.s.minute = 12 * 60; // noon, day 1
    expect(sightNow(g)(near.x, near.y)).toBe(true);
    g.s.minute = 24 * 60 - 30; // near midnight, no fire
    g.s.structures = [];
    const see = sightNow(g);
    expect(see(far.x, far.y)).toBe(false);
    expect(see(Math.floor(g.s.x), Math.floor(g.s.y))).toBe(true);
    // A tap there finds nothing you can see: the far tree isn't a candidate, so the tap is on the ground.
    const cands = [{ item: far.id, x0: 0, y0: 0, x1: 10, y1: 10, depth: 1, tree: true }].filter(() => see(far.x, far.y));
    expect(pickSprite(cands, { x: 5, y: 5 }, 4)).toBeNull();
  });

  it('a tap walk goes only over ground you have seen', () => {
    const g = new Game(newGame('sight109b', 0, KIT));
    const n = Math.ceil(g.world.w / FOG_CHUNK), m = Math.ceil(g.world.h / FOG_CHUNK);
    const sx = Math.floor(g.s.x), sy = Math.floor(g.s.y);
    const chunk = (x: number, y: number) => Math.floor(y / FOG_CHUNK) * n + Math.floor(x / FOG_CHUNK);
    const known = (cells: number[]) => { const a = Array(n * m).fill('0'); for (const c of cells) a[c] = '1'; g.s.explored = a.join(''); };
    // A land target three or more chunks off that a walk over known ground can reach.
    known([...Array(n * m).keys()]);
    let to: { x: number; y: number } | null = null, route: { x: number; y: number }[] | null = null;
    for (let r = 3 * FOG_CHUNK; r < 6 * FOG_CHUNK && !route; r++) for (let a = 0; a < 16 && !route; a++) {
      const x = Math.floor(sx + r * Math.cos(a * Math.PI / 8)), y = Math.floor(sy + r * Math.sin(a * Math.PI / 8));
      if (!g.inBounds(x, y) || g.tileAt(x, y) <= Tile.Water || g.tileAt(x, y) === Tile.Creek) continue;
      to = { x: x + 0.5, y: y + 0.5 };
      route = findPath(tapWalk(g), g.world.w, g.world.h, g.s, to);
    }
    expect(route).not.toBeNull();
    // Only where you stand and where you tapped: the ground between is unknown, so there's no way.
    known([chunk(sx, sy), chunk(to!.x, to!.y)]);
    expect(findPath(tapWalk(g), g.world.w, g.world.h, g.s, to!)).toBeNull();
    // Once the ground between has been seen, the walk goes, and every step is on seen ground.
    known([chunk(sx, sy), ...route!.map((p) => chunk(p.x, p.y))]);
    const path = findPath(tapWalk(g), g.world.w, g.world.h, g.s, to!)!;
    expect(path).not.toBeNull();
    for (const p of path) expect(g.isExplored(Math.floor(p.x), Math.floor(p.y))).toBe(true);
  });

  it('never leads you through an open creek, but does once it has frozen', () => {
    const g = new Game(newGame('sight109c', 0, KIT));
    const creek = g.world.tiles.findIndex((t) => t === Tile.Creek);
    expect(creek).toBeGreaterThanOrEqual(0);
    const cx = creek % g.world.w, cy = Math.floor(creek / g.world.w);
    g.s.explored = '1'.repeat(Math.ceil(g.world.w / FOG_CHUNK) * Math.ceil(g.world.h / FOG_CHUNK));
    expect(tapWalk(g)(cx, cy)).toBe(false);
    expect(tapWalk(g, true)(cx, cy)).toBe(true);
    g.s.minute = 40 * 1440; // deep winter: the creek is ice
    expect(g.lakeFrozen()).toBe(true);
    expect(tapWalk(g)(cx, cy)).toBe(true);
  });
});

describe('#110: what the finger is on', () => {
  // A front tree (nearer the camera) whose crown box covers the trunk of a tree behind it.
  const front = { item: 'front', x0: 0, y0: 0, x1: 40, y1: 80, depth: 200, tree: true };
  const back = { item: 'back', x0: 10, y0: -20, x1: 34, y1: 50, depth: 150, tree: true };
  const p = { x: 21, y: 40 };
  it('a gap in the front crown lets the tap through to the trunk behind it', () => {
    expect(pickSprite([{ ...front, opaque: () => false }, { ...back, opaque: () => true }], p, 16)).toBe('back');
  });
  it('where the front tree is drawn, it is the one you meant', () => {
    expect(pickSprite([{ ...front, opaque: () => true }, { ...back, opaque: () => true }], p, 16)).toBe('front');
    // Nothing solid under the finger at all: the front-most box, as before.
    expect(pickSprite([{ ...front, opaque: () => false }, { ...back, opaque: () => false }], p, 16)).toBe('front');
  });
  it('a small thing gets a fingertip box sized across and down separately', () => {
    const rock = { item: 'rock', x0: 100, y0: 96, x1: 104, y1: 100, depth: 5 };
    const finger = { x: 16, y: 22 }; // squashed view: a fingertip covers more world down than across
    expect(pickSprite([rock], { x: 102, y: 80 }, finger)).toBe('rock'); // 20 up: inside 22
    expect(pickSprite([rock], { x: 102, y: 80 }, 16)).toBeNull(); // a square 16 box would miss it
    expect(pickSprite([rock], { x: 111, y: 98 }, finger)).toBeNull(); // 9 across: outside 16/2
    expect(pickSprite([rock], { x: 109, y: 98 }, finger)).toBe('rock');
  });
});
