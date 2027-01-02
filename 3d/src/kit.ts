/**
 * Building blocks for the 3D look: the shared shader patch every world material goes through
 * (world position, wind, snow, and the see-through cutaway round the player), and a small mesh
 * builder that merges logs, boxes and blobs into one mesh per material.
 */
import { CANOPY, OVERHEAD } from './canopy';
import * as THREE from 'three';
import { O, OCC } from './frame';
import { DOWN, asks } from './snowmap';
import { SUN, SUNNY } from './sunshade';
import { BRUSH } from './brush';
import { BLOWN, STOOD, WIND, asksWay, blown, wayKey, wayOf, type Sway } from './wind';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Metres per map tile. */
export const S = 2;

/** Values every patched material reads, set once a frame by the world. */
export const U = {
  time: { value: 0 },
  /** How hard things sway, 0..1. */
  wind: { value: 0.2 },
  /** A tree that's been struck: where it stands (x, z), and how far it's thrown just now, over its own ground, for each metre up squared (plants.ts). */
  shake: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The tree you're at work on, over the map (x, z), and whether there is one (0 or 1): its trunk stays whole though it's between you and the eye. */
  work: { value: new THREE.Vector3(0, 0, 0) },
  /** Snow lying on the ground and on things, 0..1. */
  snow: { value: 0 },
  /** Your headlamp, 0 out to 1 lit. */
  lamp: { value: 0 },
  /** Hoarfrost on the trees, 0..1. */
  rime: { value: 0 },
  /** The camera and the player's chest, for the cutaway. */
  eye: { value: new THREE.Vector3() },
  me: { value: new THREE.Vector3() },
  /** How much smaller the view is than walking about: under 1 as you look hard at something, and it counts as that much nearer (`apart`). */
  zoom: { value: 1 },
  /** The way to the sun or moon, its light, and the haze's colour (as shown on screen) and strength toward it. */
  sun: { value: new THREE.Vector3(0, 1, 0) },
  sunCol: { value: new THREE.Color(0, 0, 0) },
  glow: { value: new THREE.Vector3(1, 0.8, 0.6) },
  glowK: { value: 0 },
  /** The colour of the mist (as shown on screen): the sky's, low down. */
  air: { value: new THREE.Vector3(1, 1, 1) },
  /** Light from the open sky, for the edges of figures. */
  sky: { value: new THREE.Color(0, 0, 0) },
  /** Firelight thrown back by the ground round you, on people and animals: it's what keeps a back turned to the fire from going black. */
  bounce: { value: new THREE.Color(0, 0, 0) },
  /** The most the haze ever hides, 0..1; and how thick the mist lies at the lake's level, per metre. */
  haze: { value: 1 },
  mist: { value: 0 },
  /** How wet the open country is from rain, 0..1 (sky.ts); and 1 while surfaces show their gleam and grain (#170), 0 on devices short of time. */
  damp: { value: 0 },
  /** Deep winter (src/game/winter-look.ts), 0..1 each: how much of their snow the boughs have dropped, how glazed the crust on it is, and how wet the thaw has left it. */
  shed: { value: 0 },
  glaze: { value: 0 },
  thaw: { value: 0 },
  /** #277: how much of a blizzard it is, 0..1 (x), and how much sooner its haze hides what stands over your head than what's down by you (y): the low sky takes the tops of the trees first. */
  storm: { value: new THREE.Vector2() },
  shine: { value: 1 },
  /** 1 while the cutaway is on (off for baked pictures and inside). */
  cut: { value: 1 },
  /** 1 while your own shelters are left whole by the cutaway (./eye.ts keeps the eye out of them instead); 0 when it can't, and they give way like trees. */
  home: { value: 1 },
  /** 1 when the screen is drawn with four samples a pixel, so things can thin out smoothly (set by the host); 0 thins them out in dots. */
  soft: { value: 0 },
  /** Which of the pictures laid over each other this is (frame.ts): what fades out in a scatter of dots has another scatter in each, so that it's an even film in all of them. */
  turn: { value: 0 },
};

/** #277: how much darker a blizzard is one way (`v`, from the eye) than level with you and down the wind: overhead, and where it comes from (the east). For the haze and for the sky behind it, so the two meet; `heavy` in sky.ts is the same sum. */
export const HEAVY = 'uniform vec2 uStorm; float heavy(vec3 v) { return 1.0 - uStorm.x * (0.36 * smoothstep(0.0, 0.65, v.y) + 0.13 * smoothstep(-0.1, 1.0, v.x)); }';

/**
 * Materials with no holes in their picture that still thin out as they fade (#169). three.js cuts holes in the shadow
 * of anything set to thin out, and here that spoiled the leaves' shadows too, so host.ts sets these plain for the shadow pass.
 */
export const WHOLE = new Set<THREE.Material>();
/** Runs `draw` with those set plain, and puts them back. */
export function plainly(draw: () => void) {
  for (const m of WHOLE) m.alphaToCoverage = false;
  try { draw(); } finally { for (const m of WHOLE) m.alphaToCoverage = true; }
}

/**
 * The cutaway (metres): things fade out (dithered) between these distances from the line from the eye to the
 * player's chest, and from the eye itself. Foliage clears a wider way than wood (#138). Taps use the middle of
 * each range (World3D.thingAt), so what's cut away on screen never catches a tap.
 */
export const CUT = {
  wood: { path: [0.95, 1.45], eye: [1.0, 1.7] },
  wide: { path: [1.45, 2.35], eye: [2.0, 2.9] },
  /** Seen from above: how far a tree's trunk is from that line, for all of the tree to go. */
  tree: { path: [1.0, 1.6] },
  /** How near a bough comes to that line, or to the eye, for all of it to go (`Patch.bough`). */
  bough: { path: [1.15, 1.75], eye: [1.5, 2.1] },
  /** What stands on posts about camp (#274, `Build.home`): only right at the eye; and what's up on them also where it hides you, a window no wider than you look (`path`: at you, and none at the eye). */
  posts: { path: [0.75, 1.1], eye: [0.45, 0.85] },
} as const;
/** Whether a tree standing at (x, z) has gone to let you see the player; the same sums as in `patch`. */
export function treeGone(x: number, z: number, eye: THREE.Vector3, me: THREE.Vector3): boolean {
  const ax = me.x - eye.x, az = me.z - eye.z, t = ((x - eye.x) * ax + (z - eye.z) * az) / Math.max(1e-4, ax * ax + az * az), k = clamp(t);
  return t < 0.96 && Math.hypot(x - eye.x - ax * k, z - eye.z - az * k) < (CUT.tree.path[0] + CUT.tree.path[1]) / 2;
}
export const cutMid = (k: 'wood' | 'wide') => ({ path: (CUT[k].path[0] + CUT[k].path[1]) / 2, eye: (CUT[k].eye[0] + CUT[k].eye[1]) / 2 });
/**
 * What your shelters are built of. Whatever is built of these with `Build.home` set is left whole by the cutaway; the rest of what they draw
 * (a rack, a woodpile) gives way as ever. They're the only shaders that know of it, so trees and the rest cost what they did.
 * Each corner says which it is (`aHome`), and `Build.group` sees that every one does: draw these with a shape made some other way and it must say too.
 */
const HOME = new WeakSet<THREE.Material>();
export function homely<M extends THREE.Material>(mat: M): M { HOME.add(mat); return mat; }
export const isHomely = (mat: THREE.Material) => HOME.has(mat);
/** How far off something looks, in metres. */
export const apart = (at: THREE.Vector3) => U.eye.value.distanceTo(at) * U.zoom.value;

