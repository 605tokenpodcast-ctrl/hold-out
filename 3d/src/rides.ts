/** The boat, the bush plane and the helicopter: they drop you, fly over, bring the medics and take you home. Where they go is the 2D game's own plan (../../src/game/pickup.ts). */
import * as THREE from 'three';
import { BACK_AT, MEET_AT, type MedicPose, type Ride, type RidePose } from '../../src/game/pickup';
import type { Patch } from './contact';
import { blowsAt } from './drape';
import { Build, S, U, clamp, dispose, ease, mix, patch, moves } from './kit';
import { facing } from './animals';
import { groupShape, model } from './models';
import { Person, strideRate } from './people';
import type { Press } from './wake';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
/**
 * What lies round a craft as its skin mirrors it: the sky, paler toward the tops of the trees, their dark line, and the ground. `soft`: 0 for glass, 1 for
 * brushed metal, where it all runs together.
 */
const ROUND = `vec3 around(vec3 r, float soft) {
  float way = atan(r.x, r.z), trees = 0.13 + 0.10 * vnoise(vec2(way * 14.0, 1.0)) + 0.06 * vnoise(vec2(way * 47.0, 5.0)), edge = mix(0.025, 0.45, soft);
  vec3 low = mix(uBounce * 0.55 + uSkyC * 0.05, uSkyC * vec3(0.10, 0.13, 0.10), smoothstep(-0.25 - soft * 0.3, 0.02, r.y));
  return mix(low, uSkyC * (1.08 - 0.35 * max(r.y, 0.0)), smoothstep(trees - edge, trees + edge, r.y));
}`;
/** Windows: clear, a little green, with the sky and the dark line of the trees lying over what's inside, more the more aslant you look. */
const glass = patch(new THREE.MeshLambertMaterial({ color: 0x0c1110, transparent: true, depthWrite: false }), { key: 'ride-glass', shine: { gloss: '0.9' }, pars: ROUND, glow: `{
  vec3 to = normalize(uEye - vWP), n = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float f = 1.0 - max(0.0, dot(n, to)); f = 0.05 + 0.95 * f * f * f * f * f;
  vec3 back = around(reflect(-to, n), 0.0) * f; float a = clamp(0.30 + 0.9 * f, 0.0, 1.0);
  outgoingLight = (outgoingLight + back) / a; diffuseColor.a = a;
}` });
/** What goes round too fast to see: a faint ring, thin at its middle, with the paint of the tips at its edge. `size`: how far out it goes (metres). */
const spun = (size: number, most: number, key: string) => patch(new THREE.MeshBasicMaterial({ color: 0x1b1c1d, transparent: true, side: THREE.DoubleSide, depthWrite: false }), { key, vpars: 'varying float vOut;', vmain: 'vOut = length(position);', pars: 'varying float vOut;', color: `{
  float o = vOut / ${size.toFixed(2)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.36, 0.08), 0.45 * smoothstep(0.90, 0.95, o)) * min(uSkyC * 1.6, vec3(1.0)); diffuseColor.a = ${most.toFixed(2)} * smoothstep(0.08, 0.4, o) * (1.0 - 0.35 * o) * smoothstep(1.0, 0.985, o);
}` });
const PROP = 1.03, BLADES = 5.05, propBlur = spun(PROP, 0.34, 'ride-prop'), rotorBlur = spun(BLADES, 0.16, 'ride-rotor');
/** The blades themselves as they flicker by. */
const ghost = new THREE.MeshBasicMaterial({ color: 0x1c1d1e, transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false });

