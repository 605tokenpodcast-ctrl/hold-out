/**
 * Hides and furs (#296) as they're worked: laced in a frame of poles, raw and wet, then dry and pale, then smoked brown and soft, or gone hard
 * as a board; hung over a pole while they wait; sewn into a curtain for a doorway, and into a robe for the bed. What's raw and wet of a kill
 * (guts.ts) is drawn with the same stuff.
 */
import * as THREE from 'three';
import type { GameState } from '../../src/sim/state';
import hidePic from './art/hide.webp';
import peltPic from './art/pelt.webp';
import peltHigh from './art/pelt_h.webp';
import peltLean from './art/pelt_n.webp';
import { SHADED } from './fur';
import { gearReady, robeLies } from './gear';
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
// ---------- Skin and fur, for what's worked ----------

/** What skins are made of: their bare side, and the fur on the other. */
export interface Skins { bare: THREE.Material; fur: THREE.Material }
const got = new Map<string, THREE.Texture>();
/** One of their pictures. They're fetched when a camp is first built, not before a run: till it's in, it's plain. */
function swatch(name: string, url: string, plain: [number, number, number], data = false): THREE.Texture {
  let t = got.get(name); if (t) return t;
  t = new THREE.DataTexture(new Uint8Array([...plain, 255]), 1, 1) as THREE.Texture; t.needsUpdate = true; if (!data) t.colorSpace = THREE.SRGBColorSpace; got.set(name, t);
  if (typeof Image === 'undefined') return t;
  const im = new Image(); im.src = url;
  // (a picture of its own in the same place: what's drawn with it holds on to it, and the graphics card won't have another size in the old one's room)
  const real = new THREE.Texture(im); real.colorSpace = t.colorSpace; real.wrapS = real.wrapT = THREE.RepeatWrapping; real.anisotropy = 4; void im.decode().then(() => { real.needsUpdate = true; got.set(name, real); for (const f of waiting) f(name, real); }, () => {});
  return t;
}
const waiting = new Set<(name: string, t: THREE.Texture) => void>();
/** Lets the graphics card go of them when a run ends. */
export function freeSkins() { for (const t of got.values()) t.dispose(); waiting.clear(); }
/** How many layers of fur stand on a skin. */
const PILE = 6;
/** How much of a skin a fur picture covers (metres), and how far apart along it (in pictures) the layers' own places are written: nothing's drawn there, they only tell which layer it is. */
const TILE = 0.2, APART = 8;
/** How bright the wet skin in the picture is (../art/hide.py prints it), and its colour. */
const WET_SKIN = 'vec3(0.625, 0.398, 0.348)';
/**
 * Skins laid open. The bare side has the picture of one just off (../art/hide.py), its veins, film and fat: wet it's that very picture, and dried or smoked what's left of it in the
 * skin's own colour. `uv` is where on it each corner is, moved along by 8 for each quarter wet. The other side is real fur (../art/blender/pelt.py), combed hair by hair and drawn in
 * layers, each cut out where the coat reaches it; moved along by 8 for each layer.
 */
