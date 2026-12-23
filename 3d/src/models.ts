/**
 * The models built in Blender: the survivor, the moose, the bear, the deer, the wolf, the spruce and what lies about a camp (../art/blender), packed by ../art/models.mjs with three
 * amounts of detail over the same corners, and their pictures. They hang on the joints the sculpted ones had, so ./people.ts and
 * ./beasts.ts move them just the same. Whatever doesn't arrive is drawn as it was sculpted in code.
 */
import * as THREE from 'three';
import bear from './art/bear.webp';
import bearN from './art/bear_n.webp';
import bearFile from './art/bear.bin?url';
import beard from './art/beard.webp';
import camp from './art/camp.webp';
import campN from './art/camp_n.webp';
import campFile from './art/camp.bin?url';
import deer from './art/deer.webp';
import deerN from './art/deer_n.webp';
import deerFile from './art/deer.bin?url';
import face from './art/face.webp';
import faceN from './art/face_n.webp';
import moose from './art/moose.webp';
import mooseN from './art/moose_n.webp';
import mooseFile from './art/moose.bin?url';
import needles from './art/needles.webp';
import needlesN from './art/needles_n.webp';
import spruceFile from './art/spruce.bin?url';
import survivor from './art/survivor.webp';
import survivorN from './art/survivor_n.webp';
import survivorFile from './art/survivor.bin?url';
import tuft from './art/tuft.webp';
import wolf from './art/wolf.webp';
import wolfN from './art/wolf_n.webp';
import wolfFile from './art/wolf.bin?url';
import { packed } from './packed';

export type Model = 'survivor' | 'moose' | 'bear' | 'deer' | 'wolf' | 'spruce' | 'camp';
/** `runs`: how many numbers of the triangle list are for near, middling and far. */
export interface Part { name: string; at: number; corners: number; runs: number[] }
interface Head { bones: string[]; groups: { name: string; corners: number; size: number; uv: [number, number]; bright: number; tone: boolean; bones: boolean; parts: Part[] }[] }
export interface Group { name: string; corners: number; attributes: Record<string, THREE.BufferAttribute>; parts: (Part & { index: Uint16Array[] })[] }
export interface Shape { bones: string[]; groups: Map<string, Group> }

/** Reads a packed file (its layout is at the top of models.mjs). */
export function unpackModel(b: Uint8Array): Shape {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Head, groups = new Map<string, Group>();
  let at = 4 + n;
  const take = (bytes: number) => { const s = b.slice(at, at + bytes); at += bytes + 3 & ~3; return s; };
  for (const g of head.groups) {
    const c = g.corners, [lo, hi] = g.uv, a: Record<string, THREE.BufferAttribute> = {};
    a.position = new THREE.BufferAttribute(Float32Array.from(new Int16Array(take(c * 6).buffer), (v) => v / 32767 * g.size), 3);
    a.uv = new THREE.BufferAttribute(Float32Array.from(new Uint16Array(take(c * 4).buffer), (v) => lo + v / 65535 * (hi - lo)), 2);
    a.normal = new THREE.BufferAttribute(new Int8Array(take(c * 3).buffer), 3, true);
    if (g.bright) a.color = new THREE.BufferAttribute(Float32Array.from(take(c * 3), (v) => (v / 255) ** 2 * g.bright), 3);
    if (g.tone) a.aTone = new THREE.BufferAttribute(take(c * 3), 3, true);
    if (g.bones) { a.skinIndex = new THREE.BufferAttribute(take(c * 4), 4); a.skinWeight = new THREE.BufferAttribute(take(c * 4), 4, true); }
    groups.set(g.name, { name: g.name, corners: c, attributes: a, parts: g.parts.map((p) => ({ ...p, index: p.runs.map((k) => new Uint16Array(take(k * 2).buffer)) })) });
  }
  return { bones: head.bones, groups };
}

const PICTURES = { survivor: { survivor, survivor_n: survivorN, face, face_n: faceN, beard, tuft }, moose: { moose, moose_n: mooseN, tuft }, bear: { bear, bear_n: bearN, tuft }, deer: { deer, deer_n: deerN, tuft }, wolf: { wolf, wolf_n: wolfN, tuft }, spruce: { needles, needles_n: needlesN }, camp: { camp, camp_n: campN } }, FILES = { survivor: survivorFile, moose: mooseFile, bear: bearFile, deer: deerFile, wolf: wolfFile, spruce: spruceFile, camp: campFile };
export type Picture = 'survivor' | 'survivor_n' | 'face' | 'face_n' | 'beard' | 'tuft' | 'moose' | 'moose_n' | 'bear' | 'bear_n' | 'deer' | 'deer_n' | 'wolf' | 'wolf_n' | 'needles' | 'needles_n' | 'camp' | 'camp_n';
const shapes = new Map<Model, Shape>(), pictures = new Map<Picture, THREE.Texture>(), made = new Set<THREE.BufferGeometry>(), coming = new Map<Model, Promise<void>>();

