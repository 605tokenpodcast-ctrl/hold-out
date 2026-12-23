/**
 * The animals' bodies: skinned shapes sculpted by ../art/beasts.py, with fur drawn as a few thin layers of
 * strands over the skin, and the joints that walk, trot, gallop, bound, flap and look about. ../src/animals.ts
 * decides what each of them does.
 */
import * as THREE from 'three';
import type { CritterKind } from '../../src/game/critter-spots';
import file from './art/beasts.bin?url';
import lie from './art/lie.json';
import { U, clamp, patch } from './kit';
import { DETAIL, JOINTED, groupShape, loadModel, model, modelReady, picture, ranged, seat, type AnimalModel } from './models';
import { packed } from './packed';

export type Beast = CritterKind | 'bear' | 'deer' | 'wolf' | 'jay' | 'raven' | 'grouse';

interface Head { name: Beast; corners: number; runs: [number, number, number]; size: number; hair: number; bones: [string, number, number, number, number, number, number, number][] }
interface Shape { head: Head; body: THREE.BufferGeometry; folded: THREE.BufferGeometry | null; spread: THREE.BufferGeometry | null }

const shapes = new Map<Beast, Shape>();
let coming: Promise<void> | null = null;

/** Reads the packed file (its layout is at the bottom of beasts.py). */
export function unpack(b: Uint8Array): Shape[] {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), heads = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Head[];
  let at = 4 + n;
  const take = (bytes: number) => { const s = b.slice(at, at + bytes); at += bytes; return s; };
  return heads.map((head) => {
    const c = head.corners, k = head.runs[0] + head.runs[1] + head.runs[2];
    const pos = Float32Array.from(new Int16Array(take(c * 6).buffer), (v) => v / 32767 * head.size), index = new Uint16Array(take(k * 2).buffer), normal = new Int8Array(take(c * 3).buffer), rgb = take(c * 3), bone = take(c * 4), weight = take(c * 4), hair = new Int8Array(take(c * 3).buffer), stuff = take(c);
    at += -(at - 4 - n) & 3;
    const col = new Float32Array(c * 3), q = new THREE.Color();
    for (let i = 0; i < c; i++) q.setRGB(rgb[i * 3] / 255, rgb[i * 3 + 1] / 255, rgb[i * 3 + 2] / 255, THREE.SRGBColorSpace).toArray(col, i * 3);
    const at0 = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(normal, 3, true), color: new THREE.BufferAttribute(col, 3), skinIndex: new THREE.BufferAttribute(bone, 4), skinWeight: new THREE.BufferAttribute(weight, 4, true), aHair: new THREE.BufferAttribute(hair, 3, true), aStuff: new THREE.BufferAttribute(stuff, 1) };
    let from = 0;
    const [body, folded, spread] = head.runs.map((r) => {
      const ix = index.subarray(from, from + r); from += r;
      if (!r) return null;
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(at0)) g.setAttribute(name, a);
      g.setIndex(new THREE.BufferAttribute(ix, 1));
      return g;
    });
    return { head, body: body!, folded, spread };
  });
}

/** Fetches the bodies (once they're in, never again), and the models of those you may meet at any time; the rest come when they're asked for. */
export function loadBeasts(): Promise<void> {
  return coming ??= Promise.all([packed(file), ...(['deer', 'moose', 'grouse', 'jay'] as const).map(loadModel)]).then(([b]) => { for (const s of unpack(b)) shapes.set(s.head.name, s); }).catch(() => { coming = null; }); // the next sighting tries again
}
/** Whether the animals can be drawn: any of them, or one kind as well as it can be (`as`: what's left of it). Asking sends for what isn't there. */
export function beastsReady(kind?: Beast, as?: Left | null): boolean {
  if (!shapes.size) { if (kind) void loadBeasts(); return false; }
  const name = as ?? kind;
  return !name || !(as || name in BUILT) || modelReady(name as AnimalModel);
}
/** How they lie (../art/blender/lay.py): each joint's turn, how high the middle of the body is off the ground, and how far up the standing body that middle is. */
export const LIES: Record<'moose' | 'deer', { up: number; back: number; turn: Record<string, number[]> }> = lie;
const _q = new THREE.Quaternion();
/** What's left of a moose or a deer that's been eaten from. */
export type Left = 'moosecut' | 'moosebare' | 'deercut' | 'deerbare';

