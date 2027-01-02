/**
 * The body everyone wears: one skinned shape sculpted by ../art/figure.py, coloured and dressed here as you or as
 * a medic, with the cloth, frost, wet and thinning that show on it. ../src/people.ts moves its joints.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import file from './art/figure.bin?url';
import rig from './art/figure.json';
import { CREASED, creases, creasing, type Creases } from './creases';
import { Fingers, jointed, type Hand } from './fingers';
import { finer } from './finer';
import { U, patch, strands, type Build } from './kit';
import { loadLods } from './lods';
import { DETAIL, JOINTED, groupShape, model as built, modelReady, picture, relief, ranged, seat, sized } from './models';
import { packed } from './packed';
import { fabric } from './paint';
import { HUNG, SKIRT, Skirted, cut, loosen, skirtShade, type Legs, type Skirt } from './skirt';
import { GAPE, GAPE_AFTER, GAPE_VMAIN, RUFF_COLOR, RUFF_VMAIN, gapeColor, sweater } from './undone';
import { KNEES, WORN_COLOR, WORN_PARS, WORN_VMAIN, WORN_VPARS, garbU, type GarbU } from './worn';

type V = [number, number, number];
interface Head { corners: number; runs: number[]; slots: string[]; tools: [number, number][] }

const { bones, grip, frame } = rig as unknown as { bones: [string, number, number, number, number][]; grip: [number, number]; frame: number[][] };
export const BONES = bones.map(([name, parent, x, y, z]) => ({ name, parent, at: new THREE.Vector3(x, y, z) }));
export const BONE = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<string, number>;
/** Where a handle runs through a fist: metres down from the wrist, and toward the palm. */
export const GRIP = { down: grip[0], palm: grip[1] };
/** Each hand as sculpted (left, right): down the arm, toward the palm, and forward. */
export const HAND = frame.map((f) => ({ down: new THREE.Vector3(f[0], f[1], f[2]), palm: new THREE.Vector3(f[3], f[4], f[5]), fwd: new THREE.Vector3(f[6], f[7], f[8]) }));

/** Reads the packed file (written at the bottom of figure.py). */
export function unpackFigure(b: Uint8Array) {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Head & typeof rig;
  let at = 4 + n;
  const take = (bytes: number) => { const s = b.slice(at, at + bytes); at += bytes; return s; };
  const metres = (count: number) => Float32Array.from(new Int16Array(take(count * 6).buffer), (v) => v / 16384);
  const c = head.corners, tris = head.runs.reduce((a, v) => a + v, 0) * 3;
  const body = { pos: metres(c), index: new Uint16Array(take(tris * 2).buffer), normal: new Int8Array(take(c * 3).buffer), bone: take(c * 4), weight: take(c * 4), slot: take(c), shade: take(c) };
  const tools = head.tools.map(([k, m]) => { const t = { pos: metres(k), index: new Uint16Array(take(m * 2).buffer), normal: new Int8Array(take(k * 3).buffer), color: take(k * 3) }; at += at % 2; return t; });
  return { head, body, tools };
}
/** `few`: shorter lists of triangles over the same corners (what both wear, then you, then a medic), if they came. */
type Model = Omit<ReturnType<typeof unpackFigure>, 'head'> & { head: Head; few?: Uint16Array[] };

/** A plain body and tools on the same bones, for when the sculpted ones are late or can't be had. */
function standIn(): Model {
  const slots = ['coat', 'trousers', 'boot', 'glove', 'skin', 'hat', 'canvas'], up = new THREE.Vector3(0, 1, 0), geos: THREE.BufferGeometry[] = [], who: [bone: number, slot: number][] = [];
  const limb = (bone: string, slot: string, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 4, 9);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    geos.push(g); who.push([BONE[bone], slots.indexOf(slot)]);
  };
  const at = (n: string) => BONES[BONE[n]].at, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  limb('pelvis', 'coat', v(0, 0.9, 0), v(0, 1.05, 0), 0.15); limb('chest', 'coat', v(0, 1.12, 0), v(0, 1.33, 0), 0.17); limb('pack', 'canvas', v(0, 1.13, 0.27), v(0, 1.36, 0.27), 0.12);
  limb('head', 'skin', v(0, 1.58, 0), v(0, 1.66, 0), 0.09); limb('head', 'hat', v(0, 1.71, 0.015), v(0, 1.73, 0.015), 0.1);
  for (const [i, s] of ['L', 'R'].entries()) {
    limb('upper' + s, 'coat', at('upper' + s), at('fore' + s), 0.062); limb('fore' + s, 'coat', at('fore' + s), at('hand' + s), 0.05); limb('hand' + s, 'glove', at('hand' + s), at('hand' + s).clone().addScaledVector(HAND[i].down, 0.09), 0.042);
    limb('thigh' + s, 'trousers', at('thigh' + s), at('shin' + s), 0.08); limb('shin' + s, 'trousers', at('shin' + s), at('foot' + s), 0.06); limb('foot' + s, 'boot', at('foot' + s).clone().setY(0.055), at('toe' + s).clone().setY(0.055), 0.055);
  }
  const plain = (g: THREE.BufferGeometry) => ({ pos: g.getAttribute('position').array as Float32Array<ArrayBuffer>, index: Uint16Array.from(g.index!.array), normal: Int8Array.from(g.getAttribute('normal').array, (n) => n * 127) });
  const all = plain(mergeGeometries(geos)), n = all.pos.length / 3, bone = new Uint8Array(n * 4), weight = new Uint8Array(n * 4), slot = new Uint8Array(n);
  let i = 0;
  geos.forEach((g, k) => { for (let c = g.getAttribute('position').count; c--; i++) { bone[i * 4] = who[k][0]; weight[i * 4] = 255; slot[i] = who[k][1]; } });
  const tool = (back: number, front: number, r: number, head: V, deep: V) => {
    const wood = new THREE.CylinderGeometry(r, r, back - front, 7).rotateX(Math.PI / 2).translate(0, 0, (back + front) / 2), w = wood.getAttribute('position').count, t = plain(mergeGeometries([wood, new THREE.BoxGeometry(...deep).translate(...head)]));
    return { ...t, color: Uint8Array.from(t.pos, (_, k) => (k < w * 3 ? [150, 112, 70] : [120, 124, 128])[k % 3]) };
  };
  return { head: { corners: n, runs: [all.index.length / 3, 0, 0], slots, tools: [] }, body: { ...all, bone, weight, slot, shade: new Uint8Array(n).fill(200) }, tools: [tool(0.21, -0.4, 0.014, [0, -0.075, -0.36], [0.03, 0.2, 0.08]), tool(0.06, -0.22, 0.012, [0, -0.025, -0.195], [0.024, 0.1, 0.055]), tool(0.06, -0.06, 0.011, [0, 0, -0.11], [0.003, 0.02, 0.1])] };
}

let sculpted: Model | null = null, spare: Model | null = null, coming: Promise<void> | null = null;
const model = () => sculpted ?? (spare ??= standIn());
/** Fetches the body, once. Never rejects: if it can't be had, people wear the plain one, and it's asked for again every so often. */
export function loadFigure(): Promise<void> {
  return coming ??= Promise.all([packed(file), loadLods()]).then(([b, low]) => { sculpted = { ...unpackFigure(b), few: low?.figure }; shapes.clear(); lows.clear(); }).catch(() => { setTimeout(() => { coming = null; void loadFigure(); }, 15000); });
}

