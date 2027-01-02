/**
 * The animals' bodies: skinned shapes sculpted by ../art/beasts.py, with fur drawn as a few thin layers of
 * strands over the skin, and the joints that walk, trot, gallop, bound, flap and look about. ../src/animals.ts
 * decides what each of them does.
 */
import * as THREE from 'three';
import type { CritterKind } from '../../src/game/critter-spots';
import file from './art/beasts.bin?url';
import lie from './art/lie.json';
import { OUTLINE, SHADED, TRAPPED, WINTER, combedMat, furShape, layered, pale, skied } from './fur';
import { apart, clamp, patch, moves } from './kit';
import { DETAIL, JOINTED, flay, groomed, groupShape, loadModel, model, modelReady, picture, relief, ranged, seat, sized, type AnimalModel } from './models';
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
    const at0 = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(normal, 3, true), color: new THREE.BufferAttribute(col, 3), skinIndex: new THREE.BufferAttribute(Float32Array.from(bone), 4), skinWeight: new THREE.BufferAttribute(weight, 4, true), aHair: new THREE.BufferAttribute(hair, 3, true), aStuff: new THREE.BufferAttribute(Float32Array.from(stuff), 1) };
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
  return coming ??= Promise.all([packed(file), ...(['deer', 'moose', 'grouse', 'jay'] as const).map(loadModel)]).then(([b]) => { for (const s of unpack(b)) shapes.set(s.head.name, s); }).catch(() => { setTimeout(() => { coming = null; }, 15000); }); // tried again after a while: they're asked for with every frame
}
/** Whether the animals can be drawn: any of them, or one kind as well as it can be (`as`: what's left of it). Asking sends for what isn't there. */
export function beastsReady(kind?: Beast, as?: Left | null): boolean {
  if (!shapes.size) { if (kind) void loadBeasts(); return false; }
  const name = as ?? kind;
  return !name || !(as || name in BUILT) || modelReady(name as AnimalModel);
}
/** Which of them are in and can be drawn as well as they can be; this sends for none. */
export const beastsIn = (): Beast[] => [...shapes.keys()].filter((k) => !(k in BUILT) || model(k as AnimalModel));
/** How they lie (../art/blender/lay.py): each joint's turn, how high the middle of the body is off the ground, and how far up the standing body that middle is. */
export const LIES: Record<'moose' | 'deer', { up: number; back: number; turn: Record<string, number[]> }> = lie;
const _q = new THREE.Quaternion(), _inv = new THREE.Matrix4();
/** What's left of a moose or a deer that's been eaten from. */
export type Left = 'moosecut' | 'moosebare' | 'deercut' | 'deerbare';

/** How many layers of strands coats are drawn with just now (0 to MOST); the pace steps and "Graphics: fast" turn it down. */
export const FUR = { layers: 6 };
const MOST = 6;

/** Strands to the metre, and how white the coat is: the hares here have "already gone white" (SIGHTS), snow or none. */
const COAT: Partial<Record<Beast, { fine: number; white?: number }>> = { moose: { fine: 120 }, deer: { fine: 190 }, bear: { fine: 125 }, wolf: { fine: 200 }, fox: { fine: 260 }, hare: { fine: 340, white: 0.95 }, otter: { fine: 330 }, owl: { fine: 220 }, jay: { fine: 480 }, eagle: { fine: 260 }, raven: { fine: 400 }, grouse: { fine: 330 }, loon: { fine: 300 } };

