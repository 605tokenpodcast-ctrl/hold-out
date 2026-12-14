/**
 * #70 the night sky, the rules behind the look: the moon's phase (a 29.5-day cycle from a seed-based
 * start) and where it is in the sky, how much light it and the stars put on the ground, and the
 * colour of the night that makes. Kept free of Phaser so tests can check them. Looks only: never
 * touches the sim or its random numbers.
 */
import { hash2 } from '../sim/rng';

export const LUNAR = 29.53;
type RGB = [number, number, number];
/** An overcast, moonless night: black beyond the headlamp. */
export const DARKEST: RGB = [22, 26, 44];
/** A full moon on fresh snow: bright, blue, you can see the treeline. */
export const MOONLIT: RGB = [104, 120, 166];

const mod = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The moon's age in days (0 new, ~14.8 full) at a day and hour, from where this seed's cycle starts. */
export function moonAge(seed: number, day: number, hour: number): number {
  const start = (hash2(seed ^ 0x3007, 29) / 4294967296) * LUNAR;
  return mod(day - 1 + hour / 24 + start, LUNAR);
}

/** How much of the moon is lit, 0 (new) to 1 (full). */
export const moonLit = (age: number) => (1 - Math.cos((2 * Math.PI * age) / LUNAR)) / 2;

/**
 * How high the moon is, 0 (below the horizon) to 1 (overhead). It crosses the sky about twelve hours
 * after the sun at full, with the sun at new, so a full moon is up all night and a new one not at all.
 */
export function moonHigh(age: number, hour: number): number {
  const transit = mod(12 + (age / LUNAR) * 24, 24);
  const off = mod(hour - transit + 12, 24) - 12;
  return Math.max(0, Math.cos((off * Math.PI) / 12));
}

/** Moonlight on the ground (0..1) before the clouds: phase times height. */
export function moonlight(seed: number, day: number, hour: number): number {
  const age = moonAge(seed, day, hour);
  return moonLit(age) * Math.min(1, moonHigh(age, hour) * 1.6);
}

/**
 * How light the night is (0..1): a little from the stars on a clear night, a lot from a high, full
 * moon, more again with snow to throw it back, and cloud takes most of both away.
 */
export function nightLevel(moon: number, grey: number, snow: number): number {
  const clear = 1 - clamp(grey, 0, 1);
  const stars = 0.2 * clear;
  const lunar = moon * (1 - 0.85 * (1 - clear)) * (0.5 + 0.5 * clamp(snow, 0, 1));
  return clamp(0.08 + stars + 0.85 * lunar, 0, 1);
}

/** The night's colour for that level, darkest to moonlit. */
export function nightColour(level: number): RGB {
  const k = clamp(level, 0, 1);
  return [0, 1, 2].map((i) => DARKEST[i] + (MOONLIT[i] - DARKEST[i]) * k) as RGB;
}

/**
 * Glints on snow and stars mirrored in open water on a clear night: which world cells hold one, and
 * its twinkle phase. About one cell in `every`; deterministic, so they stay put as you walk.
 */
export function glintAt(seed: number, cx: number, cy: number, every = 5): number | null {
  const h = hash2(seed ^ 0x9117, cx * 7919 + cy * 104729);
  return h % every === 0 ? (h >>> 8) / 16777216 : null;
}
