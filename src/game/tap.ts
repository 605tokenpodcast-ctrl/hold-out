/**
 * Tap (or click) a thing in the world to act on it: the survivor walks over by the shortest way
 * round open water, then the menu shows what you can do with that thing. Walking goes through the
 * same stick steering as a drag, so every step is an ordinary step (replays don't change).
 * Phaser-free, so tests can check the paths.
 */
import { Tile, isWater, type ObjectType } from '../sim/world';
import { FOG_CHUNK } from '../sim/state';
import { revealChunks } from '../sim/sight';
import { iceState } from '../sim/climate';
import type { Action } from '../sim/state';
import type { Game } from '../sim/game';
import { SHELTER_TYPES } from '../sim/data';
import { nearLodge, nearWolfKill } from '../sim/country';
import { deepAt, slushAt } from '../sim/winter';

export interface Pt { x: number; y: number }
/** A yes or no for a tile, and a price for one. */
type Ground = (x: number, y: number) => boolean;
type Toll = (x: number, y: number) => number;

/** How far round you go to reach a tapped spot (tiles of path), at most. */
export const TAP_PATH_MAX = 90;
/** A press shorter than this (ms) and moving less than TAP_SLOP (px) is a tap, not a drag. */
export const TAP_MS = 350;
export const TAP_SLOP = 10;

/** Steps a search may take before it gives up. */
const SEARCH_BUDGET = 6000;
/** The least steps from one tile to another, eight ways. */
const steps = (dx: number, dy: number) => { const a = Math.abs(dx), b = Math.abs(dy); return Math.max(a, b) + 0.414 * Math.min(a, b); };

/**
 * The cheapest 8-way walk from where you are (A*), not cutting a corner past water (the walk moves across,
 * then down, so it would stick). `stop`: what it costs to end the walk on a tile, on top of the way there, or
 * null where it can't end. `least`: the least that is still to pay from a tile (never more than it can be).
 * `extra` makes a tile dearer to cross. The tile centres after your own; null if there's no way within `max`.
 */
function search(walk: Ground, w: number, h: number, from: Pt, stop: (x: number, y: number) => number | null, least: Toll, max: number, extra: Toll): Pt[] | null {
  const sx = Math.floor(from.x), sy = Math.floor(from.y);
  const key = (x: number, y: number) => y * w + x;
  const cost = new Map<number, number>([[key(sx, sy), 0]]);
  const back = new Map<number, number>();
  // A small binary heap of [f, x, y].
  const heap: [number, number, number][] = [[least(sx, sy), sx, sy]];
  const push = (n: [number, number, number]) => {
    heap.push(n);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  let best = -1, price = Infinity; // the tile to end on, so far, and the whole cost of ending there
  for (let n = SEARCH_BUDGET; heap.length && n > 0; n--) {
    const [f, x, y] = pop();
    if (f >= price) break; // nothing left can beat it
    const k = key(x, y), g0 = cost.get(k)!, end = stop(x, y);
    if (end !== null && g0 + end < price) { best = k; price = g0 + end; }
    if (g0 >= max) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !walk(nx, ny)) continue;
      if (dx && dy && (!walk(x + dx, y) || !walk(x, y + dy))) continue;
      const nk = key(nx, ny), ng = g0 + (dx && dy ? 1.414 : 1) + extra(nx, ny);
      if (ng < (cost.get(nk) ?? Infinity)) { cost.set(nk, ng); back.set(nk, k); push([ng + least(nx, ny), nx, ny]); }
    }
  }
  if (best < 0) return null;
  const out: Pt[] = [];
  for (let c = best; c !== key(sx, sy); c = back.get(c)!) out.push({ x: (c % w) + 0.5, y: Math.floor(c / w) + 0.5 });
  return out.reverse();
}

/**
 * Shortest path of tile centres from `from` to `to` over tiles you can walk. `extra` makes a tile dearer to
 * cross (a creek that soaks you), so the path goes round it if it reasonably can. Excludes the start tile;
 * null if there's no way within `max` steps.
 */
