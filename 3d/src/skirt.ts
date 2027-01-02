/**
 * The skirt of your coat, and of a medic's: from the belt down it's a cloth of its own (./drape.ts), hung on the hips. Your thighs knock it about as you go, it trails when you run and swings on when you stop or turn, it
 * lies over your knees when you get down, and the wind presses it to your legs on one side and lifts it off on the other. With the coat undone its two halves come apart down the front and each goes its own way.
 *
 * It's made once for a figure (`cut`), from the coat as it was modelled: a ring of weights, a good hand's breadth apart. (Through the middle of its folds, which are narrower than that: a ring that caught one fold in and the next one out was pressed to your legs here and stood off them there.) Where the cloth is now, and where it was cut, is told to the figure's own corners in a small picture
 * (`tex`) that the shader looks up (`SKIRT`): so all the coat's folds, its hem and its stitching stay as they are.
 */
import * as THREE from 'three';
import { Cloth, type Weave, type Wind } from './drape';
import { clamp } from './kit';
import { shares } from './models';

/** How many weights round and down; where it begins and where the hem is (metres over the soles); and where its middle is, behind the joints' own. */
const ROUND = 24, DOWN = 5, TOP = 1.0, HEM = 0.752, MID = 0.02;
const COLS = ROUND + 1, ROWS = DOWN + 1, MANY = COLS * ROWS, WIDE = COLS + 2, TALL = ROWS + 2, turn = (x: number, z: number) => { const u = Math.atan2(-x, -(z - MID)) / (Math.PI * 2); return u < 0 ? u + 1 : u; };
/** Heavy wool with a lining in it, and what snow or rain adds (kg a square metre). It's too thick to take a sharp fold. */
const COAT: Weave = { heavy: 1.15, air: 0.15, long: 1e-6, slant: 3e-5, bend: 6e-4, drag: 3 }, SOAKED = 0.8;
/** How stiffly it keeps the way it was cut, done up and undone: it swings about once a second, if you flick it. */
const SPRING = (Math.PI * 2 * 1.05) ** 2, LOOSE = (Math.PI * 2 * 0.85) ** 2;
/** How thick the legs are in their trousers, at the hip, the knee and the ankle; and what fills the space between them. Nothing of it goes nearer, unless it was cut so. */
const LEG = [[0.103, 0.09], [0.09, 0.068]] as const, SEAT = 0.075, OFF = 0.016;
/** In the lee of your own body there's less wind, and it's all swirls. */
const LEE = 0.7;

/** What the skirt is, for the figure it was cut for. */
export interface Skirt { /** Where each weight is on the figure as it was made; */ at: Float64Array; /** the four joints it goes with and by how much. */ joint: Uint8Array; much: Float32Array; /** How near each may come to each leg bone (`LEG`), and to what's between them. */ near: Float32Array }
type Joints = { at: THREE.Vector3 }[];
/** The joints that matter to it: thighs, knees, ankles. */
export interface Legs { pelvis: number; thigh: readonly [number, number]; shin: readonly [number, number]; foot: readonly [number, number] }

const loosed = new WeakSet<object>();
/** The model's sides, where the arms hung close as it was made, were joined to them in part, right down to the belt: the coat was pulled in and down there by every swing. From the ribs down it goes with the body alone. */
export function loosen(g: { attributes: Record<string, THREE.BufferAttribute> }, from: number, many: number, arms: ReadonlySet<number>) {
  const P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight; if (loosed.has(W)) return; loosed.add(W);
  for (let i = from; i < from + many; i++) {
    const k = clamp((P.getY(i) - TOP) / 0.22); if (k >= 1 || Math.abs(P.getX(i)) > 0.26) continue;
    let sum = 0; const w = [0, 1, 2, 3].map((j) => { const q = W.getComponent(i, j) * (arms.has(I.getComponent(i, j)) ? k * k * (3 - 2 * k) : 1); sum += q; return q; }); if (sum > 0.05) W.array.set(shares(w), i * 4);
  }
}