export interface Patch {
  /** How it moves in the wind (./wind.ts). */
  sway?: Sway;
  /** Takes snow on its upper faces. */
  snow?: boolean;
  /** How much of it holds, 0..1 (boughs shed some and show green), or code for that. */
  hold?: number | string;
  /** How level a face must be for snow to lie on it: from none to full (1 is flat). */
  lie?: [number, number];
  /** Goes see-through between the camera and the player. */
  cut?: boolean;
  /** How much more its cut-out picture counts each time it halves in size, so leaves far off don't thin out to nothing: 0.25 unless it says so, 0 for none. */
  full?: number;
  /** Where its picture is of threads finer than a pixel (bare twigs), 0..1, as code for the shader: far off they're drawn as a haze, as many of a pixel's samples as they'd cover, for there's no single edge of them left to cut out. */
  haze?: string;
  /** Foliage: the see-through corridor and the clear space round the eye are wider (#138). Keep CUT in step. */
  wide?: boolean;
  /** With `wide`: which bits of it go together right at the eye, as code for when (0 to 1, the highest first; a bit has the same all over). Leaf-sized spots unless it says so. */
  bit?: string;
  /** With `wide` and instances: which bough of it a corner is of, as code for the vertex shader: where the bough ends (x, y, z) and how high it leaves the trunk (w), as they're modelled; all noughts for none. A bough goes whole, and fades evenly: by pieces, scraps of it hung in the air. */
  bough?: string;
  /** A tree, each one an instance: where its trunk stands between the camera and the player, all of it above so many metres goes (or as much as code for the vertex shader says, 0..1), not just a window in it (`CUT.tree`), or its top would hang in the air and its trunk stand bare. */
  tree?: number | string;
  /** Uses the geometry's own normals on both faces (foliage cards). */
  soft?: boolean;
  /** Extra code after the diffuse colour is known (vWP: world position, vN: world normal). */
  color?: string;
  /** Light shines through it from behind (leaves, needles, grass), 0..1; or code for how much, where only some of it lets light through. */
  through?: number | string;
  /** The sky catches its edges, 0..1 (people and animals, so they stand out from the trees). */
  rim?: number;
  /**
   * How it takes the light (#170). `gloss`: code for its own gleam when dry, 0..1 (a file about 1, oiled leather 0.3); `metal`: code for how
   * much of that gleam has its own colour; `wet`: how much rain shows on it, 0..1; `grain`: how deep its photo's light and dark are cut in, in
   * metres, seen close to.
   */
  shine?: { gloss?: string; metal?: string; wet?: number; grain?: number };
  /** A switch to draw it with the colour each corner has (`aTone`) instead of its pictures: from far off, and on slow devices. */
  plain?: { value: number };
  /** Extra code once `normal` (view space) is known. */
  bump?: string;
  /** Shrinks away with distance from you, over these metres, so small things don't pop in and out. */
  fade?: [number, number];
  /** Shrinks away right in front of the eye too, over these metres, or it covers the picture. */
  near?: [number, number];
  /** Extra vertex attributes to hand on. */
  vpars?: string; vmain?: string;
  /** Extra code once the joints have moved a corner (`transformed`, before it's seen from the eye). */
  after?: string;
  /** And just before they do, if there's an `after` that needs to know where it was. */
  before?: string;
  pars?: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** Code that looks a picture up a little to one side (`gUv`), so that what's painted on it stirs in the wind (`stirred` in ./wind.ts). Needs `sway`. */
  stir?: string;
  /** Extra light added at the end. */
  glow?: string;
  /** How much of a light is taken in, for `ndl`, the light's slant (-1..1, below 0 from behind): `max(ndl, 0.0)` unless told. */
  light?: string;
  /** A tree's picture: how far toward the sun its own shadow is let off, metres. */
  aloof?: number;
  /** Extra code on the finished colour (as shown on screen), before the haze. */
  last?: string;
  key: string;
}

const BLOWS = { uGale: WIND.blow, uGustA: WIND.a, uGustB: WIND.b, uParted: BRUSH.pic, uPartedAt: BRUSH.mid };
/** Moves a corner in the wind, and shivers a tree that's been struck: then its place over the map and the way it faces are worked out again. */
const swayed = (s: Sway, shade = false) => `{ vec3 tip = vec3(0.0); ${blown(s, shade || undefined)}
          #ifdef USE_INSTANCING
            ${s.as === 'tree' ? 'if (uShake.z != 0.0 && distance(instanceMatrix[3].xz, uShake.xy) < 0.4) { float hh = max(0.0, transformed.y); transformed.xz += uShake.zw * ' + STOOD + ' * hh * min(hh, 3.0); }' : ''}
            wpp = instanceMatrix * vec4(transformed, 1.0);
            ${!shade && (s.leaf || s.shared || s.as === 'low') ? 'if (tip != vec3(0.0)) { wnn = normalize(wnn) + tip; vNormal = normalize((viewMatrix * vec4(wnn, 0.0)).xyz); }' : ''}
          #else
            wpp = vec4(transformed, 1.0);
          #endif
          }`;
/** What a swaying thing throws its shadow with: it moves as the thing does. One for each material, made when it's first asked for and let go with it. */
const SHADES = new WeakMap<THREE.Material, { sway: Sway; made?: THREE.MeshDepthMaterial }>();
export function shadeOf(mat: THREE.Material): THREE.MeshDepthMaterial | undefined {
  const own = SHADES.get(mat); if (!own) return undefined; if (own.made) return own.made;
  const m = own.made = new THREE.MeshDepthMaterial(), { sway } = own; m.customProgramCacheKey = () => `shade-${sway.as}${sway.high ?? ''}${sway.gives === 0 ? '-stiff' : ''}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: U.time, uShake: U.shake }, BLOWS, wayOf(sway));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec4 uShake, uWay; uniform vec2 uWay2; ${BLOWN}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec4 wpp = vec4(transformed, 1.0); vec3 wnn = vec3(0.0);\n${swayed(sway, true)}\n}`);
  };
  mat.addEventListener('dispose', () => { m.dispose(); own.made = undefined; }); return m;
}

/**
 * A copy of a material for a picture of a thing by itself, in an even light from above (the far trees': plants.ts `bake`). What the weather, the eye
 * and the last picture have to do with it isn't asked for but written in as nothing, so its shader is a fraction of the other and soon made: a run's
 * start waits for these before anything else. And the picture is the same whenever it's taken.
 */
const STILL: Record<string, string> = { uCut: '0.0', uSheen: '0.0', uRained: '0.0', uGlaze: '0.0', uOccK: '0.0', uGale: 'vec4(0.0)', uYard: 'vec3(0.0)', uWork: 'vec3(0.0)' }, STILLS = new WeakMap<THREE.Material, THREE.Material>();
export const stilled = (code: string) => code.replace(/uniform (\w+) ([^;{}]+);/g, (all, type: string, names: string) => {
  const each = names.split(',').map((q) => q.trim()), set = each.filter((q) => q in STILL), rest = each.filter((q) => !(q in STILL));
  return set.length ? `${rest.length ? `uniform ${type} ${rest.join(', ')}; ` : ''}${set.map((q) => `const ${type} ${q} = ${STILL[q]};`).join(' ')}` : all;
});
export function stillOf(mat: THREE.Material): THREE.Material {
  let m = STILLS.get(mat); if (m) return m;
  m = mat.clone(); m.blending = THREE.NormalBlending; m.customProgramCacheKey = () => `${mat.customProgramCacheKey()}still`; m.onBeforeCompile = (sh, r) => { mat.onBeforeCompile(sh, r); sh.fragmentShader = stilled(sh.fragmentShader); };
  const own = m; mat.addEventListener('dispose', () => { own.dispose(); STILLS.delete(mat); }); STILLS.set(mat, m); return m;
}

/**
 * How much of a dot of the picture is something that flies through it: kept in the picture's fourth number, 1 for none of it. What lies and stands is laid over the pictures before, so it's calm
 * (frame.ts); a flake or a spark would be all but gone by that. What's cut out of a picture leaves that number alone: how much of a dot a leaf covers is none of its business.
 */
const KEPT = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
export const FLEET = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

/** Water: its ripples run on, so of the pictures before only some is kept (half, by frame.ts's sums). Once it's ice, set `blendAlpha` to 1. */
export const STIRRED = { ...FLEET, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: 0.958 } as const;
/** What walks, flies or is steered, with how far it reaches round a point `up` from its feet, metres: frame.ts looks for it where it was in the picture before, not where the ground was. */
export interface Mover { of: WeakRef<THREE.Object3D>; r: number; up: number; was: THREE.Matrix4; at: number }
export const MOVERS = new Set<Mover>();
export function moves(root: THREE.Object3D, r: number, up = 0) { MOVERS.add({ of: new WeakRef(root), r, up, was: new THREE.Matrix4(), at: -2 }); }

