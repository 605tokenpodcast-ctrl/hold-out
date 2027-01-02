/**
 * What's pulled over you as you lie down: one sheet, heaped over your shins, its edge taken by both hands and drawn up to your chin. It was worked out once by Blender's cloth,
 * with the hands and legs as they go in the game (../art/blender/bedding/4_drawn.py), and is kept as a net for each of `MOMENTS`, `ALONG` rows of `ACROSS`, its foot first.
 */
import * as THREE from 'three';
import { bedNet, gearReady } from './gear';
import { ease } from './kit';

const ACROSS = 17, ALONG = 31, N = ACROSS * ALONG, MOMENTS = [1.3, 1.44, 1.56, 1.68, 1.8, 1.92, 2.04, 2.18, 2.34, 2.5, 3];
/** What it's of: where that is on the bedding's picture (along it from the foot up, and across, 0..1), how thick it is, and how high it's quilted, in rows of `TUBE` (metres). */
const KINDS = { wool: { along: [0.004, 0.5], across: [0.504, 0.9], thick: 0.007, quilt: 0 }, quilt: { along: [0.998, 0.232], across: [0.004, 0.385], thick: 0.03, quilt: 0.028 }, fur: { along: [0.53, 0.993], across: [0.829, 0.993], thick: 0.016, quilt: 0 } } as const, TUBE = 3;
export type Cover = keyof typeof KINDS;

/** One of them, heaped up: its upper side, then its under side. */
export function spread(kind: Cover): THREE.BufferGeometry {
  const K = KINDS[kind], g = new THREE.BufferGeometry(), uv = new Float32Array(N * 4), col = new Float32Array(N * 6).fill(1), at: number[] = [];
  for (let s = 0; s < 2; s++) for (let j = 0; j < ALONG; j++) for (let i = 0; i < ACROSS; i++) { const n = s * N + j * ACROSS + i; uv[n * 2] = K.along[0] + (K.along[1] - K.along[0]) * j / (ALONG - 1); uv[n * 2 + 1] = K.across[0] + (K.across[1] - K.across[0]) * i / (ACROSS - 1); if (s) col.fill(0.6, n * 3, n * 3 + 3); }
  for (let j = 0; j < ALONG - 1; j++) for (let i = 0; i < ACROSS - 1; i++) { const a = j * ACROSS + i, b = a + 1, c = a + ACROSS, d = c + 1; at.push(a, c, d, a, d, b, N + a, N + d, N + c, N + a, N + b, N + d); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(at);
  draw(g, kind, MOMENTS[0]); return g;
}

const mid = new Float32Array(N * 3), up = new Float32Array(N * 3);
/** Lays one as it is `t` seconds into lying down; from then on it goes up and down with your breath. */
export function draw(g: THREE.BufferGeometry, kind: Cover, t: number) {
  if (!gearReady()) return;
  const net = bedNet(), K = KINDS[kind], P = g.attributes.position.array as Float32Array, O = g.attributes.normal.array as Float32Array;
  let m = 0; while (m < MOMENTS.length - 2 && t > MOMENTS[m + 1]) m++; const k = Math.min(1, Math.max(0, (t - MOMENTS[m]) / (MOMENTS[m + 1] - MOMENTS[m]))), a = m * N * 3, b = a + N * 3, br = 0.011 * Math.sin((t - 2.3) * 2.6) * ease(2.3, 2.7, t);
  for (let i = 0; i < N * 3; i++) mid[i] = net[a + i] * (1 - k) + net[b + i] * k;
  if (br) for (let i = 0; i < N; i++) mid[i * 3 + 1] += br * ease(0, 0.4, mid[i * 3 + 2]) * ease(0.05, 0.25, mid[i * 3 + 1]);
  const turns = () => { for (let j = 0; j < ALONG; j++) for (let i = 0; i < ACROSS; i++) {
    const n = (j * ACROSS + i) * 3, l = (j * ACROSS + Math.max(0, i - 1)) * 3, r = (j * ACROSS + Math.min(ACROSS - 1, i + 1)) * 3, f = (Math.max(0, j - 1) * ACROSS + i) * 3, h = (Math.min(ALONG - 1, j + 1) * ACROSS + i) * 3;
    const ax = mid[r] - mid[l], ay = mid[r + 1] - mid[l + 1], az = mid[r + 2] - mid[l + 2], bx = mid[h] - mid[f], by = mid[h + 1] - mid[f + 1], bz = mid[h + 2] - mid[f + 2], x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, q = 1 / (Math.hypot(x, y, z) || 1);
    up[n] = x * q; up[n + 1] = y * q; up[n + 2] = z * q;
  } };
  turns();
  if (K.quilt) { for (let n = 0; n < N; n++) { const puff = Math.floor(n / ACROSS) % TUBE ? K.quilt : 0; for (let c = 0; c < 3; c++) mid[n * 3 + c] += up[n * 3 + c] * puff; } turns(); }
  for (let n = 0; n < N; n++) { const i = n % ACROSS, j = (n - i) / ACROSS, edge = i && i < ACROSS - 1 && j && j < ALONG - 1 ? 1 : 0.15; for (let c = 0; c < 3; c++) { const e = n * 3 + c; P[e] = mid[e]; O[e] = up[e]; P[N * 3 + e] = mid[e] - up[e] * K.thick * edge; O[N * 3 + e] = -up[e]; } }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.boundingSphere = null;
}