/** Where a place on the coat is on the skirt: how far round and how far down, in weights. */
const place = (x: number, y: number, z: number): [number, number] => [turn(x, z) * ROUND, clamp((TOP - y) / (TOP - HEM)) * DOWN];
/** For a shape made finer (./finer.ts): what of it's on the skirt and has to bend with it, and where on it a new corner is. (Not halfway between its ends: across the front that would be at your back.) */
export const HUNG = { bends: (geo: THREE.BufferGeometry) => { const D = geo.attributes.aDrape; return (i: number) => D.getX(i) >= 0; },
  mend: (geo: THREE.BufferGeometry, i: number, a: number, b: number) => { const D = geo.attributes.aDrape, P = geo.attributes.position, y = P.getY(i); if ((D.getX(a) < 0 && D.getX(b) < 0) || y >= TOP) D.setXY(i, -1, -1); else D.setXY(i, ...place(P.getX(i), y, P.getZ(i))); } };

/** Cuts the skirt out of a figure's coat (the corners from `from`, `many` of them), and gives every corner of the figure its place on it (`aDrape`: how far round and how far down, in weights; round is below 0 for all the rest). */
export function cut(g: THREE.BufferGeometry, from: number, many: number, bones: Joints, legs: Legs): Skirt {
  const P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, drape = new Float32Array(P.count * 2).fill(-1), own: number[] = [];
  for (let i = from; i < from + many; i++) { const y = P.getY(i); if (y >= TOP || Math.abs(P.getX(i)) > 0.3) continue; own.push(i); drape.set(place(P.getX(i), y, P.getZ(i)), i * 2); }
  g.setAttribute('aDrape', new THREE.BufferAttribute(drape, 2));
  const s: Skirt = { at: new Float64Array(MANY * 3), joint: new Uint8Array(MANY * 4), much: new Float32Array(MANY * 4), near: new Float32Array(MANY * 5) };
  // (Each corner's numbers are taken out first, in order of their height, and what lies far from a weight, `NEAR`, counts for next to nothing: read again for each of the weights they took a third of a second, as the first medic came or a run began.)
  const NEAR = 0.12, n = own.length, Y = new Float64Array(n), far = new Float64Array(n), round = new Float64Array(n), J = new Uint16Array(n * 4), M = new Float64Array(n * 4);
  own.sort((a, b) => P.getY(a) - P.getY(b)); const few = new Float64Array(bones.length); let fewR = 0;
  own.forEach((k, e) => { const x = P.getX(k), z = P.getZ(k); Y[e] = P.getY(k); far[e] = Math.hypot(x, z - MID); round[e] = turn(x, z) * Math.PI * 2; for (let j = 0; j < 4; j++) { J[e * 4 + j] = I.getComponent(k, j); M[e * 4 + j] = W.getComponent(k, j); few[J[e * 4 + j]] += M[e * 4 + j] * 1e-12; } fewR += far[e] * 1e-12; });
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c, a = c / ROUND * Math.PI * 2, y = TOP - (TOP - HEM) * r / DOWN, by = new Float64Array(bones.length); let R = 0, all = 0;
    by.set(few); R = fewR; all = n * 1e-12; let e = 0; for (let top = n; e < top;) { const m = (e + top) >> 1; if (Y[m] < y - NEAR) e = m + 1; else top = m; } // (the first that's near enough)
    for (; e < n && Y[e] < y + NEAR; e++) {
      let du = Math.abs(round[e] - a) % (Math.PI * 2); if (du > Math.PI) du = Math.PI * 2 - du; du /= 0.25; if (du > 5.5) continue; const dy = (Y[e] - y) / 0.022, w = Math.exp(-du * du - dy * dy);
      R += far[e] * w; all += w; for (let j = e * 4; j < e * 4 + 4; j++) by[J[j]] += M[j] * w;
    }
    R /= all; s.at.set([-Math.sin(a) * R, y, MID - Math.cos(a) * R], i * 3);
    const top = [...by.keys()].sort((p, q) => by[q] - by[p]).slice(0, 4), sum = top.reduce((n, j) => n + by[j], 0); top.forEach((j, k) => { s.joint[i * 4 + k] = j; s.much[i * 4 + k] = by[j] / sum; });
    const p = new THREE.Vector3(...s.at.subarray(i * 3, i * 3 + 3)); bars(legs).forEach(([A, B, ra, rb], k) => { const b = B < 0 ? _b.copy(bones[A].at).setY(bones[A].at.y - 0.17) : bones[B].at, t = along(p, bones[A].at, b); s.near[i * 5 + k] = Math.min(ra + (rb - ra) * t + OFF, _c.copy(bones[A].at).lerp(b, t).distanceTo(p) - 0.001); });
  }
  return s;
}
const _b = new THREE.Vector3(), _c = new THREE.Vector3(), bars = (L: Legs): [number, number, number, number][] => [[L.thigh[0], L.shin[0], ...LEG[0]], [L.thigh[1], L.shin[1], ...LEG[0]], [L.shin[0], L.foot[0], ...LEG[1]], [L.shin[1], L.foot[1], ...LEG[1]], [L.pelvis, -1, SEAT, SEAT]];
const along = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z; return clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z || 1)); };

