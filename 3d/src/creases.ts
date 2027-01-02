/**
 * Creases in your sleeves and trouser legs, which come as an elbow or a knee bends and go as it straightens. They're those of a tube of cloth bent over a limb by Blender's cloth
 * (../art/blender/survivor/limb_cloth.py), bent a little and bent far, kept as one small picture (`creases.webp`; its layout is at the top of creases.py) laid round each limb with its
 * middle column where the bend's inside is now. They move the cloth's corners near to, and are in the light on every dot of it.
 */
import * as THREE from 'three';
import { clamp } from './kit';
import rig from './art/figure.json';

// (Not by way of figure.ts, which needs this file first.)
const BONE = Object.fromEntries(rig.bones.map(([n], i) => [n, i])) as Record<string, number>, at = (n: string) => { const [, , x, y, z] = rig.bones[BONE[n]] as [string, number, number, number, number]; return new THREE.Vector3(x, y, z); };
interface Limb { /** Its joint, the way it runs from the trunk outward, and a way square to that from which places round it are counted: to where it mostly folds. All as on your right side; the left is its mirror. */ joint: THREE.Vector3; way: THREE.Vector3; fold: THREE.Vector3; side: THREE.Vector3; /** How far before and past the joint its picture goes, in metres. */ from: number; to: number; /** The bends the two halves of the picture were made at. */ little: number; far: number }
const limb = (a: string, j: string, c: string, fold: THREE.Vector3, from: number, to: number, far: number): Limb => { const way = at(c).clone().sub(at(a)).normalize(), f = fold.clone().addScaledVector(way, -fold.dot(way)).normalize(); return { joint: at(j), way, fold: f, side: way.clone().cross(f), from, to, little: Math.PI / 6, far: far * Math.PI / 180 }; };
export const ELBOW = limb('upperR', 'foreR', 'handR', new THREE.Vector3(-0.3, 0, -1), -0.225, 0.225, 70), KNEE = limb('thighR', 'shinR', 'footR', new THREE.Vector3(0, 0, 1), -0.285, 0.165, 75);
/** The top of a sleeve takes the half of an elbow's creases that are past the joint, below its seam: an arm that's lifted or reaches draws them from the armpit. */
export const SHOULDER: Limb = { ...limb('upperR', 'upperR', 'foreR', new THREE.Vector3(0, -1, 0), ELBOW.from, ELBOW.to, 70) };
const JOINTS = [['foreL', ELBOW, -1], ['foreR', ELBOW, 1], ['shinL', KNEE, -1], ['shinR', KNEE, 1], ['upperL', SHOULDER, -1], ['upperR', SHOULDER, 1]] as const;
/** Cloth keeps a little of its last creases when it hangs straight. */
const KEPT = 0.2;

/** For each elbow, knee and shoulder (left, right): where round the limb the bend's inside is, above the joint and below it, and how much of each half of the picture shows. */
export type Creases = { value: THREE.Vector4[] };
export const creases = (): Creases => ({ value: JOINTS.map(() => new THREE.Vector4(0, 0, KEPT, 0)) });
/** How much of the picture's two halves shows at a bend (radians). */
export function shown(l: Limb, bend: number): [little: number, far: number] {
  const k = clamp((bend - l.little) / (l.far - l.little)); return [(KEPT + (1 - KEPT) * Math.sqrt(clamp(bend / l.little))) * (1 - k), k];
}
const d_ = new THREE.Vector3(), f_ = new THREE.Vector3(), q_ = new THREE.Quaternion();
/** Takes them from how the limbs are bent now. */
export function crease(bones: THREE.Bone[], to: Creases) {
  JOINTS.forEach(([n, l, s], i) => {
    const q = bones[BONE[n]].quaternion, v = to.value[i]; f_.copy(l.way).setX(l.way.x * s); d_.copy(f_).applyQuaternion(q); const bend = Math.acos(clamp(d_.dot(f_), -1, 1));
    // The far bone swings toward the inside of the bend. Hardly bent, that could be any way: then it's taken to be where the limb mostly folds.
    const round = (d: THREE.Vector3) => { d.x *= s; return Math.atan2(d.dot(l.side), d.dot(l.fold) + 0.12); };
    const up = round(d_.sub(f_)), low = round(d_.copy(f_).sub(q_.copy(q).invert() && f_.applyQuaternion(q_)));
    v.x = up; v.y = low + Math.round((up - low) / (2 * Math.PI)) * 2 * Math.PI; [v.z, v.w] = shown(l, bend);
  });
}

