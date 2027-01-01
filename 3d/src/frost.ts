/**
 * The cold at the edges of your sight (#84), as ice on a window: ferns that start round the rim and feather inwards as you chill. It's grown once, by ../art/frost.py, and
 * the picture holds two things side by side: how much ice lies where (1280 x 720), and under that, smaller (320 x 180), how early it got there, by which it's drawn as far
 * as it has come. The shared overlay (../../src/ui/cues.ts) asks for it only when what you feel changes, never frame by frame.
 */
import type { Frost } from '../../src/ui/cues';
import url from './art/frost.webp';
import { clamp } from './kit';

const WIDE = 1280, HIGH = 720, AGES = { x: 0, y: HIGH, w: 320, h: 180 };
/** How the ice takes the light, thin to thick (red, green, blue, 0..255). */
const THIN = [176, 200, 222], THICK = [248, 251, 255];
/** Its last tips get there at this age, and it takes this much longer to thicken there. Ice thinner than `NONE` isn't any. */
const LAST = 255, THICKENS = 34, NONE = 8;

/** How far the frost has come (as the ages count), `f` 0..1 of the way in, and how thick it is by then. */
export const reach = (f: number) => ({ upTo: 20 + (LAST - 20) * f ** 0.8, thick: 0.62 + 0.38 * f });

/** Writes the ice into `out` (red, green, blue, how solid) as far as it has come. `ice`, `age`: how much and how early, a byte a pixel; `where`: the pixels that ever have any. */
export function grow(out: Uint8ClampedArray, ice: Uint8Array, age: Uint8Array, where: Uint32Array, f: number) {
  const { upTo, thick } = reach(f);
  for (const i of where) out[i * 4 + 3] = ice[i] * thick * clamp((upTo - age[i]) / THICKENS);
}

type Pane = { ice: Uint8Array; age: Uint8Array; where: Uint32Array; to: CanvasRenderingContext2D; data: ImageData; at: number };
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; return x; };

export class WindowFrost implements Frost {
  private im: HTMLImageElement | null = null; private pane: Pane | null = null;
  /** Whether its picture is in; and whether it isn't coming. */
  ready = false; private lost = false;

  /** Until its picture has come there's only the pale edge the overlay draws under it. */
  draw(x: CanvasRenderingContext2D, f: number, W: number, H: number): boolean {
    if (!this.im) { const im = this.im = new Image(); im.src = url; im.decode().then(() => { this.ready = true; }, () => { this.ready = this.lost = true; }); }
    if (!this.ready || this.lost) return !this.lost;
    if (!W || !H) return true; // the overlay is still hidden as the frost first comes: it has its size a frame later
    const tall = H > W, long = Math.max(W, H), p = this.pane = this.sized(Math.min(WIDE, Math.round(long / 16) * 16));
    if (p.at !== f) { p.at = f; grow(p.data.data, p.ice, p.age, p.where, f); p.to.putImageData(p.data, 0, 0); }
    x.save(); x.imageSmoothingQuality = 'high';
    if (tall) { x.translate(W, 0); x.rotate(Math.PI / 2); } // a tall screen has it turned a quarter
    x.drawImage(p.to.canvas, 0, 0, long, tall ? W : H); x.restore(); return true;
  }

  /** The picture at the size it's shown, `w` wide: a phone has a fifth of the pixels to go through. */
  private sized(w: number): Pane {
    if (this.pane?.to.canvas.width === w) return this.pane;
    const h = Math.round(w * HIGH / WIDE), n = w * h, read = (sx: number, sy: number, sw: number, sh: number) => { const x = canvas(w, h); x.drawImage(this.im!, sx, sy, sw, sh, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = d[i * 4]; return out; };
    const ice = read(0, 0, WIDE, HIGH), age = read(AGES.x, AGES.y, AGES.w, AGES.h), to = canvas(w, h), data = to.createImageData(w, h), where: number[] = [];
    for (let i = 0; i < n; i++) if (ice[i] >= NONE && age[i] < LAST) { where.push(i); for (let k = 0; k < 3; k++) data.data[i * 4 + k] = THIN[k] + (THICK[k] - THIN[k]) * ice[i] / 255; }
    return { ice, age, where: Uint32Array.from(where), to, data, at: -1 };
  }
}
