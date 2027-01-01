import { Rng, fbm, hash2 } from './rng';

export const PLAYER_SLOTS = 12;

/**
 * World generations (#41). A world is part of the rules: a run keeps the world it started on, so
 * runs begun before the 160×160 map keep playing on their 96×96 one (GameState.worldGen).
 * 3 is 2's land to the last tree, with the few starts that stood on an islet moved to better ground (moveStranded).
 */
export const WORLD_GEN = 3;
export const WORLD_SIZE: Record<number, number> = { 1: 96, 2: 160, 3: 160 };

export enum Tile {
  Deep = 0,
  Water = 1,
  Sand = 2,
  Meadow = 3,
  Forest = 4,
  Rock = 5,
  Bog = 6,
  Creek = 7,
}

/** A snag is a dead standing tree (#42): firewood if you fell it, a hazard to a shelter built under it. */
export type ObjectType = 'spruce' | 'birch' | 'deadfall' | 'bush' | 'mushroom' | 'rocks' | 'cattail' | 'snag';

export interface WorldObject {
  id: number;
  type: ObjectType;
  x: number;
  y: number;
  /** How many harvests are left. Trees have 1. */
  amount: number;
}

export interface World {
  seed: number;
  /** Which generator made it, and its size in tiles. */
  gen: number;
  w: number;
  h: number;
  tiles: Uint8Array;
  objects: WorldObject[];
  drops: { x: number; y: number }[];
  /**
   * #90: how high the land stands, in steps (0 = water level .. HEIGHT_STEPS). Kept from world
   * generation for drawing banks, ledges and the view from high ground; no rule reads it, and it
   * draws no random numbers, so tiles and objects are exactly as before.
   */
  heights?: Uint8Array;
}

/** #90: steps of land height above the water. */
export const HEIGHT_STEPS = 6;

/** #90: land height in steps from the generator's elevation: water 0, rock a step proud of the land round it. */
function heightsOf(elev: Float32Array, tiles: Uint8Array, waterT: number, top: number): Uint8Array {
  const out = new Uint8Array(tiles.length);
  const span = Math.max(1e-6, top - waterT);
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i] as Tile;
    if (t === Tile.Deep || t === Tile.Water) continue;
    const step = Math.max(1, Math.min(HEIGHT_STEPS - 1, 1 + Math.floor(((elev[i] - waterT) / span) * (HEIGHT_STEPS - 1))));
    // A creek cuts a step down into the land; bare rock stands a step up as a ledge.
    out[i] = t === Tile.Creek ? Math.max(1, step - 1) : t === Tile.Rock ? Math.min(HEIGHT_STEPS, step + 1) : step;
  }
  return out;
}


export function isWater(t: Tile): boolean {
  return t === Tile.Deep || t === Tile.Water || t === Tile.Creek;
}

export function generateWorld(seed: number, gen = WORLD_GEN): World {
  return gen === 1 ? legacyWorld(seed) : wildWorld(seed, gen);
}

// ---------------------------------------------------------------------------------------------
// Generation 1: the original 96×96 map. Runs started before rules v7 still play on it, so it must
// keep producing exactly the same world: don't change anything in this section.
// ---------------------------------------------------------------------------------------------

