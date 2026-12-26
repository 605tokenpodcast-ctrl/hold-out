/**
 * Deep winter, step 2: the moose yard (owner, Dec 26). Once the snow is deep the big animals stop roaming. They
 * winter in one far stand of thick spruce, on ground they keep trodden, with a few trails leading out of it.
 * Near camp there is next to nothing left to hunt; out there, once they've settled again after hearing you
 * come, the first light is as good as any in autumn. Found by eye: ravens over the trees at dawn, or a
 * trodden trail in the snow.
 *
 * Where it lies comes from the map and the drop point alone, so it's the same for everyone and a replay
 * finds it in the same place.
 */
import type { Game } from './game';
import * as B from './balance';
import { Tile, type World } from './world';
import { hash2 } from './rng';
import { FOG_CHUNK } from './state';
import { sunTimes } from './climate';
import { heading } from './country';

export interface Spot { x: number; y: number }
export interface Yard extends Spot {
  /** Trodden trails, from the yard outwards, tile by tile. The first comes towards the drop. */
  trails: Spot[][];
  /** Every tile they keep trodden, the yard's own ground and the trails (tile index). */
  trod: ReadonlySet<number>;
}

const cache = new WeakMap<World, Map<number, Yard | null>>();
/** The yard of one drop point. Pure: from the map alone. */
export function yardFor(w: World, slot: number): Yard | null {
  const k = slot % w.drops.length;
  let by = cache.get(w);
  if (!by) cache.set(w, by = new Map());
  let hit = by.get(k);
  if (hit === undefined) by.set(k, hit = place(w, k));
  return hit;
}
/** This run's yard. */
export const yardOf = (g: Game): Yard | null => yardFor(g.world, g.s.slot);

function place(w: World, k: number): Yard | null {
  // Spruces in any box, quickly.
  const W = w.w + 1, sum = new Int32Array(W * (w.h + 1)), here = new Uint8Array(w.w * w.h), d = w.drops[k];
  for (const o of w.objects) if (o.type === 'spruce') here[o.y * w.w + o.x] = 1;
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) sum[(y + 1) * W + x + 1] = here[y * w.w + x] + sum[y * W + x + 1] + sum[(y + 1) * W + x] - sum[y * W + x];
  const spruces = (x: number, y: number, r: number) => sum[(y + r + 1) * W + x + r + 1] - sum[(y - r) * W + x + r + 1] - sum[(y + r + 1) * W + x - r] + sum[(y - r) * W + x - r];
  const [near, far] = B.YARD_FAR, mid = (near + far) / 2, edge = B.YARD_R + 1;
  let best: Spot | null = null, top = -Infinity;
  for (let y = edge; y < w.h - edge; y++) for (let x = edge; x < w.w - edge; x++) {
    const q = Math.hypot(x - d.x, y - d.y);
    if (q < near || q > far || w.tiles[y * w.w + x] !== Tile.Forest) continue;
    // The thickest timber there is, about as far off for everyone; between two as good, the seed picks.
    const score = spruces(x, y, 4) - Math.abs(q - mid) / 2 + (hash2(hash2(w.seed ^ 0x3a5d, k), y * w.w + x) % 100) / 25;
    if (score > top) { top = score; best = { x, y }; }
  }
  return best && layOut(w, best, d, hash2(w.seed ^ 0x71a1, k));
}

const dry = (w: World, x: number, y: number) => x >= 1 && y >= 1 && x < w.w - 1 && y < w.h - 1 && w.tiles[y * w.w + x] > Tile.Water;

