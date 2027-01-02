/**
 * What the open land is covered with from a few strides off to the far hills: bleached grass, dark mats of crowberry, grey lichen on the dry rises, dwarf birch gone
 * rusty, and gold sedge and willow in the wet hollows. Where each grows is worked out once from the lie of the land (`Heath`), past the map's edge too, and read both by the
 * ground's shader (HEATH_GROUND, land.ts) and by what stands on it. Close by, the ground's own pictures show the plants one by one; further off than they can be told
 * apart the shader paints them as they're seen from there: from the side, tuft before tuft, each with a light top and the dark between.
 */
import * as THREE from 'three';
import { Noise } from '../../src/game/art/noise';
import { S, clamp, ease, rand } from './kit';

/** How far past the map's edge it goes (tiles), and how many spots a side it's worked out for. */
const OUT = 62, N = 256;
/** How many dots a side the picture has that they're laid into: a fallen leaf under your feet must have an edge. */
export const FINE = 512;
export interface Growth { crow: number; scrub: number; lichen: number; wet: number }

export class Heath {
  /** Two layers, one after the other: crowberry and scrub, lichen and wet. A half is the edge of a patch. */
  readonly data = new Uint8Array(N * N * 4);
  readonly x0 = -OUT; readonly wide: number; readonly high: number;
  /** `bit`: it's made a bit at a time, by whoever goes through `grow()`. */
  constructor(w: number, h: number, private up: (x: number, y: number) => number, private seed: number, bit = false) { this.wide = w + 2 * OUT; this.high = h + 2 * OUT; if (!bit) for (const _ of this.grow()); }
  *grow(): Generator<void, void, void> {
    const { up } = this, n = new Noise(this.seed ^ 0x4ea7), H = new Float32Array(N * N), B = this.data;
    for (let j = 0, i = 0; j < N; j++) { if (j % 8 === 7) yield; for (let k = 0; k < N; k++, i++) H[i] = up((k + 0.5) / N * this.wide - OUT, (j + 0.5) / N * this.high - OUT); }
    yield;
    const wide = smooth(H, 5), near = smooth(H, 2), put = (i: number, v: number) => { B[i] = clamp(v, 0, 1) * 255; };
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
      if (!k && j % 32 === 31) yield;
      const x = (k + 0.5) / N * this.wide - OUT, y = (j + 0.5) / N * this.high - OUT, rise = (H[i] - wide[i]) * 0.9 + (H[i] - near[i]) * 1.2; // metres over what's round it
      const dry = ease(-0.1, 0.7, rise), damp = ease(0.05, -0.6, rise), two = (f: number, s: number) => n.at(x * f + s, y * f + s * 0.7) * 0.65 + n.at(x * f * 2.7 + s, y * f * 2.7 - s) * 0.35;
      put(i * 2, 0.5 + (two(0.10, 11) - 0.53) * 1.7 + 0.10 * dry - 0.25 * damp);
      put(i * 2 + 1, 0.5 + (two(0.075, 57) - 0.55) * 1.9 - 0.10 * dry);
      put(N * N * 2 + i * 2, 0.5 + (two(0.16, 93) - 0.72) * 1.9 + 0.20 * dry - 0.3 * damp);
      put(N * N * 2 + i * 2 + 1, 0.5 + (two(0.06, 131) - 0.62) * 1.7 + 0.62 * damp - 0.2 * dry);
    }
  }
  /** How much of each grows at a point in tiles, 0..1. */
  at(x: number, y: number): Growth {
    const a = clamp((x + OUT) / this.wide * N - 0.5, 0, N - 1.001), b = clamp((y + OUT) / this.high * N - 0.5, 0, N - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, d = this.data;
    const get = (o: number) => { const k = o + (j * N + i) * 2, m = k + N * 2; return ease(0.4, 0.6, ((d[k] * (1 - u) + d[k + 2] * u) * (1 - v) + (d[m] * (1 - u) + d[m + 2] * u) * v) / 255); };
    return { crow: get(0), scrub: get(1), lichen: get(N * N * 2), wet: get(N * N * 2 + 1) };
  }
}

/** The mean of what's within `r` spots. */
function smooth(a: Float32Array, r: number): Float32Array {
  let from = a; for (const step of [1, N]) { const to = new Float32Array(N * N);
    for (let l = 0; l < N; l++) { const o = step === 1 ? l * N : l; let sum = 0; for (let k = -r; k <= r; k++) sum += from[o + clamp(k, 0, N - 1) * step]; for (let k = 0; k < N; k++) { to[o + k * step] = sum / (2 * r + 1); sum += from[o + Math.min(N - 1, k + r + 1) * step] - from[o + Math.max(0, k - r) * step]; } }
    from = to; }
  return from;
}

