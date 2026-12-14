/**
 * #94: at night the trees round a burning fire catch its light on the side facing it, falling off
 * with distance, so camp reads as a lit room in the dark woods. Rules here (Phaser-free, so tests
 * can check them); FireLitTrees draws them as a warm additive copy of each tree, cut to the lit side
 * and the low part the fire reaches. Looks only.
 */

/** Darker than this and the trunks start to show the fire's light. */
export const FIRELIT_DARK = 0.3;

export interface Lit {
  /** 0..1 how strongly it's lit (before night and flicker). */
  a: number;
  /** Which part of the tree faces the fire as you see it: its left or right half, or all of it (fire in front). */
  side: 'left' | 'right' | 'full';
  /** Fraction of the texture's width to keep on that side (a rim when the fire is behind it). */
  keep: number;
}

/**
 * How a tree at (tx, ty) is lit by a fire at (fx, fy) whose light reaches r (all world px; +y is
 * towards you). Null when out of its reach.
 */
export function firelit(tx: number, ty: number, fx: number, fy: number, r: number): Lit | null {
  const dx = fx - tx, dy = fy - ty, d = Math.hypot(dx, dy);
  if (d >= r || r <= 0) return null;
  const a = Math.round(Math.pow(1 - d / r, 1.2) * 20) / 20;
  if (a <= 0) return null;
  const side = Math.abs(dx) / Math.max(1, d); // 1: fire straight to one side
  if (dy >= 0 && side < 0.5) return { a, side: 'full', keep: 1 }; // fire in front: you see the lit face
  const facing: 'left' | 'right' = dx < 0 ? 'left' : 'right';
  // The fire behind the tree lights only a rim on its edge; beside it, half the tree.
  if (dy < 0) return { a: Math.round(a * (0.35 + 0.45 * side) * 20) / 20, side: facing, keep: 0.28 + 0.22 * side };
  return { a, side: facing, keep: 0.5 };
}
