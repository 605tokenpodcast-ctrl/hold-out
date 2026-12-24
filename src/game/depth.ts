/**
 * #88: draw order for the tilted view. Everything sorts by where it meets the ground (its foot,
 * world px down the map), but wide things (the cabin, the A-frame, a lean-to, the carcass) stand on
 * more ground than one point: they sort by their FRONT edge, and a tree whose base falls inside one's
 * footprint (beside the cabin, half a tile back) goes behind it, never through its wall. You can
 * stand on a shelter's ground (the sim keeps you beside it): then it's in front of you and the
 * cutaway (#87) shows you through it, so one front-edge depth is right wherever you stand.
 *
 * Phaser-free, so tests can build a camp and check the order.
 */

/** A footprint on the ground: half its width and how far it reaches back from its front edge (world px). */
export interface Foot {
  half: number;
  back: number;
  /** Nudges the front edge's depth (a net lies in the water, under anything standing by it). */
  bias?: number;
}

export const FOOT: Record<string, Foot> = {
  cabin: { half: 20, back: 24 },
  aframe: { half: 15, back: 20 },
  leanto: { half: 14, back: 14 },
  debris: { half: 13, back: 14 },
  quinzhee: { half: 14, back: 15 },
  campfire: { half: 8, back: 6 },
  rack: { half: 10, back: 6 },
  gillnet: { half: 16, back: 4, bias: -20 },
  carcass: { half: 12, back: 8, bias: -1 },
};

/** A slack in front of a footprint's front edge (world px): a tree level with the wall goes behind it. */
const SLACK = 2;

/** The depth of something wide standing with its front edge at `front` (world px down the map). */
export function frontDepth(type: string, front: number): number {
  return front + (FOOT[type]?.bias ?? 0);
}
/** The depth of the back of its footprint: anything standing inside it goes behind this. */
export function backDepth(type: string, front: number): number {
  return front - (FOOT[type]?.back ?? 0);
}

/** Whether a foot at (x, y) (world px) falls within a wide thing's footprint centred on `cx`, front edge `front`. */
export function inFoot(type: string, cx: number, front: number, x: number, y: number): boolean {
  const f = FOOT[type];
  if (!f || f.back < 10) return false;
  return Math.abs(x - cx) < f.half && y > front - f.back && y <= front + SLACK;
}

export interface Wide { type: string; cx: number; front: number }

/**
 * A tree's depth: its foot, or just behind the back of any wide footprint it stands in (so the
 * cabin's front wall and roof both cover it).
 */
export function treeDepth(x: number, foot: number, wides: readonly Wide[]): number {
  let d = foot;
  for (const w of wides) if (inFoot(w.type, w.cx, w.front, x, foot)) d = Math.min(d, backDepth(w.type, w.front) - 0.5);
  return d;
}

/**
 * The world's draw order: by depth, and things level with each other in the order they were made. The
 * map's trees join and leave the display list as they come into view and go, so when they joined says
 * nothing: each carries its number as `state` (below 0, so ahead of everything made after the trees,
 * which has Phaser's 0 and keeps the order it joined in).
 */
export function drawOrder(a: { depth: number; state: number | string }, b: { depth: number; state: number | string }): number {
  return a.depth - b.depth || (a.state as number) - (b.state as number);
}
