/**
 * Phaser 4 draws up to sixteen pictures in one go, and its shader asks which of them a pixel belongs to with `==` on a number the
 * graphics card has worked out across the triangle. On some cards (and in every software renderer) that number is a hair off
 * wherever a picture is turned, so square bites go missing from it: from tree shadows and leaning trees, and most plainly from the
 * toboggan. Asked for the nearest whole number instead, it's always right.
 */
export function nearestTexture(fragment: string): string {
  return fragment.replace(/outTexDatum == 0\.0/g, 'outTexDatum < 0.5').replace(/outTexDatum == float\(INDEX\)/g, 'outTexDatum < float(INDEX) + 0.5');
}

interface Renderer { prototype: { createProgram(vertex: string, fragment: string): unknown; nearest?: boolean } }
/** Has every shader Phaser makes ask it that way. Once, before the game is made. */
export function pickNearest(R: Renderer) {
  const p = R.prototype;
  if (p.nearest) return;
  p.nearest = true;
  const make = p.createProgram;
  p.createProgram = function (this: unknown, v, f) { return make.call(this as never, v, nearestTexture(f)); };
}
