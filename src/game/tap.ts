/**
 * Tap (or click) a thing in the world to act on it: the survivor walks over by the shortest way
 * round open water, then the menu shows what you can do with that thing. Walking goes through the
 * same stick steering as a drag, so every step is an ordinary step (replays don't change).
 * Phaser-free, so tests can check the paths.
 */
import { Tile, type ObjectType } from '../sim/world';
import { FOG_CHUNK } from '../sim/state';
import { revealChunks } from '../sim/sight';
import { iceState } from '../sim/climate';
import type { Action } from '../sim/state';
import type { Game } from '../sim/game';
import { SHELTER_TYPES } from '../sim/data';
import { nearLodge, nearWolfKill } from '../sim/country';

export interface Pt { x: number; y: number }

/** How far round you go to reach a tapped spot (tiles of path), at most. */
export const TAP_PATH_MAX = 90;
/** A press shorter than this (ms) and moving less than TAP_SLOP (px) is a tap, not a drag. */
export const TAP_MS = 350;
export const TAP_SLOP = 10;

/**
 * Shortest 8-way path of tile centres from `from` to `to` over tiles you can walk (A*), not cutting
 * a corner past water (the walk moves across, then down, so it would stick). `extra` makes a tile
 * dearer to cross (a creek that soaks you), so the path goes round it if it reasonably can.
 * Excludes the start tile; null if there's no way within `max` steps.
 */
export function findPath(walk: (x: number, y: number) => boolean, w: number, h: number, from: Pt, to: Pt, max = TAP_PATH_MAX,
  extra: (x: number, y: number) => number = () => 0): Pt[] | null {
  const sx = Math.floor(from.x), sy = Math.floor(from.y), tx = Math.floor(to.x), ty = Math.floor(to.y);
  if (sx === tx && sy === ty) return [];
  if (!walk(tx, ty)) return null;
  const key = (x: number, y: number) => y * w + x;
  const est = (x: number, y: number) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const cost = new Map<number, number>([[key(sx, sy), 0]]);
  const back = new Map<number, number>();
  // A small binary heap of [f, x, y].
  const heap: [number, number, number][] = [[est(sx, sy), sx, sy]];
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
  let budget = 6000;
  while (heap.length && budget-- > 0) {
    const [, x, y] = pop();
    const k = key(x, y), g0 = cost.get(k)!;
    if (x === tx && y === ty) {
      const out: Pt[] = [];
      for (let c = k; c !== key(sx, sy); c = back.get(c)!) out.push({ x: (c % w) + 0.5, y: Math.floor(c / w) + 0.5 });
      return out.reverse();
    }
    if (g0 >= max) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !walk(nx, ny)) continue;
      if (dx && dy && (!walk(x + dx, y) || !walk(x, y + dy))) continue;
      const nk = key(nx, ny), ng = g0 + (dx && dy ? 1.414 : 1) + extra(nx, ny);
      if (ng < (cost.get(nk) ?? Infinity)) { cost.set(nk, ng); back.set(nk, k); push([ng + est(nx, ny), nx, ny]); }
    }
  }
  return null;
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
 * never out onto thin ice, never wading an open creek (#107: soaking you is the stick's choice, not the
 * tap's). `wade` lifts the creek rule, to tell "you'd have to wade" from "no way there".
 */
export function tapWalk(g: Game, wade = false, see?: (x: number, y: number) => boolean): (x: number, y: number) => boolean {
  const thin = iceState(g.season) === 'thin', frozen = g.lakeFrozen();
  return (x, y) => {
    if (!g.canWalk(x, y) || !(g.isExplored(x, y) || see?.(x, y))) return false;
    const t = g.tileAt(x, y);
    if (thin && (t === Tile.Water || t === Tile.Deep)) return false;
    return wade || frozen || t !== Tile.Creek;
  };
}

/** How far from the tapped water a bank may lie (tiles), and how many banks are tried for a way there. */
const SHORE_REACH = 14, SHORE_TRIES = 6;
/** Standing at the water, a tap on it this close (tiles) opens its menu where you stand: no shuffle along the bank. */
export const WATER_CLOSE = 4;
/** How a walk that was asked for (the round of your traps) ended: there, the way was blocked, or you took the walk back. */
export type WalkEnd = 'there' | 'blocked' | 'dropped';

/**
 * Owner, Dec 25: a tap on open water means the water, so it leads to the bank. The ground nearest the
 * tapped spot that you can stand on with water beside it, leaning toward your own side of the lake, and
 * the way there; null when no bank near the tap can be reached. `walk` is where a tap may lead you
 * (tapWalk), `wet` is lake or creek. Where you end up, the game's own waterNear() holds.
 */
export function shoreFor(walk: (x: number, y: number) => boolean, wet: (x: number, y: number) => boolean, w: number, h: number,
  from: Pt, at: Pt, extra: (x: number, y: number) => number = () => 0): { to: Pt; path: Pt[] } | null {
  const ax = Math.floor(at.x), ay = Math.floor(at.y);
  const banks: { x: number; y: number; score: number }[] = [];
  for (let y = Math.max(0, ay - SHORE_REACH); y <= Math.min(h - 1, ay + SHORE_REACH); y++)
    for (let x = Math.max(0, ax - SHORE_REACH); x <= Math.min(w - 1, ax + SHORE_REACH); x++) {
      if (wet(x, y) || !walk(x, y)) continue;
      const d = Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y);
      if (d > SHORE_REACH) continue;
      let beside = false;
      for (let dy = -1; dy <= 1 && !beside; dy++) for (let dx = -1; dx <= 1 && !beside; dx++) beside = wet(x + dx, y + dy);
      if (beside) banks.push({ x, y, score: d + 0.35 * Math.hypot(x + 0.5 - from.x, y + 0.5 - from.y) });
    }
  banks.sort((a, b) => a.score - b.score);
  for (const b of banks.slice(0, SHORE_TRIES)) {
    const to = { x: b.x + 0.5, y: b.y + 0.5 };
    const path = findPath(walk, w, h, from, to, TAP_PATH_MAX, extra);
    if (path) return { to, path };
  }
  return null;
}

/** How near its middle a tap must fall to mean an ice hole (tiles): the hole, and a fingertip's grace round it. */
const HOLE_TAP = 0.9;
/** How far short of a hole's middle you stop (tiles): at its edge, on the side you came from. */
const HOLE_EDGE = 0.7;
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

/** Where a walk to a tapped ice hole ends: at its edge on your side, or at the hole where that is no place to stand. */
export function holeStand(walk: (x: number, y: number) => boolean, from: Pt, hole: Pt): Pt {
  const dx = from.x - hole.x, dy = from.y - hole.y, d = Math.hypot(dx, dy);
  if (d < HOLE_EDGE) return hole;
  const p = { x: hole.x + (dx / d) * HOLE_EDGE, y: hole.y + (dy / d) * HOLE_EDGE };
  return walk(Math.floor(p.x), Math.floor(p.y)) ? p : hole;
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