/** What each thing is made of: its colour on you and on a medic, its weave (see `fabric` in paint.ts), and what the weather does to it. */
interface Stuff { you: string; medic?: string; weave?: 'coat' | 'twill' | 'knit' | 'hide'; k?: number; frost?: number; wet?: number; thin?: number; mitt?: boolean }
const STUFF: Record<string, Stuff> = {
  coat: { you: '#543226', medic: '#c2560f', weave: 'coat', k: 0.8, frost: 0.55, wet: 1, thin: 1 }, trim: { you: '#382219', medic: '#7c340c', weave: 'coat', k: 0.8, frost: 0.4, wet: 1, thin: 1 },
  trousers: { you: '#33383a', medic: '#1c2531', weave: 'twill', k: 1, frost: 0.15, wet: 1, thin: 0.7 },
  boot: { you: '#33241a', medic: '#2a241f', weave: 'hide', k: 1, wet: 0.5 }, sole: { you: '#15120f' }, lace: { you: '#a08a5e' }, sock: { you: '#6f6656', weave: 'knit', k: 1, frost: 0.4 },
  glove: { you: '#3a2c20', medic: '#1b1e22', weave: 'hide', k: 0.7, mitt: true }, skin: { you: '#b67c5e' }, lip: { you: '#95584a' }, hair: { you: '#3d2a1d', frost: 0.55 }, eye: { you: '#cfc6bc' }, iris: { you: '#1b1411' },
  hat: { you: '#2c3b4c', weave: 'knit', k: 1.1, frost: 0.5 }, band: { you: '#223040', weave: 'knit', k: 1.1, frost: 0.4 }, fur: { you: '#8b7152', medic: '#3a3430', weave: 'knit', k: 0.6, frost: 0.85 },
  canvas: { you: '#5f5136', weave: 'twill', k: 1.2, frost: 0.35, wet: 0.5 }, lid: { you: '#443a26', weave: 'twill', k: 1.2, frost: 0.6, wet: 0.5 }, strap: { you: '#29231a', medic: '#1a1c1e', weave: 'twill', k: 0.8 }, metal: { you: '#8d8a80' }, roll: { you: '#38452f', weave: 'twill', k: 0.8, frost: 0.6, wet: 0.5 },
  lens: { you: '#e9f0f6' }, shell: { you: '#e4e7e8' }, stripe: { you: '#c04a16' }, visor: { you: '#1c2730' }, cross: { you: '#e6e6df', frost: 0.3 },
};
const WEAVES = ['coat', 'twill', 'knit', 'hide'];

const shapes = new Map<string, THREE.BufferGeometry>(), lows = new Map<string, THREE.BufferGeometry>();
/** Whether bodies are drawn with fewer triangles; the pace steps turn it on. */
export const BODY = { simple: false };
export function bodyShape(kind: 'you' | 'medic'): THREE.BufferGeometry { const g = shape(kind); return BODY.simple ? lows.get(kind)! : g; }
/** The shape and its colours for you or a medic; made once and kept (and made again when the sculpted one comes). */
function shape(kind: 'you' | 'medic'): THREE.BufferGeometry {
  let g = shapes.get(kind);
  if (g) return g;
  const { body: B, head: H } = model(), L = model().few, n = H.corners, col = new Float32Array(n * 3), weave = new Uint8Array(n * 4), stuff = new Uint8Array(n * 4), c = new THREE.Color();
  const table = H.slots.map((name) => { const s = STUFF[name]; return { s, c: new THREE.Color(kind === 'medic' ? s.medic ?? s.you : s.you), w: s.weave ? WEAVES.indexOf(s.weave) : -1 }; });
  for (let i = 0; i < n; i++) {
    const t = table[B.slot[i]], a = B.shade[i] / 255, s = t.s;
    c.copy(t.c).multiplyScalar(0.3 + 0.75 * a).toArray(col, i * 3);
    if (t.w >= 0) weave[i * 4 + t.w] = Math.min(255, (s.k ?? 1) * 200);
    stuff[i * 4] = (s.frost ?? 0) * 255; stuff[i * 4 + 1] = (s.wet ?? 0) * 255; stuff[i * 4 + 2] = (s.thin ?? 0) * 255; stuff[i * 4 + 3] = s.mitt ? 255 : 0;
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(B.normal, 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Float32Array.from(B.bone), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(B.weight, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aWeave', new THREE.BufferAttribute(weave, 4, true)); g.setAttribute('aStuff', new THREE.BufferAttribute(stuff, 4, true));
  // Kept as: what both wear, then what's only yours, then what's only a medic's.
  const [both, you] = H.runs.map((r) => r * 3), own = kind === 'you' ? B.index.subarray(both, both + you) : B.index.subarray(both + you);
  const ix = new Uint16Array(both + own.length); ix.set(B.index.subarray(0, both)); ix.set(own, both);
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  shapes.set(kind, g);
  // The same corners with a third of the triangles, for devices that need it.
  if (!L) { lows.set(kind, g); return g; }
  const few = L[kind === 'you' ? 1 : 2], lx = new Uint16Array(L[0].length + few.length); lx.set(L[0]); lx.set(few, L[0].length);
  const low = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) low.setAttribute(name, a);
  low.setIndex(new THREE.BufferAttribute(lx, 1)); lows.set(kind, low);
  return g;
}

/** What the weather and the weeks do to the look of a figure. */
export interface Wear { frost: { value: number }; wet: { value: number }; /** Water they've stood in (./wade.ts): how high up the boots (metres), and how wet still, 0..1. */ wade: { value: THREE.Vector2 }; thin: { value: number }; mitt: { value: number }; /** Coat, boots and mittens worn, holed or mended (./worn.ts). */ garb: GarbU }
/** What your needs do to your skin (./needs.ts): stains under the eyes and so on where the two pictures have them, tints all over, red eyes, and the rag on a cut hand. */
export interface Skin { a: { value: THREE.Vector3 }; b: { value: THREE.Vector3 }; pale: { value: number }; green: { value: number }; red: { value: number }; rag: { value: number } }

function cloth(w: Wear): THREE.MeshLambertMaterial {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
    // Boots and mitts have a leather's gleam, and soaked cloth a dull one.
    key: 'figure', rim: 0.9, shine: { gloss: 'vWeave.w * 0.34 + uWet * vStuff.y * 0.4' }, uniforms: { uFrostK: w.frost, uWet: w.wet, uThin: w.thin, uMitt: w.mitt, uWeave: { value: fabric() }, ...w.garb },
    vpars: WORN_VPARS + GAPE + 'attribute vec4 aWeave; attribute vec4 aStuff; uniform float uThin; varying vec3 vOP; varying vec3 vON; varying vec4 vWeave; varying vec4 vStuff;',
    // Worked out after the joints have moved it, since the light, haze and frost need where it really is.
    vmain: `transformed -= normal * aStuff.z * uThin * 0.011; ${WORN_VMAIN}
      vOP = position; vON = normal; vWeave = aWeave; vStuff = aStuff;
      ${JOINTED}`,
    pars: `varying vec3 vOP; varying vec3 vON; varying vec4 vWeave; varying vec4 vStuff; uniform float uFrostK, uWet, uMitt; uniform sampler2D uWeave; float weaveH = 0.0; ${WORN_PARS} ${GAPE}`,
    color: `{ float near = 1.0 - smoothstep(6.0, 14.0, distance(vWP, uEye));
      vec3 w = pow(abs(normalize(vON)), vec3(4.0)); w /= w.x + w.y + w.z;
      vec4 t = texture2D(uWeave, vOP.zy * 5.0) * w.x + texture2D(uWeave, vOP.xz * 5.0) * w.y + texture2D(uWeave, vOP.xy * 5.0) * w.z;
      weaveH = dot(t - 0.5, vWeave) * near;
      float worn = vnoise(vOP.xy * vec2(9.0, 13.0) + vOP.z * 11.0) - 0.5, any = clamp(dot(vWeave, vec4(1.3)), 0.0, 1.0);
      diffuseColor.rgb *= 1.0 + weaveH * 0.75 + worn * 0.2 * any;
      ${WORN_COLOR}
      ${gapeColor(false)}
      diffuseColor.rgb *= 1.0 - 0.5 * uWet * vStuff.y;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.48, 0.55, 0.62), uMitt * vStuff.w * 0.85);
      ${KNEES}
      if (uFrostK > 0.01) {
        // #142: hoarfrost from your own breath and the bitter air, on the upward faces (hood, shoulders) in specks.
        float up = smoothstep(-0.1, 0.95, normalize(vWN).y), sp = smoothstep(0.3, 0.7, vnoise(vOP.xy * 70.0 + vOP.z * 45.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), uFrostK * vStuff.x * up * (0.35 + 0.65 * sp));
      } }`,
    bump: `{ vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); float hx = dFdx(weaveH), hy = dFdy(weaveH);
      vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
      normal = normalize(abs(det) * normal + 0.0011 * sign(det) * (hx * r1 + hy * r2)); }`,
  });
}

