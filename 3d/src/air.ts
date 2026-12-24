/**
 * The light of a clear sky: what comes from each part of it, from the sun, and from all of it together, for any height
 * of the sun. Worked out ahead from how air, dust and ozone scatter light (../art/air.py), so dawn, noon and dusk have
 * the colours they really have. Kept free of the renderer so tests can check it.
 */
import file from './art/air.bin?url';
import { packed } from './packed';
import type { RGB } from './tone';

/** One height of the sun: its own light, the whole sky's on level ground, and each part of the sky's, `turns` round (0 toward the sun) by `ups`. */
export interface Hour { sun: RGB; sky: RGB; look: Float32Array }
export interface Air { heights: number[]; turns: number; ups: number; hours: Hour[] }

export function unpackAir(b: Uint8Array): Air {
  const [n, turns, ups] = b, v = new DataView(b.buffer, b.byteOffset, b.byteLength), f = (i: number, k: number) => v.getFloat32(4 + 36 * i + 4 * k, true), size = turns * ups * 3;
  const three = (i: number, k: number): RGB => [f(i, k), f(i, k + 1), f(i, k + 2)];
  return {
    turns, ups, heights: Array.from({ length: n }, (_, i) => f(i, 0)),
    hours: Array.from({ length: n }, (_, i) => ({ sun: three(i, 1), sky: three(i, 4), look: Float32Array.from(b.subarray(4 + 36 * n + i * size, 4 + 36 * n + (i + 1) * size), (q) => f(i, 7) * (q / 255) ** 2) })),
  };
}
/** The light with the sun `deg` degrees up (or below, if negative), written into `out`. */
export function airAt(a: Air, deg: number, out: Hour): Hour {
  const H = a.heights, last = H.length - 1, d = Math.min(H[last], Math.max(H[0], deg)); let i = 0; while (i < last - 1 && H[i + 1] < d) i++;
  const p = a.hours[i], q = a.hours[i + 1], t = (d - H[i]) / (H[i + 1] - H[i]), mix = (x: number, y: number) => x > 0 && y > 0 ? Math.exp(Math.log(x) * (1 - t) + Math.log(y) * t) : x * (1 - t) + y * t; // light fades by so many times a degree, not by so much
  for (let k = 0; k < 3; k++) { out.sun[k] = p.sun[k] * (1 - t) + q.sun[k] * t; out.sky[k] = mix(p.sky[k], q.sky[k]); }
  for (let k = 0; k < out.look.length; k++) out.look[k] = mix(p.look[k], q.look[k]);
  return out;
}
export const emptyHour = (a: Air): Hour => ({ sun: [0, 0, 0], sky: [0, 0, 0], look: new Float32Array(a.turns * a.ups * 3) });

let air: Air | null = null, coming: Promise<void> | null = null;
/** Fetches it, once. Never rejects: without it the sky has plainer colours. */
export function loadAir(): Promise<void> { return coming ??= packed(file).then((b) => { air = unpackAir(b); }).catch(() => { coming = null; }); }
export const theAir = () => air;

/**
 * How high the sun is, in degrees, and its bearing (radians from south, west positive), day and night. `up` is the game's own sun (sunPos), or
 * null while it's down: then it goes on sinking at the speed it set with.
 */
export function sunHeight(up: { az: number; elev: number } | null, hour: number, rise: number, set: number, top: number, side: number): { deg: number; az: number } {
  if (up) return { deg: up.elev * 180 / Math.PI, az: up.az };
  const since = hour >= set ? hour - set : hour + 24 - set, till = hour <= rise ? rise - hour : rise + 24 - hour, eve = since < till, speed = Math.max(5.5, top * Math.PI / (set - rise)), gone = Math.min(since, till);
  return { deg: Math.max(-18, -speed * gone), az: (eve ? 1 : -1) * (side + gone * 0.26) };
}

/** Plain colours for when the file can't be had: blue over pale, orange low down as the sun sets, dark after. */
export function plainAir(): Air {
  const hour = (sun: RGB, sky: RGB, low: RGB, high: RGB): Hour => ({ sun, sky, look: Float32Array.from([...low, ...low, ...high, ...high]) });
  return { heights: [-14, -5, 0, 10, 30], turns: 2, ups: 2, hours: [
    hour([0, 0, 0], [1e-6, 1e-6, 2e-6], [1e-6, 1e-6, 1e-6], [1e-6, 1e-6, 2e-6]), hour([0, 0, 0], [2e-4, 2e-4, 3e-4], [5e-4, 2e-4, 1e-4], [3e-5, 4e-5, 9e-5]),
    hour([0.13, 0.03, 0.005], [0.008, 0.008, 0.012], [0.02, 0.01, 0.006], [0.001, 0.0013, 0.0022]), hour([0.73, 0.48, 0.24], [0.022, 0.037, 0.068], [0.07, 0.07, 0.06], [0.003, 0.0055, 0.012]),
    hour([0.89, 0.76, 0.6], [0.029, 0.056, 0.117], [0.1, 0.11, 0.1], [0.004, 0.009, 0.022]),
  ] };
}
