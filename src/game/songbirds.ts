/**
 * #65 noise you can see: the rules for the small birds in the trees round you. A loud noise (a tree
 * coming down, the harmonica) flushes them; while the noise lasts (s.noiseUntil) the woods stay still,
 * and after it they trickle back. So the saw (quiet for an hour) brings them back sooner than the axe
 * (three hours). Looks only: kept free of Phaser so tests can check the rules, and it never touches
 * the sim or its random numbers.
 */
import type { Weather } from '../sim/climate';
import { hash2 } from '../sim/rng';

/** Never more than this many small birds drawn at once. */
export const BIRD_CAP = 12;
/** Trees within this many tiles of you can hold a perched bird or flush one. */
export const PERCH_REACH = 6;
export const FLUSH_REACH = 5;
/** Real seconds between birds coming back once it's quiet again. */
export const RETURN_GAP: [number, number] = [3, 6];

/**
 * How many small birds sit in the trees round you: chickadees and the last of the fall flocks. None
 * after dark, in rain or a blizzard, or while a loud noise still hangs over the woods. Late fall has
 * the most (flocks feeding up before winter); deep winter is down to a chickadee or so.
 */
export function perchedWant(day: number, dark: number, weather: Weather, noisy: boolean): number {
  if (noisy || dark > 0.4 || weather === 'rain' || weather === 'blizzard') return 0;
  const base = day <= 15 ? 2 : day <= 25 ? 3 : day <= 40 ? 2 : 1;
  return weather === 'snow' || weather === 'wind' ? Math.max(1, base - 1) : base;
}

/** A new loud noise since the last look: noiseUntil went up and the noise is still on. */
export function newNoise(prevUntil: number, until: number, minute: number): boolean {
  return until > prevUntil && minute < until;
}

/** How many birds burst out of the trees at a loud noise (u in [0, 1) picks within the range). */
export function flushCount(day: number, dark: number, u: number): number {
  let n = 5 + Math.floor(u * 4); // 5-8
  if (day > 40) n -= 2; // fewer birds about in deep winter
  if (dark > 0.6) n -= 2; // roosting birds, hard to see go
  return Math.max(3, n);
}

/**
 * Which trees the perched birds sit in: the same trees keep birds within a half-hour slot, so they
 * don't jump about as you walk. `trees` are tile positions; returns up to n of them, nearest favoured.
 */
export function perchTrees(trees: { x: number; y: number }[], px: number, py: number, n: number, seed: number, slot: number) {
  const scored = trees
    .map((t) => ({ t, d: Math.hypot(t.x - px, t.y - py), h: hash2(seed ^ 0x50b1, hash2(t.x * 4096 + t.y, slot)) / 4294967296 }))
    .filter((e) => e.d <= PERCH_REACH && e.d >= 1)
    // Nearer trees are likelier, with plenty of chance in it.
    .map((e) => ({ t: e.t, k: e.h * (1.4 - e.d / PERCH_REACH) }))
    .sort((a, b) => b.k - a.k);
  return scored.slice(0, n).map((e) => e.t);
}

/** The direction a flushed bird flies: away from the noise at (nx, ny), spread a little. */
export function fleeAngle(bx: number, by: number, nx: number, ny: number, u: number): number {
  const a = bx === nx && by === ny ? u * Math.PI * 2 : Math.atan2(by - ny, bx - nx);
  return a + (u - 0.5) * 0.9;
}
