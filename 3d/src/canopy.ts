/**
 * How much of the sky a place sees through the crowns of the wood it stands in. Under close spruces that's a quarter of what a lake shore sees, and it's why a wood is deep and a clearing
 * bright whatever the sun does. The creases' shade (frame.ts) can't know it: that goes by what's on the screen, and no further than a stride.
 * Every tree takes its share of the sky over the ground round it, by how wide it stands there and how steep (a crown overhead takes most, one far off next to nothing). It's summed on a map of
 * the ground, a metre to a dot, whenever trees change; and each corner of everything that's drawn looks up how deep it stands, and how high it is between the crowns: a treetop sees all of the sky.
 */
import * as THREE from 'three';

/** Metres to a dot of the map. */
const DOT = 1;
/** How high the crowns reach over the ground: above that there's all of the sky (metres). */
export const CROWNS = 9;
/** What comes back from leaves and ground of the light that they keep off; and from snow. */
export const GIVEN = 0.3, GIVEN_SNOW = 0.66;
/** `map`: how thick the wood is overhead (r, as a power of e) and how high the ground lies there (g, metres). `k`: dots to a metre over the map's width, how much it counts for (none in a room), and what's given back (GIVEN). */
export const CANOPY = { map: { value: null as THREE.DataTexture | null }, k: { value: new THREE.Vector4(1, 1, 0, GIVEN) } };

export interface Crown { x: number; z: number; /** Its height and half its width (metres). */ h: number; r: number; /** How much of the light that meets it goes no further, 0..1. */ thick: number }

/** What a crown takes of the sky over a spot on the ground `d` metres from its stem, before others are reckoned in: what it covers of the half-dome, the more the steeper it stands. */
export function taken(c: { h: number; r: number; thick: number }, d: number) {
  const up = c.h * 0.5, D2 = d * d + up * up, face = c.r * c.h * 0.9 * (up / Math.sqrt(D2)) ** 0.5; // (seen from the side it's a tall triangle; from below, round)
  return Math.min(1.1, c.thick * face * up / (Math.PI * D2 * Math.sqrt(D2)) * up * 0.5 + (d < c.r ? c.thick * 0.5 * (1 - d / c.r) : 0));
}
/** How far from a crown it's still reckoned with (metres). */
const FAR = 12;

