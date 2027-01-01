// Tap (or click) a thing in the world to walk over and act on it.
import { describe, it, expect } from 'vitest';
import { findPath, holeAt, wayToHole, HOLE_REACH, idleNote, inReach, leadTo, mayAct, shoreFor, steer, standFor, pickSprite, objectName, tapCost, tapWalk, type Lead, type Pt } from '../src/game/tap';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import { walkFrame, GAME_MIN_PER_SEC } from '../src/sim/move';
import { Tile, isWater } from '../src/sim/world';
import { verifySave } from '../src/sim/replay';
import { overflowAt } from '../src/sim/winter';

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

  it('never marches you round the lake: a tap by the far bank leads to your own', () => {
    const wide = grid([
      '..............',
      '..~~~~~~~~~~..',
      '..~~~~~~~~~~..',
      '..~~~~~~~~~~..',
      '..~~~~~~~~~~..',
      '..~~~~~~~~~~..',
      '..............',
    ]);
    const r = shoreFor(wide.walk, wet(wide), wide.w, wide.h, { x: 0.5, y: 3.5 }, { x: 11.5, y: 3.5 })!;
    expect(r.path).toEqual([{ x: 1.5, y: 3.5 }]); // one step to your own bank, not fifteen round to the other
  });

  it('but goes along your own shore to where you tapped', () => {
    const shore = grid([
      '................',
      '................',
      '~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~',
    ]);
    const r = shoreFor(shore.walk, wet(shore), shore.w, shore.h, { x: 1.5, y: 1.5 }, { x: 12.5, y: 2.5 })!;
    expect(Math.abs(r.to.x - 12.5)).toBeLessThanOrEqual(1); expect(r.to.y).toBe(1.5);
  });

  it('water far out on a big lake leads to the bank nearest you', () => {
    const big = grid(['.'.repeat(60), ...Array(39).fill('.' + '~'.repeat(58) + '.'), '.'.repeat(60)]);
    const r = shoreFor(big.walk, wet(big), big.w, big.h, { x: 0.5, y: 20.5 }, { x: 40.5, y: 20.5 })!; // 40 tiles out
    expect(r).toEqual({ to: { x: 0.5, y: 20.5 }, path: [] });
  });

  it('would sooner stand beside a tree or your fire than on it', () => {
    const shore = grid(['.......', '.......', '~~~~~~~']);
    const fire = (x: number, y: number) => (x === 3 && y === 1 ? 6 : 0);
    const r = shoreFor(shore.walk, wet(shore), shore.w, shore.h, { x: 3.5, y: 0.5 }, { x: 3.5, y: 2.5 }, fire)!;
    expect(r.to.y).toBe(1.5); expect(r.to.x).not.toBe(3.5);
  });

  it('the creek is not the lake: a tap on one doesn\'t lead to a bank of the other', () => {
    const both = grid(['.......', '~......', '~.....=', '~.....=']);
    const water = (x: number, y: number) => '~='.includes(both.at(x, y)), creek = (x: number, y: number) => both.at(x, y) === '=', walk = (x: number, y: number) => both.at(x, y) === '.';
    const from = { x: 1.5, y: 2.5 }; // on the lake's bank already
    expect(shoreFor(walk, water, both.w, both.h, from, { x: 6.5, y: 2.5 }, undefined, creek)!.to.x).toBe(5.5);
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
    // The island is one tile from the tap, and nothing else is within two.
    const r = shoreFor(isle.walk, wet(isle), isle.w, isle.h, { x: 0.5, y: 2.5 }, { x: 6.5, y: 2.5 })!;
    expect(r.to).not.toEqual({ x: 7.5, y: 2.5 }); expect(r.path.at(-1)).toEqual(r.to);
    for (const s of r.path) expect(isle.at(Math.floor(s.x), Math.floor(s.y))).toBe('.');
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

  const off = (p: Pt, h: Pt) => Math.hypot(p.x - h.x, p.y - h.y);

  it('you stop at the hole\'s edge on the side you came from, not in the middle of it', () => {
    const ice = () => true, hole = { x: 10.5, y: 10.5 };
    // From due west, 6 tiles off: 0.7 of a tile short of the hole's middle.
    const p = wayToHole(ice, 30, 30, { x: 4.5, y: 10.5 }, hole)!.at(-1)!;
    expect(p.x).toBeCloseTo(9.8, 9); expect(p.y).toBeCloseTo(10.5, 9);
    // From any side: beside it, well within the game's reach, and never on it.
    for (const from of [{ x: 14.5, y: 6.5 }, { x: 13.5, y: 6.5 }, { x: 10.5, y: 2.5 }, { x: 5.2, y: 14.9 }, { x: 11.9, y: 12.1 }]) {
      const way = wayToHole(ice, 30, 30, from, hole)!, end = way.at(-1)!;
      expect(off(end, hole)).toBeLessThanOrEqual(HOLE_REACH - 0.25); expect(off(end, hole)).toBeGreaterThanOrEqual(0.6);
      for (const s of way) expect(Math.floor(s.x) === 10 && Math.floor(s.y) === 10).toBe(false);
      expect(off(end, from)).toBeLessThan(off(hole, from)); // on your side of it
    }
  });

  it('a hole chopped from the bank while the ice is thin: you stand on the bank, within reach of it', () => {
    // The hole is a corner off the bank; the ice (x 10 and on, y 10 and on) won't carry you.
    const land = (x: number, y: number) => x < 10 || y < 10, hole = { x: 10.5, y: 10.5 };
    const end = wayToHole(land, 30, 30, { x: 4.5, y: 6.5 }, hole)!.at(-1)!;
    expect(land(Math.floor(end.x), Math.floor(end.y))).toBe(true);
    expect(off(end, hole)).toBeLessThanOrEqual(HOLE_REACH - 0.25);
    const corner = (x: number, y: number) => x < 10 && y < 10; // only the one tile, corner to corner with it
    const last = wayToHole(corner, 30, 30, { x: 4.5, y: 6.5 }, hole)!.at(-1)!;
    expect([Math.floor(last.x), Math.floor(last.y)]).toEqual([9, 9]);
    expect(off(last, hole)).toBeLessThanOrEqual(HOLE_REACH - 0.25);
  });

  it('says no when nothing beside the hole can be reached', () => {
    expect(wayToHole((x) => x < 8, 30, 30, { x: 4.5, y: 10.5 }, { x: 10.5, y: 10.5 })).toBeNull();
  });
});

