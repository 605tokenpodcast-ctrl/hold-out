/**
 * #90: high ground looks out. On a knoll, a ridge or a bluff over the lake the camera eases out a
 * little and more of the land below comes into view; in a hollow or in thick timber it stays close.
 * No numbers and no markers: you find high ground by seeing it. Phaser-free, so tests can check it.
 */

/** The most the view widens (a fraction of the usual zoom). */
export const LOOKOUT_MAX = 0.14;
/** Tiles round you the ground is compared with. */
const AROUND = 5;

/**
 * The zoom factor (1 = usual, down to 1 - LOOKOUT_MAX) for standing on tile (x, y): how far your
 * ground stands above the land and water round you, less in dense trees that close the view in.
 */
export function lookout(heights: Uint8Array | undefined, w: number, h: number, x: number, y: number, tree: (x: number, y: number) => boolean): number {
  if (!heights || x < 0 || y < 0 || x >= w || y >= h) return 1;
  const here = heights[y * w + x];
  if (!here) return 1;
  let sum = 0, n = 0;
  for (let dy = -AROUND; dy <= AROUND; dy++) for (let dx = -AROUND; dx <= AROUND; dx++) {
    if (dx * dx + dy * dy > AROUND * AROUND) continue;
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    sum += heights[ny * w + nx]; n++;
  }
  const rise = here - sum / n;
  let out = Math.max(0, Math.min(1, (rise - 0.4) / 1.8));
  if (!out) return 1;
  // Thick timber right round you hides the view whatever the height.
  let trees = 0;
  for (let dy = -2; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) if (tree(x + dx, y + dy)) trees++;
  out *= Math.max(0, 1 - Math.max(0, trees - 4) / 8);
  return Math.round((1 - LOOKOUT_MAX * out) * 100) / 100;
}
