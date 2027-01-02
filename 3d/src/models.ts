/**
 * The models built in Blender: the survivor, the animals, the trees, the undergrowth and what lies about a camp or is set in the ice (../art/blender), and the bow and your gloves (./bow.ts), the planes and boats (./rides.ts), and your toboggan (./sled3d.ts), packed by ../art/models.mjs with three
 * amounts of detail over the same corners, and their pictures. They hang on the joints the sculpted ones had, so ./people.ts and
 * ./beasts.ts move them just the same. Whatever doesn't arrive is drawn as it was sculpted in code.
 */
import * as THREE from 'three';
import beard from './art/beard.webp';
import bow from './art/bow.webp';
import bowN from './art/bow_n.webp';
import camp from './art/camp.webp';
import campN from './art/camp_n.webp';
import creases from './art/creases.webp';
import face from './art/face.webp';
import faceN from './art/face_n.webp';
import needsA from './art/face_needs_a.webp';
import needsB from './art/face_needs_b.webp';
import faceShaven from './art/face_shaven.webp';
import feather from './art/feather.webp';
import fishing from './art/fishing.webp';
import fishingN from './art/fishing_n.webp';
import fireweed from './art/fireweed.webp';
import heath from './art/heath.webp';
import floor from './art/floor.webp';
import flora from './art/flora.webp';
import floraN from './art/flora_n.webp';
import bedding from './art/bedding.webp';
import beddingN from './art/bedding_n.webp';
import hewn from './art/hewn.webp';
import hewnN from './art/hewn_n.webp';
import medic from './art/medic.webp';
import medicN from './art/medic_n.webp';
import needles from './art/needles.webp';
import needlesN from './art/needles_n.webp';
import needlesS from './art/needles_s.webp';
import rocks from './art/rocks.webp';
import sled from './art/sled.webp';
import sledN from './art/sled_n.webp';
import spruces from './art/spruces.webp';
import sprucesN from './art/spruces_n.webp';
import sprucesS from './art/spruces_s.webp';
import survivor from './art/survivor.webp';
import survivorN from './art/survivor_n.webp';
import tools from './art/tools.webp';
import toolsN from './art/tools_n.webp';
import tuft from './art/tuft.webp';
import wild from './art/wild.webp';
import wildN from './art/wild_n.webp';
import guts from './art/guts.webp';
import gutsN from './art/guts_n.webp';
import { packed } from './packed';

/** The animals, and a moose and a deer that have been eaten from: down to the ribs (`cut`), or to the bones (`bare`). Each is <name>.bin, .webp and _n.webp in ./art. */
export const ANIMALS = ['moose', 'bear', 'deer', 'wolf', 'fox', 'hare', 'otter', 'owl', 'grouse', 'jay', 'loon', 'raven', 'eagle', 'moosecut', 'moosebare', 'deercut', 'deerbare'] as const;
export type AnimalModel = typeof ANIMALS[number];
export type Model = 'survivor' | 'spruce' | 'spruce2' | 'spruce3' | 'spruce4' | 'camp' | 'larder' | 'bedding' | 'flora' | 'wild' | 'rocks' | 'bow' | 'rides' | 'medic' | 'tools' | 'sled' | 'fishing' | 'stores' | 'roofs' | 'fallen' | 'wood' | 'handtools' | 'birchstump' | 'cabinfront' | 'iceslabs' | 'lodge' | 'shrooms' | 'logsnow' | 'guts' | AnimalModel;
/** `runs`: how many numbers of the triangle list are for near, middling and far. */
export interface Part { name: string; at: number; corners: number; runs: number[] }
interface Head { bones: string[]; groups: { name: string; corners: number; size: number; uv: [number, number]; bright: number; tone: boolean; bones: boolean; parts: Part[]; stains?: number; morphs?: { name: string; corners: number; size: number }[]; turns?: boolean }[] }
export interface Group { name: string; corners: number; attributes: Record<string, THREE.BufferAttribute>; /** The shapes it can pull (a jaw dropped, a lid shut): how far each corner goes, and how its direction turns. */ morphs?: { position: THREE.BufferAttribute[]; normal?: THREE.BufferAttribute[] }; parts: (Part & { index: Uint16Array[] })[] }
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
    for (let k = 0; k < (g.stains ?? 0); k++) a[`aStain${'AB'[k]}`] = new THREE.BufferAttribute(take(c * 3), 3, true);
    if (g.bones) { a.skinIndex = new THREE.BufferAttribute(Float32Array.from(take(c * 4)), 4); a.skinWeight = new THREE.BufferAttribute(take(c * 4), 4, true); }
    const parts = g.parts.map((p) => ({ ...p, index: p.runs.map((k) => new Uint16Array(take(k * 2).buffer)) })), morphs = g.morphs && { position: [] as THREE.BufferAttribute[], ...(g.turns ? { normal: [] as THREE.BufferAttribute[] } : {}) };
    for (const m of g.morphs ?? []) {
      const who = new Uint16Array(take(m.corners * 2).buffer), spread = (from: Int16Array | Int8Array, k: number) => { const out = new Float32Array(c * 3); for (let i = 0; i < who.length; i++) for (let q = 0; q < 3; q++) out[who[i] * 3 + q] = from[i * 3 + q] * k; const t = new THREE.BufferAttribute(out, 3); t.name = m.name; return t; };
      morphs!.position.push(spread(new Int16Array(take(m.corners * 6).buffer), m.size / 32767)); if (g.turns) morphs!.normal!.push(spread(new Int8Array(take(m.corners * 3).buffer), 2 / 127));
    }
    groups.set(g.name, { name: g.name, corners: c, attributes: a, parts, morphs });
  }
  return { bones: head.bones, groups };
}

