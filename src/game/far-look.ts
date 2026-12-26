/**
 * Deep winter, step 2 (owner, Dec 26): what there is to see of the far country, for both games to draw. The moose yard's
 * beds, bitten trees and hoof prints, the moose standing in it, the ravens over it, the hares' runways, how deep you
 * wade, and where your toboggan is. Looks only: all of it is read from the rules and nothing here changes a run.
 */
import type { Game } from '../sim/game';
import * as B from '../sim/balance';
import { hash2 } from '../sim/rng';
import { SWEPT, deepAt, packed } from '../sim/winter';
import { hasToboggan } from '../sim/toboggan';
import { ravensUp, yardFor, yardHerd, yardMood, yardOf, type Spot } from '../sim/yard';
import type { World } from '../sim/world';
import type { Print } from './critter-spots';
import type { TrailPoint } from './trail';

/** World pixels to a tile, as in textures.ts (which only a browser can load). */
const TS = 16;
const off = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const share = (h: number) => (h % 1000) / 1000;

export interface YardSigns {
  /** Beds melted into the snow: where (tiles), and the way the moose lay. */
  beds: { x: number; y: number; a: number }[];
  /** Trees and bushes with every twig bitten off as high as a moose reaches (object ids). */
  bitten: ReadonlySet<number>;
  /** Hoof prints along the trails, both ways (world pixels). */
  prints: Print[];
}
const NONE: YardSigns = { beds: [], bitten: new Set(), prints: [] };
const cache = new WeakMap<World, Map<number, YardSigns>>();
/** What a winter of moose has done to this drop's yard. Pure: from the map alone. */
export function yardSigns(w: World, slot: number): YardSigns {
  const k = slot % w.drops.length;
  let by = cache.get(w);
  if (!by) cache.set(w, by = new Map());
  let hit = by.get(k);
  if (!hit) by.set(k, hit = lookOver(w, k));
  return hit;
}
function lookOver(w: World, k: number): YardSigns {
  const yd = yardFor(w, k);
  if (!yd) return NONE;
  const seed = hash2(w.seed ^ 0x6be5, k), tree = new Set(w.objects.map((o) => o.y * w.w + o.x));
  const free = [...yd.trod].filter((t) => !tree.has(t)).map((t) => ({ x: t % w.w + 0.5, y: Math.floor(t / w.w) + 0.5 })).filter((p) => off(p, { x: yd.x + 0.5, y: yd.y + 0.5 }) < B.YARD_R);
  free.sort((a, b) => hash2(seed, a.y * 977 + a.x) - hash2(seed, b.y * 977 + b.x));
  const beds: YardSigns['beds'] = [];
  for (const p of free) if (beds.length < 7 && beds.every((b) => off(b, p) > 1.9)) beds.push({ ...p, a: share(hash2(seed, beds.length)) * Math.PI });
  const bitten = new Set(w.objects.filter((o) => ['spruce', 'birch', 'bush'].includes(o.type) && off(o, yd) < B.YARD_R + 2.5).map((o) => o.id));
  return { beds, bitten, prints: yd.trails.flatMap((line, i) => tread(line, 9, 1.5, hash2(seed, 90 + i))) };
}

/** Prints along a line of tiles, there and back, a little to either side of it. */
function tread(line: Spot[], step: number, wide: number, seed: number): Print[] {
  const out: Print[] = [], P = line.map((p) => ({ x: (p.x + 0.5) * TS, y: (p.y + 0.5) * TS }));
  for (const back of [false, true]) {
    let left = back, due = back ? step / 2 : 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], long = off(a, b), way = Math.atan2(b.y - a.y, b.x - a.x);
      for (; due <= long; due += step) {
        const side = (left ? -wide : wide) + (share(hash2(seed, out.length)) - 0.5) * wide + (back ? wide * 0.8 : -wide * 0.8);
        out.push({ x: a.x + Math.cos(way) * due - Math.sin(way) * side, y: a.y + Math.sin(way) * due + Math.cos(way) * side, rot: way + Math.PI / 2 + (back ? Math.PI : 0) });
        left = !left;
      }
      due -= long;
    }
  }
  return out;
}
/** A runway: hares have gone along it both ways, night after night. */
export const runwayPrints = (line: Spot[]): Print[] => tread(line, 6.5, 1.1, line[0].x * 512 + line[0].y);

