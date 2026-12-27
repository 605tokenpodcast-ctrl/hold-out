/**
 * Hides and furs (#296) as they're worked: laced in a frame of poles, raw and wet, then dry and pale, then smoked brown and soft, or gone hard
 * as a board; hung over a pole while they wait; sewn into a curtain for a doorway, and into a robe for the bed. What's raw and wet of a kill
 * (guts.ts) is drawn with the same stuff.
 */
import * as THREE from 'three';
import type { GameState } from '../../src/sim/state';
import { Build, clamp, ease, mix, patch, rand, type Stuff } from './kit';

type V = [number, number, number];
export type Raw = THREE.Material;
/**
 * Skin, fur and what's inside, all of one stuff. Each corner's `uv` says what it is: x how wet it is (0 dry, 1 dripping), y which side of it this
 * is (0 the bare skin, 0.5 what's neither, 1 the hair).
 */
export const rawMat = (): Raw => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
  key: 'c-raw', snow: true, lie: [0.55, 0.98], hold: '0.85 * smoothstep(0.08, 0.0, vRaw.x)', // (none stays on what's wet)
  cut: true, through: 0.3, vpars: 'varying vec2 vRaw; varying vec3 vRP;', vmain: 'vRaw = uv; vRP = position;', pars: 'varying vec2 vRaw; varying vec3 vRP;',
  shine: { gloss: 'vRaw.x * (0.3 + 0.55 * smoothstep(0.25, 0.8, vnoise(vRP.xy * 23.0 + vRP.z * 17.0)))', wet: 0.4 },
  color: `{
      vec3 q = vRP; float skin = 1.0 - smoothstep(0.1, 0.4, vRaw.y), hair = smoothstep(0.6, 0.9, vRaw.y), near = 1.0 - smoothstep(4.0, 13.0, distance(vWP, uEye)), n = vnoise(q.xy * 5.5 + q.z * 4.0 + 3.0), m = vnoise(q.xy * 17.0 + q.z * 13.0);
      // Skin: cloudy with what's left of the fat, streaked with blood while it's wet, scored by the scraper, and browner where smoke or drying got to it.
      vec3 c = diffuseColor.rgb; c *= mix(1.0, 0.8 + 0.4 * n, skin); c = mix(c, vec3(0.72, 0.56, 0.45), skin * vRaw.x * 0.75 * smoothstep(0.55, 0.78, n)); c = mix(c, vec3(0.34, 0.06, 0.05), skin * vRaw.x * 0.6 * smoothstep(0.62, 0.8, m) * smoothstep(0.6, 0.35, n));
      c *= 1.0 + skin * near * ((vnoise(vec2(q.x * 7.0 + q.y * 5.0, q.y * 120.0 + q.x * 9.0)) - 0.5) * 0.12 + (vnoise(vec2(q.x * 47.0 + q.y * 21.0, q.y * 53.0 - q.x * 19.0 + q.z * 40.0)) - 0.5) * 0.14);
      // Hair lies down it, in locks.
      c *= 1.0 + hair * near * ((vnoise(vec2(q.x * 95.0 + q.z * 60.0 + 3.0 * m, q.y * 24.0 + q.z * 9.0)) - 0.5) * 0.7 + (vnoise(vec2(q.x * 30.0 + q.z * 19.0 + 2.0 * n, q.y * 13.0 + q.z * 5.0)) - 0.5) * 0.55);
      // And the rest is only never one flat colour.
      c *= 1.0 + (1.0 - skin) * (1.0 - hair) * ((m - 0.5) * 0.3 + (vnoise(q.xz * 48.0 + q.y * 40.0) - 0.5) * 0.24); diffuseColor.rgb = c;
    }`,
});
/** Adds shapes of that stuff, all as wet as each other. */
export class Wet {
  constructor(private b: Build, private mat: Raw, private wet: number, private side: number) {}
  add(g: THREE.BufferGeometry, c: THREE.ColorRepresentation, m?: THREE.Matrix4) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, this.wet, this.side); this.b.add(this.mat, g, c, m); return this; }
}
/** A sheet of it: `at` and `paint` over 0..1 both ways, `off` metres out along its own face, joined up with itself across if it's `round`. */
export function sheet(b: Build, mat: Raw, nu: number, nv: number, at: (u: number, v: number) => V, paint: (u: number, v: number, c: THREE.Color) => void, wet: number, side: number, off = 0) {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], ix: number[] = [], c = new THREE.Color();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...at(i / nu, j / nv)); c.set(0xffffff); paint(i / nu, j / nv, c); col.push(c.r, c.g, c.b); uv.push(wet, side); if (i < nu && j < nv) { const k = j * (nu + 1) + i; ix.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  { const n = g.attributes.normal, w = nu + 1; if (pos[0] === pos[3] && pos[1] === pos[4]) for (let i = 0; i < w; i++) n.setXYZ(i, n.getX(w + i), n.getY(w + i), n.getZ(w + i)); } // spun out from one point
  if (off) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * off, p.getY(i) + n.getY(i) * off, p.getZ(i) + n.getZ(i) * off); }
  b.add(mat, g);
}