const BINS = import.meta.glob<string>('./art/*.bin', { eager: true, query: '?url', import: 'default' }), SKINS = import.meta.glob<string>('./art/{moose,bear,deer,wolf,fox,hare,otter,owl,grouse,jay,loon,raven,eagle,moosecut,moosebare,deercut,deerbare,deerflay,mooseflay}{,_n,_h}.webp', { eager: true, import: 'default' });
/** Whether its coat was combed hair by hair (../art/blender/groom.py): then it has a third picture, of how high the coat stands at each place. */
export const groomed = (n: string) => `./art/${n}_h.webp` in SKINS;
const FEATHERED = new Set<AnimalModel>(['owl', 'grouse', 'jay', 'loon', 'raven', 'eagle']);
const skins = (n: AnimalModel): Record<string, string> => ({ [n]: SKINS[`./art/${n}.webp`], [`${n}_n`]: SKINS[`./art/${n}_n.webp`], ...(groomed(n) && { [`${n}_h`]: SKINS[`./art/${n}_h.webp`] }), ...(FEATHERED.has(n) ? { feather } : { tuft }) });
const PICTURES: Record<Model, Record<string, string>> = { survivor: { survivor, survivor_n: survivorN, creases, face, face_n: faceN, needs_a: needsA, needs_b: needsB, beard, tuft }, medic: { medic, medic_n: medicN, face_shaven: faceShaven }, spruce: { needles, needles_n: needlesN, needles_s: needlesS, spruces, spruces_n: sprucesN, spruces_s: sprucesS }, flora: { flora, flora_n: floraN, floor, fireweed, heath }, wild: { wild, wild_n: wildN }, guts: { guts, guts_n: gutsN }, rocks: { rocks }, camp: { camp, camp_n: campN }, bow: { bow, bow_n: bowN }, rides: {}, larder: {}, bedding: { bedding, bedding_n: beddingN }, tools: { tools, tools_n: toolsN }, sled: { sled, sled_n: sledN }, fishing: { fishing, fishing_n: fishingN }, stores: {}, roofs: {}, fallen: {}, wood: {}, handtools: {}, birchstump: {}, cabinfront: { hewn, hewn_n: hewnN }, iceslabs: {}, lodge: {}, shrooms: {}, logsnow: {}, spruce2: {}, spruce3: {}, spruce4: {}, ...Object.fromEntries(ANIMALS.map((n) => [n, skins(n)])) as Record<AnimalModel, Record<string, string>> };
/** The pictures of a deer or a moose cut into that's had its hide taken (../art/blender/flay.py): fetched when one first has. */
export const flay = (kind: 'deer' | 'moose') => Promise.all(([`${kind}flay`, `${kind}flay_n`] as const).map((n) => look(n, SKINS[`./art/${n}.webp`])));
export type Picture = `${'deer' | 'moose'}flay${'' | '_n'}` | 'bedding' | 'bedding_n' | 'hewn' | 'hewn_n' | 'survivor' | 'survivor_n' | 'creases' | 'face' | 'face_n' | 'face_shaven' | 'needs_a' | 'needs_b' | 'beard' | 'tuft' | 'feather' | 'needles' | 'needles_n' | 'needles_s' | 'spruces' | 'spruces_n' | 'spruces_s' | 'flora' | 'flora_n' | 'floor' | 'fireweed' | 'heath' | 'wild' | 'wild_n' | 'guts' | 'guts_n' | 'rocks' | 'camp' | 'camp_n' | 'bow' | 'bow_n' | 'medic' | 'medic_n' | 'tools' | 'tools_n' | 'sled' | 'sled_n' | 'fishing' | 'fishing_n' | AnimalModel | `${AnimalModel}_n` | `${AnimalModel}_h`;
const shapes = new Map<Model, Shape>(), pictures = new Map<Picture, THREE.Texture>(), made = new Set<WeakRef<THREE.BufferGeometry>>(), coming = new Map<Model, Promise<void>>();