/**
 * What the shader does with it. `aDrape` says which weights a corner is between. The cloth is a smooth sheet through its weights, as it was cut and as it hangs now; a corner keeps its place on that sheet, and however far it stands
 * off it, and turns as the sheet turns there. So the coat's folds, seams and hem go along whole. (It used to be put where the joints would have it and then moved by as much as the cloth was off: but between a thigh that's up and
 * one that's down the joints tear the coat into a crumple, and that stayed in it, in its shape and worse in how it was lit.) Right at the belt it goes over to the joints.
 */
export const SKIRT = {
  vpars: `attribute vec2 aDrape; uniform sampler2D uDrape; float gHang = 0.0; vec3 gCut = vec3(0.0), gHung = vec3(0.0); mat3 gTurn = mat3(1.0);
    void sheet(ivec2 c, mat2x4 a, mat2x4 b, out vec3 at, out mat3 way) {
      at = vec3(0.0); vec3 round = vec3(0.0), down = vec3(0.0);
      for (int j = 0; j < 4; j++) { vec3 p = vec3(0.0), q = vec3(0.0); for (int i = 0; i < 4; i++) { vec3 w = texelFetch(uDrape, c + ivec2(i, j), 0).xyz; p += a[0][i] * w; q += a[1][i] * w; } at += b[0][j] * p; round += b[0][j] * q; down += b[1][j] * p; }
      round = normalize(round); vec3 n = cross(round, down); n /= max(length(n), 1e-9); way = mat3(round, cross(n, round), n);
    }
    mat2x4 bent(float t) { return mat2x4(vec4(((2.0 - t) * t - 1.0) * t, (3.0 * t - 5.0) * t * t + 2.0, ((4.0 - 3.0 * t) * t + 1.0) * t, (t - 1.0) * t * t) * 0.5, vec4((4.0 - 3.0 * t) * t - 1.0, (9.0 * t - 10.0) * t, (8.0 - 9.0 * t) * t + 1.0, (3.0 * t - 2.0) * t) * 0.5); }
    void draped() {
      if (aDrape.x < 0.0) return; gHang = texelFetch(uDrape, ivec2(0), 0).w * smoothstep(0.0, 0.15, aDrape.y); if (gHang <= 0.0) return;
      ivec2 c = min(ivec2(aDrape), ivec2(${ROUND - 1}, ${DOWN - 1})); mat2x4 a = bent(aDrape.x - float(c.x)), b = bent(aDrape.y - float(c.y)); mat3 was; sheet(c, a, b, gHung, gTurn); sheet(c + ivec2(0, ${TALL}), a, b, gCut, was); gTurn = gTurn * transpose(was);
    }
    vec3 hanging(vec3 joined, vec3 made) { return mix(joined, gHung + gTurn * (made - gCut), gHang); }
`,
  /** Once it's been moved by the joints (`JOINTED`), for a place and the way it faces. */
  vmain: 'draped(); if (gHang > 0.0) { wpp.xyz = hanging(wpp.xyz, transformed); wnn = normalize(mix(normalize(wnn), gTurn * normal, gHang)); vNormal = normalize(normalMatrix * wnn); }',
  before: 'vec3 made = transformed;',
  after: 'transformed = hanging(transformed, made);',
};
/** What it throws its shadow with: as it hangs. */
export function skirtShade(tex: THREE.IUniform): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'skirt-shade';
  m.onBeforeCompile = (sh) => { sh.uniforms.uDrape = tex; sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SKIRT.vpars}`).replace('#include <skinning_vertex>', `draped(); ${SKIRT.before}\n#include <skinning_vertex>\n${SKIRT.after}`); };
  return m;
}