/** How many layers of strands coats are drawn with just now (0 to MOST); the pace steps and "Graphics: fast" turn it down. */
export const FUR = { layers: 6 };
const MOST = 6;

/** Strands to the metre, and how white the coat is: the hares here have "already gone white" (SIGHTS), snow or none. */
const COAT: Partial<Record<Beast, { fine: number; white?: number }>> = { moose: { fine: 120 }, deer: { fine: 190 }, bear: { fine: 125 }, wolf: { fine: 200 }, fox: { fine: 260 }, hare: { fine: 340, white: 0.95 }, otter: { fine: 330 }, owl: { fine: 220 }, jay: { fine: 480 }, eagle: { fine: 260 }, raven: { fine: 400 }, grouse: { fine: 330 }, loon: { fine: 300 } };

/** One layer of strands: how far out it stands (0 skin, 1 the tips), and whether it's on the folded wings. */
interface Shell { mesh: THREE.SkinnedMesh; layer: number; out: { value: number }; folded: boolean }
interface Look { show: { value: number }; shine: { value: number }; white: { value: number } }
function coat(kind: Beast, hair: number, w: Look, out?: { value: number }): THREE.MeshLambertMaterial {
  const C = COAT[kind]!, bird = !['moose', 'deer', 'bear', 'wolf', 'fox', 'hare', 'otter'].includes(kind);
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: bird && !out ? THREE.DoubleSide : THREE.FrontSide }), {
    key: out ? 'beast-hair' : bird ? 'beast-bird' : 'beast', rim: out ? 0.35 : 0.7, uniforms: { uHair: { value: hair }, uLayer: out ?? { value: 0 }, uFine: { value: C.fine }, uShow: w.show, uShine: w.shine, uWhite: w.white },
    vpars: 'attribute vec3 aHair; attribute float aStuff; uniform float uHair, uLayer; varying vec3 vOP; varying vec3 vLie; varying float vStuff;',
    // The layers stand off the skin, each lying over further than the one below.
    vmain: `vOP = position; vLie = aHair * uHair; vStuff = aStuff;
      transformed += normal * length(vLie) * uLayer * 0.42 + vLie * uLayer * uLayer * 0.95;
      ${JOINTED}`,
    pars: `uniform float uLayer, uFine, uShow, uShine, uWhite; varying vec3 vOP; varying vec3 vLie; varying float vStuff;
      float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1137, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`,
    color: `{ if (uShow < 0.999 && uShow <= dither(gl_FragCoord.xy)) discard;
      float len = length(vLie), far = distance(vWP, uEye);
      if (uLayer > 0.0) {
        if (len < 0.0015) discard;
        float s = h31(floor(vOP * uFine)), tuft = vnoise(vOP.zy * uFine * 0.16 + vOP.x * uFine * 0.13);
        if (s * 0.75 + tuft * 0.35 < uLayer * 0.92) discard;
        diffuseColor.rgb *= (0.62 + 0.55 * uLayer) * (0.82 + 0.36 * s);
      } else if (len > 0.0005) {
        // On the skin itself: streaks the way the hair lies.
        vec3 d = vLie / len, a = normalize(cross(d, abs(d.x) < 0.8 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), b = cross(d, a);
        float f = uFine * 0.8, k = 1.0 - smoothstep(6.0, 18.0, far), n = vnoise(vec2(dot(vOP, a) * f + dot(vOP, d) * f * 0.1, dot(vOP, b) * f + dot(vOP, d) * f * 0.14));
        diffuseColor.rgb *= 1.0 + (n - 0.5) * 0.7 * k;
      }
      diffuseColor.rgb *= 0.9 + 0.2 * vnoise(vOP.zy * 9.0 + vOP.x * 7.0);
      if (vStuff > 3.5) { vec2 g = fract(vOP.xz * 38.0 + vec2(floor(vOP.z * 38.0) * 0.5, 0.0)) - 0.5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.82, 0.82), 1.0 - smoothstep(0.2, 0.27, max(abs(g.x), abs(g.y)))); }
      if (uWhite > 0.0 && vStuff < 1.5) { float l = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.76, 0.78) * (0.55 + 0.45 * smoothstep(0.01, 0.12, l)), uWhite * smoothstep(0.012, 0.03, l)); } }`,
    glow: `if (abs(vStuff - 2.0) < 0.5) { vec3 v = normalize(uEye - vWP); outgoingLight += (uSkyC + 0.05) * pow(max(dot(reflect(-v, normalize(vWN)), vec3(0.3, 0.87, 0.39)), 0.0), 24.0) * 0.9 + diffuseColor.rgb * uShine; }`,
  });
}

