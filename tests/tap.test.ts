// Tap (or click) a thing in the world to walk over and act on it.
import { describe, it, expect } from 'vitest';
import { findPath, holeAt, holeStand, HOLE_REACH, idleNote, inReach, mayAct, shoreFor, steer, standFor, pickSprite, objectName, type Pt } from '../src/game/tap';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { walkFrame, GAME_MIN_PER_SEC } from '../src/sim/move';
import { Tile, isWater } from '../src/sim/world';
import { verifySave } from '../src/sim/replay';

/** A 20×20 test map from rows of '.' (land) and '~' (water). */
function grid(rows: string[]) {
  const h = rows.length, w = rows[0].length;
  return { w, h, walk: (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && rows[y][x] !== '~', at: (x: number, y: number) => rows[y][x] };
}

describe('tap to act: finding the way', () => {
  it('goes straight over open ground, and round water', () => {
    const open = grid(Array(12).fill('............'));
    const p = findPath(open.walk, open.w, open.h, { x: 1.5, y: 1.5 }, { x: 8.5, y: 1.5 })!;
    expect(p).toHaveLength(7);
    expect(p.at(-1)).toEqual({ x: 8.5, y: 1.5 });
    const lake = grid([
      '............',
      '....~~~.....',
      '....~~~.....',
      '....~~~.....',
      '............',
    ]);
    const q = findPath(lake.walk, lake.w, lake.h, { x: 2.5, y: 2.5 }, { x: 8.5, y: 2.5 })!;
    expect(q.length).toBeGreaterThan(6);
    for (const s of q) expect(lake.walk(Math.floor(s.x), Math.floor(s.y))).toBe(true);
    // Never across a corner of water (the walk would catch on it).
    let prev: Pt = { x: 2.5, y: 2.5 };
    for (const s of q) {
      const dx = Math.sign(s.x - prev.x), dy = Math.sign(s.y - prev.y);
      if (dx && dy) { expect(lake.walk(Math.floor(prev.x) + dx, Math.floor(prev.y))).toBe(true); expect(lake.walk(Math.floor(prev.x), Math.floor(prev.y) + dy)).toBe(true); }
      prev = s;
    }
  });

  it('says no when there is no way there, or it is too far round', () => {
    const island = grid(['.....', '.~~~.', '.~.~.', '.~~~.', '.....']);
    expect(findPath(island.walk, 5, 5, { x: 0.5, y: 0.5 }, { x: 2.5, y: 2.5 })).toBeNull();
    expect(findPath(island.walk, 5, 5, { x: 0.5, y: 0.5 }, { x: 1.5, y: 1.5 })).toBeNull(); // into the water
    const long = grid(Array(3).fill('.'.repeat(200)));
    expect(findPath(long.walk, 200, 3, { x: 0.5, y: 1.5 }, { x: 150.5, y: 1.5 }, 90)).toBeNull();
    expect(findPath(long.walk, 200, 3, { x: 0.5, y: 1.5 }, { x: 0.5, y: 1.5 })).toEqual([]);
  });

  it('goes round a creek that would soak you when the way round is short', () => {
    const m = grid(['..c..', '..c..', '..c..', '.....']);
    const creek = (x: number, y: number) => (m.at(x, y) === 'c' ? 8 : 0);
    const p = findPath(m.walk, 5, 4, { x: 0.5, y: 0.5 }, { x: 4.5, y: 0.5 }, 90, creek)!;
    expect(p.some((s) => m.at(Math.floor(s.x), Math.floor(s.y)) === 'c')).toBe(false);
    expect(findPath(m.walk, 5, 4, { x: 0.5, y: 0.5 }, { x: 4.5, y: 0.5 })!.length).toBe(4); // without the cost: straight through
  });

  it('steers toward each tile centre in turn, and stops at the end', () => {
    const path: Pt[] = [{ x: 2.5, y: 1.5 }, { x: 3.5, y: 1.5 }];
    expect(steer({ x: 1.5, y: 1.5 }, path)).toEqual({ x: 1, y: 0 });
    expect(steer({ x: 2.45, y: 1.5 }, path)).toEqual({ x: 1, y: 0 });
    expect(path).toHaveLength(1);
    expect(steer({ x: 3.4, y: 1.5 }, path)).toBeNull();
  });

  it('stands on a thing if it can, else beside it on the near side', () => {
    const m = grid(['.....', '..~..', '.....']);
    expect(standFor(m.walk, { x: 0.5, y: 0.5 }, { x: 3.5, y: 0.5 })).toEqual({ x: 3.5, y: 0.5 });
    expect(standFor(m.walk, { x: 0.5, y: 1.5 }, { x: 2.5, y: 1.5 })).toEqual({ x: 1.5, y: 1.5 });
  });
});

describe('tap to act: what you meant', () => {
  const tree = { item: 'tree', x0: 0, y0: 0, x1: 40, y1: 60, depth: 100, tree: true };
  const rock = { item: 'rock', x0: 18, y0: 54, x1: 24, y1: 60, depth: 110 };
  it('the front-most thing under the finger; a tree only by its middle; small things get a finger-sized box', () => {
    expect(pickSprite([tree], { x: 20, y: 20 }, 16)).toBe('tree');
    expect(pickSprite([tree], { x: 3, y: 20 }, 16)).toBeNull(); // the airy edge of the crown
    expect(pickSprite([tree, rock], { x: 21, y: 57 }, 16)).toBe('rock'); // in front
    expect(pickSprite([rock], { x: 28, y: 50 }, 16)).toBe('rock'); // near enough for a finger
    expect(pickSprite([rock], { x: 60, y: 50 }, 16)).toBeNull();
    expect(objectName('birch')).toBe('Birch tree');
  });

  // #120: a tree faded out of your way (#87) is see-through: its needles mustn't take a tap meant
  // for the fire or snare behind it, even where the fire's own picture is a gap (between flames).
  it('a faded tree in front never steals a tap from the fire behind it', () => {
    const p = { x: 50, y: 50 };
    const spruce = { item: 'spruce', x0: 20, y0: 0, x1: 80, y1: 70, depth: 1472, tree: true, opaque: () => true };
    const fire = { item: 'fire', x0: 42, y0: 40, x1: 58, y1: 56, depth: 1456, opaque: () => false };
    expect(pickSprite([{ ...spruce, faded: true }, fire], p, 16)).toBe('fire');
    expect(pickSprite([fire, { ...spruce, faded: true }], p, 16)).toBe('fire'); // order doesn't matter
    // Owner, Dec 17: a small thing behind a crown wins over the needles inside its own box, even where
    // its picture is a gap; off it, the solid tree in front still wins.
    expect(pickSprite([spruce, fire], { x: 50, y: 45 }, 16)).toBe('fire');
    expect(pickSprite([spruce, fire], p, 16)).toBe('spruce'); // ...but low on the tree is its trunk
    expect(pickSprite([spruce, fire], { x: 50, y: 20 }, 16)).toBe('spruce');
    // A faded tree with nothing behind it is still picked: by its needles, or by its middle.
    expect(pickSprite([{ ...spruce, faded: true }], p, 16)).toBe('spruce');
    expect(pickSprite([{ ...spruce, faded: true, opaque: () => false }], p, 16)).toBe('spruce');
    // Two faded trees: the front one whose needles are there, as before.
    const back = { ...spruce, item: 'back', depth: 1400, faded: true };
    expect(pickSprite([{ ...spruce, faded: true, opaque: () => false }, back], p, 16)).toBe('back');
  });

  // Owner, Dec 17: "Stones are tough to click and some don't let you click at all." A rock behind the
  // crown of a spruce on the row in front: where the rock's own picture is under the finger, it wins.
  it('a rock behind a tree crown takes the tap where the rock is drawn; the trunk still means the tree', () => {
    const spruce = { item: 'spruce', x0: 20, y0: 0, x1: 80, y1: 100, depth: 1600, tree: true, opaque: () => true };
    const rock = { item: 'rock', x0: 40, y0: 40, x1: 60, y1: 54, depth: 1500, opaque: () => true };
    expect(pickSprite([spruce, rock], { x: 50, y: 48 }, 16)).toBe('rock');
    expect(pickSprite([rock, spruce], { x: 50, y: 48 }, 16)).toBe('rock');
    // Off the rock, the needles are the tree's.
    expect(pickSprite([spruce, rock], { x: 50, y: 20 }, 16)).toBe('spruce');
    // The trunk (bottom of the picture) in front of something low: the tree.
    const stone = { ...rock, y0: 80, y1: 96 };
    expect(pickSprite([spruce, stone], { x: 50, y: 90 }, 16)).toBe('spruce');
    // A gap between the stones is still the rocks; a shelter-sized thing behind is not 'small'.
    expect(pickSprite([spruce, { ...rock, opaque: () => false }], { x: 50, y: 48 }, 16)).toBe('rock');
    expect(pickSprite([spruce, { ...rock, x0: 10, x1: 70, opaque: () => false }], { x: 50, y: 48 }, 16)).toBe('spruce');
  });
});

describe('tap to act: the walk and the menu', () => {
  it('walking a tap\'s path is ordinary walking, and the tapped tree is the one the menu fells', () => {
    const g = new Game(newGame('tap', 0, ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican']));
    const near = g.world.objects
      .filter((o) => (o.type === 'birch' || o.type === 'spruce') && g.canWalk(o.x, o.y))
      .map((o) => ({ o, d: Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y) }))
      .filter((c) => c.d > 4 && c.d < 14)
      .sort((a, b) => a.d - b.d);
    const target = near[0].o;
    const walk = (x: number, y: number) => g.canWalk(x, y) && !([Tile.Water, Tile.Deep].includes(g.tileAt(x, y)));
    const path = findPath(walk, g.world.w, g.world.h, { x: g.s.x, y: g.s.y }, standFor(walk, g.s, { x: target.x + 0.5, y: target.y + 0.5 })!)!;
    expect(path.length).toBeGreaterThan(2);
    let last = g.idx(g.tx, g.ty), frames = 0, acc = 0;
    const mine = () => g.objectsNear().find((o) => o.type === target.type)?.id === target.id;
    while (!mine() && frames++ < 2000) {
      const d = steer({ x: g.s.x, y: g.s.y }, path);
      if (!d) break;
      last = walkFrame(g, d.x, d.y, 1, 1 / 30, last);
      // The clock runs while you walk, as on the game screen.
      acc += GAME_MIN_PER_SEC / 30;
      if (acc >= 1) { const n = Math.floor(acc); acc -= n; g.realTick(n, true); }
    }
    expect(mine()).toBe(true);
    const acts = g.actionsHere().filter((a) => a.obj === target.id);
    expect(acts.some((a) => a.id === 'fell')).toBe(true);
    // Felling it from its menu fells that tree, and the run replays to the same place.
    acts.find((a) => a.id === 'fell')!.run();
    expect(g.amountOf(target)).toBe(0);
    expect(verifySave(g.s).ok).toBe(true);
    // Each step went in as an ordinary step to a neighbouring tile.
    const steps = g.s.inputs!.filter((i) => i[0] === 'e');
    expect(steps.length).toBeGreaterThan(2);
  });

  it('a structure\'s actions say which structure they are about', () => {
    const g = new Game(newGame('tap-st', 0, ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican']));
    g.s.structures.push({ id: 77, type: 'campfire', x: g.tx, y: g.ty, progress: 99, built: true, fuel: 300, lastCheck: g.s.minute });
    const acts = g.actionsHere().filter((a) => a.st === 77);
    expect(acts.length).toBeGreaterThan(0);
    for (const a of g.actionsHere()) if (a.st !== undefined) expect(a.obj).toBeUndefined();
  });
});

describe("the smoking rack's own menu (owner, Dec 24)", () => {
  const camp = () => {
    const g = new Game(newGame('rack', 0, ['axe']));
    const tree = g.world.objects.find((o) => o.type === 'spruce' && g.canWalk(o.x, o.y + 1) && g.canWalk(o.x + 1, o.y + 1))!;
    g.s.x = tree.x + 0.5; g.s.y = tree.y + 1.5;
    const st = (id: number, type: 'rack' | 'campfire', x: number, fuel: number) => ({ id, type, x, y: tree.y + 1, progress: 999, built: true, fuel, lastCheck: 0 });
    g.s.structures = [st(900, 'rack', tree.x, 0), st(901, 'campfire', tree.x + 1, 300)];
    g.s.inv.fish_raw = 0; g.s.inv.meat_raw = 0;
    return g;
  };
  it('never offers the tree beside it, and says why when there is nothing to smoke', () => {
    const g = camp();
    expect(g.actionsHere().some((a) => a.id === 'fell')).toBe(true);
    expect(inReach(g, 'st', 900)).toBe(true);
    expect(mayAct(g, 'st', 900)).toEqual([]);
    expect(idleNote(g, 'st', 900)).toMatch(/no fish or meat/);
    g.s.structures[1].fuel = 0;
    expect(idleNote(g, 'st', 900)).toMatch(/needs a fire/);
  });
  it('offers smoking a batch once there is fish and a fire', () => {
    const g = camp(); g.s.inv.fish_raw = 900;
    expect(mayAct(g, 'st', 900).map((a) => a.id)).toEqual(['smoke']);
  });
});

describe('a tap on open water takes you to the bank (owner, Dec 25)', () => {
  const lake = grid([
    '............',
    '....~~~~....',
    '....~~~~....',
    '....~~~~....',
    '............',
  ]);
  const wet = (g: ReturnType<typeof grid>) => (x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && g.at(x, y) === '~';

  it('walks you to the bank nearest the water you tapped, on your side of the lake', () => {
    // Tapped mid-lake from the west: the west bank is 3 tiles from the tap and 2 from you; the others are further round.
    const r = shoreFor(lake.walk, wet(lake), lake.w, lake.h, { x: 1.5, y: 2.5 }, { x: 6.5, y: 2.5 })!;
    expect(r.to).toEqual({ x: 3.5, y: 2.5 });
    expect(r.path).toEqual([{ x: 2.5, y: 2.5 }, { x: 3.5, y: 2.5 }]);
  });

  it('takes you round to the far bank when that is the water you tapped', () => {
    const r = shoreFor(lake.walk, wet(lake), lake.w, lake.h, { x: 1.5, y: 2.5 }, { x: 7.5, y: 2.5 })!;
    expect(r.to).toEqual({ x: 8.5, y: 2.5 });
    expect(r.path.at(-1)).toEqual({ x: 8.5, y: 2.5 });
    for (const s of r.path) expect(lake.walk(Math.floor(s.x), Math.floor(s.y))).toBe(true); // round the lake, never through it
  });

  it('asks no walk of you when you already stand on that bank', () => {
    const r = shoreFor(lake.walk, wet(lake), lake.w, lake.h, { x: 3.5, y: 2.5 }, { x: 4.5, y: 2.5 })!;
    expect(r).toEqual({ to: { x: 3.5, y: 2.5 }, path: [] });
  });

  it('passes over ground it can\'t get you to: an island is no bank to you', () => {
    const isle = grid([
      '..............',
      '..~~~~~~~~~...',
      '..~~~~~.~~~...',
      '..~~~~~~~~~...',
      '..............',
    ]);
    // The island is one tile from the tap; the nearest bank you can walk to is on the north shore.
    const r = shoreFor(isle.walk, wet(isle), isle.w, isle.h, { x: 0.5, y: 2.5 }, { x: 6.5, y: 2.5 })!;
    expect(r.to).toEqual({ x: 5.5, y: 0.5 });
  });

  it('says no when no bank near the tap can be reached', () => {
    expect(shoreFor(() => false, wet(lake), lake.w, lake.h, { x: 1.5, y: 2.5 }, { x: 6.5, y: 2.5 })).toBeNull();
    const sea = grid(Array(5).fill('~'.repeat(40)));
    expect(shoreFor(sea.walk, wet(sea), sea.w, sea.h, { x: 1.5, y: 2.5 }, { x: 30.5, y: 2.5 })).toBeNull();
  });

  /** A fresh game stood (looking only) on the first tile round the drop that passes. */
  function stood(seed: string, kit: string[], ok: (g: Game, x: number, y: number) => boolean): Game {
    const g = new Game(newGame(seed, 0, kit));
    const x0 = g.tx, y0 = g.ty;
    for (let r = 0; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = x0 + dx, y = y0 + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !g.inBounds(x, y) || isWater(g.tileAt(x, y)) || !ok(g, x, y)) continue;
      g.s.x = x + 0.5; g.s.y = y + 0.5;
      return g;
    }
    throw new Error('no such tile near the drop');
  }
  const round = (g: Game, x: number, y: number, r: number, test: (t: Tile) => boolean) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (g.inBounds(x + dx, y + dy) && test(g.tileAt(x + dx, y + dy))) return true;
    return false;
  };

  it('at the bank, the water has a menu of its own: the water jobs and nothing else', () => {
    const g = stood('tap-water', ['pot', 'line', 'axe', 'knife'], (gm, x, y) => round(gm, x, y, 1, (t) => t === Tile.Water || t === Tile.Deep));
    expect(inReach(g, 'water', 0)).toBe(true);
    const ids = mayAct(g, 'water', 0).map((a) => a.id);
    expect(ids).toEqual(['drink-raw', 'fill', 'fish']);
    expect(g.actionsHere().length).toBeGreaterThan(ids.length); // the coat, at least, is not the water's business
  });

  it('away from the water there is nothing of the water\'s to do', () => {
    const g = stood('tap-water', ['pot', 'line', 'axe', 'knife'], (gm, x, y) => !round(gm, x, y, 3, isWater));
    expect(inReach(g, 'water', 0)).toBe(false);
    expect(mayAct(g, 'water', 0)).toEqual([]);
  });
});

describe('in winter the water is at your ice holes: a tap on one leads to it (owner, Dec 25)', () => {
  /** A game with ice holes at these tiles (nothing else about it matters here). */
  function holes(...at: [number, number][]): Game {
    const g = new Game(newGame('tap-hole', 0, ['pot', 'line', 'axe', 'knife']));
    g.s.iceHoles = at.map(([x, y]) => g.idx(x, y));
    return g;
  }

  it('a tap on the hole, or a fingertip beside it, is a tap on that hole', () => {
    const g = holes([10, 10]);
    expect(holeAt(g, { x: 10.5, y: 10.5 })).toEqual({ x: 10.5, y: 10.5 });
    expect(holeAt(g, { x: 11.2, y: 10.5 })).toEqual({ x: 10.5, y: 10.5 }); // 0.7 of a tile off its middle
    expect(holeAt(g, { x: 10.5, y: 9.65 })).toEqual({ x: 10.5, y: 10.5 }); // 0.85 off
  });

  it('a tap a full tile away is a tap on the ice, not on the hole', () => {
    const g = holes([10, 10]);
    expect(holeAt(g, { x: 11.5, y: 10.5 })).toBeNull();
    expect(holeAt(g, { x: 10.5, y: 11.45 })).toBeNull(); // 0.95 off
  });

  it('of two holes side by side, the one nearer the tap', () => {
    const g = holes([10, 10], [11, 10]);
    expect(holeAt(g, { x: 11.1, y: 10.5 })).toEqual({ x: 11.5, y: 10.5 });
    expect(holeAt(g, { x: 10.9, y: 10.5 })).toEqual({ x: 10.5, y: 10.5 });
  });

  it('no holes, no hole', () => {
    expect(holeAt(holes(), { x: 10.5, y: 10.5 })).toBeNull();
  });

  it('a hole counts as in reach exactly as far off as the game lets you use it', () => {
    const g = holes([10, 10]);
    g.s.x = 10.5 + HOLE_REACH; g.s.y = 10.5;
    expect(g.iceHoleNear()).toBe(true);
    g.s.x = 10.5 + HOLE_REACH + 0.05;
    expect(g.iceHoleNear()).toBe(false);
  });

  it('you stop at the hole\'s edge on the side you came from, not in the middle of it', () => {
    const ice = () => true;
    // From due west, 6 tiles off: 0.7 of a tile short of the hole's middle.
    const p = holeStand(ice, { x: 4.5, y: 10.5 }, { x: 10.5, y: 10.5 });
    expect(p.x).toBeCloseTo(9.8, 9);
    expect(p.y).toBeCloseTo(10.5, 9);
    // From the north-east (a 3-4-5 triangle): 0.7 back along that line.
    const q = holeStand(ice, { x: 13.5, y: 6.5 }, { x: 10.5, y: 10.5 });
    expect(q.x).toBeCloseTo(10.5 + 0.7 * 0.6, 9);
    expect(q.y).toBeCloseTo(10.5 - 0.7 * 0.8, 9);
  });

  it('where the edge on your side is no place to stand, you stand at the hole itself', () => {
    // The tile west of the hole (x 9) can't be walked: from the west you'd stop on it, so the hole's own tile it is.
    const walk = (x: number, _y: number) => x !== 9;
    expect(holeStand(walk, { x: 4.5, y: 10.5 }, { x: 10.1, y: 10.5 })).toEqual({ x: 10.1, y: 10.5 });
    // Already on its middle: nowhere to come from, so there.
    expect(holeStand(() => true, { x: 10.5, y: 10.5 }, { x: 10.5, y: 10.5 })).toEqual({ x: 10.5, y: 10.5 });
  });
});