function legacyWorld(seed: number): World {
  const W = 96, H = 96;
  const idx = (x: number, y: number) => y * W + x;
  const tiles = new Uint8Array(W * H);
  const rng = new Rng(hash2(seed, 77));
  // Lake basins: one big lake plus a smaller pond.
  const lakes = [
    { x: rng.range(0.25, 0.45) * W, y: rng.range(0.3, 0.7) * H, r: W * 0.33 },
    { x: rng.range(0.65, 0.85) * W, y: rng.range(0.15, 0.85) * H, r: W * 0.14 },
  ];
  const elev = new Float32Array(W * H);
  const moist = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let basin = 1;
      for (const l of lakes) {
        const d = Math.hypot(x - l.x, y - l.y) / l.r;
        basin = Math.min(basin, d);
      }
      const n = fbm(seed, x / 18, y / 18, 5);
      // Keep a border of land so nobody is dropped at the map edge.
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
      const edgeLift = edge < 4 ? (4 - edge) * 0.08 : 0;
      elev[idx(x, y)] = basin * 0.65 + n * 0.55 + edgeLift;
      moist[idx(x, y)] = fbm(seed + 999, x / 14, y / 14, 4);
    }
  }
  const sorted = Array.from(elev).sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.floor(p * (sorted.length - 1))];
  const deepT = q(0.13), waterT = q(0.22), sandT = q(0.25), rockT = q(0.93);
  for (let i = 0; i < tiles.length; i++) {
    const e = elev[i], m = moist[i];
    let t: Tile;
    if (e < deepT) t = Tile.Deep;
    else if (e < waterT) t = Tile.Water;
    else if (e < sandT) t = Tile.Sand;
    else if (e > rockT) t = Tile.Rock;
    else if (m > 0.63) t = Tile.Bog;
    else if (m < 0.36) t = Tile.Meadow;
    else t = Tile.Forest;
    tiles[i] = t;
  }
  carveCreek(tiles, W, H, elev, rng, 6);

  const objects: WorldObject[] = [];
  let nextId = 1;
  const orng = new Rng(hash2(seed, 1234));
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const t = tiles[idx(x, y)] as Tile;
      const r = orng.next();
      const add = (type: ObjectType, amount: number) => objects.push({ id: nextId++, type, x, y, amount });
      if (t === Tile.Forest) {
        if (r < 0.3) add('spruce', 1);
        else if (r < 0.42) add('birch', 1);
        else if (r < 0.5) add('deadfall', 4);
        else if (r < 0.53) add('mushroom', 2);
        else if (r < 0.55) add('bush', 3);
      } else if (t === Tile.Meadow) {
        if (r < 0.08) add('bush', 4);
        else if (r < 0.12) add('birch', 1);
        else if (r < 0.15) add('deadfall', 3);
      } else if (t === Tile.Bog) {
        if (r < 0.1) add('spruce', 1);
        else if (r < 0.16) add('cattail', 3);
        else if (r < 0.2) add('bush', 3);
      } else if (t === Tile.Rock) {
        if (r < 0.2) add('rocks', 6);
        else if (r < 0.28) add('spruce', 1);
      } else if (t === Tile.Sand) {
        if (r < 0.08 && nearType(tiles, W, H, x, y, Tile.Water)) add('cattail', 3);
        else if (r < 0.14) add('deadfall', 2);
        else if (r < 0.17) add('rocks', 4);
      }
    }
  }
  const drops = legacyDrops(tiles, W, H, seed, objects);
  // Clear objects off the drop tiles.
  const dropSet = new Set(drops.map((d) => idx(d.x, d.y)));
  return { seed, gen: 1, w: W, h: H, tiles, objects: objects.filter((o) => !dropSet.has(idx(o.x, o.y))), drops, heights: heightsOf(elev, tiles, waterT, q(0.99)) };
}

function nearType(tiles: Uint8Array, W: number, H: number, x: number, y: number, t: Tile, r = 1): boolean {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && tiles[ny * W + nx] === t) return true;
    }
  return false;
}

/** Start from the highest of `tries` random points (at least `margin` from the edge) and walk downhill to water. */
function carveCreek(tiles: Uint8Array, W: number, H: number, elev: Float32Array, rng: Rng, margin: number, avoid: { x: number; y: number }[] = [], tries = 200) {
  let best = -1, bx = 0, by = 0;
  for (let i = 0; i < tries; i++) {
    const x = rng.int(margin, W - margin - 1), y = rng.int(margin, H - margin - 1);
    const e = elev[y * W + x];
    if (avoid.some((a) => Math.hypot(a.x - x, a.y - y) < 40)) continue;
    if (e > best && !isWater(tiles[y * W + x] as Tile)) { best = e; bx = x; by = y; }
  }
  if (best < 0) return null;
  let x = bx, y = by;
  for (let step = 0; step < 300; step++) {
    if (isWater(tiles[y * W + x] as Tile) && tiles[y * W + x] !== Tile.Creek) break;
    tiles[y * W + x] = Tile.Creek;
    let nx = x, ny = y, ne = Infinity;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cx = x + dx, cy = y + dy;
      if (!(cx >= 0 && cy >= 0 && cx < W && cy < H) || tiles[cy * W + cx] === Tile.Creek) continue;
      const e = elev[cy * W + cx] + rng.range(0, 0.04);
      if (e < ne) { ne = e; nx = cx; ny = cy; }
    }
    if (nx === x && ny === y) break;
    x = nx; y = ny;
  }
  return { x: bx, y: by };
}