// ---------- The one built in Blender (models.ts) ----------

/**
 * What each part of it does in the weather, how it gleams (leather 0.34, metal more), its weave (`fabric` in paint.ts) and how strong, how much dirt
 * it takes, how light it is on the model's picture (`own`), and its dye on a medic: a colour, and what lightness of the picture's comes out as that.
 */
interface Made { frost?: number; wet?: number; mitt?: boolean; gloss?: number; weave?: [(typeof WEAVES)[number], number]; dirt?: number; own?: number; medic?: [string, number] }
const MADE: Record<string, Made> = {
  coat: { frost: 0.55, wet: 1, weave: ['coat', 0.8], dirt: 0.8, own: 0.076, medic: ['#c2560f', 0.138] }, hood: { frost: 0.55, wet: 1, weave: ['coat', 0.7], own: 0.032, medic: ['#c2560f', 0.15] }, trousers: { frost: 0.15, wet: 1, weave: ['twill', 1], dirt: 1, own: 0.066, medic: ['#201f1e', 0.13] },
  boot: { wet: 0.5, gloss: 0.34, weave: ['hide', 0.9], dirt: 1, own: 0.034, medic: ['#2a241f', 0.061] }, sole: { dirt: 0.5, own: 0.013, medic: ['#15120f', 0.078] }, sock: { frost: 0.4, weave: ['knit', 1], dirt: 0.7, own: 0.087, medic: ['#26241f', 0.336] }, laces: { dirt: 0.8, own: 0.089, medic: ['#a08a5e', 0.389] }, glove: { mitt: true, gloss: 0.24, weave: ['hide', 0.9], dirt: 0.5, own: 0.042, medic: ['#1b1e22', 0.13] },
  hat: { frost: 0.5, weave: ['knit', 0.5], own: 0.04 }, band: { frost: 0.4, weave: ['knit', 0.5], own: 0.029 }, headlamp: { gloss: 0.36 }, lens: { gloss: 0.9 }, headband: { frost: 0.3, weave: ['twill', 0.4] }, harness: { gloss: 0.15, weave: ['twill', 0.7] }, buckles: { gloss: 0.7 }, pack: { frost: 0.35, wet: 0.5, weave: ['twill', 0.7], dirt: 0.6, own: 0.057 }, lid: { frost: 0.6, wet: 0.5, weave: ['twill', 0.7], dirt: 0.3, own: 0.046 }, packstraps: { gloss: 0.3, wet: 0.3, weave: ['hide', 0.7] }, bedroll: { frost: 0.6, wet: 0.5, weave: ['twill', 0.8], dirt: 0.3, own: 0.049 },
  sweater: { frost: 0.15, wet: 0.3, weave: ['knit', 1] },
};
/** Your clothes' colours, in place of the brighter ones painted on the model's picture. A part left out keeps its picture's own; so does everything, if this is empty. */
const WORN: Record<string, string> = { coat: '#3a251b', hood: '#241812', trousers: '#3d382d', boot: '#3b2b20', sock: '#2b2721', glove: '#33271c', hat: '#2b2725', band: '#211e1d', pack: '#433c2c', lid: '#2f2a1f', bedroll: '#2e3126' };
/** How much of the picture's own colouring is left under a dye of yours. */
const OWN = 0.05;
/** What's flat or hard-edged, and looks no better for more corners (finer.ts). */
const FLAT = new Set(['sole', 'laces', 'band', 'headlamp', 'lens', 'headband', 'harness', 'buckles', 'packstraps']);
const made = new Map<string, THREE.BufferGeometry>();
const HANDS: Hand[] = HAND.map((h, i) => ({ ...h, wrist: BONES[BONE[i ? 'handR' : 'handL']].at }));
const side = (n: string) => [BONE[n + 'L'], BONE[n + 'R']] as const, LEGS: Legs = { pelvis: BONE.pelvis, thigh: side('thigh'), shin: side('shin'), foot: side('foot') }, ARMS = new Set(['upper', 'fore', 'hand'].flatMap(side));
function madeShape(kind: 'you' | 'medic', group: string): THREE.BufferGeometry {
  // A medic has no beard, hat or pack; the hard hat and the crosses are the sculpted ones.
  const g = built('survivor')!.groups.get(group)!, medic = kind === 'medic', only = !medic ? undefined : group === 'cloth' ? g.parts.map((p) => p.name).filter((n) => MADE[n].medic) : group === 'beard' ? ['locks'] : undefined, key = only ? kind + group : group;
  let geo = made.get(key);
  if (geo) return geo;
  if (group === 'cloth') { jointed(g, HANDS, BONES.length); sweater(g); } // hands that close on things, and what's under the coat
  geo = groupShape(g, only);
  if (group === 'cloth') {
    const stuff = new Uint8Array(g.corners * 4), dye = new Float32Array(g.corners * 4), weave = new Uint8Array(g.corners * 4), c = new THREE.Color();
    for (const p of g.parts) {
      // A dye below 0 is none: the picture's own colour.
      const m = MADE[p.name], t = [m.frost ?? 0, m.wet ?? 0, (m.dirt ?? 0) * (medic ? 0.3 : 1), m.mitt ? 1 : 0].map((v) => v * 255), worn = WORN[p.name], to = medic ? m.medic : worn && ([worn, m.own!] as const); if (to) c.set(to[0]).multiplyScalar(1 / to[1]); else c.setRGB(-1, -1, -1);
      const w = WEAVES.map((n) => (m.weave?.[0] === n ? m.weave[1] * 255 : 0));
      for (let i = p.at; i < p.at + p.corners; i++) { stuff.set(t, i * 4); dye.set([c.r, c.g, c.b, m.gloss ?? 0], i * 4); weave.set(w, i * 4); }
    }
    geo.setAttribute('aStuff', new THREE.BufferAttribute(stuff, 4, true)); geo.setAttribute('aDye', new THREE.BufferAttribute(dye, 4)); geo.setAttribute('aWeave', new THREE.BufferAttribute(weave, 4, true));
    const coat = g.parts.find((p) => p.name === 'coat')!; loosen(g, coat.at, coat.corners, ARMS); geo.userData.skirt = cut(geo, coat.at, coat.corners, BONES, LEGS);
    const flat = g.parts.filter((p) => FLAT.has(p.name)), legs = g.parts.find((p) => p.name === 'trousers')!, P = geo.attributes.position, within = (p: { at: number; corners: number }, i: number) => i >= p.at && i < p.at + p.corners;
    const hung = HUNG.bends(geo), folds = (i: number) => (within(coat, i) || within(legs, i)) && creasing(P.getX(i), P.getY(i), P.getZ(i), within(coat, i)); if (!DETAIL.least) finer(geo, { leave: (i) => flat.some((p) => i >= p.at && i < p.at + p.corners), bends: (i) => hung(i) || folds(i), mend: HUNG.mend });
  }
  made.set(key, geo);
  return geo;
}
/** A medic's reflecting tape round the chest and arms, and the crosses front and back, sewn on the coat where it lay at rest: they fold as it does. */
const SEWN = `if (vWeave.x > 0.7) {
        float side = abs(vOP.x), arm = (side - 0.182) * 0.66 - (vOP.y - 1.405) * 0.752, tape = side < 0.24 ? abs(vOP.y - 1.105) : abs(arm - 0.17);
        vec2 q = vOP.z > 0.0 ? vec2(side, abs(vOP.y - 1.25)) : vec2(abs(vOP.x - 0.09), abs(vOP.y - 1.3)) * 2.1; float big = max(q.x, q.y), thin = min(q.x, q.y), px = max(fwidth(vOP.y), 1e-4);
        float cross = side < 0.24 ? 1.0 - smoothstep(-px, px, max(big - 0.078, thin - 0.026)) : 0.0, band = (1.0 - smoothstep(-px, px, tape - 0.02)) * (1.0 - cross);
        float shade = clamp(dot(diffuseColor.rgb, vec3(0.3333)) * 7.0, 0.55, 1.15), soiled = vnoise(vOP.xy * 60.0 + vOP.z * 40.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.5, 0.47) * shade * (0.8 + 0.3 * soiled), max(cross, band));
        diffuseColor.rgb *= 1.0 - 0.45 * band * (1.0 - smoothstep(0.002, 0.004, abs(tape - 0.0165)));
      }`;