/** One layer of strands: how far out it stands (0 skin, 1 the tips), and whether it's on the folded wings. */
interface Shell { mesh: THREE.SkinnedMesh; layer: number; out: { value: number }; folded: boolean }
interface Look { show: { value: number }; shine: { value: number }; white: { value: number }; /** A bird's legs: how far they're swung back at the hip (radians), and how far the toes are closed (0..1). */ legs?: { value: THREE.Vector2 } }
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
      if (abs(vStuff - 4.0) < 0.5) { vec2 g = fract(vOP.xz * 38.0 + vec2(floor(vOP.z * 38.0) * 0.5, 0.0)) - 0.5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.82, 0.82), 1.0 - smoothstep(0.2, 0.27, max(abs(g.x), abs(g.y)))); }
      if (uWhite > 0.0 && vStuff < 1.5) { float l = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.76, 0.78) * (0.55 + 0.45 * smoothstep(0.01, 0.12, l)), uWhite * smoothstep(0.012, 0.03, l)); } }`,
    glow: `if (abs(vStuff - 2.0) < 0.5) { vec3 v = normalize(uEye - vWP); outgoingLight += (uSkyC + 0.05) * pow(max(dot(reflect(-v, normalize(vWN)), vec3(0.3, 0.87, 0.39)), 0.0), 24.0) * 0.9 + diffuseColor.rgb * uShine; }
      if (vStuff > 4.5 && vWP.y > uEye.y) outgoingLight += diffuseColor.rgb * (uSkyC * 0.9 + uSunC * 0.35); // an eagle's tail lets the light through, seen from below
    `,
  });
}

/**
 * The ones built in Blender (models.ts): hide, eyes, and a coat of real locks or feathers in place of the thin layers. `wet`: what shines
 * besides the eyes; `eye`: their colour; `lit`: what they throw back at the fire; `coat`: how far off (metres) it's still drawn; `near`: how
 * close all the detail shows, and half of it. A bird's folded wings are parts of their own, `wing` and `wingcoat`, its open ones are `spread`, and
 * its tail is `tail`; those two are drawn from however far off.
 */
/** Black by any light: its own picture has the blue of a gloss in it, which the sky doubled on the snow. */
const RAVEN = new THREE.Color(0.95, 0.85, 0.73);
/** The birds you see both on their feet and on the wing: how high the hip is and how far back, the same of the ankle (metres), and how far back the legs swing in flight (radians). They have no joints of their own, so it's done as they're drawn. */
export const LEGS: Partial<Record<Beast, number[]>> = { jay: [0.042, 0.012, 0.007, 0.008, 1.4], raven: [0.086, 0.0285, 0.012, 0.008, 1.4], grouse: [0.074, 0.014, 0.012, 0.012, 1.4], owl: [0.07, -0.006, 0.022, -0.012, 0.45] };
/** Where a bird tipped back on its legs has to be for its feet to stay where they were: how much higher, and how much further on (metres). They turn at the hip. */
export const seated = (pitch: number, kind: 'jay' | 'raven' = 'jay'): [number, number] => { const [up, back] = LEGS[kind]!; return [up * (1 - Math.cos(pitch)) + back * Math.sin(pitch), up * Math.sin(pitch) - back * (1 - Math.cos(pitch))]; };
const STOW = `{ float leg = max(step(abs(position.z - uHip.y), uHip.x * 0.3), step(position.y, uHip.z * 1.6)) * smoothstep(uHip.x, uHip.x * 0.85, position.y);
        vec2 q = transformed.yz - uHip.zw; float t = uLegs.y * 1.4 * smoothstep(uHip.z, uHip.z * 0.6, position.y), c = cos(t), s = sin(t); q = vec2(q.x * c + q.y * s, q.y * c - q.x * s) + uHip.zw - uHip.xy;
        t = uLegs.x * leg; c = cos(t); s = sin(t); transformed.yz = vec2(q.x * c + q.y * s, q.y * c - q.x * s) + uHip.xy; }`;
/** What a bird's shadow is drawn with: its legs go with it, so that one on the wing hasn't got them hanging down in its shadow. */
const legged = (kind: Beast, legs: { value: THREE.Vector2 }) => { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uLegs: legs, uHip: { value: new THREE.Vector4(...LEGS[kind]!) } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uLegs; uniform vec4 uHip;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${STOW}`); }; m.customProgramCacheKey = () => 'legs-shadow'; return m; };
/** Wings no longer than they are in life, against how they were sculpted. */
const SPAN: Partial<Record<Beast, number>> = { grouse: 0.84, owl: 0.84 };
type Built = 'moose' | 'bear' | 'deer' | 'wolf' | 'fox' | 'hare' | 'otter' | 'owl' | 'grouse' | 'jay' | 'loon' | 'raven' | 'eagle';
interface Look3 { eyes?: string; wet?: string; eye: number; /** Which way the (right) eye looks, for a round pupil in it. */ pupil?: string; lit: string; coat: number; near?: [number, number]; bird?: boolean; /** Fur that takes no shine: it's soot-dark, and any gleam makes it look like plastic (#195). */ matte?: boolean; /** How much lighter it's drawn than it's painted, body and open wings: black feathers come out as one flat shape otherwise. */ lift?: [number, number]; /** How much of what's bright about it the whole of its coat gives back with snow all round (`skied` in ./fur.ts): without it a black one is a hole in the snow. */ snowlit?: number; /** How light its hide is on the whole: what that shine is stronger and weaker by, hair for hair, where no fur is drawn. */ dim?: number; /** How much of the sun its own locks keep from it (`TRAPPED` in ./fur.ts): a white coat takes in so little that it burns out, and its shape with it. */ trap?: number }
const BUILT: Record<Built, Look3> = {
  moose: { eyes: 'eyes', eye: 0x0a0705, lit: '0.09, 0.075, 0.05', coat: 60, snowlit: 0.3, dim: 0.02 }, bear: { wet: 'nose', eye: 0x2a1e16, lit: '0.69, 0.36, 0.07', coat: 50, matte: true, snowlit: 0.45, dim: 0.007 },
  deer: { eye: 0x0b0705, lit: '0.09, 0.08, 0.055', coat: 40 }, wolf: { wet: 'nose', eye: 0x6e4c22, lit: '0.5, 0.42, 0.15', coat: 40 },
  fox: { wet: 'nose', eye: 0x54300f, lit: '0.45, 0.42, 0.2', coat: 32, near: [6, 16] }, hare: { eye: 0x4a2c14, pupil: '0.90, 0.10, -0.42', lit: '0.3, 0.1, 0.06', coat: 24, near: [5, 13], trap: 0.45, lift: [1.16, 1] }, otter: { wet: 'nose', eye: 0x0a0706, lit: '0.1, 0.08, 0.05', coat: 28, near: [6, 15] },
  owl: { wet: 'pupil', eye: 0xc4ab26, lit: '0.3, 0.2, 0.05', coat: 34, near: [7, 18], bird: true }, grouse: { eye: 0x0a0706, lit: '0.05, 0.04, 0.03', coat: 34, near: [6, 18], bird: true },
  jay: { eye: 0x070505, lit: '0.04, 0.04, 0.04', coat: 18, near: [4, 11], bird: true }, loon: { eye: 0x9c1216, lit: '0.2, 0.03, 0.03', coat: 30, near: [6, 16], bird: true, snowlit: 0.2 },
  raven: { eye: 0x0b0807, lit: '0.04, 0.04, 0.04', coat: 30, near: [6, 16], bird: true, lift: [1.8, 3.3], snowlit: 0.25 },
  eagle: { eye: 0xcfb96e, lit: '0.3, 0.26, 0.12', coat: 46, near: [14, 40], bird: true, snowlit: 0.25 },
};
const builtShapes = new Map<string, THREE.BufferGeometry>();
function builtParts(kind: Beast, bones: string[] | null, bull: boolean, as?: Left): [string, THREE.BufferGeometry][] | null {
  const B = BUILT[kind as Built], name = as ?? kind as Built, s = B && model(name);
  if (!s) return null;
  if (bones && s.bones.some((b, i) => b !== bones[i])) seat(s, bones);
  return ['hide', 'coat', 'eyes', 'eye', 'wing', 'wingcoat', 'tail', 'spread', ...(B.wet ? [B.wet] : []), ...(bull ? ['antler'] : [])].filter((n) => s.groups.has(n)).map((n) => { const key = `${name} ${n}`; let g = builtShapes.get(key); if (!g) builtShapes.set(key, g = groupShape(s.groups.get(n)!)); return [n, g]; });
}
/** Wet flesh is a good deal brighter than the hide about it: by day's strong contrast (./tone.ts) it would come out nearly black. */
const FLESH = 'diffuseColor.rgb *= mix(vec3(1.0), vec3(2.1, 3.6, 3.3), smoothstep(2.4, 5.0, diffuseColor.r / max(diffuseColor.g, 0.002)));';
/** Wet fur lies in flat points, and each of them gives back a piece of the sky of its own: what makes an otter glisten. */
const SLICK = '{ vec3 to = normalize(uEye - vWP), n = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float u = smoothstep(0.0, 0.95, reflect(-to, n).y), e = 1.0 - max(0.0, dot(n, to)); outgoingLight += mix(uSkyC, vec3(dot(uSkyC, vec3(0.33))), 0.6) * u * u * (0.03 + 0.5 * e * e * e) * clamp(dot(diffuseColor.rgb, vec3(14.0)), 0.3, 3.0); }';
/** A raven's feathers are polished: each gives back the sky from where it lies, a little blue and violet, and its edges and quills show in it. */
const GLOSSY = '{ vec3 to = normalize(uEye - vWP), n = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float u = smoothstep(-0.1, 1.0, reflect(-to, n).y), e = 1.0 - abs(dot(n, to)); outgoingLight += mix(uSkyC, dot(uSkyC, vec3(0.33)) * vec3(1.02, 0.95, 1.12), 0.7) * u * u * (0.05 + 0.22 * e * e * e) * clamp(dot(diffuseColor.rgb, vec3(22.0)), 0.25, 1.8); }';
/** Whether fur is being drawn over what's near: then the hide is only what's seen between its roots, and dark. */
const FURRED = { get value() { return FUR.layers < 3 ? 0 : 1; } };
function builtMat(kind: Built, part: string, w: Look, plain?: { value: number }, as?: Left): THREE.Material {
  // The grouse is the ptarmigan too (./fur.ts): its bill and claws are on what's drawn as the hide, its black on the tail, so those have code of their own.
  const B = BUILT[kind], name = as ?? kind, winter = kind === 'grouse', eyes = part === 'eyes' || part === 'eye', own = part === 'tail' || part === 'coat' ? part : part === 'spread' ? 'coat' : part === 'wing' || part === 'wingcoat' ? 'wing' : 'hide', hip = part === 'hide' || part === 'coat' ? LEGS[kind] : undefined, snowlit = eyes || part === B.wet ? 0 : B.snowlit;
  const show = { uniforms: { ...(snowlit ? { uFurred: FURRED } : null), uTrap: { value: B.trap ?? 0 }, uShow: w.show, uShine: w.shine, uWhite: w.white, ...(hip && { uLegs: w.legs!, uHip: { value: new THREE.Vector4(...hip) } }) }, vpars: `${winter ? 'uniform float uWhite; varying vec3 vRest;' : ''}${hip ? ' uniform vec2 uLegs; uniform vec4 uHip;' : ''}`, vmain: `${winter ? WINTER : ''}${hip ? STOW : ''}${JOINTED}`, pars: `uniform float uTrap, uShow, uShine, uWhite${snowlit ? ', uFurred' : ''};${winter ? ' varying vec3 vRest;' : ''}`, color: `if (uShow < 0.999 && uShow <= dither(gl_FragCoord.xy)) discard; ${winter && !eyes ? pale(own) : ''}` }, sort = `${winter ? `-pale-${own}` : ''}${hip ? '-legs' : ''}${snowlit ? `-snowlit${snowlit}${B.dim && part === 'hide' ? `-dim${B.dim}` : ''}` : ''}`, sheen = SHADED + TRAPPED + (snowlit ? skied(`${snowlit.toFixed(3)} * mix(0.3, 1.0, uSnow)`, `mix(0.4${B.dim && part === 'hide' ? ` * clamp(dot(diffuseColor.rgb, vec3(${(1 / B.dim / 3).toFixed(1)})), 0.2, 2.4)` : ''}, mix(0.22, 0.4, smoothstep(7.0, 14.0, distance(uEye, vWP))), uFurred)`) : ''), loose = (part === 'coat' || part === 'wingcoat') && groomed(name), color = new THREE.Color().setScalar(B.lift?.[part === 'spread' ? 1 : 0] ?? 1); const raven = kind === 'raven', gloss = raven ? GLOSSY : ''; if (raven) color.multiply(RAVEN);
  if (eyes) return patch(new THREE.MeshLambertMaterial({ color: B.eye }), { ...show, ...(B.pupil && { vpars: 'varying float vPupil;', vmain: `vPupil = dot(normalize(normal), normalize(vec3(${B.pupil}) * vec3(sign(position.x), 1.0, 1.0))); ${JOINTED}`, pars: `${show.pars} varying float vPupil;`, color: `${show.color} diffuseColor.rgb *= mix(1.0, 0.04, smoothstep(0.80, 0.88, vPupil));` }), key: `${kind}-eyes`, shine: { gloss: '0.95' }, glow: `outgoingLight += vec3(${B.lit}) * uShine;${B.bird ? ' { vec3 v = normalize(uEye - vWP); outgoingLight += (uSkyC + 0.05) * smoothstep(0.93, 0.97, dot(reflect(-v, normalize(vWN)), vec3(0.3, 0.87, 0.39))) * 0.9; }' : ''}` });
  if (part === B.wet) return patch(new THREE.MeshLambertMaterial({ color: part === 'nose' ? 0x1d1a1b : 0x0c0909 }), { ...show, key: 'beast-nose', shine: { gloss: '0.7' } });
  const lets = kind === 'eagle' && part === 'tail'; // a white tail lets the light through, seen from below
  if (part === 'coat' || part === 'wingcoat' || part === 'tail' || part === 'spread') return patch(new THREE.MeshLambertMaterial({ color, vertexColors: true, map: picture(B.bird ? 'feather' : 'tuft'), side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true }), { ...show, ...(loose && { vpars: show.vpars + OUTLINE.vpars, vmain: show.vmain + OUTLINE.vmain, pars: show.pars + OUTLINE.pars, color: show.color + (kind === 'otter' ? 'if (vThin < 0.5) diffuseColor.a *= smoothstep(0.3, 0.05, abs(dot(normalize(vWN), normalize(uEye - vWP))));' : OUTLINE.color) + (kind === 'hare' ? 'if (vThin < 0.5) diffuseColor.rgb *= mix(1.0, 0.75 / max(dot(texture2D(map, vMapUv).rgb, vec3(0.333)), 0.1), 0.85);' : '') }), ...(kind === 'hare' && !groomed(name) && { color: `${show.color} diffuseColor.rgb *= mix(1.0, 0.6 / max(dot(texture2D(map, vMapUv).rgb, vec3(0.333)), 0.1), 0.55);` }), key: kind === 'hare' ? 'hare-coat' : kind === 'otter' ? 'otter-coat' : `${raven ? 'raven' : 'moose'}-coat${sort}${loose ? '-outline' : ''}${lets ? '-lets' : ''}`, ...(kind === 'otter' && { shine: { gloss: '0.4' } }), soft: true, glow: lets ? sheen + ' if (vWP.y > uEye.y) outgoingLight += diffuseColor.rgb * (uSkyC * 0.5 + uSunC * 0.3);' : sheen + gloss, rim: as ? 0.12 : B.matte ? 0.2 : B.bird ? 0.25 : 0.45 });
  return patch(new THREE.MeshLambertMaterial({ color, map: picture(name), ...relief(`${name}_n`) }), { ...show, ...(as && { color: `${show.color} ${FLESH}` }), plain, glow: kind === 'otter' ? sheen + SLICK : sheen + gloss, key: kind === 'otter' ? 'otter-wet' : raven ? `raven${sort}` : `moose${as ? '-left' : ''}${sort}`, rim: as ? 0.08 : B.matte ? 0.3 : 0.7, shine: as ? { gloss: '0.42 * smoothstep(1.7, 3.2, diffuseColor.r / max(diffuseColor.g, 0.002))' } : { wet: B.matte ? 0.12 : 0.4, ...(kind === 'otter' && { gloss: '0.45' }) } });
}
/** The coats and plumages that were combed for it (./fur.ts): how long it is where there are no locks (metres), how much it shines, from how near (metres) it's drawn, and the rest as in `combedMat`. The otter has none: its coat is wet and lies flat, and shines (`SLICK`). */
const HAIR: Partial<Record<Built, { nap: number; gleam: number; near: number; sky?: [number, number]; deep?: number; dark?: number }>> = {
  moose: { nap: 0.018, gleam: 0.5, near: 18, sky: [0.24, 0.42] }, deer: { nap: 0.0115, gleam: 0.55, near: 15 }, bear: { nap: 0.018, gleam: 0.6, near: 15, sky: [0.14, 0.45] }, wolf: { nap: 0.012, gleam: 0.45, near: 13 },
  fox: { nap: 0.007, gleam: 0.5, near: 10 }, hare: { nap: 0.007, gleam: 0.45, near: 8, dark: 0.86 },
  jay: { nap: 0.0045, gleam: 0.35, near: 5, dark: 0.75 }, owl: { nap: 0.007, gleam: 0.35, near: 8, dark: 0.7 }, grouse: { nap: 0.004, gleam: 0.35, near: 7, dark: 0.7 },
};
const furShapes = new Map<string, THREE.InstancedBufferGeometry>();
/** The fur to draw over a hide: its shape, its material, how many layers of it to draw just now (0 for none: too far off, or the pace is short), and what sets that as it's drawn. */
function furOver(kind: Built, look: Look, away: () => number, as?: Left) {
  const name = as ?? kind, h = HAIR[kind], hip = as ? undefined : LEGS[kind], s = model(name); if (!h || !s || !groomed(name)) return null;
  let g = furShapes.get(name); if (!g) furShapes.set(name, g = furShape(s, name, h.nap, as ? -1 : shapes.get(kind)!.head.bones.findIndex((b) => b[0] === 'head'), !!as));
  const w = { layers: { value: 1 }, show: look.show, white: kind === 'grouse' ? look.white : undefined }, many = () => { const d = away(); return FUR.layers < 3 || d > h.near ? 0 : Math.round(FUR.layers * clamp(1.3 - d / h.near, 0.35, 1)); };
  return { shape: g, mat: combedMat(name, w, { ...h, trap: BUILT[kind].trap, lift: BUILT[kind].lift?.[0] }, hip && { key: '-legs', uniforms: { uLegs: look.legs!, uHip: { value: new THREE.Vector4(...hip) } }, vpars: 'uniform vec2 uLegs; uniform vec4 uHip;', vmain: STOW }), many, ready: (m: THREE.Mesh) => layered(m, w, many, h.nap * (BUILT[kind].bird ? 0.15 : 0.5)) };
}
/**
 * What's left of one that's down for good (#192), as it lies, with no joints, since nothing moves it: its trunk at the middle, the ground at y = 0.
 * `fur` draws its coat from near enough, if the pace allows. `bare`: its hide has been taken off it (#295).
 */