/** The ones built in Blender (../art/blender/rides), once they've come: their shapes, which every craft of a kind shares. */
type Made = 'plane' | 'plane_glass' | 'prop' | 'floats' | 'skis' | 'ski' | 'tailski' | 'heli' | 'heli_glass' | 'rotor' | 'tailrotor' | 'boat';
let paint: THREE.MeshLambertMaterial | null = null;
const shapes = new Map<Made, THREE.BufferGeometry>();
/** Lets go of what every craft is painted with when a run ends, as `freeModels` does of their shapes. */
export function freeRides() { for (const m of [mat, glass, propBlur, rotorBlur, ghost, paint]) m?.dispose(); }
function made(name: Made, stuff?: THREE.Material): THREE.Mesh {
  if (!shapes.has(name)) shapes.set(name, groupShape(model('rides')!.groups.get(name)!));
  const clear = name.endsWith('_glass'), m = new THREE.Mesh(shapes.get(name)!, stuff ?? (clear ? glass : painted()));
  m.castShadow = m.receiveShadow = !stuff && !clear; if (clear) m.renderOrder = 1;
  return m;
}

/**
 * Enamel and bare aluminium. Each corner has its own colour, with the shade of what's near it in it. The picture's places are metres along and round the
 * skin, and from 20 on it's bare metal: the rows of rivets, the dust and the streaks are worked out from those.
 */
const painted = () => paint ??= patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'ride', shine: { gloss: 'gShows', metal: 'gBare', wet: 0.25 }, vpars: 'varying vec2 vSkin;', vmain: 'vSkin = uv;', pars: `varying vec2 vSkin; vec3 gHue = vec3(0.0); float gShows = 0.0, gBare = 0.0, gOpen = 1.0; ${ROUND}`, color: `{
  vec2 q = vSkin; gBare = step(20.0, q.x); q.x -= 40.0 * gBare; gOpen = smoothstep(0.02, 0.10, dot(diffuseColor.rgb, vec3(0.33)));
  float a = vnoise(q * 1.3 + 9.0), c = vnoise(q * vec2(3.0, 19.0) + 3.0), d = vnoise(q * 23.0), dust = clamp(0.5 * a + 0.35 * c + 0.3 * d - 0.2, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.76, 0.69) + vec3(0.006, 0.005, 0.004), 0.4 * smoothstep(0.35, 0.85, dust));
  gShows = mix(0.95, 0.6, smoothstep(0.3, 0.8, dust)) * (1.0 - 0.5 * gBare); gHue = diffuseColor.rgb; diffuseColor.rgb *= 1.0 - 0.68 * gBare; // (bare metal gives back what's round it, not its own colour)
  // Rivets, close to: a row every half metre each way, one every three centimetres.
  float near = smoothstep(7.0, 3.0, distance(vWP, uEye)); if (near > 0.0 && distance(q, vec2(0.5)) > 0.002) {
    vec2 row = abs(fract(q / 0.5 - 0.5) - 0.5) * 0.5, one = (fract(q / 0.03) - 0.5) * 0.03; float r = row.x < row.y ? length(vec2(row.x, one.y)) : length(vec2(row.y, one.x)), px = fwidth(q.x) + fwidth(q.y);
    diffuseColor.rgb *= 1.0 - near * 0.30 * (1.0 - smoothstep(0.0030 - px, 0.0030 + px, abs(r - 0.0032))) * clamp(0.004 / max(px, 1e-4), 0.0, 1.0);
  } }`, glow: `if (uSheen > 0.5) {
  vec3 to = normalize(uEye - vWP), n = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  // Sheet metal is never true: between its frames, a forearm apart, it's dished a little, and what it mirrors bends from one to the next.
  vec3 ax = dFdx(vWP), ay = dFdy(vWP); vec2 ux = dFdx(vSkin), uy = dFdy(vSkin); float D = ux.x * uy.y - ux.y * uy.x;
  if (abs(D) > 1e-9 && distance(vSkin, vec2(0.5)) > 0.002) {
    vec3 a = (ax * uy.y - ay * ux.y) / D, b = (ay * ux.x - ax * uy.x) / D; vec2 in1 = fract(vSkin / vec2(0.5, 0.37)) - 0.5, e = in1 * (1.0 - smoothstep(0.38, 0.5, abs(in1))) * (0.35 + vnoise(floor(vSkin / vec2(0.5, 0.37)) * 3.7)) + (vec2(vnoise(vSkin * 4.3), vnoise(vSkin.yx * 4.3 + 7.0)) - 0.5) * 0.12;
    n = normalize(n - (a * e.x / max(length(a), 1e-4) + b * e.y / max(length(b), 1e-4)) * 0.16);
  }
  vec3 r = reflect(-to, n); float f = 1.0 - max(0.0, dot(n, to)); f = 0.055 + 0.945 * f * f * f * f * f;
  outgoingLight += mix(around(r, 0.05) * f * gShows * gOpen, around(r, 0.35 + 0.5 * vnoise(vSkin * vec2(3.0, 41.0))) * gHue * 1.25 * gOpen, gBare);
}` });
/** For making ahead of time, once their shapes have come. */
export const rideStuffs = (): THREE.Material[] => (model('rides') ? [painted(), glass, propBlur, rotorBlur, ghost] : []);