/** 12 drop points along the shore, spread as far apart as possible. */
function legacyDrops(tiles: Uint8Array, W: number, H: number, seed: number, objects: WorldObject[]): { x: number; y: number }[] {
  let candidates: { x: number; y: number }[] = [];
  for (let y = 5; y < H - 5; y++)
    for (let x = 5; x < W - 5; x++) {
      const t = tiles[y * W + x];
      if ((t === Tile.Sand || t === Tile.Forest || t === Tile.Meadow) && nearType(tiles, W, H, x, y, Tile.Water, 2) && nearType(tiles, W, H, x, y, Tile.Forest, 4))
        candidates.push({ x, y });
    }
  // Fairness: only drop people where there is plenty of timber, firewood and wild food nearby.
  const near = (c: { x: number; y: number }, types: string[], r: number) =>
    objects.reduce((n, o) => n + (types.includes(o.type) && Math.abs(o.x - c.x) <= r && Math.abs(o.y - c.y) <= r && Math.hypot(o.x - c.x, o.y - c.y) <= r ? 1 : 0), 0);
  const FOOD = ['bush', 'cattail', 'mushroom'];
  let picked = false;
  for (const minFood of [14, 12, 10]) {
    for (const minTrees of [55, 45, 35]) {
      const good = candidates.filter((c) => near(c, ['spruce', 'birch'], 12) >= minTrees && near(c, ['deadfall'], 12) >= 8 && near(c, FOOD, 12) >= minFood);
      if (good.length >= 40) { candidates = good; picked = true; break; }
    }
    if (picked) break;
  }
  if (!picked) {
    const good = candidates.filter((c) => near(c, ['deadfall'], 12) >= 8);
    if (good.length >= 40) candidates = good;
  }
  return spread(candidates, seed);
}

/** Farthest-point sampling from a seeded first pick. */
function spread(candidates: { x: number; y: number }[], seed: number): { x: number; y: number }[] {
  const rng = new Rng(hash2(seed, 4242));
  const drops = [candidates[rng.int(0, candidates.length - 1)]];
  while (drops.length < PLAYER_SLOTS && drops.length < candidates.length) {
    let best = candidates[0], bestD = -1;
    for (const c of candidates) {
      const d = Math.min(...drops.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
      if (d > bestD) { bestD = d; best = c; }
    }
    drops.push(best);
  }
  return drops;
}

// ---------------------------------------------------------------------------------------------
// Generation 2 (#41): 160×160 with regional variety. Same noise scale as gen 1 (more hills, not
// stretched ones), a lake about the old size plus ponds, two or three creeks, dense stands and thin
// barrens, rocky ridges, dead snags (#42), and drops that each have a good build site nearby.
// ---------------------------------------------------------------------------------------------

/** Sums over a rectangle in O(1): a summed-area table of a per-tile value. */
class Sums {
  private t: Float64Array;
  constructor(private W: number, private H: number, value: (i: number) => number) {
    this.t = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) {
      let row = 0;
      for (let x = 0; x < W; x++) {
        row += value(y * W + x);
        this.t[(y + 1) * (W + 1) + x + 1] = this.t[y * (W + 1) + x + 1] + row;
      }
    }
  }
  /** Sum over the square of radius r around (x, y), clipped to the map. */
  box(x: number, y: number, r: number): number {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(this.W, x + r + 1), y1 = Math.min(this.H, y + r + 1);
    const W1 = this.W + 1;
    return this.t[y1 * W1 + x1] - this.t[y0 * W1 + x1] - this.t[y1 * W1 + x0] + this.t[y0 * W1 + x0];
  }
}

/** How much a tile breaks the wind around a camp (#42). */
export function windbreak(t: Tile): number {
  return t === Tile.Forest ? 1 : t === Tile.Bog ? 0.3 : 0;
}

