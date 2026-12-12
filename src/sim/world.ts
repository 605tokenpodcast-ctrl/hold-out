import { Rng, fbm, hash2 } from './rng';

export const MAP_W = 96;
export const MAP_H = 96;
export const PLAYER_SLOTS = 12;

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

export type ObjectType = 'spruce' | 'birch' | 'deadfall' | 'bush' | 'mushroom' | 'rocks' | 'cattail';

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
  tiles: Uint8Array;
  objects: WorldObject[];
  drops: { x: number; y: number }[];
}

export function idx(x: number, y: number): number {
  return y * MAP_W + x;
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
}

export function isWater(t: Tile): boolean {
  return t === Tile.Deep || t === Tile.Water || t === Tile.Creek;
}

export function generateWorld(seed: number): World {
  const tiles = new Uint8Array(MAP_W * MAP_H);
  const rng = new Rng(hash2(seed, 77));
  // Lake basins: one big lake plus a smaller pond.
  const lakes = [
    { x: rng.range(0.25, 0.45) * MAP_W, y: rng.range(0.3, 0.7) * MAP_H, r: MAP_W * 0.33 },
    { x: rng.range(0.65, 0.85) * MAP_W, y: rng.range(0.15, 0.85) * MAP_H, r: MAP_W * 0.14 },
  ];
  const elev = new Float32Array(MAP_W * MAP_H);
  const moist = new Float32Array(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      let basin = 1;
      for (const l of lakes) {
        const d = Math.hypot(x - l.x, y - l.y) / l.r;
        basin = Math.min(basin, d);
      }
      const n = fbm(seed, x / 18, y / 18, 5);
      // Keep a border of land so nobody is dropped at the map edge.
      const edge = Math.min(x, y, MAP_W - 1 - x, MAP_H - 1 - y);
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
  carveCreek(tiles, elev, rng);

  const objects: WorldObject[] = [];
  let nextId = 1;
  const orng = new Rng(hash2(seed, 1234));
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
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
        if (r < 0.08 && nearType(tiles, x, y, Tile.Water)) add('cattail', 3);
        else if (r < 0.14) add('deadfall', 2);
        else if (r < 0.17) add('rocks', 4);
      }
    }
  }
  const drops = chooseDrops(tiles, seed, objects);
  // Clear objects off the drop tiles.
  const dropSet = new Set(drops.map((d) => idx(d.x, d.y)));
  return { seed, tiles, objects: objects.filter((o) => !dropSet.has(idx(o.x, o.y))), drops };
}

function nearType(tiles: Uint8Array, x: number, y: number, t: Tile, r = 1): boolean {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (inBounds(nx, ny) && tiles[idx(nx, ny)] === t) return true;
    }
  return false;
}

function carveCreek(tiles: Uint8Array, elev: Float32Array, rng: Rng) {
  // Start from a high point and walk downhill to water.
  let best = -1, bx = 0, by = 0;
  for (let i = 0; i < 200; i++) {
    const x = rng.int(6, MAP_W - 7), y = rng.int(6, MAP_H - 7);
    const e = elev[idx(x, y)];
    if (e > best && !isWater(tiles[idx(x, y)])) { best = e; bx = x; by = y; }
  }
  let x = bx, y = by;
  for (let step = 0; step < 300; step++) {
    if (isWater(tiles[idx(x, y)]) && tiles[idx(x, y)] !== Tile.Creek) break;
    tiles[idx(x, y)] = Tile.Creek;
    let nx = x, ny = y, ne = Infinity;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cx = x + dx, cy = y + dy;
      if (!inBounds(cx, cy) || tiles[idx(cx, cy)] === Tile.Creek) continue;
      const e = elev[idx(cx, cy)] + rng.range(0, 0.04);
      if (e < ne) { ne = e; nx = cx; ny = cy; }
    }
    if (nx === x && ny === y) break;
    x = nx; y = ny;
  }
}

/** 12 drop points along the shore, spread as far apart as possible. */
function chooseDrops(tiles: Uint8Array, seed: number, objects: WorldObject[]): { x: number; y: number }[] {
  let candidates: { x: number; y: number }[] = [];
  for (let y = 5; y < MAP_H - 5; y++)
    for (let x = 5; x < MAP_W - 5; x++) {
      const t = tiles[idx(x, y)];
      if ((t === Tile.Sand || t === Tile.Forest || t === Tile.Meadow) && nearType(tiles, x, y, Tile.Water, 2) && nearType(tiles, x, y, Tile.Forest, 4))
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
