/**
 * The survivor and the medics: one skinned figure (figure.ts), dressed two ways, that walks, runs, works, shivers
 * and carries its condition the way the 2D game's sprite does (../../src/game/body.ts, work-look.ts). Legs are
 * worked back from where the feet are planted, so they don't slide, and hands from the handle they hold.
 */
import * as THREE from 'three';
import type { BodyLook, BodyMotion } from '../../src/game/body';
import { clockAt, DOWN, lastsFor, type Doing, type Hands, type Put } from './acts';
import { SLANT, Wrist } from './wrists';
import { crease } from './creases';
import { BONE, BONES, GRIP, HAND, bowSaw, makeBody, pull, toolShape, wearBody, type Body } from './figure';
import { LOOSE, OPEN, like, toward, type Pose } from './fingers';
import { ASIDE, LANES, RUNS, TIPS, closed, cuts, middle, pinched, rod, skin } from './grasp';
import type { Patch } from './contact';
import { SHOE, cutReady, gearReady, held as heldOf, heldReady, raisedReady, snowshoes, tool as toolOf, toolMat, toolsReady } from './gear';
import { HOLDS, RESTS, lashed, lay, packSize, shouldered, type Bearing } from './carry';
import { bodyAt, cadence, footAt, running } from './gait';
import { keepOff, Walker, type Going, type Landing } from './walker';
import { BODY } from './walks';
import { FACE, POSE, SKIN, mixed, shown, stance, type Need, type Needs } from './needs';
import { KEYS, REST, type Hold } from './hold';
import { FireProps, firePose, fireTools, type FireTool } from './firepose';
import { COVERS, PROPS } from './acts/late';
import { Stuffs } from './acts/stuff';
import type { Textures } from './paint';
import { Build, STEEL, U, clamp, dispose, mix, patch, moves } from './kit';
import { caked, dressIn, type Garb } from './worn';
import type { Wind } from './drape';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const GRIPS = ['tx', 'ty', 'tz', 'tu', 'tv', 'tw', 'bu', 'bv', 'bw'] as const;

export type ToolKind = 'axe' | 'hatchet' | 'saw' | 'knife' | 'chisel' | 'rod' | 'stick' | 'radio' | FireTool;
export interface PersonState {
  /** Stride phase in radians (a foot lands each half turn, at a quarter and three quarters), or null standing still. */
  stride: number | null;
  /** How fast you're going, metres a second. */
  speed: number;
  /** Where you mean to go (walker.ts): given that, it sets off, turns and pulls up by itself as people were recorded doing it, and `stride` and `speed` needn't be told. */
  going?: Going;
  /** A light being struck or a hearth seen to (deeds.ts, firepose.ts): `strokes` so far; `thick`: a ferro rod beside a new one, 0..1. */
  work?: { tool: string; strokes: number; thick?: number } | null;
  /** The job in hand (acts.ts), and how long you've been at it, ms. */
  act?: { doing: Doing; ms: number } | null;
  look?: BodyLook; motion?: BodyMotion;
  /** What you need, for the face, the skin and how you stand; `calm` leaves out the fidgeting (less motion asked for). */
  needs?: Needs; calm?: boolean;
  radio?: boolean;
  /** How far in this one leans to look over whoever stands before it, 0..1 (a medic, #158). */
  tend?: number;
  /** Metres the head dips (a dry swallow), and a push from the wind. */
  dip?: number; sway?: number;
  /** How bitter the air you're breathing is, 0..1, for frost on the hood and shoulders (#142). */
  rime?: number;
  /** How deep the snow you're wading through is, 0..1: the feet lift higher. */
  deep?: number;
  /** Snowshoes on your feet (#197): a wider stance, on top of the snow. */
  shoes?: boolean;
  /** How worn and mended your clothes are (#292), and how much there is thawing inside your coat, 0..1 (#294). */
  garb?: Garb; tuck?: number; /** How far undone your coat is, 0..1 (./undone.ts). */ open?: number;
  /** What you carry, and how far it bends you just now, eased (#293): the stride has to be told the same. */
  bears?: Bearing; laden?: number;
  /** A hand on what's inside your coat, or to a cracked tooth, 0..1 (#294). */
  clutch?: number; jaw?: number;
  /** Height of the ground (metres, from the figure's own foot) at a spot by it, over the map. */
  ground?: (dx: number, dz: number) => number;
  /** And how high open water stands there, the same way; null where there's none. */
  water?: (dx: number, dz: number) => number | null;
  /** The wind where you are, metres a second over the map (./drape.ts); none indoors. */
  air?: Wind | null;
  /** You're under a roof too low to stand up under (a debris hut's). */
  roof?: boolean;
}

/** Stride phase (radians) a second at a speed, under a load. */
export const strideRate = (v: number, load = 0) => cadence(v, load) * Math.PI;

/** A bone's own axes as sculpted: along it, and the hinge it bends on. */
const bind = (dir: THREE.Vector3, hinge: THREE.Vector3) => new Q4().setFromRotationMatrix(axes(dir, hinge)).invert();
const _m = new THREE.Matrix4(), _x = new V3(), _y = new V3(), _z = new V3();
function axes(dir: THREE.Vector3, hinge: THREE.Vector3) {
  _x.copy(dir).normalize(); _z.crossVectors(_x, hinge).normalize(); _y.crossVectors(_z, _x);
  return _m.makeBasis(_x, _y, _z);
}
const fistAxes = (dn: THREE.Vector3, fwd: THREE.Vector3) => { const z = fwd.clone().negate().normalize(), y = dn.clone().negate().addScaledVector(z, dn.dot(z)).normalize(); return new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); };
const at = (n: string) => BONES[BONE[n]].at, SIDES = ['L', 'R'] as const;
const CHEST = at('chest');
const LIMB = SIDES.map((s, i) => {
  const sho = at('upper' + s), el = at('fore' + s), wr = at('hand' + s), hip = at('thigh' + s), knee = at('shin' + s), ank = at('foot' + s), ball = at('toe' + s);
  const u = el.clone().sub(sho), f = wr.clone().sub(el), hinge = u.clone().cross(f).normalize(), th = knee.clone().sub(hip), sh = ank.clone().sub(knee), side = new V3(-1, 0, 0);
  return {
    s, sign: i ? 1 : -1, shoulder: sho.clone().sub(at('chest')), upper: u.length(), fore: f.length(), qUpper: bind(u, hinge), qFore: bind(f, hinge), qHand: bind(HAND[i].down, HAND[i].fwd),
    hip: hip.clone().sub(at('pelvis')), thigh: th.length(), shin: sh.length(), qThigh: bind(th, side), qShin: bind(sh, side), toBall: ball.clone().sub(ank), ankle: ank.y,
    bones: ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'].map((n) => BONE[n + s]),
    // From the shoulder to the elbow, to the wrist, to the middle of the fist, as sculpted; and the fist's own axes (-z out of the thumb's side, y up the wrist).
    toElbow: u.clone(), toWrist: f.clone(), own: fistAxes(HAND[i].down, HAND[i].fwd),
  };
});

/** How wide the coat is at your sides, from the middle of a sleeve that lies against it, metres: at the ribs, and how much more at the skirt; and how far it goes to the front and the back. */
const COATED = { ribs: 0.226, skirt: 0.012, deep: 0.2, mid: 0.02 }, _el0 = new V3(), _fo0 = new V3(), _cr0 = new V3(), _cr1 = new V3(), _cr2 = new V3(), _cr3 = new V3();
/** How far out a free arm is held, radians: as far as it was to be (`out`), and further where its sleeve would be in the coat. Thick clothes hold your arms off you. */
function aside(l: (typeof LIMB)[number], fro: number, turned: number, out: number, bent: number) {
  for (let n = 0; n < 2; n++) {
    _q2.setFromEuler(_e.set(fro, turned * l.sign, out * l.sign, 'ZXY')); _el0.set(0, -l.upper, 0).applyQuaternion(_q2); _fo0.set(0, -Math.cos(bent) * l.fore, -Math.sin(bent) * l.fore).applyQuaternion(_q2); let most = 0;
    for (const k of [-0.25, 0, 0.35, 0.7, 1]) {
      const down = -_el0.y * (k < 0 ? 1 + k : 1) - Math.max(0, k) * _fo0.y, x = (l.shoulder.x + _el0.x * (k < 0 ? 1 + k : 1) + Math.max(0, k) * _fo0.x) * l.sign, z = (l.shoulder.z + CHEST.z + _el0.z * (k < 0 ? 1 + k : 1) + Math.max(0, k) * _fo0.z - COATED.mid) / COATED.deep;
      const wide = (COATED.ribs + COATED.skirt * smooth((down - 0.36) / 0.14)) * Math.max(0, 1 - z ** 4); most = Math.max(most, (wide - x) / Math.max(0.15, down));
    }
    out += most;
  }
  return out;
}

/** What you eat or drink standing is had with the wood still on your shoulder; and what takes wood up or puts it down (acts/camp.ts) shows it itself. */
const SNACK = /^(eat-|camp-drink)/, LIFTS = /^camp-(hoist|unload|ease|load)/, WOOD = /^camp-(hoist|unload|ease:)/;
/** Where the pack is stood when it's off your back (acts.ts, `off`): beside you, a little behind. */
export const SETDOWN = [0.52, 0.12] as const;
const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
/** Which feet a stance moves, so they're lifted there. */
const STEPS = Object.fromEntries(Object.entries(POSE).map(([n, p]) => [n, SIDES.map((s) => ['fx', 'fz'].some((k) => k + s in p))])) as Record<Need, [boolean, boolean]>;
/** A chance that's always the same for the same `n` and `k`, 0..1. */
const luck = (n: number, k: number) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** A foot standing somewhere (over the map, and which way it points), as it stands from the body, and the step it's taking: how far through (-1: none) and from where. */
interface Foot { x: number; z: number; a: number; lx: number; lz: number; la: number; y: number; heel: number; wait: number; u: number; secs: number; sx: number; sz: number; sa: number; sy: number }
const wave = (at: number, w: number, x: number) => Math.exp(-(((x - at) / w) ** 2));

/** A hand's own space on the figure, and a hand shut round nothing that can be measured, for how far aslant it lies. */
const OWN = HAND.map((h) => new THREE.Matrix4().makeBasis(h.palm, h.down, h.fwd)), ONE = new V3(1, 1, 1), _m2 = new THREE.Matrix4(), EMPTY = new Map<number, Pose>();
const empty = (slant: number): Pose => { const n = Math.round(slant / 0.08); let p = EMPTY.get(n); if (!p) EMPTY.set(n, p = closed(rod(0.0135, n * 0.08))!); return p; };

/** What's held by something that doesn't run along it: where the middle of the fist goes, and which way it lies there. The saw's rubber sleeve stands nearly upright at the end of its bow. */
const HANDLES: Partial<Record<ToolKind, { at: THREE.Vector3; along: THREE.Vector3 }>> = { saw: { at: new V3(0, 0.048, -0.023), along: new V3(0, 0.843, -0.537) } };

/** What's held between finger and thumb. */
const FINE = /-(pencil|needle|match|vane|hook|curl|wick|dab|cap|bait|tip)$/;