/** What a map was made of, for the next time: how thick each dot is, and every crown by its numbers. */
const kept = new WeakMap<THREE.DataTexture, { sum: Float32Array; was: Map<number, Crown> }>();
/** More crowns than this come or gone (a fall of leaves), and it's all reckoned again. */
const FEW = 200;
/** The map for a country `w` by `h` metres. `ground`: its height at a place in metres. `old`: the last one, which is put right where crowns have come or gone; with none of either it's left as it is. */
export function canopyMap(w: number, h: number, crowns: Iterable<Crown>, ground: (x: number, z: number) => number, old: THREE.DataTexture | null = null): THREE.DataTexture {
  const W = Math.round(w / DOT), H = Math.round(h / DOT), same = old && old.image.width === W && old.image.height === H, had = same ? kept.get(old) : undefined, now = new Map<number, Crown>();
  for (const c of crowns) now.set((Math.round(c.x * 64) * 65536 + Math.round(c.z * 64)) * 131072 + Math.round(c.h * 32) * 128 + Math.round(c.thick * 100), c); // (its place, height and thickness in one number: how wide it is goes by its height)
  const come: Crown[] = [], gone: Crown[] = []; if (had) { for (const [k, c] of now) if (!had.was.has(k)) come.push(c); for (const [k, c] of had.was) if (!now.has(k)) gone.push(c); if (!come.length && !gone.length) return old!; }
  const part = had && come.length + gone.length <= FEW, sum = part ? had.sum : new Float32Array(W * H), D = part ? old!.image.data as unknown as Uint16Array : null;
  // (What each size of crown takes is worked out once, by the square of how far off a dot lies, in eighths of a metre squared.)
  const sizes = new Map<number, Float32Array>(), N = FAR * FAR * 8;
  for (const [all, by] of [[part ? come : [...now.values()], 1], [part ? gone : [], -1]] as const) for (const c of all) {
    const h = Math.round(c.h * 2), r = Math.round(c.r * 8), key = (h * 64 + r) * 128 + Math.round(c.thick * 100); let t = sizes.get(key);
    if (!t) { t = new Float32Array(N); const like = { h: h / 2, r: r / 8, thick: c.thick }; for (let i = 0; i < N; i++) t[i] = taken(like, Math.sqrt((i + 0.5) / 8)); sizes.set(key, t); }
    const x0 = Math.max(0, Math.floor((c.x - FAR) / DOT)), x1 = Math.min(W - 1, Math.floor((c.x + FAR) / DOT)), z0 = Math.max(0, Math.floor((c.z - FAR) / DOT)), z1 = Math.min(H - 1, Math.floor((c.z + FAR) / DOT));
    for (let j = z0; j <= z1; j++) for (let i = x0, dz = (j + 0.5) * DOT - c.z; i <= x1; i++) { const dx = (i + 0.5) * DOT - c.x, q = (dx * dx + dz * dz) * 8 | 0; if (q >= N) continue; const k = j * W + i; if (!part) sum[k] += t[q]; else if (i && j && i < W - 1 && j < H - 1) { sum[k] += by * t[q]; D![k * 2] = THREE.DataUtils.toHalfFloat(Math.max(0, Math.min(4, sum[k]))); } }
  }
  if (part) { had.was = now; old!.needsUpdate = true; return old!; } // (what the wood is on the whole, past its edge, is no other for a few trees)
  // Past its edge the wood goes on, no thicker or thinner than elsewhere: the outermost dots, which reach on for ever, are what it is on the whole.
  let all = 0, n = 0; for (const s of sum) if (s > 0.05) { all += s; n++; }
  for (let i = 0; i < W; i++) sum[i] = sum[(H - 1) * W + i] = all / (n || 1); for (let j = 0; j < H; j++) sum[j * W] = sum[j * W + W - 1] = all / (n || 1);
  const to = THREE.DataUtils.toHalfFloat, d = same ? old.image.data as unknown as Uint16Array : new Uint16Array(W * H * 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; d[k * 2] = to(Math.min(4, sum[k])); if (!same) d[k * 2 + 1] = to(ground((i + 0.5) * DOT, (j + 0.5) * DOT)); }
  const t = same ? old : new THREE.DataTexture(d, W, H, THREE.RGFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; kept.set(t, { sum, was: now }); return t;
}

/** The same for one place on the ground (metres), for the eye that gets used to it: 1 in the open. */
export function overheadAt(x: number, z: number): number {
  const t = CANOPY.map.value, k = CANOPY.k.value; if (!t || k.z <= 0) return 1; const { width: W, height: H, data } = t.image as { width: number; height: number; data: Uint16Array };
  const i = Math.max(0, Math.min(W - 1, Math.floor(x * k.x * W))), j = Math.max(0, Math.min(H - 1, Math.floor(z * k.y * H))), sees = Math.exp(-THREE.DataUtils.fromHalfFloat(data[(j * W + i) * 2]) * k.z); return sees + (1 - sees) * k.w;
}

/** For a vertex shader that has `vWP`: what share of the sky's light gets there, 0..1. */
export const OVERHEAD = `uniform highp sampler2D uCanopy; uniform vec4 uCanopyK;
  float overhead(vec3 at) { if (uCanopyK.z <= 0.0) return 1.0; vec2 c = textureLod(uCanopy, at.xz * uCanopyK.xy, 0.0).rg; float sees = exp(-c.r * uCanopyK.z * (1.0 - smoothstep(0.0, 1.0, (at.y - c.g) / ${CROWNS.toFixed(1)}))); return sees + (1.0 - sees) * uCanopyK.w; }`;