// ---------- On the frame ----------

export type Frame = NonNullable<GameState['frame']>;
export type State = 'wet' | 'dry' | 'candle' | 'brown' | 'stiff';
/** How the skins on a frame look: wet the day they're scraped, pale once they've dried, the colour of an old candle after a day's smoke, brown after two; or stiff. */
export const frameState = (f: Pick<Frame, 'done' | 'day' | 'stiff'>, day: number): State => (f.stiff && !f.done ? 'stiff' : f.done >= 2 ? 'brown' : f.done >= 1 ? 'candle' : f.day >= day ? 'wet' : 'dry');
export const frameKey = (f: Frame, day: number) => `${f.x},${f.y},${f.hide},${f.pelt},${frameState(f, day)}`;
const LOOK: Record<State, { mid: string; rim: string; wet: number; /** How far it belly out, sags in folds, and curls at its edge. */ belly: number; folds: number; curl: number }> = {
  wet: { mid: '#a8786b', rim: '#7a453d', wet: 0.85, belly: 0.03, folds: 0, curl: 0 }, dry: { mid: '#b9a88f', rim: '#8c7252', wet: 0.06, belly: 0.012, folds: 0, curl: 0.012 }, candle: { mid: '#a08963', rim: '#6d5233', wet: 0, belly: 0.02, folds: 0.012, curl: 0 },
  brown: { mid: '#69533c', rim: '#392a1f', wet: 0, belly: 0.045, folds: 0.03, curl: 0 }, stiff: { mid: '#a0834f', rim: '#553a22', wet: 0.22, belly: -0.02, folds: 0, curl: 0.075 },
};
const DEER = '#6c5d4c', MOOSE = '#382b21', HARE = '#d9d6cf', BEAVER = '#4a3222';
const HIDE: [number, number][] = [[0, 1], [0.17, 0.97], [0.25, 0.8], [0.5, 0.73], [0.86, 0.94], [0.97, 0.76], [0.69, 0.46], [0.6, 0.04], [0.7, -0.42], [0.98, -0.73], [0.87, -0.91], [0.46, -0.8], [0.14, -0.92], [0, -1]];
const PELT: [number, number][] = [[0, 1], [0.24, 0.95], [0.4, 0.72], [0.78, 0.5], [0.95, 0.1], [1, -0.4], [0.8, -0.82], [0.3, -0.98], [0, -1]];
const outlines = new Map<object, THREE.Vector2[]>();
/** The edge of a skin laid open, as `n` places round it, in halves of its width and height: neck up. */
function outline(half: [number, number][], n: number): THREE.Vector2[] {
  let got = outlines.get(half);
  if (!got || got.length !== n) { const all = [...half, ...half.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])].map(([x, y]) => new THREE.Vector3(x, y, 0)), c = new THREE.CatmullRomCurve3(all, true, 'centripetal'); outlines.set(half, got = Array.from({ length: n }, (_, i) => { const p = c.getPoint(i / n); return new THREE.Vector2(p.x, p.y); })); }
  return got;
}
/** How big the skins are that `n` pieces make (half width, half height, metres): a deer's hide is two pieces, a moose's four. */
export const hideSize = (n: number): [number, number] => ([[0, 0], [0.47, 0.6], [0.62, 0.74], [0.84, 0.82], [1.02, 0.88]] as [number, number][])[clamp(n, 0, 4)];
/** What a frame measures inside (half its width, its height), for so many hides and pelts. */
export function frameSize(hide: number, pelt: number): { half: number; high: number; hideX: number; cols: number } {
  const [hw, hh] = hideSize(hide), cols = Math.ceil(pelt / 2), wide = 2 * hw + (hide ? 0.26 : 0.1) + cols * 0.48;
  return { half: wide / 2, high: Math.max(hh * 2 + 0.26, 1.42), hideX: hide ? -wide / 2 + hw + 0.13 : 0, cols };
}
/** What the frame is built with (camp.ts). */
export interface Kit { bark: Stuff; cord: THREE.Material; raw: Raw; pole: string; stand(b: Build, at: V, to: V, r: number, r2: number): void; lash(b: Build, at: V, r: number): void; /** For what has smouldered at its foot. */ char: Stuff }
const LEAN = 0.2, LOW = 0.3;
/** A frame of poles leant back on two props, and the skins laced tight in it, the bare side to the front (+z). */
export function hideFrame(b: Build, K: Kit, f: Pick<Frame, 'hide' | 'pelt' | 'done'>, state: State) {
  const { half: W, high: H, hideX, cols } = frameSize(f.hide, f.pelt), top = LOW + H, on = (x: number, y: number, z = 0): V => [x, y * Math.cos(LEAN) + z * Math.sin(LEAN), -y * Math.sin(LEAN) + z * Math.cos(LEAN) + top * 0.1], r = rand(f.hide * 7 + f.pelt + 3), look = LOOK[state];
  b.home = 'post';
  for (const s of [-1, 1]) {
    K.stand(b, on(s * (W + 0.05), -0.12), on(s * W, top + 0.24), 0.042, 0.034); const [x, y, z] = on(s * W * 0.93, top - 0.08); K.stand(b, [x * 1.04, -0.1, z - 0.95], [x, y + 0.1, z - 0.02], 0.032, 0.026);
    for (const h of [LOW, top]) K.lash(b, on(s * (W + 0.01), h), 0.05);
  }
  b.log(K.bark, on(-W - 0.17, top + 0.01, 0.03), on(W + 0.2, top - 0.02, 0.03), 0.032, K.pole, 0.027).log(K.bark, on(-W - 0.2, LOW, 0.03), on(W + 0.15, LOW + 0.02, 0.03), 0.032, K.pole, 0.027);
  if (f.hide && cols) b.log(K.bark, on(W - cols * 0.48, LOW, 0.02), on(W - cols * 0.48, top, 0.02), 0.022, K.pole, 0.019);
  b.home = 'load';
  /** One skin, its middle at (cx, cy), laced to a box about it. */
  const skin = (cx: number, cy: number, hw: number, hh: number, half: [number, number][], laces: number, box: [number, number, number, number], hair: string, seed: number) => {
    const per = 4, n = laces * per, edge = outline(half, n), mid = new THREE.Color(look.mid), rim = new THREE.Color(look.rim), fur = new THREE.Color(hair), rings = 7, f_ = (v: number) => 1 - (1 - v) ** 1.6;
    // Drawn out to a point at each lace, and in between.
    const at = (u: number, v: number): V => {
      const i = Math.round((1 - u) * n) % n, e = edge[i], w = f_(v), pull = 1 - (0.5 - 0.5 * Math.cos((i / per) * Math.PI * 2)) * 0.055 * w ** 4, x = e.x * hw * w * pull, y = e.y * hh * w * pull, a = u * Math.PI * 2;
      return on(cx + x, cy + y - look.folds * 0.8 * (1 - w * w), 0.02 + look.belly * (1 - w * w) + look.folds * w * (1 - w) * 3.2 * Math.sin(x * 19 / hw * 0.6 + y * 3 + seed) + look.curl * w ** 5 * (0.55 + 0.75 * Math.sin(a * 3 + seed)));
    };
    const paint = (_u: number, v: number, c: THREE.Color) => { c.copy(mid).lerp(rim, ease(0.5, 1, f_(v)) * 0.85); };
    sheet(b, K.raw, n, rings, at, paint, look.wet, 0, 0.003); sheet(b, K.raw, n, rings, at, (_u, _v, c) => { c.copy(fur); }, 0, 1, -0.006);
    for (let k = 0; k < laces; k++) {
      const e = edge[k * per], x = cx + e.x * hw * 0.975, y = cy + e.y * hh * 0.975, slack = look.folds * 0.7 * r(), dx = x - cx, dy = y - cy, tx = dx > 0 ? (box[1] - cx) / dx : dx < 0 ? (box[0] - cx) / dx : 99, ty = dy > 0 ? (box[3] - cy) / dy : dy < 0 ? (box[2] - cy) / dy : 99, t = Math.min(tx, ty), px = cx + dx * t, py = cy + dy * t;
      const p = on(x, y, 0.026), q = on(px, py, 0.045), m: V = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - slack, (p[2] + q[2]) / 2]; b.log(K.cord, p, m, 0.0048, '#c9b283', 0.0048, 4).log(K.cord, m, q, 0.0048, '#c9b283', 0.0048, 4);
    }
  };
  if (f.hide) { const [hw, hh] = hideSize(f.hide), edge = cols ? W - cols * 0.48 : W; skin(hideX, LOW + H / 2, hw, hh, HIDE, 26, [-W, edge, LOW, top], f.hide > 2 ? MOOSE : DEER, f.hide); }
  for (let i = 0; i < f.pelt; i++) { const c = Math.floor(i / 2), n = Math.min(2, f.pelt - c * 2), cx = W - cols * 0.48 + 0.24 + c * 0.48, h = H / n, cy = LOW + h * ((i % 2) + 0.5); skin(cx, cy, 0.165, 0.27, PELT, 12, [cx - 0.24, cx + 0.24, LOW, top], f.pelt % 2 ? HARE : BEAVER, i + 5); }
  if (f.done) for (let i = 0; i < 4; i++) { const a = i * 1.5 + 0.4; b.log(K.char, [Math.cos(a) * 0.17, 0.03, 0.55 + Math.sin(a) * 0.1], [Math.cos(a + 2.4) * 0.12, 0.05 + i * 0.012, 0.55 + Math.sin(a + 2.4) * 0.09], 0.02, '#8d8178', 0.014, 6); } // the punk that smouldered under it
}
// ---------- Over a pole, till they're worked ----------