export function skinMats(): Skins {
  const H = { value: swatch('hide', hidePic, [205, 170, 162]) }, P = { value: swatch('pelt_h', peltHigh, [255, 255, 255], true) };
  const bare = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    key: 'c-skin', snow: true, lie: [0.55, 0.98], hold: 'mix(0.45, 0.85, smoothstep(0.3, 0.8, normalize(vWN).y)) * smoothstep(0.2, 0.0, gWet)', cut: true, through: 0.3, uniforms: { uHide: H }, vpars: 'varying vec2 vSk; varying vec3 vRP;', vmain: 'vSk = uv; vRP = position;', pars: 'varying vec2 vSk; varying vec3 vRP; uniform sampler2D uHide; float gWet = 0.0; float gSkin = 0.0;',
    shine: { gloss: 'gWet * (0.25 + 0.55 * smoothstep(0.3, 0.75, vnoise(vRP.xy * 23.0 + vRP.z * 17.0))) + 0.04', wet: 0.4 }, glow: SHADED,
    color: `{
      gWet = floor(vSk.x / ${APART}.0 + 0.5) * 0.25; vec3 was = texture2D(uHide, vSk).rgb; float near = 1.0 - smoothstep(3.0, 9.0, distance(vWP, uEye)), l = dot(was, vec3(0.3, 0.59, 0.11)) / 0.46; gSkin = l;
      vec2 q = vRP.xy + vRP.z * vec2(0.31, 0.53); float n = vnoise(q * 5.5 + 3.0), m = vnoise(q * 17.0);
      // Dry: one colour, clouded; the veins still show, and the nap is rubbed this way and that.
      vec3 dry = diffuseColor.rgb * 0.85 * (0.25 + 0.75 * l) * (0.84 + 0.32 * n); dry *= 1.0 + near * ((vnoise(q * 210.0) - 0.5) * 0.2 + (vnoise(vec2(q.x * 62.0 + q.y * 31.0, q.y * 70.0 - q.x * 25.0)) - 0.5) * 0.16 + (m - 0.5) * 0.14);
      vec3 raw_ = was * vec3(0.47, 0.39, 0.37) * mix(vec3(1.0), diffuseColor.rgb / vec3(0.392, 0.188, 0.147), 0.75); diffuseColor.rgb = mix(dry, raw_, smoothstep(0.1, 0.7, gWet)); }`,
  });
  const fur = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: swatch('pelt', peltPic, [188, 188, 188]), normalMap: swatch('pelt_n', peltLean, [128, 128, 255], true), normalScale: new THREE.Vector2(0.75, 0.75), alphaTest: 0.5, alphaToCoverage: true }), {
    key: 'c-fur', snow: true, lie: [0.55, 0.98], hold: 'mix(0.22, 0.8, smoothstep(0.3, 0.8, normalize(vWN).y))', /* (frost only greys it: a beaver stays brown) */ cut: true, rim: 0.25, uniforms: { uPile: P }, pars: 'uniform sampler2D uPile; float gHigh = 1.0;',
    color: `{ float at = floor(vMapUv.x / ${APART}.0 + 0.5); gHigh = texture2D(uPile, vMapUv).r;
      if (at > 0.5) { diffuseColor.a = 0.5 + (gHigh - at * ${(0.92 / PILE).toFixed(4)}) * 4.0; if (diffuseColor.a < 0.2) discard; }
      { vec2 q = vec2(vMapUv.x - at * ${APART}.0, vMapUv.y); float n = vnoise(q * vec2(2.6, 1.3) + 5.0), m = vnoise(q * vec2(9.0, 3.4)); diffuseColor.rgb *= 0.78 + 0.28 * n + 0.2 * m; } // (never one flat colour: it parts here and there)
      diffuseColor.rgb *= 1.45 * mix(0.42, 1.08, smoothstep(0.0, 0.9, (at + 0.6) * ${(1 / PILE).toFixed(4)} / max(gHigh, 0.25))); }`,
    light: '0.45 * max(ndl, 0.0) + 0.55 * smoothstep(-0.3, 1.0, ndl)',
    glow: `${SHADED} if (uSheen > 0.5) { /* (it lies down the slope, wherever that is) */ vec3 n = normalize(vWN), run = vec3(0.0, 1.0, 0.0) - n * n.y; float len = length(run); if (len > 0.1) { vec3 t = normalize(-run / len + normalize(vWN) * (0.12 + 0.3 * (gHigh - 0.5)));
        float s = dot(t, normalize(normalize(uEye - vWP) + uSunD)), lit = min(1.0, dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb * uSunC, vec3(0.33)), 0.004)); s = max(0.0, 1.0 - s * s); outgoingLight += uSunC * lit * 0.5 * smoothstep(0.1, 0.5, len) * gHigh * (pow(s, 60.0) * 0.05 + pow(s, 9.0) * diffuseColor.rgb * 0.7); } }`,
  });
  const mats: Record<string, (t: THREE.Texture) => void> = { hide: (t) => { H.value = t; }, pelt_h: (t) => { P.value = t; }, pelt: (t) => { fur.map = t; }, pelt_n: (t) => { fur.normalMap = t; } }; waiting.add((n, t) => mats[n]?.(t));
  fur.userData.airy = true; return { bare, fur };
}
/** A sheet over 0..1 both ways, as what its corners are. `round`: it's joined up with itself across, spun out from one point to its edge. */
interface Sheet { nu: number; nv: number; at(u: number, v: number): V; paint(u: number, v: number, c: THREE.Color): void; /** Where it is on its picture (for fur in metres: the hair runs down it). */ on(u: number, v: number): [number, number]; round?: boolean; /** Turned over: it's the back that shows. */ back?: boolean }
function laidOut(q: Sheet) {
  const { nu, nv } = q, pos: number[] = [], col: number[] = [], uv: number[] = [], ix: number[] = [], c = new THREE.Color(), w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; pos.push(...q.at(u, v)); c.set(0xffffff); q.paint(u, v, c); col.push(c.r, c.g, c.b); uv.push(...q.on(u, v)); if (i < nu && j < nv) { const k = j * w + i; if (q.back) ix.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); else ix.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; if (q.round) for (let i = 0; i < w; i++) n.setXYZ(i, n.getX(w + i), n.getY(w + i), n.getZ(w + i));
  if (q.round) for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
const moved = (g: THREE.BufferGeometry, by: number) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * by, p.getY(i) + n.getY(i) * by, p.getZ(i) + n.getZ(i) * by); return g; };
/** The bare side, `wet` 0..1. */
export function bareSide(b: Build, mat: THREE.Material, q: Sheet, wet: number, off = 0.002) { const g = moved(laidOut(q), off), uv = g.attributes.uv, by = Math.round(wet * 4) * APART; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + by); b.add(mat, g); }
/** The fur on it, `deep` metres thick: past the skin's edge it reaches out a little further with each layer, and most where the hair runs over it. */
export function furSide(b: Build, mat: THREE.Material, q: Sheet, deep: number, layers = PILE) {
  const base = laidOut(q), w = q.nu + 1, P = base.attributes.position, N = base.attributes.normal, U = base.attributes.uv, out = new Map<number, V>();
  for (let j = 0; j <= q.nv; j++) for (let i = 0; i <= q.nu; i++) {
    const in_ = (q.round ? j === q.nv ? [-w] : [] : [...(j === q.nv ? [-w] : j ? [] : [w]), ...(i === q.nu ? [-1] : i ? [] : [1])]), k = j * w + i; if (!in_.length) continue;
    let x = 0, y = 0, z = 0, run = 0; for (const d of in_) { const a = [0, 1, 2].map((t) => P.getComponent(k, t) - P.getComponent(k + d, t)), l = Math.hypot(...a) || 1; x += a[0] / l; y += a[1] / l; z += a[2] / l; run += (U.getY(k + d) - U.getY(k)) / l * TILE; }
    const far = deep * (0.7 + 1.1 * clamp(run / in_.length)); out.set(k, [x * far, y * far, z * far]);
  }
  for (let t = 0; t < layers; t++) {
    const g = t ? base.clone() : base.clone(), p = g.attributes.position, uv = g.attributes.uv, h = ((t + 0.3) / layers) * deep * 0.5;
    for (let i = 0; i < p.count; i++) { const o = out.get(i), s = t / layers; p.setXYZ(i, P.getX(i) + N.getX(i) * h + (o ? o[0] * s : 0), P.getY(i) + N.getY(i) * h + (o ? o[1] * s : 0), P.getZ(i) + N.getZ(i) * h + (o ? o[2] * s : 0)); uv.setXY(i, U.getX(i) / TILE + Math.round(t * PILE / layers) * APART, U.getY(i) / TILE); }
    b.add(mat, g);
  }
}
/** Whose coat it is: how deep (metres), and its colours over the skin, `x` out from the back (0) to the belly's edge (1), `y` from the neck (1) to the tail (-1). */
interface Coat { deep: number; paint(x: number, y: number, c: THREE.Color): void }
const tint = (...hex: string[]) => hex.map((h) => new THREE.Color(h));
const coats = (() => {
  const [back, dark, leg, belly, tail] = tint('#564c42', '#372f29', '#665540', '#8f8578', '#b5aea2'), [mo, moHump, moLeg] = tint('#4a3a2d', '#5d4a39', '#7d7062'), [white, grey] = tint('#c4c1ba', '#7f7468'), [bv, bvDark, bvEdge] = tint('#47301f', '#281b13', '#6f543c');
  return {
    deer: { deep: 0.018, paint: (x, y, c) => { c.copy(back).lerp(dark, 0.7 * ease(0.16, 0.02, x)).lerp(belly, ease(0.5, 0.64, x) * ease(0.56, 0.4, Math.abs(y + 0.05))).lerp(leg, ease(0.6, 0.78, x) * ease(0.45, 0.6, Math.abs(y))).lerp(tail, ease(-0.84, -0.94, y)); } },
    moose: { deep: 0.03, paint: (x, y, c) => { c.copy(mo).lerp(moHump, ease(0.4, 0.05, x) * ease(-0.2, 0.5, y)).lerp(moLeg, ease(0.62, 0.85, x) * ease(0.45, 0.6, Math.abs(y))); } },
    hare: { deep: 0.022, paint: (x, y, c) => { c.copy(white).lerp(grey, 0.5 * ease(0.55, 0.05, x) * (0.7 + 0.3 * Math.sin(y * 7)) + 0.35 * ease(0.8, 1, Math.abs(y))); } },
    beaver: { deep: 0.021, paint: (x, _y, c) => { c.copy(bv).lerp(bvDark, 0.9 * ease(0.6, 0.05, x)).lerp(bvEdge, ease(0.6, 1, x) * 0.8); } },
  } satisfies Record<string, Coat>;
})();
type Whose = keyof typeof coats;