/** Where the engine asks whether the sun is hidden from a spot. */
export const SUN_ASKS = /directLight\.color \*= [^;]*?(getShadow\( directionalShadowMap\[ i \][^;]*?\)) : 1\.0;/;
export function patch<M extends THREE.Material>(mat: M, p: Patch): M {
  if (p.cut) { mat.alphaToCoverage = true; if (!mat.alphaTest) { WHOLE.add(mat); mat.addEventListener('dispose', () => WHOLE.delete(mat)); } }
  if (mat.alphaToCoverage) Object.assign(mat, KEPT); // (after `cut`)
  // Materials with one key share one program, so what the code is made with has to be in it: an animal's matte coat came out glossy when another's was there first.
  mat.customProgramCacheKey = () => p.key + (p.sway ? wayKey(p.sway) : '') + (p.stir ?? '') + (p.fade ?? '') + (p.near ?? '') + (p.full ?? '') + (p.haze ?? '') + (p.tree ?? '') + (p.aloof === undefined ? '' : 'aloof') + (p.rim ?? '') + (p.bit ?? '') + (p.bough ?? '') + (p.shine ? JSON.stringify(p.shine) : '') + (HOME.has(mat) ? 'home' : '');
  if (p.sway) SHADES.set(mat, { sway: p.sway });
  if (p.plain) {
    p = { ...p, uniforms: { ...p.uniforms, uPlain: p.plain }, vpars: ['attribute vec3 aTone; varying vec3 vTone;', p.vpars].join(' '), vmain: ['vTone = aTone;', p.vmain].join(' '), pars: ['uniform float uPlain; varying vec3 vTone;', p.pars].join(' ') };
  }
  const held = (most: number) => (typeof p.hold === 'string' ? `${most.toFixed(3)} * (${p.hold})` : (most * (p.hold ?? 1)).toFixed(3));
  // What grows low or lies about goes down with the snow it stands in, and is trodden flat; down in a deep hole, or in the wall of a trench (so much is gone for half a metre round it), it's buried under what was trodden in on it (snowmap.ts).
  const low = !!p.fade && p.fade[1] < 30;
  mat.onBeforeCompile = (sh) => {
    const home = !!p.cut && HOME.has(mat);
    Object.assign(sh.uniforms, { uTime: U.time, uWind: U.wind, uShake: U.shake, uSnow: U.snow, uRime: U.rime, uEye: U.eye, uMe: U.me, uCut: U.cut, uWork: U.work, uSoft: U.soft, uTurn: U.turn, uSunD: U.sun, uSunC: U.sunCol, uGlow: U.glow, uGlowK: U.glowK, uAir: U.air, uSkyC: U.sky, uBounce: U.bounce, uHaze: U.haze, uMist: U.mist, uRained: U.damp, uSheen: U.shine, uShed: U.shed, uGlaze: U.glaze, uThaw: U.thaw, uStorm: U.storm, uOcc: O.occ, uOccK: O.k, uOccWas: O.was, uOccPx: O.px, uOccBack: O.back, uAirK: O.airK, uAirTint: O.tint, uSunK: SUN.k, uSkyGo: SUN.drift, uSkyMid: SUN.mid, uSkyPic: SUN.sky, uSunFar: SUN.far, uSunWay: SUN.way, uCanopy: CANOPY.map, uCanopyK: CANOPY.k }, home ? { uHome: U.home } : null, p.sway ? { ...BLOWS, ...wayOf(p.sway) } : null, p.aloof === undefined ? null : { uAloof: { value: p.aloof } }, low ? asks : null, p.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vOverhead; uniform float uTime; uniform float uWind; uniform vec4 uShake; uniform float uSnow; uniform vec3 uMe;\n' + OVERHEAD + '\n' + (p.sway ? BLOWN + (asksWay(p.sway) ? ' uniform vec4 uWay; uniform vec2 uWay2;' : '') : '') + ((p.near ?? p.tree ?? p.bough) !== undefined ? ' uniform vec3 uEye;' : '') + (p.bough ? ' uniform float uCut; varying float vBough;' : '') + (p.tree !== undefined ? ' uniform vec3 uWork; varying float vTree;' : '') + (home ? ' attribute float aHome; varying float vHome;' : '') + (low ? DOWN : '') + (p.vpars ?? ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${p.fade ? `#ifdef USE_INSTANCING
          transformed *= 1.0 - smoothstep(${p.fade[0].toFixed(1)}, ${p.fade[1].toFixed(1)}, distance(instanceMatrix[3].xz, uMe.xz));
        #endif` : ''}
        ${p.near ? `#ifdef USE_INSTANCING
          transformed *= smoothstep(${p.near[0].toFixed(1)}, ${p.near[1].toFixed(1)}, distance((instanceMatrix * vec4(0.0, 0.4, 0.0, 1.0)).xyz, uEye));
        #endif` : ''}
        ${low ? `#ifdef USE_INSTANCING
          if (uHere.z > 0.0) { float sunk = min(pressed(instanceMatrix[3].xz, 0.1), 0.0); if (sunk < -0.01) { transformed.y *= mix(1.0, 0.3, smoothstep(0.03, 0.16, -sunk)); transformed.y += sunk / length(instanceMatrix[1].xyz); transformed *= 1.0 - smoothstep(0.1, 0.17, -sunk); } transformed *= 1.0 - smoothstep(0.08, 0.17, -pressed(instanceMatrix[3].xz, 0.5)); }
        #endif` : ''}
        {
          vec4 wpp = vec4(transformed, 1.0); vec3 wnn = normal;
          #ifdef USE_INSTANCING
            mat3 im3 = mat3(instanceMatrix); wpp = instanceMatrix * wpp; wnn = im3 * (wnn / vec3(dot(im3[0], im3[0]), dot(im3[1], im3[1]), dot(im3[2], im3[2])));
          #endif
          ${p.vmain ?? ''}
          ${p.sway ? swayed(p.sway) : ''}
          ${home ? 'vHome = aHome;' : ''}
          ${p.tree === undefined ? '' : `vTree = 0.0;
          #ifdef USE_INSTANCING
            vec2 stem = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz - uEye.xz, toMe = uMe.xz - uEye.xz; float along = dot(stem, toMe) / max(1e-4, dot(toMe, toMe));
            if (uWork.z < 0.5 || distance(stem + uEye.xz, uWork.xy) > 0.35) vTree = (1.0 - smoothstep(${CUT.tree.path[0].toFixed(2)}, ${CUT.tree.path[1].toFixed(2)}, distance(stem, toMe * clamp(along, 0.0, 1.0)))) * (1.0 - smoothstep(0.92, 1.0, along))${typeof p.tree === 'string' ? ` * ${p.tree}` : p.tree ? ` * smoothstep(${p.tree.toFixed(2)}, ${(p.tree + 0.4).toFixed(2)}, position.y * length(instanceMatrix[1].xyz))` : ''};
          #endif`}
          ${p.bough ? `vBough = -1.0;
          #ifdef USE_INSTANCING
            { vec4 end = ${p.bough}; if (uCut > 0.5 && dot(end.xyz, end.xyz) > 1e-4) { vBough = 0.0; vec3 ab = uMe - uEye; float L2 = max(dot(ab, ab), 1e-4);
              if (distance(instanceMatrix[3].xz, uEye.xz) < sqrt(L2) + 7.0) for (int i = 1; i < 5; i++) { vec3 q = (instanceMatrix * vec4(mix(vec3(0.0, end.w, 0.0), end.xyz, 0.25 * float(i)), 1.0)).xyz; float t = clamp(dot(q - uEye, ab) / L2, 0.0, 1.0);
                vBough = max(vBough, max(t < 0.985 ? 1.0 - smoothstep(${CUT.bough.path[0].toFixed(2)}, ${CUT.bough.path[1].toFixed(2)}, distance(q, uEye + ab * t)) : 0.0, 1.0 - smoothstep(${CUT.bough.eye[0].toFixed(2)}, ${CUT.bough.eye[1].toFixed(2)}, distance(q, uEye)))); } } }
          #endif` : ''}
          vWP = (modelMatrix * wpp).xyz; vWN = normalize(mat3(modelMatrix) * wnn); vOverhead = overhead(vWP);
        }`);
    if (p.after) sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `${p.before ?? ''}\n#include <skinning_vertex>\n${p.after}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying float vOverhead; uniform float uTime; uniform float uSnow; uniform float uRime; uniform vec3 uEye; uniform vec3 uMe; uniform vec3 uWork; uniform float uCut, uSoft; uniform vec3 uSunD, uSunC, uGlow, uSkyC, uBounce, uAir; uniform float uGlowK, uHaze, uMist, uRained, uSheen, uShed, uGlaze, uThaw; float gGloss = 0.0, gGrain = 0.0, gPale = 0.0, gMetal = 0.0;
        ${HEAVY} ${OCC}
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        uniform float uTurn; float dither(vec2 p) { return fract(52.9829189 * fract(dot(floor(p) + 5.588238 * uTurn, vec2(0.06711056, 0.00583715)))); }
        ${home ? 'varying float vHome; uniform float uHome;' : ''} ${p.tree === undefined ? '' : 'varying float vTree;'} ${p.bough ? 'varying float vBough;' : ''}
        ${p.sway ? 'varying vec2 vRock; uniform vec4 uGale;' : ''} ${p.stir ? 'float gTurn = 0.0;' : ''}
        ${p.pars ?? ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${mat.alphaTest && 'map' in mat && mat.map && (p.full !== 0 || p.haze) ? '// A picture of needles or grass thins out as it gets smaller, for its smaller copies are an even grey where there were thin blades: so there it counts for more (Golus 2017).\n        ' + (p.haze ? 'float hazed = 0.0, film = 1.0; ' : '') + '{ vec2 dots = vec2(textureSize(map, 0)), qx = dFdx(vMapUv) * dots, qy = dFdy(vMapUv) * dots; float halved = clamp(0.5 * log2(max(min(dot(qx, qx), dot(qy, qy)), 1e-8)), 0.0, 5.0)' + (p.haze ? `, thread = ${p.haze}; film = min(1.0, diffuseColor.a * 1.05); hazed = uSoft > 0.5 ? thread * smoothstep(0.4, 1.4, halved) : 0.0; halved *= 1.0 - thread` : '') + '; diffuseColor.a *= 1.0 + ' + (p.full ?? 0.25).toFixed(2) + ' * halved;' + (p.haze ? ' float edge = fwidth(diffuseColor.a); if (hazed > 0.0) { film = mix(smoothstep(' + mat.alphaTest.toFixed(2) + ', ' + mat.alphaTest.toFixed(2) + ' + edge, diffuseColor.a), film, hazed); if (film < 0.03) discard; diffuseColor.a = 1.0; }' : '') + ' }\n' : ''}
        ${mat.alphaTest ? '// The holes in its picture go first, before any more sums are done on them. (In winter snow can fill their edges.)\n        if (diffuseColor.a < (uSnow > 0.25 ? 0.02 : ' + (mat.alphaTest * 0.5).toFixed(3) + ')) discard;' : ''}
        ${p.cut ? `float keep = 1.0; if (uCut > 0.5) {
          vec3 ab = uMe - uEye; float L = length(ab); float t = clamp(dot(vWP - uEye, ab) / (L * L), 0.0, 1.0);
          float d = distance(vWP, uEye + ab * t);
          float open = t < 0.985 ? 1.0 - smoothstep(${(p.wide ? CUT.wide : CUT.wood).path[0].toFixed(2)}, ${(p.wide ? CUT.wide : CUT.wood).path[1].toFixed(2)}, d) : 0.0;
          ${p.wide ? '' : 'if (uWork.z > 0.5) open *= smoothstep(0.35, 0.6, distance(vWP.xz, uWork.xy));'}
          open = max(open, 1.0 - smoothstep(${(p.wide ? CUT.wide : CUT.wood).eye[0].toFixed(2)}, ${(p.wide ? CUT.wide : CUT.wood).eye[1].toFixed(2)}, distance(vWP, uEye)));
          ${home ? `// Your own shelters stay whole: the eye keeps out of them. A cache or a rack keeps its posts, or what they hold up would hang in the air (#274).
          if (vHome * uHome > 0.9) open = 0.0;
          else if (vHome * uHome > 0.2) open = max(vHome < 0.5 && t < 0.985 ? 1.0 - smoothstep(${CUT.posts.path[0].toFixed(2)} * t, ${CUT.posts.path[1].toFixed(2)} * t + 0.05, d) : 0.0, 1.0 - smoothstep(${CUT.posts.eye[0].toFixed(2)}, ${CUT.posts.eye[1].toFixed(2)}, distance(vWP, uEye)));` : ''}
          ${p.bough ? 'if (vBough > -0.5) open = vBough;' : ''}
          ${p.tree === undefined ? '' : 'open = max(open, vTree);'}
          keep = 1.0 - open;
          ${p.wide ? `// A card seen nearly edge-on smears into a solid blade: it goes too.
          vec3 across = cross(dFdx(vWP), dFdy(vWP));
          keep *= smoothstep(0.05, 0.25, abs(dot(normalize(across), normalize(uEye - vWP))));
          // And it goes leaf by leaf, those still there as solid as ever: all of them at once, half there, were a dotted ghost of a bush.
          ${p.bough ? 'if (vBough > -0.5) keep *= smoothstep(0.15, 0.85, 1.0 - open) / max(1.0 - open, 0.001); else ' : ''}${p.haze ? `if (${p.haze} < 0.5) /* (bare twigs fade evenly, as their limb does: piece by piece they hung about it in scraps) */ ` : ''}if (keep < 0.995) { ${p.bit ? `float own = ${p.bit};` : `vec2 leaf = vMapUv * 90.0;
            #ifdef USE_COLOR
              leaf += vColor.rg * vec2(23.0, 310.0);
            #endif
            float own = clamp(vnoise(leaf) * 1.5 - 0.25, 0.0, 1.0);`} keep = smoothstep(own - 0.08, own + 0.08, keep * 1.16 - 0.08); }` : ''}
          if (keep < 0.06 || uSoft < 0.5 && keep < dither(gl_FragCoord.xy)) discard;
        } ${p.haze ? 'if (hazed > 0.0) keep *= film;' : ''}` : ''}`)
      // #169: thinned out by how many of a pixel's four samples it covers, so it fades instead of breaking into dots. The noise only smooths the steps between.
      .replace('#include <alphatest_fragment>', `${mat.alphaTest ? '#include <alphatest_fragment>' : p.cut ? 'diffuseColor.a = 1.0;' : '#include <alphatest_fragment>'}
        ${p.cut ? 'if (uSoft > 0.5 && keep < 0.99) diffuseColor.a *= keep + (dither(gl_FragCoord.xy) - 0.5) * 0.25;' : p.haze && mat.alphaTest ? 'if (hazed > 0.0) diffuseColor.a *= film + (dither(gl_FragCoord.xy) - 0.5) * 0.25;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${p.snow ? `if (uSnow > 0.25 || uRime > 0.0) {
          float up = smoothstep(${(p.lie?.[0] ?? 0.15).toFixed(2)}, ${(p.lie?.[1] ?? 0.75).toFixed(2)}, normalize(vWN).y + (vnoise(vWP.xz * 2.3 + vWP.y) - 0.5) * 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97) * (1.0 - 0.12 * uThaw), up * smoothstep(0.25, 0.75, uSnow) * ${held(0.95)});
          ${p.lie ? `// On what's built it gathers on upper faces and in the grain: laid on evenly it made dark bark as pale as peeled wood, and a cabin stood there white from top to toe.
          vec2 hq = vWP.xy * mat2(0.8, 0.6, -0.6, 0.8) + vWP.zx * vec2(0.7, 1.3); float wide = max(length(dFdx(hq)), length(dFdy(hq))); // (grains smaller than a dot on screen even out: left in, they made zigzags over every wall)
          float hoar = smoothstep(-0.45, 1.1, normalize(vWN).y + 0.9 * (vnoise(vWP.xz * 7.0 + vWP.y * 5.0) - 0.4)) * smoothstep(0.2, 0.9, 0.5 + 0.5 * (vnoise(hq * 140.0) - 0.5) * smoothstep(0.6, 0.25, wide * 140.0) + 0.5 * (vnoise(hq.yx * 330.0 + 3.0) - 0.5) * smoothstep(0.6, 0.25, wide * 330.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * (0.035 + 0.5 * hoar) * ${held(1)});` : `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * ${held(0.55)});`}
        }` : ''}
        ${p.color ?? ''}
        ${p.through ? 'diffuseColor.rgb *= 1.0 - 0.25 * uRained;' : ''}
        ${p.shine ? `{
          ${p.shine.grain ? 'gPale = dot(diffuseColor.rgb, vec3(0.33)); gGrain = gPale / (gPale + 0.12);' : ''}
          ${p.shine.gloss ? `gGloss = clamp(${p.shine.gloss}, 0.0, 1.0);` : ''} ${p.shine.metal ? `gMetal = ${p.shine.metal};` : ''}
          ${p.shine.wet ? `// Rain darkens it and fills its pores, most on the faces it falls on.
          float damp = uRained * ${p.shine.wet.toFixed(2)} * smoothstep(-0.5, 0.4, normalize(vWN).y) * smoothstep(0.55, 0.3, uSnow);
          diffuseColor.rgb *= 1.0 - 0.55 * damp; gGloss = max(gGloss, damp * 0.75);` : ''}
        }` : ''}`);
    // Every look at its pictures goes by `gUv`, which starts as the corners have it and is moved before the first of them.
    if (p.stir) sh.fragmentShader = sh.fragmentShader.replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvec2 gUv; void unstirred() { gUv = vMapUv; }\n#define vMapUv gUv\n#define vNormalMapUv gUv')
      .replace('#include <map_fragment>', `unstirred(); { ${p.stir} }\n#include <map_fragment>`);
    if (p.plain) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'if (uPlain > 0.5) diffuseColor.rgb *= pow(vTone, vec3(2.2)); else {\n#include <map_fragment>\n}');
    if (p.shine?.grain) {
      // The grain's slope: with a picture, from two more looks at it a pixel over and a pixel up (the differences a graphics card gives for free are one for every four pixels, and made squares close to).
      const pic = 'map' in mat && mat.map, slope = pic ? `vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv); float tint = ${mat.vertexColors ? 'dot(vColor.rgb, vec3(0.33))' : '0.99'}; vec3 g3 = vec3(dot(texture2D(map, vMapUv).rgb, vec3(0.33)), dot(texture2D(map, vMapUv + gx).rgb, vec3(0.33)), dot(texture2D(map, vMapUv + gy).rgb, vec3(0.33))) * tint;
          float bare = min(1.0, g3.x / max(gPale, 1e-4)); g3 /= g3 + 0.12; float hx = (g3.y - g3.x) * bare, hy = (g3.z - g3.x) * bare;` : 'float hx = dFdx(gGrain), hy = dFdy(gGrain);';
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uSheen > 0.5) {
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
        float deep = ${p.shine.grain.toFixed(4)} * (1.0 - smoothstep(3.0, 9.0, length(vViewPosition))) * faceDirection;
        if (deep != 0.0) { ${slope} normal = normalize(abs(det) * normal - sign(det) * deep * (hx * r1 + hy * r2)); }
      }`);
    }
    if (p.soft) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    }
    if (p.light) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>', '#define LIT_BEHIND\n' + THREE.ShaderChunk.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float ndl = dot(geometryNormal, directLight.direction);').replace('dotNL * directLight.color', `(${p.light}) * directLight.color`));
    // A model's relief picture costs some sums and a look-up a pixel, so slow devices go without both.
    if ('normalMap' in mat && mat.normalMap) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/#if defined\( USE_NORMALMAP_TANGENTSPACE \)[^]*?(?=#ifdef USE_CLEARCOAT_NORMALMAP\s+#ifdef)/, ''))
      .replace('#include <normal_fragment_maps>', `if (uSheen > 0.5${p.plain ? ' && uPlain < 0.5' : ''}) {
        mat3 tbn = getTangentFrame(-vViewPosition, normal, vNormalMapUv); tbn[0] *= faceDirection; tbn[1] *= faceDirection;
        #include <normal_fragment_maps>
      }`);
    if (p.bump) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.bump}`);
    const lit = [
      // The sky at a slant, and the sun if it's not in the shade: tight on what's smooth, wide and faint on what's rough.
      p.shine ? `if (uSheen > 0.5 && gGloss > 0.02) {
        vec3 to = normalize(uEye - vWP), n = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float f = 1.0 - max(0.0, dot(n, to)); f *= f; f *= f;
        float up = smoothstep(-0.25, 0.5, reflect(-to, n).y), sunny = smoothstep(0.0, 0.06, dot(reflectedLight.directDiffuse, vec3(0.33)));
        vec3 gleam = uSkyC * up * vOverhead * (mix(0.015, 0.5, gMetal) + 0.3 * f) + uSunC * sunny * gGloss * pow(max(0.0, dot(n, normalize(to + uSunD))), mix(10.0, 90.0, gGloss)) + reflectedLight.directDiffuse * gMetal * 0.6;
        outgoingLight = mix(outgoingLight, outgoingLight * 0.55, gMetal * gGloss) + gleam * gGloss * mix(vec3(1.0), max(diffuseColor.rgb * 2.2, 0.4), gMetal);
      }` : '',
      // Sun through leaves: only where it reaches them. The lights' own sums end with the sun, so its colour there already has the shade in it.
      p.through ? `{
        float reach = 1.0;
        #if NUM_DIR_LIGHTS > 0
          reach = mix(0.18, 1.0, clamp(dot(directLight.color, vec3(1.0)) / max(dot(directionalLights[0].color, vec3(1.0)), 1e-4), 0.0, 1.0));
        #endif
        outgoingLight += diffuseColor.rgb * uSunC * pow(max(dot(normalize(vWP - uEye), uSunD), 0.0), 3.0) * ${typeof p.through === 'string' ? p.through : p.through.toFixed(3)} * reach;
      }` : '',
      p.rim ? `{ float e = 1.0 - abs(dot(normalize(vWN), normalize(uEye - vWP))); outgoingLight += uBounce * (diffuseColor.rgb * 1.25 + 0.008) + uSkyC * (0.15 + diffuseColor.rgb) * e * e * e * ${(p.rim * 0.45).toFixed(3)}; }` : '',
    ].join('');
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `${lit}\n#include <opaque_fragment>`);
    // The haze is lit where you look toward a low sun.
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        ${p.last ?? ''}
        float hazeK = uGlowK > 0.0 ? pow(max(dot(normalize(vWP - uEye), uSunD), 0.0), 5.0) * uGlowK : 0.0;
        // Thicker low down, so a far wood pales toward its foot.
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uStorm.x > 0.0 ? fogColor * heavy(normalize(vWP - uEye)) : fogColor, uGlow, hazeK), smoothstep(fogNear, fogFar, vFogDepth * mix(uSheen > 0.5 ? 1.0 + 0.3 * exp(-max(vWP.y, 0.0) * 0.2) : 1.0, 1.0 + uStorm.y * smoothstep(0.0, 6.0, vWP.y - uMe.y), uStorm.x)) * uHaze);
        // Mist lies low: as much of it as the eye looks through (sky.ts has the same sums).
        float run = uMist > 0.0 ? distance(vWP, uEye) - 3.0 : 0.0;
        if (run > 0.0) {
          float much = 0.0, pale = 1.05;
          if (uSheen > 0.5) {
            // A flat sheet a metre or two deep over the water, in banks that drift, with gaps between them. The way through it is taken in three
            // parts, each in the bank it's halfway into; and over that lies a wide thin haze.
            vec3 to = (vWP - uEye) / (run + 3.0), mid = 3.0 + run * vec3(0.16, 0.55, 0.94), X = uEye.x + to.x * mid + uTime * 0.25, Z = uEye.z + to.z * mid;
            vec3 a = sin(Z * 0.13 + 1.7 * sin(X * 0.031 + uTime * 0.021)), b = sin(X * 0.052 + 1.9 * sin(Z * 0.057 + uTime * 0.017)), c = sin(Z * 0.47 + X * 0.06 + 2.4 * sin(X * 0.11 - uTime * 0.05 + a));
            vec3 bank = smoothstep(-0.7, 1.9, a + 0.9 * b + 0.6 * c + 0.55 * sin(X * 0.55 + 2.1 * sin(Z * 0.9 + uTime * 0.11 + b)) * clamp(1.0 - mid / 45.0, 0.0, 1.0)), high = 0.5 + 1.9 * bank;
            float up = abs(to.y) < 0.001 ? 0.001 : to.y; vec3 y = uEye.y + up * (3.0 + run * vec3(0.0, 0.3, 0.75)), z = uEye.y + up * (3.0 + run * vec3(0.3, 0.75, 1.0));
            vec3 part = 0.36 / up * (log(1.0 + exp(min((high - y) / 0.36, 60.0))) - log(1.0 + exp(min((high - z) / 0.36, 60.0)))) * (0.12 + 2.0 * bank);
            much = part.x + part.y + part.z; pale = 0.92 + 0.13 * dot(part, bank) / max(much, 1e-4); much += (exp(-max(uEye.y, 0.0) * 0.22) - exp(-max(z.z, 0.0) * 0.22)) / (0.22 * up) * 0.2;
          } else { float a = exp(-max(uEye.y, 0.0) * 0.42), b = exp(-max(vWP.y, 0.0) * 0.42), up = 0.42 * (vWP.y - uEye.y); much = run * (abs(up) < 0.02 ? a : (a - b) / up) * 0.72; }
          gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uAir * pale, uGlow, hazeK * 0.7), 1.0 - exp(-uMist * max(much, 0.0)));
        }
        gl_FragColor.rgb = aired(gl_FragColor.rgb, vWP, uEye);
      #endif`);
    // What the last picture tells of how much sky and sun get to this spot (frame.ts).
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', `occluded(vWP);\n${THREE.ShaderChunk.lights_fragment_begin.replace(SUN_ASKS, 'directLight.color *= gOcc.y * ( !( directLight.visible && receiveShadow && directionalLightShadow.shadowIntensity > 0.0 ) ? 1.0 : sunnyHere( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ], directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius / directionalLightShadow.shadowMapSize.x ) );')}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${p.aloof === undefined ? '' : 'uniform float uAloof;\n#define ALOOF uAloof\n'}${SUNNY}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * vOverhead * creased(diffuseColor.rgb) + gBack * diffuseColor.rgb;`);
    if (p.glow) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `${p.glow}\n#include <opaque_fragment>`);
  };
  return mat;
}