export function findPath(walk: Ground, w: number, h: number, from: Pt, to: Pt, max = TAP_PATH_MAX, extra: Toll = () => 0): Pt[] | null {
  const tx = Math.floor(to.x), ty = Math.floor(to.y);
  if (Math.floor(from.x) === tx && Math.floor(from.y) === ty) return [];
  if (!walk(tx, ty)) return null;
  return search(walk, w, h, from, (x, y) => (x === tx && y === ty ? 0 : null), (x, y) => steps(x - tx, y - ty), max, extra);
}

/**
 * Which way to push the stick to follow a path from where you are: toward the next tile centre,
 * dropping centres you've reached. Returns null when the path is done.
 */
export function steer(at: Pt, path: Pt[], reach = 0.22): Pt | null {
  while (path.length) {
    const p = path[0], dx = p.x - at.x, dy = p.y - at.y, d = Math.hypot(dx, dy);
    // Close enough to this centre (or to its tile, mid-path): on to the next.
    if (d < reach || (path.length > 1 && d < 0.5 && Math.floor(at.x) === Math.floor(p.x) && Math.floor(at.y) === Math.floor(p.y))) { path.shift(); continue; }
    return { x: dx / d, y: dy / d };
  }
  return null;
}

/** Where to walk to work on a thing at (x, y): on it if you can stand there, else the nearest side you can. */
export function standFor(walk: (x: number, y: number) => boolean, at: Pt, thing: Pt): Pt | null {
  const tx = Math.floor(thing.x), ty = Math.floor(thing.y);
  if (walk(tx, ty)) return { x: tx + 0.5, y: ty + 0.5 };
  let best: Pt | null = null, bd = Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((!dx && !dy) || !walk(tx + dx, ty + dy)) continue;
    const d = Math.hypot(tx + dx + 0.5 - at.x, ty + dy + 0.5 - at.y);
    if (d < bd) { bd = d; best = { x: tx + dx + 0.5, y: ty + dy + 0.5 }; }
  }
  return best;
}

const OBJ_NAMES: Record<ObjectType, string> = {
  spruce: 'Spruce tree', birch: 'Birch tree', snag: 'Dead snag', deadfall: 'Deadfall', bush: 'Berry bush',
  mushroom: 'Mushrooms', rocks: 'Rocks', cattail: 'Cattails',
};
/** What to call a tapped world object in its menu. */
export function objectName(t: ObjectType): string { return OBJ_NAMES[t] ?? 'This'; }

export interface Finger { x: number; y: number }
export interface Cand<T> {
  item: T; x0: number; y0: number; x1: number; y1: number; depth: number; tree?: boolean;
  /** Is the sprite drawn (not see-through) at this world point? Undefined if it can't tell. */
  opaque?: (p: Pt) => boolean | undefined;
  /** A tree faded out of your way (#87): see-through, so it's picked only when nothing else is there (#120). */
  faded?: boolean;
}

/**
 * Which of the sprites under a tap you meant (#110). First the front-most whose picture is really
 * there under the finger: a gap in a front tree's crown lets the tap through to the trunk behind.
 * Failing that, the front-most whose (slightly trimmed) box holds the point, with small things given
 * a finger-sized box round their foot. The finger is sized across and down separately (the view is
 * squashed top to bottom), in world units. A faded tree (#87) comes only after all of that (#120):
 * you see through it to the fire or snare behind, so its solid needles mustn't take the tap.
 */
