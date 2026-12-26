/**
 * #70 the night sky, the rules behind the look: how much light the moon and the stars put on the
 * ground, and the colour of the night that makes. Kept free of Phaser so tests can check them. Looks
 * only: never touches the sim or its random numbers. (The moon itself, its phase and its height, is in
 * ../sim/moon.ts: on a bright night the rules go by it too.)
 */
import { hash2 } from '../sim/rng';
export { LUNAR, moonAge, moonHigh, moonLit, moonlight } from '../sim/moon';

type RGB = [number, number, number];
/** An overcast, moonless night: black beyond the headlamp. */
export const DARKEST: RGB = [22, 26, 44];
/** A full moon on fresh snow: bright, blue, you can see the treeline. */
export const MOONLIT: RGB = [104, 120, 166];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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