export interface Kept { raw: number; hide: number; furRaw: number; fur: number }
/** What's drawn of the hides and furs you have by you: how many of each hang there, two pieces of hide to a skin. */
export const hangs = (inv: Record<string, number>): Kept => { const n = (k: string, per: number, most: number) => Math.min(most, Math.ceil(Math.floor(inv[k] ?? 0) / per)); return { raw: n('hide_raw', 2, 2), hide: n('hide', 2, 2), furRaw: n('pelt_raw', 1, 3), fur: n('pelt', 1, 3) }; };
export const hangKey = (k: Kept) => (k.raw + k.hide + k.furRaw + k.fur ? `${k.raw}${k.hide}${k.furRaw}${k.fur}` : '');
/** How long the pole must be for them all (metres). */
const PITCH = { hide: 0.7, fur: 0.32 };
export const poleFor = (k: Kept) => Math.max(1, (k.raw + k.hide) * PITCH.hide + (k.furRaw + k.fur) * PITCH.fur) + 0.2;
export function hung(b: Build, K: Kit, k: Kept) {
  const L = poleFor(k), Y = 1.42; b.home = 'post';
  for (const s of [-1, 1]) { for (const q of [-1, 1]) K.stand(b, [s * (L / 2 + 0.04), -0.12, q * 0.42], [s * (L / 2 - 0.02), Y + 0.14, -q * 0.05], 0.036, 0.028); K.lash(b, [s * L / 2, Y - 0.02, 0], 0.052); }
  b.log(K.bark, [-L / 2 - 0.2, Y, 0], [L / 2 + 0.2, Y + 0.02, 0], 0.036, K.pole, 0.03); b.home = 'load';
  let x = -L / 2 + 0.1;
  const over = (wide: number, front: number, back: number, out: string, rim: string, wet: number, soft: number, side: 0 | 1, seed: number) => {
    const R = 0.042, len = front + back, cx = x + wide / 2, c1 = new THREE.Color(out), c2 = new THREE.Color(rim);
    const at = (u: number, v: number): V => {
      const q = u * 2 - 1, leg = Math.exp(-(((Math.abs(q) - 0.82) / 0.16) ** 2)) * 0.13 + 0.03 * Math.sin(u * 13 + seed), end = Math.abs(v * 2 - 1) ** 3, s = (v * len - front) * (1 + (leg - 0.05) * end), a = Math.min(1, Math.abs(s) / (R * 1.57)), down = Math.max(0, Math.abs(s) - R * 1.57), way = s < 0 ? 1 : -1;
      return [cx - q * wide / 2 * (0.84 + 0.16 * end) + 0.012 * Math.sin(v * 17 + seed), Y + 0.006 + R * Math.cos(a * 1.57) - down, way * (R * Math.sin(a * 1.57) + 0.012 + down * 0.05 + soft * down * (0.5 + 0.5 * Math.sin(q * 5.5 + seed + (way > 0 ? 0 : 2))))];
    };
    sheet(b, K.raw, 14, 26, at, (u, v, c) => { const e = Math.max(Math.abs(u * 2 - 1), Math.abs(v * 2 - 1)); c.copy(c1).lerp(c2, ease(0.95, 1, e)).multiplyScalar(0.94 + 0.1 * Math.sin(u * 9 + v * 5 + seed)); }, wet, side);
  };
  for (let i = 0; i < k.raw; i++, x += PITCH.hide) over(0.62, 0.86 - i * 0.07, 0.7, DEER, '#6b443b', 0.12, 0.05, 1, i * 3 + 1);
  for (let i = 0; i < k.hide; i++, x += PITCH.hide) over(0.6, 0.78 + i * 0.05, 0.74, '#69533c', '#392a1f', 0, 0.11, 0, i * 3 + 2);
  for (let i = 0; i < k.furRaw; i++, x += PITCH.fur) over(0.26, 0.42 + i * 0.03, 0.33, i % 2 ? BEAVER : HARE, '#8a5a50', 0.1, 0.03, 1, i * 3 + 4);
  for (let i = 0; i < k.fur; i++, x += PITCH.fur) over(0.27, 0.44 - i * 0.03, 0.36, i % 2 ? HARE : BEAVER, '#9a7a50', 0, 0.06, 1, i * 3 + 5);
}