/**
 * For `glow`: light sliding along strands of hair, which run up the picture on their cards (or down it): a tight pale gleam, and a wider one in the
 * hair's own colour a little further back. `k`: how glossy. Both only where the sun gets to.
 */
export const strands = (k: number) => `if (uSheen > 0.5) {
        vec2 su = dFdx(vMapUv), sv = dFdy(vMapUv); vec3 along = dFdx(vWP) * sv.x - dFdy(vWP) * su.x; float run = length(along);
        if (run > 1e-9) {
          along /= run; vec3 to = normalize(uEye - vWP), wide = normalize(vWN); float lit = min(1.0, dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb * uSunC, vec3(0.33)), 0.004)), jag = (dot(diffuseColor.rgb, vec3(1.0)) - 0.25) * 0.25;
          vec3 h = normalize(to + uSunD), a = normalize(along + wide * (0.08 + jag)), b = normalize(along - wide * (0.12 - jag)); float s = dot(a, h), t = dot(b, h);
          s = pow(max(0.0, 1.0 - s * s), 45.0); t = pow(max(0.0, 1.0 - t * t), 9.0);
          outgoingLight += uSunC * lit * ${k.toFixed(3)} * (s * 0.09 + t * diffuseColor.rgb * 0.9);
        }
      }`;