function layOut(w: World, at: Spot, drop: Spot, seed: number): Yard {
  const trod = new Set<number>();
  // The ground they stand about on: an uneven patch, all of it dry land.
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
    const x = at.x + dx, y = at.y + dy;
    if (dry(w, x, y) && Math.hypot(dx, dy) <= 3.4 + (hash2(seed, y * w.w + x) % 100) / 80) trod.add(y * w.w + x);
  }
  // Every way out of it over dry land, the easiest first: no two bits of ground go alike, so a trail wanders like one.
  const cost = new Int32Array(w.w * w.h).fill(-1), back = new Int32Array(w.w * w.h).fill(-1), queue: number[][] = [];
  const put = (k: number, c: number, from: number) => { if (cost[k] >= 0 && cost[k] <= c) return; cost[k] = c; back[k] = from; (queue[c] ??= []).push(k); };
  put(at.y * w.w + at.x, 0, -1);
  const reached: number[] = [];
  for (let c = 0; c < queue.length && c <= TRAIL_REACH; c++) for (const k of queue[c] ?? []) {
    if (cost[k] !== c) continue;
    reached.push(k);
    const x = k % w.w, y = (k - x) / w.w;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && dry(w, x + dx, y + dy)) { const n = (y + dy) * w.w + x + dx; put(n, c + (dx && dy ? 6 : 4) + hash2(seed, n) % 6, k); }
    }
  }
  const trails: Spot[][] = [];
  const walkTo = (end: number) => {
    const line: Spot[] = [];
    for (let k = end; back[k] >= 0; k = back[k]) line.push({ x: k % w.w, y: Math.floor(k / w.w) });
    trails.push(line.reverse());
    for (const p of line) trod.add(p.y * w.w + p.x);
  };
  const pick = (score: (x: number, y: number) => number) => {
    let end = -1, least = Infinity;
    for (const k of reached) { const x = k % w.w, v = score(x, (k - x) / w.w); if (v < least) { least = v; end = k; } }
    return end;
  };
  // The first comes as near the drop as dry land lets it, and stops a good way short; the others go off to either side.
  walkTo(pick((x, y) => Math.abs(Math.hypot(x - drop.x, y - drop.y) - TRAIL_SHORT)));
  const towards = Math.atan2(drop.y - at.y, drop.x - at.x), turn = 1.7 + (hash2(seed, 5) % 100) / 200;
  for (const [n, a] of [towards + turn, towards - turn].entries()) {
    const long = 14 + hash2(seed, n) % 6;
    walkTo(pick((x, y) => Math.hypot(x - at.x - Math.cos(a) * long, y - at.y - Math.sin(a) * long)));
  }
  return { ...at, trails, trod };
}
/** How far their trails go at most (about seven to the tile), and how far from the drop the first one ends. */
const TRAIL_REACH = 420, TRAIL_SHORT = 20;

/** Are they in their yard yet? */
export const yardOn = (g: Game, day = g.day): boolean => g.seasonOf(day) >= B.YARD_DAY;
/** Ground the moose keep trodden: it bears you like a path of your own. */
export const trodden = (g: Game, x: number, y: number): boolean => yardOn(g) && !!yardOf(g)?.trod.has(g.idx(x, y));

const off = (g: Game, y: Spot) => Math.hypot(y.x + 0.5 - g.s.x, y.y + 0.5 - g.s.y);
/** Are there moose in it on this day: not in the days after a kill, nor once it has given what it can. */
export function yardHerd(g: Game, day = g.day): boolean {
  const y = g.s.yard;
  return yardOn(g, day) && (y?.taken ?? 0) < B.YARD_MOOSE && !(y?.shy !== undefined && day < y.shy);
}
/** The yard, if you're standing in it and the moose are too. */
export function yardHere(g: Game): Yard | null {
  const y = yardOf(g);
  return y && yardHerd(g) && off(g, y) <= B.YARD_R ? y : null;
}
/** Have they got used to you: `wary` until you've stayed near and quiet for a night. */
export function yardMood(g: Game): 'settled' | 'wary' {
  const y = g.s.yard;
  return y?.near && g.s.minute - y.heard >= B.YARD_SETTLE ? 'settled' : 'wary';
}
/** Fresh tracks in this patch of ground: always, where the yard is. Null: ask the rest of the country. */
export function yardTracks(g: Game, chunk: number, day: number): boolean | null {
  if (!yardOn(g, day)) return null;
  const y = yardOf(g);
  if (!y) return null;
  // Any patch that reaches into their ground.
  const wide = Math.ceil(g.world.w / FOG_CHUNK), x0 = chunk % wide * FOG_CHUNK, y0 = Math.floor(chunk / wide) * FOG_CHUNK, gap = (v: number, from: number) => Math.max(from - v, 0, v - from - FOG_CHUNK);
  return Math.hypot(gap(y.x + 0.5, x0), gap(y.y + 0.5, y0)) <= B.YARD_R ? yardHerd(g, day) : null;
}