export interface Craft { root: THREE.Group; spin: THREE.Object3D[]; kind: Ride; /** A plane on skis: what leans back on them as it stands, and the skis, which stay flat. */ lean?: THREE.Group; flat?: THREE.Object3D[]; /** Takes it off the stage. */ free: () => void }
/** The blur of a plane's propeller. */
function whirl() { const prop = new THREE.Mesh(new THREE.CircleGeometry(PROP, 32), propBlur); prop.position.set(0, 1.9, -2.72); return prop; }
/** The blur of a helicopter's blades. */
const disc = () => new THREE.Mesh(new THREE.CircleGeometry(BLADES, 48).rotateX(-Math.PI / 2), rotorBlur);
const ROTOR = [0, 3.18, -0.2] as const, TAIL = [-0.24, 1.99, 5.62] as const;
/** Skis: where the axle of a main one is, and of the one under the tail, in the plane's own shape; how much lower it stands than on floats; and how far its nose is up as it stands (radians). */
const AXLE = [1.18, 0.57, -0.95] as const, BEHIND = [0, 1.6, 4.75] as const, LOWER = 0.375, BACK = 0.2;
/** A craft looking toward -z. `floats`: a floatplane (else skis). One that hasn't come from Blender yet is put together here, and stays so till it's gone. */
export function craft(kind: Ride, floats = false): Craft {
  const c = model('rides') ? madeCraft(kind, floats) : plainCraft(kind, floats); moves(c.root, 8, 1.5); return c;
}
function madeCraft(kind: Ride, floats: boolean): Craft {
  const root = new THREE.Group(), spin: THREE.Object3D[] = [], own: THREE.Mesh[] = [];
  if (kind === 'boat') root.add(made('boat'));
  else if (kind === 'plane') {
    const p = whirl(), blades = new THREE.Group(), b = made('prop', ghost); own.push(p); b.position.y = -1.9; blades.position.y = 1.9; blades.add(b); spin.push(blades);
    if (floats) root.add(made('plane'), made('plane_glass'), made('floats'), p, blades);
    else {
      const lean = new THREE.Group(), body = new THREE.Group(), flat = [-1, 1].map((s) => { const k = made('ski'); k.position.set(s * AXLE[0], AXLE[1], AXLE[2]); return k; }), t = made('tailski'); t.position.set(...BEHIND); flat.push(t);
      lean.position.set(0, AXLE[1] - LOWER, AXLE[2]); body.position.set(0, -AXLE[1], -AXLE[2]); body.add(made('plane'), made('plane_glass'), made('skis'), ...flat, p, blades); lean.add(body); root.add(lean);
      const c: Craft = { root, spin, kind, lean, flat, free: () => { p.geometry.dispose(); root.removeFromParent(); } }; leanBack(c, 1); return c;
    }
  }
  else {
    const rotor = new THREE.Group(), tail = made('tailrotor'), d = disc(); own.push(d); rotor.position.set(...ROTOR); tail.position.set(...TAIL);
    rotor.add(made('rotor'), d); root.add(made('heli'), made('heli_glass'), rotor, tail); spin.push(rotor, tail);
  }
  return { root, spin, kind, free: () => { for (const m of own) m.geometry.dispose(); root.removeFromParent(); } }; // the rest are shared: freeModels lets go of them
}
/** On skis it stands tail down, `k` of the way, its skis flat on the snow. */
function leanBack(c: Craft, k: number) { if (c.lean) { c.lean.rotation.x = BACK * k; for (const f of c.flat!) f.rotation.x = -BACK * k; } }
function plainCraft(kind: Ride, floats: boolean): Craft {
  const root = new THREE.Group(), spin: THREE.Object3D[] = [], b = new Build();
  if (kind === 'boat') {
    const g = new THREE.BoxGeometry(1.7, 0.75, 5.2, 6, 3, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i), bow = Math.max(0, (-z - 0.7) / 1.9); p.setXYZ(i, p.getX(i) * (1 - bow * bow * 0.95) * (0.78 + 0.3 * (y + 0.375)), y + bow * bow * 0.35, z); }
    g.computeVertexNormals();
    b.add(mat, g, '#8d979e', new THREE.Matrix4().makeTranslation(0, 0.3, 0)).box(mat, [0, 0.64, 0.4], [1.25, 0.1, 3.6], '#4d565c').box(mat, [0, 0.8, 0.2], [1.3, 0.08, 0.35], '#a8683a').box(mat, [0, 0.8, 1.5], [1.3, 0.08, 0.35], '#a8683a').box(mat, [0, 0.95, 2.65], [0.36, 0.6, 0.42], '#20262b').box(mat, [0, 0.35, 2.75], [0.14, 0.9, 0.2], '#20262b').box(mat, [0, 0.62, -0.1], [1.74, 0.09, 4.3], '#c9d0d4');
  } else if (kind === 'plane') {
    const c = '#e7c53a', w = '#f1efe6';
    b.log(mat, [0, 1.9, -2.2], [0, 1.95, 0.6], 0.62, c, 0.66, 14).log(mat, [0, 1.95, 0.6], [0, 2.15, 5.0], 0.66, c, 0.16, 14).ball(mat, [0, 1.9, -2.2], [0.62, 0.62, 0.45], '#2b2f33', [0, 0, 0], 14).box(glass, [0, 2.38, -0.6], [1.1, 0.5, 1.9]).box(mat, [0, 2.78, -0.35], [11.6, 0.15, 1.65], c).box(mat, [-5.5, 2.78, -0.35], [0.7, 0.16, 1.66], w).box(mat, [5.5, 2.78, -0.35], [0.7, 0.16, 1.66], w)
      .box(mat, [0, 2.22, 4.85], [3.5, 0.09, 0.95], c).box(mat, [0, 2.85, 4.95], [0.1, 1.4, 1.0], c).box(mat, [0, 1.75, 1.6], [1.34, 0.12, 3.6], w);
    for (const s of [-1, 1]) {
      b.log(mat, [s * 0.55, 1.6, -0.5], [s * 3.1, 2.7, -0.5], 0.05, '#4a4f54').log(mat, [s * 0.4, 1.5, -1.1], [s * 1.05, 0.5, -1.2], 0.05, '#4a4f54').log(mat, [s * 0.4, 1.5, 0.6], [s * 1.05, 0.5, 0.7], 0.05, '#4a4f54');
      if (floats) b.ball(mat, [s * 1.1, 0.2, -0.4], [0.33, 0.33, 2.9], '#c9d0d4', [0, 0, 0], 14); else b.box(mat, [s * 1.1, 0.08, -0.6], [0.32, 0.07, 2.3], '#3c4247').box(mat, [s * 1.1, 0.2, -1.8], [0.32, 0.07, 0.6], '#3c4247', [0.6, 0, 0]);
    }
    root.add(whirl());
  } else {
    const c = '#c8321f';
    b.ball(mat, [0, 1.75, -0.4], [0.95, 0.98, 1.9], c, [0, 0, 0], 18).ball(glass, [0, 1.92, -1.25], [0.82, 0.72, 1.15], 0xffffff, [0, 0, 0], 16).log(mat, [0, 2.05, 1.0], [0, 2.4, 5.6], 0.42, c, 0.13, 12).box(mat, [0, 2.9, 5.5], [0.1, 1.4, 0.7], c).box(mat, [0, 2.3, 4.7], [1.7, 0.07, 0.4], '#f1efe6').log(mat, [0, 2.6, -0.2], [0, 3.15, -0.2], 0.12, '#33383d').box(mat, [0, 2.62, 0.1], [0.75, 0.42, 1.6], '#f1efe6').box(mat, [0.97, 1.75, -0.1], [0.02, 0.5, 0.16], '#ffffff').box(mat, [0.97, 1.75, -0.1], [0.02, 0.16, 0.5], '#ffffff').box(mat, [-0.97, 1.75, -0.1], [0.02, 0.5, 0.16], '#ffffff').box(mat, [-0.97, 1.75, -0.1], [0.02, 0.16, 0.5], '#ffffff');
    for (const s of [-1, 1]) b.log(mat, [s * 0.95, 0.08, -1.9], [s * 0.95, 0.08, 1.5], 0.055, '#33383d').log(mat, [s * 0.6, 1.1, -0.9], [s * 0.95, 0.08, -0.9], 0.045, '#33383d').log(mat, [s * 0.6, 1.1, 0.7], [s * 0.95, 0.08, 0.7], 0.045, '#33383d');
    const rotor = new THREE.Group(); rotor.position.set(...ROTOR);
    rotor.add(new Build().box(mat, [0, 0, 0], [9.6, 0.04, 0.24], '#23272b').box(mat, [0, 0.01, 0], [0.24, 0.04, 9.6], '#23272b').group());
    rotor.add(disc()); root.add(rotor); spin.push(rotor);
    const tail = new THREE.Group(); tail.position.set(...TAIL); tail.add(new Build().box(mat, [0, 0, 0], [0.03, 1.4, 0.1], '#23272b').group()); root.add(tail); spin.push(tail);
  }
  root.add(b.group());
  return { root, spin, kind, free: () => dispose(root) };
}

