/**
 * #52: how much of the hidden map you take in from where you stand. Sight depends on the ground
 * under you (timber hems you in, rock, sand and the open ice let you see a long way), on how far
 * you stand above the land around you (#90 heights: a knoll or a ridge top is a lookout), on what
 * rises between you and a place (a ridge hides what's behind it, a wide stand of timber too), and
 * on the light and the weather. Pure and deterministic: tiles, heights, the hour and the day's
 * weather only, no random numbers. Already-seen chunks stay seen (memory doesn't fade).
 */
import { Tile, type World } from './world';
import type { Weather } from './climate';
import { SNOW_BLIND_SIGHT } from './balance';

/** One fog chunk is this many tiles on a side (state.ts FOG_CHUNK). */
const CH = 4;

/** Sight radius before conditions, in chunks, by the ground you stand on. */
export const SIGHT_BASE: Record<Tile, number> = {
  [Tile.Forest]: 1.5,
  [Tile.Bog]: 2.4,
  [Tile.Meadow]: 2.5,
  [Tile.Creek]: 2.2,
  [Tile.Sand]: 3.1,
  [Tile.Rock]: 3.1,
  [Tile.Water]: 3.6,
  [Tile.Deep]: 3.6,
};
/** Across open water from the shore you see as far as from out on it. */
export const SIGHT_WATER = 3.6;
/** Share of a line of sight that has to be over water for the water reach to count. */
export const SIGHT_WATER_SHARE = 0.5;
/** Lookout: +1 chunk for this many height steps above the land round you, at most SIGHT_HIGH_MAX. */
export const SIGHT_HIGH_STEP = 0.8;
export const SIGHT_HIGH_MAX = 2;
/** Standing this many steps above the land round you before it counts as a lookout. */
export const SIGHT_HIGH_FROM = 0.4;
/** The map's outer rim is raised by world generation, not real high ground: no lookout there. */
export const SIGHT_RIM = 4;
/** Your eye, in height steps above the ground you stand on. */
export const SIGHT_EYE = 0.6;
/** Tiles of timber a line of sight gets through before the trees close it. */
export const SIGHT_TIMBER = 5;
/** Full dark, or a blizzard: you see about this far (chunks). */
export const SIGHT_CLOSE = 1.1;
/** Snow or rain take this much off (chunks). */
export const SIGHT_WET = 1;

export interface SightCond {
  /** 0 = daylight .. 1 = full dark (climate.darkness). */
  dark: number;
  weather: Weather;
  /** Burning fires (tile coordinates): at night their light still shows where they are. */
  fires?: { x: number; y: number }[];
  /** #81: snow-blind, you make out only what's close. */
  blind?: boolean;
}

interface Chunks { cw: number; chh: number; top: Uint8Array; landSum: Float64Array; landN: Uint32Array }
const cache = new WeakMap<World, Chunks>();

/** Per fog chunk: the highest ground in it, and the summed height of its land tiles. */
function chunksOf(w: World): Chunks {
  let c = cache.get(w);
  if (c) return c;
  const cw = Math.ceil(w.w / CH), chh = Math.ceil(w.h / CH);
  const top = new Uint8Array(cw * chh), landSum = new Float64Array(cw * chh), landN = new Uint32Array(cw * chh);
  const hs = w.heights;
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const i = y * w.w + x, k = Math.floor(y / CH) * cw + Math.floor(x / CH);
    const h = hs ? hs[i] : 0;
    if (h > top[k]) top[k] = h;
    const t = w.tiles[i];
    if (t !== Tile.Water && t !== Tile.Deep) { landSum[k] += h; landN[k]++; }
  }
  c = { cw, chh, top, landSum, landN };
  cache.set(w, c);
  return c;
}

const heightAt = (w: World, x: number, y: number) => (w.heights ? w.heights[y * w.w + x] : 0);

/**
 * How many chunks of extra reach standing here gives: how far your tile stands above the mean
 * land height of the 5×5 chunks round you. Valleys and flat high ground give nothing.
 */
export function lookoutBonus(w: World, x: number, y: number): number {
  if (x < SIGHT_RIM || y < SIGHT_RIM || x >= w.w - SIGHT_RIM || y >= w.h - SIGHT_RIM) return 0;
  const t = w.tiles[y * w.w + x];
  if (t === Tile.Water || t === Tile.Deep) return 0;
  const c = chunksOf(w), cx = Math.floor(x / CH), cy = Math.floor(y / CH);
  let sum = 0, n = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const kx = cx + dx, ky = cy + dy;
    if (kx < 0 || ky < 0 || kx >= c.cw || ky >= c.chh) continue;
    sum += c.landSum[ky * c.cw + kx]; n += c.landN[ky * c.cw + kx];
  }
  if (!n) return 0;
  const above = heightAt(w, x, y) - sum / n - SIGHT_HIGH_FROM;
  return Math.max(0, Math.min(SIGHT_HIGH_MAX, above / SIGHT_HIGH_STEP));
}