/** Your hat is knitted in ribs that run up to the crown, of a yarn spun from more than one colour, as knitted caps are. */
const HATTED = `float hatted(vec3 p, float clear, float fine) {
      float round = atan(p.x, p.z + 0.012) * 7.0, fold = fract(round), up = p.y * 210.0 + abs(fold - 0.5) * 1.6, rib = smoothstep(0.02, 0.3, fold) * smoothstep(0.98, 0.7, fold);
      return clear * (rib * 0.62 + rib * (0.5 + 0.5 * cos(up * 6.2832)) * 0.3 * fine - 0.45); }`;
const HAT = `if (vWeave.z > 0.3 && vOP.y > 1.66) {
          float round = atan(vOP.x, vOP.z + 0.012) * 7.0, fold = fract(round), up = vOP.y * 210.0 + abs(fold - 0.5) * 1.6, clear = 1.0 - smoothstep(0.25, 0.7, fwidth(round));
          float rib = smoothstep(0.02, 0.3, fold) * smoothstep(0.98, 0.7, fold), yarn = vnoise(vec2(floor(round * 2.0) * 3.7, floor(up)) * 1.37);
          gRib = clear; gFine = 1.0 - smoothstep(0.3, 0.8, fwidth(up)); weaveH = hatted(vOP, clear, gFine);
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.72, 0.74, 0.8), vec3(1.75, 1.6, 1.4), yarn * yarn), 0.8 * (1.0 - smoothstep(0.5, 1.2, fwidth(up)))) * (1.0 + 0.55 * clear * (rib - 0.72));
        }`;
const FROSTED = (k: string) => `if (uFrostK > 0.01) {
        float up = smoothstep(-0.1, 0.95, normalize(vWN).y), sp = smoothstep(0.35, 0.65, vnoise(mat2(0.8, 0.6, -0.6, 0.8) * vOP.xy * 95.0 + vOP.z * 60.0) * 0.45 + vnoise(vOP.yx * 260.0 + vOP.z * 210.0) * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), uFrostK * ${k} * up * (0.35 + 0.65 * sp));
      }`;