const Y = new THREE.Vector3(0, 1, 0);
/**
 * One of the grains in the `timber` picture (made by ../art/bake.py): a strip that runs up the picture and tiles
 * that way. Anything built of a grain is mapped into its strip, and a log's ends show rings, sawn fresh or gone grey.
 */
export interface Grain { mat: THREE.Material; strip: readonly [number, number]; end: 0 | 1; ends: string }
export const TIMBER = { bark: [16 / 1024, 368 / 1024], wood: [400 / 1024, 752 / 1024], endU: 896 / 1024, endV: [0.75, 0.25], endR: 0.47 } as const;
export type Stuff = THREE.Material | Grain;
const grained = (m: Stuff): m is Grain => 'strip' in m;
/** A number 0..1 from a place, so each log has its own part of the grain, the same every time. */
const from = (a: V, k: number) => { const n = Math.sin(a[0] * 12.9 + a[1] * 78.2 + a[2] * 37.7 + k * 9.1) * 43758.5; return n - Math.floor(n); };
export type V = [number, number, number];
export const v3 = (a: V) => new THREE.Vector3(...a);

/** Steel among painted colours: grey, and lighter than rubber. */
export const STEEL = 'smoothstep(0.35, 0.12, 1.0 - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.001)) * smoothstep(0.014, 0.05, diffuseColor.g)';

