/**
 * #93: the bear as a dark shape at the edge of the firelight. When the camp smells of fresh food at
 * night and nothing keeps a bear off (sim's bearDrawn: no cache, no harmonica, before it dens on
 * day 26), now and then a dark bulk and two points of eyeshine show at the treeline just past the
 * fire's light, behind a trunk, and are gone when you look again or walk toward them. A warning
 * read from the world: it decides nothing and never reads the night's roll.
 *
 * Phaser-free, so tests can check it. Hashes only, never the sim's random numbers.
 */
import type { World } from '../sim/world';
import { hash2 } from '../sim/rng';
import { isLand } from './critter-spots';

/** Darker than this before the shape can show (full night). */
export const BEAR_DARK = 0.6;
/** Tiles from camp (a fire or a shelter) you need to be within. */
export const BEAR_CAMP = 8;
/** How long it fades in, holds, and fades out (s); and how fast it goes if you walk toward it. */
export const BEAR_IN = 2, BEAR_OUT = 2, BEAR_FLEE = 0.6;
/** Walk this many tiles closer and it melts away. */
export const BEAR_CLOSER = 0.4;

/** The night a moment belongs to: the evening's day (after midnight still counts as last night). */
export function nightOf(day: number, hour: number): number {
  return hour < 12 ? day - 1 : day;
}

/** Does a shape show on this night at all (about 3 nights in 5 when the bear is drawn)? */
export function bearNight(seed: number, night: number): boolean {
  return hash2(hash2(seed, 0xbea2), night) % 5 < 3;
}

/** Real seconds you spend out round camp in the dark that night before it shows (15..50). */
export function bearWait(seed: number, night: number): number {
  return 15 + (hash2(hash2(seed, 0xbea3), night) % 36);
}

/** Seconds it holds before fading (5..8). */
export function bearHold(seed: number, night: number): number {
  return 5 + (hash2(hash2(seed, 0xbea4), night) % 4);
}

export interface BearSpotOptions {
  /** A tree trunk stands on this tile. */
  hasTree: (x: number, y: number) => boolean;
  /** Something built stands here. */
  blocked?: (x: number, y: number) => boolean;
}

/**
 * Where it stands (tile), or null if there's no fitting place in view: 1-2 tiles past the light's
 * edge (`light` in tiles from the light's centre cx, cy), on land with no trunk on it but one in
 * the row in front (the tilted view hides it behind that tree), never nearer you than the light's
 * edge, and within what a phone shows round you (px, py). Same answer for the same seed and night.
 */
export function bearSpot(w: World, cx: number, cy: number, light: number, px: number, py: number, seed: number, night: number, o: BearSpotOptions): { x: number; y: number } | null {
  const near = light + 1, far = light + 2.2;
  const behind: { x: number; y: number }[] = [];
  const tx = Math.floor(px), ty = Math.floor(py);
  for (let y = ty - 9; y <= ty + 4; y++) for (let x = tx - 5; x <= tx + 5; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d < near || d > far) continue;
    // Never nearer you than the edge of the light, even when you stand away from the fire.
    if (Math.hypot(x + 0.5 - px, y + 0.5 - py) < light + 0.5) continue;
    if (!isLand(w, x, y) || o.hasTree(x, y) || o.blocked?.(x, y)) continue;
    if (o.hasTree(x, y + 1)) behind.push({ x, y });
  }
  // Only at a treeline: out in the open it would just be a bear in plain sight.
  if (!behind.length) return null;
  return behind[hash2(hash2(seed, 0xbea5), night) % behind.length]!;
}