function madeCloth(w: Wear, medic: boolean, plain: { value: number }, drape: THREE.IUniform, folds: Creases) {
  // Both sides: the coat's skirt is a sheet, and shows its lining when you crouch.
  return patch(new THREE.MeshLambertMaterial({ map: picture('survivor'), ...relief('survivor_n'), side: THREE.DoubleSide }), {
    plain,
    key: medic ? 'made-medic' : 'made', shine: { gloss: 'vDye.a * (1.0 - 0.8 * gDirt) * (1.0 + 0.35 * weaveH) + uWet * vStuff.y * 0.4 + 0.55 * gDip', metal: 'smoothstep(0.5, 0.7, vDye.a)' }, uniforms: { uLamp: U.lamp, uFrostK: w.frost, uWet: w.wet, uWade: w.wade, uMitt: w.mitt, uWeave: { value: fabric() }, uDrape: drape, uCrease: folds, uCreases: { value: picture('creases') }, ...(medic ? {} : w.garb) },
    before: SKIRT.before, after: SKIRT.after + (medic ? '' : GAPE_AFTER), vpars: (medic ? '' : WORN_VPARS + GAPE) + SKIRT.vpars + CREASED.vpars + 'attribute vec4 aStuff; attribute vec4 aDye; attribute vec4 aWeave; varying vec3 vOP; varying vec3 vON; varying vec4 vStuff; varying vec4 vDye; varying vec4 vWeave;',
    vmain: `vOP = position; vON = normal; vStuff = aStuff; vDye = aDye; vWeave = aWeave; ${CREASED.vmain} ${medic ? '' : WORN_VMAIN + GAPE_VMAIN}
      ${JOINTED} ${SKIRT.vmain}`,
    pars: 'varying vec3 vOP; varying vec3 vON; varying vec4 vStuff; varying vec4 vDye; varying vec4 vWeave; uniform float uLamp, uFrostK, uWet, uMitt; uniform vec2 uWade; float gDip = 0.0; uniform sampler2D uWeave; float weaveH = 0.0, gDirt = 0.0, gRib = 0.0, gFine = 0.0; vec2 gFlat = vec2(0.0);' + CREASED.pars + (medic ? '' : HATTED + WORN_PARS + GAPE),
    // (The picture's trousers are jeans with pale turn-ups; yours are wool, and a medic's are for snow, dark right down to the boot.)
    color: `if (vWeave.y > 0.6 && vOP.y < 0.9) diffuseColor.rgb *= min(1.0, 0.085 / max(0.001, dot(diffuseColor.rgb, vec3(0.3333))));
      if (vDye.r >= 0.0) diffuseColor.rgb = min(vec3(0.9), mix(dot(diffuseColor.rgb, vec3(0.3333)) * vDye.rgb, diffuseColor.rgb, ${medic ? '0.0' : OWN.toFixed(2)}));
      if (uSheen > 0.5) {
        float any = min(1.0, dot(vWeave, vec4(1.6)));
        // Threads, stitches and grain, laid on it from the side it most faces, as it was made.
        vec3 w = abs(vON); gFlat = w.x > max(w.y, w.z) ? vOP.zy : w.y > w.z ? vOP.xz : vOP.xy;
        weaveH = dot(vWeave, texture2D(uWeave, 6.0 * gFlat) - 0.5);
        ${medic ? '' : HAT}
        // Uneven with wear and weather: blotches, and paler where the sun and the straps get at it.
        float blot = vnoise(vOP.xy * vec2(17.0, 12.0) + vOP.z * 13.0) * 0.6 + vnoise(vOP.yx * 41.0 + vOP.z * 37.0) * 0.4, top = smoothstep(0.35, 0.95, normalize(vON).y) * vWeave.x;
        diffuseColor.rgb *= 1.0 + weaveH * 0.8 + (blot - 0.5) * 0.7 * any;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3333))) * vec3(1.55, 1.3, 1.1) + 0.006, top * (0.08 + 0.3 * blot));
        // Dirt: splashed up the boots and shins, ground into the knees, the seat of the coat's hem and the cuffs.
        float up = vOP.y, arm = abs(vOP.x), knee = exp(-pow((up - 0.5) / 0.075, 2.0)) * smoothstep(0.2, -0.5, normalize(vON).z), hem = smoothstep(0.86, 0.72, up) * step(0.6, up) * vWeave.x, cuff = smoothstep(0.44, 0.55, arm);
        float much = max(max(smoothstep(0.45, 0.0, up) * 0.8, knee * 0.8), max(hem * 0.6, cuff * 0.6)) + 0.08;
        if (vStuff.z > 0.0 && much > 0.12) gDirt = vStuff.z * smoothstep(0.62, 0.1, blot + (vnoise(vOP.xy * 130.0 + vOP.z * 90.0) - 0.5) * 0.3 + 0.55 - much) * min(1.0, much * 1.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.062, 0.047, 0.031) * (0.75 + 0.5 * blot), gDirt * 0.72);
      }
      ${CREASED.color}
      ${medic ? SEWN : WORN_COLOR + gapeColor(true)}
      diffuseColor.rgb *= 1.0 - 0.5 * uWet * vStuff.y;
      // (Dark and shining from the water they've stood in, up to an uneven line.)
      if (uWade.y > 0.0) { gDip = uWade.y * smoothstep(0.022, -0.012, vOP.y - uWade.x - 0.03 * vnoise(vOP.xz * 60.0)); diffuseColor.rgb *= 1.0 - 0.58 * gDip; }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.48, 0.55, 0.62), uMitt * vStuff.w * 0.85);
      ${medic ? '' : KNEES}
      ${FROSTED('vStuff.x')}`,
    bump: `${CREASED.bump}
    if (uSheen > 0.5) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
      if (gRib > 0.0) normal = normalize(mix(normal, nonPerturbedNormal, 0.75));
      // How the threads stand, a pixel over and a pixel up: looked at again there, not taken from the card's own differences, which are one for four pixels and make squares of it.
      float deep = (gRib > 0.0 ? 0.0032 : 0.0009) * (1.0 - smoothstep(3.0, 8.0, length(vViewPosition))) * smoothstep(0.25, 0.7, abs(det) / max(length(cross(px, py)), 1e-12)); // (none where a fold's pulled so hard that it's lit as if it faced another way: they came out there as black specks)
      if (deep > 0.0) { vec2 h = vec2(0.0);
        ${medic ? '' : 'if (gRib > 0.0) h = vec2(hatted(vOP + dFdx(vOP), gRib, gFine), hatted(vOP + dFdy(vOP), gRib, gFine)) - hatted(vOP, gRib, gFine); else'}
        { vec2 gx = dFdx(gFlat), gy = dFdy(gFlat); if (max(dot(gx, gx), dot(gy, gy)) < 4e-4) h = vec2(dot(vWeave, texture2D(uWeave, 6.0 * (gFlat + gx))), dot(vWeave, texture2D(uWeave, 6.0 * (gFlat + gy)))) - dot(vWeave, texture2D(uWeave, 6.0 * gFlat));
          // (Where the cloth is pushed together, its threads are closer but stand no steeper.)
          h *= min(vec2(1.0), vec2(length(px), length(py)) / max(vec2(length(gx), length(gy)), 1e-7)); }
        normal = normalize(abs(det) * normal - deep * sign(det) * (h.x * r1 + h.y * r2)); } }`,
    // Cloth is rough, so it stays bright toward its edges, and its nap catches light there.
    light: 'mix(max(ndl, 0.0), smoothstep(-0.12, 1.0, ndl) * 0.96, min(1.0, dot(vWeave.xyz, vec3(1.0))))',
    glow: `${medic ? '' : `if (uLamp > 0.0) { // the headlamp, lit: a hot middle, the reflector round it dimmer and in rings, bright again at its rim, and what spills on its case, its band and the hat
      vec3 q = vOP - vec3(0.0, 1.7122, -0.1328); float r = length(q.xy) / 0.0112;
      if (vDye.a > 0.85) outgoingLight += uLamp * vec3(0.95, 1.0, 1.06) * (14.0 * exp(-r * r * 9.0) + 1.1 * (0.55 + 0.45 * cos(r * 17.0)) * smoothstep(1.15, 0.5, r) + 1.6 * smoothstep(0.72, 0.95, r)) * (0.35 + 0.65 * abs(dot(normalize(vWN), normalize(uEye - vWP))));
      else if (vOP.y > 1.6 && vOP.z < 0.0) outgoingLight += uLamp * (diffuseColor.rgb + 0.01) * vec3(0.95, 1.0, 1.06) * 1.5 * exp(-dot(q, q) * 1300.0);
    }
    `}{ float e = 1.0 - abs(dot(normalize(vWN), normalize(uEye - vWP))), nap = dot(vWeave.xyz, vec3(1.0)); outgoingLight += uBounce * (diffuseColor.rgb * 1.25 + 0.008) + (uSkyC * (0.05 + diffuseColor.rgb) * 0.4 + reflectedLight.directDiffuse * 0.5) * 0.35 * e * e * (0.35 + 0.65 * e) * (0.35 + nap) * (1.0 - 0.6 * uWet); }`,
  });
}
/**
 * Skin: pores, and weather in the colour of it (red nose, cheeks and ears, a browner brow), before the needs go on; and how it takes light, which soaks
 * in and comes out red a little way round into the shade.
 */