/** Collects shapes by material and merges them, colours and all, into one mesh each. */
export class Build {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** While set, everything added is moved by this too (a door on its hinges). */
  at: THREE.Matrix4 | null = null;
  /** What's added is one of your shelters', and the cutaway leaves it whole (see `homely`); or it's the posts of something about camp, or what they hold up (`CUT.posts`). */
  home: boolean | 'post' | 'load' = false;
  /** Where it goes into the ground on a leg (x, z, and half how thick that is there): the wind shapes the snow about each (./wells.ts). */
  readonly feet: [x: number, z: number, r: number][] = [];
  /** And where its walls do (from x, z to x, z), and how high the snow's banked against them (metres). */
  readonly walls: [x: number, z: number, x2: number, z2: number, high: number][] = [];

  /** Each pole that's laid from now on, for what snow lies along it (./ontop.ts). */
  poles: { a: V; b: V; r: number; r2: number }[] | null = null;

  add(stuff: Stuff, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation = 0xffffff, m?: THREE.Matrix4): this {
    const g = geo.index ? geo : geo.clone();
    if (grained(stuff) && !geo.userData.laid) { const uv = g.attributes.uv, [a, b] = stuff.strip; for (let i = 0; i < uv.count; i++) uv.setX(i, a + clamp(uv.getX(i)) * (b - a)); }
    const mat = grained(stuff) ? stuff.mat : stuff;
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (m) g.applyMatrix4(m);
    if (this.at) g.applyMatrix4(this.at);
    const n = g.attributes.position.count, c = new THREE.Color(color);
    if (!g.attributes.color) {
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'tangent'].includes(k)) g.deleteAttribute(k);
    g.userData.home = this.home === true ? 255 : this.home === 'post' ? 170 : this.home ? 85 : 0;
    const list = this.parts.get(mat);
    if (list) list.push(g); else this.parts.set(mat, [g]);
    return this;
  }

  /** A log (tapered cylinder) from a to b. Of a grain, a thick one is a little crooked and knobbly, with rings at its ends. */
  log(mat: Stuff, a: V, b: V, r: number, color: THREE.ColorRepresentation = 0xffffff, r2 = r, sides = 7): this {
    this.poles?.push({ a, b, r, r2 });
    const A = v3(a), B = v3(b), d = B.clone().sub(A), len = d.length();
    const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), new THREE.Vector3(1, 1, 1));
    if (grained(mat)) {
      const up = r >= 0.07 ? new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d).invert()) : null;
      if (r >= 0.03 && r < 0.1 && len > 0.9 && mat.end === 0) for (let i = 0, n = Math.min(5, Math.round(len * (0.8 + from(a, 31)))); i < n; i++) this.add(mat, stub(mat, a, i, (i + 0.25 + 0.5 * from(a, 40 + i)) / n, r, r2, len, color), color, m);
      return this.add(mat, r >= 0.03 ? woodLog(mat, a, r, r2, len, color, up) : grainLog(mat, a, r, r2, len, sides, color), color, m);
    }
    const g = new THREE.CylinderGeometry(r2, r, len, sides, 1);
    const uv = g.attributes.uv; // bark runs along the log at one scale
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.6);
    return this.add(mat, g, color, m);
  }
  /** A split board: `size` is its width, length and thickness; the grain runs along its length (y before turning). */
  plank(mat: Grain, at: V, size: V, color: THREE.ColorRepresentation = 0xffffff, rot: V = [0, 0, 0]): this {
    return this.add(mat, woodBoard(mat, at, size), color, trs(at, rot));
  }
  /** Darkens (or lights) everything built so far by where it is: `k` of a place in the build's own space. */
  tone(k: (x: number, y: number, z: number) => number): this {
    for (const list of this.parts.values()) for (const g of list) { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const f = k(p.getX(i), p.getY(i), p.getZ(i)); if (f !== 1) c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f); } }
    return this;
  }
  /** Keeps the snow off everything built so far where `under` says (indoors): snow goes by which way a face looks, so nothing there looks up. */
  dry(under: (x: number, y: number, z: number) => boolean): this {
    for (const list of this.parts.values()) for (const g of list) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.1 && under(p.getX(i), p.getY(i), p.getZ(i))) { const k = Math.sqrt(0.99 / Math.max(1e-4, 1 - n.getY(i) ** 2)); n.setXYZ(i, n.getX(i) * k, 0.1, n.getZ(i) * k); } }
    return this;
  }
  box(mat: Stuff, at: V, size: V, color: THREE.ColorRepresentation = 0xffffff, rot: V = [0, 0, 0]): this {
    return this.add(mat, new THREE.BoxGeometry(...size), color, trs(at, rot));
  }
  /** A ball, squashed to size (radii); lump roughens it into a stone or a heap. */
  ball(mat: Stuff, at: V, size: V, color: THREE.ColorRepresentation = 0xffffff, rot: V = [0, 0, 0], detail = 10, lump = 0, seed = 1): this {
    const g = new THREE.SphereGeometry(1, detail, Math.max(5, Math.round(detail * 0.7)));
    if (lump) roughen(g, lump, seed);
    return this.add(mat, g, color, trs(at, rot, size));
  }
  /** A flat card from its foot, `w` wide and `h` long, for boughs, leaves and cloth. */
  card(mat: Stuff, at: V, w: number, h: number, color: THREE.ColorRepresentation = 0xffffff, rot: V = [0, 0, 0]): this {
    return this.add(mat, new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), color, trs(at, rot));
  }
  /** A bough: a card, and under its stem a narrow one hanging, so it shows needles from the side as well as from above. */
  bough(mat: THREE.Material, at: V, w: number, h: number, color: THREE.ColorRepresentation, rot: V, hang = 0.3): this {
    const g = new THREE.PlaneGeometry(1, h).translate(0.5, h / 2, 0), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 - uv.getX(i) * 0.5); // the stem on top, a side's ragged tips below
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(new THREE.Matrix4().makeScale(w * hang, 1, 1)));
    return this.card(mat, at, w, h, color, rot).add(mat, g, new THREE.Color(color).multiplyScalar(0.82), trs(at, [rot[0], rot[1], 0]));
  }
  /** A smooth skin over rings (see `loft`). */
  skin(mat: THREE.Material, rings: Ring[], o: LoftOptions = {}, at: V = [0, 0, 0], rot: V = [0, 0, 0]): this { return this.add(mat, loft(rings, o), 0xffffff, trs(at, rot)); }
  group(cast = true, receive = true): THREE.Group {
    const out = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list)!, mat);
      // Every corner of it says whether it's a shelter's, the rest of a camp's too: a corner that didn't say would be read as whatever was last said in that slot.
      if (HOME.has(mat)) { const says = new Uint8Array(mesh.geometry.attributes.position.count); let at = 0; for (const g of list) says.fill(g.userData.home as number, at, at += g.attributes.position.count); mesh.geometry.setAttribute('aHome', new THREE.BufferAttribute(says, 1, true)); }
      // Tarps among them: whose corners are whose (./pitched.ts moves them).
      { let at = 0; const hangs = []; for (const g of list) { if (g.userData.hangs) hangs.push({ ...g.userData.hangs, at }); at += g.attributes.position.count; } if (hangs.length) mesh.geometry.userData.hangs = hangs; }
      mesh.castShadow = cast && mat.depthWrite && !mat.userData.airy; mesh.receiveShadow = receive; // (what's only laid over the ground throws none, nor layers of fur: on each other they'd throw hard edges)
      out.add(mesh);
    }
    return out;
  }
  /** The merged geometry for one material (for instancing). */
  geo(mat: THREE.Material): THREE.BufferGeometry { return mergeGeometries(this.parts.get(mat)!)!; }
}