// ---------- On the frame ----------

export type Frame = NonNullable<GameState['frame']>;
export type State = 'wet' | 'dry' | 'candle' | 'brown' | 'stiff';
/** How the skins on a frame look: wet the day they're scraped, pale once they've dried, the colour of an old candle after a day's smoke, brown after two; or stiff. */
export const frameState = (f: Pick<Frame, 'done' | 'day' | 'stiff'>, day: number): State => (f.stiff && !f.done ? 'stiff' : f.done >= 2 ? 'brown' : f.done >= 1 ? 'candle' : f.day >= day ? 'wet' : 'dry');
export const frameKey = (f: Frame, day: number) => `${f.x},${f.y},${f.hide},${f.pelt},${frameState(f, day)}`;
const LOOK: Record<State, { mid: string; rim: string; wet: number; /** How far it belly out, sags in folds, and curls at its edge. */ belly: number; folds: number; curl: number }> = {
  wet: { mid: '#a8786b', rim: '#7a453d', wet: 0.85, belly: 0.03, folds: 0, curl: 0 }, dry: { mid: '#a19079', rim: '#7a6246', wet: 0.06, belly: 0.012, folds: 0, curl: 0.012 }, candle: { mid: '#8b7553', rim: '#5f472c', wet: 0, belly: 0.02, folds: 0.012, curl: 0 },
  brown: { mid: '#69533c', rim: '#392a1f', wet: 0, belly: 0.045, folds: 0.03, curl: 0 }, stiff: { mid: '#85694a', rim: '#4c3420', wet: 0.22, belly: -0.02, folds: 0, curl: 0.075 },
};
const HIDE: [number, number][] = [[0, 1], [0.17, 0.97], [0.25, 0.8], [0.5, 0.73], [0.86, 0.94], [0.97, 0.76], [0.69, 0.46], [0.6, 0.04], [0.7, -0.42], [0.98, -0.73], [0.87, -0.91], [0.46, -0.8], [0.14, -0.92], [0, -1]];
const PELT: [number, number][] = [[0, 1], [0.24, 0.95], [0.4, 0.72], [0.78, 0.5], [0.95, 0.1], [1, -0.4], [0.8, -0.82], [0.3, -0.98], [0, -1]];
/** The same from the back's line out, by how far along it (-1 the tail, 1 the neck): for one that hangs. */
const HIDE_W: [number, number][] = [[-1, 0.05], [-0.93, 0.1], [-0.9, 0.34], [-0.85, 0.62], [-0.8, 0.98], [-0.68, 1], [-0.58, 0.8], [-0.4, 0.69], [0, 0.6], [0.35, 0.66], [0.5, 0.78], [0.58, 0.97], [0.7, 0.99], [0.76, 0.6], [0.82, 0.36], [0.92, 0.27], [1, 0.2]];
const PELT_W: [number, number][] = [[-1, 0.12], [-0.95, 0.5], [-0.82, 0.8], [-0.4, 1], [0.1, 0.95], [0.5, 0.78], [0.72, 0.42], [0.92, 0.28], [1, 0.12]];
const wideAt = (w: [number, number][], y: number) => { let i = 1; while (i < w.length - 1 && w[i][0] < y) i++; const [a, b] = [w[i - 1], w[i]]; return mix(a[1], b[1], ease(a[0], b[0], y)); };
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
export interface Kit { bark: Stuff; cord: THREE.Material; skins: Skins; pole: string; stand(b: Build, at: V, to: V, r: number, r2: number): void; lash(b: Build, at: V, r: number): void; /** For what has smouldered at its foot. */ char: Stuff }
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
  const skin = (cx: number, cy: number, hw: number, hh: number, half: [number, number][], laces: number, box: [number, number, number, number], whose: Whose, seed: number) => {
    const per = 4, n = laces * per, edge = outline(half, n), mid = new THREE.Color(look.mid), rim = new THREE.Color(look.rim), hair = coats[whose], rings = 7, spot = (u: number, v: number) => { const e = edge[Math.round((1 - u) * n) % n], w = f_(v); return [e.x * w, e.y * w] as const; }, f_ = (v: number) => 1 - (1 - v) ** 1.6;
    // Drawn out to a point at each lace, and in between.
    const at = (u: number, v: number): V => {
      const i = Math.round((1 - u) * n) % n, e = edge[i], w = f_(v), pull = 1 - (0.5 - 0.5 * Math.cos((i / per) * Math.PI * 2)) * 0.055 * w ** 4, x = e.x * hw * w * pull, y = e.y * hh * w * pull, a = u * Math.PI * 2;
      return on(cx + x, cy + y - look.folds * 0.8 * (1 - w * w), 0.02 + look.belly * (1 - w * w) + look.folds * w * (1 - w) * 3.2 * Math.sin(x * 19 / hw * 0.6 + y * 3 + seed) + look.curl * w ** 5 * (0.55 + 0.75 * Math.sin(a * 3 + seed)));
    };
    const paint = (_u: number, v: number, c: THREE.Color) => { c.copy(mid).lerp(rim, ease(0.5, 1, f_(v)) * 0.85); };
    bareSide(b, K.skins.bare, { nu: n, nv: rings, at, paint, round: true, on: (u, v) => { const [x, y] = spot(u, v); return [0.5 + x * 0.49, 0.5 + y * 0.49]; } }, look.wet);
    furSide(b, K.skins.fur, { nu: n, nv: rings, at, round: true, back: true, paint: (u, v, c) => { const [x, y] = spot(u, v); hair.paint(Math.abs(x), y, c); }, on: (u, v) => { const [x, y] = spot(u, v); return [x * hw, y * hh]; } }, hair.deep, 4);
    for (let k = 0; k < laces; k++) {
      const e = edge[k * per], x = cx + e.x * hw * 0.975, y = cy + e.y * hh * 0.975, slack = look.folds * 0.7 * r(), dx = x - cx, dy = y - cy, tx = dx > 0 ? (box[1] - cx) / dx : dx < 0 ? (box[0] - cx) / dx : 99, ty = dy > 0 ? (box[3] - cy) / dy : dy < 0 ? (box[2] - cy) / dy : 99, t = Math.min(tx, ty), px = cx + dx * t, py = cy + dy * t;
      const p = on(x, y, 0.026), q = on(px, py, 0.045), m: V = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - slack, (p[2] + q[2]) / 2]; b.log(K.cord, p, m, 0.0048, '#c9b283', 0.0048, 4).log(K.cord, m, q, 0.0048, '#c9b283', 0.0048, 4);
    }
  };
  if (f.hide) { const [hw, hh] = hideSize(f.hide), edge = cols ? W - cols * 0.48 : W; skin(hideX, LOW + H / 2, hw, hh, HIDE, 26, [-W, edge, LOW, top], f.hide > 2 ? 'moose' : 'deer', f.hide); }
  for (let i = 0; i < f.pelt; i++) { const c = Math.floor(i / 2), n = Math.min(2, f.pelt - c * 2), cx = W - cols * 0.48 + 0.24 + c * 0.48, h = H / n, cy = LOW + h * ((i % 2) + 0.5); skin(cx, cy, 0.165, 0.27, PELT, 12, [cx - 0.24, cx + 0.24, LOW, top], f.pelt % 2 ? 'hare' : 'beaver', i + 5); }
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
  /** One laid over it by the middle, tail down in front: `half` its half width, `front` and `back` how far it comes down, `out` which side shows, `soft` how deep its folds are. */
  const over = (whose: Whose, shape: [number, number][], half: number, front: number, back: number, out: 'fur' | 'bare', look: { mid: string; rim: string; wet: number }, soft: number, seed: number) => {
    const R = 0.042, len = front + back, cx = x + half * 0.84, mid = new THREE.Color(look.mid), rim = new THREE.Color(look.rim), hair = coats[whose], big = half > 0.2, nu = big ? 12 : 8, nv = big ? 28 : 22, wide = (v: number) => wideAt(shape, v * 2 - 1);
    const at = (u: number, v: number): V => {
      const q = u * 2 - 1, e = q * wide(v) * (1 + (big ? 0.035 : 0.06) * Math.sin(v * 41 + seed + q * 2)), s = v * len - front, a = Math.min(1, Math.abs(s) / (R * 1.57)), way = s < 0 ? 1 : -1, past = Math.max(0, Math.abs(s) - R * 1.57), limp = ease(0.5, 1, Math.abs(e)) * ease(0.02, 0.3, past), down = past + limp * half * 0.34, fold = 0.5 + 0.5 * Math.sin(e * 6.5 + seed + (way > 0 ? 0 : 2));
      return [cx - e * half * (0.84 - 0.1 * limp) + 0.014 * Math.sin(v * 15 + seed) + 0.008 * Math.sin(v * 37 + e * 3), Y + 0.006 + R * Math.cos(a * 1.57) - down, way * (R * Math.sin(a * 1.57) + 0.012 + down * 0.05 + soft * down * fold + limp * 0.05 * Math.sin(seed * 3 + e * 4))];
    };
    const spot = (u: number, v: number) => [(u * 2 - 1) * wide(v), v * 2 - 1] as const, both = { nu, nv, at };
    bareSide(b, K.skins.bare, { ...both, back: out === 'fur', on: (u, v) => { const [e, y] = spot(u, v); return [0.5 + e * 0.49, 0.5 + y * 0.49]; }, paint: (u, v, c) => { const e = Math.max(Math.abs(u * 2 - 1), Math.abs(v * 2 - 1)); c.copy(mid).lerp(rim, ease(0.8, 1, e) * 0.8); } }, look.wet);
    furSide(b, K.skins.fur, { ...both, back: out !== 'fur', on: (u, v) => [cx - at(u, v)[0], v * len], /* (the hair hangs straight, however its edge runs) */ paint: (u, v, c) => { const [e, y] = spot(u, v); hair.paint(Math.abs(e), y, c); } }, hair.deep);
  };
  for (let i = 0; i < k.raw; i++, x += PITCH.hide) over('deer', HIDE_W, 0.42, 0.9 - i * 0.07, 0.7, 'fur', LOOK.wet, 0.05, i * 3 + 1);
  for (let i = 0; i < k.hide; i++, x += PITCH.hide) over('deer', HIDE_W, 0.41, 0.84 + i * 0.05, 0.72, 'bare', LOOK.brown, 0.11, i * 3 + 2);
  for (let i = 0; i < k.furRaw; i++, x += PITCH.fur) over(i % 2 ? 'beaver' : 'hare', PELT_W, 0.17, 0.42 + i * 0.03, 0.33, 'fur', LOOK.wet, 0.03, i * 3 + 4);
  for (let i = 0; i < k.fur; i++, x += PITCH.fur) over(i % 2 ? 'hare' : 'beaver', PELT_W, 0.175, 0.44 - i * 0.03, 0.36, 'fur', LOOK.dry, 0.06, i * 3 + 5);
}