/** How much lower a floatplane sits once it's down and its floats take its weight: near half of each under water (metres). */
const SITS = 0.2;
/** Metres above the ground at full height. */
const HIGH: Record<Ride, number> = { boat: 0, plane: 19, heli: 17 };

/** What the boat weighs with all that's in it, as cubic metres of water: it always presses that much aside. */
const LADEN = 0.75;
/** How a craft on the water presses on it, going `v` metres a second and pointing `way` (as `heading`): the boat's hull, or a plane's two floats. Run hard, a boat comes up out of its hole and rides on the last of its bottom, which has to bear all of it. */
export function presses(kind: Ride, x: number, z: number, way: number, v: number): Press[] {
  const churn = clamp((v - 1.2) / 5), up = ease(4, 11, v), c = Math.cos(way), s = Math.sin(way); if (kind === 'heli') return [];
  if (kind === 'boat') { const long = mix(1.25, 0.45, up), wide = 0.5, aft = 1.1 * up; return [{ x: x - c * aft, z: z - s * aft, way, long, wide, deep: LADEN / (2 * Math.PI * long * wide), foam: churn, broad: 0.8, behind: 2.6 - aft }]; }
  return [-1.1, 1.1].map((o) => ({ x: x - s * o, z: z + c * o, way, long: 1.3, wide: 0.26, deep: 0.42, foam: churn * 0.8, broad: 0.4, behind: 2.6 }));
}
/** How far a boat's bow is up (radians) at so many metres a second: most as it climbs its own bow wave, less once it's up and running. */
export const trim = (v: number) => 0.13 * ease(0.6, 4.5, v) * (1 - 0.6 * ease(6, 13, v));