export function pickSprite<T>(cands: Cand<T>[], p: Pt, finger: number | Finger): T | null {
  const f = typeof finger === 'number' ? { x: finger, y: finger } : finger;
  type Hit = { item: T; depth: number } | null;
  const front = (h: Hit, c: Cand<T>): Hit => (!h || c.depth > h.depth ? { item: c.item, depth: c.depth } : h);
  let solid: Hit = null, best: Hit = null, ghostSolid: Hit = null, ghost: Hit = null, low: Hit = null;
  let crown = false;
  for (const c of cands) {
    if (p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1 && c.opaque?.(p)) {
      if (c.faded) ghostSolid = front(ghostSolid, c);
      else {
        const was: Hit = solid;
        solid = front(solid, c);
        if (solid !== was) crown = !!c.tree && p.y < c.y1 - (c.y1 - c.y0) * TRUNK_BAND;
      }
    }
    // Small low things (rocks, a fire, a snare) count by their own box, gaps between stones and all.
    if (!c.tree && !c.faded && c.x1 - c.x0 <= LOW_W && p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1) low = front(low, c);
    let { x0, x1, y0, y1 } = c;
    // Tree crowns are wide and airy: only their middle counts, so a tap beside one hits the ground.
    if (c.tree) { const cx = (x0 + x1) / 2, hw = (x1 - x0) * 0.32; x0 = cx - hw; x1 = cx + hw; }
    if (x1 - x0 < f.x) { const cx = (x0 + x1) / 2; x0 = cx - f.x / 2; x1 = cx + f.x / 2; }
    if (y1 - y0 < f.y) y0 = y1 - f.y;
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1 + f.y * 0.25) continue;
    if (c.faded) ghost = front(ghost, c); else best = front(best, c);
  }
  // Owner, Dec 17 ("stones are tough to click and some don't let you click at all"): rocks and other
  // low things often sit behind the crown of a tree on the row in front. Where their own picture is
  // under the finger, they win over needles; a tree's trunk and foot still take the tap.
  if (solid && crown && low) return low.item;
  return (solid ?? best ?? ghostSolid ?? ghost)?.item ?? null;
}
/** The bottom share of a tree's picture that is its trunk and foot (a tap there means the tree). */
const TRUNK_BAND = 0.3;
/** Widest thing (world px) that counts as small and low: rocks, fires, snares; not a shelter. */
const LOW_W = 34;

/**
 * What you can see from where you stand right now (#52 sight): the fog chunks in view, as a test on
 * tiles. You can only pick (and walk to) what you can see; your own camp you always know.
 */
export function sightNow(g: Game): (tx: number, ty: number) => boolean {
  const x = Math.min(g.world.w - 1, Math.max(0, Math.floor(g.s.x))), y = Math.min(g.world.h - 1, Math.max(0, Math.floor(g.s.y)));
  const seen = new Set(revealChunks(g.world, x, y, g.sightCond()));
  const n = Math.ceil(g.world.w / FOG_CHUNK);
  return (tx, ty) => seen.has(Math.floor(ty / FOG_CHUNK) * n + Math.floor(tx / FOG_CHUNK));
}

/**
 * #118: by day, what's this close is plain on screen, so a tap can reach it (tiles from you). Owner,
 * Dec 17 ("some [stones] don't let you click at all"): 6 left plainly drawn rocks across a laptop
 * screen dead to a click, so it reaches about as far as the screen shows.
 */
export const TAP_NEAR = 12;

/**
 * #118: what a tap may pick or lead you to. The main view has no fog: by day it draws every tree and
 * rock in the camera, so anything within TAP_NEAR, or in a chunk you've already explored, counts as
 * seen, as well as what #52 sight reaches right now. At night (or in a blizzard) it's #109's rule:
 * only what you can see from here now.
 */
export function tapSees(g: Game, see: (x: number, y: number) => boolean): (x: number, y: number) => boolean {
  const c = g.sightCond();
  const day = c.dark < 0.5 && c.weather !== 'blizzard';
  const sx = g.s.x, sy = g.s.y;
  return (x, y) => see(x, y) || (day && (g.isExplored(x, y) || Math.hypot(x + 0.5 - sx, y + 0.5 - sy) <= TAP_NEAR));
}

/**
 * Where a tap may lead you: ground you've seen (#109: no routes through land you've never looked at),
 * never out onto thin ice, never wading a creek or trusting the skin of ice on one (#107: soaking you is the stick's
 * choice, not the tap's). `wade` lifts the creek rule, to tell "you'd have to wade" from "no way there".
 */
export function tapWalk(g: Game, wade = false, see?: (x: number, y: number) => boolean): (x: number, y: number) => boolean {
  const ice = iceState(g.season), thin = ice === 'thin', solid = ice === 'solid';
  return (x, y) => {
    if (!g.canWalk(x, y) || !(g.isExplored(x, y) || see?.(x, y))) return false;
    const t = g.tileAt(x, y);
    if (thin && (t === Tile.Water || t === Tile.Deep)) return false;
    return wade || solid || t !== Tile.Creek;
  };
}

/** Slush on the ice (overflow) costs a tapped walk as much as this many steps more: it goes round the dark patches, as you would. */
const SLUSH_TOLL = 8;
/** Late winter's deep snow is worth going a little out of your way for, to a path you've packed or a trail the moose keep. */
const DEEP_TOLL = 0.8;
/**
 * What the ground costs a tapped walk on top of its length. Bog is slow going; slush soaks your boots, and (as
 * with an open creek, #107) that is the stick's choice, not the tap's. Unlike the creek it's no wall: with no
 * other way, through it you go.
 */