// ---------- A curtain in the doorway, a robe on the bed ----------

/** How each doorway is hung: half its width at the top and at the bottom, and how high (metres). */
export const DOORWAY = { cabin: { top: 0.5, foot: 0.52, high: 1.86 }, aframe: { top: 0.56, foot: 0.98, high: 1.52 }, debris: { top: 0.5, foot: 0.56, high: 0.98 } } as const;
export type Hung = keyof typeof DOORWAY;
/** Two hides sewn edge to edge and laced to a pole, with stones in the hem: its pole at the origin, the skin to the front (+z) and the hair to the back. */
export function curtain(b: Build, K: Pick<Kit, 'bark' | 'cord' | 'skins' | 'pole'>, type: Hung, seed: number) {
  const D = DOORWAY[type], r = rand(seed * 13 + 5), skin = new THREE.Color('#64513d'), dark = new THREE.Color('#35281e'), t = r() * 6;
  const at = (u: number, v: number): V => { const q = u * 2 - 1, half = mix(D.top, D.foot, v), hem = 0.022 * Math.sin(u * 11 + t) + 0.02 * Math.cos(u * 23); return [q * half, -0.02 - v * (D.high - 0.05 + hem), (0.014 + 0.026 * v) * Math.sin(q * 8.5 + t + v * 0.8) + 0.008 * Math.sin(q * 21 + v * 2) + 0.028 * ease(0.93, 1, v) * (0.5 + 0.5 * Math.sin(u * 31))]; };
  const paint = (u: number, v: number, c: THREE.Color) => { const q = Math.abs(u * 2 - 1); c.copy(skin).lerp(dark, clamp(ease(0.86, 1, q) * 0.6 + ease(0.9, 1, v) * 0.55 + ease(0.035, 0.012, q) * 0.8 + 0.18 * Math.sin(v * 5 + (u > 0.5 ? 2 : 0) + t))); c.multiplyScalar((u > 0.5 ? 0.88 : 1) * (0.86 + 0.2 * Math.sin((u * 2 - 1) * 8.5 + t + v * 0.8) + 0.07 * Math.sin(u * 27 + v * 3))); }; // (its folds, which a dull day hardly shows)
  const on = (u: number, v: number) => [Math.abs(u * 2 - 1), 1 - v * 2] as const;
  bareSide(b, K.skins.bare, { nu: 40, nv: 18, at, paint, on: (u, v) => { const [x, y] = on(u, v); return [u > 0.5 ? 0.5 + x * 0.32 : 0.5 - x * 0.32, 0.5 + y * 0.34]; } }, 0, 0.004);
  furSide(b, K.skins.fur, { nu: 40, nv: 18, at, back: true, on: (u, v) => [u * 2 * D.top, -v * D.high], paint: (u, v, c) => { const [x, y] = on(u, v); coats.deer.paint(Math.abs(x - 0.5) * 1.1, y * 0.4, c); c.multiplyScalar((u > 0.5 ? 0.88 : 1) * (1 - 0.3 * ease(0.06, 0.02, x))); } }, 0.014, 4);
  const P = at(0.5, 0.5)[2]; for (let i = 0; i < 15; i++) { const y = -0.07 - i * (D.high - 0.14) / 14; b.log(K.cord, [-0.022, y, P + 0.012], [0.022, y - 0.022, P + 0.012], 0.0035, '#cbb98c', 0.0035, 4); } // the seam
  b.log(K.bark, [-D.top - 0.13, 0, 0], [D.top + 0.13, 0.01, 0], 0.027, K.pole, 0.024); const n = Math.round(D.top * 16); for (let i = 0; i <= n; i++) { const x = mix(-D.top + 0.03, D.top - 0.03, i / n); b.log(K.cord, [x, -0.05, 0.02], [x + 0.03, 0.03, 0.012], 0.0045, '#c9b283', 0.0045, 4).log(K.cord, [x + 0.03, 0.03, 0.012], [x + 0.045, -0.045, -0.02], 0.0045, '#c9b283', 0.0045, 4); }
}
/** How far it swings (radians) in the wind (0..1): heavy, so slow and little; never quite the same twice. `sheltered`: with a door shut before it. */
export const swayOf = (t: number, wind: number, sheltered = false) => { const k = clamp(wind) * (sheltered ? 0.05 : 1); return k * (0.035 * Math.sin(t * 0.83) + 0.022 * Math.sin(t * 1.37 + 1.1) + 0.03 * Math.max(0, Math.sin(t * 0.31 + 2)) ** 3); };