/** Called on every new tile: the trail, the yard, and whether they hear you come in. */
export function yardStep(g: Game, x: number, y: number) {
  if (!yardOn(g)) return;
  const yd = yardOf(g);
  if (!yd) return;
  const d = off(g, yd), seen = g.s.survivor.warned;
  if (d > B.YARD_NEAR) { if (g.s.yard?.near) g.s.yard.near = false; }
  else if (!g.s.yard?.near) g.s.yard = { taken: 0, ...g.s.yard, near: true, heard: g.s.minute };
  if (d <= B.YARD_R - 1 && g.s.yard && g.s.yard.found === undefined) {
    g.s.yard.found = g.day; seen.mtrail = true;
    g.log(yardHerd(g) ? 'You push in under the thick spruce and stop. The snow is trodden flat in here, with beds melted into it and every twig bitten off as high as a moose can reach. This is where they are wintering. Something heavy moves off through the timber: they have heard you. Keep still somewhere near for a night, and they will settle.'
      : 'You push in under the thick spruce. The snow is trodden flat in here, and every twig is bitten off as high as a moose can reach. This is where they have been wintering.', 'good');
    g.event('found where the moose are wintering');
    g.morale(B.YARD_FOUND_MORALE);
  } else if (!seen.mtrail && d > B.YARD_R && yd.trod.has(g.idx(x, y))) {
    seen.mtrail = true;
    g.log('A trench runs through the snow here, trodden hard and wider than your shoulders. Moose, going both ways along it, day after day. It bears your weight, and it has to lead somewhere.', 'good');
  }
}

/** A moose is down in the yard, and the rest have heard it. */
export function yardKill(g: Game) {
  const y = (g.s.yard ??= { taken: 0, near: true, heard: g.s.minute });
  y.taken++; y.shy = g.day + B.YARD_SHY_DAYS; y.heard = g.s.minute;
  g.log(y.taken >= B.YARD_MOOSE ? 'The rest of them are gone for good this time. This ground has given you all it can.'
    : 'The rest of them went crashing off through the timber. They won\'t be back in here for a week or more.');
}
/** A hunt through it: they know you are about. */
export function yardStirred(g: Game) { if (g.s.yard) g.s.yard.heard = g.s.minute; }
/** An axe, a falling tree or a tune carries: near enough, it puts them on their guard again. */
export function yardNoise(g: Game) {
  const y = yardOn(g) ? yardOf(g) : null;
  if (y && off(g, y) <= B.YARD_NEAR) yardStirred(g);
}

/** Ground you can see the sky from. */
const OPEN = new Set<Tile>([Tile.Deep, Tile.Water, Tile.Sand, Tile.Meadow, Tile.Rock]);
/** Ravens are up over the yard at first light: you see them from open ground, on a day with any sky to it. Drawn by both games. */
export function ravensUp(g: Game): boolean {
  if (!yardOn(g) || !yardHerd(g) || !['clear', 'overcast'].includes(g.climate.weather)) return false;
  const { rise } = sunTimes(g.day), h = g.hour;
  return h >= rise - 0.2 && h < rise + 1.2;
}
/** Called every game minute you're awake. */
export function yardMinute(g: Game) {
  if (g.s.minute % 10 || g.s.yard?.found !== undefined || g.season < B.YARD_DAY + 1) return;
  if (!OPEN.has(g.tileAt(g.tx, g.ty)) || g.s.dayFlags.used.includes('ravens') || !ravensUp(g)) return;
  g.s.dayFlags.used.push('ravens');
  const y = yardOf(g);
  if (!y || (g.day - (g.s.yard?.ravens ?? -9)) < B.RAVENS_EVERY) return;
  const before = g.s.yard?.ravens !== undefined;
  g.s.yard = { taken: 0, near: false, heard: g.s.minute, ...g.s.yard, ravens: g.day };
  const way = heading(g.s, y);
  // Most of a winter's first light is spent at your own door.
  g.log(g.shelterHere() ? `First light, and from the door you can see ravens up over the far timber to the ${way}, croaking and circling low. Something feeds or beds down there every night.`
    : !before || hash2(g.s.seed, g.day) % 2 ? `First light, and ravens are up over the far timber to the ${way}, croaking and circling low. Something feeds or beds down there every night.`
    : `Ravens again at first light, a long way off to the ${way}, dropping into the thick spruce and rising out of it. They keep near big animals in snow like this.`, 'good');
}

/** At the turn of a day: the day they stop roaming. */
export function yardNewDay(g: Game, day: number) {
  if (!yardOn(g, day) || g.s.survivor.warned.yard) return;
  g.s.survivor.warned.yard = true;
  g.log('No fresh tracks anywhere near camp for days now. In snow this deep the moose and deer have stopped roaming. They will be yarded up in thick timber somewhere far out, on trails they keep trodden. Watch the sky at first light from open ground.', 'warn');
}
/** For the state's type: what a run keeps of it. */
export interface YardState { /** The day you came on it. */ found?: number; /** When they last heard you. */ heard: number; taken: number; /** Until this day they keep away. */ shy?: number; near: boolean; /** The day you last saw the ravens over it. */ ravens?: number }