/** Ground wetness at a camp (#42): a bog is wet, the shore and sand damp. */
export function dampOf(tileAt: (x: number, y: number) => Tile, x: number, y: number): number {
  const t = tileAt(x, y);
  if (t === Tile.Bog) return 1;
  if (t === Tile.Sand || t === Tile.Creek) return 0.5;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isWater(tileAt(x + dx, y + dy))) return 0.5;
  return 0;
}

/** Exposure 0..1 (#42): 1 minus the average windbreak in the 7×7 box around a tile. */
export function exposureOf(tileAt: (x: number, y: number) => Tile, x: number, y: number): number {
  let sum = 0;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) sum += windbreak(tileAt(x + dx, y + dy));
  return 1 - sum / 49;
}

function wildWorld(seed: number, gen: number): World {
  const W = WORLD_SIZE[gen], H = W;
  const idx = (x: number, y: number) => y * W + x;
  const tiles = new Uint8Array(W * H);
  const rng = new Rng(hash2(seed, 2077));
  // A big lake about the size of the old one, plus two ponds, placed so they don't overlap.
  const lakes: { x: number; y: number; r: number }[] = [];
  for (const r of [32, rng.range(12, 16), rng.range(10, 14)]) {
    for (let tries = 0; tries < 60; tries++) {
      const l = { x: rng.range(r + 10, W - r - 10), y: rng.range(r + 10, H - r - 10), r };
      if (lakes.every((o) => Math.hypot(o.x - l.x, o.y - l.y) > o.r + l.r + 8)) { lakes.push(l); break; }
    }
  }
  const elev = new Float32Array(W * H);
  const moist = new Float32Array(W * H);
  const dens = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let basin = 1;
      for (const l of lakes) basin = Math.min(basin, Math.hypot(x - l.x, y - l.y) / l.r);
      const n = fbm(seed, x / 18, y / 18, 5);
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
      const edgeLift = edge < 4 ? (4 - edge) * 0.08 : 0;
      elev[idx(x, y)] = basin * 0.65 + n * 0.55 + edgeLift;
      moist[idx(x, y)] = fbm(seed + 999, x / 14, y / 14, 4);
      // Regional density: dense spruce stands here, thin birch barrens there.
      const f = Math.max(0, Math.min(1, (fbm(seed + 555, x / 24, y / 24, 3) - 0.5) * 2.2 + 0.5));
      dens[idx(x, y)] = 0.45 + 1.1 * f;
    }
  }
  const sorted = Array.from(elev).sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.floor(p * (sorted.length - 1))];
  const deepT = q(0.11), waterT = q(0.19), sandT = q(0.22), ridgeT = q(0.86), rockT = q(0.92);
  for (let i = 0; i < tiles.length; i++) {
    const e = elev[i], m = moist[i];
    let t: Tile;
    if (e < deepT) t = Tile.Deep;
    else if (e < waterT) t = Tile.Water;
    else if (e < sandT) t = Tile.Sand;
    else if (e > rockT) t = Tile.Rock;
    else if (m > 0.63) t = Tile.Bog;
    else if (m < 0.36) t = Tile.Meadow;
    else t = Tile.Forest;
    tiles[i] = t;
  }
  // Two or three creeks, each from its own high ground.
  const starts: { x: number; y: number }[] = [];
  for (let c = 0; c < 3; c++) {
    const s = carveCreek(tiles, W, H, elev, rng, 8, starts, 300);
    if (s) starts.push(s);
  }

  const objects: WorldObject[] = [];
  let nextId = 1;
  const orng = new Rng(hash2(seed, 4321));
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = idx(x, y);
      const t = tiles[i] as Tile;
      const r = orng.next();
      const d = dens[i];
      const ridge = elev[i] > ridgeT; // high ground: stony
      const add = (type: ObjectType, amount: number) => objects.push({ id: nextId++, type, x, y, amount });
      if (t === Tile.Forest) {
        if (r < 0.3 * d) add('spruce', 1);
        else if (r < 0.42 * d) add('birch', 1);
        else if (r < 0.5 * d) add('deadfall', 4);
        else if (r < 0.5 * d + 0.015) add('snag', 1);
        else if (r < 0.5 * d + 0.045) add('mushroom', 2);
        else if (r < 0.5 * d + 0.065) add('bush', 3);
        else if (ridge && r < 0.5 * d + 0.1) add('rocks', 4);
      } else if (t === Tile.Meadow) {
        if (r < 0.08 * d) add('bush', 4);
        else if (r < 0.12 * d) add('birch', 1);
        else if (r < 0.15 * d) add('deadfall', 3);
        else if (ridge && r < 0.15 * d + 0.06) add('rocks', 4);
      } else if (t === Tile.Bog) {
        if (r < 0.1 * d) add('spruce', 1);
        else if (r < 0.16 * d) add('cattail', 3);
        else if (r < 0.2 * d) add('bush', 3);
      } else if (t === Tile.Rock) {
        if (r < 0.26) add('rocks', 6);
        else if (r < 0.34) add('spruce', 1);
      } else if (t === Tile.Sand) {
        if (r < 0.08 && nearType(tiles, W, H, x, y, Tile.Water)) add('cattail', 3);
        else if (r < 0.14) add('deadfall', 2);
        else if (r < 0.19) add('rocks', 4);
      }
    }
  }
  const drops = wildDrops(tiles, W, H, seed, objects, gen);
  const dropSet = new Set(drops.map((p) => idx(p.x, p.y)));
  return { seed, gen, w: W, h: H, tiles, objects: objects.filter((o) => !dropSet.has(idx(o.x, o.y))), drops, heights: heightsOf(elev, tiles, waterT, q(0.99)) };
}