/** What's left of a branch hacked off a pole, `t` of the way up it, leaning to its tip. */
function stub(k: Grain, a: V, i: number, t: number, r: number, r2: number, len: number, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const f = (j: number) => from(a, 50 + i * 7 + j), at = r + (r2 - r) * t, long = at * 0.75 + 0.012 + 0.02 * f(1), wide = Math.min(0.016, at * 0.32) * (0.7 + 0.6 * f(2)), th = i * 2.4 + f(3) * 6.283, g = grainLog(k, [a[0] + i, a[1], a[2]], wide * 1.5, wide, long, 5, color);
  return g.applyMatrix4(new THREE.Matrix4().makeRotationY(th).multiply(new THREE.Matrix4().makeTranslation(0, (t - 0.5) * len, at * 0.8 + long * 0.35)).multiply(new THREE.Matrix4().makeRotationX(0.85 + 0.35 * f(4))));
}
/** A twig or thin pole of a grain. */
function grainLog(k: Grain, a: V, r: number, r2: number, len: number, sides: number, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r2, r, len, sides, 1), p = g.attributes.position, uv = g.attributes.uv, side = (sides + 1) * 2, v = from(a, 1), turn = from(a, 2) * 6.283, per = clamp(0.5 / (6.283 * r), 0.6, 2.4);
  const c = new THREE.Color(color), e = new THREE.Color(k.ends).multiplyScalar((0.8 + 0.35 * from(a, 4)) * 0.5), col = new Float32Array(p.count * 3), [u0, u1] = k.strip, ct = Math.cos(turn), st = Math.sin(turn);
  for (let i = 0; i < p.count; i++) {
    const wall = i < side;
    if (wall) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v + uv.getY(i) * len * per);
    else uv.setXY(i, TIMBER.endU + (uv.getX(i) - 0.5) * 2 * TIMBER.endR * 0.25, TIMBER.endV[k.end] + (uv.getY(i) - 0.5) * 2 * TIMBER.endR * 0.5);
    (wall ? c : e).toArray(col, i * 3);
    const x = p.getX(i), z = p.getZ(i);
    p.setXYZ(i, x * ct - z * st, p.getY(i), x * st + z * ct);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  // The seam up the side has two corners in each place: give them one normal.
  const N = g.attributes.normal; for (let j = 0; j <= 1; j++) { const i = j * (sides + 1), o = i + sides, w = new THREE.Vector3().fromBufferAttribute(N, i).add(new THREE.Vector3().fromBufferAttribute(N, o)).normalize(); N.setXYZ(i, w.x, w.y, w.z); N.setXYZ(o, w.x, w.y, w.z); }
  g.userData.laid = true;
  return g;
}

/** A log or a pole of a grain: round but never quite straight, its ends sawn a little askew with the edge knocked off. `up`: straight up as the log sees it (dark where its neighbours lie), or null. */
export function woodLog(k: Grain, a: V, r: number, r2: number, len: number, color: THREE.ColorRepresentation, up: THREE.Vector3 | null): THREE.BufferGeometry {
  const big = r >= 0.07, n = big ? 11 : 7, inner = big ? (len > 2.6 ? 6 : 3) : 4, h = len / 2, edge = big ? Math.min(0.05, len * 0.1) : 0.012, lip = Math.min(0.012, edge / 2);
  const rows: [number, number][] = [[-h, 0.9]]; // how far along, and how wide
  if (big) rows.push([-h + lip, 0.985]);
  for (let i = 0; i < inner; i++) rows.push([-h + edge + (len - 2 * edge) * i / (inner - 1), 1]);
  if (big) rows.push([h - lip, 0.985]);
  rows.push([h, 0.9]);
  const f = (j: number) => from(a, j), q = [10, 11, 12, 13, 14].map((j) => f(j) * 6.283), skew = [15, 16, 17, 18].map((j) => (f(j) - 0.5) * 0.18), [u0, u1] = k.strip, per = clamp(0.5 / (6.283 * r), 0.6, 2.4), v = f(1);
  const pos: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color(color), e = new THREE.Color(k.ends).multiplyScalar((0.8 + 0.35 * f(4)) * (r < 0.06 ? 0.6 : 1));
  const flat = up ? Math.sqrt(Math.max(0, 1 - up.y * up.y)) : 0, ux = up && flat > 0.01 ? up.x / flat : 0, uz = up && flat > 0.01 ? up.z / flat : 0;
  for (const [y, wide] of rows) for (let i = 0; i <= n; i++) {
    const th = i / n * Math.PI * 2, t = y / len, R = r + (r2 - r) * (t + 0.5), lump = 1 + 0.04 * Math.sin(2 * th + q[0] + 5 * t) + 0.026 * Math.sin(3 * th + q[1] - 9 * t) + 0.018 * Math.sin(5 * th + q[2] + 17 * t), bow = ((0.25 - t * t) * 0.28 + 0.05 * Math.sin(11 * t + q[3])) * R;
    const s = Math.sin(th), w = Math.cos(th), x = R * wide * lump * s + bow * Math.cos(q[4]), z = R * wide * lump * w + bow * Math.sin(q[4]), end = Math.max(0, 1 - (h - Math.abs(y)) / edge), o = y < 0 ? 0 : 2, yy = y + (x * skew[o] + z * skew[o + 1]) * end;
    pos.push(x, yy, z); uv.push(u0 + i / n * (u1 - u0), v + (yy + h) * per);
    const dark = up ? 1 - 0.55 * flat * clamp((Math.abs(s * ux + w * uz) - 0.55) / 0.45) ** 1.5 : 1; // where its neighbours lie on it and under it
    // Weather: worn and greyed in places along it, and never the same twice.
    const age = 0.5 + 0.5 * Math.sin(y * 3.1 + q[0] + 0.8 * Math.sin(th + q[1])) * Math.sin(y * 7.3 + th * 2 + q[2]), tone = dark * (0.8 + 0.38 * age), grey = 0.32 * age * (c.r + c.g + c.b) / 3;
    col.push((c.r * 0.72 + c.r * 0.28 * (1 - age) + grey * 0.9) * tone, (c.g * 0.78 + c.g * 0.22 * (1 - age) + grey * 0.92) * tone, (c.b * 0.86 + c.b * 0.14 * (1 - age) + grey) * tone);
  }
  const at = (row: number, i: number) => row * (n + 1) + i;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) index.push(at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j, i), at(j + 1, i + 1), at(j + 1, i));
  for (const s of [-1, 1]) {
    const row = s < 0 ? 0 : rows.length - 1, base = pos.length / 3, mid = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) mid[d] += pos[at(row, i) * 3 + d] / n;
    pos.push(mid[0], mid[1] + s * 0.004, mid[2]); uv.push(TIMBER.endU, TIMBER.endV[k.end]); col.push(e.r, e.g, e.b);
    for (let i = 0; i < n; i++) { const p = at(row, i) * 3, th = i / n * Math.PI * 2; pos.push(pos[p], pos[p + 1], pos[p + 2]); uv.push(TIMBER.endU + Math.cos(th) * TIMBER.endR * 0.2425, TIMBER.endV[k.end] + Math.sin(th) * TIMBER.endR * 0.485); col.push(e.r, e.g, e.b); }
    for (let i = 0; i < n; i++) { const p = base + 1 + i, o = base + 1 + (i + 1) % n; if (s > 0) index.push(base, p, o); else index.push(base, o, p); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
  // The seam up the side has two corners in each place: give them one normal.
  const N = g.attributes.normal, p = new THREE.Vector3(), o = new THREE.Vector3();
  for (let j = 0; j < rows.length; j++) { p.fromBufferAttribute(N, at(j, 0)).add(o.fromBufferAttribute(N, at(j, n))).normalize(); N.setXYZ(at(j, 0), p.x, p.y, p.z); N.setXYZ(at(j, n), p.x, p.y, p.z); }
  g.userData.laid = true;
  return g;
}