/**
 * The ones built in Blender (models.ts): hide, eyes, and a coat of real locks or feathers in place of the thin layers. `wet`: what shines
 * besides the eyes; `eye`: their colour; `lit`: what they throw back at the fire; `coat`: how far off (metres) it's still drawn; `near`: how
 * close all the detail shows, and half of it. A bird's folded wings are parts of their own, `wing` and `wingcoat`, its open ones are `spread`, and
 * its tail is `tail`; those two are drawn from however far off.
 */
type Built = 'moose' | 'bear' | 'deer' | 'wolf' | 'fox' | 'hare' | 'otter' | 'owl' | 'grouse' | 'jay' | 'loon';
interface Look3 { eyes?: string; wet?: string; eye: number; lit: string; coat: number; near?: [number, number]; bird?: boolean; /** Fur that takes no shine: it's soot-dark, and any gleam makes it look like plastic (#195). */ matte?: boolean }
const BUILT: Record<Built, Look3> = {
  moose: { eyes: 'eyes', eye: 0x0a0705, lit: '0.09, 0.075, 0.05', coat: 60 }, bear: { wet: 'nose', eye: 0x1b0f08, lit: '0.69, 0.36, 0.07', coat: 50, matte: true },
  deer: { eye: 0x0b0705, lit: '0.09, 0.08, 0.055', coat: 40 }, wolf: { wet: 'nose', eye: 0x8a5a1e, lit: '0.5, 0.42, 0.15', coat: 40 },
  fox: { wet: 'nose', eye: 0x8a4c14, lit: '0.45, 0.42, 0.2', coat: 32, near: [6, 16] }, hare: { eye: 0x120a06, lit: '0.3, 0.1, 0.06', coat: 24, near: [5, 13] }, otter: { wet: 'nose', eye: 0x0a0706, lit: '0.1, 0.08, 0.05', coat: 28, near: [6, 15] },
  owl: { wet: 'pupil', eye: 0xd9a21c, lit: '0.3, 0.2, 0.05', coat: 34, near: [7, 18], bird: true }, grouse: { eye: 0x0a0706, lit: '0.05, 0.04, 0.03', coat: 34, near: [6, 18], bird: true },
  jay: { eye: 0x070505, lit: '0.04, 0.04, 0.04', coat: 18, near: [4, 11], bird: true }, loon: { eye: 0x9c1216, lit: '0.2, 0.03, 0.03', coat: 30, near: [6, 16], bird: true },
};
const builtShapes = new Map<string, THREE.BufferGeometry>();
function builtParts(kind: Beast, bones: string[] | null, bull: boolean, as?: Left): [string, THREE.BufferGeometry][] | null {
  const B = BUILT[kind as Built], name = as ?? kind as Built, s = B && model(name);
  if (!s) return null;
  if (bones && s.bones.some((b, i) => b !== bones[i])) seat(s, bones);
  return ['hide', 'coat', 'eyes', 'eye', 'wing', 'wingcoat', 'tail', 'spread', ...(B.wet ? [B.wet] : []), ...(bull ? ['antler'] : [])].filter((n) => s.groups.has(n)).map((n) => { const key = `${name} ${n}`; let g = builtShapes.get(key); if (!g) builtShapes.set(key, g = groupShape(s.groups.get(n)!)); return [n, g]; });
}
function builtMat(kind: Built, part: string, w: Look, plain?: { value: number }, as?: Left): THREE.Material {
  const B = BUILT[kind], name = as ?? kind, pale = kind === 'grouse' ? 'float l = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.76, 0.78) * (0.5 + 0.5 * smoothstep(0.02, 0.2, l)), uWhite * smoothstep(0.012, 0.05, l));' : ''; // a ptarmigan
  const show = { uniforms: { uShow: w.show, uShine: w.shine, uWhite: w.white }, vmain: JOINTED, pars: 'uniform float uShow, uShine, uWhite;', color: `if (uShow < 0.999 && uShow <= dither(gl_FragCoord.xy)) discard; ${pale}` }, sort = pale ? '-pale' : '';
  if (part === 'eyes' || part === 'eye') return patch(new THREE.MeshLambertMaterial({ color: B.eye }), { ...show, key: `${kind}-eyes`, shine: { gloss: '0.95' }, glow: `outgoingLight += vec3(${B.lit}) * uShine;` });
  if (part === B.wet) return patch(new THREE.MeshLambertMaterial({ color: 0x0c0909 }), { ...show, key: 'beast-nose', shine: { gloss: '0.7' } });
  if (part === 'coat' || part === 'wingcoat' || part === 'tail' || part === 'spread') return patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture(B.bird ? 'feather' : 'tuft'), side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true }), { ...show, key: `moose-coat${sort}`, soft: true, rim: as ? 0.12 : B.matte ? 0.2 : B.bird ? 0.25 : 0.45 });
  return patch(new THREE.MeshLambertMaterial({ map: picture(name), normalMap: picture(`${name}_n`) }), { ...show, plain, key: `moose${sort}`, rim: as ? 0.08 : B.matte ? 0.3 : 0.7, shine: as ? undefined : { wet: B.matte ? 0.12 : 0.4 } });
}
/**
 * What's left of one that's down for good (#192), as it lies, with no joints, since nothing moves it: its trunk at the middle, the ground at y = 0.
 * `fur` draws its coat from near enough, if the pace allows.
 */