export function tapCost(g: Game): Toll {
  const solid = iceState(g.season) === 'solid';
  return (x, y) => { const t = g.tileAt(x, y); return solid && slushAt(g, x, y) ? SLUSH_TOLL : (t === Tile.Bog ? 0.6 : 0) + (deepAt(g, x, y) ? DEEP_TOLL : 0); };
}

/**
 * A bank a tile nearer the tapped water is worth this many steps more. (Round a round lake is 1.57 times as far
 * as straight across it, so a tap by the far bank never leads there.) Past SHORE_FAR tiles from the tap one bank
 * is as good as another.
 */
const SHORE_PULL = 1.5, SHORE_FAR = 14;
/** How a walk that was asked for (the round of your traps) ended: there, the way was blocked, or you took the walk back. */
export type WalkEnd = 'there' | 'blocked' | 'dropped';
/** And how asking for one went: you're off, there's no way from here, or it's no time to set off (the medics have hold of you). */
export type SetOff = 'off' | 'no way' | 'not now';

/**
 * Owner, Dec 25: a tap on open water means the water, so it leads to the bank: along your own shore to where
 * you tapped, but never round the lake.
 * `walk` is where a tap may lead you (tapWalk), `wet` is any water (you stop beside it, not in it), and `meant`
 * the kind you tapped, lake or creek. No steps when you're on that bank; null when no bank can be reached.
 * Where you end up, the game's own waterNear() holds.
 */
export function shoreFor(walk: Ground, wet: Ground, w: number, h: number, from: Pt, at: Pt, extra: Toll = () => 0, meant: Ground = wet): { to: Pt; path: Pt[] } | null {
  const off = (x: number, y: number) => Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y);
  const beside = (x: number, y: number) => {
    for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (meant(a, b)) return true;
    return false;
  };
  // (A tree or your fire on the bank costs double there: beside it is the better place to stand.)
  const stop = (x: number, y: number) => (wet(x, y) || !walk(x, y) || !beside(x, y) ? null : SHORE_PULL * Math.min(off(x, y), SHORE_FAR) + extra(x, y));
  const path = search(walk, w, h, from, stop, (x, y) => Math.min(off(x, y), SHORE_PULL * SHORE_FAR), TAP_PATH_MAX, extra);
  return path && { to: path[path.length - 1] ?? { x: Math.floor(from.x) + 0.5, y: Math.floor(from.y) + 0.5 }, path };
}

/** How near its middle a tap must fall to mean an ice hole (tiles): the hole, and a fingertip's grace round it. */
const HOLE_TAP = 0.9;
/** The game's own reach for the jobs at an ice hole (tiles from its middle; holesInReach in game.ts). */
export const HOLE_REACH = 1.6;

/**
 * Owner, Dec 25: once the lake is solid, the water is at the holes you chopped, so a tap on one means the
 * water too. The middle of the ice hole under (or a fingertip beside) a tapped spot, the nearer of two; or null.
 */
export function holeAt(g: Game, at: Pt): Pt | null {
  let best: Pt | null = null, near = HOLE_TAP;
  for (const h of g.s.iceHoles) {
    const t = g.tileXY(h), c = { x: t.x + 0.5, y: t.y + 0.5 }, d = Math.hypot(c.x - at.x, c.y - at.y);
    if (d <= near) { best = c; near = d; }
  }
  return best;
}

/** From the middle of the tile you stop on, you step this much nearer the hole (tiles): to its edge. */
const HOLE_LEAN = 0.3;
/**
 * The way to a tapped ice hole: to its edge on the side you came from, never onto it. While the ice is too
 * thin to carry you that is a place on the bank, still within the game's reach of the hole. Null if none.
 */