// ---------- A curtain in the doorway, a robe on the bed ----------

/** How each doorway is hung: half its width at the top and at the bottom, and how high (metres). */
export const DOORWAY = { cabin: { top: 0.5, foot: 0.52, high: 1.86 }, aframe: { top: 0.56, foot: 0.98, high: 1.52 }, debris: { top: 0.5, foot: 0.56, high: 0.98 } } as const;
export type Hung = keyof typeof DOORWAY;
/** Two hides sewn edge to edge and laced to a pole, with stones in the hem: its pole at the origin, the skin to the front (+z) and the hair to the back. */
export function curtain(b: Build, K: Pick<Kit, 'bark' | 'cord' | 'raw' | 'pole'>, type: Hung, seed: number) {
  const D = DOORWAY[type], r = rand(seed * 13 + 5), skin = new THREE.Color('#64513d'), dark = new THREE.Color('#35281e'), hair = new THREE.Color('#40372f'), t = r() * 6;
  const at = (u: number, v: number): V => { const q = u * 2 - 1, half = mix(D.top, D.foot, v), hem = 0.022 * Math.sin(u * 11 + t) + 0.02 * Math.cos(u * 23); return [q * half, -0.02 - v * (D.high - 0.05 + hem), (0.014 + 0.026 * v) * Math.sin(q * 8.5 + t + v * 0.8) + 0.008 * Math.sin(q * 21 + v * 2) + 0.028 * ease(0.93, 1, v) * (0.5 + 0.5 * Math.sin(u * 31))]; };
  const paint = (u: number, v: number, c: THREE.Color) => { const q = Math.abs(u * 2 - 1); c.copy(skin).lerp(dark, clamp(ease(0.86, 1, q) * 0.6 + ease(0.9, 1, v) * 0.55 + ease(0.035, 0.012, q) * 0.8 + 0.18 * Math.sin(v * 5 + (u > 0.5 ? 2 : 0) + t))); c.multiplyScalar((u > 0.5 ? 0.88 : 1) * (0.86 + 0.2 * Math.sin((u * 2 - 1) * 8.5 + t + v * 0.8) + 0.07 * Math.sin(u * 27 + v * 3))); }; // (its folds, which a dull day hardly shows)
  sheet(b, K.raw, 40, 18, at, paint, 0, 0, 0.004); sheet(b, K.raw, 40, 18, at, (u, v, c) => { c.copy(hair).multiplyScalar((u > 0.5 ? 0.86 : 1) * (1 - 0.25 * ease(0.03, 0.01, Math.abs(u - 0.5))) * (0.94 + 0.08 * Math.sin(v * 7 + u * 4))); }, 0, 1, -0.012);
  const P = at(0.5, 0.5)[2]; for (let i = 0; i < 15; i++) { const y = -0.07 - i * (D.high - 0.14) / 14; b.log(K.cord, [-0.022, y, P + 0.012], [0.022, y - 0.022, P + 0.012], 0.0035, '#cbb98c', 0.0035, 4); } // the seam
  b.log(K.bark, [-D.top - 0.13, 0, 0], [D.top + 0.13, 0.01, 0], 0.027, K.pole, 0.024); const n = Math.round(D.top * 16); for (let i = 0; i <= n; i++) { const x = mix(-D.top + 0.03, D.top - 0.03, i / n); b.log(K.cord, [x, -0.05, 0.02], [x + 0.03, 0.03, 0.012], 0.0045, '#c9b283', 0.0045, 4).log(K.cord, [x + 0.03, 0.03, 0.012], [x + 0.045, -0.045, -0.02], 0.0045, '#c9b283', 0.0045, 4); }
}
/** How far it swings (radians) in the wind (0..1): heavy, so slow and little; never quite the same twice. `sheltered`: with a door shut before it. */
export const swayOf = (t: number, wind: number, sheltered = false) => { const k = clamp(wind) * (sheltered ? 0.05 : 1); return k * (0.035 * Math.sin(t * 0.83) + 0.022 * Math.sin(t * 1.37 + 1.1) + 0.03 * Math.max(0, Math.sin(t * 0.31 + 2)) ** 3); };

