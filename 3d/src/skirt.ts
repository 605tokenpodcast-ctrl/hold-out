/**
 * The skirt of your coat, and of a medic's: from the belt down it's a cloth of its own (./drape.ts), hung on the hips. Your thighs knock it about as you go, it trails when you run and swings on when you stop or turn, it
 * lies over your knees when you get down, and the wind presses it to your legs on one side and lifts it off on the other. With the coat undone its two halves come apart down the front and each goes its own way.
 *
 * It's made once for a figure (`cut`), from the coat as it was modelled: a ring of weights, a good hand's breadth apart. What the cloth comes to is told to the figure's own corners as how far they are from where the joints
 * alone would have them, in a small picture (`tex`) that the shader looks up (`SKIRT`): so all the coat's folds, its hem and its stitching stay as they are.
 */
import * as THREE from 'three';
import { Cloth, facesOf, type Weave, type Wind } from './drape';
import { clamp } from './kit';
import { shares } from './models';

/** How many weights round and down; where it begins and where the hem is (metres over the soles); and where its middle is, behind the joints' own. */
const ROUND = 24, DOWN = 5, TOP = 1.0, HEM = 0.752, MID = 0.02;
const COLS = ROUND + 1, ROWS = DOWN + 1, MANY = COLS * ROWS, WIDE = COLS + 2, turn = (x: number, z: number) => { const u = Math.atan2(-x, -(z - MID)) / (Math.PI * 2); return u < 0 ? u + 1 : u; };
/** Heavy wool with a lining in it, and what snow or rain adds (kg a square metre). It's too thick to take a sharp fold. */
const COAT: Weave = { heavy: 1.15, air: 0.15, long: 1e-6, slant: 3e-5, bend: 6e-4, drag: 3 }, SOAKED = 0.8;
/** How stiffly it keeps the way it was cut, done up and undone: it swings about once a second, if you flick it. */
const SPRING = (Math.PI * 2 * 1.05) ** 2, LOOSE = (Math.PI * 2 * 0.85) ** 2;
/** How thick the legs are in their trousers, at the hip, the knee and the ankle; and what fills the space between them. Nothing of it goes nearer, unless it was cut so. */
const LEG = [[0.103, 0.09], [0.09, 0.068]] as const, SEAT = 0.075, OFF = 0.006;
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
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c, a = c / ROUND * Math.PI * 2, y = TOP - (TOP - HEM) * r / DOWN, by = new Float32Array(bones.length); let R = 0, all = 0;
    for (const k of own) { const x = P.getX(k), z = P.getZ(k) - MID, far = Math.hypot(x, z), du = Math.atan2(Math.sin(turn(x, z + MID) * Math.PI * 2 - a), Math.cos(turn(x, z + MID) * Math.PI * 2 - a)) * 0.2, w = Math.exp(-((du / 0.026) ** 2) - ((P.getY(k) - y) / 0.022) ** 2) + 1e-12; R += far * w; all += w; for (let j = 0; j < 4; j++) by[I.getComponent(k, j)] += W.getComponent(k, j) * w; }
    R /= all; s.at.set([-Math.sin(a) * R, y, MID - Math.cos(a) * R], i * 3);
    const top = [...by.keys()].sort((p, q) => by[q] - by[p]).slice(0, 4), sum = top.reduce((n, j) => n + by[j], 0); top.forEach((j, k) => { s.joint[i * 4 + k] = j; s.much[i * 4 + k] = by[j] / sum; });
    const p = new THREE.Vector3(...s.at.subarray(i * 3, i * 3 + 3)); bars(legs).forEach(([A, B, ra, rb], k) => { const b = B < 0 ? _b.copy(bones[A].at).setY(bones[A].at.y - 0.17) : bones[B].at, t = along(p, bones[A].at, b); s.near[i * 5 + k] = Math.min(ra + (rb - ra) * t + OFF, _c.copy(bones[A].at).lerp(b, t).distanceTo(p) - 0.001); });
  }
  return s;
}
const _b = new THREE.Vector3(), _c = new THREE.Vector3(), bars = (L: Legs): [number, number, number, number][] => [[L.thigh[0], L.shin[0], ...LEG[0]], [L.thigh[1], L.shin[1], ...LEG[0]], [L.shin[0], L.foot[0], ...LEG[1]], [L.shin[1], L.foot[1], ...LEG[1]], [L.pelvis, -1, SEAT, SEAT]];
const along = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z; return clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z || 1)); };