/** How close in the first medic is at `t` seconds of a check-in, 0..1: a step in once they've reached you, a look over you, and a step back before they go (#158). */
export const lookOver = (t: number) => ease(MEET_AT, MEET_AT + 0.9, t) * (1 - ease(BACK_AT - 0.9, BACK_AT, t));
/** Tiles between you and a medic looking you over. */
const CLOSE = 0.38;

/** A medic standing there in full kit (it goes on at the first move). */
export function medic(): Person { const p = new Person('medic'); p.update(0, 0, { stride: null, speed: 0 }); return p; }

const VIEW = new THREE.Frustum(), SEE = new THREE.Matrix4(), BALL = new THREE.Sphere();
/** What a craft's shade lies under: across, behind its middle, half as wide and as long, how dark (contact.ts). */
const UNDER: Record<'plane' | 'heli', [number, number, number, number, number][]> = {
  plane: [[AXLE[0], AXLE[2] - 0.05, 0.3, 1.15, 0.6], [-AXLE[0], AXLE[2] - 0.05, 0.3, 1.15, 0.6], [0, BEHIND[2], 0.2, 0.4, 0.5], [0, 0.6, 1.1, 3.6, 0.3]],
  heli: [[0.97, -0.65, 0.22, 1.9, 0.6], [-0.97, -0.65, 0.22, 1.9, 0.6], [0, -0.5, 1.3, 2.4, 0.35]],
};
/** One craft and its two medics on stage at a time. */
export class RideShow {
  readonly group = new THREE.Group();
  private lift = 0; private c: Craft | null = null; private afloat = false;
  private medics: { p: Person; stride: number; speed: number }[] = [];
  at = new THREE.Vector3();
  /** How high the lake stands at a place (metres), if it has waves (sea.ts). */
  water: ((x: number, z: number) => number) | null = null;
  /** On the water now: which way it points and how fast it goes (metres a second). */
  float: { kind: Ride; way: number; v: number } | null = null; private was = new THREE.Vector3(); private posed = false;
  constructor(private floor: (x: number, y: number) => number) {}