const FLESH = {
  vars: 'varying vec3 vOP; float poreH = 0.0, gPore = 0.0; float pores(vec3 p) { return vnoise(p.xy * 1500.0 + p.z * 900.0) * 0.6 + vnoise(p.yx * 800.0 + p.z * 1300.0) * 0.4 - 0.5; }',
  color: `diffuseColor.rgb *= vec3(0.86, 0.84, 0.82);
      if (uSheen > 0.5) {
        vec3 o = vec3(abs(vOP.x), vOP.yz);
        float raw = exp(-dot(o - vec3(0.0, 1.61, -0.118), o - vec3(0.0, 1.61, -0.118)) * 2600.0) + 0.5 * exp(-dot(o - vec3(0.048, 1.622, -0.075), o - vec3(0.048, 1.622, -0.075)) * 2200.0) + 0.8 * smoothstep(0.08, 0.089, o.x);
        float patchy = vnoise(vOP.xy * 95.0 + vOP.z * 70.0) * 0.6 + vnoise(vOP.yx * 260.0 + vOP.z * 190.0) * 0.4;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.98, 0.7, 0.66), clamp(raw * (0.2 + 0.7 * patchy), 0.0, 1.0)) * (0.95 + 0.1 * patchy) * mix(vec3(1.0), vec3(0.93, 0.86, 0.78), smoothstep(1.655, 1.68, vOP.y));
        float near = 1.0 - smoothstep(0.25, 0.6, 1000.0 * length(fwidth(vOP))); // gone before they're smaller than a pixel
        gPore = near; poreH = near > 0.0 ? near * pores(vOP) : 0.0; diffuseColor.rgb *= 1.0 + poreH * 0.22;
      }
      // The brows are in the photograph; close to, they're parted into hairs, combed out and up.
      if (uSheen > 0.5 && vOP.z < -0.05) { float x = abs(vOP.x), brow = smoothstep(0.004, 0.012, x) * smoothstep(0.066, 0.056, x) * smoothstep(1.650, 1.655, vOP.y) * smoothstep(1.671, 1.665, vOP.y) * smoothstep(0.16, 0.07, dot(diffuseColor.rgb, vec3(0.3333)));
        diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * vnoise(vec2(x * 900.0 - vOP.y * 1100.0, vOP.y * 170.0 + x * 60.0)), brow); }
      diffuseColor.rgb *= 1.06;`,
  bump: `if (uSheen > 0.5 && gPore > 0.0) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
      vec2 h = gPore * (vec2(pores(vOP + dFdx(vOP)), pores(vOP + dFdy(vOP))) - pores(vOP)); normal = normalize(abs(det) * normal - 0.00022 * sign(det) * (h.x * r1 + h.y * r2)); }`,
  light: 'uSheen < 0.5 ? vec3(max(ndl, 0.0)) : pow(clamp((ndl + vec3(0.32, 0.12, 0.07)) / vec3(1.32, 1.12, 1.07), 0.0, 1.0), vec3(1.35, 1.12, 1.07))',
  /** Skin's thin film of oil, more down the middle of the face. */
  oil: '0.13 + 0.12 * exp(-vOP.x * vOP.x * 1500.0) - 0.16 * poreH',
};
/** A medic shaves, and has a picture of a shaved face. Far off, or if that picture didn't come, the skin's colours are your own and the dark under your beard is brought back to a shadow of stubble. */
const madeShaved = (plain: { value: number }, tan = 0xffffff, own = picture('face_shaven')) => patch(new THREE.MeshLambertMaterial({ color: tan, map: own ?? picture('face'), ...relief('face_n') }), {
  plain, key: own ? 'made-shaved' : 'made-shaved-own', rim: 0.5, shine: { gloss: FLESH.oil }, light: FLESH.light, bump: FLESH.bump, vpars: 'varying vec3 vOP;', pars: FLESH.vars, vmain: `vOP = position; ${JOINTED}`,
  color: `${FLESH.color} ${own ? 'if (uPlain > 0.5) ' : ''}{ float l = dot(diffuseColor.rgb, vec3(0.3333)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.2, 0.125) * (0.72 + 1.6 * l), smoothstep(0.17, 0.07, l) * smoothstep(1.665, 1.63, vOP.y) * smoothstep(0.03, 0.005, vOP.z) * 0.9); }`,
});
/** Your own face, which shows what you need: shadowed or hollow, flushed, blue-lipped, cracked with thirst, beaded with sweat or rain, pale or green. */
const madeNeeds = (k: Skin, plain: { value: number }) => patch(new THREE.MeshLambertMaterial({ map: picture('face'), ...relief('face_n') }), {
  plain, key: 'made-needs', rim: 0.5, shine: { gloss: `gBead + ${FLESH.oil}` }, light: FLESH.light, bump: FLESH.bump, uniforms: { uStainA: { value: picture('needs_a') }, uStainB: { value: picture('needs_b') }, uSkinA: k.a, uSkinB: k.b, uPale: k.pale, uGreen: k.green },
  vpars: 'attribute vec3 aStainA; attribute vec3 aStainB; varying vec3 vSA; varying vec3 vSB; varying vec3 vOP;', vmain: `vOP = position; vSA = aStainA; vSB = aStainB; ${JOINTED}`,
  pars: FLESH.vars + 'varying vec3 vSA; varying vec3 vSB; uniform sampler2D uStainA, uStainB; uniform vec3 uSkinA, uSkinB; uniform float uPale, uGreen; float gBead = 0.0;',
  color: `${FLESH.color} { vec3 a = vSA, b = vSB, c = diffuseColor.rgb; float split = 0.0;
      if (uPlain < 0.5) { a = texture2D(uStainA, vMapUv).rgb; b = texture2D(uStainB, vMapUv).rgb; split = smoothstep(0.7, 0.95, b.g) * smoothstep(0.3, 0.12, a.b); }
      float lip = smoothstep(0.6, 0.95, b.g); b.g *= 0.3 + 0.7 * lip; a.b *= 0.5 + 0.5 * lip; a *= uSkinA; b *= uSkinB;
      c = mix(c, vec3(0.2, 0.082, 0.052), 0.55 * lip); // weathered lips, not painted ones
      float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, l * (vOP.y > 1.64 && vOP.z < -0.03 ? vec3(1.45, 0.95, 0.7) : vec3(0.72, 0.5, 0.38)), 0.9 * smoothstep(0.13, 0.05, l)); // what shows between the hairs of the beard: as brown, and in their shade
      c = mix(c, l * vec3(1.28, 1.12, 1.02) + 0.03, uPale * 0.6 * (1.0 - 0.7 * lip)); c = mix(c, l * vec3(1.0, 1.06, 0.6), uGreen * 0.6);
      c *= mix(vec3(1.0), vec3(0.5, 0.36, 0.44), a.r); c *= mix(vec3(1.0), vec3(0.46, 0.38, 0.38), b.r);
      c = mix(c, l * vec3(2.0, 0.68, 0.6), a.g * 0.6); c = mix(c, l * vec3(0.98, 0.76, 1.06), b.g * 0.7); // dusky, as cold lips are, not violet
      c = mix(c, vec3(0.4, 0.27, 0.21), a.b * 0.5); c = mix(c, vec3(0.2, 0.03, 0.025), split * uSkinA.z * lip);
      c += b.b * 0.12; gBead = b.b * 0.95 + uSkinB.z * 0.12; diffuseColor.rgb = c; }`,
});
/**
 * An eye, painted by how far it is from where it looks (`t`: 0 the middle of the pupil, 1 the edge of the iris): grey-blue threads and a warmer ring round the pupil,
 * the dark rim melting into the white, and the white itself no brighter than skin, pinker to the corners, in the shade of the lid.
 */