/** Drops (#41, #42): plenty of timber, firewood and food nearby, water close, and a good place to build within 12 tiles. */
function wildDrops(tiles: Uint8Array, W: number, H: number, seed: number, objects: WorldObject[], gen: number): { x: number; y: number }[] {
  const grid = (types: string[]) => {
    const a = new Float64Array(W * H);
    for (const o of objects) if (types.includes(o.type)) a[o.y * W + o.x]++;
    return a;
  };
  const treeGrid = grid(['spruce', 'birch']), woodGrid = grid(['deadfall']), foodGrid = grid(['bush', 'cattail', 'mushroom']);
  const snagGrid = grid(['snag']);
  const trees = new Sums(W, H, (i) => treeGrid[i]), snags = new Sums(W, H, (i) => snagGrid[i]);
  /** Objects within a circle of radius r: the same count the fairness checks use. */
  const within = (a: Float64Array, cx: number, cy: number, r: number) => {
    let n = 0;
    for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) n += a[y * W + x];
    return n;
  };
  const tileAt = (x: number, y: number): Tile => (x >= 0 && y >= 0 && x < W && y < H ? tiles[y * W + x] as Tile : Tile.Rock);
  const shelterBreak = new Sums(W, H, (i) => windbreak(tiles[i] as Tile));
  // A good site: walkable dry land, out of the wind, no snag within 2 tiles, timber close by.
  const good = new Sums(W, H, (i) => {
    const x = i % W, y = Math.floor(i / W);
    const t = tiles[i] as Tile;
    if (isWater(t) || x < 3 || y < 3 || x >= W - 3 || y >= H - 3) return 0;
    const exposure = 1 - shelterBreak.box(x, y, 3) / 49;
    return exposure <= 0.5 && dampOf(tileAt, x, y) === 0 && snags.box(x, y, 2) === 0 && trees.box(x, y, 12) >= 35 ? 1 : 0;
  });
  // Real lakes only: a drop beside a puddle the noise left behind isn't fair (fish, nets, water all winter).
  const body = new Int32Array(W * H).fill(-1);
  const size: number[] = [];
  for (let i = 0; i < W * H; i++) {
    if (body[i] >= 0 || (tiles[i] !== Tile.Water && tiles[i] !== Tile.Deep)) continue;
    const id = size.length, stack = [i];
    body[i] = id; let n = 0;
    while (stack.length) {
      const j = stack.pop()!; n++;
      const x = j % W, y = Math.floor(j / W);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || body[k] >= 0 || (tiles[k] !== Tile.Water && tiles[k] !== Tile.Deep)) continue;
        body[k] = id; stack.push(k);
      }
    }
    size.push(n);
  }
  const byLake = (x: number, y: number) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && tiles[ny * W + nx] === Tile.Water && size[body[ny * W + nx]] >= 150) return true;
    }
    return false;
  };
  let candidates: { x: number; y: number }[] = [];
  for (let y = 6; y < H - 6; y++)
    for (let x = 6; x < W - 6; x++) {
      const t = tiles[y * W + x];
      if ((t === Tile.Sand || t === Tile.Forest || t === Tile.Meadow) && byLake(x, y) && nearType(tiles, W, H, x, y, Tile.Forest, 4) && good.box(x, y, 12) > 0)
        candidates.push({ x, y });
    }
  // The same fairness bar as before: timber, firewood and wild food within 12 tiles.
  const counts = new Map(candidates.map((c) => [c, { t: within(treeGrid, c.x, c.y, 12), w: within(woodGrid, c.x, c.y, 12), f: within(foodGrid, c.x, c.y, 12) }]));
  let picked = false;
  for (const minFood of [16, 14, 12, 10]) {
    for (const minTrees of [70, 55, 45, 35]) {
      const ok = candidates.filter((c) => { const k = counts.get(c)!; return k.t >= minTrees && k.w >= 10 && k.f >= minFood; });
      if (ok.length >= 60) { candidates = ok; picked = true; break; }
    }
    if (picked) break;
  }
  if (!picked) candidates = candidates.filter((c) => counts.get(c)!.w >= 8);
  const drops = spread(candidates, seed);
  return gen < 3 ? drops : moveStranded(drops, candidates, tiles, W, H, { trees: treeGrid, wood: woodGrid, food: foodGrid }, (x, y) => good.box(x, y, 0) > 0);
}