export function wayToHole(walk: Ground, w: number, h: number, from: Pt, hole: Pt, extra: Toll = () => 0): Pt[] | null {
  const hx = Math.floor(hole.x), hy = Math.floor(hole.y);
  const stop = (x: number, y: number) => { const a = Math.abs(x - hx), b = Math.abs(y - hy); return Math.max(a, b) !== 1 || !walk(x, y) ? null : a && b ? 0.5 : 0; };
  const path = search(walk, w, h, from, stop, (x, y) => Math.max(0, steps(x - hx, y - hy) - 1.414), TAP_PATH_MAX, extra);
  if (!path) return null;
  const end = path.pop() ?? { x: Math.floor(from.x) + 0.5, y: Math.floor(from.y) + 0.5 }, d = Math.hypot(hole.x - end.x, hole.y - end.y);
  return [...path, { x: end.x + ((hole.x - end.x) / d) * HOLE_LEAN, y: end.y + ((hole.y - end.y) / d) * HOLE_LEAN }];
}

/**
 * Close enough to work on it, so that what you pick is what a replay runs: an object or a structure
 * has to be the nearest of its kind in reach, because the game offers (and a replay finds) only the
 * nearest one's actions (#108).
 */
export type TapKind = 'obj' | 'st' | 'moss' | 'place' | 'water';
/** Ids for kind 'place': the beaver lodge (#24) and the wolf kill (#41). */
export const PLACE_LODGE = 1, PLACE_KILL = 2;
/** Kind 'water' (owner, Dec 25): the lake or the creek you tapped, once you stand at it. These are its jobs. */
export const WATER_JOBS: ReadonlySet<string> = new Set(['drink-raw', 'fill', 'fish', 'icetest', 'shorehole', 'rechip', 'icehole']);

export function inReach(g: Game, kind: TapKind | 'spot', id: number): boolean {
  if (kind === 'moss') return g.idx(g.tx, g.ty) === id; // standing on the clump's tile
  if (kind === 'water') return g.waterNear() !== null || g.iceHoleNear() || g.skinnedHoleNear() !== null; // the game's own reach for water jobs
  if (kind === 'place') return id === PLACE_LODGE ? nearLodge(g) : id === PLACE_KILL && nearWolfKill(g); // there's only one of each
  if (kind === 'st') {
    const st = g.s.structures.find((x) => x.id === id);
    return !!st && g.structuresNear().find((x) => x.type === st.type)?.id === id;
  }
  if (kind === 'obj') {
    const o = g.world.objects[id]?.id === id ? g.world.objects[id] : g.world.objects.find((x) => x.id === id);
    return !!o && g.objectsNear().find((x) => x.type === o.type)?.id === id;
  }
  return false;
}

/** Where a tap leads. `there`: you're at it already. `mark`: where the ring goes. `word`: said as you set off. */
export interface Lead { kind: TapKind | 'spot'; id: number; there: boolean; path: Pt[]; mark: Pt; word?: string }
/**
 * What a tap on a thing or a spot comes to, the same in both games: the way there (or that you're there), or
 * why there's no way, or null when nothing should happen at all. `see` is what you can see (tapSees); `extra`
 * what the ground costs besides its length. Never out onto thin ice, never wading an open creek, only over
 * ground you've seen (#107, #109).
 */
