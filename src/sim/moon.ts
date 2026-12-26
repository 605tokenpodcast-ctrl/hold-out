/**
 * #70 the moon: its phase (a 29.5-day cycle from a seed-based start) and where it is in the sky. A pure function of
 * the seed and the hour, so everyone in a challenge has the same moon. Both games draw it, and since deep winter
 * (owner, Dec 25) a bright one on snow is light enough to work by (deep-winter.ts).
 */
import { hash2 } from './rng';

export const LUNAR = 29.53;
const mod = (a: number, n: number) => ((a % n) + n) % n;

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