/** What a start has within 12 tiles and REACH_STEPS steps on foot, at the least the checks above ever settle for. */
const REACH_STEPS = 24, REACH = { trees: 35, wood: 8, food: 10 };

/**
 * The checks above count what stands within 12 tiles as the crow flies, so now and then (one start in 600) they pass an islet, or
 * a bare spit, with the woods across the water. Such a start, and only such a one, moves to the fair spot furthest from everyone else's.
 */
function moveStranded(drops: { x: number; y: number }[], candidates: { x: number; y: number }[], tiles: Uint8Array, W: number, H: number, has: { trees: Float64Array; wood: Float64Array; food: Float64Array }, site: (x: number, y: number) => boolean) {
  const look = (d: { x: number; y: number }) => {
    const steps = new Map<number, number>([[d.y * W + d.x, 0]]), n = { trees: 0, wood: 0, food: 0, sites: 0, far: 0 };
    // Four ways, as walking goes, and through a creek if need be: you can wade it. (A Map hands on what's added as it's read.)
    for (const [k, s] of steps) {
      const x = k % W, y = (k - x) / W;
      n.far = s;
      if ((x - d.x) ** 2 + (y - d.y) ** 2 <= 144) { n.trees += has.trees[k]; n.wood += has.wood[k]; n.food += has.food[k]; if (site(x, y)) n.sites++; }
      if (s < REACH_STEPS) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, j = ny * W + nx;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && tiles[j] !== Tile.Water && tiles[j] !== Tile.Deep && !steps.has(j)) steps.set(j, s + 1);
      }
    }
    // Land that runs out on every side before that is an islet.
    const stranded = n.far < REACH_STEPS || n.trees < REACH.trees;
    return { stranded, fair: !stranded && n.wood >= REACH.wood && n.food >= REACH.food && n.sites > 0 };
  };
  const out = [...drops];
  drops.forEach((d, i) => {
    if (!look(d).stranded) return;
    const others = out.filter((_, k) => k !== i), room = (c: { x: number; y: number }) => Math.min(...others.map((o) => Math.hypot(o.x - c.x, o.y - c.y)));
    const to = candidates.map((c) => ({ c, far: room(c) })).sort((a, b) => b.far - a.far).find(({ c, far }) => far > 8 && look(c).fair);
    if (to) out[i] = to.c; // (a map with no better ground keeps the start it has)
  });
  return out;
}