/** Low growth seen from the side, five metres of it: how light it is (r), and what's leaf and seed head rather than blade (g). Further off is higher up in it. */
function tufts(): Uint8Array {
  const out = new Uint8Array(N * N * 2).fill(70), r = rand(41); for (let i = 1; i < out.length; i += 2) out[i] = 0;
  const dot = (x: number, y: number, v: number, g: number) => { const i = (((y | 0) % N + N) % N * N + ((x | 0) % N + N) % N) * 2; out[i] = v; out[i + 1] = g; };
  for (let k = 0; k < 900; k++) { // from the back to the front, so that each hides the foot of the one behind
    const x = r() * N, y = N - k / 900 * N, big = 7 + 15 * r() * r(), lot = 0.72 + 0.56 * r(), leafy = r() < 0.4, blades = (leafy ? 46 : 30) * big / 12;
    for (let b = 0; b < blades; b++) {
      const lean = (r() - 0.5) * 1.5, len = big * (0.55 + 0.6 * r()) * (1 - 0.35 * Math.abs(lean)), from = x + (r() - 0.5) * big * 0.9, shade = 0.75 + 0.5 * r();
      if (leafy) { const t = Math.sqrt(r()), a = from + lean * len * t, c = y + len * t, v = clamp((46 + 130 * t) * lot * shade, 0, 255); dot(a, c, v, 255); dot(a + 1, c, v, 255); if (r() < 0.5) dot(a, c + 1, v, 255); }
      else for (let t = 0; t < len; t++) { const u = t / len; dot(from + lean * len * u * (0.4 + 0.6 * u), y + t, clamp((38 + 165 * u) * lot * shade, 0, 255), u > 0.85 ? 160 : 0); }
    }
  }
  let sum = 0; for (let i = 0; i < out.length; i += 2) sum += out[i]; const k = 128 / (sum / (N * N)); for (let i = 0; i < out.length; i += 2) out[i] = Math.min(255, out[i] * k);
  return out;
}

/** The ground's picture of which way it leans (paint.ts), with these laid on top of its four: no more pictures may be read there, but one may have more layers. `leaves`: a square of fallen leaves and how thick they lie (leaves.ts). */
export function heathed(lean: THREE.DataArrayTexture | undefined, heath: Heath, leaves?: { carpet: Uint8Array; lie: Uint8Array }): THREE.DataArrayTexture {
  const was = lean?.image as { data: Uint8Array; width: number } | undefined, one = FINE * FINE * 2, out = new Uint8Array(one * 9).fill(128);
  // (Whatever is known more coarsely is drawn larger, each dot between those it came from, over the edges too.)
  const lay = (layer: number, from: Uint8Array, each: number, chans = 2) => { const q = FINE / N;
    for (let y = 0, o = layer * one; y < FINE; y++) { const v = (y + 0.5) / q - 0.5, b = Math.floor(v), g = v - b, r0 = ((b + N) % N) * N, r1 = ((b + 1) % N) * N;
      for (let x = 0; x < FINE; x++, o += 2) { const u = (x + 0.5) / q - 0.5, a = Math.floor(u), f = u - a, c0 = (a + N) % N, c1 = (a + 1) % N; for (let c = 0; c < chans; c++) { const top = from[(r0 + c0) * each + c] * (1 - f) + from[(r0 + c1) * each + c] * f; out[o + c] = top + (from[(r1 + c0) * each + c] * (1 - f) + from[(r1 + c1) * each + c] * f - top) * g + 0.5; } } } };
  if (was?.width === FINE) out.set(was.data); lay(4, heath.data.subarray(0, N * N * 2), 2); lay(5, heath.data.subarray(N * N * 2), 2); lay(6, tufts(), 2);
  out.fill(0, one * 8); if (leaves?.carpet.length === one) { out.set(leaves.carpet, one * 7); lay(8, leaves.lie, 1, 1); }
  const t = new THREE.DataArrayTexture(out, FINE, FINE, 9); t.format = THREE.RGFormat; t.unpackAlignment = 1; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Goes with `uniform vec4 uHeath`: where the map of it begins (metres) and how big it is; and `uniform float uLate`: 0 early autumn, 1 when the leaves are down. */
export const HEATH_GROUND = `
  // The tufts as they stand before you: \`k\` is which of sixteen ways you're looking, \`size\` how many metres of them the picture holds.
  vec2 tuftAt(float k, float size, vec3 ax, vec3 ay) {
    float a = k * 0.392699; vec2 d = vec2(cos(a), sin(a)), e = vec2(-d.y, d.x);
    float rise = dot(vWN.xz, d) < 0.0 ? 1.0 : 0.0; // (a slope that faces you shows them row over row; one that falls away from you doesn't)
    #define UP(v) vec2(dot(v.xz, e), dot(v.xz, d) * 0.22 + v.y * rise) / size
    if (uSheen < 0.5) return textureLod(uLean, vec3(UP(vWP) + k * 0.37, 6.0), log2(max(length(ax) + length(ay), 0.001) * 180.0 / size)).rg; // (cheaper)
    return textureGrad(uLean, vec3(UP(vWP) + k * 0.37, 6.0), UP(ax), UP(ay)).rg;
  }
  vec2 tuftsAt(float dist) {
    vec2 to = vWP.xz - uEye.xz; float way = atan(to.y, to.x) * 2.546479, k = floor(way), f = smoothstep(0.3, 0.7, way - k), wide = smoothstep(38.0, 90.0, dist); vec3 ax = dFdx(vWP), ay = dFdy(vWP); vec2 t = vec2(0.0);
    if (uSheen < 0.5) { f = step(0.5, f); wide = step(0.5, wide); }
    if (wide < 0.99) { if (f < 0.99) t += tuftAt(k, 5.0, ax, ay) * (1.0 - f) * (1.0 - wide); if (f > 0.01) t += tuftAt(k + 1.0, 5.0, ax, ay) * f * (1.0 - wide); }
    if (wide > 0.01) { if (f < 0.99) t += tuftAt(k, 16.0, ax, ay) * (1.0 - f) * wide; if (f > 0.01) t += tuftAt(k + 1.0, 16.0, ax, ay) * f * wide; }
    return t;
  }`;