/**
 * A phone with little memory (4 GB or less in all, which Android's browsers tell and iPhones don't; those have room) gets the biggest pictures at half the size: a quarter of the
 * memory, and on a screen that small the finest copy of them is seldom looked at.
 */
export const SPARING = sparing(typeof navigator === 'undefined' ? undefined : (navigator as { deviceMemory?: number }).deviceMemory, typeof window === 'undefined' ? 9999 : Math.min(window.innerWidth, window.innerHeight));
export function sparing(memory: number | undefined, across: number) { return memory !== undefined && memory <= 4 && across < 560; }
/** (Not by way of a canvas: that forgets the colour of what's see-through, and every leaf would have a dark edge.) */
async function halved(im: HTMLImageElement): Promise<HTMLImageElement | ImageBitmap> {
  try { return await createImageBitmap(im, { resizeWidth: im.width >> 1, resizeHeight: im.height >> 1, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { return im; }
}
async function look(name: Picture, url: string) {
  if (pictures.has(name)) return;
  const im = new Image(); im.src = url; await im.decode();
  const t = new THREE.Texture(SPARING && im.width >= 1280 ? await halved(im) : im); t.flipY = false; t.anisotropy = name === 'needles_s' || name === 'spruces_s' ? 1 : 4; t.colorSpace = name.endsWith('_n') || name.endsWith('_h') || name === 'needles_s' || name === 'spruces_s' || name === 'rocks' || name === 'creases' || name.startsWith('needs_') ? THREE.NoColorSpace : THREE.SRGBColorSpace; if (name === 'creases') { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true;
  if (name.startsWith('hewn')) t.wrapS = THREE.RepeatWrapping; // (a log runs on past the picture's end)
  pictures.set(name, t);
}
/** Fetches a model and its pictures, once; it's there when all of it is. Never rejects: a later call tries again. */
export function loadModel(name: Model): Promise<void> {
  let p = coming.get(name);
  if (!p) {
    p = Promise.all([packed(BINS[`./art/${name}.bin`]).then(unpackModel), ...Object.entries(PICTURES[name]).map(([n, url]) => look(n as Picture, url))]).then(([s]) => { shapes.set(name, s as Shape); }).catch(() => { coming.delete(name); });
    coming.set(name, p);
  }
  return p;
}
export const model = (name: Model) => shapes.get(name);
const lost = new Set<Model>();
/** Whether a model can be drawn, or won't be coming and has to be done without. The first time it's asked for, it's sent for. */
export function modelReady(name: Model): boolean {
  if (shapes.has(name) || lost.has(name)) return true;
  if (!coming.has(name)) void loadModel(name).then(() => { if (!shapes.has(name)) lost.add(name); });
  return false;
}
/** Puts a model's corners on joints numbered as in `names`, so it can share a skeleton that's already there. */
export function seat(s: Shape, names: string[]) {
  const to = s.bones.map((b) => names.indexOf(b));
  if (to.includes(-1)) throw new Error(`no joint ${s.bones[to.indexOf(-1)]}`);
  for (const g of s.groups.values()) { const a = g.attributes.skinIndex?.array; if (a) for (let i = 0; i < a.length; i++) a[i] = to[a[i]]; }
  s.bones = names;
}
export const picture = (name: Picture) => pictures.get(name)!;
/** A relief picture (<name>_n) for a material. In it green leans up the picture, but these pictures aren't flipped, so up is the way their places count down. */
export const relief = (name: Picture): { normalMap: THREE.Texture; normalScale: THREE.Vector2 } => ({ normalMap: picture(name), normalScale: new THREE.Vector2(1, -1) });

/** One of a model's groups as a shape to draw: its triangles near, middling and far one after another (`ranged` picks). `parts`: only these. */
export function groupShape(g: Group, parts?: string[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry(), list = g.parts.filter((p) => !parts || parts.includes(p.name)), steps = Math.max(...list.map((p) => p.index.length)), runs: [number, number][] = [];
  for (const [n, a] of Object.entries(g.attributes)) geo.setAttribute(n, a);
  if (g.morphs) { geo.morphAttributes.position = g.morphs.position; if (g.morphs.normal) geo.morphAttributes.normal = g.morphs.normal; geo.morphTargetsRelative = true; }
  const ix = new Uint16Array(list.reduce((a, p) => a + p.index.reduce((s, i) => s + i.length, 0), 0));
  let at = 0;
  for (let k = 0; k < steps; k++) { const from = at; for (const p of list) if (p.index[k]) { ix.set(p.index[k], at); at += p.index[k].length; } runs.push([from, at - from]); }
  made.add(new WeakRef(geo)); // not kept by this: a hunt has its own hands and bow made each time
  return tiered(geo, ix, runs);
}
/** Gives a shape a list of triangles in runs, finest first. */
export function tiered(geo: THREE.BufferGeometry, ix: Uint16Array | Uint32Array, runs: [number, number][]): THREE.BufferGeometry {
  geo.setIndex(new THREE.BufferAttribute(ix, 1)); geo.userData.runs = runs; geo.setDrawRange(...runs[0]);
  return geo;
}
/** How big a thing that bends is, told from its shape as it was made. three.js asks that of each to sort them by distance, and works it out through the bones, corner by corner: a tenth of a second as the medics come or wolves show. */
export function sized<M extends THREE.SkinnedMesh>(m: M): M { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); m.boundingSphere = g.boundingSphere!.clone(); m.boundingSphere.radius *= 2; return m; }
/** Draws a tiered shape at the detail wanted: `view` asks as each frame is drawn, `shade` is what throws its shadow (as few triangles as there are, unless told). `plain`: its material's switch (see `plain` in kit.ts), as the simplest shapes have no place on the picture. */
export function ranged<M extends THREE.Mesh>(m: M, view: () => number, shade = 9, plain?: { value: number }): M {
  const pick = (k: number) => { const r = m.geometry.userData.runs as [number, number][] | undefined; if (r) m.geometry.setDrawRange(...r[Math.min(k, r.length - 1)]); };
  m.onBeforeRender = () => { const k = view(); pick(k); if (plain) plain.value = k > 1 ? 1 : 0; }; m.onBeforeShadow = () => pick(shade);
  return m;
}
/** How much detail the pace allows: 0 all of it, 1 about half, 2 a sixth. */
export const DETAIL = { least: 0 };

/** Frees what the graphics card holds of them when a run ends. They're sent to it again when next drawn. */
export function freeModels() { for (const w of made) { const g = w.deref(); if (g) g.dispose(); else made.delete(w); } for (const t of pictures.values()) t.dispose(); }

/** Shares of a corner's joints as they're kept, in whole parts of 255: what rounding leaves over goes to the one that counts most, so they add up. (One part short, and where the shader takes the corner to be is off by that much of the way from the map's own corner: metres. Its shade came out in hard-edged patches with dark lines round them.) */
export function shares(w: readonly number[]): number[] {
  const sum = w.reduce((s, v) => s + v, 0) || 1, out = w.map((v) => Math.round(v / sum * 255)); out[w.indexOf(Math.max(...w))] += 255 - out.reduce((s, v) => s + v, 0); return out;
}

/** Works out where a corner is after the joints have moved it (for `vmain` in a patch), since light, haze and frost need where it really is. */
export const JOINTED = `
      #ifdef USE_SKINNING
        wpp = bindMatrix * vec4(transformed, 1.0);
        wpp = bindMatrixInverse * (boneMatX * wpp * skinWeight.x + boneMatY * wpp * skinWeight.y + boneMatZ * wpp * skinWeight.z + boneMatW * wpp * skinWeight.w);
        wnn = objectNormal;
      #endif
      `;
