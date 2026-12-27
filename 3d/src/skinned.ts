/** A deer or a moose with its hide off (#295): the same shape as one that's been cut into, its coat painted over as what was under it. */
import * as THREE from 'three';
import { clamp, ease, mix } from './kit';

/** What was under a spot of coat, `n` and `m` cloudy noise 0..1: dark meat, the silver skin over it, and white fat along the back. Colours 0..255. */
export function under(r: number, g: number, b: number, n: number, m: number): [number, number, number] {
  const top = Math.max(r, g, b), sat = top ? (top - Math.min(r, g, b)) / top : 1;
  // Meat, bone and antler are there already: only what's greyish brown is hair. Next to nothing is a hollow, or the black between the pieces.
  const hair = ease(0.47, 0.38, sat) * ease(14, 30, top); if (hair <= 0) return [r, g, b];
  const lit = 0.62 + 0.42 * clamp(top / 150), film = ease(0.5, 0.74, n) * 0.62, fat = ease(0.62, 0.8, m) * ease(70, 150, top) * 0.8;
  const c = [mix(mix(122, 168, film), 214, fat), mix(mix(34, 98, film), 190, fat), mix(mix(29, 88, film), 160, fat)].map((v) => v * lit);
  return [mix(r, c[0], hair), mix(g, c[1], hair), mix(b, c[2], hair)];
}
/** Smooth noise, `seed` apart, for the above. */
function cloud(seed: number) {
  const h = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return v - Math.floor(v); }, s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v); };
}
const SIZE = 512;
/** Its picture, painted from the cut one's; null where there's nothing to paint with. Whoever asks lets go of it. */
export function skinnedPicture(from: THREE.Texture): THREE.Texture | null {
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; const x = cv.getContext('2d', { willReadFrequently: true })!; x.drawImage(from.image as CanvasImageSource, 0, 0, SIZE, SIZE);
    const im = x.getImageData(0, 0, SIZE, SIZE), d = im.data, a = cloud(1), b = cloud(2);
    for (let i = 0; i < d.length; i += 4) { const u = (i / 4) % SIZE, v = Math.floor(i / 4 / SIZE), n = 0.65 * a(u / 26, v / 9) + 0.35 * a(u / 7, v / 4), m = 0.7 * b(u / 34, v / 30) + 0.3 * b(u / 6, v / 6), [r, g, q] = under(d[i], d[i + 1], d[i + 2], n, m); d[i] = r; d[i + 1] = g; d[i + 2] = q; }
    x.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = from.colorSpace; t.flipY = from.flipY; t.wrapS = from.wrapS; t.wrapT = from.wrapT; t.minFilter = from.minFilter; t.magFilter = from.magFilter; t.anisotropy = from.anisotropy; t.generateMipmaps = from.generateMipmaps; return t;
  } catch { return null; }
}