export function remains(kind: 'moose' | 'deer', as: Left, bare = false): { root: THREE.Group; fur: () => void; dispose: () => void } | null {
  const plain = { value: 0 }, look: Look = { show: { value: 1 }, shine: { value: 0 }, white: { value: 0 } }, made = builtParts(kind, null, true, as), root = new THREE.Group(); if (!made) return null;
  const away = () => apart(root.position), far = () => { const d = away(); return d < 9 ? Math.min(DETAIL.least, 1) : Math.max(DETAIL.least, d < 26 ? 1 : 2); }, mats: THREE.Material[] = []; let gone = false, coat: THREE.Mesh | null = null;
  for (const [part, g] of made) {
    if (bare && part === 'coat') continue;
    const m = builtMat(kind, part, look, part === 'hide' ? (bare ? { value: 0 } : plain) : undefined, as), o = ranged(new THREE.Mesh(g, m), far, 9, part === 'hide' && !bare ? plain : undefined); // (skinned, it has only its picture)
    if (bare && part === 'hide') void flay(kind).then(() => { if (!gone) Object.assign(m, { map: picture(`${kind}flay`), ...relief(`${kind}flay_n`) }); }, () => {});
    mats.push(m); root.add(o); o.receiveShadow = true; o.castShadow = part === 'hide'; if (part === 'coat') coat = o;
  }
  if (!bare && as.endsWith('cut')) flay(kind).catch(() => {}); // (its hide comes off next: there by then)
  const wool = bare ? null : furOver(kind, look, away, as), over = wool && new THREE.Mesh(wool.shape, wool.mat);
  if (over) { wool.ready(over); mats.push(wool.mat); over.receiveShadow = true; over.visible = false; root.add(over); }
  return { root, fur: () => { if (over) over.visible = wool!.many() > 0; if (coat) coat.visible = FUR.layers > 0 && away() < BUILT[kind].coat; }, dispose: () => { gone = true; root.removeFromParent(); for (const m of mats) m.dispose(); } };
}


