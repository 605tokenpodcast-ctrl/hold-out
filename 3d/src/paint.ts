/** The textures: photos where there are any (photos.ts), the rest painted in code when the game starts, along with any photo that didn't arrive. */
import * as THREE from 'three';
import { FINE } from './heath';
import { clamp, rand } from './kit';
import { carpet } from './leaves';
import { photo, type Photo } from './photos';

type C = CanvasRenderingContext2D;
function canvas(w: number, h: number, draw: (c: C, r: () => number) => void, seed = 1): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!, rand(seed));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const tile = <T extends THREE.Texture>(t: T): T => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** One colour, for a picture that didn't come. */
const flat = (...v: number[]) => { const t = new THREE.DataTexture(new Uint8Array(v), 1, 1); t.needsUpdate = true; return t; };
/** Draws a thing at (x, y) and again across the edges, so the picture tiles. */
function wrap(w: number, h: number, x: number, y: number, f: (x: number, y: number) => void) {
  for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -60 && x + ox < w + 60 && y + oy > -60 && y + oy < h + 60) f(x + ox, y + oy);
}

/**
 * The snow's surface, from its two pictures of heights, the wind's long drifts above and the crust's ripples below (../art/sky.py): how high the
 * drifts lie (r), which way it all slopes, east and south (g, b), and the ripples (a). The heights are eased over a few dots and kept in finer
 * steps than a picture's 256: as they come, a low light or a fire on the snow picks out every dot, and the squares it was packed in, as a mosaic.
 */
export function eased(px: Uint8ClampedArray, n: number): Uint16Array<ArrayBuffer> {
  const half = THREE.DataUtils.toHalfFloat, out = new Uint16Array(n * n * 4);
  // Twice along and twice down, a few dots at a time, round the edges so it still tiles.
  const [drift, crust] = [4, 1].map((reach, part) => {
    let a = new Float32Array(n * n), b = new Float32Array(n * n); const wide = reach * 2 + 1;
    for (let i = 0; i < a.length; i++) a[i] = px[(part * n * n + i) * 4] / 255;
    for (const [on, to] of [[n, 1], [n, 1], [1, n], [1, n]]) {
      for (let j = 0; j < n; j++) {
        const from = j * on; let sum = 0; for (let k = -reach; k <= reach; k++) sum += a[from + ((k + n) % n) * to];
        for (let i = 0; i < n; i++) { const into = i + reach + 1, last = i - reach; b[from + i * to] = sum / wide; sum += a[from + (into < n ? into : into - n) * to] - a[from + (last < 0 ? last + n : last) * to]; }
      }
      [a, b] = [b, a];
    }
    return a;
  });
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const e = y * n + (x + 1) % n, w = y * n + (x + n - 1) % n, s = (y + 1) % n * n + x, o = (y + n - 1) % n * n + x;
    out[i * 4] = half(drift[i]); out[i * 4 + 1] = half((drift[e] - drift[w]) * 2.6 + (crust[e] - crust[w]) * 0.9); out[i * 4 + 2] = half((drift[s] - drift[o]) * 2.6 + (crust[s] - crust[o]) * 0.9); out[i * 4 + 3] = half(crust[i]);
  }
  return out;
}

/**
 * What takes longest to work out comes out the same every time, so it's kept from run to run (the graphics card lets go of it in
 * between). `paintAhead` does it while the title screen's up, or a slow device spends a second of the wait for a run on it.
 */
const kept = new Map<string, unknown>();
export const once = <T>(name: string, make: () => T): T => { if (!kept.has(name)) kept.set(name, make()); return kept.get(name) as T; };
const slow = (): readonly (() => unknown)[] => [snowed, ripples, soil, puffs, pressed, leaning, strewn, () => risen('litter', 0), () => risen('moss', 1), () => risen('turf', 2), () => risen('gravel', 3)];
/** The same for whoever needs them now, stopping after each. */
export function* painted(all: readonly (() => unknown)[] = slow()): Generator<void, void, void> { for (const f of all) { f(); yield; } }
export async function paintAhead(more: (() => unknown)[] = []) { for (const f of [...slow(), ...more]) { await new Promise((r) => { setTimeout(r, 50); }); f(); } }

/** The snow's picture; plain till its photo is in. */
function snowed(): THREE.Texture {
  const im = photo('snow');
  if (!im) return tile(flat(150, 0, 0, 128));
  return once('snow', () => {
    const n = im.naturalWidth, cv = document.createElement('canvas'); cv.width = n; cv.height = n * 2;
    const c = cv.getContext('2d', { willReadFrequently: true })!; c.drawImage(im, 0, 0);
    const t = tile(new THREE.DataTexture(eased(c.getImageData(0, 0, n, n * 2).data, n), n, n, THREE.RGBAFormat, THREE.HalfFloatType)); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  });
}

export interface PrintCell { at: [number, number, number, number]; long: number; deep: number; tell?: number }
/**
 * Every print there is, in one picture of heights (../art/prints.py has the same table): where each lies in it, how many of its dots are
 * the length it's laid at, and how deep it goes in good snow, as a share of that length. `tell`: how much darker than life a small one is drawn, so it can still be found.
 */
