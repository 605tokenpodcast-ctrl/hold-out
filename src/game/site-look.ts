/**
 * Owner, Dec 18: "When investigating a camp spot the text doesn't match what you see ... The less
 * the game relies on text to describe things the better." What "Study this spot" reads out (#47:
 * wind, ground, what's overhead) shows in the scene too, from the same numbers the sim uses:
 *
 * - Wind: your breath hangs in still timber and streams away in the open; out in a hard wind the
 *   gusts tug at you, and you brace against them.
 * - Ground: on soaked ground water stands in the hollows, wells up round your boots when you stand
 *   still, and your boot prints fill dark; on seeping ground your prints show dark too.
 *
 * Phaser-free and pure, so tests can check it. Looks only: never touches the sim.
 */
import type { Weather } from '../sim/climate';

/** How hard the day's weather blows, 0..1, before the shelter of the ground you stand on. */
export const WEATHER_WIND: Record<Weather, number> = { clear: 0.3, overcast: 0.35, rain: 0.45, snow: 0.45, wind: 0.85, blizzard: 1 };

/**
 * The wind you feel where you stand, 0..1: the weather's, cut by the trees round you. Matches the
 * study words: under 0.3 exposure "you can't feel it", 0.3..0.65 a steady breeze, over that it never stops.
 */
export function windHere(weather: Weather, exposure: number): number {
  const shelter = exposure < 0.3 ? 0.05 + exposure * 0.3 : exposure < 0.65 ? 0.35 + (exposure - 0.3) : 0.75 + (exposure - 0.65) * 0.7;
  return Math.max(0, Math.min(1, WEATHER_WIND[weather] * shelter * 1.25));
}

/** Breath drift for the wind here (world px per second, west): "Your breath hangs in the air instead of blowing away." */
export function breathDrift(wind: number): number {
  return -(0.4 + wind * 16);
}

/**
 * A gust tugging at you while you stand in the open (world px across the screen; 0 below a fresh
 * breeze). Gusts come and go: a slow swell on `now` (ms) carries a quick flutter.
 */
export function buffet(wind: number, now: number): number {
  if (wind < 0.4) return 0;
  const k = Math.min(1, (wind - 0.4) / 0.45);
  const swell = Math.max(0, Math.sin(now / 1700) + 0.5 * Math.sin(now / 610 + 1.3) - 0.2);
  return -k * swell * (0.35 + 0.25 * Math.sin(now / 75)); // pushed downwind (west)
}

/** Water standing in the hollows of soaked ground (the sim's damp >= 1), while the ground's open. */
export function standingWater(damp: number, snow: number, frozen: boolean): boolean {
  return damp >= 1 && snow < 0.25 && !frozen;
}

/**
 * How much water has welled up round your boots (0..1): it rises while you stand still on soaked
 * ground ("Black water wells up round your boots the moment you stand still"), drains as you walk.
 */
export function wellStep(level: number, dt: number, still: boolean, damp: number, snow: number, frozen: boolean): number {
  const can = damp >= 1 && snow < 0.25 && !frozen;
  return Math.max(0, Math.min(1, level + (can && still ? dt / 1.6 : -dt / 0.7)));
}