export function leadTo(g: Game, t: { kind: TapKind | 'spot'; id: number; at: Pt }, see: Ground, extra: Toll = tapCost(g)): Lead | string | null {
  const { w, h } = g.world, from = { x: g.s.x, y: g.s.y }, fx = Math.floor(t.at.x), fy = Math.floor(t.at.y), spot = t.kind === 'spot';
  if (!spot && inReach(g, t.kind, t.id)) return { kind: t.kind, id: t.id, there: true, path: [], mark: t.at };
  // #109: ground you've never seen is no place to lead you. Nothing happens (and nothing is given away).
  if (spot && (!g.inBounds(fx, fy) || !(g.isExplored(fx, fy) || see(fx, fy)))) return null;
  const walk = tapWalk(g, false, see), ice = iceState(g.season), tile = g.tileAt(fx, fy), creek = tile === Tile.Creek;
  const thin = ice === 'thin' && isWater(tile) ? creek ? 'The ice on the creek is too thin to walk on.' : 'The ice out there is too thin to walk on.' : undefined;
  if (spot) {
    const water = (path: Pt[], mark: Pt, word?: string): Lead => ({ kind: 'water', id: 0, there: !path.length, path, mark, ...(word && { word }) });
    // Once the lake is frozen the water is at the holes you chopped, so a tap on one means that hole. (First of
    // all: a hole chopped from the bank lies in ice that is still too thin to walk on.)
    const hole = holeAt(g, t.at);
    const way = hole && (Math.hypot(hole.x - from.x, hole.y - from.y) <= HOLE_REACH ? [] : wayToHole(walk, w, h, from, hole, extra));
    if (hole && way) return water(way, hole);
    // Owner, Dec 25: a tap on open water (or on ice too thin to walk on) means the water. You walk to the bank,
    // and the menu there is what you can do at the water. (It used to say "You can't get there from here.")
    // The creek runs till the lake is frozen hard, so till then a tap on it means its water too.
    if (isWater(tile) && (!walk(fx, fy) || (creek && ice !== 'solid'))) {
      if (creek ? g.creekNear() : g.lakeNear()) return water([], t.at, thin); // you're at it: no shuffle along the bank
      const wet = (x: number, y: number) => isWater(g.tileAt(x, y)), bank = shoreFor(walk, wet, w, h, from, t.at, extra, (x, y) => wet(x, y) && (g.tileAt(x, y) === Tile.Creek) === creek);
      if (bank) return water(bank.path, t.at, thin);
    }
  }
  const way = (ok: Ground) => { const to = spot ? (ok(fx, fy) ? t.at : null) : standFor(ok, from, t.at); return to && findPath(ok, w, h, from, to, undefined, extra); };
  const path = way(walk);
  if (path) return spot && !path.length ? null : { kind: t.kind, id: t.id, there: false, path, mark: t.at };
  return thin ?? (!way(tapWalk(g, true, see)) ? 'You can\'t get there from here.'
    : ice === 'thin' ? 'You\'d have to cross the creek, and its ice is too thin to trust.' : 'You\'d have to wade the creek to get there.');
}

/** The tapped thing's own actions (out of `list`, what you can do here), or none until it's the one in reach. The tap menu's rule. */
export function mayAct(g: Game, kind: TapKind, id: number, list: Action[] = g.actionsHere()): Action[] {
  if (!inReach(g, kind, id)) return [];
  // Owner, Dec 16: a shelter's menu has its fire too (an A-frame's or cabin's is inside, where you can't tap it).
  const st = kind === 'st' ? g.s.structures.find((x) => x.id === id) : undefined;
  const inside = st && SHELTER_TYPES.includes(st.type) ? new Set(g.firesOf(st).map((f) => f.id)) : null;
  // Smoking is the fire's job, but the rack is where you look for it: its menu has it too.
  const smokes = (a: Action) => st?.type === 'rack' && a.id === 'smoke' && g.s.structures.some((f) => f.id === a.st && Math.hypot(f.x - st.x, f.y - st.y) <= 3);
  return list.filter((a) => mine(a, kind, id) || smokes(a) || (inside !== null && a.st !== undefined && inside.has(a.st)));
}

/** What a tapped thing's menu says when there's no job to do on it: never the jobs of whatever else is near (a tap on the rack once offered the tree beside it). */
export function idleNote(g: Game, kind: TapKind, id: number): string {
  const st = kind === 'st' ? g.s.structures.find((x) => x.id === id) : undefined;
  if (st?.type === 'rack') {
    if (!g.s.structures.some((f) => f.type === 'campfire' && f.built && f.fuel > 0 && Math.hypot(f.x - st.x, f.y - st.y) <= 3)) return 'Smoking needs a fire burning close beside the rack.';
    if (!['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].some((k) => g.count(k) > 0)) return 'You have no fish or meat to smoke.';
    return 'Step up to the fire beside it to smoke a batch.';
  }
  if (kind === 'water') return 'Nothing to do at the water just now.';
  if (st?.type === 'cache') return 'Your food is safe up here while you sleep near by.';
  if (st?.type === 'cairn') return 'Your mark, to find the way back by.';
  return 'Nothing to do with this right now.';
}

/** Is this action about the tapped thing? */
export function mine(a: Action, kind: TapKind, id: number): boolean {
  if (kind === 'place') return a.place === (id === PLACE_LODGE ? 'lodge' : 'kill');
  if (kind === 'water') return WATER_JOBS.has(a.id);
  return kind === 'moss' ? !!a.ground : (kind === 'obj' ? a.obj : a.st) === id;
}