export const PRINTS = {
  boot: { at: [0, 0, 128, 192], long: 150, deep: 0.25 }, boot2: { at: [128, 0, 128, 192], long: 150, deep: 0.25 }, wade: { at: [256, 0, 128, 192], long: 150, deep: 0.34 },
  bear: { at: [384, 0, 128, 192], long: 170, deep: 0.24 }, snowshoe: { at: [384, 192, 128, 320], long: 311, deep: 0.055 }, hare: { at: [0, 192, 128, 160], long: 122, deep: 0.24, tell: 0.1 }, hoof: { at: [128, 192, 128, 160], long: 141, deep: 0.4 },
  /** Not a print but a piece of the groove a load leaves as it's dragged (#255), worked out in `groove`. */
  drag: { at: [512, 0, 128, 192], long: 192, deep: 0.065 },
  paw: { at: [256, 192, 128, 160], long: 113, deep: 0.33 }, lope: { at: [0, 352, 128, 160], long: 83, deep: 0.3, tell: 0.16 }, bird: { at: [128, 352, 128, 160], long: 104, deep: 0.3, tell: 0.3 }, scat: { at: [256, 352, 128, 160], long: 133, deep: 0.34 },
} satisfies Record<string, PrintCell>;
/** The snow's own level in that picture; how many dots deep the prints are taken to be, as their slopes are worked out; and how many dots across it is. */
export const PRINT_LEVEL = 189, PRINT_DEEP = 24, PRINT_WIDE = 640;
/** How many of those dots the picture that's sent has; the rest are for what's worked out here. */
const PRINT_SENT = 512;
/**
 * How high the snow lies in a piece of a dragged load's groove, in dots (minus: down), `x` and `y` of the way across and along its cell: a broad smooth trough, scored
 * along by what trailed, with a low soft bank shouldered up on either side. It thins out toward both ends just so that pieces laid half over each other add up to an even one.
 */
export function groove(x: number, y: number): number {
  const u = (x - 0.5) * 2 + 0.03 * Math.sin(y * 12.566 + 1) , w = Math.abs(u), side = u < 0 ? 0.8 : 1, k = Math.min(1, Math.max(0, (0.66 - w) / 0.24)), trough = k * k * (3 - 2 * k);
  const scored = 1 + 0.055 * Math.sin(u * 13 + 0.6) + 0.035 * Math.sin(u * 37 + 2), bank = 0.2 * side * Math.exp(-(((w - 0.74) / 0.085) ** 2));
  return (0.5 - 0.5 * Math.cos(y * 6.283185)) * PRINT_DEEP * (bank - 0.82 * trough * scored);
}
/**
 * What light needs to know of the prints, from their heights. `lie`: which way each place leans (r, g) and how high it is (b).
 * `hide`: how high the snow stands between it and the sky toward the picture's right, left, top and bottom (tangents t, kept as t / (1 + t)).
 */
function pressed() { const im = photo('prints'); return im ? once('prints', () => press(im)) : press(); }
function press(im?: HTMLImageElement) {
  const n = PRINT_WIDE, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const c = cv.getContext('2d', { willReadFrequently: true })!; c.fillStyle = `rgb(${PRINT_LEVEL},${PRINT_LEVEL},${PRINT_LEVEL})`; c.fillRect(0, 0, n, n);
  // Without the picture: a plain dent for each, as long and as broad as it should be.
  if (im) c.drawImage(im, 0, 0, PRINT_SENT, PRINT_SENT); else for (const { at: [x, y, w, h] } of Object.values(PRINTS)) for (let i = 0; i < 12; i++) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.24 - i, h * 0.36 - i, 0, 0, 7); c.fill(); }
  const px = c.getImageData(0, 0, n, n).data, high = Float32Array.from({ length: n * n }, (_, i) => (px[i * 4] / PRINT_LEVEL - 1) * PRINT_DEEP), [gx, gy, gw, gh] = PRINTS.drag.at, lie = new Uint8Array(n * n * 4), hide = new Uint8Array(n * n * 4), far = new Int32Array(n), top = new Float32Array(n);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = (gy + y) * n + gx + x; high[i] = groove((x + 0.5) / gw, (y + 0.5) / gh); px[i * 4] = Math.min(255, PRINT_LEVEL * (1 + high[i] / PRINT_DEEP)); }
  for (const { at: [x0, y0, w, h] } of Object.values(PRINTS)) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = (y0 + y) * n + x0 + x, a = (high[i + 1] - high[i - 1]) / 2, b = (high[i + n] - high[i - n]) / 2, k = 127 / Math.sqrt(1 + a * a + b * b);
      lie[i * 4] = 128 - a * k; lie[i * 4 + 1] = 128 - b * k;
    }
    // Along every row and column from each end, keeping only what still stands on the skyline.
    for (const [lines, m, on, to, from, ch] of [[h, w, n, 1, 0, 1], [h, w, n, -1, w - 1, 0], [w, h, 1, n, 0, 2], [w, h, 1, -n, (h - 1) * n, 3]]) for (let l = 0; l < lines; l++) {
      let k = 0;
      for (let i = 0, at = y0 * n + x0 + l * on + from; i < m; i++, at += to) {
        const p = high[at];
        while (k > 1 && (top[k - 2] - p) * (i - far[k - 1]) >= (top[k - 1] - p) * (i - far[k - 2])) k--;
        const t = k ? Math.max(0, (top[k - 1] - p) / (i - far[k - 1])) : 0;
        hide[at * 4 + ch] = 255 * t / (1 + t) * Math.min(1, i / 22, (m - 1 - i) / 22, l / 22, (lines - 1 - l) / 22); far[k] = i; top[k++] = p; // a rim's own shadow is gone by the picture's edge
      }
    }
  }
  for (let i = 0; i < n * n; i++) { lie[i * 4] ||= 128; lie[i * 4 + 1] ||= 128; lie[i * 4 + 2] = px[i * 4]; lie[i * 4 + 3] = 255; }
  const map = (d: Uint8Array<ArrayBuffer>) => { const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { lie: map(lie), hide: map(hide) };
}