/** What the shader does with it: `aDrape` says which weights a corner is between, and the coat bends through them in a curve as it goes round (there's a column more at each end for that), so its hem is no row of straight pieces. `gDrape` is how far it's off, and is added once the joints have had their say. */
export const SKIRT = {
  vpars: 'attribute vec2 aDrape; uniform sampler2D uDrape; vec3 gDrape = vec3(0.0), gDrapeN = vec3(0.0); vec4 bent(float t) { return vec4(((2.0 - t) * t - 1.0) * t, (3.0 * t - 5.0) * t * t + 2.0, ((4.0 - 3.0 * t) * t + 1.0) * t, (t - 1.0) * t * t) * 0.5; }\n'
    + 'void draped() { if (aDrape.x < 0.0) return; ivec2 c = min(ivec2(aDrape), ivec2(' + (ROUND - 1) + ', ' + (DOWN - 1) + ')); vec2 f = aDrape - vec2(c); vec4 a = bent(f.x); '
    + 'for (int j = 0; j < 2; j++) { float d = j == 1 ? f.y : 1.0 - f.y; for (int i = 0; i < 4; i++) { ivec2 t = c + ivec2(i, j); gDrape += d * a[i] * texelFetch(uDrape, t, 0).xyz; gDrapeN += d * a[i] * texelFetch(uDrape, t + ivec2(0, ' + ROWS + '), 0).xyz; } } }\n',
  /** After the joints, for a place and the way it faces. */
  vmain: 'draped(); wpp.xyz += gDrape; if (gDrapeN != vec3(0.0)) { wnn = normalize(wnn) + gDrapeN; vNormal = normalize(normalMatrix * wnn); }',
  after: 'transformed += gDrape;',
};
/** What it throws its shadow with: as it hangs. */
export function skirtShade(tex: THREE.IUniform): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'skirt-shade';
  m.onBeforeCompile = (sh) => { sh.uniforms.uDrape = tex; sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SKIRT.vpars}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>\ndraped(); ${SKIRT.after}`); };
  return m;
}

/** What goes on round it: the wind there is (metres a second, over the map), none under a roof; how far undone the coat is, and how wet, 0..1; how high the ground is at a place from your feet; and whether you're lying down. */
export interface Weathered { air?: Wind | null; open?: number; wet?: number; ground?: (dx: number, dz: number) => number; abed?: boolean }

export class Skirted {
  readonly tex: THREE.DataTexture; readonly cloth: Cloth; private data = new Float32Array(WIDE * ROWS * 2 * 4);
  /** Where the joints alone would have each weight, and where it would hang on the hips alone, by the figure's own root; and the faces the first would have. */
  private ref = new Float64Array(MANY * 3); private hung = new Float64Array(MANY * 3); private flat = new Float64Array(MANY * 3);
  /** The legs now and at the start of this picture (over the map), and the small step between them. */
  private bar = new Float64Array(5 * 6); private was = new Float64Array(5 * 6); private k = 0; private steps = 1;
  /** Which way is out from you at each place round the belt, over the map. */
  private out = new Float64Array(COLS * 2); private lift = new THREE.Vector3(); private way = new THREE.Quaternion(); private floor = new Float64Array(COLS).fill(-1e9); private shut = true; private amount = 0; private fresh = true; private body = new THREE.Vector3(); private me = new THREE.Vector3();
  constructor(private skirt: Skirt, private joints: Joints, private legs: Legs) {
    this.cloth = new Cloth(skirt.at, ROUND, DOWN, COAT, (i) => i < COLS, 1); this.tex = new THREE.DataTexture(this.data, WIDE, ROWS * 2, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const C = this.cloth, { near } = skirt; C.across = 1.3; C.along = 0.1;
    C.pulls = (h) => {
      const { p, v, falls } = C, { hung, lift, body } = this, s = (this.shut ? SPRING : LOOSE) * h; this.k++;
      for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) { const g = falls[i] * h, x = v[q] - body.x, y = v[q + 1] - body.y, z = v[q + 2] - body.z, fast = Math.sqrt(x * x + y * y + z * z), k = fast > FASTEST ? FASTEST / fast - 1 : 0; v[q] += x * k; v[q + 1] += y * k; v[q + 2] += z * k;
        v[q] += (hung[q] - p[q]) * s + lift.x * g; v[q + 1] += (hung[q + 1] - p[q + 1]) * s + lift.y * g; v[q + 2] += (hung[q + 2] - p[q + 2]) * s + lift.z * g; }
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
      // It hangs outside you, and never stands up on end over the belt: folded in or right back, its own stiffness would hold it there.
      const out = this.out; for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const q = (r * COLS + c) * 3, t = c * 3, most = p[t + 1] + 0.06 + 0.02 * r, x = out[c * 2], z = out[c * 2 + 1]; if (p[q + 1] > most) p[q + 1] = most;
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
    this.k = 0; this.steps = Math.max(1, C.due(dt)); C.step(dt);
    // Lying down, or sat right on the ground, it's left to the joints: there's no room under your belt for it to hang, and a bed isn't ground. So it is for a moment if it's been
    // thrown inside out like an umbrella, which it can't fall back from by itself, or pulled about more than wool could be; and then it's hung afresh.
    const up = _b.set(0, 1, 0).applyQuaternion(hip).y, want = o.abed || up < 0.35 || this.wrong() ? 0 : clamp((hung[1] - Math.max(R.y, g[0]) - 0.28) / 0.08); this.amount += (want - this.amount) * (1 - Math.exp(-dt * (want > this.amount ? 7 : 20))); if (Math.abs(want - this.amount) < 0.01) this.amount = want; if (!this.amount) this.fresh = true;
    this.tell(R, sy, cy);
  }
  /** Whether it's as no coat ever was: a thread of it stretched by half again and more, or its hem over the belt. */
  private wrong() {
    const { p } = this.cloth, { at } = this.skirt;
    for (let i = COLS, q = COLS * 3; i < MANY; i++, q += 3) { const o = q - COLS * 3, d = (a: ArrayLike<number>) => (a[q] - a[o]) ** 2 + (a[q + 1] - a[o + 1]) ** 2 + (a[q + 2] - a[o + 2]) ** 2; if (d(p) > d(at) * 2.9) return true; }
    for (let c = 0, q = (MANY - COLS) * 3 + 1; c < COLS; c++, q += 3) if (p[q] > p[c * 3 + 1] + (c > 6 && c < ROUND - 6 ? 0.03 : 0.11)) return true;
    return false;
  }
  /** The air about each weight: as it goes past you, thinner in your lee. */
  private stir(air: Wind | null) {
    const C = this.cloth, { body, hung } = this, A = C.air; _w.x = (air?.x ?? 0) - body.x; _w.y = -body.y * 0.5; _w.z = (air?.z ?? 0) - body.z; C.stir(_w);
    const v = Math.hypot(_w.x, _w.z), mx = (hung[0] + hung[ROUND / 2 * 3]) / 2, mz = (hung[2] + hung[ROUND / 2 * 3 + 2]) / 2;
    for (let i = 0, q = 0; i < MANY; i++, q += 3) { const x = C.p[q] - mx, z = C.p[q + 2] - mz, s = v > 0.01 ? (x * _w.x + z * _w.z) / (v * (Math.hypot(x, z) + 1e-6)) : 0, k = 1 - (1 - LEE) * clamp((s + 0.3) / 0.8); A[q] = body.x + A[q] * k; A[q + 1] = body.y + A[q + 1] * k; A[q + 2] = body.z + A[q + 2] * k; }
  }
  /** Writes down how far each weight is from where the joints would have it, and how it faces against how it would. */
  private tell(R: THREE.Vector3, sy: number, cy: number) {
    const { ref, flat, data, amount: m, cloth: C } = this, { p, n } = C, out = WIDE * ROWS * 4; facesOf(ref, flat, ROUND, DOWN); C.faces(); if (this.shut) join(n); join(flat);
    for (let i = 0, q = 0; i < MANY; i++, q += 3) {
      const x = p[q] - R.x, y = p[q + 1] - R.y, z = p[q + 2] - R.z, o = (i + 1 + 2 * Math.floor(i / COLS)) * 4; data[o] = (x * cy - z * sy - ref[q]) * m; data[o + 1] = (y - ref[q + 1]) * m; data[o + 2] = (z * cy + x * sy - ref[q + 2]) * m;
      // (`facesOf` has it looking in: you go round it the other way.)
      data[out + o] = (flat[q] - n[q] * cy + n[q + 2] * sy) * m; data[out + o + 1] = (flat[q + 1] - n[q + 1]) * m; data[out + o + 2] = (flat[q + 2] - n[q + 2] * cy - n[q] * sy) * m;
    }
    // Past the two edges it goes on round, done up; undone, each half runs out straight.
    for (let r = 0; r < ROWS * 2; r++) for (let k = 0, a = r * WIDE * 4, b = a + (WIDE - 1) * 4; k < 3; k++, a++, b++) { data[a] = this.shut ? data[b - 8] : 2 * data[a + 4] - data[a + 8]; data[b] = this.shut ? data[a + 8] : 2 * data[b - 4] - data[b - 8]; }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}
/** How much of your hips' tip (not their turn) it goes along with. */
const LEANS = 0.3;
/** And how fast any of it goes against the rest of you, metres a second. */
const FASTEST = 4;
/** How far in from the belt its hem may be pressed, metres. */
const INWARD = 0.1;
/** A turn with only `k` of its tip left in it. */
function upright(q: THREE.Quaternion, k: number, out: THREE.Quaternion) { const s = Math.hypot(q.y, q.w) || 1; return out.set(0, q.y / s, 0, q.w / s).slerp(q, k); }
const UP = new THREE.Vector3(0, 1, 0), _w: Wind = { x: 0, y: 0, z: 0 };
/** One way of facing for the two edges of the front. */
function join(n: Float64Array) { for (let r = 0; r < ROWS; r++) { const a = r * COLS * 3, b = a + ROUND * 3; let x = n[a] + n[b], y = n[a + 1] + n[b + 1], z = n[a + 2] + n[b + 2]; const s = 1 / (Math.hypot(x, y, z) || 1); x *= s; y *= s; z *= s; n[a] = n[b] = x; n[a + 1] = n[b + 1] = y; n[a + 2] = n[b + 2] = z; } }