/** The robe over your bed (its length `L`, its top at `lift`), fur side in: skins sewn four-square, turned back at the head to show the fur. */
export function robe(b: Build, raw: Raw, cord: THREE.Material, L: number, lift: number, padded: boolean) {
  const from = -L * 0.2, to = L * 0.5 + 0.03, half = 0.47, high = padded ? 0.2 : 0.09, seams = [0.36, 0.7];
  const y = (q: number, v: number) => lift * (1 - ease(0.62, 1, Math.abs(q)) * 0.85) + high * Math.pow(Math.max(0, 1 - Math.abs(q) ** 3.2), 0.7) * (0.8 + 0.2 * Math.sin(v * 3 + 0.6)) + 0.014 * Math.sin(q * 9 + v * 11) + 0.012 * Math.sin(q * 4 - v * 17) + 0.02;
  const at = (u: number, v: number): V => { const q = u * 2 - 1; return [q * half * (1 + 0.03 * Math.sin(v * 13)), y(q, v), mix(from, to, v) + 0.02 * Math.sin(u * 9)]; }, tone = ['#6b5640', '#5c4a38', '#735d46', '#524233', '#665340', '#5d4c3b'], c1 = new THREE.Color();
  sheet(b, raw, 30, 30, at, (u, v, c) => { const row = v < seams[0] ? 0 : v < seams[1] ? 1 : 2, edge = Math.min(Math.abs(u - 0.5) * 0.95, ...seams.map((s) => Math.abs(v - s) * 1.3)); c.copy(c1.set(tone[row * 2 + (u > 0.5 ? 1 : 0)])).multiplyScalar(1 - 0.45 * ease(0.035, 0.008, edge)); }, 0, 0);
  // Turned back: a roll of fur across the chest.
  sheet(b, raw, 30, 9, (u, v) => { const q = u * 2 - 1, a = v * Math.PI * 1.15 - 0.25, p = at(u, 0.02); return [p[0] * 1.02, p[1] + 0.022 + 0.05 * (1 - Math.cos(a)) * (1 + 0.15 * Math.sin(q * 13)), from - 0.03 + 0.17 * v + 0.03 * Math.sin(a) * -1 + 0.012 * Math.sin(q * 8)]; }, (u, _v, c) => { c.set(u > 0.5 ? BEAVER : DEER); }, 0, 1);
  for (const s of seams) for (let i = 0; i < 13; i++) { const u = 0.06 + i * 0.073, p = at(u, s - 0.008), q = at(u + 0.012, s + 0.008); b.log(cord, [p[0], p[1] + 0.004, p[2]], [q[0], q[1] + 0.004, q[2]], 0.003, '#cbb98c', 0.003, 4); }
}
