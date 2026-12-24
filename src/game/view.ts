/**
 * #85/#86: the tilted view. We look across the land at an angle instead of straight down: the
 * ground is foreshortened to VIEW_K of its depth, while everything standing on it (trees, rocks,
 * shelters, you, the animals, smoke) keeps its full height. So uprights read taller against the
 * ground, and circles on the ground (a fire's light, the shelter ring, a ripple) become ellipses.
 *
 * One projection does all of it: the world camera's vertical zoom is VIEW_K times its horizontal
 * zoom (WorldScene.applyZoom). Everything keeps its place in world pixels (x * TS, y * TS), so
 * culling, chunk budgets, prints and lights follow the camera with no per-object maths. Things that
 * stand up are counter-scaled by UP = 1 / VIEW_K on their Y (stand()), and a height above the
 * ground (a chimney, a flame, a bird in the air) is lift()ed the same way, so it keeps its pixels.
 *
 * Phaser-free, so tests can check it.
 */
export const VIEW_K = 0.72;
/** Undoes the camera's squash for something standing up. */
export const UP = 1 / VIEW_K;
const TS = 16;

/** A height above the ground (world px, as drawn) in the camera's squashed world px. */
export const lift = (px: number) => px * UP;

/** Scales an image that stands up: `sx` across, `sy` (default sx) up, kept at full height on screen. */
export function stand<T extends { setScale(x: number, y?: number): T }>(img: T, sx: number, sy = sx): T {
  return img.setScale(sx, sy * UP);
}

/** A drag on the screen as a direction on the ground: up the screen covers 1/K as much ground. Normalised. */
export function dragToWorld(dx: number, dy: number): { x: number; y: number } {
  const wx = dx, wy = dy / VIEW_K, l = Math.hypot(wx, wy);
  return l ? { x: wx / l, y: wy / l } : { x: 0, y: 0 };
}

/**
 * #86: an upright turning over (a tree falling): at angle `rot` from standing, the Y scale that keeps
 * its length true on the ground: full height standing (UP), true length lying flat east or west (1).
 */
export function fallScaleY(rot: number): number {
  const s = Math.abs(Math.sin(rot));
  return 1 / (VIEW_K + (1 - VIEW_K) * s);
}

/** Rows of tiles (below its base) an upright this many world px tall can cover, seen at the angle. */
export const rowsCovered = (heightPx: number) => Math.ceil((heightPx * UP) / TS);

/**
 * #85: a shelter's room is painted like the old world, its floor seen straight down and its back
 * wall standing up from `wall` (room units). Seen through the same tilted camera as the world, the
 * wall band is stretched by UP (so it keeps its height) and the floor below it is left to the
 * camera. This is where room point y lands in the stretched room.
 */
export const roomY = (y: number, wall: number) => (y < wall ? y * UP : y + wall * (UP - 1));

/**
 * How big a shelter's room is drawn (screen px per room unit): all of it, clear of `pads` CSS px of HUD above
 * and below. A phone on its side has little or nothing between them: never under 90 CSS px tall, or the room
 * shrinks to a speck and, shorter still, turns upside down.
 */
export function roomZoom(W: number, H: number, dpr: number, room: { w: number; tall: number }, pads: number): number {
  return Math.min(W * 0.96 / room.w, Math.max(90 * dpr, H - pads * dpr) / (room.tall * VIEW_K), 6 * dpr);
}