interface Leg { bones: THREE.Bone[]; hind: boolean; side: number; p: [number, number][]; len: number[]; ang: number[]; bend: number; foot?: Foot; /** How far out it was sculpted. */ out0?: number }
/** Where a foot is, metres from where it was sculpted, over the ground plane the animal stands on. While it's `down` it stays where it was put. */
interface Foot { x: number; y: number; z: number; down: boolean; /** What it stands on (over the map's own zero), if known, and how far into the snow that is. */ ground: number | null; in?: number; /** How far through a step it is, where that began, and whether it's only a shuffle to stand better. */ s: number; x0: number; z0: number; small: boolean; /** Where the shoulder or hip hangs on the body, and how far through the stride's own step it was lifted. */ hip: THREE.Vector3; out: number; /** How hard it pushed off. */ push: number }
/** How each kind of four-footed animal goes: strides a second when slow and per m/s more, speeds (m/s) it breaks into a trot and a gallop, how high it lifts its feet, how much its back works. */
interface Gait { f0: number; f1: number; trot: number; run: number; lift: number; flex: number; /** A hare: both hind feet together, flat on the ground from toe to heel. */ bound?: boolean; /** How much it rolls its hips and shoulders, walking. */ roll: number; /** How low its nose comes to feed (metres), and how much of a trot's crossed pairs it has (a bear ambles, both feet of a side nearly together). */ feed: number; amble?: boolean; /** How far its front comes down with it to feed (radians). */ stoop?: number; /** How far its thighs swing forward from the way they were sculpted, walking or trotting and then flat out (radians). */ thigh?: [number, number]; /** How far its feet fly out ahead and behind at a run, and how high it leaps (shares of its height). */ stretch?: number; leap?: number; /** How much wider its hind feet go than its fore ones, which they'd tread on otherwise (a share of how far out they stand, each way). */ pass?: number }
const GAIT: Partial<Record<Beast, Gait>> = {
  moose: { pass: 0.34, f0: 0.5, f1: 0.2, trot: 2.4, run: 9, lift: 0.2, thigh: [0.5, 0.7], flex: 0.05, roll: 0.8, feed: 0.3 }, deer: { pass: 0.34, f0: 0.7, f1: 0.24, trot: 2, run: 5, lift: 0.13, thigh: [0.5, 0.8], flex: 0.14, roll: 0.8, feed: 0.05, stoop: -0.19 }, bear: { f0: 0.5, f1: 0.3, trot: 3, run: 4.5, lift: 0.09, flex: 0.12, roll: 2, feed: 0.12, amble: true },
  wolf: { f0: 0.9, f1: 0.34, trot: 1.5, run: 5.5, lift: 0.06, thigh: [0.48, 0.8], flex: 0.17, roll: 1.1, feed: 0.24 }, fox: { f0: 1.1, f1: 0.42, trot: 1.2, run: 4.6, lift: 0.055, thigh: [0.48, 0.8], flex: 0.2, roll: 1, feed: 0.05, stoop: -0.19 }, hare: { f0: 1.5, f1: 0.24, trot: 0.2, run: 0.4, lift: 0.045, flex: 0.2, bound: true, roll: 0.6, feed: 0.03, stretch: 0.6, leap: 0.2, stoop: -0.25 }, otter: { f0: 1.3, f1: 0.7, trot: 0.9, run: 2, lift: 0.03, flex: 0.26, roll: 1.6, feed: 0.03 },
};
/** When each foot lands in the stride (hind left, hind right, fore left, fore right), and the share of it on the ground. */
const WALK = [0, 0.5, 0.22, 0.72], TROT = [0, 0.5, 0.5, 1], AMBLE = [0, 0.5, 0.13, 0.63], RUN = [0, 0.13, 0.52, 0.66], BOUND = [0, 0.04, 0.5, 0.62];
/** How far the head hangs from the way it was sculpted. */
const HANG: Partial<Record<Beast, number>> = { moose: -0.32, deer: -0.3, fox: -0.12, wolf: -0.12, bear: -0.18 };
/** How it carries itself besides the way it was sculpted, still or slow and then flat out: how far its hips come down (a share of its height), and how far up its hips, spine, chest, the neck's two joints and the head turn. */
const STANCE: Partial<Record<Beast, [number[], number[]]>> = {
  wolf: [[0, 0, 0, 0, 0.13, 0.1, -0.14], [0, 0, 0, 0, -0.14, -0.1, 0.2]], fox: [[0, 0, 0, 0, -0.1, -0.05, 0.12], [0, 0, 0, 0, -0.38, -0.24, 0.55]],
  otter: [[0, 0.3, -0.25, -0.5, 0, 0, 0.42], [0, 0.3, -0.25, -0.5, 0, 0, 0.42]], hare: [[0.2, 0.2, -0.1, -0.25, -0.1, 0.1, 0.1], [0.05, -0.3, 0.1, 0, -0.35, -0.2, 0.65]],
};
/** How fast those that let their heads down to the line of their back as soon as they're going have them right down (m/s): a wolf and a fox walk so. */
const LOW: Partial<Record<Beast, number>> = { wolf: 1.5, fox: 0.9 };
/** An otter on its feet carries its tail clear of the ground: out level behind it, and then up a little towards the tip. How far each joint turns (radians). */
const CARRIED = [-0.32, -0.16, -0.1];
const UPRIGHT = [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]];
/** Which way each length of its hind leg points then: the thigh, the shank, the foot and the toes. */
const STREAM = [[-0.75, 0.66], [-0.32, 0.95], [-0.25, 0.97], [-0.15, 0.99]].map(([y, z]) => Math.atan2(z, y));
const angle = (y: number, z: number) => Math.atan2(z, y);
/** How each kind bends to feed, so that its nose comes to the ground: the turns of the chest, the neck's two joints and the head. Worked out once from its joints. */
const feeding = new Map<Beast, number[]>();
function feed(kind: Beast): number[] {
  let f = feeding.get(kind);
  if (f) return f;
  const at = (n: string) => { const b = shapes.get(kind)!.head.bones.find((q) => q[0] === n)!; return [b[3], b[4], b[6], b[7]]; };
  const c = at('chest'), p = at('pelvis'), a = at('neck0'), b = at('neck1'), h = at('head'), low = GAIT[kind]!.feed, share = kind === 'deer' ? 0.72 : kind === 'fox' || kind === 'hare' ? 0.4 : 0.56, chest = kind === 'hare' || kind === 'otter' ? -0.12 : kind === 'deer' ? -0.46 : -0.24, nose = angle(h[2] - h[0], h[3] - h[1]), long = Math.hypot(h[2] - h[0], h[3] - h[1]), bow = GAIT[kind]!.stoop ?? 0;
  // The face ends up steep, but not tucked under: nose down and a little ahead.
  const face = wrap(-Math.PI + (kind === 'deer' ? 0.3 : kind === 'fox' || kind === 'hare' ? 0.95 : 0.5) - nose), y = (n: number) => { const t = bow + chest, t0 = t + n * share, t1 = t + n; return p[0] + (c[0] - p[0]) * Math.cos(bow) - (c[1] - p[1]) * Math.sin(bow) + (a[0] - c[0]) * Math.cos(t) - (a[1] - c[1]) * Math.sin(t) + (b[0] - a[0]) * Math.cos(t0) - (b[1] - a[1]) * Math.sin(t0) + (h[0] - b[0]) * Math.cos(t1) - (h[1] - b[1]) * Math.sin(t1) + long * Math.cos(nose + face); };
  let n = 0; while (y(n) > low && (n > -0.8 || y(n - 0.02) < y(n))) n -= 0.02; // and no further than hanging straight down
  feeding.set(kind, f = [chest, n * share, n * (1 - share), face - bow - chest - n]);
  return f;
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How a moose lies in its bed: how far its trunk comes down (metres), and which way each long bone of a leg then lies, from the hip or shoulder down (`angle`): the hind foot forward along the ground, the fore one folded back under the brisket. */
const BEDDED = { down: 1.0, hind: [-2.1, 1.75, -1.65, -1.6], fore: [2.3, -1.62, 1.7, 1.62] };

export class Creature {
  readonly root = new THREE.Group();
  /** The way it holds itself; ../src/animals.ts sets these and `update` eases into them. */
  want = { yaw: 0, nod: 0, down: 0, sway: 0 };
  private now = { yaw: 0, nod: 0, down: 0, sway: 0 };
  private bones: Record<string, THREE.Bone> = {}; private list: THREE.Bone[];
  private legs: Leg[] = []; private phase = Math.random(); private speed = 0; private t = Math.random() * 60; private flick = [0, 0, 1, 2];
  private folded: THREE.SkinnedMesh | null = null; private wings: THREE.SkinnedMesh | null = null; private hair: Shell[] = []; private locks: THREE.SkinnedMesh[] = []; private down: THREE.SkinnedMesh | null = null; private wool: { mesh: THREE.SkinnedMesh; many: () => number } | null = null;
  private mats: THREE.Material[] = []; private skeleton: THREE.Skeleton;
  private rest: number;
  /** Swimming (0..1): it lies out flat, its head up, and not as it stands. */
  afloat = 0;
  readonly look: Look = { show: { value: 1 }, shine: { value: 0 }, white: { value: 0 }, legs: { value: new THREE.Vector2() } };

  /** `cow`: a moose without antlers, as the ones you spot are; a kill is a bull. */
  constructor(readonly kind: Beast, cow = false) {
    const s = shapes.get(kind)!, H = s.head, plain = { value: 0 }, made = builtParts(kind, H.bones.map((b) => b[0]), !cow);
    this.list = H.bones.map(([name]) => { const o = new THREE.Bone(); o.name = name; return this.bones[name] = o; });
    const at = H.bones.map(([, , x, y, z]) => new THREE.Vector3(x, y, z)), skin = made ? builtMat(kind as Built, 'hide', this.look, plain) : coat(kind, H.hair, this.look), body = sized(new THREE.SkinnedMesh(made ? made[0][1] : s.body, skin));
    H.bones.forEach(([, p], i) => { if (p < 0) { this.list[i].position.copy(at[i]); body.add(this.list[i]); } else { this.list[i].position.copy(at[i]).sub(at[p]); this.list[p].add(this.list[i]); } });
    this.rest = this.list[0].position.y;
    body.updateMatrixWorld(true); { const up = Math.max(...at.map((p) => p.y)) / 2; moves(this.root, Math.max(...at.map((p) => Math.hypot(p.x, p.y - up, p.z))) * 1.15 + 0.1, up); }
    const bones = this.skeleton = new THREE.Skeleton(this.list);
    body.bind(bones); this.root.add(body); this.mats.push(skin); if (SPAN[kind]) this.bones.wingL0.scale.x = this.bones.wingR0.scale.x = SPAN[kind]!;
    const more = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = sized(new THREE.SkinnedMesh(g, m)); o.bind(bones, body.matrixWorld); o.frustumCulled = false; this.root.add(o); return o; };
    body.frustumCulled = false; body.castShadow = body.receiveShadow = true;
    if (made && LEGS[kind]) this.mats.push(body.customDepthMaterial = legged(kind, this.look.legs!));
    if (made) {
      // Half as detailed from where you'd watch one, less again further off, and never more than the pace allows. But up close one always keeps half, and its picture: there's only ever one or two so near, and in the plain colours a slow device draws far ones with it looked carved out of soap.
      const [close, mid] = BUILT[kind as Built].near ?? [9, 26], near = () => { const d = apart(this.root.position); return d < close ? 0 : d < mid ? 1 : 2; }, bird = BUILT[kind as Built].bird, far = () => { const k = near(); return k < (bird ? 2 : 1) ? Math.min(Math.max(DETAIL.least, k), 1) : Math.max(DETAIL.least, k); };
      ranged(body, far, 9, plain);
      const wool = furOver(kind as Built, this.look, () => apart(this.root.position)), thin = () => Math.max(bird ? far() : Math.max(DETAIL.least, near()), wool?.many() ? 1 : 0);
      if (wool) { const o = more(wool.shape, wool.mat); wool.ready(o); o.receiveShadow = true; this.mats.push(wool.mat); this.wool = { mesh: o, many: wool.many }; }
      for (const [part, g] of made.slice(1)) {
        const hide = part === 'antler' || part === 'wing', m = hide ? skin : builtMat(kind as Built, part, this.look), own = part === 'tail' || part === 'spread', o = own ? more(g, m) : ranged(more(g, m), part === 'coat' ? thin : far, 9, hide ? plain : undefined);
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
    const near = apart(this.root.position) < 26, n = Math.min(FUR.layers, MOST);
    for (const o of this.locks) o.visible = FUR.layers > 0 && apart(this.root.position) < BUILT[this.kind as Built].coat && (o !== this.down || !!this.folded?.visible);
    if (this.wool) this.wool.mesh.visible = this.wool.many() > 0;
    for (const h of this.hair) { h.mesh.visible = near && h.layer <= n && (!h.folded || !!this.folded?.visible); h.out.value = h.layer / (n + 0.4); }
  }

  /** Height of the ground (metres) at a place in metres, if the one who has it cares to say: its feet find their own footing by it. */
  ground: ((x: number, z: number) => number) | null = null;
  /** How far a foot of its goes down into the snow at a place in metres (tracks.ts); and how far the whole of it stands in it now. */
  sinks: ((x: number, z: number) => number) | null = null; sunk = 0; private abed = 0; private knows = false;
  private vel = { yaw: 0, nod: 0, down: 0, sway: 0 };
  private was: { x: number; z: number; yaw: number } | null = null;
  /** How fast it turns (radians a second), how hard it has been breathing (0..1), how alarmed its tail and ears are, and each tail joint's swing, one trailing the last. */
  private turn = 0; private puff = 0; private lung = this.t; private alarm = 0; private trail = [0, 0, 0]; private rested = 0; private ears = [0, 0];

  /** What it leaves in the air goes by these (beastair.ts): whether it lives, how hard it's breathing out and has been running (0..1), how fast it goes, the speed it breaks into a trot at (m/s), and where feet have come down since last time (x, y, z of each, metres). */
  alive = true; readonly fell: number[] = [];
  get out() { return this.legs.length ? Math.max(0, -Math.cos(this.lung)) : 0; }
  get winded() { return this.puff; }
  get going() { return Math.abs(this.speed); }
  get trot() { return GAIT[this.kind]?.trot ?? 9; }
  /** Its nose over the map, and in `way` which way that points. */
  nose(at: THREE.Vector3, way?: THREE.Vector3): THREE.Vector3 {
    const b = shapes.get(this.kind)!.head.bones.find((q) => q[0] === 'head')!, h = this.bones.head; h.updateWorldMatrix(true, false);
    at.set(b[5] - b[2], b[6] - b[3], b[7] - b[4]); if (way) way.copy(at).transformDirection(h.matrixWorld);
    return at.applyMatrix4(h.matrixWorld);
  }

  /** Dead and falling, its joints are moved by ./downed.ts and no longer by itself. */
  limp = false;
  /** Its joints, each after the one it hangs on, and its shapes that weigh something, for ./downed.ts. */
  get built() { return { joints: this.list, skins: this.root.children.filter((o): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh && o.castShadow), inverses: this.skeleton.boneInverses }; }
  /** Moves its joints on. `went`: metres it has moved forward since last time (its `root` already moved and turned). */
  update(dt: number, went: number) {
    this.t += dt; this.fell.length = 0; if (this.limp) { this.fur(); return; }
    // Told of the snow after it was first put down, it's stood again, feet and all.
    if (this.sinks) { const first = !this.knows; this.knows = true; if (first) for (const L of this.legs) if (L.foot) L.foot.ground = null;
      const R = this.root, to = Math.abs(R.rotation.z) < 0.3 ? this.sinks(R.position.x, R.position.z) * (1 - this.abed) : 0; this.sunk += (to - this.sunk) * (first ? 1 : Math.min(1, dt * 5)); R.position.y -= this.sunk; }
    const n = this.now, w = this.want, V = this.vel, B = this.bones, R = this.root, bird = !this.legs.length, h = Math.min(dt, 0.05);
    // It moves its head as if it had weight: slow to start, slow to stop, quick to come up, and a bird's in snatches.
    for (const q of Object.keys(n) as (keyof typeof n)[]) {
      const f = bird ? (q === 'nod' ? 16 : 22) : q === 'down' ? (w.down < n.down ? 6.5 : 3.6) : q === 'yaw' ? 7 : 6;
      for (let k = 0; k < 2; k++) { V[q] += ((w[q] - n[q]) * f * f - 2 * f * V[q]) * h / 2; n[q] += V[q] * h / 2; }
    }
    this.speed += ((dt > 0 ? went / dt : 0) - this.speed) * Math.min(1, dt * 9);
    // How far it has come and turned over the ground, in its own frame.
    const yaw = R.rotation.y, o = this.was ??= { x: R.position.x, z: R.position.z, yaw }, s = Math.sin(yaw), c = Math.cos(yaw), gx = R.position.x - o.x, gz = R.position.z - o.z, round = wrap(yaw - o.yaw);
    let dx = gx * c - gz * s, dz = gx * s + gz * c; if (Math.abs(gx) + Math.abs(gz) < 1e-7) { dx = 0; dz = -went; }
    Object.assign(o, { x: R.position.x, z: R.position.z, yaw });
    this.turn += (clamp(dt > 0 ? round / dt : 0, -4, 4) - this.turn) * Math.min(1, dt * 6);
    this.fur();
    if (bird) { this.perched(went, n); return; }
    const v = Math.abs(this.speed), G = GAIT[this.kind]!, F = feed(this.kind), P = B.pelvis.rotation, flying = clamp((v - G.trot) / G.trot);
    this.puff += ((v > G.trot ? 1 : 0) - this.puff) * Math.min(1, dt * (v > G.trot ? 0.5 : 0.09)); this.alarm += (Math.max(flying, n.nod > 0.08 && n.down < 0.3 ? 0.35 : 0) - this.alarm) * Math.min(1, dt * 5);
    const beat = this.step(dt, dx, dz, round, v, n.down);
    this.lung = (this.lung + dt * (1.7 + 6 * this.puff)) % (Math.PI * 2); const breath = Math.sin(this.lung) * (0.012 + 0.016 * this.puff), swing = P.y + B.spine.rotation.y + B.chest.rotation.y, lean = P.z + B.spine.rotation.z + B.chest.rotation.z, down = n.down, up = 1 - down;
    // Feeding it pulls and chews; the head up, it chews what it has.
    const bite = down * down * (0.035 * Math.sin(this.t * 5.3) + 0.045 * Math.max(0, Math.sin(this.t * 2.1)) ** 6), chew = this.kind === 'moose' || this.kind === 'deer' || this.kind === 'hare' ? Math.sin(this.t * (this.kind === 'hare' ? 24 : 8.5)) * 0.012 * (Math.sin(this.t * 0.31) > -0.2 ? 1 : 0) * clamp(1 - v) : 0;
    // The neck goes into a turn first, and carries the head level over whatever the body does.
    const into = clamp(this.turn * 0.16, -0.45, 0.45), look = clamp(n.yaw + into, -1.6, 1.6);
    const carry = P.x + B.spine.rotation.x + B.chest.rotation.x - this.sag - this.hold[1] - this.hold[2] - this.hold[3]; // what the back does besides stooping
    B.neck0.rotation.set(this.hold[4] + down * F[1] + n.nod * 0.35 * up - carry * 0.45 + breath + beat * 0.6, look * 0.32 - swing * 0.6, -lean * 0.5);
    B.neck1.rotation.set(this.hold[5] + down * F[2] + n.nod * 0.3 * up - carry * 0.3 + bite * 0.4, look * 0.3 - swing * 0.4, -lean * 0.3);
    B.head.rotation.set(this.hold[6] + (HANG[this.kind] ?? 0) * up + down * F[3] + n.nod * 0.35 * up - carry * 0.25 - beat * 0.3 + bite + chew * 0.5, look * 0.38, n.sway * 0.25 - lean * 0.2 + chew);
    // Ears turn one at a time to listen, with a quick flick now and then; forward when it's wary, and flat back when it runs.
    const f = this.flick;
    for (const i of [0, 1]) {
      const out = i ? 1 : -1; f[i + 2] -= dt; if (f[i + 2] < 0) { f[i] = 1; f[i + 2] = 1.2 + Math.random() * 4; if (Math.random() < 0.6) this.ears[i] = Math.random() * (0.35 + 0.5 * down); }
      f[i] = Math.max(0, f[i] - dt * 3.4); const e = B[i ? 'earR' : 'earL'], a = Math.sin(f[i] * Math.PI) * 0.5 + Math.sin(f[i] * Math.PI * 3) * 0.15, hear = this.ears[i] * (1 - this.alarm), to = -0.55 * flying - 0.12 * hear;
      e.rotation.x += (to - e.rotation.x) * Math.min(1, dt * 9); e.rotation.y += (out * (hear - 0.12 * this.alarm) - e.rotation.y + out * a) * Math.min(1, dt * 14); e.rotation.z = -out * 0.35 * flying;
    }
    // The tail: up like a flag on a deer that's off, streaming on a wolf or a fox, each joint trailing the one before.
    const T = this.trail, lift = this.kind === 'deer' ? -1.75 * flying - 0.25 * this.alarm : this.kind === 'moose' || this.kind === 'bear' ? -0.3 * flying : this.kind === 'fox' ? -0.32 * clamp(v / 5) : this.kind === 'wolf' ? -0.75 * clamp(v / 5) : this.kind === 'hare' ? -0.5 * flying : -0.1 * clamp(v), ph = this.phase * Math.PI * 2;
    const swish = (Math.sin(this.t * 1.6) * 0.5 + Math.sin(this.t * 2.9 + 1) * 0.5) * 0.16 * (1 - 0.6 * flying) + n.sway * 0.1 - swing * 1.2 - this.turn * 0.22 + (this.kind === 'deer' ? Math.sin(this.t * 11) * 0.3 * flying : 0);
    for (let i = 0; B[`tail${i}`]; i++) {
      T[i] += ((i ? T[i - 1] : swish) - T[i]) * Math.min(1, dt * (9 - i * 2));
      B[`tail${i}`].rotation.set((i ? lift * -0.06 : lift) + (this.kind === 'otter' ? (CARRIED[i] ?? 0) * (1 - this.afloat) : 0) - P.x * (i ? 0 : 0.8) + Math.sin(ph * 2 - 1 - i * 0.9) * 0.05 * clamp(v) + (this.kind === 'fox' && i ? 0.05 : 0), T[i], 0);
    }
  }
  /** A bird on its feet: it carries its head still and then thrusts it on as it walks, and rocks from foot to foot. */
  private perched(went: number, n: { yaw: number; nod: number; sway: number }) {
    const B = this.bones, k = this.kind === 'grouse' ? clamp(Math.abs(this.speed) / 0.2) * clamp((1.2 - Math.abs(this.speed)) * 4) : 0;
    this.phase = (this.phase + went / 0.16) % 1;
    const u = (this.phase * 2) % 1, thrust = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65, head = B.head; if (!head) return;
    this.rested ||= head.position.z;
    head.position.z = this.rested + (0.018 - 0.036 * thrust) * k;
    head.rotation.set(n.nod, n.yaw, n.sway * 0.3);
    // A grouse goes up steeply (../src/stalk.ts tips it), then flies level, its legs behind it.
    const level = this.kind === 'grouse' && this.flies ? 1 - clamp(this.root.rotation.x / 0.45) : 0; if (this.kind === 'grouse') this.tuck(Math.min(1, level * 4));
    if (this.kind === 'grouse' || this.kind === 'jay' || this.kind === 'raven') B.body.rotation.set(Math.min(0, n.nod + this.lean) * 0.3 - level * 0.3 + Math.sin(this.phase * 12.57) * 0.02 * k, Math.sin(this.phase * 6.283) * 0.05 * k, Math.sin(this.phase * 6.283) * 0.045 * k);
    if ((this.kind === 'jay' || this.kind === 'raven') && this.lean) this.look.legs!.value.x = this.lean + Math.min(0, n.nod + this.lean) * 0.3; // its feet flat on the ground, however it leans
    if (B.tail) B.tail.rotation.x = Math.min(0, n.nod) * -0.25 + Math.sin(this.t * 1.7) * 0.02 - Math.max(0, this.lean) * 0.7; // tipped back, it keeps its tail off the ground
  }

  private m = new THREE.Matrix4(); private q = new THREE.Matrix4(); private v = new THREE.Vector3(); private sag = 0; private hold = [0, 0, 0, 0, 0, 0, 0];
  /** The back and the legs. Feet that are down stay where they are on the ground, however it goes or turns. Gives back how the head nods with the forefeet. */
  private step(dt: number, dx: number, dz: number, round: number, v: number, down: number): number {
    const G = GAIT[this.kind]!, B = this.bones, L0 = this.legs[0], H = L0.p[0][0], going = v > 0.08, moving = clamp(v / (0.35 * Math.sqrt(H))), f = G.f0 * (0.6 + 0.4 * clamp(v / (H * 0.8))) + G.f1 * v;
    const stride = Math.max(0.02, v / f); if (going) this.phase = (this.phase + Math.hypot(dx, dz) / stride) % 1;
    const trot = clamp((v - G.trot * 0.8) / (G.trot * 0.5)), run = clamp((v - G.run * 0.85) / (G.run * 0.35)), cap = H * (G.bound ? 0.75 + 0.15 * run : 0.8 + 0.45 * run), duty = Math.min((0.64 - 0.2 * trot) * (1 - run) + (G.bound ? 0.34 : 0.3) * run, cap / stride), reach = stride * duty, fast = G.bound ? BOUND : RUN, cross = G.amble ? AMBLE : TROT;
    const TAU = Math.PI * 2, ph = this.phase * TAU, land = (i: number) => (WALK[i] + (cross[i] - WALK[i]) * trot) * (1 - run) + fast[i] * run, pace = moving * (1 - run), mid = (i: number) => ph - (land(i) + duty / 2) * TAU;
    // Walking, the body is highest over a straight leg, hips and shoulders each in their turn; trotting it bounces between the pairs.
    const rise = H * (0.011 - 0.032 * trot) * pace, hips = Math.cos(2 * mid(0)) * rise, withers = Math.cos(2 * mid(2)) * rise, leap = moving * run * H * (G.leap ? G.leap * clamp(v / 4) : 0.09) * Math.max(G.bound ? -0.3 : -1, Math.sin(ph - 1.1)), rock = moving * run * G.flex, roll = G.roll * pace * (1 - 0.4 * trot);
    const long = L0.p[0][1] - this.legs[2].p[0][1], sway = Math.sin(this.t * 0.45 + Math.sin(this.t * 0.17) * 2) * (1 - moving), sink = clamp(this.turn * v * 0.018, -0.14, 0.14);
    // How it carries itself just now: from standing still to flat out, less as it feeds, when its front comes down instead.
    const F0 = feed(this.kind)[0], pose = STANCE[this.kind] ?? UPRIGHT, W = this.hold, quick = clamp(v / (LOW[this.kind] ?? Math.max(3, G.run))); this.sag += (down * F0 - this.sag) * Math.min(1, dt * 8);
    for (let i = 0; i < W.length; i++) W[i] = (pose[0][i] + (pose[1][i] - pose[0][i]) * quick) * (1 - down) * (1 - this.afloat) + (i === 1 ? (G.stoop ?? 0) * this.sag / F0 : 0);
    this.back ??= B.pelvis.position.z; B.pelvis.position.set(sway * H * 0.012 + Math.cos(mid(0)) * -0.008 * H * roll, this.rest + hips + leap - moving * run * H * 0.05 - this.give - W[0] * H, this.back);
    B.pelvis.rotation.set(W[1] + rock * 0.9 * Math.sin(ph + 1.1) + (withers - hips) / long, -0.055 * roll * Math.cos(ph - land(0) * TAU), -0.035 * roll * Math.cos(mid(0)) - sway * 0.018 + sink);
    const bend = clamp(this.turn * 0.07, -0.22, 0.22), yawF = -0.045 * roll * Math.cos(ph - land(2) * TAU), rollF = -0.035 * roll * Math.cos(mid(2)) + sink + sway * 0.012, P = B.pelvis.rotation;
    B.spine.rotation.set(W[2] - rock * 0.75 * Math.sin(ph + 1.4), (yawF - P.y) * 0.5 + bend, (rollF - P.z) * 0.5 + this.now.sway * 0.03); B.chest.rotation.set(W[3] - rock * 0.6 * Math.sin(ph + 1.4) + this.sag, (yawF - P.y) * 0.5 + bend, (rollF - P.z) * 0.5);
    // Where the back's joints have got to, so the feet can be put on the ground from there.
    const { m, q, v: at } = this;
    for (const b of [B.pelvis, B.spine, B.chest]) b.updateMatrix();
    m.copy(B.pelvis.matrix); q.copy(m).multiply(B.spine.matrix).multiply(B.chest.matrix);
    const turnH = P.x, turnF = turnH + B.spine.rotation.x + B.chest.rotation.x, R = this.root, tilt = R.rotation.x, hang = Math.abs(R.rotation.z) < 0.3, s0 = Math.sin(R.rotation.y), c0 = Math.cos(R.rotation.y), cr = Math.cos(round), sr = Math.sin(round);
    // On a slope the legs stand nearer upright than the back does.
    const slope = H * Math.sin(clamp(tilt, -0.5, 0.5)) * 0.55; let lifted = 0, short = 0; for (const L of this.legs) if (L.foot && !L.foot.down) lifted++;
    this.legs.forEach((L, i) => {
      const toe0 = L.p[4], X = L.out0 ??= this.across(L), hx = L.bones[0].position;
      const F = L.foot ??= { x: 0, y: 0, z: 0, down: true, ground: null, s: 0, x0: 0, z0: 0, small: false, hip: hx.clone(), out: 0, push: 0 }, u0 = this.phase - land(i), u = u0 - Math.floor(u0), sp = (u - duty) / (1 - duty);
      // The ground goes by under it, and round.
      if (F.down) { const ax = X + F.x - dx, az = toe0[1] + F.z - dz; F.x = ax * cr - az * sr - X; F.z = ax * sr + az * cr - toe0[1]; if (Math.hypot(F.x, F.z) > H * 2 || !hang) { F.x = 0; F.z = 0; F.ground = null; } }
      // Never across the foot beside it: that one steps out of the way first.
      const beside = this.legs[i ^ 1].foot, clear = (x: number) => { if (!beside) return x; const on = beside.x - X * 1.1; return X > 0 ? Math.max(x, on) : Math.min(x, on); };
      let side = 0; const own = slope, stand = own + (L.hind ? 0 : L.side * H * 0.17 * down * (G.bound ? 0 : 1)), lead = going ? 0 : this.turn * 0.35, most0 = H * 0.32, ahead = going ? own - reach * (G.bound && L.hind ? 0.3 : 0.5) + (L.hind && G.pass ? 0.05 * H * pace : 0) : stand - clamp(X * lead, -most0, most0); side = going ? X * (1 - run) * ((L.hind ? 1 : -1) * (G.pass ?? 0) * moving - 0.25 * trot) : clear(clamp(toe0[1] * lead, -most0, most0)); // turning where it stands, it steps on round
      // Setting off, the forefoot on that side still is where it stood: the hind one goes round it, outside.
      if (going && L.hind && G.pass) { const o = this.legs[i + 2], wide = Math.abs(X), from = Math.sign(X) * side + wide, to = Math.abs((o.out0 ?? 0) + (o.foot?.x ?? 0)) + 2 * G.pass * wide * (1 - run); side += Math.sign(X) * clamp(to - from, 0, 0.45 * wide); }
      const lift = (small: boolean) => { F.down = false; F.x0 = F.x; F.z0 = F.z; F.s = 0; F.small = small; F.out = small ? 0 : Math.max(0, sp); lifted++; };
      if (F.down) {
        if (going && u >= duty && sp < 0.55) lift(false);
        else if (going ? F.z > H * 0.85 || Math.abs(F.x) > H * 0.4 : lifted < 2 && Math.hypot(F.x - side, F.z - ahead) > H * (Math.abs(this.turn) > 0.1 ? 0.3 : lifted ? 0.24 : 0.07) && (!lifted || !this.legs[3 - i].foot?.down)) lift(true);
      }
      let tuck = 0, up = 0, fly = 0, trail = 0, sole = 0;
      if (!F.down) {
        F.s = F.small || !going ? F.s + dt * (1 + 0.5 * Math.abs(this.turn)) / (0.18 + 0.26 * Math.sqrt(H)) : Math.min(u < duty ? 1 : Math.max(F.s, (sp - F.out) / (1 - F.out)), F.s + dt * f / (1 - duty) * 2);
        const s = Math.min(1, F.s), e = s - Math.sin(s * TAU) / TAU * (F.small ? 1 : 0.6); F.x = F.x0 + (side - F.x0) * e; F.z = F.z0 + (ahead - F.z0) * e;
        const k = F.small ? 0.35 : Math.max(0.45, moving); const w = G.stretch && !F.small ? run : 0; if (L.hind) { const far = w * clamp((v - 1.5) / 2.5); trail = far * Math.sin(Math.PI * Math.min(1, Math.pow(s / 0.85, 0.6))); sole = far * Math.sin(Math.PI * clamp((s - 0.14) / 0.6)); } tuck = Math.sin(Math.PI * Math.pow(s, L.hind ? 1 + w : 1 - 0.4 * w)) * k; fly = w * H * (G.stretch ?? 0) * (L.hind ? Math.sin(Math.PI * Math.pow(s, 0.6)) : -Math.sin(Math.PI * Math.pow(s, 1.7))); up = Math.sin(Math.PI * Math.pow(s, 0.85)) * G.lift * (1 + 0.6 * trot) * k;
      }
      const px = X + F.x, pz = toe0[1] + F.z;
      const wx = R.position.x + px * c0 + pz * s0, wz = R.position.z - px * s0 + pz * c0;
      if (this.ground && hang && (!F.down || F.ground === null)) F.ground = this.ground(wx, wz) - (F.in = this.sinks ? this.sinks(wx, wz) * (1 - this.abed) : 0);
      if (F.s >= 1 && !F.down) { F.down = true; F.s = 0; lifted--; if (going && !F.small) this.fell.push(wx, (F.ground ?? R.position.y) + (F.in ?? 0), wz); }
      F.y = F.ground === null || !hang ? 0 : clamp((F.ground - R.position.y) / Math.cos(tilt) + pz * Math.tan(tilt), -0.2 * H, 0.16 * H);
      const M = L.hind ? m : q, turn = L.hind ? turnH : turnF, st = F.down && going ? clamp((G.bound && L.hind ? 0.3 : 0.5) + (F.z - own) / Math.max(0.02, reach)) : 0, z = F.z - slope;
      if (F.down) F.push = clamp((st - 0.6) / 0.4) ** 2 * moving; const push = F.down ? F.push : F.push * (1 - clamp(F.s / 0.4)) ** 2;
      // The shoulder blade slides: up as the leg bears weight, down and forward as it reaches out, and up again as the chest is let down between the two to feed.
      const blade = L.hind ? 0 : pace + run; hx.copy(F.hip); hx.y += H * blade * (F.down ? 0.03 * Math.sin(Math.PI * st) : -0.012 * tuck); if (!L.hind && !G.bound) hx.y += H * 0.3 * Math.abs(this.sag) * down; hx.z += clamp(z, -0.4 * H, 0.4 * H) * 0.1 * blade;
      // The lowest long bone leans with the leg, and folds under as the foot comes through; the toe's tip stays put as the heel comes up.
      const flat = L.hind && G.bound, k = flat ? -push * 1.1 - tuck * 0.35 : -Math.atan2(z, H) * 0.8 - tuck * (L.hind ? 0.55 : 1.05) * (0.7 + 0.3 * trot) - push * (L.hind ? 0.12 : 0.2), roll4 = -tuck * (L.hind ? 0.7 : 1.1) - push * 0.75;
      // The toe, as the hip (or shoulder) sees it; the whole leg leans out or in to it from there, and the rest is worked out in the leg's own plane, down from the hip to the hock (or wrist).
      at.set(px, toe0[0] + F.y + up, pz + fly).applyMatrix4(_inv.copy(M).invert()).sub(hx);
      const ox = X - F.hip.x, r = Math.max(Math.hypot(at.x, at.y), Math.abs(ox) + 1e-4), out = clamp(Math.atan2(at.x, -at.y) - Math.asin(ox / r), -0.6, 0.6), c = L.ang[2] + k - turn, a4 = L.ang[3] + roll4 - turn;
      const hy = -Math.sqrt(r * r - ox * ox) - Math.cos(a4) * L.len[3] - Math.cos(c) * L.len[2];
      const fold = clamp(Math.max(tuck * 3, flat ? push * 2 : 0)), dy = L.hind ? Math.min(hy, -(flat ? 0.22 : 0.34) * (L.len[0] + L.len[1]) * fold - 0.02 * H) : hy, dw = at.z - Math.sin(a4) * L.len[3] - Math.sin(c) * L.len[2], d0 = Math.hypot(dy, dw), [a, b] = L.len, most = (a + b) * 0.998, tight = Math.abs(a - b) * 1.05 + 1e-4, least = tight + (Math.max(tight, (a + b) * (flat ? 0.45 : 0.62)) - tight) * fold, d = clamp(d0, least, most);
      if (F.down && hang) { const over = -dy - Math.sqrt(Math.max(0, most * most - dw * dw)); if (going && z > 0 && over > 0.025 * H) lift(u < duty); else short = Math.max(short, over); } // left too far behind, it comes up
      let t0 = angle(dy, dw) + L.bend * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)); if (L.hind) { const over = wrap(t0 + 1.25); if (over > 0 && over < 2.2) t0 -= over; } // a thigh comes up level with the belly, no higher
      const ey = Math.cos(t0) * a, ez = Math.sin(t0) * a, turns = [wrap(t0 - L.ang[0]), wrap(angle(dy / d0 * d - ey, dw / d0 * d - ez) - L.ang[1]), k - turn, roll4 - turn];
      // A thigh swings forward only so far. What's left to fold, the knee and the hock fold between them, and the foot still comes where it was going.
      if (L.hind && G.thigh) {
        const soft = 0.4, far = L.ang[0] + G.thigh[0] + (G.thigh[1] - G.thigh[0]) * run - soft, past = wrap(t0 - far);
        if (past > 0) {
          const h = far + soft * (1 - Math.exp(-past / soft)), l = L.len[2], to1 = clamp(past / 0.5), yes = to1 * to1 * (3 - 2 * to1), y1 = dy / d0 * d, z1 = dw / d0 * d, fy = y1 + (hy - y1) * yes + Math.cos(c) * l - Math.cos(h) * a, fz = z1 + (at.z - Math.sin(a4) * L.len[3] - Math.sin(c) * l - z1) * yes + Math.sin(c) * l - Math.sin(h) * a;
          const e = clamp(Math.hypot(fy, fz), Math.abs(b - l) * 1.05 + 1e-4, (b + l) * 0.998), to = angle(fy, fz), w = Math.acos(clamp((b * b + e * e - l * l) / (2 * b * e), -1, 1)), q = Math.sin(to + w) > Math.sin(to - w) ? to + w : to - w;
          turns[0] = wrap(h - L.ang[0]); turns[1] = wrap(q - L.ang[1]); turns[2] = wrap(angle(Math.cos(to) * e - Math.cos(q) * b, Math.sin(to) * e - Math.sin(q) * b) - L.ang[2]);
          turns[3] += wrap(turns[2] - (k - turn)) * 0.5 * Math.min(1, tuck * 2); // the toes hang, but not straight down
        }
      }
      // Flat out, a hare's hind legs stream out behind it between its leaps, one long line from hip to toe; the heels leave first, and the feet come forward first, while the heels are still up, so they clear the ground.
      if (trail > 0) STREAM.forEach((to, j) => { turns[j] += (wrap(to - L.ang[j]) - turns[j]) * (j > 1 ? sole : trail); });
      const [w0, w1, kk, k4] = turns;
      L.bones[0].rotation.set(w0, 0, out, 'ZXY'); L.bones[1].rotation.x = w1 - w0; L.bones[2].rotation.x = kk - w1; L.bones[3].rotation.x = k4 - kk;
    });
    // Where a leg that bears it would come up short, the body gives to it.
    this.give = clamp(this.give + (short > 0 ? short : -this.give * Math.min(1, dt * 7)), 0, 0.11 * H);
    return -0.05 * pace * (1 - 0.7 * trot) * Math.cos(ph * 2 - land(2) * 2 * TAU) * (this.kind === 'hare' ? 0.3 : 1);
  }
  private back: number | undefined; private rest0: number | undefined; private give = 0;
  /** How far out to the side a foot was sculpted. */
  private across(L: Leg) { const b = shapes.get(this.kind)!.head.bones.find((q) => q[0] === L.bones[3].name)!; return b[5]; }

  /** Wings: `beat` (radians through the stroke), how far they go, and whether they're out at all. */
  fly(beat: number, k: number, out: boolean, lift = 0.1, pitch = 0) {
    this.flies = out && k > 0; if (this.wings) this.wings.visible = out;
    if (this.folded) this.folded.visible = !out;
    if (this.kind === 'raven') this.bones.tail.scale.x = out ? 2.1 : 1; // the closed tail opens to a wedge
    this.fur();
    if (!out && this.rest0 !== undefined) this.bones.body.position.y = this.rest0;
    if (!this.wings || !out) return;
    const s = Math.sin(beat), lag = Math.sin(beat - 0.9), rise = Math.max(0, Math.cos(beat));
    // Each downstroke heaves the body up a little.
    const body = this.bones.body; this.rest0 ??= body.position.y; body.position.y = this.rest0 - s * k * 0.12 * Math.abs(this.bones.wingR1.position.x);
    for (const [n, side] of [['L', -1], ['R', 1]] as const) {
      const a = this.bones[`wing${n}0`], b = this.bones[`wing${n}1`], c = this.bones[`wing${n}2`];
      a.rotation.set(pitch, -side * rise * k * 0.25, side * (lift + s * k * 0.55)); b.rotation.set(0, side * rise * k * 0.35, side * (-lift * 0.5 + lag * k * 0.35)); c.rotation.set(0, -side * rise * k * 0.45, side * (lift * 0.4 + lag * k * 0.4));
    }
  }
  /** A bird's legs: `k` 0 standing, 1 trailed back under its tail, toes closed; `lean`: how far its body is tipped back over them (radians), standing. */
  tuck(k: number, lean = 0) { this.look.legs!.value.set((LEGS[this.kind]?.[4] ?? 0) * k + lean * (1 - k), k); this.lean = lean * (1 - k); }
  private lean = 0; private flies = false;
  /** Lets a moose or a deer go limp, as it lies on its left side (or its right, `side` -1) once it's tipped a quarter turn over (LIES): each foot down, the head let go. `much`: how far gone it is, 0..1. */
  lay(side = 1, much = 1) {
    const q = _q;
    for (const [n, [x, y, z, w]] of Object.entries(LIES[this.kind as 'moose' | 'deer'].turn)) {
      const bone = this.bones[side > 0 ? n : n.replace(/(?<=^[FH])[LR]|(?<=^ear)[LR]/, (k) => (k === 'L' ? 'R' : 'L'))];
      bone.quaternion.slerp(side > 0 ? q.set(x, y, z, w) : q.set(x, -y, -z, w), much);
    }
  }
  /** A moose down in its bed, on its brisket with its legs folded under it: `k` of the way there, once it has been moved on. Its trunk comes down till the belly's on the ground its feet stood on. */
  bed(k: number) {
    this.abed = k; if (k <= 0) return;
    this.bones.pelvis.position.y -= BEDDED.down * k; this.bones.pelvis.rotation.z += 0.09 * k;
    for (const L of this.legs) {
      const to = L.hind ? BEDDED.hind : BEDDED.fore; let above = 0;
      L.bones.forEach((b, i) => { const w = wrap(to[i] - L.ang[i]); b.rotation.x += wrap(w - above - b.rotation.x) * k; above = w; });
      L.bones[0].rotation.z += (L.side * (L.hind ? 0.3 : 0.22) - L.bones[0].rotation.z) * k;
    }
  }
  /** The shapes are shared, so they stay. */
  dispose() { this.root.removeFromParent(); this.skeleton.dispose(); for (const m of this.mats) m.dispose(); }
}
