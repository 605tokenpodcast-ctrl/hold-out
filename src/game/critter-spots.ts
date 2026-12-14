/**
 * Where the animals you spot stand, and where tracks run (looks only: nothing here touches the sim).
 * Kept free of Phaser so tests can check that a loon is always on water and a moose never is.
 */
import { Tile, type World } from '../sim/world';
import type { SightKind } from '../sim/camera';
import { hash2 } from '../sim/rng';

export type CritterKind = Exclude<SightKind, 'aurora'>;
/** Where each animal can be: on land, swimming, on the shore or the ice edge, circling overhead, or up a tree. */
export type Habitat = 'land' | 'water' | 'edge' | 'air' | 'perch';
export const HABITAT: Record<CritterKind, Habitat> = {
  moose: 'land', fox: 'land', hare: 'land', loon: 'water', otter: 'edge', eagle: 'air', owl: 'perch',
};

/** A print on the ground, in world pixels, turned to the direction of travel. */
export interface Print { x: number; y: number; rot: number }

const TS = 16;
const LAND = new Set<number>([Tile.Sand, Tile.Meadow, Tile.Forest, Tile.Bog]);
const WET = new Set<number>([Tile.Water, Tile.Deep]);
const TRACK_GROUND = new Set<number>([Tile.Meadow, Tile.Forest, Tile.Bog, Tile.Sand]);

function tileAt(w: World, x: number, y: number): number {
  return x < 0 || y < 0 || x >= w.w || y >= w.h ? -1 : w.tiles[y * w.w + x];
}
export const isLand = (w: World, x: number, y: number) => LAND.has(tileAt(w, x, y));
export const isWet = (w: World, x: number, y: number) => WET.has(tileAt(w, x, y));
function nextTo(w: World, x: number, y: number, test: (t: number) => boolean): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && test(tileAt(w, x + dx, y + dy))) return true;
  return false;
}