/** The photo of this name, or the painted picture that stands in for it. */
function shot(name: Photo, paint: () => THREE.Texture, color: THREE.ColorSpace = THREE.SRGBColorSpace): THREE.Texture {
  const im = photo(name);
  if (!im) return paint();
  const t = new THREE.Texture(im);
  t.colorSpace = color; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/**
 * A photographed ground with its height in alpha (../art/ground.py). The heights come in a picture of their own, one ground under another: an alpha
 * small enough to send has only seven steps, and a low sun shows every one of them.
 */
function risen(name: 'litter' | 'moss' | 'turf' | 'gravel', row: number): THREE.Texture | null {
  const im = photo(name), high = photo('lumps'); return im && high ? once(name, () => raise(im, high, row)) : null;
}
function raise(im: HTMLImageElement, high: HTMLImageElement, row: number): THREE.Texture {
  const n = im.naturalWidth, m = high.naturalWidth, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const c = cv.getContext('2d', { willReadFrequently: true })!; c.drawImage(high, 0, row * m, m, m, 0, 0, n, n); const up = c.getImageData(0, 0, n, n).data;
  c.drawImage(im, 0, 0); const px = c.getImageData(0, 0, n, n).data; for (let i = 0; i < px.length; i += 4) px[i + 3] = up[i];
  const t = tile(new THREE.DataTexture(new Uint8Array(px.buffer), n, n)); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/**
 * Which way the photographed grounds lean, east (r) and south (g): a layer each for litter, moss, turf and gravel. It's worked out from the same heights, but
 * over a couple of centimetres, so close by the light goes by lumps and locks and not by single needles, which would only flicker. Flat without them.
 */
function leaning(): THREE.DataArrayTexture { const im = photo('lumps'); return im ? once('lean', () => lean(im)) : lean(); }
function lean(im?: HTMLImageElement): THREE.DataArrayTexture {
  const n = im ? FINE : 1, out = new Uint8Array(n * n * 4 * 2).fill(128);
  if (im) {
    const cv = document.createElement('canvas'); cv.width = n; cv.height = n * 4; const c = cv.getContext('2d', { willReadFrequently: true })!; c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, n, n * 4); const px = c.getImageData(0, 0, n, n * 4).data;
    for (let k = 0, i = 0; k < 4; k++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i += 2) {
      const e = (x + 1) % n, w = (x + n - 1) % n, s = (y + 1) % n, o = (y + n - 1) % n, at = (a: number, b: number) => px[((k * n + b) * n + a) * 4];
      out[i] = clamp(128 + (at(e, y) * 2 + at(e, o) + at(e, s) - at(w, y) * 2 - at(w, o) - at(w, s)) * 1.0, 0, 255); out[i + 1] = clamp(128 + (at(x, s) * 2 + at(w, s) + at(e, s) - at(x, o) * 2 - at(w, o) - at(e, o)) * 1.0, 0, 255);
    }
  }
  const t = new THREE.DataArrayTexture(out, n, n, 4); t.format = THREE.RGFormat; t.unpackAlignment = 1; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

let weaves: THREE.Texture | null = null;
/** Four weaves' heights, one a channel, round the middle: coat cloth, trouser and canvas cloth, knit, leather. Plain if the photo didn't come. */
export function fabric(): THREE.Texture {
  return weaves ??= tile(shot('fabric', () => flat(128, 128, 128, 128), THREE.NoColorSpace));
}

/** A square of fallen leaves for the ground (leaves.ts). */
function strewn(): Uint8Array {
  const im = photo('floor'); if (!im) return carpet(FINE);
  return once('strewn', () => { const m = im.naturalWidth, cv = document.createElement('canvas'); cv.width = cv.height = m; const c = cv.getContext('2d', { willReadFrequently: true })!; c.drawImage(im, 0, 0); return carpet(FINE, c.getImageData(0, 0, m, m).data, m); });
}

/** Ground grain: needles, leaf litter and soil in greys round 50%, multiplied over the land's colour. */
const soil = () => once('soil', () => {
  const t = tile(canvas(512, 512, (c, r) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 512, s = 14 + r() * 44, d = r() < 0.5; wrap(512, 512, x, y, (a, b) => { const g = c.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, d ? 'rgba(60,60,60,0.3)' : 'rgba(175,175,175,0.26)'); g.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = g; c.fillRect(a - s, b - s, s * 2, s * 2); }); }
    for (let i = 0; i < 5200; i++) {
      const x = r() * 512, y = r() * 512, a = r() * 7, l = 3 + r() * 9, v = 50 + r() * 170;
      c.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${0.35 + r() * 0.4})`; c.lineWidth = 0.7 + r() * 1.3;
      wrap(512, 512, x, y, (p, q) => { c.beginPath(); c.moveTo(p, q); c.lineTo(p + Math.cos(a) * l, q + Math.sin(a) * l); c.stroke(); });
    }
  }, 23));
  t.colorSpace = THREE.NoColorSpace; return t;
});
/** Ripples: the slopes (r east, g south) and height (b) of waves a wind from the east has raised, of many lengths at once, most of them running before it. */
const ripples = () => once('ripples', () => {
  const t = tile(canvas(256, 256, (c, r) => {
    const n = 256, im = c.createImageData(n, n), sum = new Float32Array(n * n * 3), turn = Array.from({ length: n }, (_, i) => i / n * Math.PI * 2);
    for (let w = 0; w < 84; w++) {
      const k = 3 * 12 ** (w / 84) * (0.9 + r() * 0.2), way = (r() + r() + r() - 1.5) * 1.5, kx = Math.round(k * Math.cos(way)), ky = Math.round(k * Math.sin(way)), p = r() * 7, a = 1 / Math.max(1, Math.hypot(kx, ky)) ** 1.25;
      const cx = turn.map((t) => Math.cos(t * kx)), sx = turn.map((t) => Math.sin(t * kx)), cy = turn.map((t) => Math.cos(t * ky + p)), sy = turn.map((t) => Math.sin(t * ky + p));
      for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 3) { const s = (sx[x] * cy[y] + cx[x] * sy[y]) * a; sum[i] += s * kx; sum[i + 1] += s * ky; sum[i + 2] += (cx[x] * cy[y] - sx[x] * sy[y]) * a; }
    }
    let big = 0, high = 0; for (let i = 0; i < sum.length; i += 3) { big += sum[i] ** 2 + sum[i + 1] ** 2; high += sum[i + 2] ** 2; }
    big = Math.sqrt(big / n / n); high = Math.sqrt(high / n / n);
    for (let i = 0; i < n * n; i++) { im.data[i * 4] = 128 + sum[i * 3] / big * 50; im.data[i * 4 + 1] = 128 + sum[i * 3 + 1] / big * 50; im.data[i * 4 + 2] = 128 + sum[i * 3 + 2] / high * 42; im.data[i * 4 + 3] = 255; }
    c.putImageData(im, 0, 0);
  }, 29));
  t.colorSpace = THREE.NoColorSpace; return t;
});
/** Four puffs in one picture (PUFF in fx.ts): a soft dot, thin wisps, and two billows. Alpha is how thick it is, red how lit. */
const puffs = () => once('puffs', () => {
  const t = canvas(256, 256, (c) => {
    const im = c.createImageData(256, 256), r = rand(71), G = Float32Array.from({ length: 4096 }, r), g = (x: number, y: number) => G[(y & 63) * 64 + (x & 63)];
    const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), s = (f: number) => f * f * (3 - 2 * f), u = s(x - i), v = s(y - j); return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
    const thick = (k: number, x: number, y: number) => {
      const d = Math.hypot(x, y) * 2, o = k * 17 + 3, edge = Math.max(0, 1 - d * d);
      if (k === 1) { const w = noise(x * 3 + o, y * 3) - 0.5, v = 0.6 * noise((x + w * 0.5) * 5 + o, (y + w * 0.3) * 4) + 0.4 * noise((x + w * 0.4) * 11 + o, y * 9); return edge * Math.sqrt(edge) * (0.2 + 0.8 * v); } // breath: a soft cloud coming apart, not strands
      const wx = noise(x * 4 + o, y * 4) - 0.5, wy = noise(x * 4, y * 4 + o) - 0.5; let n = 0, a = 0.5, f = 4.5; for (let q = 0; q < 4; q++) { n += a * Math.abs(noise((x + wx * 0.3) * f + o, (y + wy * 0.3) * f) * 2 - 1); a *= 0.5; f *= 2.1; }
      return Math.pow(edge, 1.2) * clamp(1.1 - 1.15 * n); // rounded heads with sharp folds between them
    };
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const k = (x >> 7) + (y >> 7) * 2, u = ((x & 127) + 0.5) / 128 - 0.5, v = ((y & 127) + 0.5) / 128 - 0.5, i = (y * 256 + x) * 4, d = Math.hypot(u, v) * 2;
      const a = k ? thick(k, u, v) : d < 0.4 ? 0.9 - d * 1.125 : 0.45 * Math.max(0, 1 - (d - 0.4) / 0.6);
      im.data[i] = im.data[i + 1] = im.data[i + 2] = k ? 255 * clamp(0.5 + 1.8 * (a - thick(k, u + 0.02, v - 0.05))) : 255; im.data[i + 3] = 255 * clamp(a);
    }
    c.putImageData(im, 0, 0);
  });
  t.colorSpace = THREE.NoColorSpace; return t;
});

export function makeTextures() {
  const bark = tile(shot('bark', () => canvas(128, 256, (c, r) => {
    c.fillStyle = '#8d7a68'; c.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 420; i++) {
      const x = r() * 128, y = r() * 256, h = 14 + r() * 46, d = r();
      c.strokeStyle = d < 0.6 ? `rgba(52,40,32,${0.25 + r() * 0.4})` : `rgba(196,178,156,${0.15 + r() * 0.3})`;
      c.lineWidth = 1 + r() * 3;
      wrap(128, 256, x, y, (a, b) => { c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + (d - 0.5) * 8, b + h / 2, a + (d - 0.5) * 3, b + h); c.stroke(); });
    }
  }, 3)));
  const birch = tile(shot('birch', () => canvas(128, 256, (c, r) => {
    c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(170,160,145,${r() * 0.25})`; c.fillRect(r() * 128, r() * 256, 10 + r() * 40, 1 + r() * 2); }
    for (let i = 0; i < 26; i++) {
      const x = r() * 128, y = r() * 256, w = 8 + r() * 26;
      c.fillStyle = `rgba(38,32,30,${0.6 + r() * 0.4})`;
      wrap(128, 256, x, y, (a, b) => { c.beginPath(); c.ellipse(a, b, w / 2, 1 + r() * 2.4, 0, 0, 7); c.fill(); });
    }
  }, 5)));
  /** Bark, peeled wood and sawn ends in one picture; TIMBER in kit.ts says where each is. */
  const timber = tile(shot('timber', () => canvas(1024, 512, (c, r) => {
    for (const [x0, base] of [[0, '#796b5e'], [384, '#968066']] as const) {
      c.fillStyle = base; c.fillRect(x0, 0, 384, 512); c.save(); c.beginPath(); c.rect(x0, 0, 384, 512); c.clip();
      for (let i = 0; i < 900; i++) { const x = x0 + r() * 384, y = r() * 512, h = x0 ? 60 + r() * 160 : 14 + r() * 50; c.strokeStyle = r() < 0.6 ? 'rgba(45,34,26,0.3)' : 'rgba(210,190,165,0.22)'; c.lineWidth = 1 + r() * (x0 ? 1 : 3); for (const o of [-512, 0]) { c.beginPath(); c.moveTo(x, y + o); c.lineTo(x + (r() - 0.5) * 4, y + o + h); c.stroke(); } }
      c.restore();
    }
    for (const [y, base] of [[128, '#ba986c'], [384, '#94826c']] as const) { c.fillStyle = '#46382c'; c.fillRect(768, y - 128, 256, 256); c.fillStyle = base; c.beginPath(); c.arc(896, y, 120, 0, 7); c.fill(); c.strokeStyle = 'rgba(70,45,25,0.35)'; for (let k = 6; k < 118; k += 5 + r() * 4) { c.beginPath(); c.arc(896, y, k, 0, 7); c.stroke(); } }
  }, 7)));
  // Ground cover, painted in colour round mid grey with its height in alpha: the land's shader blends the four by height.
  const cover = (seed: number, draw: (c: C, h: C, r: () => number) => void) => {
    const n = 256, mk = () => { const v = document.createElement('canvas'); v.width = v.height = n; return v.getContext('2d', { willReadFrequently: true })!; };
    const c = mk(), h = mk();
    draw(c, h, rand(seed));
    const a = c.getImageData(0, 0, n, n).data, b = h.getImageData(0, 0, n, n).data, out = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n * 4; i += 4) { out[i] = a[i]; out[i + 1] = a[i + 1]; out[i + 2] = a[i + 2]; out[i + 3] = b[i]; }
    const t = tile(new THREE.DataTexture(out, n, n));
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  };
  const fillAll = (x: C, v: string) => { x.fillStyle = v; x.fillRect(0, 0, 256, 256); };
  const soft = (x: C, r: () => number, n: number, lo: number, hi: number, cols: [number, number, number][], alpha: number) => { for (let i = 0; i < n; i++) { const px = r() * 256, py = r() * 256, s = lo + r() * (hi - lo), k = cols[Math.floor(r() * cols.length)]; wrap(256, 256, px, py, (a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, `rgba(${k},${alpha})`); g.addColorStop(1, `rgba(${k},0)`); x.fillStyle = g; x.fillRect(a - s, b - s, s * 2, s * 2); }); } };
  /** Forest floor: needles, fallen leaves, moss and twigs. */
  const litter = risen('litter', 0) ?? cover(101, (c, h, r) => {
    fillAll(c, 'rgb(104,96,84)'); fillAll(h, 'rgb(70,70,70)');
    soft(c, r, 40, 18, 46, [[74, 66, 56], [138, 122, 98]], 0.5); soft(c, r, 16, 14, 34, [[96, 130, 62], [84, 116, 58]], 0.75);
    for (let i = 0; i < 2600; i++) {
      const x = r() * 256, y = r() * 256, a = r() * 7, l = 3 + r() * 6, v = r(), hh = 60 + r() * 100 | 0;
      const k = v < 0.45 ? [150, 118, 78] : v < 0.75 ? [96, 80, 60] : v < 0.9 ? [186, 158, 112] : [102, 124, 70], f = 0.75 + r() * 0.5;
      wrap(256, 256, x, y, (p, q) => { for (const [t, s] of [[c, `rgb(${k.map((n) => n * f | 0)})`], [h, `rgb(${hh},${hh},${hh})`]] as [C, string][]) { t.strokeStyle = s; t.lineWidth = 0.9; t.beginPath(); t.moveTo(p, q); t.lineTo(p + Math.cos(a) * l, q + Math.sin(a) * l); t.stroke(); } });
    }
    for (let i = 0; i < 95; i++) {
      const x = r() * 256, y = r() * 256, a = r() * 7, s = 2.6 + r() * 2.6, k = [[214, 168, 66], [190, 112, 52], [156, 98, 58], [206, 188, 110]][Math.floor(r() * 4)];
      wrap(256, 256, x, y, (p, q) => { for (const [t, st] of [[c, `rgb(${k})`], [h, 'rgb(205,205,205)']] as [C, string][]) { t.save(); t.translate(p, q); t.rotate(a); t.fillStyle = st; t.beginPath(); t.moveTo(0, -s); t.quadraticCurveTo(s * 0.95, -s * 0.1, 0, s); t.quadraticCurveTo(-s * 0.95, -s * 0.1, 0, -s); t.fill(); if (t === c) { t.strokeStyle = 'rgba(60,40,20,0.5)'; t.lineWidth = 0.7; t.beginPath(); t.moveTo(0, -s); t.lineTo(0, s * 1.3); t.stroke(); } t.restore(); } });
    }
    for (let i = 0; i < 12; i++) { const x = r() * 256, y = r() * 256, a = r() * 7, l = 8 + r() * 14; wrap(256, 256, x, y, (p, q) => { for (const [t, s] of [[c, 'rgb(78,62,50)'], [h, 'rgb(230,230,230)']] as [C, string][]) { t.strokeStyle = s; t.lineWidth = 1.3; t.beginPath(); t.moveTo(p, q); t.quadraticCurveTo(p + Math.cos(a + 0.3) * l * 0.5, q + Math.sin(a + 0.3) * l * 0.5, p + Math.cos(a) * l, q + Math.sin(a) * l); t.stroke(); } }); }
  });
  /** The feather moss that carpets the woods between the trees; without its picture, the litter stands in for it. */
  const moss = risen('moss', 1) ?? litter;
  /** Meadow: a mat of short blades, lit at their tips. */
  const turf = risen('turf', 2) ?? cover(103, (c, h, r) => {
    fillAll(c, 'rgb(92,92,76)'); fillAll(h, 'rgb(40,40,40)'); soft(c, r, 30, 16, 44, [[70, 72, 52], [122, 112, 84]], 0.5);
    for (let i = 0; i < 4200; i++) {
      const x = r() * 256, y = r() * 256, a = -1.57 + (r() - 0.5) * 2.4, l = 5 + r() * 9, f = 0.6 + (i / 4200) * 0.75, k = r() < 0.6 ? [128, 130, 92] : [158, 142, 100], hh = 50 + i / 4200 * 190 | 0;
      wrap(256, 256, x, y, (p, q) => { for (const [t, s] of [[c, `rgb(${k.map((n) => n * f | 0)})`], [h, `rgb(${hh},${hh},${hh})`]] as [C, string][]) { t.strokeStyle = s; t.lineWidth = 1.3; t.beginPath(); t.moveTo(p, q); t.quadraticCurveTo(p + Math.cos(a) * l * 0.5, q + Math.sin(a) * l * 0.6, p + Math.cos(a) * l + (r() - 0.5) * 3, q + Math.sin(a) * l); t.stroke(); } });
    }
  });
  /** Bedrock: broad slabs, cracks, and rings of lichen. */
  const stone = tile(shot('stone', () => cover(107, (c, h, r) => {
    fillAll(c, 'rgb(128,127,124)'); fillAll(h, 'rgb(150,150,150)'); soft(c, r, 50, 16, 52, [[104, 104, 104], [156, 152, 144]], 0.5); soft(h, r, 50, 20, 60, [[90, 90, 90], [205, 205, 205]], 0.6);
    for (let i = 0; i < 1500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(80,80,80,0.35)' : 'rgba(190,188,180,0.35)'; c.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r()); }
    for (let i = 0; i < 9; i++) { let x = r() * 256, y = r() * 256, a = r() * 7; for (let k = 0; k < 9; k++) { const nx = x + Math.cos(a) * 14, ny = y + Math.sin(a) * 14; wrap(256, 256, x, y, (p, q) => { for (const [t, s, w] of [[c, 'rgba(50,48,46,0.8)', 1.6], [h, 'rgb(15,15,15)', 3]] as [C, string, number][]) { t.strokeStyle = s; t.lineWidth = w; t.beginPath(); t.moveTo(p, q); t.lineTo(p + nx - x, q + ny - y); t.stroke(); } }); x = nx; y = ny; a += (r() - 0.5) * 0.9; } }
    for (let i = 0; i < 30; i++) { const x = r() * 256, y = r() * 256, s = 3 + r() * 9, k = r() < 0.6 ? '168,180,140' : r() < 0.6 ? '196,186,150' : '190,130,60'; wrap(256, 256, x, y, (p, q) => { for (let j = 0; j < 16; j++) { c.fillStyle = `rgba(${k},0.4)`; c.beginPath(); c.arc(p + Math.cos(j * 2.4) * s * (j / 16), q + Math.sin(j * 2.4) * s * (j / 16), 1.5 + s * 0.16, 0, 7); c.fill(); } }); }
  }), THREE.NoColorSpace));
  /** How open rock lies: slabs, ledges and growth (see art/bake.py). Without its picture, plain level rock. */
  const bedrock = tile(shot('bedrock', () => flat(153, 153, 153, 255), THREE.NoColorSpace));
  /** Shore: sand and gravel with a few bigger pebbles. */
  const gravel = risen('gravel', 3) ?? tile(shot('gravel', () => cover(109, (c, h, r) => {
    fillAll(c, 'rgb(130,124,112)'); fillAll(h, 'rgb(50,50,50)'); soft(c, r, 40, 14, 40, [[112, 106, 94], [150, 142, 126]], 0.5);
    for (let i = 0; i < 3000; i++) { const v = 90 + r() * 90 | 0; c.fillStyle = `rgba(${v},${v * 0.96 | 0},${v * 0.86 | 0},0.6)`; c.fillRect(r() * 256, r() * 256, 1.4, 1.4); }
    for (let i = 0; i < 230; i++) {
      const x = r() * 256, y = r() * 256, s = 1.6 + r() * r() * 8, a = r() * 7, v = 86 + r() * 90, w = r() * 16;
      wrap(256, 256, x, y, (p, q) => { c.fillStyle = 'rgba(40,36,30,0.45)'; c.beginPath(); c.ellipse(p + 0.8, q + 1, s * 1.08, s * 0.8, a, 0, 7); c.fill(); for (const [t, s1, s2] of [[c, `rgb(${v + w | 0},${v + 3 | 0},${v - w | 0})`, `rgb(${v * 1.25 | 0},${v * 1.22 | 0},${v * 1.15 | 0})`], [h, 'rgb(150,150,150)', 'rgb(250,250,250)']] as [C, string, string][]) { const g = t.createRadialGradient(p - s * 0.3, q - s * 0.3, 0, p, q, s); g.addColorStop(0, s2); g.addColorStop(1, s1); t.fillStyle = g; t.beginPath(); t.ellipse(p, q, s, s * 0.76, a, 0, 7); t.fill(); } });
    }
  }), THREE.NoColorSpace));
  // A dead fern frond, and a low leafy plant, for the forest floor.
  const fern = shot('fern', () => canvas(256, 256, (c, r) => {
    for (const [x0, lean] of [[128, 0], [110, -0.5], [146, 0.5]]) { let x = x0, y = 254, a = -Math.PI / 2 + lean * 0.5; for (let i = 0; i < 40; i++) { const nx = x + Math.cos(a) * 6, ny = y + Math.sin(a) * 6; c.strokeStyle = '#6d5636'; c.lineWidth = 2.6 - i * 0.05; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); const l = 34 * Math.sin((i + 3) / 44 * Math.PI) * (1 - i / 60); if (i > 3) for (const s of [-1, 1]) { const b = a + s * 1.15, v = 150 + r() * 90; c.fillStyle = `rgb(${v | 0},${v * 0.96 | 0},${v * 0.8 | 0})`; c.beginPath(); c.moveTo(nx, ny); c.quadraticCurveTo(nx + Math.cos(b - 0.2) * l * 0.6, ny + Math.sin(b - 0.2) * l * 0.6, nx + Math.cos(b) * l, ny + Math.sin(b) * l); c.quadraticCurveTo(nx + Math.cos(b + 0.35) * l * 0.5, ny + Math.sin(b + 0.35) * l * 0.5, nx, ny); c.fill(); } x = nx; y = ny; a += lean * 0.035; } }
  }, 113));
  // A spruce bough seen from above: a stem with needled side shoots, stem at the bottom edge.
  const bough = shot('bough', () => canvas(256, 256, (c, r) => {
    c.lineCap = 'round';
    // Layer on layer, dark and wide below, light and fine on top, tips palest: a bough has depth.
    const spray = (x: number, y: number, a: number, len: number, layer: number) => {
      let px = x, py = y, b = a; const n = Math.max(4, Math.round(len / 5));
      c.strokeStyle = '#54412f'; c.lineWidth = 1.8;
      for (let i = 0; i < n; i++) {
        const nx = px + Math.cos(b) * len / n, ny = py + Math.sin(b) * len / n, t = i / n;
        if (!layer) { c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke(); }
        for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
          const na = b + s * (0.45 + r() * 0.6), l = (4.5 + r() * 4.5) * (1 - 0.3 * t), v = (layer ? 46 : 20) + t * 30 + r() * 26, q = r();
          c.strokeStyle = `rgb(${v * 1.16 + 12 | 0},${v * 1.34 + 24 | 0},${v * 0.74 + 12 | 0})`; c.lineWidth = layer ? 1.45 : 2.1; // #139: needles in soft sprays, not thin wires
          const ox = px + (nx - px) * q, oy = py + (ny - py) * q;
          c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(na) * l, oy + Math.sin(na) * l); c.stroke();
        }
        px = nx; py = ny; b += (r() - 0.5) * 0.12 - Math.sign(Math.cos(a)) * 0.02;
      }
    };
    for (const layer of [0, 1]) {
      const q = rand(77);
      for (let i = 0; i < 12; i++) {
        const y = 244 - i * 19, len = 118 * Math.sin((1 - i / 12.6) * Math.PI * 0.6 + 0.32);
        for (const s of [-1, 1]) spray(128, y + q() * 8, -Math.PI / 2 + s * (0.98 - i * 0.035 + (q() - 0.5) * 0.24), len * (0.72 + q() * 0.4), layer);
      }
      spray(128, 254, -Math.PI / 2, 232, layer);
    }
  }, 7));
  // Birch leaves: an open spray of small leaves on fine twigs, ragged at its edges.
  const leaves = shot('leaves', () => canvas(256, 256, (c, r) => {
    const at: [number, number][] = [];
    const grow = (x: number, y: number, a: number, len: number, n: number) => { const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len; c.strokeStyle = 'rgb(120,104,88)'; c.lineWidth = 0.6 + n * 0.5; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke(); for (let k = 0; k < 5; k++) at.push([x + (ex - x) * r() + (r() - 0.5) * 22, y + (ey - y) * r() + (r() - 0.5) * 22]); if (n) for (let i = 0; i < 3; i++) grow(x + (ex - x) * (0.5 + i * 0.25), y + (ey - y) * (0.5 + i * 0.25), a + (r() - 0.5) * 2.1, len * 0.68, n - 1); };
    grow(118, 236, -1.5, 62, 3); grow(140, 236, -1.2, 56, 3); grow(120, 236, -2.1, 52, 2);
    for (const [x, y] of at) {
      if (x < 10 || x > 246 || y < 10 || y > 246) continue;
      const v = 140 + r() * 115, s = 5 + r() * 5.5; c.fillStyle = `rgb(${v | 0},${v | 0},${v * 0.96 | 0})`;
      c.save(); c.translate(x, y); c.rotate((r() - 0.5) * 2.4); c.beginPath(); c.moveTo(0, -s * 0.8); c.quadraticCurveTo(s * 1.05, s * 0.1, 0, s * 1.15); c.quadraticCurveTo(-s * 1.05, s * 0.1, 0, -s * 0.8); c.fill(); c.restore();
    }
  }, 11));
  // Bare twigs for birches in winter and bushes.
  const twigs = canvas(256, 256, (c, r) => {
    c.lineCap = 'round';
    const grow = (x: number, y: number, a: number, len: number, w: number, n: number) => {
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      c.strokeStyle = '#5b4a42'; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
      if (n > 0) for (let i = 0; i < 3; i++) grow(x + (ex - x) * (0.4 + i * 0.3), y + (ey - y) * (0.4 + i * 0.3), a + (r() - 0.5) * 1.7, len * (0.5 + r() * 0.2), w * 0.62, n - 1);
    };
    for (let i = 0; i < 4; i++) grow(128, 252, -Math.PI / 2 + (i - 1.5) * 0.42, 100, 5, 3);
  }, 13);
  // Dry grass and sedge: blades from the bottom edge.
  const grass = shot('grass', () => canvas(256, 256, (c, r) => {
    // A tuft: rooted close together, tips fanned out, darker at the foot so it grows out of the ground.
    for (let i = 0; i < 54; i++) {
      const k = r() - 0.5, x = 128 + k * 130, h = (90 + r() * 155) * (1 - Math.abs(k) * 0.7), b = k * 90 + (r() - 0.5) * 50, l = 130 + r() * 125, f = c.createLinearGradient(0, 256, 0, 256 - h);
      f.addColorStop(0, `rgb(${l * 0.7 | 0},${l * 0.7 | 0},${l * 0.6 | 0})`); f.addColorStop(0.6, `rgb(${l | 0},${l | 0},${l * 0.95 | 0})`);
      c.fillStyle = f;
      c.beginPath(); c.moveTo(x - 3, 256); c.quadraticCurveTo(x + b * 0.2, 256 - h * 0.6, x + b, 256 - h); c.quadraticCurveTo(x + b * 0.2 + 4, 256 - h * 0.6, x + 3, 256); c.fill();
    }
  }, 17));
  const cattail = canvas(256, 512, (c, r) => {
    // Strap leaves, dark at the foot and dry at the tip, then the stalks with their seed heads, lit from one side.
    for (let i = 0; i < 20; i++) {
      const x = 40 + r() * 176, b = (r() - 0.5) * 120, h = 280 + r() * 190, w = 3 + r() * 3, k = r() < 0.5 ? [112, 122, 66] : [168, 146, 92], f = c.createLinearGradient(0, 512, 0, 512 - h);
      f.addColorStop(0, `rgb(${k.map((v) => v * 0.6 | 0)})`); f.addColorStop(0.55, `rgb(${k})`); f.addColorStop(1, 'rgb(186,164,112)');
      c.fillStyle = f; c.beginPath(); c.moveTo(x - w, 512); c.quadraticCurveTo(x - w * 0.8, 512 - h * 0.6, x + b, 512 - h); c.quadraticCurveTo(x + w * 1.4, 512 - h * 0.55, x + w, 512); c.fill();
    }
    for (let i = 0; i < 4; i++) {
      const x = 56 + i * 46 + r() * 18, h = 370 + r() * 110, y = 512 - h, w = 7 + r() * 2;
      c.fillStyle = '#93844e'; c.fillRect(x - 2.5, y - 26, 5, h + 26);
      const f = c.createLinearGradient(x - w, 0, x + w, 0); f.addColorStop(0, '#3d2412'); f.addColorStop(0.35, '#7a4c28'); f.addColorStop(1, '#3a2110');
      c.fillStyle = f; c.beginPath(); c.roundRect(x - w, y, w * 2, 74, w); c.fill();
    }
  }, 19);
  // Fractures (r) and bubbles (g) in the ice. Without the picture: plain.
  const ice = tile(shot('ice', () => flat(0, 0, 0, 255), THREE.NoColorSpace));
  // The scans' picture: null if it didn't come, and then the shapes made in code are drawn instead.
  const scans = photo('scans') ? shot('scans', () => bark) : null;
  // The flames' film holds one number a place, so it takes a quarter of the room on the graphics card. Without it they're worked out as they're drawn (fx.ts).
  const flame = photo('flame') ? shot('flame', () => new THREE.Texture(), THREE.NoColorSpace) : null;
  if (flame) { flame.format = THREE.RedFormat; flame.anisotropy = 1; }
  // Smoke's film likewise (Smoke in fx.ts). Without it: streaks of plain noise, finer in the young smoke.
  const smoke = shot('smoke', () => canvas(512, 256, (c) => {
    const im = c.createImageData(512, 256), r = rand(83), G = Float32Array.from({ length: 4096 }, r), at = (i: number, j: number) => G[(j & 63) * 64 + (i & 63)], f = (v: number) => v * v * (3 - 2 * v);
    const n = (x: number, y: number, turn: number) => { const i = Math.floor(x), j = Math.floor(y), u = f(x - i), v = f(y - j), a = j % turn, b = (j + 1) % turn; return (at(i, a) * (1 - u) + at(i + 1, a) * u) * (1 - v) + (at(i, b) * (1 - u) + at(i + 1, b) * u) * v; };
    for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) { const u = ((x & 63) + 0.5) / 32 - 1, k = x >> 6, w = n(k * 9 + u * 1.5, y / 32, 8) - 0.5, v = 0.6 * n(k * 9 + (u + w) * 2.5, y / 16, 16) + 0.4 * n(k * 9 + (u + w) * 6, y / 8, 32); const i = (y * 512 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * clamp(v * 1.5 * Math.max(0, 1 - (u + w * 0.6) ** 2)); im.data[i + 3] = 255; }
    c.putImageData(im, 0, 0);
  }), THREE.NoColorSpace);
  smoke.colorSpace = THREE.NoColorSpace; smoke.format = THREE.RedFormat; smoke.anisotropy = 1; smoke.wrapT = THREE.RepeatWrapping; // a painted one is numbers too, not colours
  // Boughs on a roof, and the strip of tips for its edges; without them the forest floor's picture and a bough's do.
  const thatch = photo('thatch') ? tile(shot('thatch', () => new THREE.Texture())) : null, thatchN = photo('thatch_n') ? tile(shot('thatch_n', () => new THREE.Texture(), THREE.NoColorSpace)) : null, eaves = shot('eaves', () => bough.clone());
  eaves.wrapS = THREE.RepeatWrapping;
  return { scans, flame, smoke, thatch, thatchN, eaves, litter, moss, turf, lean: leaning(), strewn: strewn(), stone, bedrock, gravel, fern, bark, birch, timber, timberN: photo('timber_n') ? tile(shot('timber_n', () => new THREE.Texture(), THREE.NoColorSpace)) : null, bough, leaves, twigs, grass, cattail, ground: soil(), ripple: ripples(), ice, snow: snowed(), puff: puffs(), prints: pressed() };
}
export type Textures = ReturnType<typeof makeTextures>;
/** Frees a run's textures. All are made afresh each run but for `once`'s and `fabric`: those, and the photos behind the rest, are kept, but let go of by the graphics card. */
export function freeTextures({ prints, strewn: _, ...rest }: Textures) { for (const t of [...Object.values(rest), ...Object.values(prints), weaves]) t?.dispose(); }