async function look(name: Picture, url: string) {
  if (pictures.has(name)) return;
  const im = new Image(); im.src = url; await im.decode();
  const t = new THREE.Texture(im); t.flipY = false; t.anisotropy = 4; t.colorSpace = name.endsWith('_n') ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.needsUpdate = true;
  pictures.set(name, t);
}
/** Fetches a model and its pictures, once; it's there when all of it is. Never rejects: a later call tries again. */
export function loadModel(name: Model): Promise<void> {
  let p = coming.get(name);
  if (!p) {
    p = Promise.all([packed(FILES[name]).then(unpackModel), ...Object.entries(PICTURES[name]).map(([n, url]) => look(n as Picture, url))]).then(([s]) => { shapes.set(name, s as Shape); }).catch(() => { coming.delete(name); });
    coming.set(name, p);
  }
  return p;
}
export const model = (name: Model) => shapes.get(name);
/** Puts a model's corners on joints numbered as in `names`, so it can share a skeleton that's already there. */
export function seat(s: Shape, names: string[]) {
  const to = s.bones.map((b) => names.indexOf(b));
  if (to.includes(-1)) throw new Error(`no joint ${s.bones[to.indexOf(-1)]}`);
  for (const g of s.groups.values()) { const a = g.attributes.skinIndex?.array; if (a) for (let i = 0; i < a.length; i++) a[i] = to[a[i]]; }
  s.bones = names;
}
export const picture = (name: Picture) => pictures.get(name)!;

/** One of a model's groups as a shape to draw: its triangles near, middling and far one after another (`ranged` picks). `parts`: only these. */
export function groupShape(g: Group, parts?: string[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry(), list = g.parts.filter((p) => !parts || parts.includes(p.name)), steps = Math.max(...list.map((p) => p.index.length)), runs: [number, number][] = [];
  for (const [n, a] of Object.entries(g.attributes)) geo.setAttribute(n, a);
  const ix = new Uint16Array(list.reduce((a, p) => a + p.index.reduce((s, i) => s + i.length, 0), 0));
  let at = 0;
  for (let k = 0; k < steps; k++) { const from = at; for (const p of list) if (p.index[k]) { ix.set(p.index[k], at); at += p.index[k].length; } runs.push([from, at - from]); }
  made.add(geo);
  return tiered(geo, ix, runs);
}
/** Gives a shape a list of triangles in runs, finest first. */
export function tiered(geo: THREE.BufferGeometry, ix: Uint16Array, runs: [number, number][]): THREE.BufferGeometry {
  geo.setIndex(new THREE.BufferAttribute(ix, 1)); geo.userData.runs = runs; geo.setDrawRange(...runs[0]);
  return geo;
}
/** Draws a tiered shape at the detail wanted: `view` asks as each frame is drawn, `shade` is what throws its shadow (as few triangles as there are, unless told). `plain`: its material's switch (see `plain` in kit.ts), as the simplest shapes have no place on the picture. */
export function ranged<M extends THREE.Mesh>(m: M, view: () => number, shade = 9, plain?: { value: number }): M {
  const pick = (k: number) => { const r = m.geometry.userData.runs as [number, number][] | undefined; if (r) m.geometry.setDrawRange(...r[Math.min(k, r.length - 1)]); };
  m.onBeforeRender = () => { const k = view(); pick(k); if (plain) plain.value = k > 1 ? 1 : 0; }; m.onBeforeShadow = () => pick(shade);
  return m;
}
/** How much detail the pace allows: 0 all of it, 1 about half, 2 a sixth. */
export const DETAIL = { least: 0 };

/** Frees what the graphics card holds of them when a run ends. They're sent to it again when next drawn. */
export function freeModels() { for (const g of made) g.dispose(); for (const t of pictures.values()) t.dispose(); }

/** Works out where a corner is after the joints have moved it (for `vmain` in a patch), since light, haze and frost need where it really is. */
export const JOINTED = `
      #ifdef USE_SKINNING
        wpp = bindMatrix * vec4(transformed, 1.0);
        wpp = bindMatrixInverse * (boneMatX * wpp * skinWeight.x + boneMatY * wpp * skinWeight.y + boneMatZ * wpp * skinWeight.z + boneMatW * wpp * skinWeight.w);
        wnn = objectNormal;
      #endif
      `;