export function remains(kind: 'moose' | 'deer', as: Left): { root: THREE.Group; fur: () => void; dispose: () => void } | null {
  const plain = { value: 0 }, look: Look = { show: { value: 1 }, shine: { value: 0 }, white: { value: 0 } }, made = builtParts(kind, null, true, as), root = new THREE.Group(); if (!made) return null;
  const away = () => U.eye.value.distanceTo(root.position), far = () => { const d = away(); return Math.max(DETAIL.least, d < 9 ? 0 : d < 26 ? 1 : 2); }, mats: THREE.Material[] = []; let coat: THREE.Mesh | null = null;
  for (const [part, g] of made) {
    const m = builtMat(kind, part, look, part === 'hide' ? plain : undefined, as), o = ranged(new THREE.Mesh(g, m), far, 9, part === 'hide' ? plain : undefined);
    mats.push(m); root.add(o); o.receiveShadow = true; o.castShadow = part === 'hide'; if (part === 'coat') coat = o;
  }
  return { root, fur: () => { if (coat) coat.visible = FUR.layers > 0 && away() < BUILT[kind].coat; }, dispose: () => { root.removeFromParent(); for (const m of mats) m.dispose(); } };
}


interface Leg { bones: THREE.Bone[]; hind: boolean; side: number; p: [number, number][]; len: number[]; ang: number[]; bend: number }
/** How each kind of four-footed animal goes: strides a second when slow and per m/s more, speeds (m/s) it breaks into a trot and a gallop, how high it lifts its feet, how much its back works. */
interface Gait { f0: number; f1: number; trot: number; run: number; lift: number; flex: number; /** A hare: both hind feet together, flat on the ground from toe to heel. */ bound?: boolean }
const GAIT: Partial<Record<Beast, Gait>> = {
  moose: { f0: 0.5, f1: 0.2, trot: 2.4, run: 9, lift: 0.2, flex: 0.05 }, deer: { f0: 0.7, f1: 0.24, trot: 2, run: 5, lift: 0.13, flex: 0.14 }, bear: { f0: 0.5, f1: 0.3, trot: 3, run: 4.5, lift: 0.09, flex: 0.12 },
  wolf: { f0: 0.9, f1: 0.34, trot: 1.5, run: 5.5, lift: 0.075, flex: 0.17 }, fox: { f0: 1.1, f1: 0.42, trot: 1.2, run: 4.6, lift: 0.055, flex: 0.2 }, hare: { f0: 1.5, f1: 0.24, trot: 0.2, run: 0.4, lift: 0.045, flex: 0.3, bound: true }, otter: { f0: 1.3, f1: 0.7, trot: 0.9, run: 2, lift: 0.03, flex: 0.26 },
};
/** When each foot lands in the stride (hind left, hind right, fore left, fore right), and the share of it on the ground. */
const WALK = [0, 0.5, 0.25, 0.75], TROT = [0, 0.5, 0.5, 1], RUN = [0, 0.13, 0.52, 0.66], BOUND = [0, 0.04, 0.5, 0.62];
/** How far the head hangs from the way it was sculpted. */
const HANG: Partial<Record<Beast, number>> = { moose: -0.32, deer: -0.3, fox: -0.12, wolf: -0.12, bear: -0.18 };
const angle = (y: number, z: number) => Math.atan2(z, y);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Creature {
  readonly root = new THREE.Group();
  /** The way it holds itself; ../src/animals.ts sets these and `update` eases into them. */
  want = { yaw: 0, nod: 0, down: 0, sway: 0 };
  private now = { yaw: 0, nod: 0, down: 0, sway: 0 };
  private bones: Record<string, THREE.Bone> = {}; private list: THREE.Bone[];
  private legs: Leg[] = []; private phase = Math.random(); private speed = 0; private t = Math.random() * 60; private flick = [0, 0, 1, 2];
  private folded: THREE.SkinnedMesh | null = null; private wings: THREE.SkinnedMesh | null = null; private hair: Shell[] = []; private locks: THREE.SkinnedMesh[] = []; private down: THREE.SkinnedMesh | null = null;
  private mats: THREE.Material[] = []; private skeleton: THREE.Skeleton;
  private rest: number;
  readonly look: Look = { show: { value: 1 }, shine: { value: 0 }, white: { value: 0 } };

  /** `cow`: a moose without antlers, as the ones you spot are; a kill is a bull. */
  constructor(readonly kind: Beast, cow = false) {
    const s = shapes.get(kind)!, H = s.head, plain = { value: 0 }, made = builtParts(kind, H.bones.map((b) => b[0]), !cow);
    this.list = H.bones.map(([name]) => { const o = new THREE.Bone(); o.name = name; return this.bones[name] = o; });
    const at = H.bones.map(([, , x, y, z]) => new THREE.Vector3(x, y, z)), skin = made ? builtMat(kind as Built, 'hide', this.look, plain) : coat(kind, H.hair, this.look), body = new THREE.SkinnedMesh(made ? made[0][1] : s.body, skin);
    H.bones.forEach(([, p], i) => { if (p < 0) { this.list[i].position.copy(at[i]); body.add(this.list[i]); } else { this.list[i].position.copy(at[i]).sub(at[p]); this.list[p].add(this.list[i]); } });
    this.rest = this.list[0].position.y;
    body.updateMatrixWorld(true);
    const bones = this.skeleton = new THREE.Skeleton(this.list);
    body.bind(bones); this.root.add(body); this.mats.push(skin);
    const more = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.SkinnedMesh(g, m); o.bind(bones, body.matrixWorld); o.frustumCulled = false; this.root.add(o); return o; };
    body.frustumCulled = false; body.castShadow = body.receiveShadow = true;
    if (made) {
      // Half as detailed from where you'd watch one, less again further off, and never more than the pace allows (a bird is so light that up close it always keeps half).
      const [close, mid] = BUILT[kind as Built].near ?? [9, 26], far = () => { const d = U.eye.value.distanceTo(this.root.position); const k = Math.max(DETAIL.least, d < close ? 0 : d < mid ? 1 : 2); return BUILT[kind as Built].bird && d < mid ? Math.min(k, 1) : k; };
      ranged(body, far, 9, plain);
      for (const [part, g] of made.slice(1)) {
        const hide = part === 'antler' || part === 'wing', m = hide ? skin : builtMat(kind as Built, part, this.look), own = part === 'tail' || part === 'spread', o = own ? more(g, m) : ranged(more(g, m), far, 9, hide ? plain : undefined);
        if (!hide) this.mats.push(m);
        o.receiveShadow = true; o.castShadow = hide || own;
        if (part === 'coat' || part === 'wingcoat') this.locks.push(o);
        if (part === 'spread') this.wings = o; else if (part === 'wing') this.folded = o; else if (part === 'wingcoat') this.down = o;
      }
    } else if (s.folded && !cow) { this.folded = more(s.folded, skin); this.folded.castShadow = this.folded.receiveShadow = true; }
    if (s.spread && !this.wings) { this.wings = more(s.spread, skin); this.wings.castShadow = true; }
    // All the layers are made, and `fur` picks how many to draw, so a coat can thin and thicken while the animal's out.
    if (H.hair > 1e-3 && !made) for (let layer = 1; layer <= MOST; layer++) {
      const out = { value: 0 }, m = coat(kind, H.hair, this.look, out), shell = (g: THREE.BufferGeometry, folded: boolean) => { const mesh = more(g, m); mesh.receiveShadow = true; this.hair.push({ mesh, layer, out, folded }); };
      this.mats.push(m); shell(s.body, false);
      if (s.folded && kind !== 'loon' && kind !== 'moose') shell(s.folded, true);
    }
    for (const [k, side, hind] of [['HL', -1, true], ['HR', 1, true], ['FL', -1, false], ['FR', 1, false]] as const) {
      if (!this.bones[`${k}0`]) continue;
      const B = [0, 1, 2, 3].map((i) => H.bones.find((b) => b[0] === `${k}${i}`)!), p = B.map((b) => [b[3], b[4]] as [number, number]); p.push([B[3][6], B[3][7]]);
      const seg = [0, 1, 2, 3].map((i) => [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]]), a = [p[1][0] - p[0][0], p[1][1] - p[0][1]], b = [p[2][0] - p[0][0], p[2][1] - p[0][1]];
      this.legs.push({ bones: [0, 1, 2, 3].map((i) => this.bones[`${k}${i}`]), hind, side, p, len: seg.map(([y, z]) => Math.hypot(y, z)), ang: seg.map(([y, z]) => angle(y, z)), bend: Math.sign(b[0] * a[1] - b[1] * a[0]) || 1 });
    }
    this.look.white.value = COAT[kind]!.white ?? 0;
    this.fly(0, 0, false);
  }

  /** Draws as many layers of its coat as the pace allows, spread over the same depth; none from far off, and none on folded wings while they're out. */
  fur() {
    const near = U.eye.value.distanceTo(this.root.position) < 26, n = Math.min(FUR.layers, MOST);
    for (const o of this.locks) o.visible = FUR.layers > 0 && U.eye.value.distanceTo(this.root.position) < BUILT[this.kind as Built].coat && (o !== this.down || !!this.folded?.visible);
    for (const h of this.hair) { h.mesh.visible = near && h.layer <= n && (!h.folded || !!this.folded?.visible); h.out.value = h.layer / (n + 0.4); }
  }

  /** Moves its joints on. `went`: metres it has moved forward since last time. */
  update(dt: number, went: number) {
    this.t += dt;
    const n = this.now, w = this.want, B = this.bones, k = Math.min(1, dt * 4);
    for (const q of Object.keys(n) as (keyof typeof n)[]) n[q] += (w[q] - n[q]) * (q === 'yaw' ? Math.min(1, dt * 5) : k);
    this.speed += ((dt > 0 ? went / dt : 0) - this.speed) * Math.min(1, dt * 9);
    this.fur();
    if (this.legs.length) this.step(went);
    const breathe = Math.sin(this.t * 1.7) * 0.012, neck = this.legs.length ? 1 : 0;
    if (neck) {
      const pitch = B.pelvis.rotation.x + B.spine.rotation.x + B.chest.rotation.x, down = n.down;
      B.neck0.rotation.set(-down * 0.62 + n.nod * 0.35 - pitch * 0.4 + breathe, n.yaw * 0.32, 0); B.neck1.rotation.set(-down * 0.5 + n.nod * 0.3 - pitch * 0.3, n.yaw * 0.3, 0); B.head.rotation.set((HANG[this.kind] ?? 0) + down * 0.28 + n.nod * 0.35 - pitch * 0.2, n.yaw * 0.38, n.sway * 0.25);
      // Ears turn one at a time, a quick flick and back; the tail swings, or streams when it runs.
      const f = this.flick;
      for (const i of [0, 1]) { f[i + 2] -= dt; if (f[i + 2] < 0) { f[i] = 1; f[i + 2] = 1.2 + Math.random() * 4; } f[i] = Math.max(0, f[i] - dt * 3.4); const e = B[i ? 'earR' : 'earL'], a = Math.sin(f[i] * Math.PI) * 0.6; e.rotation.set(-0.35 * clamp(this.speed / 6), (i ? 1 : -1) * a, 0); }
      for (let i = 0; B[`tail${i}`]; i++) B[`tail${i}`].rotation.set(clamp(this.speed / 5) * (i ? 0.02 : -0.32) * (this.kind === 'fox' ? 1 : this.kind === 'wolf' ? 0.7 : 0.3) + (this.kind === 'fox' && i ? 0.05 : 0), Math.sin(this.t * 1.6 - i * 0.7) * 0.14 + n.sway * 0.1, 0);
    } else if (B.head) B.head.rotation.set(n.nod, n.yaw, n.sway * 0.3);
  }

  private m = new THREE.Matrix4(); private q = new THREE.Matrix4(); private v = new THREE.Vector3();
  private step(went: number) {
    const G = GAIT[this.kind]!, v = Math.abs(this.speed), B = this.bones, moving = clamp(v / 0.35), f = G.f0 + G.f1 * v;
    const stride = Math.max(0.02, v / f); this.phase = (this.phase + (v > 0.02 ? went / stride : 0)) % 1; if (this.phase < 0) this.phase += 1;
    const trot = clamp((v - G.trot * 0.8) / (G.trot * 0.5)), run = clamp((v - G.run * 0.85) / (G.run * 0.35)), duty = (0.64 - 0.2 * trot) * (1 - run) + (G.bound ? 0.34 : 0.3) * run, fast = G.bound ? BOUND : RUN;
    const ph = this.phase * Math.PI * 2, H = this.legs[0].p[0][0];
    // The body: a rise and fall with the feet, and at a run the back bends and stretches.
    const bob = moving * H * ((0.012 + 0.018 * trot) * Math.cos(ph * 2 + 0.6) * (1 - run) + run * (G.bound ? 0.34 * clamp(v / 4) : 0.09) * Math.sin(ph - 0.9)), rock = moving * run * G.flex;
    B.pelvis.position.y = this.rest + bob - moving * run * H * 0.05;
    B.pelvis.rotation.set(rock * 0.9 * Math.sin(ph + 0.5), moving * (1 - run) * 0.05 * Math.sin(ph), moving * (1 - run) * 0.035 * Math.sin(ph)); B.spine.rotation.set(-rock * 0.7 * Math.sin(ph + 0.9), -moving * (1 - run) * 0.05 * Math.sin(ph), this.now.sway * 0.04); B.chest.rotation.set(-rock * 0.7 * Math.sin(ph + 0.9), 0, 0);
    // Where the back's joints have got to, so the feet can be put on the ground from there.
    const { m, q, v: at } = this;
    for (const b of [B.pelvis, B.spine, B.chest]) b.updateMatrix();
    m.copy(B.pelvis.matrix); q.copy(m).multiply(B.spine.matrix).multiply(B.chest.matrix);
    const turnH = B.pelvis.rotation.x, turnF = turnH + B.spine.rotation.x + B.chest.rotation.x;
    this.legs.forEach((L, i) => {
      const u0 = this.phase - (WALK[i] + (TROT[i] - WALK[i]) * trot) * (1 - run) - fast[i] * run, u = u0 - Math.floor(u0), down = u < duty, s = down ? u / duty : (u - duty) / (1 - duty);
      const reach = Math.min(stride * duty, H * (0.75 + 0.45 * run)) * moving, z = down ? (s - 0.5) * reach : (0.5 - (s - Math.sin(s * 6.283) / 6.283 * 0.6)) * reach, up = down ? 0 : Math.sin(Math.PI * Math.pow(s, 0.85)) * G.lift * (1 + 0.6 * trot) * moving;
      const [, , , p3] = L.p, M = L.hind ? m : q, turn = L.hind ? turnH : turnF;
      at.copy(L.bones[0].position).applyMatrix4(M);
      const y0 = at.y, z0 = at.z, tuck = down ? 0 : Math.sin(Math.PI * s) * moving, lean = Math.atan2(z, H), push = down ? Math.pow(clamp((s - 0.6) / 0.4), 2) * moving : 0;
      // The lowest long bone leans with the leg, and folds under as the foot comes through.
      const flat = L.hind && G.bound, k = flat ? -push * 0.9 - tuck * 0.35 : -lean * 0.8 - tuck * (L.hind ? 0.55 : 1.05) * (0.7 + 0.3 * trot) - push * (L.hind ? 0.12 : 0.2), c = L.ang[2] + k, fy = p3[0] + up + push * L.len[3] * 0.35, fz = p3[1] + z;
      let wy = fy - Math.cos(c) * L.len[2], wz = fz - Math.sin(c) * L.len[2]; const dy = wy - y0, dz = wz - z0, d0 = Math.hypot(dy, dz), [a, b] = L.len, d = clamp(d0, Math.abs(a - b) * 1.05 + 1e-4, (a + b) * 0.998);
      if (d !== d0) { wy = y0 + dy / d0 * d; wz = z0 + dz / d0 * d; }
      const base = angle(dy, dz), t0 = base + L.bend * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), ey = y0 + Math.cos(t0) * a, ez = z0 + Math.sin(t0) * a, t1 = angle(wy - ey, wz - ez);
      const w0 = wrap(t0 - L.ang[0]), w1 = wrap(t1 - L.ang[1]), toe = -tuck * (L.hind ? 0.7 : 1.1) - push * 0.75;
      L.bones[0].rotation.x = w0 - turn; L.bones[1].rotation.x = w1 - w0; L.bones[2].rotation.x = k - w1; L.bones[3].rotation.x = toe - k;
    });
  }

  /** Wings: `beat` (radians through the stroke), how far they go, and whether they're out at all. */
  fly(beat: number, k: number, out: boolean, lift = 0.1, pitch = 0) {
    if (this.wings) this.wings.visible = out;
    if (this.folded) this.folded.visible = !out;
    this.fur();
    if (!this.wings || !out) return;
    const s = Math.sin(beat), lag = Math.sin(beat - 0.9), rise = Math.max(0, Math.cos(beat));
    for (const [n, side] of [['L', -1], ['R', 1]] as const) {
      const a = this.bones[`wing${n}0`], b = this.bones[`wing${n}1`], c = this.bones[`wing${n}2`];
      a.rotation.set(pitch, -side * rise * k * 0.25, side * (lift + s * k * 0.55)); b.rotation.set(0, side * rise * k * 0.35, side * (-lift * 0.5 + lag * k * 0.35)); c.rotation.set(0, -side * rise * k * 0.45, side * (lift * 0.4 + lag * k * 0.4));
    }
  }
  /** Lets a moose or a deer go limp, as it lies on its left side (or its right, `side` -1) once it's tipped a quarter turn over (LIES): each foot down, the head let go. `much`: how far gone it is, 0..1. */
  lay(side = 1, much = 1) {
    const q = _q;
    for (const [n, [x, y, z, w]] of Object.entries(LIES[this.kind as 'moose' | 'deer'].turn)) {
      const bone = this.bones[side > 0 ? n : n.replace(/(?<=^[FH])[LR]|(?<=^ear)[LR]/, (k) => (k === 'L' ? 'R' : 'L'))];
      bone.quaternion.slerp(side > 0 ? q.set(x, y, z, w) : q.set(x, -y, -z, w), much);
    }
  }
  /** The shapes are shared, so they stay. */
  dispose() { this.root.removeFromParent(); this.skeleton.dispose(); for (const m of this.mats) m.dispose(); }
}