  start(kind: Ride, floats = false) { this.stop(); this.posed = false; this.c = craft(kind, floats); this.afloat = floats && kind === 'plane'; this.group.add(this.c.root); }
  pose(p: RidePose | null, dt: number, bank = 0, high?: number) {
    const c = this.c;
    if (!c) return;
    c.root.visible = !!p; this.float = null;
    if (!p) { this.posed = false; return; }
    const base = Math.max(c.kind === 'heli' ? this.floor(p.x, p.y) : 0, p.alt > 0.02 ? 0 : -9, c.kind === 'boat' ? 0 : this.floor(p.x, p.y));
    this.at.set(p.x * S, base + p.alt * (high ?? HIGH[c.kind]) - (c.kind === 'boat' ? 0.1 : this.afloat ? SITS * (1 - clamp(p.alt / 0.02)) : 0), p.y * S);
    if (c.kind === 'heli') this.at.y -= 0.055 * clamp((U.snow.value - 0.4) * 3) * (1 - clamp(p.alt / 0.02)); // its skids settle into the snow
    c.root.position.copy(this.at);
    c.root.rotation.set(c.kind === 'heli' ? -0.08 * p.alt : p.alt > 0.02 && p.alt < 0.9 ? 0.12 : 0, facing(Math.cos(p.heading), Math.sin(p.heading)), bank, 'YXZ');
    leanBack(c, 1 - clamp(p.alt / 0.03)); if (c.kind === 'plane' && c.spin[0]) c.spin[0].rotation.z += dt * 31;
    if (c.kind === 'heli') { c.spin[0].rotation.y += dt * 24; c.spin[1].rotation.x += dt * 40; }
    if (c.kind === 'boat') c.root.position.y += Math.sin(performance.now() / 600) * 0.03;
    if ((c.kind === 'boat' || this.afloat) && p.alt < 0.02) {
      // It rides the waves as far as they're longer than it is: up and down with what lies under all of it, and leaning as that does.
      const P = c.root.position, v = this.posed && dt > 0 ? Math.min(25, Math.hypot(P.x - this.was.x, P.z - this.was.z) / dt) : 0, a = Math.cos(p.heading), b = Math.sin(p.heading), W = this.water; this.float = { kind: c.kind, way: p.heading, v };
      if (W) { const o = c.kind === 'boat' ? 0.75 : 1.1, bow = W(P.x + a * 1.8, P.z + b * 1.8), stern = W(P.x - a * 1.8, P.z - b * 1.8), right = W(P.x - b * o, P.z + a * o), left = W(P.x + b * o, P.z - a * o); P.y += (bow + stern + right + left) / 4; c.root.rotation.x += (bow - stern) / 3.6; c.root.rotation.z += (right - left) / (2 * o); }
      if (c.kind === 'boat') c.root.rotation.x += this.lift += (trim(v) - this.lift) * Math.min(1, dt * 4);
    }
    this.was.copy(c.root.position); this.posed = true;
  }
  /** `care`: who the first medic is looking over (tiles), and how far in it has come. */
  people(list: MedicPose[], dt: number, now: number, care?: { x: number; y: number; k: number }) {
    while (this.medics.length < list.length) { const p = new Person('medic'); if (this.medics.length % 2) p.tan(0xb08a70); this.group.add(p.root); this.medics.push({ p, stride: 0, speed: 0 }); }
    this.medics.forEach((m, i) => {
      let q = list[i];
      const tend = q && care && !i ? care.k : 0;
      if (tend) { const dx = care!.x - q.x, dy = care!.y - q.y, d = Math.hypot(dx, dy) || 1, k = clamp((d - CLOSE) / d) * tend; q = { ...q, x: q.x + dx * k, y: q.y + dy * k, moving: q.moving || tend < 1 }; }
      m.p.root.visible = !!q;
      if (!q) return;
      const R = m.p.root.position, gone = Math.hypot(q.x * S - R.x, q.y * S - R.z) / Math.max(dt, 0.004);
      m.speed += (Math.min(q.moving ? gone : 0, 8) - m.speed) * Math.min(1, dt * 8); m.stride += dt * strideRate(Math.max(0.5, m.speed));
      R.set(q.x * S, this.floor(q.x, q.y), q.y * S); m.p.root.rotation.y = facing(q.dx, q.dy);
      m.p.update(dt, now + i * 900, { stride: q.moving ? m.stride + i : null, speed: m.speed, tend, ground: (dx, dz) => this.floor(q.x + dx / S, q.y + dz / S) - R.y, air: blowsAt(U.time.value, R.x, R.z, { x: 0, y: 0, z: 0 }) });
    });
  }
  /** Whether any of the craft is on the screen. */
  seen(C: THREE.Camera): boolean { return !!this.c?.root.visible && VIEW.setFromProjectionMatrix(SEE.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse)).intersectsSphere(BALL.set(this.c.root.position, 9)); }
  *footing(): Iterable<Patch> {
    const c = this.c, o = c?.root; // the shade under its skis or skids, and the wide faint one under its belly: none on water
    if (c && o && c.kind !== 'boat' && !this.afloat) {
      const t = o.rotation.y, s = Math.sin(t), k = Math.cos(t), up = this.at.y - this.floor(this.at.x / S, this.at.z / S);
      for (const [x, z, wide, long, dark] of UNDER[c.kind]) yield { x: this.at.x + x * k + z * s, z: this.at.z - x * s + z * k, wide, long, turn: t, dark, up };
    }
    for (const m of this.medics) if (m.p.root.visible) yield* m.p.footing();
  }
  stop() { this.float = null; this.lift = 0; if (this.c) { this.c.free(); this.c = null; } for (const m of this.medics) m.p.dispose(); this.medics = []; }
}