/** The robe over your bed (its length `L`, its top at `lift`), fur side in: skins sewn four-square, turned back at the head to show the fur. */
export function robe(b: Build, skins: Skins, cord: THREE.Material, L: number, lift: number, padded: boolean) {
  const from = -L * 0.2, to = L * 0.5 + 0.045, half = 0.47, high = padded ? 0.245 : 0.09, seams = [0.36, 0.7];
  const y = (q: number, v: number) => (lift * (1 - ease(0.62, 1, Math.abs(q)) * 0.85) + high * Math.pow(Math.max(0, 1 - Math.abs(q) ** 3.2), 0.7) * (padded ? 0.93 + 0.07 * Math.sin(v * 3 + 0.6) : 0.8 + 0.2 * Math.sin(v * 3 + 0.6)) + 0.014 * Math.sin(q * 9 + v * 11) + 0.012 * Math.sin(q * 4 - v * 17)) * (1 - 0.9 * ease(0.955, 1, v)) + 0.02 + 0.035 * ease(0.8, 0.94, v) * ease(1, 0.955, v) * (1 - Math.abs(q) ** 3); // (it hangs down over the foot)
  const lies = gearReady() ? robeLies(!padded) : null; // as it fell in Blender (../art/blender/bedding), once that's come
  const at = (u: number, v: number): V => { if (lies) { const p = lies(u, v); return [p[0], p[1] + lift + 0.014, p[2]]; } const q = u * 2 - 1; return [q * half * (1 + 0.03 * Math.sin(v * 13)), y(q, v), mix(from, to, v) + 0.02 * Math.sin(u * 9) * (1 - v)]; }, tone = ['#6b5640', '#5c4a38', '#735d46', '#524233', '#665340', '#5d4c3b'], c1 = new THREE.Color();
  bareSide(b, skins.bare, { nu: 30, nv: 30, at, on: (u, v) => [0.1 + 0.8 * u, 0.9 - 0.8 * v], paint: (u, v, c) => { const row = v < seams[0] ? 0 : v < seams[1] ? 1 : 2, edge = Math.min(Math.abs(u - 0.5) * 0.95, ...seams.map((s) => Math.abs(v - s) * 1.3)); c.copy(c1.set(tone[row * 2 + (u > 0.5 ? 1 : 0)])).multiplyScalar(1 - 0.45 * ease(0.035, 0.008, edge)); } }, 0);
  // Turned back: a fold of fur across the chest.
  furSide(b, skins.fur, { nu: 30, nv: 9, on: (u, v) => [u * 2 * half, -v * 0.26], at: (u, v) => { const q = u * 2 - 1, a = v * 4.3 - 0.55, p = at(u, 0.03), R = 0.05 * (1 + 0.14 * Math.sin(q * 13) + 0.1 * Math.sin(q * 31)); return [p[0] * 1.02, p[1] + 0.012 + R * Math.sin(a), (lies ? p[2] + 0.03 : from + 0.075) - R * 1.7 * Math.cos(a) + 0.014 * Math.sin(q * 8)]; }, paint: (u, v, c) => { if (u > 0.5) coats.beaver.paint(0.3 + 0.3 * Math.sin(u * 9), v, c); else coats.deer.paint(Math.abs(u - 0.25) * 1.6, 0, c); } }, 0.022);
  for (const s of seams) for (let i = 0; i < 13; i++) { const u = 0.06 + i * 0.073, p = at(u, s - 0.008), q = at(u + 0.012, s + 0.008); b.log(cord, [p[0], p[1] + 0.004, p[2]], [q[0], q[1] + 0.004, q[2]], 0.003, '#cbb98c', 0.003, 4); }
}