const EYE = `vec3 ball = vec3(sign(vOP.x) * 0.02932, 1.6499, -0.07404), d = normalize(vOP - ball), gaze = vec3(sign(vOP.x) * 0.0003, -0.1722, -0.9851); float turned = acos(clamp(dot(d, gaze), -1.0, 1.0)), t = turned / 0.375, px = max(fwidth(t), 0.02);
      vec3 side = d - gaze * dot(d, gaze); float way = atan(side.y, side.x), thread = vnoise(vec2(way * 9.0 + 40.0, t * 1.6)) * 0.6 + vnoise(vec2(way * 21.0 + 90.0, t * 3.0)) * 0.4, lid = mix(0.28, 1.0, smoothstep(1.6595, 1.6515, vOP.y));
      vec3 iris = mix(vec3(0.045, 0.075, 0.095), vec3(0.15, 0.2, 0.215), smoothstep(0.25, 0.8, thread)); iris = mix(iris, vec3(0.15, 0.105, 0.055), 0.6 * smoothstep(0.68, 0.42, t + 0.2 * (thread - 0.5))); iris *= 1.0 - 0.8 * smoothstep(0.74, 1.0, t);
      vec3 white = mix(vec3(0.33, 0.285, 0.255), vec3(0.24, 0.13, 0.105), smoothstep(0.62, 0.95, turned + 0.12 * vnoise(vOP.xy * 900.0))); white = mix(white, vec3(0.4, 0.15, 0.13), uRed * 0.6);
      diffuseColor.rgb = mix(mix(vec3(0.003), iris, smoothstep(0.34 - px, 0.34 + px, t)), white, smoothstep(0.93, 1.08 + px, t)) * lid;`;
/** The eyes and the inside of the mouth, and the rag round a cut hand (all the way down at the wrist: `vOP.y`). */
const madeEyes = (k: Skin) => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
  key: 'made-eyes', shine: { gloss: 'vOP.y > 1.62 ? 0.95 : vOP.y > 1.4 ? 0.45 : 0.0' }, uniforms: { uRed: k.red, uRag: k.rag }, vpars: 'varying vec3 vOP;', vmain: `vOP = position; ${JOINTED}`, pars: 'varying vec3 vOP; uniform float uRed, uRag;',
  color: `if (vOP.y < 1.4 && uRag < 0.5) discard; if (vOP.y > 1.62) { ${EYE} }
    else if (vOP.y > 1.4) diffuseColor.rgb *= mix(0.16, 0.8, smoothstep(0.0235, 0.009, abs(vOP.x))) * smoothstep(-0.066, -0.084, vOP.z); // teeth go back into the dark of the mouth`,
  // The sky in a wet eye, whichever way the sun is.
  glow: 'if (vOP.y > 1.62 && uSheen > 0.5) { vec3 to = normalize(uEye - vWP), up = reflect(-to, normalize(vWN)); outgoingLight += (uSkyC + 0.03) * (0.12 * smoothstep(0.0, 0.6, up.y) + 1.3 * pow(max(0.0, dot(up, normalize(vec3(0.35, 0.75, 0.0) + to * 0.6))), 60.0)); }',
});
/**
 * The ruff is a wild dog's fur: grey-brown and thick at the skin, then buff, then a dark band and a pale tip on the long hairs, no two alike.
 * The bobble on the hat is of the hat's own yarn.
 */
const PELT = `{ float hair = vnoise(vec2(vMapUv.x * 190.0, 2.0)) , other = vnoise(vec2(vMapUv.x * 70.0 + 9.0, vOP.y * 40.0 + vOP.x * 60.0)), up = 1.0 - vMapUv.y, was = clamp(dot(diffuseColor.rgb, vec3(0.3333)) * 2.4, 0.45, 1.25);
      vec3 fur = mix(vec3(0.15, 0.123, 0.1), vec3(0.3, 0.225, 0.157), smoothstep(0.1, 0.5, up + 0.3 * (hair - 0.5)));
      fur = mix(fur, vec3(0.075, 0.06, 0.052), smoothstep(0.45, 0.6, up + 0.3 * (hair - 0.5)) * smoothstep(0.25, 0.55, other)); fur *= 0.58 + 0.5 * hair; fur = mix(fur, vec3(0.38, 0.31, 0.235), 0.75 * smoothstep(0.68, 0.9, up + 0.2 * (other - 0.5)) * smoothstep(0.35, 0.7, hair));
      if (vOP.y > 1.76) fur = vec3(0.036, 0.034, 0.035) * (0.55 + hair) * (0.5 + 0.8 * up);
      diffuseColor.rgb = fur * (0.6 + 0.5 * was); if (uSheen > 0.5) diffuseColor.a *= smoothstep(-0.25, 0.25, hair - 0.75 * smoothstep(0.35, 1.0, up)); }`;
/** Locks of hair: `frost` how much hoar they take, `gleam` how they catch the sun; `face`: those on the head (../art/beard.py), which have their colour already. */
const madeHair = (w: Wear, map: THREE.Texture, frost: number, gleam: number, face = false) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, map, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true }), {
  key: `made-hair${face ? '-face' : ''}`, soft: true, rim: 0.3, uniforms: { uFrostK: w.frost, uTakes: { value: frost }, uOpen: w.garb.uOpen }, vpars: 'varying vec3 vOP; uniform float uOpen;', vmain: `vOP = position; ${face ? '' : RUFF_VMAIN} ${JOINTED}`,
  pars: 'varying vec3 vOP; uniform float uFrostK, uTakes, uOpen;', color: `{ ${face ? 'diffuseColor.rgb *= 2.6;' : `${RUFF_COLOR + PELT} if (uSheen > 0.5) diffuseColor.rgb *= mix(vOP.y > 1.76 ? 0.42 : 0.66, 1.12, smoothstep(1.0, 0.45, vMapUv.y));`}
      ${FROSTED('uTakes')} }`, light: '0.3 * max(ndl, 0.0) + 0.7 * smoothstep(-0.35, 1.0, ndl)', glow: strands(gleam),
});

/** A medic's helmet, its strap, and the goggles pushed up on it: scuffed plastic, and the sky in the lens (the smooth brown front of them). */
const madeHelmet = (plain: { value: number }) => patch(new THREE.MeshLambertMaterial({ map: picture('medic'), ...relief('medic_n'), side: THREE.DoubleSide }), {
  plain, key: 'made-helmet', rim: 0.5, vpars: 'varying vec3 vOP;', vmain: `vOP = position; ${JOINTED}`, pars: 'varying vec3 vOP; float slick = 0.35;', shine: { gloss: 'slick' },
  color: `{ float worn = vnoise(vOP.xy * 60.0 + vOP.z * 45.0) * 0.6 + vnoise(vOP.yx * 190.0 + vOP.z * 150.0) * 0.4; bool lens = vOP.z < -0.11 && vOP.y > 1.7 && diffuseColor.r > diffuseColor.b * 1.35 && diffuseColor.r < 0.16;
      slick = lens ? 0.95 : 0.42 - 0.3 * worn; if (!lens) diffuseColor.rgb *= 0.78 + 0.3 * worn; }`,
});