const V = (v: THREE.Vector3) => `vec3(${v.toArray().map((x) => x.toFixed(5)).join(', ')})`, F = (v: number) => v.toFixed(4);
/** `creased(p, weave)`: how the cloth that was made at `p` is creased: steepness round and along (as a direction to go in, in metres a metre), how far out it stands, and how dark it is in there (`gPit`). Nothing for what isn't a sleeve or a trouser leg. `creaseOf` is one joint's: `q` from the joint, `t` along the limb, `v` how far down its picture, which starts at `row`. */
const COMMON = `uniform sampler2D uCreases; uniform vec4 uCrease[6]; float gPit = 1.0;
    vec4 creaseOf(vec3 q, vec3 way, vec3 side, vec3 fold, float t, float v, float row, vec4 k, float edge) {
      q -= way * t; float off = length(q); edge *= smoothstep(0.14, 0.11, off); if (edge <= 0.0) return vec4(0.0);
      float u = fract((atan(dot(q, side), dot(q, fold)) - mix(k.x, k.y, smoothstep(-0.05, 0.05, t))) / 6.283185); vec2 at = vec2((u * 128.0 + 0.5) / 258.0, (row + v * 95.0 + 0.5) / 192.0);
      vec4 c = mix(vec4(0.5, 0.5, 0.5, 1.0), textureLod(uCreases, at, 0.0), k.z) + (textureLod(uCreases, at + vec2(0.5, 0.0), 0.0) - vec4(0.5, 0.5, 0.5, 1.0)) * k.w;
      gPit *= mix(1.0, c.a, edge); return edge * vec4((cross(way, q / max(off, 1e-4)) * (c.r - 0.5) + way * (c.g - 0.5)) * 2.2, (c.b - 0.5) * 0.048); }
    vec4 creased(vec3 p, vec4 weave) {
      bool arm = weave.x > 0.5 && abs(p.x) > 0.2, leg = weave.y > 0.6 && p.y < 0.85; if (!arm && !leg) return vec4(0.0);
      int s = p.x < 0.0 ? 0 : 1; vec3 o = vec3(abs(p.x), p.yz), q; vec4 sum = vec4(0.0); float t, v;
      if (leg) { q = o - ${V(KNEE.joint)}; t = dot(q, ${V(KNEE.way)}); v = (t - ${F(KNEE.from)}) / ${F(KNEE.to - KNEE.from)}; if (v > 0.0 && v < 1.0) sum = creaseOf(q, ${V(KNEE.way)}, ${V(KNEE.side)}, ${V(KNEE.fold)}, t, v, 96.0, uCrease[2 + s], 1.0); }
      else {
        float in_ = smoothstep(0.2, 0.24, o.x); q = o - ${V(ELBOW.joint)}; t = dot(q, ${V(ELBOW.way)}); v = (t - ${F(ELBOW.from)}) / ${F(ELBOW.to - ELBOW.from)}; if (v > 0.0 && v < 1.0) sum = creaseOf(q, ${V(ELBOW.way)}, ${V(ELBOW.side)}, ${V(ELBOW.fold)}, t, v, 0.0, uCrease[s], in_);
        q = o - ${V(SHOULDER.joint)}; t = dot(q, ${V(SHOULDER.way)}); v = (t - ${F(SHOULDER.from)}) / ${F(SHOULDER.to - SHOULDER.from)}; if (t > 0.02 && v < 1.0) sum += creaseOf(q, ${V(SHOULDER.way)}, ${V(SHOULDER.side)}, ${V(SHOULDER.fold)}, t, v, 0.0, uCrease[4 + s], 0.8 * in_ * smoothstep(0.02, 0.05, t)); }
      if (s == 0) sum.x = -sum.x; return sum; }`;
export const CREASED = {
  vpars: `uniform float uPlain; ${COMMON}`,
  vmain: 'if (uPlain < 0.5) transformed += normal * creased(position, aWeave).w;',
  pars: `vec3 gSlope = vec3(0.0); ${COMMON}`,
  /** Once the cloth's colour is known. Gone before they're too small to draw. */
  color: 'if (uSheen > 0.5 && uPlain < 0.5) { float near = 1.0 - smoothstep(9.0, 16.0, length(vViewPosition)); if (near > 0.0) { gSlope = creased(vOP, vWeave).xyz * near; diffuseColor.rgb *= mix(1.0, gPit, near); } }',
  /** The slope is the same wherever the cloth has gone since: only how far apart its places are on the screen has changed. */
  bump: `if (dot(gSlope, gSlope) > 1e-6) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det) * normal - sign(det) * (dot(gSlope, dFdx(vOP)) * r1 + dot(gSlope, dFdy(vOP)) * r2)); }`,
};
/** Whether a place on the cloth is where creases come (../art/… the coat's or the trousers' own corners only), so that it's made fine enough to take them (finer.ts). */
export function creasing(x: number, y: number, z: number, arm: boolean): boolean {
  if (arm && Math.abs(x) < 0.2) return false; for (const l of arm ? [ELBOW, SHOULDER] : [KNEE]) { d_.set(Math.abs(x), y, z).sub(l.joint); const t = d_.dot(l.way); if (t > (l === SHOULDER ? 0.02 : l.from + 0.03) && t < l.to - 0.02 && d_.addScaledVector(l.way, -t).length() < 0.14) return true; } return false;
}