export interface Stander extends Spot { pose: 'stand' | 'feed' | 'lie'; a: number }
/** Tiles they always leave between you and them. */
const KEEP = 5.5, SEEN_FROM = 34;
/**
 * The moose to be seen in the yard now (tiles). From further off than they hear you, all that are left in it; none from
 * when they hear you till they've settled; and then those that aren't too close to where you are. They move every few hours.
 */
export function mooseAbout(g: Game): Stander[] {
  const yd = yardOf(g), me = { x: g.s.x, y: g.s.y };
  if (!yd || !yardHerd(g)) return [];
  const c = { x: yd.x + 0.5, y: yd.y + 0.5 }, d = off(me, c);
  if (d > SEEN_FROM || (d <= B.YARD_NEAR && yardMood(g) === 'wary')) return [];
  const { beds } = yardSigns(g.world, g.s.slot), spell = hash2(hash2(g.s.seed, g.day), Math.floor(g.hour / 3)), out: Stander[] = [], night = g.hour < 7 || g.hour > 18, noon = g.hour > 11 && g.hour < 14;
  const by = beds.map((b, i) => ({ b, h: hash2(spell, i) })).sort((p, q) => p.h - q.h);
  for (const { b, h } of by.slice(0, 1 + B.YARD_MOOSE - (g.s.yard?.taken ?? 0))) {
    const lie = share(h >>> 8) < (night ? 0.8 : noon ? 0.6 : 0.15);
    out.push({ x: b.x, y: b.y, pose: lie ? 'lie' : h % 2 ? 'feed' : 'stand', a: b.a + (h % 3 ? 0 : Math.PI) });
  }
  return out.filter((m) => off(m, me) >= KEEP);
}

/** Where ravens circle at first light (tiles): over the yard, however far off, on a morning you could see them. */
export function ravensOver(g: Game): Spot | null {
  const y = ravensUp(g) ? yardOf(g) : null;
  return y && { x: y.x + 0.5, y: y.y + 0.5 };
}

/** How deep you wade on snowshoes, of 1 without. */
export const SHOD = 0.35;
/** How deep you're wading in the deep snow of late winter, 0 (not at all) to 1 (to the thighs); snowshoes keep you up. */
export const wadeDepth = (g: Game): number => (deepAt(g, g.tx, g.ty) ? (g.count('snowshoes') > 0 ? SHOD : 1) : 0);
/** How deep you waded where you left a print, 0 to 1: not where it has been packed since. */
export function wadedAt(g: Game, p: TrailPoint): number {
  const x = Math.floor(p.x / TS), y = Math.floor(p.y / TS);
  if (p.soft || p.crust || g.seasonOf(Math.floor(p.minute / 1440) + 1) < B.DEEP_SNOW_DAY || !g.inBounds(x, y) || SWEPT.has(g.tileAt(x, y)) || packed(g, x, y)) return 0;
  return p.shoe ? SHOD : 1;
}

/** Your toboggan: standing at camp while you're about there, else on its line behind you. */
export function sledPlace(g: Game): 'camp' | 'behind' | null {
  if (!hasToboggan(g)) return null;
  const c = g.haulAnchor();
  return c && Math.hypot(c.x + 0.5 - g.s.x, c.y + 0.5 - g.s.y) <= B.HAUL_FREE_TILES ? 'camp' : 'behind';
}

/** What it does behind you as you walk, if it's on its line: runs along empty, or drags with meat on it. */
export const dragging = (g: Game): 'empty' | 'loaded' | null => (sledPlace(g) !== 'behind' ? null : packedAt(g) === null ? 'empty' : 'loaded');

/** Minutes after you loaded meat on it that it still lies there, if you haven't been back at camp. */
export const LADEN = 480;
/** When you last packed meat out, if it wasn't long ago (the log says). */
export function packedAt(g: Game): number | null {
  const L = g.s.log;
  for (let i = L.length - 1; i >= 0 && g.s.minute - L[i].minute < LADEN; i--) if (/^Packed .*calories/.test(L[i].text)) return L[i].minute;
  return null;
}