/** A small seeded stream (0..1) so the same sighting always picks the same spot. */
export function stream(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface SpotOptions {
  /** A tree stands on this tile (for the owl's perch). */
  hasTree?: (x: number, y: number) => boolean;
  /** Something built stands here: don't put an animal on top of it. */
  blocked?: (x: number, y: number) => boolean;
}

/**
 * The tile where an animal shows itself, near the player at (px, py) in tiles, or null if there's
 * no fitting place in view. It stays inside what a phone shows above the log and below the HUD:
 * up to 4 tiles left or right, 5 up, 3 down. Same answer every time for the same salt.
 */
export function spotFor(w: World, kind: CritterKind, px: number, py: number, salt: number, o: SpotOptions = {}): { x: number; y: number } | null {
  const hab = HABITAT[kind];
  const tx = Math.floor(px), ty = Math.floor(py);
  const [near, far] = hab === 'perch' ? [1.5, 3.6] : hab === 'air' ? [0, 3.5] : hab === 'water' ? [2, 6] : [2.5, 5.2];
  const fits = (x: number, y: number): boolean => {
    if (o.blocked?.(x, y)) return false;
    switch (hab) {
      case 'land': return isLand(w, x, y);
      case 'water': return isWet(w, x, y);
      case 'edge': return (isWet(w, x, y) && nextTo(w, x, y, (t) => LAND.has(t))) || (tileAt(w, x, y) === Tile.Sand && nextTo(w, x, y, (t) => WET.has(t)));
      case 'air': return isWet(w, x, y);
      case 'perch': return !!o.hasTree?.(x, y);
    }
  };
  const list: { x: number; y: number }[] = [];
  for (let dy = -5; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.hypot(dx, dy);
    if (d < near || d > far) continue;
    if (fits(tx + dx, ty + dy)) list.push({ x: tx + dx, y: ty + dy });
  }
  if (!list.length) {
    // The eagle circles over you when there's no open water in view.
    return hab === 'air' ? { x: tx, y: ty - 2 } : null;
  }
  // Animals on the ground stand in the open if they can, not hidden behind a trunk.
  const open = hab === 'land' && o.hasTree ? list.filter((p) => !o.hasTree!(p.x, p.y) && !o.hasTree!(p.x, p.y + 1)) : list;
  const pick = open.length ? open : list;
  return pick[hash2(salt, pick.length) % pick.length];
}

/** Which animal left the tracks in a chunk: the same rule the sim uses for its log line. */
export function trackKind(seed: number, chunk: number): 'moose' | 'deer' {
  return hash2(seed, chunk) % 4 === 0 ? 'moose' : 'deer';
}

/**
 * Fresh tracks crossing a fog chunk (size tiles square, top-left at cx0, cy0): a walking line of
 * prints at a seeded angle, only on ground that holds them. Same line for the two days the
 * tracks stay fresh.
 */
export function trackTrail(w: World, cx0: number, cy0: number, size: number, salt: number, kind: 'moose' | 'deer'): Print[] {
  const r = stream(salt);
  const ang = r() * Math.PI * 2;
  const mx = (cx0 + size / 2 + (r() - 0.5) * size * 0.5) * TS, my = (cy0 + size / 2 + (r() - 0.5) * size * 0.5) * TS;
  const half = (size / 2 + 1) * TS;
  const step = kind === 'moose' ? 9 : 6.5;
  const out: Print[] = [];
  const bend = (r() - 0.5) * 0.5;
  let left = false;
  for (let d = -half; d <= half; d += step) {
    const a = ang + bend * (d / half);
    const x = mx + Math.cos(ang) * d + Math.cos(a + Math.PI / 2) * (left ? -1.4 : 1.4);
    const y = my + Math.sin(ang) * d + Math.sin(a + Math.PI / 2) * (left ? -1.4 : 1.4);
    left = !left;
    if (!TRACK_GROUND.has(tileAt(w, Math.floor(x / TS), Math.floor(y / TS)))) continue;
    out.push({ x, y, rot: a + Math.PI / 2 });
  }
  return out;
}

/**
 * A bear's visit in the night: in from the woods, a loop round camp (cx, cy in tiles) where the
 * food was, and back out the way it came.
 */
export function raidTrail(w: World, cx: number, cy: number, salt: number): Print[] {
  const r = stream(salt);
  const from = r() * Math.PI * 2;
  const pts: [number, number][] = [];
  const ox = (cx + 0.5) * TS, oy = (cy + 0.5) * TS;
  // In: 7 tiles out to 1.6 tiles from camp.
  for (let d = 7 * TS; d > 1.6 * TS; d -= 9) pts.push([ox + Math.cos(from) * d, oy + Math.sin(from) * d]);
  // Round camp, nosing about.
  for (let a = 0; a < Math.PI * 1.6; a += 0.42) {
    const rr = (1.5 + Math.sin(a * 3) * 0.3) * TS;
    pts.push([ox + Math.cos(from + a) * rr, oy + Math.sin(from + a) * rr]);
  }
  // Out again, a little to one side.
  const out = from + 0.5;
  for (let d = 1.8 * TS; d < 7 * TS; d += 9) pts.push([ox + Math.cos(out) * d, oy + Math.sin(out) * d]);
  const prints: Print[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[Math.min(pts.length - 1, i + 1)];
    const [bx, by] = pts[Math.max(0, i - 1)];
    const a = Math.atan2(ny - by, nx - bx);
    const side = i % 2 ? 2.2 : -2.2;
    const px = x + Math.cos(a + Math.PI / 2) * side, py = y + Math.sin(a + Math.PI / 2) * side;
    if (!LAND.has(tileAt(w, Math.floor(px / TS), Math.floor(py / TS)))) continue;
    prints.push({ x: px, y: py, rot: a + Math.PI / 2 });
  }
  return prints;
}
