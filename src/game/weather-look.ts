/**
 * How the weather looks round you, Phaser-free so tests can check it. Looks only.
 */

/**
 * #61: how far you can see in a blizzard or heavy snow, in tiles: a clear ring, then a fade over
 * `fade` tiles into white at `white` opacity. Out in the open the ring closes in.
 */
export function whiteoutRing(blizzard: boolean, open: number): { clear: number; fade: number; white: number } {
  const shut = 1 - 0.3 * Math.max(0, Math.min(1, open));
  return blizzard ? { clear: 4.4 * shut, fade: 4.5, white: 0.86 } : { clear: 7.5 * shut, fade: 9, white: 0.36 };
}