/** What goes on round it: the wind there is (metres a second, over the map), none under a roof; how far undone the coat is, and how wet, 0..1; how high the ground is at a place from your feet; and whether you're lying down. */
export interface Weathered { air?: Wind | null; open?: number; wet?: number; ground?: (dx: number, dz: number) => number; abed?: boolean }

export class Skirted {
  readonly tex: THREE.DataTexture; readonly cloth: Cloth; private data = new Float32Array(WIDE * TALL * 2 * 4);
  /** Where the joints alone would have each weight, and where it would hang on the hips alone, by the figure's own root. */
  private ref = new Float64Array(MANY * 3); private hung = new Float64Array(MANY * 3);
  /** The legs now and at the start of this picture (over the map), and the small step between them. */
  private bar = new Float64Array(5 * 6); private was = new Float64Array(5 * 6); private k = 0; private steps = 1;
  /** How far down the cloth each weight is from the belt, and a little to spare. */
  private long = new Float64Array(MANY);
  /** Which way is out from you at each place round the belt, over the map. */
  private out = new Float64Array(COLS * 2); private lift = new THREE.Vector3(); private way = new THREE.Quaternion(); private floor = new Float64Array(COLS).fill(-1e9); private shut = true; /** How near you are to standing. */ private tall = 0; private amount = 0; private fresh = true; private body = new THREE.Vector3(); private me = new THREE.Vector3();
  constructor(private skirt: Skirt, private joints: Joints, private legs: Legs) {
    this.cloth = new Cloth(skirt.at, ROUND, DOWN, COAT, (i) => i < COLS, 1); this.tex = new THREE.DataTexture(this.data, WIDE, TALL * 2, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) { const o = q - COLS * 3, { at } = skirt; this.long[i] = this.long[i - COLS] + Math.hypot(at[q] - at[o], at[q + 1] - at[o + 1], at[q + 2] - at[o + 2]) * GIVES; }
    const C = this.cloth, { near } = skirt; C.across = 1.3; C.along = 0.1;
    C.pulls = (h) => {
      const { p, v, falls } = C, { hung, lift, body } = this, s = (this.shut ? SPRING : LOOSE) * h; this.k++;
      for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) { const g = falls[i] * h, x = v[q] - body.x, y = v[q + 1] - body.y, z = v[q + 2] - body.z, fast = Math.sqrt(x * x + y * y + z * z), k = fast > FASTEST ? FASTEST / fast - 1 : 0; v[q] += x * k; v[q + 1] += y * k; v[q + 2] += z * k;
        const f = s * (1 + TUGS * this.tall * clamp((p[q + 1] - hung[q + 1] - TUCK) / 0.1)); v[q] += (hung[q] - p[q]) * f + lift.x * g; v[q + 1] += (hung[q + 1] - p[q + 1]) * f + lift.y * g; v[q + 2] += (hung[q + 2] - p[q + 2]) * f + lift.z * g; }
    };
    C.hits = () => {
      const { p } = C, W = C.was, k = Math.min(1, this.k / this.steps), k0 = (this.k - 1) / this.steps, { bar, was } = this;
      // The front's two edges are one while the coat's done up.
      if (this.shut) for (let r = 1; r < ROWS; r++) { const a = r * COLS * 3, b = a + ROUND * 3; for (let q = 0; q < 3; q++) p[a + q] = p[b + q] = (p[a + q] + p[b + q]) / 2; }
      for (let j = 0; j < 5; j++) {
        const o = j * 6, ax = was[o] + (bar[o] - was[o]) * k, ay = was[o + 1] + (bar[o + 1] - was[o + 1]) * k, az = was[o + 2] + (bar[o + 2] - was[o + 2]) * k, bx = was[o + 3] + (bar[o + 3] - was[o + 3]) * k - ax, by = was[o + 4] + (bar[o + 4] - was[o + 4]) * k - ay, bz = was[o + 5] + (bar[o + 5] - was[o + 5]) * k - az, l = 1 / (bx * bx + by * by + bz * bz);
        for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) {
          const dx = p[q] - ax, dy = p[q + 1] - ay, dz = p[q + 2] - az, t = clamp((dx * bx + dy * by + dz * bz) * l), x = dx - bx * t, y = dy - by * t, z = dz - bz * t, r = near[i * 5 + j], d2 = x * x + y * y + z * z; if (d2 >= r * r || d2 < 1e-10) continue;
          const d = Math.sqrt(d2), f = (r - d) / d; p[q] += x * f; p[q + 1] += y * f; p[q + 2] += z * f;
          // It drags on the leg that pushes it, wool on wool.
          const s = (k - k0), mx = ((bar[o] - was[o]) * (1 - t) + (bar[o + 3] - was[o + 3]) * t) * s, my = ((bar[o + 1] - was[o + 1]) * (1 - t) + (bar[o + 4] - was[o + 4]) * t) * s, mz = ((bar[o + 2] - was[o + 2]) * (1 - t) + (bar[o + 5] - was[o + 5]) * t) * s;
          const gx = p[q] - W[q] - mx, gy = p[q + 1] - W[q + 1] - my, gz = p[q + 2] - W[q + 2] - mz, on = (gx * x + gy * y + gz * z) / d2; p[q] -= (gx - x * on) * 0.2; p[q + 1] -= (gy - y * on) * 0.2; p[q + 2] -= (gz - z * on) * 0.2;
        }
      }
      // Wool gives a little and no more: none of it gets much further from the belt than it was cut, whatever shoves it. (Where your belly meets a knee that's drawn up there's no room for it, and it had to be let in there or it tore.)
      for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) { const t = i % COLS * 3, x = p[q] - p[t], y = p[q + 1] - p[t + 1], z = p[q + 2] - p[t + 2], most = this.long[i] + SPARE, d2 = x * x + y * y + z * z; if (d2 <= most * most) continue; const f = most / Math.sqrt(d2); p[q] = p[t] + x * f; p[q + 1] = p[t + 1] + y * f; p[q + 2] = p[t + 2] + z * f; }
      // It hangs outside you, and never stands up on end over the belt: folded in or right back, its own stiffness would hold it there.
      const out = this.out; for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const q = (r * COLS + c) * 3, t = c * 3, most = p[t + 1] - 0.02 + (c < 6 || c > ROUND - 6 ? 0.06 : 0.01) * r, x = out[c * 2], z = out[c * 2 + 1]; if (p[q + 1] > most) p[q + 1] = most;
        const k = clamp((p[t + 1] - p[q + 1]) / (0.05 * r), -1, 1), d = (p[q] - p[t]) * x + (p[q + 2] - p[t + 2]) * z + (k > 0 ? INWARD * r / DOWN * k : k * 0.04 * r); if (d < 0) { p[q] -= d * x; p[q + 2] -= d * z; }
      }
      const g = this.floor; if (g[0] > -1e8) for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) { const y = g[i % COLS] + 0.004 * Math.floor(i / COLS); if (p[q + 1] < y) { p[q + 1] = y; p[q] += (W[q] - p[q]) * 0.5; p[q + 2] += (W[q + 2] - p[q + 2]) * 0.5; } }
    };
  }

  /** Goes on by `dt` seconds. `P`, `Q`: where each joint is and how it's turned, by `root`, which stands somewhere on the map, turned one way or another. */
  update(dt: number, P: readonly THREE.Vector3[], Q: readonly THREE.Quaternion[], root: THREE.Object3D, o: Weathered) {
    const { ref, hung, cloth: C, legs: L, skirt: S, joints: J } = this, R = root.position, sy = Math.sin(root.rotation.y), cy = Math.cos(root.rotation.y), hip = Q[L.pelvis]; upright(hip, LEANS, this.way);
    for (let i = 0, q = 0; i < MANY; i++, q += 3) {
      let x = 0, y = 0, z = 0; for (let k = i * 4; k < i * 4 + 4; k++) { const w = S.much[k]; if (w <= 0) continue; const j = S.joint[k]; _b.set(S.at[q], S.at[q + 1], S.at[q + 2]).sub(J[j].at).applyQuaternion(Q[j]).add(P[j]); x += _b.x * w; y += _b.y * w; z += _b.z * w; }
      ref[q] = x; ref[q + 1] = y; ref[q + 2] = z;
      // It hangs from your belt, down, however your hips are tipped: only its stiffness has it follow them a little.
      const top = i % COLS * 3; if (i < COLS) _b.set(x, y, z); else _b.set(S.at[q] - S.at[top], S.at[q + 1] - S.at[top + 1], S.at[q + 2] - S.at[top + 2]).applyQuaternion(this.way).add(_c.set(ref[top], ref[top + 1], ref[top + 2]));
      hung[q] = R.x + _b.x * cy + _b.z * sy; hung[q + 1] = R.y + _b.y; hung[q + 2] = R.z + _b.z * cy - _b.x * sy;
    }
    const bar = this.bar; this.was.set(bar); bars(L).forEach(([a, b], j) => { _b.copy(P[a]); if (b < 0) _c.set(0, -0.17, 0).applyQuaternion(hip).add(_b); else _c.copy(P[b]); for (const [v, k] of [[_b, 0], [_c, 3]] as const) { bar[j * 6 + k] = R.x + v.x * cy + v.z * sy; bar[j * 6 + k + 1] = R.y + v.y; bar[j * 6 + k + 2] = R.z + v.z * cy - v.x * sy; } });
    for (let c = 0; c < COLS; c++) { const a = c / ROUND * Math.PI * 2; _b.set(-Math.sin(a), 0, -Math.cos(a)).applyQuaternion(this.way).applyAxisAngle(UP, root.rotation.y); const l = Math.hypot(_b.x, _b.z) || 1; this.out[c * 2] = _b.x / l; this.out[c * 2 + 1] = _b.z / l; }
    // (Its own weight is in the way it was cut, as you stand; so what pulls at it as you lean is only what that leaves.)
    this.lift.set(0, 9.81, 0).applyQuaternion(this.way).applyAxisAngle(UP, root.rotation.y);
    _b.set(hung[0], hung[1], hung[2]); const gone = _b.distanceTo(this.me); this.body.copy(_b).sub(this.me).divideScalar(Math.max(dt, 1e-3)); this.me.copy(_b); C.to.set(hung.subarray(0, COLS * 3));
    if (this.fresh || gone > 1.2 || dt > 0.25 || !C.sound) { this.fresh = false; C.lay(hung); this.was.set(bar); this.body.set(0, 0, 0); this.amount = 0; }
    this.shut = (o.open ?? 0) < 0.5; C.weigh((o.wet ?? 0) * SOAKED); this.stir(o.air ?? null);
    const low = o.ground && !o.abed && hung[MANY * 3 - 2] - R.y < 0.6, g = this.floor; for (let n = 0; n < COLS; n++) { const q = (MANY - COLS + n) * 3; g[n] = low ? Math.min(R.y + o.ground!(C.p[q] - R.x, C.p[q + 2] - R.z) + 0.008, hung[n * 3 + 1]) : -1e9; }
    this.tall = clamp((hung[1] - R.y - 0.85) / 0.08); this.k = 0; this.steps = Math.max(1, C.due(dt)); C.step(dt);
    // Lying down, or sat right on the ground, it's left to the joints: there's no room under your belt for it to hang, and a bed isn't ground. So it is for a moment if it's been
    // thrown inside out like an umbrella, which it can't fall back from by itself, or pulled about more than wool could be; and then it's hung afresh.
    const up = _b.set(0, 1, 0).applyQuaternion(hip).y, want = o.abed || up < 0.35 || this.wrong() ? 0 : clamp((hung[1] - Math.max(R.y, g[0]) - 0.28) / 0.08); this.amount += (want - this.amount) * (1 - Math.exp(-dt * (want > this.amount ? 7 : 20))); if (Math.abs(want - this.amount) < 0.01) this.amount = want; if (!this.amount) this.fresh = true;
    this.tell(R, sy, cy);
  }
  /** Whether it's as no coat ever was: a thread of it twice as long as it was, or its hem over the belt. */
  private wrong() {
    const { p } = this.cloth, { at } = this.skirt;
    for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) { const o = q - COLS * 3, d = (a: ArrayLike<number>) => (a[q] - a[o]) ** 2 + (a[q + 1] - a[o + 1]) ** 2 + (a[q + 2] - a[o + 2]) ** 2; if (d(p) > d(at) * 4) return true; }
    for (let c = 0, q = (MANY - COLS) * 3 + 1; c < COLS; c++, q += 3) if (p[q] > p[c * 3 + 1] + (c > 6 && c < ROUND - 6 ? 0.03 : 0.3)) return true;
    return false;
  }
  /** The air about each weight: as it goes past you, thinner in your lee. */
  private stir(air: Wind | null) {
    const C = this.cloth, { body, hung } = this, A = C.air; _w.x = (air?.x ?? 0) - body.x; _w.y = -body.y * 0.5; _w.z = (air?.z ?? 0) - body.z; C.stir(_w);
    const v = Math.hypot(_w.x, _w.z), mx = (hung[0] + hung[ROUND / 2 * 3]) / 2, mz = (hung[2] + hung[ROUND / 2 * 3 + 2]) / 2;
    for (let i = 0, q = 0; i < MANY; i++, q += 3) { const x = C.p[q] - mx, z = C.p[q + 2] - mz, s = v > 0.01 ? (x * _w.x + z * _w.z) / (v * (Math.hypot(x, z) + 1e-6)) : 0, k = 1 - (1 - LEE) * clamp((s + 0.3) / 0.8); A[q] = body.x + A[q] * k; A[q + 1] = body.y + A[q + 1] * k; A[q + 2] = body.z + A[q + 2] * k; }
  }
  /** Writes down where each weight is, by your own root, and under that where it was cut; and how far it's the cloth that says (`amount`), not the joints. */
  private tell(R: THREE.Vector3, sy: number, cy: number) {
    const { data, cloth: C, skirt: S } = this, { p } = C, under = WIDE * TALL * 4, row = WIDE * 4;
    for (let i = 0, q = 0; i < MANY; i++, q += 3) { const x = p[q] - R.x, z = p[q + 2] - R.z, o = row + (i + 1 + 2 * Math.floor(i / COLS)) * 4; data[o] = x * cy - z * sy; data[o + 1] = p[q + 1] - R.y; data[o + 2] = z * cy + x * sy; for (let k = 0; k < 3; k++) data[under + o + k] = S.at[q + k]; }
    for (const at of [0, under]) {
      // Past the two edges it goes on round, done up; undone, each half runs out straight. So it does over the belt and under the hem.
      for (let r = 1; r <= ROWS; r++) for (let k = 0, a = at + r * row, b = a + row - 4; k < 3; k++, a++, b++) { data[a] = this.shut ? data[b - 8] : 2 * data[a + 4] - data[a + 8]; data[b] = this.shut ? data[a + 8] : 2 * data[b - 4] - data[b - 8]; }
      for (let a = at, b = at + (TALL - 1) * row, k = 0; k < row; k++, a++, b++) { data[a] = 2 * data[a + row] - data[a + 2 * row]; data[b] = 2 * data[b - row] - data[b - 2 * row]; }
    }
    data[3] = this.amount; this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}
/** How much of your hips' tip (not their turn) it goes along with. */
const LEANS = 0.3;
/** And how fast any of it goes against the rest of you, metres a second. */
const FASTEST = 4;
/** How much longer than it was cut it may be pulled, and how far it can ride up out of the belt, metres. */
const GIVES = 1.15, SPARE = 0.03;
/** A hem that's still tucked up as you stand, more than so far (metres), is shaken down: so many times as strongly as it keeps its cut. */
const TUCK = 0.07, TUGS = 8;
/** How far in from the belt its hem may be pressed, metres. */
const INWARD = 0.1;
/** A turn with only `k` of its tip left in it. */
function upright(q: THREE.Quaternion, k: number, out: THREE.Quaternion) { const s = Math.hypot(q.y, q.w) || 1; return out.set(0, q.y / s, 0, q.w / s).slerp(q, k); }
const UP = new THREE.Vector3(0, 1, 0), _w: Wind = { x: 0, y: 0, z: 0 };
