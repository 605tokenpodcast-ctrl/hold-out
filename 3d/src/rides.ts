/** The boat, the bush plane and the helicopter: they drop you, fly over, bring the medics and take you home. Where they go is the 2D game's own plan (../../src/game/pickup.ts). */
import * as THREE from 'three';
import { BACK_AT, MEET_AT, type MedicPose, type Ride, type RidePose } from '../../src/game/pickup';
import type { Patch } from './contact';
import { blowsAt } from './drape';
import { Build, S, U, clamp, dispose, ease, mix, patch } from './kit';
import { facing } from './animals';
import { groupShape, model, picture } from './models';
import { Person, strideRate } from './people';
import type { Press } from './wake';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
/**
 * Windows, as they look from outside by day (NPS photos of the floatplanes on Lake Clark): near black where you look straight in, with the paler shapes of seats and lining
 * a little way behind, and the sky and the dark line of the trees lying over them, more the more aslant you look.
 */
const glass = patch(new THREE.MeshLambertMaterial({ color: 0x14191c }), { key: 'ride-glass', shine: { gloss: '0.9' }, glow: `{
  vec3 to = normalize(uEye - vWP), n = normalize((vec4(normal, 0.0) * viewMatrix).xyz), r = reflect(-to, n); float f = 1.0 - max(0.0, dot(n, to)); f = 0.07 + 0.93 * f * f * f * f;
  float trees = 0.1 + 0.12 * vnoise(vec2(atan(r.x, r.z) * 14.0, 1.0)) + 0.07 * vnoise(vec2(atan(r.x, r.z) * 47.0, 5.0));
  outgoingLight += mix(uSkyC * vec3(0.10, 0.13, 0.10), uSkyC * (1.05 - 0.35 * r.y), smoothstep(trees - 0.03, trees + 0.03, r.y)) * min(1.0, f * 1.5) + uSkyC * 0.035 * smoothstep(0.35, 0.7, vnoise(vWP.xz * 2.3 + vWP.y * 3.1));
}` });
const blur = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });

/** The ones built in Blender, once they've come: their paint, and their shapes, which every craft of a kind shares. */
type Made = 'plane' | 'plane_glass' | 'floats' | 'skis' | 'heli' | 'heli_glass' | 'rotor' | 'tailrotor' | 'boat';
let paint: THREE.MeshLambertMaterial | null = null;
const shapes = new Map<Made, THREE.BufferGeometry>();
/** Lets go of what every craft is painted with when a run ends, as `freeModels` does of their shapes. */
export function freeRides() { for (const m of [mat, glass, blur, paint]) m?.dispose(); }
function made(name: Made): THREE.Mesh {
  if (!shapes.has(name)) shapes.set(name, groupShape(model('rides')!.groups.get(name)!));
  const m = new THREE.Mesh(shapes.get(name)!, name.endsWith('_glass') ? glass : painted());
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Enamel on aluminium: it takes a shine from the sky, chalky where the sun has had it for years, and it's streaked back along the rivets with exhaust and lake water. */
const painted = () => paint ??= patch(new THREE.MeshLambertMaterial({ map: picture('rides') }), { key: 'ride', shine: { gloss: '0.36 - 0.24 * gGrime', wet: 0.3 }, pars: 'float gGrime = 0.0;', color: `{
  vec2 q = vMapUv * 2048.0; float a = vnoise(q * 0.012), c = vnoise(q * vec2(0.05, 0.05) + 7.0), d = vnoise(q * 0.21); gGrime = clamp(0.55 * a + 0.3 * c + 0.25 * d - 0.15, 0.0, 1.0);
  float l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l) * vec3(1.03, 1.0, 0.95), 0.05 + 0.1 * a) * (0.96 - 0.24 * smoothstep(0.45, 0.8, gGrime)); }` });
/** For making ahead of time, once their shapes have come. */
export const rideStuffs = (): THREE.Material[] => (model('rides') ? [painted(), glass] : []);

export interface Craft { root: THREE.Group; spin: THREE.Object3D[]; kind: Ride; /** Takes it off the stage. */ free: () => void }
/** The blur of a plane's propeller. */
function whirl() { const prop = new THREE.Mesh(new THREE.CircleGeometry(1.2, 24), blur); prop.position.set(0, 1.9, -2.72); return prop; }
/** The blur of a helicopter's blades. */
const disc = () => new THREE.Mesh(new THREE.CircleGeometry(4.8, 40).rotateX(-Math.PI / 2), blur);
const ROTOR = [0, 3.18, -0.2] as const, TAIL = [0.16, 2.7, 5.55] as const;
/** A craft looking toward -z. `floats`: a floatplane (else skis). One that hasn't come from Blender yet is put together here, and stays so till it's gone. */
export function craft(kind: Ride, floats = false): Craft {
  if (!model('rides')) return plainCraft(kind, floats);
  const root = new THREE.Group(), spin: THREE.Object3D[] = [], own: THREE.Mesh[] = [];
  if (kind === 'boat') root.add(made('boat'));
  else if (kind === 'plane') { const p = whirl(); own.push(p); root.add(made('plane'), made('plane_glass'), made(floats ? 'floats' : 'skis'), p); }
  else {
    const rotor = new THREE.Group(), tail = made('tailrotor'), d = disc(); own.push(d); rotor.position.set(...ROTOR); tail.position.set(...TAIL);
    rotor.add(made('rotor'), d); root.add(made('heli'), made('heli_glass'), rotor, tail); spin.push(rotor, tail);
  }
  return { root, spin, kind, free: () => { for (const m of own) m.geometry.dispose(); root.removeFromParent(); } }; // the rest are shared: freeModels lets go of them
}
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
    c.root.position.copy(this.at);
    c.root.rotation.set(c.kind === 'heli' ? -0.08 * p.alt : p.alt > 0.02 && p.alt < 0.9 ? 0.12 : 0, facing(Math.cos(p.heading), Math.sin(p.heading)), bank, 'YXZ');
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
  *footing(): Iterable<Patch> { for (const m of this.medics) if (m.p.root.visible) yield* m.p.footing(); }
  stop() { this.float = null; this.lift = 0; if (this.c) { this.c.free(); this.c = null; } for (const m of this.medics) m.p.dispose(); this.medics = []; }
}