describe('where a tap leads, the same in both games (owner, Dec 25)', () => {
  const KIT = ['pot', 'line', 'axe', 'knife'], all = () => true;
  /** A game on a day of the season, stood at a spot (looking only). */
  function on(seed: string, slot: number, day: number, at?: Pt): Game {
    const g = new Game(newGame(seed, slot, KIT));
    g.s.minute = START_MINUTE + (day - 1) * 1440; g.s.lastDay = day;
    if (at) { g.s.x = at.x; g.s.y = at.y; }
    return g;
  }
  const lead = (g: Game, at: Pt, kind: 'spot' | 'st' = 'spot', id = 0) => leadTo(g, { kind, id, at }, all) as Lead;
  const tile = (p: Pt) => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
  const nearest = (g: Game, ok: (x: number, y: number) => boolean) => {
    let best: Pt | null = null, d = 1e9;
    for (let y = 1; y < g.world.h - 1; y++) for (let x = 1; x < g.world.w - 1; x++) { const n = Math.hypot(x + 0.5 - g.s.x, y + 0.5 - g.s.y); if (n < d && ok(x, y)) { d = n; best = { x: x + 0.5, y: y + 0.5 }; } }
    return best!;
  };

  it('ground you have never seen leads nowhere, and nothing is said', () => {
    const g = on('shore-7', 3, 2);
    expect(leadTo(g, { kind: 'spot', id: 0, at: { x: 5.5, y: 150.5 } }, () => false)).toBeNull();
  });

  it('standing at the lake, a tap on its water opens the water\'s jobs where you stand, however far out it falls', () => {
    const g = on('shore-7', 3, 2, { x: 101.5, y: 18.5 });
    expect(g.lakeNear()).not.toBeNull();
    for (const at of [{ x: 102.5, y: 18.5 }, { x: 107.5, y: 18.5 }, { x: 110.5, y: 10.5 }]) { // (the second one was 58 tiles round the lake)
      expect(isWater(g.tileAt(Math.floor(at.x), Math.floor(at.y)))).toBe(true);
      expect(lead(g, at)).toMatchObject({ kind: 'water', there: true, path: [], mark: at });
    }
  });

  it('from the woods, a tap on the lake walks you to the bank', () => {
    const g = on('shore-7', 3, 2, { x: 95.5, y: 15.5 });
    expect(g.waterNear()).toBeNull();
    const to = lead(g, { x: 104.5, y: 15.5 });
    expect(to).toMatchObject({ kind: 'water', there: false, mark: { x: 104.5, y: 15.5 } }); expect(to.word).toBeUndefined();
    const end = tile(to.path.at(-1)!);
    g.s.x = end.x + 0.5; g.s.y = end.y + 0.5;
    expect(isWater(g.tileAt(end.x, end.y))).toBe(false); expect(g.lakeNear()).not.toBeNull();
    expect(to.path.length).toBeLessThan(15);
  });

  it('while the ice is thin: never out on it, and it says why', () => {
    const g = on('shore-7', 3, 24, { x: 95.5, y: 15.5 });
    const to = lead(g, { x: 104.5, y: 15.5 });
    expect(to).toMatchObject({ kind: 'water', there: false, word: 'The ice out there is too thin to walk on.' });
    for (const s of to.path) expect([Tile.Water, Tile.Deep]).not.toContain(g.tileAt(Math.floor(s.x), Math.floor(s.y)));
  });

  it('while the ice is thin, a tap on your hole by the bank means the hole, not the nearest bank', () => {
    const g = on('shore-7', 3, 24, { x: 101.5, y: 18.5 });
    const h = g.lakeNear()!, hole = { x: h.x + 0.5, y: h.y + 0.5 };
    g.s.iceHoles = [g.idx(h.x, h.y)];
    expect(lead(g, hole)).toMatchObject({ kind: 'water', there: true, mark: hole }); // at it already
    g.s.x = 95.5; g.s.y = 15.5;
    const to = lead(g, hole), end = to.path.at(-1)!;
    expect(to).toMatchObject({ kind: 'water', there: false, mark: hole }); expect(to.word).toBeUndefined(); // the ice is no news at a hole you cut yourself
    g.s.x = end.x; g.s.y = end.y;
    expect(g.iceHoleNear()).toBe(true); expect(isWater(g.tileAt(...(Object.values(tile(end)) as [number, number])))).toBe(false);
    expect(g.actionsHere().some((a) => a.id === 'fill')).toBe(true); // so there is water to be had
  });

  it('while the ice is thin the creek still runs under it: a tap on it leads to its bank, not out onto it, and it says why', () => {
    const g = on('tap-hole', 0, 24), c = nearest(g, (x, y) => g.tileAt(x, y) === Tile.Creek);
    const to = lead(g, c), end = tile(to.path.at(-1)!);
    expect(to).toMatchObject({ kind: 'water', there: false, word: 'The ice on the creek is too thin to walk on.' });
    expect(isWater(g.tileAt(end.x, end.y))).toBe(false);
    expect((lead(on('tap-hole', 0, 2), c) as { word?: string }).word).toBeUndefined(); // open water needs no telling
    g.s.x = end.x + 0.5; g.s.y = end.y + 0.5;
    expect(g.creekNear()).toBe(true); expect(g.actionsHere().some((a) => a.id === 'fill')).toBe(true);
    // Frozen hard, it is ground like any other.
    const w = on('tap-hole', 0, 40);
    expect(lead(w, c)).toMatchObject({ kind: 'spot', there: false }); expect(tile(lead(w, c).path.at(-1)!)).toEqual(tile(c));
  });

  it('over the frozen lake it goes round the dark patches of slush, or through them when there is no other way', () => {
    const g = on('shore-7', 3, 40), slush = (x: number, y: number) => overflowAt(g.s.seed, g.tileAt(x, y), x, y, g.season), ice = (x: number, y: number) => [Tile.Water, Tile.Deep].includes(g.tileAt(x, y));
    // A patch with ice all round it, tapped across from its west side to its east.
    const p = nearest(g, (x, y) => slush(x, y) && [-3, -2, -1, 0, 1, 2, 3].every((a) => [-1, 0, 1].every((b) => ice(x + a, y + b))) && !slush(x - 3, y) && !slush(x + 3, y));
    g.s.x = p.x - 3; g.s.y = p.y;
    const to = lead(g, { x: p.x + 3, y: p.y });
    expect(to).toMatchObject({ kind: 'spot', there: false }); expect(tile(to.path.at(-1)!)).toEqual(tile({ x: p.x + 3, y: p.y }));
    expect(to.path.filter((s) => slush(Math.floor(s.x), Math.floor(s.y)))).toEqual([]);
    const straight = findPath(tapWalk(g, false, all), g.world.w, g.world.h, { x: g.s.x, y: g.s.y }, { x: p.x + 3, y: p.y })!;
    expect(straight.some((s) => slush(Math.floor(s.x), Math.floor(s.y)))).toBe(true); // as the crow flies it's right through
    expect(tile(lead(g, p).path.at(-1)!)).toEqual(tile(p)); // tapped itself, that's where you go
    // It costs nothing before the lake is solid, and bog is only slow.
    expect(tapCost(on('shore-7', 3, 24))(Math.floor(p.x), Math.floor(p.y))).toBe(0);
    const bog = nearest(g, (x, y) => g.tileAt(x, y) === Tile.Bog);
    expect(tapCost(g)(Math.floor(bog.x), Math.floor(bog.y))).toBeCloseTo(0.6, 9);
  });

  it('in the deep snow of late winter it keeps to a path you have packed, when that is not far round', () => {
    const g = on('tap-hole', 0, 53), open = (x: number, y: number) => ![Tile.Water, Tile.Deep, Tile.Creek, Tile.Rock, Tile.Bog].includes(g.tileAt(x, y));
    const p = nearest(g, (x, y) => Array.from({ length: 13 * 5 }, (_, i) => [x + (i % 13), y - 1 + Math.floor(i / 13)]).every(([a, b]) => open(Math.floor(a), Math.floor(b)))), x = Math.floor(p.x), y = Math.floor(p.y);
    // Twelve tiles east, with a packed path that bows two tiles south.
    const bow = Array.from({ length: 13 }, (_, i) => ({ x: x + i, y: y + Math.min(2, i, 12 - i) }));
    g.s.x = p.x; g.s.y = p.y;
    const off = () => lead(g, { x: p.x + 12, y: p.y }).path.filter((s) => !bow.some((b) => b.x === Math.floor(s.x) && b.y === Math.floor(s.y))).length;
    expect(off()).toBeGreaterThan(5);
    for (const b of bow) (g.s.trail ??= {})[g.idx(b.x, b.y)] = 9;
    expect(off()).toBe(0);
    expect(tapCost(g)(x + 4, y)).toBeGreaterThan(tapCost(on('tap-hole', 0, 40))(x + 4, y));
  });

  it('a thing in reach: you\'re there. A thing further off: the way to it', () => {
    const g = on('shore-7', 3, 2);
    const put = (x: number, y: number) => { const st = { id: g.s.nextStructId++, type: 'snare' as const, x, y, progress: 9, built: true, fuel: 0, lastCheck: 0 }; g.s.structures.push(st); return st; };
    const near = put(g.tx, g.ty), far = put(g.tx - 6, g.ty + 1), at = (st: { x: number; y: number }) => ({ x: st.x + 0.5, y: st.y + 0.5 });
    expect(lead(g, at(near), 'st', near.id)).toEqual({ kind: 'st', id: near.id, there: true, path: [], mark: at(near) });
    const to = lead(g, at(far), 'st', far.id);
    expect(to).toMatchObject({ kind: 'st', id: far.id, there: false, mark: at(far) });
    const end = to.path.at(-1)!; expect(Math.hypot(end.x - at(far).x, end.y - at(far).y)).toBeLessThanOrEqual(1.5);
  });

  it('says why when there is no way: only over the creek, or none at all', () => {
    const g = on('tap-hole', 0, 2), dry = (x: number, y: number) => !isWater(g.tileAt(x, y)) && !g.isExplored(x, y);
    const c = tile(nearest(g, (x, y) => g.tileAt(x, y) === Tile.Creek && !g.isExplored(x, y) && dry(x - 1, y) && dry(x + 1, y)));
    g.s.x = c.x - 0.5; g.s.y = c.y + 0.5;
    const across = { x: c.x + 1.5, y: c.y + 0.5 }, lane = (x: number, y: number) => y === c.y && Math.abs(x - c.x) <= 1; // all you have seen: one lane over it
    expect(leadTo(g, { kind: 'spot', id: 0, at: across }, lane)).toBe('You\'d have to wade the creek to get there.');
    expect(leadTo(g, { kind: 'st', id: 1, at: across }, (x, y) => lane(x, y) && x < c.x)).toBe('You can\'t get there from here.');
    // With a skin of ice on it, it would be a gamble instead; frozen hard, you just walk over.
    const over = (day: number) => { const w = on('tap-hole', 0, day); w.s.x = c.x - 0.5; w.s.y = c.y + 0.5; return leadTo(w, { kind: 'spot', id: 0, at: across }, lane); };
    expect(over(24)).toBe('You\'d have to cross the creek, and its ice is too thin to trust.');
    expect(over(40)).toMatchObject({ kind: 'spot', there: false });
    expect(leadTo(g, { kind: 'spot', id: 0, at: { x: g.s.x, y: g.s.y } }, all)).toBeNull(); // the ground under you: nothing to do, nothing to say
  });
});