/** The light and the weather close a reach in. */
export function sightIn(r: number, cond: SightCond): number {
  if (cond.weather === 'blizzard') r = Math.min(r, SIGHT_CLOSE);
  else if (cond.weather === 'snow' || cond.weather === 'rain') r = Math.max(SIGHT_CLOSE, r - SIGHT_WET);
  const d = Math.max(0, Math.min(1, cond.dark));
  if (r > SIGHT_CLOSE) r += (SIGHT_CLOSE - r) * d;
  if (cond.blind) r = Math.min(r, Math.max(SIGHT_CLOSE, r * SNOW_BLIND_SIGHT));
  return r;
}

/** Your reach over land and across open water, in chunks, before the conditions. */
export function sightReach(w: World, x: number, y: number): { land: number; water: number } {
  const t = w.tiles[y * w.w + x] as Tile;
  const bonus = lookoutBonus(w, x, y);
  return { land: SIGHT_BASE[t] + bonus, water: Math.max(SIGHT_BASE[t], SIGHT_WATER) + bonus };
}

/**
 * What a straight look from your tile to a chunk crosses: whether higher ground or too much timber
 * is in the way, and how much of it is open water. Your own tile and the target chunk itself don't
 * count (you see the face of a hill or the edge of the trees).
 */
export function lineOfSight(w: World, x: number, y: number, kx: number, ky: number): { clear: boolean; water: number } {
  const c = chunksOf(w);
  const ox = x + 0.5, oy = y + 0.5, tx = kx * CH + CH / 2, ty = ky * CH + CH / 2;
  // Ground no higher than where you stand never hides anything (you look down over the edge).
  const here = heightAt(w, x, y), eye = here + SIGHT_EYE;
  const goal = c.top[ky * c.cw + kx];
  const len = Math.hypot(tx - ox, ty - oy);
  const n = Math.max(1, Math.ceil(len * 2));
  let timber = 0, wet = 0, seen = 0, last = -1;
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const sx = Math.floor(ox + (tx - ox) * f), sy = Math.floor(oy + (ty - oy) * f);
    if (sx < 0 || sy < 0 || sx >= w.w || sy >= w.h) continue;
    if (sx === x && sy === y) continue;
    if (Math.floor(sx / CH) === kx && Math.floor(sy / CH) === ky) break; // reached the chunk
    const k = sy * w.w + sx;
    if (k === last) continue;
    last = k;
    seen++;
    const t = w.tiles[k];
    if (t === Tile.Water || t === Tile.Deep) wet++;
    else if (t === Tile.Forest && ++timber > SIGHT_TIMBER) return { clear: false, water: 0 };
    const line = eye + (goal - eye) * f;
    const h = heightAt(w, sx, sy);
    if (h > here && h > line + 0.01) return { clear: false, water: 0 };
  }
  return { clear: true, water: seen ? wet / seen : 0 };
}

/**
 * The chunks you take in from tile (x, y), as chunk indices (row-major, ceil(w/4) wide). Your own
 * chunk always; `skip` (already seen) chunks aren't checked again.
 */
export function revealChunks(w: World, x: number, y: number, cond: SightCond, skip?: (k: number) => boolean): number[] {
  const c = chunksOf(w);
  const own = Math.floor(y / CH) * c.cw + Math.floor(x / CH);
  const out = [own];
  const reach = sightReach(w, x, y);
  const land = sightIn(reach.land, cond), water = sightIn(reach.water, cond);
  const far = Math.max(land, water);
  const px = (x + 0.5) / CH, py = (y + 0.5) / CH;
  const R = Math.ceil(far) + 1, cx = Math.floor(x / CH), cy = Math.floor(y / CH);
  for (let ky = Math.max(0, cy - R); ky <= Math.min(c.chh - 1, cy + R); ky++) {
    for (let kx = Math.max(0, cx - R); kx <= Math.min(c.cw - 1, cx + R); kx++) {
      const k = ky * c.cw + kx;
      if (k === own || skip?.(k)) continue;
      const d = Math.hypot(kx + 0.5 - px, ky + 0.5 - py);
      if (d > far) continue;
      const los = lineOfSight(w, x, y, kx, ky);
      if (!los.clear) continue;
      if (d <= land || (d <= water && los.water >= SIGHT_WATER_SHARE)) out.push(k);
    }
  }
  // At night a fire still shows where it is, as far as you could see it by day.
  if (cond.dark > 0 && cond.fires) {
    const day = sightIn(reach.land, { ...cond, dark: 0 });
    for (const f of cond.fires) {
      const kx = Math.floor(f.x / CH), ky = Math.floor(f.y / CH), k = ky * c.cw + kx;
      if (kx < 0 || ky < 0 || kx >= c.cw || ky >= c.chh || out.includes(k) || skip?.(k)) continue;
      if (Math.hypot(kx + 0.5 - px, ky + 0.5 - py) > day) continue;
      if (lineOfSight(w, x, y, kx, ky).clear) out.push(k);
    }
  }
  return out;
}