let medics = 0;
export class Person {
  readonly root = new THREE.Group();
  /** Where the headlamp shines from, and where your breath comes out. */
  readonly lamp = new THREE.Object3D(); readonly mouth = new THREE.Object3D();
  readonly body: Body;
  private j: Hold = { ...REST };
  private q: THREE.Quaternion[] = BONES.map(() => new Q4());
  private p: THREE.Vector3[] = BONES.map(() => new V3());
  private tools = new Map<ToolKind, THREE.Object3D>();
  private props: FireProps | null = null;
  private kit = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'tools', shine: { gloss: `0.12 + 0.7 * ${STEEL}`, metal: STEEL } }); // both sides: saw teeth
  /** What the tools built in Blender are drawn with, when they've come. */
  private made: THREE.Material | null = null; private whole = false;
    /** Seconds you've stood with nothing in hand, how far into a yawn you are, the face and skin as they are now, and when you next blink. */
  private still = 0; private telling = false; private yawn = 0; private face: Record<string, number> = {}; private skin: Record<string, number> = {}; private lids = { next: 0, at: -1e9 };
  /** The snowshoes, once they've been worn; `made` when they're the ones built in Blender. */
  private shoes: { pair: ReturnType<typeof snowshoes>; made: boolean } | null = null;
  /** How far into walking you are (0 standing, 1 in full stride), the speed shown, and what the body feels of it. */
  private go = 0; private ph = 0; private v = 0; private push = 0; private bank = 0; private yaw: number | null = null;
  private stood: Foot[] | null = null; private at = new V3(); private spin = 0;
  /** How long you've been on this spot (seconds), what of your own you bring to it, how out of breath you are, where you are in a breath, how full your chest is, and the slope ahead. */
  private idle = 0; private own = 0; private winded = 0; private air = 0; private chest = 0; private hill = 0;
  private feet = [new V3(), new V3()]; private off = [0, 0]; private toes = [0, 0]; private heel = [0, 0]; private load = { y: 0, v: 0, x: 0, vx: 0 };

  constructor(readonly kind: 'you' | 'medic', tex: Textures | null = null) {
    this.body = makeBody(kind); this.stuffs = new Stuffs(this.kit, tex);
    this.root.add(this.body.mesh); moves(this.root, 1.5, 1);
    this.lamp.position.set(0, 0.155, -0.16); this.mouth.position.set(0, 0.04, -0.15); this.body.bones[BONE.head].add(this.lamp, this.mouth);
    if (kind === 'you') this.makeTools(); else this.own = 5.3 * ++medics; // no two alike
  }

  /**
   * Somewhere on your clothes for steam to come off as they dry (#260), as the body stands now: a shoulder, the chest or back, a thigh, or the hood.
   * `k` (0..1) is which of them, `turn` which side of it. Where in the world it is goes in `out`.
   */
  damp(k: number, turn: number, out: THREE.Vector3): THREE.Vector3 {
    const b = this.body.bones, side = Math.floor(k * 100) % 2 ? 'L' : 'R'; let r = 0.09;
    if (k < 0.36) b[BONE['upper' + side]].getWorldPosition(out).y += 0.07;
    else if (k < 0.66) { b[BONE.chest].getWorldPosition(out).y += 0.12 * (k - 0.5) / 0.16; r = 0.19; }
    else if (k < 0.92) { b[BONE['thigh' + side]].getWorldPosition(out).lerp(b[BONE['shin' + side]].getWorldPosition(_a), 0.3 + 0.4 * ((k * 37) % 1)); r = 0.11; }
    else { b[BONE.head].getWorldPosition(out).y += 0.16; r = 0.08; }
    out.x += Math.cos(turn) * r; out.z += Math.sin(turn) * r;
    return out;
  }

  /** What's in your hands: the handle runs forward (-z) from where the right hand holds it, and an edge looks down. */
  private makeTools() {
    const P = this.kit, T = (k: ToolKind, b: Build) => this.hold(k, b);
    if (toolsReady()) this.makeEdges();
    else {
      T('axe', new Build().add(P, toolShape('axe', 1.22, [0, 0, -0.17])));
      T('hatchet', new Build().add(P, toolShape('hatchet', 1.45, [0, 0, -0.02])));
      const b = new Build(); bowSaw(b, P);
      T('saw', b);
      T('knife', new Build().add(P, toolShape('knife', 1.15, [0, 0, 0])));
    }
    T('chisel', new Build().log(P, [0, 0, 0.42], [0, 0, -0.78], 0.0165, '#9a7448', 0.0165, 9).log(P, [0, 0, -0.76], [0, 0, -0.86], 0.02, '#565c61', 0.018, 9).box(P, [0, 0, -0.93], [0.05, 0.012, 0.16], '#9aa2a8'));
    T('rod', new Build().log(P, [0, 0, 0.16], [0, 0, -0.14], 0.013, '#a98a5c', 0.012, 8).log(P, [0, 0, -0.14], [0, 0.01, -0.95], 0.0065, '#3a3227', 0.0045, 6).log(P, [0, 0.01, -0.95], [0, 0.06, -1.9], 0.0045, '#3a3227', 0.0018, 5).add(P, new THREE.CylinderGeometry(0.032, 0.032, 0.026, 14).rotateZ(Math.PI / 2).translate(0, -0.05, -0.06), '#2a2d30').log(P, [0.015, -0.05, -0.06], [0.04, -0.075, -0.06], 0.004, '#8d9196', 0.004, 5));
    const fire = Object.entries(fireTools(P)); for (const [k, b] of fire) T(k as FireTool, b); // (#297, #298)
    this.props = new FireProps(P); this.root.add(this.props.group);
    for (const o of [this.props.group, ...fire.map(([k]) => this.tools.get(k as FireTool)!)]) o.traverse((m) => { m.userData.small = true; }); // no shadow of their own: that would be one more shader, made just as you strike
    T('stick', new Build().log(P, [0, 0.0, 0.1], [0.01, -0.01, -0.2], 0.012, '#6d5539', 0.011, 7).log(P, [0.01, -0.01, -0.2], [-0.005, 0.0, -0.46], 0.011, '#5a452e', 0.007, 6));
    T('radio', new Build().box(P, [0, -0.012, -0.02], [0.055, 0.034, 0.125], '#23272b').log(P, [0.017, -0.012, -0.08], [0.017, -0.012, -0.24], 0.0055, '#111', 0.004, 6).box(P, [0, -0.03, -0.045], [0.036, 0.003, 0.03], '#7d8a86').box(P, [0, -0.03, 0.005], [0.036, 0.003, 0.045], '#15181a'));
    if (heldReady()) this.makeHeld();
  }

  /** Keeps a tool by you, in place of any you had of the kind (and in your hand, if that one was). */
  private hold(k: ToolKind, b: Build) {
    const g = b.group(), old = this.tools.get(k); g.visible = !!old?.visible; if (old) { g.position.copy(old.position); g.quaternion.copy(old.quaternion); dispose(old); }
    this.root.add(g); this.tools.set(k, g);
  }
  /** The axe, hatchet, knife and saw built in Blender: from the start, or as soon as they've come (#204). */
  private makeEdges() {
    const K = this.made ??= toolMat('tools-made'), at = { axe: -0.17, hatchet: -0.02, knife: 0, saw: 0 };
    for (const k of ['axe', 'hatchet', 'knife', 'saw'] as const) this.hold(k, new Build().add(K, toolOf(k).translate(0, 0, at[k])));
  }
  /** And the ice chisel, the rod, the poker, the radio and the stick you carve, which come a little later. */
  private makeHeld() {
    const K = this.made ??= toolMat('tools-made'); this.whole = true;
    for (const k of ['chisel', 'rod', 'stick', 'radio'] as const) this.hold(k, new Build().add(K, heldOf(k)));
  }

  /** How you go about on foot, and the feet that have come down since you last asked: as you go, or (`v` is 0) as you shift them where you stand. */
  readonly walker = new Walker();
  landings(): Landing[] { return this.walker.landed.splice(0); }
  /** Where your two feet are just now, over the map (metres): the left one, and the right. */
  soles(): readonly { x: number; z: number }[] { const R = this.root, s = Math.sin(R.rotation.y), c = Math.cos(R.rotation.y); this.feet.forEach((f, i) => { this.stands[i].x = R.position.x + f.x * c + f.z * s; this.stands[i].z = R.position.z + f.z * c - f.x * s; }); return this.stands; }
  private stands = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  private walk(dt: number, st: PersonState): { st: PersonState; walked: ReturnType<Walker['step']> } {
    const W = this.walker, R = this.root, M = st.motion; if (!st.going) return { st, walked: null };
    if (st.act || st.work) { W.stop(); return { st: { ...st, stride: null, speed: 0 }, walked: null }; }
    const walked = W.step(dt, { x: R.position.x, z: R.position.z, yaw: R.rotation.y }, st.going, { load: st.laden ?? 0, pace: M?.cadence ?? 1, deep: st.deep ?? 0, shoes: !!st.shoes, limp: M?.limp ? 1 : 0 }, () => this.stood ?? LIMB.map((l) => { const c = Math.cos(R.rotation.y), s = Math.sin(R.rotation.y), x = l.sign * 0.115; return { x: R.position.x + x * c, z: R.position.z - x * s, a: R.rotation.y, y: 0, heel: 0 }; }));
    return { st: { ...st, stride: walked ? W.ph : null, speed: walked ? W.speed : 0 }, walked };
  }

  update(dt: number, now: number, state: PersonState) {
    const { st: st0, walked } = this.walk(dt, state); let st = st0;
    if (this.props && !this.made && toolsReady()) this.makeEdges();
    if (this.props && !this.whole && heldReady()) this.makeHeld();
    const t: Hold = { ...REST }, L = st.look, M = st.motion, moving = st.stride !== null, on = this.acting(dt, st, moving), busy = !!st.work || !!on, abed = on?.doing.act.low === 'lie';
    if (st.shoes && on?.doing.act.low && on.doing.act.low !== 'stoop') st = { ...st, shoes: false }; // nobody kneels in snowshoes
    let rate = 10, tool: ToolKind | null = null, held: [number, number] | null = null;
    // Turning and speeding up, as the body feels them.
    const yaw = this.root.rotation.y, turned = this.yaw === null ? 0 : Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) / Math.max(dt, 0.004);
    this.yaw = yaw;
    const was = this.v, ez = (r: number) => 1 - Math.exp(-dt * r);
    this.v += ((moving ? st.speed : 0) - this.v) * ez(moving ? 9 : 12);
    this.push += (clamp((this.v - was) / Math.max(dt, 0.004) / 14, -1, 1) - this.push) * ez(9);
    this.bank += (clamp(turned * Math.min(this.v, 5) * 0.022, -0.26, 0.26) - this.bank) * ez(7);
    this.go += ((moving ? 1 : 0) - this.go) * ez(moving ? 14 : 9);
    this.spin += (clamp(turned, -8, 8) - this.spin) * ez(18);
    const load = abed ? 0 : st.laden ?? 0, bent = Math.min(1.1, load), snack = !!on && SNACK.test(on.doing.name), logs = !!st.bears?.logs.length && (!busy || snack), v = Math.max(0.5, this.v), run = running(v, load), limp = M?.limp ? 1 : 0;
    // Stopping, the legs finish the step they're in.
    this.ph = st.stride ?? this.ph + strideRate(v, load) * dt * this.go;
    const ph = this.ph, p = ph / (Math.PI * 2) - 0.25; // the left foot lands as `ph` passes a quarter turn

    // Breath comes faster and deeper for a while after running or hard work.
    this.winded += ((moving ? Math.max(run, bent) : bent > 0.3 && !busy ? 0.45 * bent : busy ? 0.35 : 0) - this.winded) * (1 - Math.exp(-dt * (moving || busy ? 0.25 : 0.12)));
    this.air += dt * (1.5 + 3.4 * this.winded); this.chest = Math.sin(this.air) * (0.35 + 0.65 * this.winded) * (abed ? 0.6 : 1);
    if (moving || busy) { if (this.idle) this.own += 13.37; this.idle = 0; } else this.idle += dt;
    const ahead = st.ground && !abed ? clamp((st.ground(-Math.sin(yaw) * 0.5, -Math.cos(yaw) * 0.5) - st.ground(Math.sin(yaw) * 0.5, Math.cos(yaw) * 0.5)), -0.5, 0.5) : 0;
    this.hill += (ahead - this.hill) * ez(6);

    if (moving) {
      if (walked) for (const k of BODY) t[k] = walked[k]; else {
        const g = bodyAt(p, v, M?.cadence ?? 1, load), { L: l, R: r } = g;
        t.sL = l.s; t.oL = l.o; t.eL = l.e; t.iL = l.i; t.sR = r.s; t.oR = r.o; t.eR = r.e; t.iR = r.i;
        t.px = g.px; t.py = g.py; t.pyaw = g.pyaw; t.proll = g.proll; t.ppitch = g.ppitch; t.twist = g.twist; t.lean = g.lean; t.roll = g.roll;
      }
      t.lean += this.push * (this.walker.recorded ? 0.05 : 0.14) + (st.deep ?? 0) * 0.08; t.roll += limp * Math.max(0, Math.sin(ph)) * 0.07; t.turn += clamp(turned * 0.06, -0.4, 0.4);
      // Into the hill going up, the back held off it and the knees soft coming down.
      t.lean += this.hill * (this.hill > 0 ? 0.42 : 0.3); t.nod -= this.hill * 0.18; t.py -= Math.max(0, -this.hill) * 0.07;
      // Under a load you go bent into the straps, looking up from under it, and roll a little over each foot; with nothing on your shoulder your hands hold them.
      if (bent) {
        t.lean += 0.27 * bent * (1 - 0.35 * run); t.nod -= 0.13 * bent; t.roll += Math.sin(ph) * 0.035 * bent; t.twist *= 1 - 0.55 * bent; t.pyaw *= 1 - 0.3 * bent;
        const on = smooth((bent - 0.3) / 0.25); if (on && !L?.hunch) { this.straps(t, 'L', on, 0); this.straps(t, 'R', on, 0); }
      }
      t.hL = t.hR = mix(REST.hL, 0.1, run); // loose at a walk, nearly fists at a run
      if (logs) this.steady(t);
      rate = 14;
    } else {
      // Standing: the weight on one leg, the other eased; every few seconds you shift, and look about in between.
      const T = this.idle, slot = T < 1.6 ? 0 : 1 + Math.floor((T - 1.6) / 6.3), n = slot + Math.floor(this.own), quiet = st.calm ? 0.5 : 1, br = this.chest;
      const w = (slot % 2 ? 1 : -1) * (slot ? 0.65 + 0.35 * luck(n, 1) : 0.4), drift = Math.sin(now / 1700 + this.own) * 0.006 + Math.sin(now / 2900) * 0.005;
      t.px = w * 0.042 + drift; t.proll = -w * 0.062; t.roll = w * 0.05 + drift * 0.8; t.pyaw = w * 0.09; t.twist = -w * 0.035; t.py -= 0.01; t.pz = Math.sin(now / 2300) * 0.004;
      t.lean += br * 0.012 + this.push * 0.12 + this.winded * 0.12 + this.hill * 0.15;
      // The eased leg: a little forward and out, its knee soft; the other straight under you.
      const free = w > 0 ? 'L' : 'R', bears = w > 0 ? 'R' : 'L', out = w > 0 ? -1 : 1, k = Math.abs(w);
      t[`fx${free}`] = out * (0.125 + 0.03 * luck(n, 2)); t[`fz${free}`] = -0.03 - 0.06 * k * luck(n, 3); t[`fa${free}`] = 0.2 + 0.25 * luck(n, 4); t[`k${free}`] = 0.2 + 0.1 * k;
      t[`fx${bears}`] = -out * 0.1; t[`fz${bears}`] = 0.015; t[`fa${bears}`] = 0.12;
      // Arms hang with a bend in them, a little ahead of the coat, and not both alike.
      t.sL = 0.1 + br * 0.012 + 0.05 * w; t.sR = 0.1 + br * 0.012 - 0.05 * w; t.oL = 0.15 + 0.02 * w; t.oR = 0.15 - 0.02 * w; t.eL = 0.42 + 0.12 * luck(n, 5); t.eR = 0.42 + 0.12 * luck(n, 6); t.iL = t.iR = 0.4;
      // A glance somewhere: the head goes first and the shoulders follow a little.
      const g = Math.floor(T / 2.3 + this.own), way = luck(g, 7), look = T < 1 || way < 0.3 ? 0 : (way > 0.65 ? 1 : -1) * (0.25 + 0.5 * luck(g, 8)) * quiet;
      t.turn = look; t.twist += look * 0.16; t.nod = 0.03 + (luck(g, 9) - 0.35) * 0.16 * quiet;
      // Thumbs through the pack straps, one or both, some of the time.
      const hold = luck(n, 10), idle = this.kind === 'you' && slot > 0 && !st.radio && !L?.hunch && !(st.needs && shown(st.needs).length);
      if (idle && hold < 0.5) { t.gL = 1; t.lx = -0.125; t.ly = 1.3 + br * 0.006; t.lz = -0.155; t.lu = 0.1; t.lv = 1; t.lw = -0.1; }
      if (idle && (hold < 0.3 || hold > 0.82)) { t.gR = 1; t.rx = 0.125; t.ry = 1.3 + br * 0.006; t.rz = -0.155; t.ru = -0.1; t.rv = 1; t.rw = -0.1; }
      if (bent) { t.lean += 0.2 * bent; t.nod -= 0.1 * bent; t.py -= 0.022 * bent; t.fxL -= 0.02 * bent; t.fxR += 0.02 * bent; if (bent > 0.35 && !st.radio && !L?.hunch) { this.straps(t, 'L', 1, br * 0.006); this.straps(t, 'R', 1, br * 0.006); } }
      if (logs) this.steady(t);
      rate = T < 0.8 ? 6 : 3.6; if (logs && this.burden.laid > 0) { this.fetches(t); rate = 13; }
      if (M?.sway) t.roll += Math.sin(now / 700) * 0.05 * M.sway;
      t.roll += (st.sway ?? 0) * 0.05;
      if (st.tend) {
        // Bent in close: a hand up to your cheek and back to your shoulder, the other at your arm, the head tilting to see.
        const k = st.tend, a = Math.sin(now / 900), b = Math.sin(now / 1500);
        t.lean += 0.3 * k; t.nod += 0.16 * k; t.turn = mix(t.turn, a * 0.12, k); t.roll += b * 0.07 * k; t.py -= 0.02 * k; t.pyaw *= 1 - k;
        t.gR = t.gL = k; t.rx = 0.07 + a * 0.05; t.ry = 1.46 + b * 0.08; t.rz = -0.56; t.ru = -1; t.rv = 0.35; t.rw = -0.2; t.lx = -0.17; t.ly = 1.14 + a * 0.03; t.lz = -0.45; t.lu = 1; t.lv = 0.3; t.lw = -0.3;
      }
    }
    this.still = moving || busy || st.radio || st.tend ? 0 : this.still + dt;
    const act = st.needs && !moving && !logs && !busy && !st.radio ? stance(st.needs, this.still) : null;
    this.telling = !!st.needs && this.still > 1.2 && shown(st.needs).length > 0; this.yawn = 0;
    if (act && act.need !== 'cold') this.act(t, act.need, act.k, act.t, st.calm ? 0 : 1);
    if (L) {
      if (L.hunch) {
        const h = L.hunch; t.hL *= 1 - 0.45 * h; t.hR *= 1 - 0.45 * h; t.lean += 0.08 * h; t.nod += 0.13 * h;
        if (!moving && act && act.need !== 'cold') t.py -= 0.015 * h; // the hands are busy with something worse
        else if (!moving && !logs) {
          // Fists together at the chest, blown on and rubbed; tighter the colder you are.
          const rub = Math.sin(now / 110) * 0.016 * smooth(Math.sin(now / 1700) * 3);
          t.gL = t.gR = 1; t.lx = -0.055; t.rx = 0.055; t.ly = 1.18 + h * 0.03 + rub; t.ry = 1.18 + h * 0.03 - rub; t.lz = t.rz = -0.27; t.lu = 0.35; t.lv = 1; t.lw = -0.45; t.ru = -0.35; t.rv = 1; t.rw = -0.45; t.kL = t.kR = 0; t.py -= 0.015 * h;
        } else { t.oL = t.oR = 0.05; t.eL += 0.55 * (1 - run); t.eR += 0.55 * (1 - run); }
      }
      if (L.headDown) { const d = act && (act.need === 'tired' || act.need === 'low') ? 1 - act.k : 1; t.nod += 0.4 * d; t.lean += 0.1 * d; t.sL *= 0.7; t.sR *= 0.7; }
    }
    t.nod += (st.dip ?? 0) * 6;
    if (!moving && !busy && !st.radio && !st.tend) {
      // The flat of a hand over the lump in your coat, now and then; and one to your jaw as a cracked tooth lets you know of itself.
      const c = (st.clutch ?? 0) * (act && act.need !== 'cold' ? 0 : 1); if (c > 0.01 && !logs) Object.assign(t, { gL: c, cL: 1, lx: -0.045, ly: 1.255 + this.chest * 0.006, lz: -0.225, lu: 0.6, lv: 0.75, lw: 0.1 });
      const w = st.jaw ?? 0; if (w > 0.01) { Object.assign(t, { gR: w, cR: 1, rx: 0.08, ry: 1.605, rz: -0.2, ru: 0.45, rv: 0.85, rw: -0.1 }); t.nod += 0.2 * w; t.roll -= 0.1 * w; t.lean += 0.05 * w; }
    }
    if (st.radio && !busy && !moving) { t.gR = 1; t.rx = 0.075; t.ry = 1.55; t.rz = -0.2; t.tx = t.rx; t.ty = t.ry; t.tz = t.rz; t.tu = 0.12; t.tv = 1; t.tw = 0.1; t.bu = -0.35; t.bv = 0.1; t.bw = 1; t.nod += 0.1; t.turn = -0.12; tool = 'radio'; held = [NaN, 0]; }
    const x: Hands = { tool: null, held: [NaN, NaN], props: [] };
    if (st.work) {
      const u = st.work.strokes % 1, n = Math.floor(st.work.strokes), vary = (k: number) => (mix(luck(n, k), luck(n + 1, k), smooth(u)) - 0.5) * 2, fire = firePose(st.work.tool, u, vary); // no two strokes quite alike
      Object.assign(t, REST, fire?.pose); if (fire?.tool) { x.tool = fire.tool; x.held = fire.held; }
    } else if (on) {
      const c = clockAt(on.doing, on.ms, on.from); Object.assign(t, REST); on.doing.act.pose(t, c, x); t.lean += this.chest * 0.012;
      if (logs) { this.steady(t); x.props = x.props.filter((q) => q.hand !== 'L'); } // the other hand has the wood
      if (st.needs) { t.nod += 0.2 * st.needs.low * c.go; t.lean += 0.05 * st.needs.low * c.go; }
    }
    if (busy) { tool = x.tool as ToolKind | null; held = tool ? x.held : null; }
    if (st.roof) this.under(t, x, moving);
    ({ tool, held } = this.drawn(dt, t, tool, held));
    if (st.needs && !busy && !st.radio) rate = this.weigh(t, st.needs.low, st, act, rate, run, ph);
    // Once you're in your stride it's followed to the letter: easing would trail behind the feet and blur it.
    const J = this.j;
    if (busy) this.settle(dt, t, st.work ? st.work.tool : on!.doing, tool); else if (walked) this.settle(dt, t, this.walker.turn, null, this.walker.flow); else {
      const k = moving ? mix(ez(rate), 1, this.go ** 4) : ez(rate);
      for (const n of KEYS) { const had = J[n]; J[n] += (t[n] - had) * k; this.rush[n] = (J[n] - had) / Math.max(dt, 0.004); }
      this.source = null;
    }
    if (tool && !busy && !this.tools.get(tool)!.visible) for (const n of GRIPS) J[n] = t[n]; // it's in your hand from the first
    for (const [n, o] of this.tools) o.visible = n === tool;
    this.bear(dt, st, on && LIFTS.test(on.doing.name) ? WOOD.test(on.doing.name) ? 'wood' : 'lifting' : busy && !logs ? 'busy' : '', moving);
    this.filled = SIDES.map((s) => x.props.some((q) => q.hand === s)); this.fine = SIDES.map((s) => { const all = x.props.filter((q) => q.hand === s); return all.length > 0 && all.every((q) => FINE.test(q.what)); }); this.solve(dt, now, st, tool, held, { v, run, limp, ph, busy, abed, walked: !!walked }); this.show_(dt, x.props, st); this.grasp(dt, tool && held ? this.tools.get(tool) : undefined);
    this.dress(dt, st); this.show(dt, now, st, abed);
  }

  /** Under a low roof you're on your knees for whatever you'd stand up to, your hands that much lower with you, and go about bent double. */
  private under(t: Hold, x: Hands, moving: boolean) {
    if (moving) { t.lean = Math.max(t.lean, 1.12); t.nod -= 0.55; t.py -= 0.1; return; }
    const T = t as Record<string, number>, D = DOWN.knees as Record<string, number>, k = clamp((t.py - 0.56) / 0.3); if (!k) return;
    const was = t.py; for (const n in D) if (n !== 'lean' && n !== 'nod') T[n] = mix(T[n], D[n], k); t.lean = Math.max(t.lean, 0.2 * k); const by = t.py - was; t.ly += by; t.ry += by; t.ty += by;
    for (const p of x.props) if (!p.hand && p.at && p.at[1] > 0.3) p.at = [p.at[0], p.at[1] + by, p.at[2]];
  }
  /**
   * A tool isn't just there: the right hand goes round behind the hip for it, and brings it out from under the pack; and puts it back there when it's done with.
   * Gives back what's in the hands meanwhile.
   */
  private inHand: ToolKind | null = null; private wants: ToolKind | null = null; private fetch = 0; private hip: Partial<Hold> = {};
  private drawn(dt: number, t: Hold, want: ToolKind | null, held: [number, number] | null): { tool: ToolKind | null; held: [number, number] | null } {
    this.wants = want; if (want && this.inHand) { this.inHand = want; this.fetch = 1; } else if (want || this.inHand) this.fetch = clamp(this.fetch + (want ? dt / 0.2 : -dt / 0.24));
    if (want && this.fetch >= 1) { if (!this.inHand && held && !Number.isNaN(held[1])) this.grip[1] = 1; this.inHand = want; } else if (!want && this.fetch <= 0) this.inHand = null;
    // The small of the back, on the right, wherever the chest is.
    const c = Math.cos(t.lean * 0.8), s = Math.sin(t.lean * 0.8), k = smooth(want ? this.fetch * 1.6 : 1), at = [0.2, t.py - 0.02 + s * 0.12, t.pz + 0.17 * c - s * 0.1];
    this.hip = { tx: at[0], ty: at[1], tz: at[2], tu: 0.12, tv: -0.75, tw: 0.66, bu: 0.2, bv: 0.6, bw: 0.75 };
    if (want === this.inHand) return { tool: want, held };
    if (want) { Object.assign(t, { gR: k, cR: 0, rx: at[0], ry: at[1], rz: at[2], ru: 0.15, rv: -0.5, rw: 0.85, wR: 0.5, hR: 0.4 }); return { tool: null, held: null }; }
    Object.assign(t, this.hip, { wR: 0.5 }); return { tool: this.inHand, held: [NaN, 0] };
  }

  /** The job in hand, or the leaving of it: once it's done you get up from it in your own time, unless you walk off, or start on another (`from`: as far down as you already were, if that's done the same way). */
  private acted: { doing: Doing; ms: number; from: number; left: boolean } | null = null;
  private acting(dt: number, st: PersonState, moving: boolean) {
    const A = this.acted, a = st.act;
    if (a) {
      if (A && A.doing === a.doing) A.ms = a.ms;
      else { for (const w of this.wrists) w.settling = 1; this.acted = { doing: a.doing, ms: a.ms, from: A && A.doing.act.low && A.doing.act.low === a.doing.act.low ? clockAt(A.doing, A.ms, A.from).go : 0, left: false }; }
    } else if (A) {
      const done = lastsFor(A.doing); A.ms = Math.max(A.ms, A.left ? 0 : done) + (A.left ? dt * 1000 : 0); A.left = true;
      if (moving || st.work || st.radio || A.ms > done + A.doing.act.out) { this.acted = null; this.leave(A.doing.act.stays ?? 0); }
    }
    return this.acted;
  }
  /**
   * Holds the body as the act has it. What was on the go when it began (or a new one took over) is carried in from where it was and how fast it was moving, and
   * dies away: the act itself is followed to the letter, so a blow lands when it should.
   */
  private source: unknown = null; private gap: Hold = { ...REST }; private slip: Hold = { ...REST }; private rush: Hold = { ...REST };
  private settle(dt: number, t: Hold, source: unknown, tool: ToolKind | null, flow?: Partial<Hold>) {
    const J = this.j, O = this.gap, V = this.slip, w = 13, e = Math.exp(-w * dt);
    if (this.source !== source) { this.source = source; for (const n of KEYS) { O[n] = J[n] - t[n]; V[n] = flow ? clamp(this.rush[n] - (flow[n] ?? 0), -16, 16) : clamp(this.rush[n], -1.6, 1.6); } }
    if (tool && !this.tools.get(tool)!.visible) for (const n of GRIPS) { O[n] = (this.hip[n] ?? t[n]) - t[n]; V[n] = 0; } // out from behind the hip, to where it's wanted
    for (const n of KEYS) { const c = V[n] + w * O[n]; O[n] = (O[n] + c * dt) * e; V[n] = (V[n] - c * w * dt) * e; const had = J[n]; J[n] = t[n] + O[n]; this.rush[n] = (J[n] - had) / Math.max(dt, 0.004); }
  }
  /** What's in your hands or on the ground before you, besides the tool: made as it's first wanted, and kept by. */
  private things = new Map<string, THREE.Object3D>();
  private clear() { for (const o of this.things.values()) { o.removeFromParent(); dispose(o); } this.things.clear(); this.lain = []; }
  /** What was still out when you left off: it stays where it lay for `ms`, and is gone a moment after, smaller and smaller (nobody's looking at it any more). */
  private lain: { o: THREE.Object3D; at: THREE.Vector3; turn: THREE.Quaternion; size: number; ms: number }[] = [];
  private leave(ms: number) {
    this.lain = []; this.root.updateMatrixWorld();
    for (const o of this.things.values()) if (o.visible) this.lain.push({ o, at: o.getWorldPosition(new V3()), turn: o.getWorldQuaternion(new Q4()), size: o.scale.x, ms });
  }
  /** Puts away at once whatever was left lying. */
  tidy() { for (const l of this.lain) l.ms = 0; }
  /** What those are made of (acts/stuff.ts); `have`: how many of the models they're built from have come. */
  readonly stuffs: Stuffs; private have = 0;
  private show_(dt: number, props: Put[], st: PersonState) {
    const have = +gearReady() + +toolsReady() + +heldReady() + +cutReady() + +raisedReady(); if (have !== this.have) { this.have = have; this.clear(); }
    const R = this.root.rotation.y, s = Math.sin(R), c = Math.cos(R);
    for (const o of this.things.values()) o.visible = false;
    if (this.lain.length) {
      const back = _q3.copy(this.root.quaternion).invert();
      for (const l of this.lain) { l.ms -= dt * 1000; const k = l.ms > 0 ? 1 : 1 + l.ms / 240; if (k <= 0 || props.length) { l.size = 0; continue; } l.o.visible = true; l.o.scale.setScalar(l.size * k); l.o.position.copy(l.at).sub(this.root.position).applyQuaternion(back); l.o.quaternion.copy(back).multiply(l.turn); }
      this.lain = this.lain.filter((l) => l.size);
    }
    const seen: Record<string, number> = {};
    for (const p of props) {
      const n = (seen[p.what] = (seen[p.what] ?? 0) + 1), key = `${p.what}#${n}`; let o = this.things.get(key);
      if (!o) { const make = PROPS[p.what]; if (!make) continue; o = make(this.stuffs).group(true, true); o.traverse((m) => { m.userData.small = true; }); this.things.set(key, o); this.root.add(o); }
      o.visible = true; o.scale.setScalar(p.size ?? 1); if (p.age !== undefined) COVERS[p.what]?.(o, p.age);
      const [dx, dy, dz] = p.dir ?? [0, 0, -1], [ux, uy, uz] = p.up ?? [0, 1, 0], [x, y, z] = p.at ?? [0, 0, 0]; _z.set(-dx, -dy, -dz).normalize(); _y.set(ux, uy, uz).addScaledVector(_z, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z);
      o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); o.position.set(x, y, z);
      if (p.hand) { const i = p.hand === 'R' ? 1 : 0, f = this.fists[i]; o.quaternion.premultiply(f.turn); o.position.applyQuaternion(f.turn).add(f.at); } else if (st.ground && y < 0.85) o.position.y += this.surface(st, x * c + z * s, z * c - x * s) * (1 - smooth((y - 0.25) / 0.6));
    }
  }
  /** Where a fist is, in the world. */
  fist(side: 'L' | 'R', out: THREE.Vector3) { return this.root.localToWorld(out.copy(this.fists[side === 'R' ? 1 : 0].at)); }
  /** What a hand comes down on over there: the ground, or the water standing on it. */
  private surface(st: PersonState, dx: number, dz: number) { return st.ground ? clamp(Math.max(st.ground(dx, dz), st.water?.(dx, dz) ?? -9), -0.6, 0.45) : 0; }
  /** Where each fist is, and how it's turned: -z out of the thumb's side, y up the wrist. */
  private fists = [0, 1].map(() => ({ at: new V3(), turn: new Q4(), ax: new V3(0, 0, -1), wrist: new V3(), hand: new Q4() })); private grip = [0, 0]; private filled = [false, false]; private fine = [false, false]; private took = [0, 0]; private fits = [0, 1].map(() => ({ ...GRIP })); private wrists = LIMB.map((l, i) => new Wrist(l, this.fits[i])); private slide = [0, 1].map(() => ({ at: new V3(), ax: new V3(), on: '', by: 0, along: false })); private goal = [new V3(), new V3()]; private lies = [new V3(), new V3()];

  /** Thumbs through the pack straps, wherever the chest is; and the left hand over the front of the logs on that shoulder. */
  private straps(t: Hold, s: 'L' | 'R', k: number, up: number) { const m = s === 'L' ? -1 : 1, h = s === 'L' ? 'l' : 'r', T = t as Record<string, number>; T[`g${s}`] = k; T[`c${s}`] = 1; T[`${h}x`] = m * 0.125; T[`${h}y`] = 1.27 + up; T[`${h}z`] = -0.165; T[`${h}u`] = m * -0.1; T[`${h}v`] = 1; T[`${h}w`] = -0.1; }
  private steady(t: Hold) { Object.assign(t, { gL: 1, cL: 1, lx: HOLDS.x, ly: at('chest').y + HOLDS.y, lz: at('chest').z + HOLDS.z, lu: 1, lv: 0.1, lw: 0.35 }); t.roll += 0.05; t.turn += 0.06; }
  /** Bent down at your left for the wood you'd laid there, both hands at it, and up with it. */
  private fetches(t: Hold) {
    const A = this.burden, k = smooth(A.laid) * smooth(A.stoop / 0.3), n = (key: keyof Hold, to: number) => { t[key] = mix(t[key], to, k); };
    n('py', 0.6); n('pz', 0.1); n('px', -0.04); n('lean', 0.95); n('twist', 0.55); n('roll', 0.14); n('turn', 0.4); n('nod', 0.2); n('fxL', -0.2); n('fzL', -0.02); n('fxR', 0.18); n('fzR', -0.1); n('kL', 0.28); n('kR', 0.5); n('pyaw', 0); n('proll', 0);
  }
  /** What you carry that isn't always on you: logs on your shoulder, and what's tied on a full pack. Made as it's taken up, and gone when it's put down. */
  private burden = { key: '', at: [] as THREE.Group[], logs: null as THREE.Group | null, pack: 0.45, /** How far down beside you the logs are, 0..1, while you're at something; and how long you've been done with it, going down for them. */ laid: 0, down: false, stoop: 0, /** Whether they're on your shoulder, or on their way up to it or off it. */ up: false };
  private bear(dt: number, st: PersonState, at: '' | 'busy' | 'lifting' | 'wood', moving: boolean) {
    const b = st.bears, A = this.burden, W = this.body.bones; if (!b) return;
    A.pack += (b.pack - A.pack) * Math.min(1, dt * 3); W[BONE.pack].scale.set(...packSize(A.pack));
    // Off your shoulder as you begin; and once you're done, not up again till you've bent down for them. (Done with one thing and straight on to the next, they stay where they are.)
    A.down = at === 'busy'; A.stoop = A.down ? 0 : A.stoop + dt; A.laid = !b.logs.length || at && at !== 'busy' ? 0 : A.down ? Math.min(1, A.laid + dt / 0.4) : moving || A.stoop > 0.34 ? Math.max(0, A.laid - dt / (moving ? 0.35 : 0.62)) : A.laid;
    A.up = at === 'wood' || at === '' && !!b.logs.length;
    const key = `${at && at !== 'busy' ? '' : b.logs.join()}|${b.pack > 0.72 ? 'full' : ''}`;
    if (key === A.key) return;
    this.lighten(); A.key = key;
    const on = (made: Build, bone: number) => { const g = made.group(); W[bone].add(g); A.at.push(g); return g; };
    if ((!at || at === 'busy') && b.logs.length) A.logs = on(shouldered(this.stuffs, b.logs), BONE.chest);
    if (b.pack > 0.72) on(lashed(this.kit), BONE.pack);
  }
  private lighten() { for (const g of this.burden.at) { g.removeFromParent(); dispose(g); } this.burden.at = []; this.burden.logs = null; }

  /** Whether there's something to see in the face: you've stood a moment, and need something. */
  get tells() { return this.telling; }

  /** Acts out a need, standing: its pose, `k` of the way in, and what the body does with it, `t` seconds on (`m` 0: holds still). */
  private act(j: Hold, need: Need, k: number, t: number, m: number) {
    const P = POSE[need], T = j as Record<string, number>, R = REST as Record<string, number>, grip = smooth(k * 1.4), s = (hz: number) => Math.sin(t * hz * 6.283) * m, [stepL, stepR] = STEPS[need];
    for (const [n, v] of Object.entries(P)) if (!/^[lr][xyzuvw]$|^g[LR]$/.test(n)) T[n] = mix(T[n], v + (T[n] - R[n]) * 0.35, k);
    for (const [g, h] of [['gL', 'l'], ['gR', 'r']]) if (P[g]) { T[g] = grip; T[g.replace('g', 'c')] = 0; for (const a of 'xyzuvw') T[h + a] = P[h + a] ?? R[h + a]; }
    j.turn = mix(j.turn, P.turn ?? 0, k * 0.7);
    if (stepL) j.fyL += Math.sin(Math.PI * k) * 0.035; if (stepR) j.fyR += Math.sin(Math.PI * k) * 0.02;
    switch (need) {
      case 'hungry': { const a = t * 3.1; for (const h of ['l', 'r']) { T[h + 'x'] += Math.sin(a) * 0.018 * m; T[h + 'y'] += Math.cos(a) * 0.014 * m; } j.lean += wave(5, 0.8, t) * 0.12 * m; break; } // rubs its belly, and a cramp
      case 'thirsty': j.nod -= (wave(2.4, 0.3, t) + wave(5.6, 0.3, t)) * 0.12 * m; j.ry += (wave(2.6, 0.3, t) + wave(5.8, 0.3, t)) * 0.02 * m; break; // dry swallows
      case 'tired': { // a yawn behind the hand, and nodding off
        const y = this.yawn = smooth((t - 1.6) / 0.9) * smooth((4.6 - t) / 0.8) * k; j.nod -= 0.42 * y; j.lean -= 0.16 * y; if (y > 0.01) Object.assign(j, { gR: smooth(y * 1.5), rx: 0.045, ry: 1.52, rz: -0.24, ru: 0.8, rv: 0.55, rw: 0 }); j.nod += smooth((t - 5.6) / 1.4) * smooth((7.5 - t) / 0.25) * 0.24 * m; break;
      }
      case 'low': j.turn += s(0.22) * 0.12 * k; j.py += wave(3, 0.7, t) * 0.012 * m; j.lean -= wave(3, 0.6, t) * 0.07 * m; break; // a sigh
      case 'fedup': j.turn += s(0.5) * 0.2 * k * smooth(3.5 - t); j.fpR += Math.max(0, s(1.9)) * 0.22 * k; break; // shakes its head and drums a heel
      case 'soaked': { const f = wave(1.6, 0.6, t) + wave(5.4, 0.6, t); j.eL += s(5) * 0.35 * f; j.eR -= s(5) * 0.35 * f; j.oL += s(5) * 0.12 * f; j.oR += s(5) * 0.12 * f; break; } // flicks the water off its hands
      case 'hurt': j.lean += (wave(2, 0.25, t) + wave(5.5, 0.25, t)) * 0.12 * m; j.roll += s(0.4) * 0.03 * k; break;
      case 'sick': j.lean += (wave(2.2, 0.35, t) + wave(3.1, 0.3, t) * 0.7 + wave(6.4, 0.35, t)) * 0.16 * m; break; // heaves
      case 'blind': j.lx += s(0.3) * 0.13; j.ly += s(0.47) * 0.06; j.turn += s(0.3) * 0.12 * k; break; // feels about in front
      case 'cheer': j.ry += Math.max(0, s(1.6)) * 0.09; j.py += Math.max(0, s(1.6)) * 0.012; break;
    }
  }

  /**
   * Low spirits, carried into whatever you're doing (#205): the head and shoulders sink, the arms hang, and each step falls a little
   * heavier. Standing, it comes over you as you stop and now and then after, between the needs you act out. Gives back how fast you ease.
   */
  private weigh(t: Hold, low: number, st: PersonState, act: { need: Need; k: number } | null, rate: number, run: number, ph: number): number {
    if (low <= 0) return rate;
    const hung = st.look?.headDown ? 0.35 : 1; // the head hangs already
    if (st.stride !== null) {
      const slack = 0.4 * low * (1 - 0.5 * run);
      t.nod += 0.36 * low * hung; t.lean += 0.09 * low * hung; t.py -= 0.012 * low;
      t.sL *= 1 - slack; t.sR *= 1 - slack; t.oL *= 1 - slack; t.oR *= 1 - slack; t.eL = mix(t.eL, 0.3, slack); t.eR = mix(t.eR, 0.3, slack);
      if (!st.calm) t.roll += Math.sin(ph) * 0.035 * low * (1 - run);
      return rate;
    }
    const s = this.still, k = low * (act ? act.need === 'low' ? 0 : 1 - act.k : 1) * (st.calm ? 0.5 : Math.max(wave(1.2, 0.8, s), s > 7 ? wave(7, 1.6, s % 14) : 0));
    t.nod += 0.42 * k * hung; t.lean += 0.12 * k * hung; t.py -= 0.014 * k; t.turn *= 1 - 0.7 * k;
    return s < 1.5 ? mix(rate, 3.4, low) : rate; // slow to settle
  }

  /** How far the middle of a tool's handle is from the line its pose goes by, where a hand has it `back` from the point the pose gives. */
  private middles = new Map<string, readonly [number, number]>(); private core = [new V3(), new V3()];
  private middleOf(T: THREE.Object3D, back: number): [number, number] {
    const at = (n: number) => { const key = `${T.id} ${n}`; let m = this.middles.get(key); if (!m) { T.updateMatrix(); const c = cuts(T, _m.copy(T.matrix).invert(), { lanes: [n / 50 - 0.02, n / 50, n / 50 + 0.02], reach: 0.05, mid: [0, 0], least: -9 }).map((q) => middle(q, [0, 0])).filter((q) => !!q), k = c.length || 1; this.middles.set(key, m = [clamp(c.reduce((s, q) => s + q.x, 0) / k, -0.03, 0.03), clamp(c.reduce((s, q) => s + q.y, 0) / k, -0.04, 0.04)]); } return m; };
    const n = Math.floor(back * 50), k = back * 50 - n, a = at(n), b = at(n + 1); return [mix(a[0], b[0], k), mix(a[1], b[1], k)];
  }
  /** What each hand has hold of, as it lay in it when its fingers were last closed on it; how they're to be, and how they are. */
  private gripped = [0, 1].map(() => ({ key: '', at: [] as number[], pose: null as Pose | null, near: GRIP.palm, down: GRIP.down, wait: 0, now: like(LOOSE) }));
  private grasp(dt: number, T: THREE.Object3D | undefined) {
    const list = [...this.things.values()].filter((o) => o.visible); if (T) list.push(T);
    this.body.hands.forEach((fingers, i) => {
      const J = this.j, F = this.fists[i], S = this.gripped[i], K = this.fits[i], full = this.grip[i] > 0.5 || this.filled[i] || this.took[i] > 0, to = clamp(i ? J.hR : J.hL) * (1 - this.grip[i]), has = list.length > 0 && to < 0.5 && (full || (i ? J.gR : J.gL) > 0.5); let found = false;
      if (has) {
        const back = _m.compose(F.wrist, F.hand, ONE).multiply(OWN[i]).invert(), at: number[] = []; let key = ''; for (const o of list) { o.updateMatrix(); _m2.multiplyMatrices(back, o.matrix); key += o.id + ' '; at.push(..._m2.elements); }
        S.wait -= dt; // (while it turns in the hand, no more than some sixteen times a second)
        if (key !== S.key || S.wait <= 0 && at.some((v, k) => Math.abs(v - S.at[k]) > (k % 16 === 14 ? 0.004 : k % 16 > 11 ? 0.0015 : 0.04))) {
          S.wait = 0.06;
          const c = LANES.map((): number[] => []), slant = Math.tan(this.wrists[i].slant), here = (q: number[], l: number) => middle(q, [K.palm, K.down + LANES[l] * slant]), own = T && this.grip[i] > 0.5 ? cuts(T, back).map((q, l) => here(q, l)?.parts ?? []) : null;
          // (Of a tool only its handle: the saw's lever isn't in the fist. And of what's over there, whatever has the size of a handle and is where the fist goes: a sheet, or a wall, isn't.)
          for (const o of list) if (o !== T || !own) cuts(o, back, undefined, c); own?.forEach((q, l) => { c[l].push(...q); });
          if (!own && !this.filled[i]) c.forEach((q, l) => { const m = here(q, l); c[l] = m && (m.size < 0.085 || m.size < 0.17 && m.thin > 0.04) && Math.hypot(m.x - K.palm, m.y - K.down - LANES[l] * slant) < (m.size < 0.085 ? 0.04 : 0.07) ? m.parts : []; });
          S.key = key; S.at = at;
          // As it will lie once the hand has come to it: so far down it, and the palm up against it.
          S.down = RUNS - ASIDE * (full ? this.wrists[i].slant / SLANT : 0); let x = -9; const y = S.down - K.down; for (const q of c) for (let k = 1; k < q.length; k += 2) q[k] += y;
          for (const q of c.slice(0, 4)) for (let k = 0; k < q.length; k += 2) if (q[k + 1] > 0.03 && q[k + 1] < 0.095) x = Math.max(x, skin(q[k + 1]) - q[k]);
          const thin = this.fine[i] && c[0].length ? middle(c[0], [K.palm, S.down]) : null;
          if (thin) { const X = TIPS[0] - thin.x, Y = TIPS[1] - thin.y; S.near = K.palm + X; S.down += Y; for (const q of c) for (let k = 0; k < q.length; k += 2) { q[k] += X; q[k + 1] += Y; } S.pose = pinched(c); }
          else { S.near = x > -9 ? clamp(K.palm + x, 0.012, 0.085) : K.palm; for (const q of c) for (let k = 0; k < q.length; k += 2) q[k] += S.near - K.palm; S.pose = closed(c); }
        }
        found = !!S.pose;
      } else S.key = '';
      this.took[i] = found ? 0.4 : Math.max(0, this.took[i] - dt); // (round a rail as round a handle: and it's a moment before the arm forgets it)
      if (!found) { S.near = GRIP.palm; S.down = GRIP.down; }
      K.palm += (S.near - K.palm) * (1 - Math.exp(-dt * 14)); K.down += (S.down - K.down) * (1 - Math.exp(-dt * 14));
      const shut = found ? S.pose! : empty(full ? this.wrists[i].slant : 0), h = found ? 0 : to; toward(S.now, h < 0.5 ? toward(like(shut), LOOSE, h * 2) : toward(like(LOOSE), OPEN, h * 2 - 1), 1 - Math.exp(-dt * 16)); fingers.hold(S.now);
    });
  }

  /** What the face shows: the needs, a yawn, and a blink every few seconds (slow and heavy when you're spent). */
  private show(dt: number, now: number, st: PersonState, abed: boolean) {
    const n = st.needs, B = this.body.skin, F = this.face, S = this.skin;
    if (!n) { pull(this.body, {}); return; }
    const heavy = 1 + n.tired * 1.4, u = (now - this.lids.at) / (150 * heavy); if (now > this.lids.next) this.lids = { at: now, next: now + (2200 + Math.random() * 3600) / (1 + n.tired * 0.5) };
    const want = mixed(FACE, n, { yawn: this.yawn }), k = 1 - Math.exp(-dt * 5), slow = 1 - Math.exp(-dt * 1.5), shut = abed ? 1 : u >= 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
    if (abed) for (const q of ['jawOpen', 'tongueOut', 'squint', 'grit', 'lookDown']) want[q] = 0;
    want.thin = (st.look?.thin ?? 0) / 2; // as the weight goes, the same as everywhere else
    for (const [q, v] of Object.entries(want)) F[q] = (F[q] ?? v) + (v - (F[q] ?? v)) * k;
    pull(this.body, { ...F, lidL: Math.max(F.lidL, shut), lidR: Math.max(F.lidR, shut) });
    for (const [q, v] of Object.entries(mixed(SKIN, n))) S[q] = (S[q] ?? v) + (v - (S[q] ?? v)) * slow;
    B.a.value.set(S.tired, S.flush, S.dry); B.b.value.set(S.hollow, S.blue, S.bead); B.pale.value = S.pale; B.green.value = S.green; B.red.value = S.redeye; B.rag.value = n.bandage;
  }

  /**
   * The shade under this one: a soft pool under the body, and a darker one under each foot while it's down (#168), shorter and further forward as the heel comes up and it stands on its ball. Then what else
   * is on the ground: a knee, the seat, the pack that's been set down and the wood beside you. What's a hand's breadth up has none.
   */
  *footing(): Iterable<Patch> {
    const R = this.root.position, turn = this.root.rotation.y, shod = !!this.shoes?.pair[0].group.visible, c = Math.cos(turn), s = Math.sin(turn), P = this.p, A = this.burden;
    const on = (x: number, z: number, long: number, wide: number, dark: number, up: number, way = 0): Patch => ({ x: R.x + x * c + z * s, z: R.z - x * s + z * c, long, wide, turn: turn + way, dark, up });
    yield { x: R.x, z: R.z, long: 0.62, wide: 0.55, turn, dark: 0.34 };
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], a = this.toes[i], k = shod ? 0 : smooth(this.heel[i] / 0.5), to = 0.13 * k; yield on(f.x - Math.sin(a) * to, f.z - Math.cos(a) * to, shod ? 0.7 : 0.27 - 0.12 * k, shod ? 0.24 : 0.17 - 0.02 * k, shod ? 0.4 : 0.62, this.off[i] * 2, a);
      const knee = P[LIMB[i].bones[4]]; if (this.near[i] < 0.2) yield on(knee.x, knee.z + 0.02, 0.17, 0.15, 0.66, Math.max(0, this.near[i] - 0.09) * 5);
    }
    if (this.near[2] < 0.35) yield on(P[BONE.pelvis].x, P[BONE.pelvis].z + 0.05, 0.27, 0.32, 0.66, Math.max(0, this.near[2] - 0.2) * 3.5);
    if (this.j.off > 0.5) yield on(SETDOWN[0], SETDOWN[1], 0.24, 0.27, 0.6, (1 - this.j.off) * 1.1);
    if (A.logs && A.laid > 0.5) yield on(-0.78, 0.28, 0.72, 0.26, 0.6, (1 - A.laid) * 1.1, 0.2);
  }
  /** Each shin that lies along the ground, as you're down on that knee: from before the knee back to the toes, where it is and how low its underside (metres, in the world). */
  *kneeling(): Iterable<{ x: number; y: number; z: number }[]> {
    const R = this.root.position, c = Math.cos(this.root.rotation.y), s = Math.sin(this.root.rotation.y), P = this.p, on = (x: number, y: number, z: number, thick: number) => ({ x: R.x + x * c + z * s, y: R.y + y - thick, z: R.z - x * s + z * c });
    for (let i = 0; i < 2; i++) if (this.near[i] < 0.16) {
      const B = LIMB[i].bones, k = P[B[4]], a = P[B[5]], t = _a.copy(LIMB[i].toBall).applyQuaternion(this.q[B[5]]).add(a), dx = a.x - k.x, dz = a.z - k.z, l = Math.hypot(dx, dz); if (l < 0.25) continue;
      // (The leg rolls its own weight in all the way along, so the ankle has as good as no gap under it; past the toes it ends.)
      const low = Math.min(k.y - 0.055, t.y - 0.05), y = (v: number) => Math.min(v, low + 0.035), x = dx / l, z = dz / l, toe = LIMB[i].ankle + LIMB[i].toBall.y + 0.01;
      yield [on(k.x - x * 0.07, k.y, k.z - z * 0.07, 0.045), on(k.x, k.y, k.z, 0.072), on(k.x + dx * 0.5, y(mix(k.y, a.y, 0.5) - 0.066), k.z + dz * 0.5, 0), on(t.x - x * 0.03, t.y, t.z - z * 0.03, toe), on(t.x + x * 0.05, t.y, t.z + z * 0.05, toe - 0.02), on(t.x + x * 0.12, t.y, t.z + z * 0.12, toe - 0.09)];
    }
  }
  /** How far the pack has slipped on its straps, as your back has it (metres). */
  private slid = new V3();
  /** How high the knees and the hips are over the ground just there. */
  private near = [9, 9, 9];

  /** The height of the ground as the hips have it while you go about, how quickly that's changing, and how much lower they are for a leg that's too short, and how quickly that is. */
  private ride = { y: 0, v: 0, sag: 0, down: 0 };
  /** The body goes after its hands: how far the shoulders have come over because what's wanted was out of arm's reach, and how far they'd have to (metres). */
  private give = new V3(); private wanting = new V3(); private close = new V3(); private room = 1;
  /** And it makes way for them: hands that work close in to you, and the arms they're on, would be in your coat where it leans over them. So far back it goes (as it'd be without having gone anywhere yet), but no further than lets both hands stay where they are. */
  private crowd(wrist: THREE.Vector3, elbow: THREE.Vector3, gone: THREE.Vector3, chest: THREE.Quaternion, w: number) {
    const low = this.p[BONE.pelvis], axis = _cr0.copy(this.p[BONE.chest]).sub(low), tall = axis.length() + 0.16, side = _cr1.set(1, 0, 0).applyQuaternion(chest), fore = _cr2.crossVectors(axis.normalize(), side).normalize(); let most = 0;
    for (const t of [0, 0.3, 0.6]) {
      const q = _cr3.copy(wrist).lerp(elbow, t).sub(low), h = q.dot(axis) / tall; if (h < 0.1 || h > 1.15) continue;
      q.add(gone); const x = q.dot(side) / (COATED.ribs - 0.01), ahead = q.dot(fore); if (Math.abs(x) >= 1 || ahead < -0.1) continue;
      most = Math.max(most, (0.19 * Math.sqrt(1 - x * x) - ahead) * smooth((h - 0.1) / 0.12) * smooth((1.15 - h) / 0.15) * smooth((ahead + 0.1) / 0.08));
    }
    if (most * w > this.close.length()) this.close.copy(_cr2.setY(0).normalize()).multiplyScalar(-most * w);
  }
  /** Puts every joint where the pose asks: hips, then feet and legs, back and head, and last the arms. */
  private solve(dt: number, now: number, st: PersonState, tool: ToolKind | null, held: [number, number] | null, g: { v: number; run: number; limp: number; ph: number; busy: boolean; abed: boolean; walked: boolean }) {
    const J = this.j, P = this.p, Q = this.q, go = this.go, { v, run, limp, busy, abed, walked } = g, B = BONE;
    const sy = Math.sin(this.root.rotation.y), cy = Math.cos(this.root.rotation.y), shod = !!st.shoes && !abed, sole = shod ? 0.02 : 0, land = (x: number, z: number) => (st.ground && !abed ? clamp(st.ground(x * cy + z * sy, z * cy - x * sy), -0.45, 0.45) : 0) + sole;
    // Feet: planted, swinging, or at rest where the pose has them.
    const pace = st.motion?.cadence ?? 1;
    let low = 0;
    const F = this.stand(dt, st, shod, abed);
    LIMB.forEach((l, i) => {
      const p = ((g.ph - Math.PI / 2 - i * Math.PI) / (Math.PI * 2) % 1 + 1) % 1, f = footAt(p, v, st.deep ?? 0, pace, st.laden ?? 0), bad = limp && !i ? 0.7 : 1, me = F[i];
      const ry = i ? J.fyR : J.fyL, rp = i ? J.fpR : J.fpL;
      if (walked) {
        const w = this.walker.feet[i], dx = w.x - this.root.position.x, dz = w.z - this.root.position.z, x = dx * cy - dz * sy, z = dx * sy + dz * cy, h = land(x, z);
        this.feet[i].set(x, h + w.y, z); this.off[i] = w.y; this.heel[i] = w.heel; this.toes[i] = turnBetween(this.root.rotation.y, w.a); low = i ? Math.min(low, h) : h;
        me.x = w.x; me.z = w.z; me.a = w.a; me.y = w.y; me.heel = w.heel; return;
      }
      if (st.stride === null) { // standing where it was put, or on its way to somewhere better
        const h = land(me.lx, me.lz); this.heel[i] = rp + me.heel + clamp((me.lz - 0.2) * 1.8, 0, 0.7) * (busy ? 0 : 1); // (a foot left behind is up on its toes)
         this.off[i] = ry + me.y; this.feet[i].set(me.lx, h + this.off[i], me.lz); this.toes[i] = me.la; low = i ? Math.min(low, h) : h; return;
      }
      // Setting off, the foot is lifted across to its new place, not dragged.
      const hop = Math.sin(Math.PI * clamp(go)) * 0.05 * (i ? 1 : 0.4);
      const x = mix(me.lx, l.sign * (shod ? mix(0.125, 0.115, run) : mix(0.07, 0.04, run)), go), z = mix(me.lz, f.z * bad, go), h = land(x, z), heel = mix(rp, f.heel * bad, go);
      this.heel[i] = heel; this.toes[i] = mix(me.la, -0.06 * l.sign, go);
      this.feet[i].set(x, h + mix(ry, f.y * bad, go) + hop, z); this.off[i] = mix(ry, f.y * bad, go) + hop;
      low = i ? Math.min(low, h) : h;
      // Where it is, should you stop now.
      me.x = this.root.position.x + x * cy + z * sy; me.z = this.root.position.z + z * cy - x * sy; me.a = this.root.rotation.y + this.toes[i]; me.y = this.off[i]; me.heel = heel;
    });
    // Hips: never further from a foot that bears you than the leg is long.
    // (Down on a knee or sitting, it's the ground under them that bears you.)
    if (busy) low = mix(low, land(J.px, J.pz), smooth((0.72 - J.py) / 0.2));
    // Going over rough ground they ride over it, and come down for a low foot, or a leg too short for where it's been put, without a jerk.
    const floor = this.ride, e = Math.exp(-dt * 16); if (walked) { const o = floor.y - low, j = floor.v + 16 * o; floor.y = low + (o + j * dt) * e; floor.v = (floor.v - j * 16 * dt) * e; } else { floor.y = low + (floor.y - low) * e; floor.v = 0; } if (!walked && Math.abs(floor.y - low) < 0.002 || abed) floor.y = low; low = clamp(floor.y, low - 0.25, low + 0.25);
    const over = this.give; over.lerp(busy && !abed ? this.wanting : _t.set(0, 0, 0), 1 - Math.exp(-dt * 14)); this.wanting.set(0, 0, 0);
    const hips = P[B.pelvis].set(J.px + over.x, J.py - (st.deep ?? 0) * 0.02 * go + Math.max(-0.3, low) + over.y, J.pz + over.z * 0.6);
    // Turning where you stand, the hips are between the feet and the shoulders.
    const behind = [0, 1].map((i) => (1 - go) * clamp(this.toes[i] + (i ? J.faR : J.faL) * LIMB[i].sign, -0.8, 0.8));
    Q[B.pelvis].setFromEuler(_e.set(-J.ppitch - J.lean * 0.3, J.pyaw + clamp((behind[0] + behind[1]) * 0.25, -0.35, 0.35), J.proll - this.bank * 0.7, 'YXZ'));
    const target = LIMB.map((l, i) => {
      // The ankle over the ball of the foot, which stays down as the heel comes up.
      const out = this.toes[i], F = this.feet[i], tip = this.lay(F.x, F.z, land, 1 - smooth((F.y - land(F.x, F.z) - 0.02) / 0.16)), q = tip.clone().multiply(new Q4().setFromEuler(_e.set(-this.heel[i], out, 0, 'YXZ'))), flat = _a.copy(l.toBall).applyAxisAngle(UP, out).applyQuaternion(tip);
      const ankle = _t.set(0, l.ankle, 0).applyQuaternion(tip).add(F).clone();
      if (this.heel[i] > 0) ankle.add(flat).sub(_b.copy(l.toBall).applyQuaternion(q)); else if (this.heel[i] < 0) { // rocked back on the heel; in a stride, hardly
        const was = _g.copy(ankle).setY(ankle.y - this.heel[i] * 0.035), back = _b.set(0, -l.ankle, 0.05);
        ankle.add(_dn.copy(back).applyAxisAngle(UP, out).applyQuaternion(tip)).sub(_dn.copy(back).applyQuaternion(q)).lerp(was, go);
      }
      Q[l.bones[5]].copy(q); Q[l.bones[6]].copy(tip).multiply(_q.setFromEuler(_e.set(-Math.max(-0.1, this.heel[i] * (F.y - land(F.x, F.z) < 0.03 ? 0.12 : 0.75)), out, 0, 'YXZ')));
      if (shod) this.strapOn(i, _b.copy(l.toBall).applyQuaternion(q).add(ankle), l.toBall.y + l.ankle, out, (x, z) => land(x, z) - sole);
      return ankle;
    });
    if (this.shoes) for (const s of this.shoes.pair) s.group.visible = shod;
    let sag = 0; for (let n = 0; n < 2; n++) LIMB.forEach((l, i) => {
      const hip = _a.copy(l.hip).applyQuaternion(Q[B.pelvis]).add(hips), d = _b.copy(target[i]).sub(hip), far = (l.thigh + l.shin) * 0.998, flatLen = Math.hypot(d.x, d.z);
      // A foot in the air may trail out of reach; as it comes down, or has just left, the hips give. (They only ever come down for it: lying with your legs out straight, you'd float.)
      if (d.length() > far) { const by = Math.max(0, -d.y - Math.sqrt(Math.max(0.05, far * far - flatLen * flatLen))) * (walked ? (this.walker.feet[i].held ? 1 : 0) : 1 - smooth(this.off[i] / 0.09)); hips.y -= by; sag += by; }
    });
    if (walked) { hips.y += sag; const to = Math.min(0.3, sag), q = Math.exp(-dt * 34), o = floor.sag - to, j = floor.down + 34 * o; floor.sag = to + (o + j * dt) * q; floor.down = (floor.down - j * 34 * dt) * q; hips.y -= floor.sag; } else floor.sag = floor.down = 0;
    // (Twice over at work, if need be: a knee that would go into the ground bears you up.)
    for (let n = 0, sunk = 0; n < 2 && (!n || sunk > 0.002); n++) { hips.y += sunk; sunk = 0; LIMB.forEach((l, i) => {
      const hip = P[l.bones[3]].copy(l.hip).applyQuaternion(Q[B.pelvis]).add(hips), out = mix(i ? J.kR : J.kL, 0.05, go) * l.sign;
      const low2 = clamp((0.62 - hips.y) * 4) * (this.heel[i] > 0.8 ? 1 : 0), kneeAt = this.bend(hip, target[i], l.thigh, l.shin, _pole.set(out, (i ? J.uR : J.uL) - low2 * 0.9, -(i ? J.vR : J.vL)).applyAxisAngle(UP, behind[i] * 0.75), P[l.bones[4]]);
      Q[l.bones[3]].copy(turnTo(_a.copy(kneeAt).sub(hip), _hinge, l.qThigh)); Q[l.bones[4]].copy(turnTo(_a.copy(P[l.bones[5]].copy(this.end)).sub(kneeAt), _hinge, l.qShin)); this.near[i] = kneeAt.y - land(kneeAt.x, kneeAt.z);
      if (busy && !abed) sunk = Math.max(sunk, land(kneeAt.x, kneeAt.z) + 0.03 - kneeAt.y);
    }); }
    this.near[2] = hips.y - land(hips.x, hips.z);
    // Back: the lean and twist shared out up the spine; the pack rides on it a beat behind.
    const lean = J.lean - over.z * 0.8, tw = J.twist, spine = Q[B.spine].setFromEuler(_e.set(-lean * mix(0.62, 1, smooth((-lean - 0.9) / 0.5)), mix(J.pyaw, tw, 0.5), J.roll * 0.5 - this.bank * 0.85, 'YXZ')), shake = this.shiver(now, st);
    const chest = Q[B.chest].setFromEuler(_e.set(-lean + shake * 0.012 + this.chest * 0.014, tw + shake * 0.03, J.roll - this.bank + shake * 0.014, 'YXZ'));
    this.joint('spine', hips, Q[B.pelvis]); this.joint('chest', P[B.spine], spine); this.joint('neck', P[B.chest], chest);
    // The head keeps level and looks where you're going, whatever the shoulders do.
    const head = Q[B.head].setFromEuler(_e.set(-J.nod - lean * 0.22, J.turn + tw * 0.15 + shake * 0.02, J.roll * 0.25 + J.tilt - this.bank * 0.35, 'YXZ'));
    Q[B.neck].copy(chest).slerp(head, 0.5); this.joint('head', P[B.neck], Q[B.neck]);
    const W = this.load, kk = 190, dd = 15, h = Math.min(dt, 0.033), drive = hips.y;
    W.v += ((drive - W.y) * kk - W.v * dd) * h; W.y += W.v * h; W.vx += ((tw - W.x) * kk - W.vx * dd) * h; W.x += W.vx * h;
    if (Math.abs(drive - W.y) > 0.3) { W.y = drive; W.v = 0; }
    Q[B.pack].copy(chest).multiply(_q.setFromEuler(_e.set(clamp((drive - W.y) * 1.6, -0.09, 0.09), 0, clamp((W.x - tw) * 0.5, -0.07, 0.07)))); this.joint('pack', P[B.chest], chest);
    P[B.pack].y += clamp((W.y - drive) * 0.35, -0.018, 0.018);
    // It hangs on its straps, so it slips toward whichever side is lower, its foot first, and up toward your neck as you bend right over.
    const g_ = _b.set(0, -1, 0).applyQuaternion(_q.copy(chest).invert()); this.slid.set(g_.x * 0.05, (1 + g_.y) * 0.02, 0); P[B.pack].add(_a.copy(this.slid).applyQuaternion(chest)); Q[B.pack].multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), g_.x * 0.3));
    const off = clamp(J.off); if (off > 0.001) {
      // Off by the right shoulder strap, round by your side, and stood on the ground there; the right hand has it by the top all the way.
      const k = smooth(off), swing = Math.sin(Math.PI * k), [x, z] = SETDOWN; _b.set(x, 0.41 + (abed && st.ground ? clamp(st.ground(x * cy + z * sy, z * cy - x * sy), -0.45, 0.45) : land(x, z)), z); const by = _a.copy(P[B.pack]).lerp(_b, k); by.x += swing * 0.2; by.y += swing * 0.12; P[B.pack].copy(by);
      Q[B.pack].slerp(_q.setFromEuler(_e.set(-0.1, 0.5, 0.04, 'YXZ')), k);
    }
    // Tool, then arms: free ones swing from the shoulder, held ones reach for their grip.
    const dir = _d.set(J.tu, J.tv, J.tw).normalize(), T = tool && this.tools.get(tool);
    this.props?.show(st.work?.tool ?? null, J, st.work?.strokes ?? 0, st.work?.thick ?? 1);
    // Logs on the shoulder lie level, or a little nose up, whatever the back does under them; the hand goes with them.
    const A = this.burden, logs = A.logs, hold = _hd.copy(HOLDS), fore = _fo.copy(FORE);
    if (logs) { logs.quaternion.copy(chest).invert().multiply(_q.setFromEuler(_e.set(0.05 - lean * 0.12, tw, J.roll * 0.4, 'YXZ'))); logs.position.copy(RESTS).sub(_a.copy(RESTS).applyQuaternion(logs.quaternion)); if (A.laid > 0) lay(logs, P[B.chest], chest, A.laid, (x, z) => land(x, z) - sole); hold.applyQuaternion(logs.quaternion).add(logs.position).applyQuaternion(chest).add(P[B.chest]); fore.applyQuaternion(logs.quaternion).add(logs.position).applyQuaternion(chest).add(P[B.chest]); }
    // Both hands go down with it, and both bring it up.
    const both = !logs || !A.laid || st.stride !== null ? 0 : A.down ? 1 - smooth((A.laid - 0.3) / 0.35) : smooth(A.laid / 0.3) * smooth(A.stoop / 0.2);
    // Where each hand is to be. As it takes hold of something, or lets it go, it's carried there from where it is; and a tool comes in the hand that has it.
    // What's low down is on the ground there, if that's higher or lower than under you.
    const rise = (q: THREE.Vector3) => (q.y > 0.85 || abed ? 0 : this.surface(st, q.x * cy + q.z * sy, q.z * cy - q.x * sy) * (1 - smooth((q.y - 0.25) / 0.6)));
    const lift = busy && T ? rise(_b.set(J.tx, J.ty, J.tz)) : 0; // (a tool goes up or down as one with the hands on it)
    const carry = _c.set(0, 0, 0), easy = 1 - Math.exp(-dt * 18), die = Math.exp(-dt * 13), want = [1, 0].map((i) => {
      const s = LIMB[i].sign, on = !!held && !Number.isNaN(held[i]), S = this.slide[i], F = this.fists[i]; this.grip[i] += ((on ? 1 : 0) - this.grip[i]) * easy;
      const tug = i ? smooth(off * 4) * smooth((1 - off) * 4) : 0, wood = i && (on || tug) ? 0 : both, w = clamp(Math.max(this.grip[i], i ? J.gR : J.gL, tug, wood)), G = this.goal[i], ax = this.lies[i];
      if (on) { G.set(J.tx, J.ty, J.tz).addScaledVector(dir, -(held![i])).add(carry); ax.copy(dir); } else {
        if (i) { G.set(J.rx, J.ry, J.rz); ax.set(J.ru, J.rv, J.rw).normalize(); } else { G.set(J.lx, J.ly, J.lz); ax.set(J.lu, J.lv, J.lw).normalize(); }
        const along = i ? J.cR : J.cL; if (along > 0.002) { if (logs && !i && !A.down) G.lerp(hold, along); else G.lerp(_b.copy(G).sub(at('chest')).applyQuaternion(chest).add(P[B.chest]), along); ax.lerp(_b.copy(ax).applyQuaternion(chest), along).normalize(); }
      }
      if (wood) { G.lerp(i ? fore : hold, wood); ax.lerp(_b.set(-s, 0.1, 0.35).applyQuaternion(chest), wood).normalize(); }
      const mode = w < 0.02 ? '' : on ? tool! : 'hand', by = on ? held![i] : 0; if (mode !== S.on || Math.abs(by - S.by) > 0.03) { S.along = mode === S.on; if (mode) { S.at.copy(F.at).sub(this.core[i]).sub(G); S.ax.copy(F.ax).sub(ax); if (S.at.length() > 1.2) S.at.setScalar(0); } S.on = mode; } else { S.at.multiplyScalar(die); S.ax.multiplyScalar(die); }
      S.by = by; if (busy) G.y += on ? lift : rise(G) * (1 - wood);
      if (tug) { _g.copy(G); G.lerp(_b.set(0.05, 0.1, -0.02).applyQuaternion(Q[B.pack]).add(P[B.pack]), tug); ax.lerp(_b.set(-1, 0, 0).applyQuaternion(Q[B.pack]), tug).normalize(); _g.subVectors(G, _g); } else _g.set(0, 0, 0);
      G.add(S.at); ax.add(S.ax).normalize(); if (on && (i || !held || Number.isNaN(held[1]))) { if (!S.along) carry.copy(S.at); carry.add(_g); }
      return { w, s };
    });
    if (T) { T.position.set(J.tx, J.ty, J.tz).add(carry); T.position.y += lift; _x.copy(dir).negate(); _y.set(-J.bu, -J.bv, -J.bw).addScaledVector(_x, -_y.dot(_x)).normalize(); _z.crossVectors(_y, _x); T.quaternion.setFromRotationMatrix(_m.makeBasis(_z, _y, _x)); }
    for (const i of [0, 1]) if (T && held && !Number.isNaN(held[i])) { const at = HANDLES[tool!]; (at ? this.core[i].copy(at.at) : this.core[i].set(...this.middleOf(T, held[i]), 0)).applyQuaternion(T.quaternion).multiplyScalar(this.grip[i]); if (at) this.lies[i].lerp(_a.copy(at.along).applyQuaternion(T.quaternion), this.grip[i]).normalize(); } else this.core[i].multiplyScalar(die);
    LIMB.forEach((l, i) => {
      const [bu, bf, bh] = l.bones, bt = i, sh = P[bu].copy(l.shoulder).setY(l.shoulder.y + this.chest * 0.011).applyQuaternion(chest).add(P[B.chest]), { w, s } = want[1 - i];
      const S0 = i ? J.sR : J.sL, O = i ? J.oR : J.oL, E = i ? J.eR : J.eL, I = i ? J.iR : J.iL;
      const el = Math.max(0.06, E), fro = S0 + lean * 0.75 * (1 - go) + shake * 0.04 * s, free = _q.copy(chest).multiply(_q2.setFromEuler(_e.set(fro, I * s, aside(l, fro, I, O, el) * s, 'ZXY'))), hinge = _hinge.set(1, 0, 0).applyQuaternion(free);
      const u = _a.set(0, -1, 0).applyQuaternion(free), f = _b.set(0, -Math.cos(el), -Math.sin(el)).applyQuaternion(free);
      Q[bu].copy(turnTo(u, hinge, l.qUpper)); Q[bf].copy(turnTo(f, hinge, l.qFore)); Q[bh].copy(Q[bf]);
      if (w > 0.002) {
        // The fist closes round the handle whichever way the forearm comes to it.
        const G = _g.copy(this.goal[i]).add(this.core[i]), ax = _ax.copy(this.lies[i]), from = _a.copy(G).sub(sh), down = _dn.copy(from).addScaledVector(ax, -from.dot(ax)).normalize(), pole = _pole.set(s * 0.5, -1, 0.3).applyQuaternion(chest), out = (i ? J.wR : J.wL) * s; if (out) pole.applyAxisAngle(_b.copy(from).normalize(), out); _aim.copy(pole);
        let palm = _pm.crossVectors(down, ax).multiplyScalar(-s);
        const wrist = _w.copy(G).addScaledVector(down, -GRIP.down).addScaledVector(palm, -GRIP.palm), elbow = this.bend(sh, wrist, l.upper, l.fore, pole, _el);
        // Once more, with the fist following the forearm it turned out to have.
        down.copy(this.end).sub(elbow); down.addScaledVector(ax, -down.dot(ax)).normalize(); palm = _pm.crossVectors(down, ax).multiplyScalar(-s);
        wrist.copy(G).addScaledVector(down, -GRIP.down).addScaledVector(palm, -GRIP.palm); this.bend(sh, wrist, l.upper, l.fore, pole, elbow);
        if (busy) { const far = _a.copy(wrist).sub(sh).add(over), l0 = far.length(); const all = (l.upper + l.fore) * 0.985; this.wanting.addScaledVector(far, w * clamp(l0 - all, 0, 0.2) / l0).clampLength(0, 0.2); this.room = Math.min(this.room, mix(1, all - 0.01 - l0, smooth(w * 2))); }
        if (busy && !abed) this.crowd(wrist, elbow, over, chest, w);
        // That's how what's in it lies. The arm itself comes to it as an arm can (wrists.ts), and half of a fist's turn is in the forearm.
        const H = this.wrists[i], full = this.grip[i] > 0.5 || this.filled[i] || this.took[i] > 0; HELD[bt].copy(Q[bh]).slerp(turnTo(down, ax, l.qHand), w);
        H.solve(sh, G, ax, _pole.copy(_aim), { at: P[B.chest], turn: chest }, full, w < 0.05 ? 0 : dt, this.filled[i] ? down : null);
        const qu = turnTo(_a.copy(H.elbow).sub(sh), H.hinge, l.qUpper).clone(), fa = _b.copy(H.wrist).sub(H.elbow).normalize(), qf = turnTo(fa, H.hinge, l.qFore).clone().premultiply(_q3.setFromAxisAngle(fa, H.turned * 0.5)), qh = turnTo(H.points, H.thumb, l.qHand);
        Q[bu].slerp(qu, w); Q[bf].slerp(qf, w); Q[bh].slerp(qh, w);
      } else { this.wrists[i].rest(); HELD[bt].copy(Q[bh]); }
      const F = this.fists[i], K = this.fits[i]; F.wrist.copy(l.toElbow).applyQuaternion(Q[bu]).add(_b.copy(l.toWrist).applyQuaternion(Q[bf])).add(sh); F.at.copy(F.wrist).add(_b.copy(HAND[i].down).multiplyScalar(K.down).addScaledVector(HAND[i].palm, K.palm).applyQuaternion(Q[bh])); F.hand.copy(Q[bh]); F.turn.copy(HELD[bt]).multiply(l.own); F.ax.set(0, 0, -1).applyQuaternion(F.turn);
    });
    if (this.room > 0) this.wanting.add(this.close.clampLength(0, Math.min(0.2, this.room))); this.close.set(0, 0, 0); this.room = 1;
    // From where everything is to how each joint sits on the one before.
    const bones = this.body.bones;
    BONES.forEach((b, i) => {
      if (b.parent < 0) { bones[i].position.copy(P[i]); bones[i].quaternion.copy(Q[i]); } else bones[i].quaternion.copy(_q.copy(Q[b.parent]).invert()).multiply(Q[i]);
      if (i === B.upperL || i === B.upperR) bones[i].position.y = b.at.y - BONES[b.parent].at.y + this.chest * 0.011; // shoulders up and down with the breath
      if (i === B.pack && J.off > 0.001) bones[i].position.copy(P[i]).sub(P[b.parent]).applyQuaternion(_q.copy(Q[b.parent]).invert()); else if (i === B.pack) bones[i].position.copy(b.at).sub(BONES[b.parent].at).setY( b.at.y - BONES[b.parent].at.y + clamp((W.y - drive) * 0.35, -0.018, 0.018)).add(this.slid);
    });
    wearBody(this.body, this.kind); crease(this.body.bones, this.body.folds); this.body.skirt?.update(dt, P, Q, this.root, { air: st.air, open: st.open, wet: this.body.wear.wet.value, ground: st.ground, abed });
  }

  /** How a foot lies on the ground under it, `k` of the way down to it. */
  private lay(x: number, z: number, land: (x: number, z: number) => number, k: number): THREE.Quaternion {
    const h = land(x, z), n = _t.set((h - land(x + 0.08, z)) / 0.08 * k, 1, (h - land(x, z + 0.08)) / 0.08 * k); n.x = clamp(n.x, -0.6, 0.6); n.z = clamp(n.z, -0.6, 0.6);
    return new Q4().setFromUnitVectors(UP, n.normalize());
  }

  /**
   * The feet when you aren't going anywhere: each stays where it was put, over the map, while the body moves and turns above it. When that's too
   * far from where the stance wants it, it's lifted across, one foot at a time.
   */
  private stand(dt: number, st: PersonState, shod: boolean, abed: boolean): Foot[] {
    const J = this.j, R = this.root.position, yaw = this.root.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw), lead = yaw + clamp(this.spin * 0.13, -0.6, 0.6), ls = Math.sin(lead), lc = Math.cos(lead);
    const want = LIMB.map((l, i) => { const x = (i ? J.fxR : J.fxL) + (shod ? l.sign * 0.03 : 0), z = i ? J.fzR : J.fzL; return { x: R.x + x * lc + z * ls, z: R.z + z * lc - x * ls, a: lead - (i ? J.faR : J.faL) * l.sign }; });
    const fresh = !this.stood; this.stood ??= want.map((w, i) => ({ ...w, lx: i ? J.fxR : J.fxL, lz: i ? J.fzR : J.fzL, la: w.a - yaw, y: 0, heel: 0, wait: 0, u: -1, secs: 0.3, sx: 0, sz: 0, sa: 0, sy: 0 }));
    const F = this.stood, dx = R.x - this.at.x, dz = R.z - this.at.z; this.at.copy(R);
    if (st.stride !== null) { for (const f of F) f.u = -1; return F; }
    if (!fresh && Math.hypot(dx, dz) > dt * 1 + 1e-6) for (const f of F) { f.x += dx; f.z += dz; f.sx += dx; f.sz += dz; } // carried, or put somewhere else
    // A foot goes round the other, and not down where that one still is; unless they're meant to be so near.
    const clear = (f: { x: number; z: number; a: number }, i: number, by: { x: number; z: number; a: number }) => keepOff(f.x, f.z, f.a, by, yaw, i ? 1 : -1), near = Math.abs(clear(want[0], 0, want[1])) > 0.01, shut = F.map((_, i) => !near && Math.abs(clear(want[i], i, F[1 - i])) > 0.03);
    const off = F.map((f, i) => ({ d: Math.hypot(f.x - want[i].x, f.z - want[i].z), a: turnBetween(f.a, want[i].a) })), score = off.map((o, i) => o.d + Math.abs(o.a) * 0.22 + (o.a * LIMB[i].sign < -0.05 ? 0.03 : 0) - (shut[i] ? 1 : 0)); // (the one goes first that has room to come down)
    F.forEach((f, i) => {
      if (off[i].d > 1.2 || abed && !st.act) { Object.assign(f, want[i], { u: -1, y: 0 }); return; }
      f.wait = off[i].d > 0.02 || Math.abs(off[i].a) > 0.1 ? f.wait + dt : 0;
      const other = F[1 - i], due = off[i].d > 0.07 || Math.abs(off[i].a) > 0.42 || f.wait > 0.45;
      if (f.u < 0 && (f.y > 0.012 || due && other.u < 0 && other.y <= 0.012 && (score[i] >= score[1 - i] || other.wait === 0))) Object.assign(f, { u: 0, sx: f.x, sz: f.z, sa: f.a, sy: f.y, wait: 0, secs: clamp(0.36 - off[i].d * 0.25 - Math.abs(this.spin) * 0.05, 0.17, 0.36) });
      if (f.u >= 0) {
        f.u = Math.min(1, f.u + dt / f.secs); const k = smooth((f.u - 0.2) / 0.72), w = want[i], far = Math.hypot(w.x - f.sx, w.z - f.sz);
        f.x = mix(f.sx, w.x, k); f.z = mix(f.sz, w.z, k); f.a = f.sa + turnBetween(f.sa, w.a) * k; if (!near) { const by = clear(f, i, other) * (shut[i] ? 1 : Math.sin(Math.PI * f.u)); f.x += by * c; f.z -= by * s; } f.y = f.sy * (1 - k) + Math.sin(Math.PI * f.u) ** 1.35 * (0.02 + 0.1 * Math.min(0.4, far) + 0.03 * Math.min(1, Math.abs(turnBetween(f.sa, w.a)))); f.heel += (Math.sin(Math.PI * Math.min(1, f.u * 1.5)) * (0.06 + Math.min(0.4, far)) - f.heel) * Math.min(1, dt * 16);
        if (f.u >= 1) { f.u = -1; f.y = 0; this.walker.land(i, f.x, f.z, f.a, 0, (i ? J.fpR : J.fpL) > 0.6); }
      } else { f.heel *= Math.exp(-dt * 16); const wrung = turnBetween(f.a, yaw); f.a += Math.sign(wrung) * Math.max(0, Math.abs(wrung) - 1.2); } // no further round than a leg goes
    });
    F.forEach((f) => { const x = f.x - R.x, z = f.z - R.z; f.lx = x * c - z * s; f.lz = x * s + z * c; f.la = turnBetween(yaw, f.a); });
    return F;
  }

  /** Puts a snowshoe under the ball of a foot, `high` over its sole: flat on the snow, or tail down behind it as it's lifted. */
  private strapOn(i: number, ball: THREE.Vector3, high: number, out: number, snow: (x: number, z: number) => number) {
    if (!this.shoes || !this.shoes.made && gearReady()) { this.unstrap(); this.shoes = { pair: snowshoes(this.kit), made: gearReady() }; for (const s of this.shoes.pair) { s.group.traverse((o) => { o.castShadow = o.receiveShadow = true; }); this.root.add(s.group); } }
    const g = this.shoes.pair[i].group, y = Math.max(ball.y - high - 0.008, snow(ball.x, ball.z) + 0.01), s = Math.sin(out), c = Math.cos(out);
    const tail = snow(ball.x + s * SHOE.tail, ball.z + c * SHOE.tail) + 0.01, tip = snow(ball.x - s * SHOE.tip, ball.z - c * SHOE.tip) + 0.01;
    g.position.set(ball.x, y, ball.z);
    g.rotation.set(Math.max(Math.min(0.42, Math.atan2(y - tail, SHOE.tail)), Math.atan2(tip - y, SHOE.tip)), out, 0, 'YXZ');
  }
  /** Gives a medic skin of another colour (before the first move, when it goes on). */
  tan(c: number) { this.body.tan = c; }
  private unstrap() { for (const s of this.shoes?.pair ?? []) { s.group.removeFromParent(); s.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); for (const m of s.mats) m.dispose(); } this.shoes = null; }

  /** A shiver's shake just now (standing in the cold), about -1..1. */
  private shiver(now: number, st: PersonState) { const k = st.stride === null ? st.motion?.shiver ?? 0 : 0; return k ? (Math.sin(now / 21) + 0.6 * Math.sin(now / 17)) * k * 1.4 : 0; }
  private joint(n: string, from: THREE.Vector3, q: THREE.Quaternion) { const b = BONES[BONE[n]]; this.p[BONE[n]].copy(b.at).sub(BONES[b.parent].at).applyQuaternion(q).add(from); }

  /** Two bones from a to b, bending toward `pole`: gives the joint between, sets `end` (as far as they reach) and the hinge. */
  private end = new V3();
  private bend(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const d = _t.copy(b).sub(a), len = clamp(d.length(), Math.abs(l1 - l2) + 0.04, (l1 + l2) * 0.9985); d.normalize();
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const c = (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), s = Math.sqrt(Math.max(0, 1 - c * c));
    this.end.copy(a).addScaledVector(d, len); _hinge.crossVectors(pole, d);
    return out.copy(a).addScaledVector(d, c * l1).addScaledVector(pole, s * l1);
  }

  private dress(dt: number, st: PersonState) {
    const w = this.body.wear, L = st.look;
    w.frost.value += ((st.rime ?? 0) - w.frost.value) * Math.min(1, dt * 0.04);
    if (L) { w.thin.value = L.thin; w.wet.value = L.wet ? 1 : 0; w.mitt.value = L.frost ? 1 : 0; }
    if (st.garb) dressIn(w.garb, st.garb, w.garb.uTuck.value + ((st.tuck ?? 0) - w.garb.uTuck.value) * Math.min(1, dt * 4)); w.garb.uOpen.value = st.open ?? 0;
    const K = w.garb.uKnee.value, snow = !!st.ground && U.snow.value > 0.45; K.set(caked(K.x, dt, snow && this.near[0] < 0.13, st.stride !== null, !st.ground), caked(K.y, dt, snow && this.near[1] < 0.13, st.stride !== null, !st.ground));
  }
  // ---- Things of your own hung on you (the quiver, #290): each goes where its joint goes, and is made anew when what it's made for (`key`) changes; an empty key takes it off.
  private slung = new Map<string, { key: string; o: THREE.Object3D }>();
  sling(name: string, key: string, joint: string, at: [number, number, number], turn: [number, number, number], make: (b: Build, mat: THREE.Material, made: THREE.Material | null) => Build): THREE.Object3D | null {
    const had = this.slung.get(name); if ((had?.key ?? '') === key) return had?.o ?? null;
    if (had) { had.o.removeFromParent(); dispose(had.o); this.slung.delete(name); } if (!key) return null;
    const o = make(new Build(), this.kit, this.made).group(true, true); o.position.set(...at); o.rotation.set(...turn, 'YXZ'); this.body.bones[BONE[joint]].add(o); this.slung.set(name, { key, o }); return o;
  }
  /** How far a tool, or a thing of an act's (`gather-riser#1`: the first of those), is out of its place and into your hands: 1 there, and less while the hand goes for it. And how far off your back the pack is, set down. */
  holds(what: string) { return this.inHand === what || this.things.get(what)?.visible ? 1 : this.wants === what ? this.fetch : 0; }
  get set() { return clamp(this.j.off); }
  /** Whether the left side of the pack is no place for anything long: there's wood on that shoulder, or a full bag tied on there. */
  get crowded() { return this.burden.up || this.burden.pack > 0.72; }
  dispose() {
    for (const { o } of this.slung.values()) { o.removeFromParent(); dispose(o); } this.slung.clear();
    this.unstrap(); this.lighten(); this.clear(); this.root.removeFromParent(); for (const m of this.body.mats) m.dispose(); this.body.skirt?.dispose(); this.body.mesh.skeleton.dispose(); this.stuffs.dispose(); this.kit.dispose(); this.made?.dispose(); // the shape itself is kept for the next one
    for (const o of [...this.tools.values(), ...(this.props ? [this.props.group] : [])]) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); });
  }
}

/** Where the right hand takes the logs, as they lie on the shoulder: near their front ends. */
const FORE = new V3(-0.2, 0.27, -0.52), _fo = new V3();
const UP = new V3(0, 1, 0), _aim = new V3(), HELD = [new Q4(), new Q4()], _e = new THREE.Euler(), _q = new Q4(), _q2 = new Q4(), _q3 = new Q4(), _a = new V3(), _b = new V3(), _d = new V3(), _g = new V3(), _ax = new V3(), _dn = new V3(), _pm = new V3(), _w = new V3(), _el = new V3(), _t = new V3(), _pole = new V3(), _hinge = new V3(), _hd = new V3(), _c = new V3();
/** The turn that lays a bone (whose sculpted axes are undone by `from`) along `dir`, bending on `hinge`. */
function turnTo(dir: THREE.Vector3, hinge: THREE.Vector3, from: THREE.Quaternion) { return _q3.setFromRotationMatrix(axes(dir, hinge)).multiply(from); }