/** Changes a body into the one built in Blender once that's in; till then (or without it) the sculpted one, as detailed as the pace allows. */
export function wearBody(b: Body, kind: 'you' | 'medic') {
  const s = built('survivor');
  if (b.made || (kind === 'medic' && s && !modelReady('medic'))) return;
  if (!s) { b.mesh.geometry = bodyShape(kind); return; }
  if (s.bones[0] !== BONES[0].name || s.bones.some((n, i) => n !== BONES[i].name)) seat(s, BONES.map((q) => q.name));
  const medic = kind === 'medic', detail = () => DETAIL.least, plain = { value: 0 }, own = (m: THREE.Material) => { b.mats.push(m); return m; };
  const more = (g: THREE.BufferGeometry, m: THREE.Material, shade: boolean, plain?: { value: number }) => { const o = ranged(sized(new THREE.SkinnedMesh(g, own(m))), detail, 9, plain); o.bind(b.mesh.skeleton, b.mesh.bindMatrix); o.castShadow = shade; o.receiveShadow = true; o.frustumCulled = false; b.mesh.add(o); b.more.push(o); };
  const hat = medic && built('medic');
  if (hat) { seat(hat, BONES.map((q) => q.name)); const far = { value: 0 }, g = made.get('headgear') ?? groupShape(hat.groups.get('headgear')!); made.set('headgear', g); more(g, madeHelmet(far), true, far); }
  if (medic && !hat && sculpted) more(kitShape(), b.mat, true); else b.mat.dispose();
  b.mesh.geometry = madeShape(kind, 'cloth'); b.skirt = new Skirted(b.mesh.geometry.userData.skirt as Skirt, BONES, LEGS); const drape = { value: b.skirt.tex }; b.mesh.material = own(madeCloth(b.wear, medic, plain, drape, b.folds)); b.mesh.customDepthMaterial = own(skirtShade(drape)) as THREE.MeshDepthMaterial; ranged(b.mesh, detail, 9, plain); b.mesh.updateMorphTargets();
  more(madeShape(kind, 'face'), medic ? madeShaved(plain, b.tan) : madeNeeds(b.skin, plain), true); more(madeShape(kind, 'eyes'), madeEyes(b.skin), false);
  more(madeShape(kind, 'beard'), madeHair(b.wear, picture('beard'), 0.55, 0.16, true), false);
  // A rescuer's jacket has a plain collar: no fur on it.
  if (!medic) more(madeShape(kind, 'fur'), madeHair(b.wear, picture('tuft'), 0.85, 0.35), true);
  b.made = true;
}
/** Pulls every part of a body that can be: `shapes` says how far, 0..1, by name. */
export function pull(b: Body, shapes: Record<string, number>) {
  if (!b.made) return;
  for (const m of [b.mesh, ...b.more]) { const to = m.morphTargetInfluences, by = m.morphTargetDictionary; if (to && by) for (const n in by) to[by[n]] = shapes[n] ?? 0; }
}
/** What a medic wears without the helmet built in Blender: the sculpted one, crosses and tape. */
function kitShape(): THREE.BufferGeometry {
  let g = made.get('kit');
  if (!g) {
    const { body: B, head: H } = model(), old = shape('medic'), pos = B.pos.slice(), cross = H.slots.indexOf('cross'); g = new THREE.BufferGeometry();
    // The coat has folds now: what's sewn on it stands a little further out, clear of them.
    for (let i = 0; i < B.slot.length; i++) if (B.slot[i] === cross) for (let k = 0; k < 3; k++) pos[i * 3 + k] += B.normal[i * 3 + k] / 127 * 0.009;
    for (const [n, a] of Object.entries(old.attributes)) g.setAttribute(n, n === 'position' ? new THREE.BufferAttribute(pos, 3) : a);
    g.setIndex(new THREE.BufferAttribute(B.index.slice((H.runs[0] + H.runs[1]) * 3), 1)); made.set('kit', g);
  }
  return g;
}

export interface Body { mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; mat: THREE.Material; wear: Wear; skin: Skin; /** What else is drawn of it, and all its materials. */ more: THREE.SkinnedMesh[]; mats: THREE.Material[]; made: boolean; /** Its fingers, left and right. */ hands: Fingers[]; /** Creases at its elbows and knees (./creases.ts). */ folds: Creases; /** The skirt of its coat, once it's the one built in Blender. */ skirt?: Skirted; /** What a medic's skin is dyed, if not left as the picture has it. */ tan?: number }
export function makeBody(kind: 'you' | 'medic'): Body {
  const wear: Wear = { frost: { value: 0 }, wet: { value: 0 }, wade: { value: new THREE.Vector2() }, thin: { value: 0 }, mitt: { value: 0 }, garb: garbU() }, mat = cloth(wear), mesh = sized(new THREE.SkinnedMesh(bodyShape(kind), mat));
  const bones = BONES.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
  BONES.forEach((b, i) => { if (b.parent < 0) { bones[i].position.copy(b.at); mesh.add(bones[i]); } else { bones[i].position.copy(b.at).sub(BONES[b.parent].at); bones[b.parent].add(bones[i]); } });
  const hands = HANDS.map((h, i) => new Fingers(h, bones[BONE[i ? 'handR' : 'handL']], i ? 'R' : 'L'));
  mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton([...bones, ...hands.flatMap((h) => h.joints)]));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; // it's always by you, and its box doesn't follow its joints
  const skin: Skin = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, pale: { value: 0 }, green: { value: 0 }, red: { value: 0 }, rag: { value: 0 } };
  return { mesh, bones, mat, wear, skin, more: [], mats: [mat], made: false, hands, folds: creases() };
}

const TOOLS = ['axe', 'hatchet', 'knife'] as const;
/** A scanned tool's shape: its handle runs forward (-z), its edge looks down. */
export function toolShape(which: (typeof TOOLS)[number], size: number, at: V): THREE.BufferGeometry {
  const t = model().tools[TOOLS.indexOf(which)], g = new THREE.BufferGeometry(), col = Float32Array.from(t.color, (v) => v / 255), c = new THREE.Color();
  for (let i = 0; i < col.length; i += 3) c.setRGB(col[i], col[i + 1], col[i + 2], THREE.SRGBColorSpace).toArray(col, i);
  g.setAttribute('position', new THREE.BufferAttribute(t.pos.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(t.normal, (v) => v / 127), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(t.pos.length / 3 * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex([...t.index]);
  return g.scale(size, size, size).translate(...at);
}

/** The bow saw: a sprung steel bow with a grip at its near end, and a toothed blade pulled tight across it. Lies like the scanned tools, the fist round the grip. */
export function bowSaw(b: Build, m: THREE.Material, at?: THREE.Matrix4) {
  const was = b.at; b.at = at ?? was;
  const bow = [[0, -0.045, 0.02], [0, 0.02, -0.015], [0, 0.1, -0.07], [0, 0.138, -0.2], [0, 0.138, -0.45], [0, 0.105, -0.6], [0, 0.03, -0.69], [0, -0.045, -0.715]].map((p) => new THREE.Vector3(...p as V));
  b.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bow), 30, 0.0105, 7), '#b23c18');
  b.log(m, [0, -0.012, 0.012], [0, 0.072, -0.05], 0.0165, '#1d1f21', 0.0155, 9); // rubber sleeve
  for (const z of [0.012, -0.708]) b.box(m, [0, -0.05, z], [0.009, 0.034, 0.022], '#7d8388').log(m, [-0.011, -0.055, z], [0.011, -0.055, z], 0.0055, '#c9cdd0', 0.0055, 6);
  b.box(m, [0, 0.0, 0.035], [0.01, 0.06, 0.006], '#6f767b', [0.5, 0, 0]); // the lever that strains the blade
  b.box(m, [0, -0.057, -0.348], [0.0016, 0.017, 0.71], '#b9c0c5');
  // Teeth: sets of four cutters and a deep-cut raker.
  const pos: number[] = [], n = 70;
  for (let i = 0; i < n; i++) { const z = -0.006 - i * 0.684 / n, d = 0.684 / n, x = i % 5 === 4 ? 0 : i % 2 ? 0.0011 : -0.0011, y = -0.0655; pos.push(0, y, z, x, y - (i % 5 === 4 ? 0.006 : 0.009), z - d / 2, 0, y, z - d, 0, y, z - d, x, y - 0.007, z - d / 2, 0, y, z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); b.add(m, g, '#d5dadd');
  b.at = was;
}