/** A split board with its edges knocked off. `size`: width, length, thickness. */
function woodBoard(k: Grain, at: V, size: V): THREE.BufferGeometry {
  const [X, Y, Z] = size.map((s) => s / 2), c = Math.min(0.005, Z / 3, X / 3), [a, b] = k.strip, w = Math.min(0.7, size[0] / 0.9), e = Math.min(0.28, size[2] / 0.9), u = e + from(at, 1) * (1 - w - e), v = from(at, 2);
  const ring = [[-X + c, Z], [X - c, Z], [X, Z - c], [X, -Z + c], [X - c, -Z], [-X + c, -Z], [-X, -Z + c], [-X, Z - c]], fold = [0, w, w, w - e, w - e, -e, -e, 0, 0], pos: number[] = [], uv: number[] = [], index: number[] = [], U = (i: number) => a + (b - a) * clamp(u + fold[i]);
  const rows: [number, number][] = [[-Y, 1], [-Y + c, 0], [0, 0], [Y - c, 0], [Y, 1]];
  for (const [y, end] of rows) for (let i = 0; i < 9; i++) { const [x, z] = ring[i % 8], wave = y === 0 ? 0.0016 * Math.sin(i % 8 * 2.4) : 0; pos.push(x - Math.sign(x) * end * c * 0.6, y, z - Math.sign(z) * end * c * 0.6 + wave); uv.push(U(i), v + y * 0.6); }
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const p = j * 9 + i; index.push(p, p + 1, p + 10, p, p + 10, p + 9); }
  for (const [row, s] of [[0, -1], [4, 1]]) { const base = pos.length / 3; for (let i = 0; i < 8; i++) { const p = (row * 9 + i) * 3; pos.push(pos[p], pos[p + 1], pos[p + 2]); uv.push(U(i), v + pos[p + 1] * 0.6 + (ring[i][1] > 0 ? 0 : 0.03)); } for (let i = 1; i < 7; i++) if (s > 0) index.push(base, base + i, base + i + 1); else index.push(base, base + i + 1, base + i); }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  g = g.toNonIndexed(); g.computeVertexNormals(); g.userData.laid = true; // each face flat, its knocked-off edges catching the light
  return g;
}

/** Moss packed between two logs, from a to b, bulging toward `out`. Colours already in it. */
export function mossRoll(a: V, b: V, out: V): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), O = new THREE.Vector3(...out), n = Math.max(3, Math.round(A.distanceTo(B) / 0.16)), pos: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color(), p = new THREE.Vector3();
  const r = (i: number, q: number, k: number) => from([a[0] + i, a[1] + q, a[2]], k), facing = new THREE.Vector3(0, 1, 0).cross(B.clone().sub(A)).dot(O) > 0;
  for (let i = 0; i <= n; i++) for (const q of [-1, 0, 1]) {
    p.lerpVectors(A, B, i / n).addScaledVector(O, q ? 0.062 : 0.072 + 0.03 * r(i, q, 6)); p.y += q ? q * 0.036 : (r(i, 0, 7) - 0.5) * 0.016; pos.push(p.x, p.y, p.z); uv.push(i / n, q);
    const k = (0.75 + 0.5 * r(i, 0, 9)) * (q ? 0.55 : 1); c.set('#5e5836').lerp(new THREE.Color('#4a3a26'), r(i >> 1, 0, 10)); col.push(c.r * k, c.g * k, c.b * k);
  }
  for (let i = 0; i < n; i++) for (const q of [0, 1]) { const s = i * 3 + q; if (facing) index.push(s, s + 1, s + 4, s, s + 4, s + 3); else index.push(s, s + 4, s + 1, s, s + 3, s + 4); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** Cloth, hide and fur: a fine grain and soft creases fixed to the thing itself, and the sky's light along its edges. */
export function hide(key: string, grain: V, k: number, crease: number, rim: number, base: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...base }), {
    key, rim, vpars: 'varying vec3 vOP;', vmain: 'vOP = position;', pars: 'varying vec3 vOP;',
    color: `{ float near = 1.0 - smoothstep(5.0, 16.0, distance(vWP, uEye));
      vec3 g = vOP * vec3(${grain.map((n) => n.toFixed(1)).join(', ')});
      float a = vnoise(g.xy + g.z) * 0.5 + vnoise(g.zy * 1.1 + g.x + 9.0) * 0.5, c = vnoise(vOP.xy * vec2(9.0, 15.0) + vOP.z * 11.0);
      diffuseColor.rgb *= 1.0 + (a - 0.5) * ${k.toFixed(2)} * near + (c - 0.5) * ${crease.toFixed(2)}; }`,
  });
}

/** One ring of a skin: centre height and depth, half width and half thickness, colour, and a sideways shift. */
export interface Ring { y: number; z?: number; x?: number; w: number; d: number; c: string }
export interface LoftOptions {
  sides?: number; steps?: number;
  /** 2 is an oval; higher is boxier. */
  square?: number;
  /** Pushes the skin out or in: `a` goes round it from its right side toward its front, `t` runs 0..1 along it. */
  shape?: (a: number, t: number) => number;
  /** Colours it by the same places. */
  paint?: (c: THREE.Color, a: number, t: number) => void;
}
/** A smooth closed skin through rings set along a path in the y-z plane: bodies, sleeves, boots, hats. */
export function loft(rings: Ring[], o: LoftOptions = {}): THREE.BufferGeometry {
  const sides = o.sides ?? 14, steps = o.steps ?? 3, pw = 2 / (o.square ?? 2), n = rings.length, cols = rings.map((r) => new THREE.Color(r.c));
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const rows: { x: number; y: number; z: number; w: number; d: number; c: THREE.Color; t: number }[] = [];
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < steps + (i === n - 2 ? 1 : 0); s++) {
    const t = s / steps, R = [rings[Math.max(0, i - 1)], rings[i], rings[i + 1], rings[Math.min(n - 1, i + 2)]], f = (k: 'x' | 'y' | 'z' | 'w' | 'd') => cr(R[0][k] ?? 0, R[1][k] ?? 0, R[2][k] ?? 0, R[3][k] ?? 0, t);
    rows.push({ x: f('x'), y: f('y'), z: f('z'), w: Math.max(0.0005, f('w')), d: Math.max(0.0005, f('d')), c: cols[i].clone().lerp(cols[i + 1], t), t: (i + t) / (n - 1) });
  }
  const pos: number[] = [], col: number[] = [], idx: number[] = [], q = new THREE.Color();
  rows.forEach((r, j) => {
    const a = rows[Math.max(0, j - 1)], b = rows[Math.min(rows.length - 1, j + 1)], ty = b.y - a.y, tz = b.z - a.z, l = Math.hypot(ty, tz) || 1;
    for (let i = 0; i < sides; i++) {
      const g = i / sides * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), k = o.shape ? o.shape(g, r.t) : 1, u = Math.sign(c) * Math.pow(Math.abs(c), pw) * r.w * k, v = Math.sign(s) * Math.pow(Math.abs(s), pw) * r.d * k;
      // `v` points to the front (-z) of an upright path, and to the top of a path running back to front.
      pos.push(r.x + u, r.y - v * tz / l, r.z - v * ty / l);
      q.copy(r.c); o.paint?.(q, g, r.t); col.push(q.r, q.g, q.b);
      if (j) { const p = (j - 1) * sides, m = j * sides, e = (i + 1) % sides; idx.push(p + i, m + i, p + e, p + e, m + i, m + e); }
    }
  });
  for (const j of [0, rows.length - 1]) { const r = rows[j], at = pos.length / 3, b = j * sides; pos.push(r.x, r.y, r.z); col.push(r.c.r, r.c.g, r.c.b); for (let i = 0; i < sides; i++) { const e = (i + 1) % sides; if (j) idx.push(b + e, b + i, at); else idx.push(b + i, b + e, at); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  // Whichever way the path ran, the skin faces out.
  const N = g.attributes.normal, P = g.attributes.position; let out = 0;
  rows.forEach((r, j) => { for (let i = 0; i < sides; i++) { const k = j * sides + i; out += (P.getX(k) - r.x) * N.getX(k) + (P.getY(k) - r.y) * N.getY(k) + (P.getZ(k) - r.z) * N.getZ(k); } });
  if (out < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

export function trs(at: V, rot: V = [0, 0, 0], size: V = [1, 1, 1]): THREE.Matrix4 {
  return new THREE.Matrix4().compose(v3(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), v3(size));
}

/** Pushes a ball's surface in and out by a smooth, seam-free wobble, and works out its normals again. */
export function roughen(g: THREE.BufferGeometry, k: number, seed: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = 1 + k * (Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.7) + 0.6 * Math.sin(y * 4.3 + x * 2.1 + seed * 2.3) + 0.35 * Math.sin(z * 7.1 + y * 5.3 + seed));
    p.setXYZ(i, x * f, y * f, z * f);
  }
  g.computeVertexNormals();
}

/** Frees everything under an object that was built for it alone (shared materials stay). */
export function dispose(o: THREE.Object3D) {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  o.removeFromParent();
}

/** A small seeded stream, 0..1, for looks only. */
export function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
