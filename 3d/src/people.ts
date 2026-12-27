/**
 * The survivor and the medics: one skinned figure (figure.ts), dressed two ways, that walks, runs, works, shivers
 * and carries its condition the way the 2D game's sprite does (../../src/game/body.ts, work-look.ts). Legs are
 * worked back from where the feet are planted, so they don't slide, and hands from the handle they hold.
 */
import * as THREE from 'three';
import type { BodyLook, BodyMotion } from '../../src/game/body';
import { POSE_FRAMES, type Pose } from '../../src/game/work-look';
import { BONE, BONES, GRIP, HAND, bowSaw, makeBody, pull, toolShape, wearBody, type Body } from './figure';
import type { Patch } from './contact';
import { SHOE, gearReady, held as heldOf, heldReady, snowshoes, tool as toolOf, toolMat, toolsReady } from './gear';
import { HOLDS, RESTS, lashed, packSize, shouldered, type Bearing } from './carry';
import { bodyAt, cadence, footAt, running } from './gait';
import { FACE, POSE, SKIN, mixed, shown, stance, type Need, type Needs } from './needs';
import { FireProps, firePose, fireTools, type FireTool } from './firepose';
import { Build, STEEL, clamp, dispose, mix, patch } from './kit';
import { dressIn, type Garb } from './worn';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;

export type ToolKind = 'axe' | 'hatchet' | 'saw' | 'knife' | 'chisel' | 'rod' | 'stick' | 'radio' | FireTool;
export interface PersonState {
  /** Stride phase in radians (a foot lands each half turn, at a quarter and three quarters), or null standing still. */
  stride: number | null;
  /** How fast you're going, metres a second. */
  speed: number;
  /** `thick`: a ferro rod beside a new one, 0..1. */
  work?: { pose: Pose; frameMs: number; ms: number; tool?: string; thick?: number } | null;
  look?: BodyLook; motion?: BodyMotion;
  /** What you need, for the face, the skin and how you stand; `calm` leaves out the fidgeting (less motion asked for). */
  needs?: Needs; calm?: boolean;
  radio?: boolean; lying?: boolean;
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
  garb?: Garb; tuck?: number;
  /** What you carry, and how far it bends you just now, eased (#293): the stride has to be told the same. */
  bears?: Bearing; laden?: number;
  /** A hand on what's inside your coat, or to a cracked tooth, 0..1 (#294). */
  clutch?: number; jaw?: number;
  /** Height of the ground (metres, from the figure's own foot) at a spot by it, over the map. */
  ground?: (dx: number, dz: number) => number;
}

/** Stride phase (radians) a second at a speed, under a load. */
export const strideRate = (v: number, load = 0) => cadence(v, load) * Math.PI;

/**
 * How the figure holds itself, metres and radians, in its own space (forward is -z). Everything here is eased from
 * one frame to the next, so one pose flows into another.
 */
const REST = {
  // Hips: where they are, and how they're turned.
  px: 0, py: 0.962, pz: 0, pyaw: 0, ppitch: 0, proll: 0,
  // Back and head: `lean` is forward, `twist` to the left, `nod` down.
  lean: 0.03, twist: 0, roll: 0, nod: 0, turn: 0,
  // Free arms: swung forward, out from the side, elbow bent, forearm turned in.
  sL: 0.06, oL: 0.13, eL: 0.3, iL: 0.25, sR: 0.06, oR: 0.13, eR: 0.3, iR: 0.25,
  // Held hands (1: at a place instead of swinging free): where, and which way the fist's hole runs.
  gL: 0, lx: -0.15, ly: 1.1, lz: -0.3, lu: 0, lv: 0, lw: -1, gR: 0, rx: 0.15, ry: 1.1, rz: -0.3, ru: 0, rv: 0, rw: -1,
  // Whether that place goes with the chest (1: a strap, a log on the shoulder), as it is standing straight, or with the ground you stand on.
  cL: 0, cR: 0,
  // A tool: a point on its handle, the way its head lies, the way its edge looks.
  tx: 0.1, ty: 1.05, tz: -0.35, tu: 0, tv: 0, tw: -1, bu: 0, bv: -1, bw: 0,
  // Feet when they aren't stepping: where the ankle is over the ground plan, how high, heel up, and turned out; and how far the knee falls out.
  fxL: -0.115, fyL: 0, fzL: -0.005, fpL: 0, faL: 0.12, kL: 0.12, fxR: 0.115, fyR: 0, fzR: -0.005, fpR: 0, faR: 0.12, kR: 0.12,
};
type Hold = typeof REST;
const KEYS = Object.keys(REST) as (keyof Hold)[];

/** A bone's own axes as sculpted: along it, and the hinge it bends on. */
const bind = (dir: THREE.Vector3, hinge: THREE.Vector3) => new Q4().setFromRotationMatrix(axes(dir, hinge)).invert();
const _m = new THREE.Matrix4(), _x = new V3(), _y = new V3(), _z = new V3();
function axes(dir: THREE.Vector3, hinge: THREE.Vector3) {
  _x.copy(dir).normalize(); _z.crossVectors(_x, hinge).normalize(); _y.crossVectors(_z, _x);
  return _m.makeBasis(_x, _y, _z);
}
const at = (n: string) => BONES[BONE[n]].at, SIDES = ['L', 'R'] as const;
const LIMB = SIDES.map((s, i) => {
  const sho = at('upper' + s), el = at('fore' + s), wr = at('hand' + s), hip = at('thigh' + s), knee = at('shin' + s), ank = at('foot' + s), ball = at('toe' + s);
  const u = el.clone().sub(sho), f = wr.clone().sub(el), hinge = u.clone().cross(f).normalize(), th = knee.clone().sub(hip), sh = ank.clone().sub(knee), side = new V3(-1, 0, 0);
  return {
    s, sign: i ? 1 : -1, shoulder: sho.clone().sub(at('chest')), upper: u.length(), fore: f.length(), qUpper: bind(u, hinge), qFore: bind(f, hinge), qHand: bind(HAND[i].down, HAND[i].fwd),
    hip: hip.clone().sub(at('pelvis')), thigh: th.length(), shin: sh.length(), qThigh: bind(th, side), qShin: bind(sh, side), toBall: ball.clone().sub(ank), ankle: ank.y,
    bones: ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'].map((n) => BONE[n + s]),
  };
});

const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
/** A tool's rise and fall over a beat, 0..1: it lands at `hit`, bites till `free`, and is lifted all the way round to the next blow. */
const heave = (u: number, hit: number, free: number) => { const fall = 0.12, w = (u - free + 1) % 1, up = 1 - free + hit - fall; return w < up ? smooth(w / up) : w < up + fall ? 1 - ((w - up) / fall) ** 2 : 0; };
/** Which feet a stance moves, so they're lifted there. */
const STEPS = Object.fromEntries(Object.entries(POSE).map(([n, p]) => [n, SIDES.map((s) => ['fx', 'fz'].some((k) => k + s in p))])) as Record<Need, [boolean, boolean]>;
/** A chance that's always the same for the same `n` and `k`, 0..1. */
const luck = (n: number, k: number) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** A foot standing somewhere (over the map, and which way it points), as it stands from the body, and the step it's taking: how far through (-1: none) and from where. */
interface Foot { x: number; z: number; a: number; lx: number; lz: number; la: number; y: number; heel: number; wait: number; u: number; secs: number; sx: number; sz: number; sa: number; sy: number }
const wave = (at: number, w: number, x: number) => Math.exp(-(((x - at) / w) ** 2));

let medics = 0;
export class Person {
  readonly root = new THREE.Group();
  /** Where the headlamp shines from, and where your breath comes out. */
  readonly lamp = new THREE.Object3D(); readonly mouth = new THREE.Object3D();
  private body: Body;
  private j: Hold = { ...REST };
  private q: THREE.Quaternion[] = BONES.map(() => new Q4());
  private p: THREE.Vector3[] = BONES.map(() => new V3());
  private tools = new Map<ToolKind, THREE.Object3D>();
  private piece: THREE.Object3D | null = null; private props: FireProps | null = null;
  private kit = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'tools', shine: { gloss: `0.12 + 0.7 * ${STEEL}`, metal: STEEL } }); // both sides: saw teeth
  /** What the tools built in Blender are drawn with, when they've come. */
  private made: THREE.Material | null = null; private whole = false;
  private lie = 0;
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

  constructor(readonly kind: 'you' | 'medic') {
    this.body = makeBody(kind);
    this.root.add(this.body.mesh);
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
    // What's being carved: a stick, its far end already white.
    this.piece = new Build().log(P, [0, 0, 0.09], [0, 0.002, -0.1], 0.0135, '#6d5539', 0.013, 8).log(P, [0, 0.002, -0.1], [0, 0, -0.27], 0.0125, '#d9bd8c', 0.006, 8).group(); this.piece.visible = false; this.root.add(this.piece);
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
    const K = this.made ??= toolMat('tools-made'), was = this.piece; this.whole = true;
    for (const k of ['chisel', 'rod', 'stick', 'radio'] as const) this.hold(k, new Build().add(K, heldOf(k)));
    this.piece = new Build().add(K, heldOf('whittle')).group(); this.piece.visible = !!was?.visible; this.root.add(this.piece);
    if (was) { this.piece.position.copy(was.position); this.piece.quaternion.copy(was.quaternion); was.removeFromParent(); dispose(was); }
  }

  update(dt: number, now: number, st: PersonState) {
    if (this.piece && !this.made && toolsReady()) this.makeEdges();
    if (this.piece && !this.whole && heldReady()) this.makeHeld();
    const t: Hold = { ...REST }, L = st.look, M = st.motion, moving = st.stride !== null;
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
    const load = st.lying ? 0 : st.laden ?? 0, bent = Math.min(1.1, load), logs = !!st.bears?.logs.length && !st.work && !st.lying, v = Math.max(0.5, this.v), run = running(v, load), limp = M?.limp ? 1 : 0;
    // Stopping, the legs finish the step they're in.
    this.ph = st.stride ?? this.ph + strideRate(v, load) * dt * this.go;
    const ph = this.ph, p = ph / (Math.PI * 2) - 0.25; // the left foot lands as `ph` passes a quarter turn

    // Breath comes faster and deeper for a while after running or hard work.
    this.winded += ((moving ? Math.max(run, bent) : bent > 0.3 && !st.work ? 0.45 * bent : st.work ? 0.35 : 0) - this.winded) * (1 - Math.exp(-dt * (moving || st.work ? 0.25 : 0.12)));
    this.air += dt * (1.5 + 3.4 * this.winded); this.chest = Math.sin(this.air) * (0.35 + 0.65 * this.winded) * (st.lying ? 0.6 : 1);
    if (moving || st.work) { if (this.idle) this.own += 13.37; this.idle = 0; } else this.idle += dt;
    const ahead = st.ground && !st.lying ? clamp((st.ground(-Math.sin(yaw) * 0.5, -Math.cos(yaw) * 0.5) - st.ground(Math.sin(yaw) * 0.5, Math.cos(yaw) * 0.5)), -0.5, 0.5) : 0;
    this.hill += (ahead - this.hill) * ez(6);

    if (moving) {
      const g = bodyAt(p, v, M?.cadence ?? 1, load), { L: l, R: r } = g;
      t.sL = l.s; t.oL = l.o; t.eL = l.e; t.iL = l.i; t.sR = r.s; t.oR = r.o; t.eR = r.e; t.iR = r.i;
      t.px = g.px; t.py = g.py; t.pyaw = g.pyaw; t.proll = g.proll; t.ppitch = g.ppitch; t.twist = g.twist;
      t.lean = g.lean + this.push * 0.14 + (st.deep ?? 0) * 0.08; t.roll = g.roll + limp * Math.max(0, Math.sin(ph)) * 0.07; t.turn = clamp(turned * 0.06, -0.4, 0.4);
      // Into the hill going up, the back held off it and the knees soft coming down.
      t.lean += this.hill * (this.hill > 0 ? 0.42 : 0.3); t.nod -= this.hill * 0.18; t.py -= Math.max(0, -this.hill) * 0.07;
      // Under a load you go bent into the straps, looking up from under it, and roll a little over each foot; with nothing on your shoulder your hands hold them.
      if (bent) {
        t.lean += 0.27 * bent * (1 - 0.35 * run); t.nod -= 0.13 * bent; t.roll += Math.sin(ph) * 0.035 * bent; t.twist *= 1 - 0.55 * bent; t.pyaw *= 1 - 0.3 * bent;
        const on = smooth((bent - 0.3) / 0.25); if (on && !L?.hunch) { this.straps(t, 'L', on, 0); this.straps(t, 'R', on, 0); }
      }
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
      const hold = luck(n, 10), idle = this.kind === 'you' && slot > 0 && !st.radio && !st.lying && !L?.hunch && !(st.needs && shown(st.needs).length);
      if (idle && hold < 0.5) { t.gL = 1; t.lx = -0.125; t.ly = 1.3 + br * 0.006; t.lz = -0.155; t.lu = 0.1; t.lv = 1; t.lw = -0.1; }
      if (idle && (hold < 0.3 || hold > 0.82)) { t.gR = 1; t.rx = 0.125; t.ry = 1.3 + br * 0.006; t.rz = -0.155; t.ru = -0.1; t.rv = 1; t.rw = -0.1; }
      if (bent) { t.lean += 0.2 * bent; t.nod -= 0.1 * bent; t.py -= 0.022 * bent; t.fxL -= 0.02 * bent; t.fxR += 0.02 * bent; if (bent > 0.35 && !st.radio && !L?.hunch) { this.straps(t, 'L', 1, br * 0.006); this.straps(t, 'R', 1, br * 0.006); } }
      if (logs) this.steady(t);
      rate = T < 0.8 ? 6 : 3.6;
      if (M?.sway) t.roll += Math.sin(now / 700) * 0.05 * M.sway;
      t.roll += (st.sway ?? 0) * 0.05;
      if (st.tend) {
        // Bent in close: a hand up to your cheek and back to your shoulder, the other at your arm, the head tilting to see.
        const k = st.tend, a = Math.sin(now / 900), b = Math.sin(now / 1500);
        t.lean += 0.3 * k; t.nod += 0.16 * k; t.turn = mix(t.turn, a * 0.12, k); t.roll += b * 0.07 * k; t.py -= 0.02 * k; t.pyaw *= 1 - k;
        t.gR = t.gL = k; t.rx = 0.07 + a * 0.05; t.ry = 1.46 + b * 0.08; t.rz = -0.56; t.ru = -1; t.rv = 0.35; t.rw = -0.2; t.lx = -0.17; t.ly = 1.14 + a * 0.03; t.lz = -0.45; t.lu = 1; t.lv = 0.3; t.lw = -0.3;
      }
    }
    this.still = moving || st.work || st.radio || st.lying || st.tend ? 0 : this.still + dt;
    const act = st.needs && !moving && !logs && !st.work && !st.radio && !st.lying ? stance(st.needs, this.still) : null;
    this.telling = !!st.needs && this.still > 1.2 && shown(st.needs).length > 0; this.yawn = 0;
    if (act && act.need !== 'cold') this.act(t, act.need, act.k, act.t, st.calm ? 0 : 1);
    if (L) {
      if (L.hunch) {
        const h = L.hunch; t.lean += 0.08 * h; t.nod += 0.13 * h;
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
    if (!moving && !st.work && !st.radio && !st.lying && !st.tend) {
      // The flat of a hand over the lump in your coat, now and then; and one to your jaw as a cracked tooth lets you know of itself.
      const c = (st.clutch ?? 0) * (act && act.need !== 'cold' ? 0 : 1); if (c > 0.01 && !logs) Object.assign(t, { gL: c, cL: 1, lx: -0.045, ly: 1.255 + this.chest * 0.006, lz: -0.225, lu: 0.6, lv: 0.75, lw: 0.1 });
      const w = st.jaw ?? 0; if (w > 0.01) { Object.assign(t, { gR: w, cR: 1, rx: 0.08, ry: 1.605, rz: -0.2, ru: 0.45, rv: 0.85, rw: -0.1 }); t.nod += 0.2 * w; t.roll -= 0.1 * w; t.lean += 0.05 * w; }
    }
    if (st.radio && !st.work && !moving) { t.gR = 1; t.rx = 0.075; t.ry = 1.55; t.rz = -0.2; t.tx = t.rx; t.ty = t.ry; t.tz = t.rz; t.tu = 0.12; t.tv = 1; t.tw = 0.1; t.bu = -0.35; t.bv = 0.1; t.bw = 1; t.nod += 0.1; t.turn = -0.12; tool = 'radio'; held = [NaN, 0]; }
    if (st.work) {
      const w = st.work, beat = w.ms / (w.frameMs * POSE_FRAMES), u = beat % 1, b = Math.sin(u * 6.283), n = Math.floor(beat);
      rate = mix(9, 38, smooth(w.ms / 500)); // down into it, or up to it, and not all at once
      // No two strokes quite alike.
      const vary = (k: number) => (mix(luck(n, k), luck(n + 1, k), smooth(u)) - 0.5) * 2;
      Object.assign(t, { px: 0, proll: 0, pyaw: 0, roll: 0, turn: 0, nod: 0.12, fzL: 0.02, fzR: 0.02, faL: 0.12, faR: 0.12, kL: 0.12, kR: 0.12 });
      const fire = firePose(w.tool, u, vary);
      if (fire) { Object.assign(t, fire.pose); tool = fire.tool; held = fire.tool ? fire.held : null; if (w.ms > 500) rate = 60; } else switch (w.pose) {
        case 'chop': {
          // Wrenched free, round and back over the right shoulder in one long sweep, then hard into the trunk on the sound (frame 2).
          // The legs and hips start each way first, and the back and the arms come after.
          const up = heave(u, 0.51, 0.64), hips = heave((u + 0.045) % 1, 0.51, 0.62), bite = wave(0.53, 0.05, u), work = u > 0.53 && u < 0.66 ? Math.sin((u - 0.53) / 0.13 * 12.57) : 0;
          const small = w.tool === 'hatchet', m = (a: number, c: number) => mix(a, c, up), q = (a: number, c: number) => mix(a, c, hips), far = 1 + vary(1) * 0.12;
          tool = small ? 'hatchet' : 'axe';
          Object.assign(t, { fxL: -0.17, fzL: -0.24, fxR: 0.18, fzR: 0.22, faL: 0.05, faR: 0.6, kL: q(0.2, 0.1), fpR: q(0.42, 0.02), py: q(0.82, 0.9) - bite * 0.02, px: q(-0.05, 0.06), pz: q(-0.1, 0.07), pyaw: q(0.2, -0.38) * far, twist: m(0.26, -0.55) * far, lean: m(0.42, -0.02) + bite * 0.04, roll: m(0.03, -0.09), nod: m(0.2, 0.12), turn: m(0.02, 0.1) });
          if (small) { Object.assign(t, { tx: m(0.02, 0.3), ty: m(1.0, 1.52), tz: m(-0.52, -0.04), tu: m(-0.1, 0.25), tv: m(-0.05, 0.8), tw: m(-1, 0.5), bu: m(-0.6, -0.5), bv: m(-0.8, 0.3), bw: m(0, -0.8), gL: 0, sL: m(0.35, 0.6), eL: m(0.7, 1.1), oL: m(0.42, 0.28) }); held = [NaN, 0]; } else { Object.assign(t, { tx: m(0.0, 0.24), ty: m(0.98 + vary(2) * 0.012, 1.5 + vary(3) * 0.03), tz: m(-0.5, -0.12), tu: m(-0.12, 0.42) + work * 0.03, tv: m(-0.12, 0.5) + work * 0.06, tw: m(-1, 0.62), bu: m(-0.75, -0.55), bv: m(-0.65, 0.35), bw: m(0.05, -0.7) }); held = [0.17, m(0.0, -0.1)]; }
          break;
        }
        case 'saw': {
          // Down on the right knee by the trunk, the left hand steadying it, long level strokes across, driven from the hips; the pull home is the quicker.
          const c = Math.sin(u * 6.283 + 0.35 * Math.sin(u * 6.283)), long = 0.19 * (1 + vary(1) * 0.12);
          Object.assign(t, { py: 0.56 - Math.abs(c) * 0.008, px: c * 0.035, pz: 0.06, pyaw: c * -0.1, fxL: -0.16, fzL: -0.3, fxR: 0.16, fzR: 0.5, fyR: 0.03, fpR: 1.25, kR: 0.05, kL: 0.25 + c * 0.05, lean: 0.4 - c * 0.05, roll: c * -0.05, twist: 0.06 - c * 0.24, nod: 0.36, turn: -0.22 - c * 0.04, tx: 0.42 + c * long, ty: 0.62 + Math.cos(u * 6.283) * 0.008, tz: -0.42 + c * 0.03, tu: -1, tv: c * 0.03, tw: -0.22, bu: -0.2, bv: -0.12, bw: -1, gL: 1, lx: -0.3, ly: 0.96, lz: -0.52, lu: 0.1, lv: 1, lw: 0.1 });
          tool = 'saw'; held = [NaN, 0]; break;
        }
        case 'chip': {
          // Lifted from the knees, up onto the toes, and the whole body dropped in behind it.
          const up = heave(u, 0.52, 0.62), hips = heave((u + 0.04) % 1, 0.52, 0.6), h = 0.27 + vary(1) * 0.05, aim = vary(2) * 0.035;
          Object.assign(t, { py: mix(0.845, 0.935, hips), pz: mix(-0.03, 0.02, hips), fxL: -0.16, fxR: 0.17, fzL: -0.1, fzR: 0.12, faL: 0.2, faR: 0.3, fpL: 0.16 * hips, fpR: 0.24 * hips, kL: 0.2, kR: 0.22, lean: mix(0.46, 0.13, up), nod: mix(0.34, 0.5, up), tx: 0.03 + aim * 0.4, ty: 1.0 + up * h, tz: -0.47, tu: -0.03 + aim, tv: -1, tw: -0.12, bu: 0, bv: -0.12, bw: 1, twist: -0.08 - up * 0.06 });
          tool = 'chisel'; held = [0.34, 0]; break;
        }
        case 'cast': {
          const f = w.ms / 640, back = f < 1 ? wave(0.42, 0.2, f) : 0, thrown = f < 1 ? wave(0.78, 0.13, f) : 0;
          Object.assign(t, { fxL: -0.13, fzL: -0.12, fzR: 0.12, faR: 0.35, kL: 0.2, py: 0.915 - thrown * 0.02, pz: back * 0.05 - thrown * 0.06, pyaw: -back * 0.16 + thrown * 0.08, fpR: thrown * 0.3, lean: 0.08 - back * 0.13 + thrown * 0.16 + this.chest * 0.008, twist: -back * 0.4 + thrown * 0.18 - (f > 1 ? Math.sin(now / 1300) * 0.03 : 0), tx: 0.13 + back * 0.08, ty: 1.12 + back * 0.32 + thrown * 0.05, tz: -0.36 + back * 0.2 - thrown * 0.12, tu: -0.03 + back * 0.1, tv: 0.5 + back * 0.9 - thrown * 0.35, tw: -1 + back * 1.45 - thrown * 0.1, bu: 0, bv: -1, bw: -0.4, nod: 0.1, gL: 1, turn: back * 0.25 });
          tool = 'rod'; held = [0.13, 0]; break;
        }
        case 'kneel': {
          const poke = w.tool === 'stick', c = Math.sin(u * 6.283 + 1.1);
          Object.assign(t, { py: 0.52, pz: 0.05, fxL: -0.15, fzL: -0.31, fxR: 0.14, fzR: 0.47, fyR: 0.03, fpR: 1.25, kR: 0.04, kL: 0.2, lean: 0.5 + c * 0.09, twist: b * 0.1 + vary(1) * 0.05, roll: b * 0.03, nod: 0.36, turn: vary(2) * 0.1, gL: 1, gR: 1, rx: 0.1 + b * 0.05, ry: 0.4 - c * 0.1, rz: -0.56 - c * 0.06, ru: -0.8, rv: 0.1, rw: -0.7, lx: -0.12 + b * 0.04, ly: 0.42 + c * 0.07, lz: -0.53 + c * 0.05, lu: 0.8, lv: 0.1, lw: -0.7 });
          if (poke) { Object.assign(t, { tx: 0.14, ty: 0.5 + b * 0.04, tz: -0.5 - c * 0.08, tu: -0.12 + b * 0.12, tv: -0.45, tw: -1, bu: 0, bv: -1, bw: 0.4, lx: -0.13, ly: 0.64, lz: -0.3, lu: 0.7, lv: 0.2, lw: -0.7 }); tool = 'stick'; held = [NaN, 0]; }
          break;
        }
        case 'bend': {
          // Down on the haunches, one hand and then the other to the ground and back to the lap.
          // The back goes down with each reach and comes up between, and the weight goes over to that side.
          const a = smooth(0.5 + 0.62 * b), c = 1 - a, dip = 0.5 - 0.5 * Math.cos(u * 12.57 - 3.1416 + 0.6), at = 0.13 + vary(1) * 0.05;
          Object.assign(t, { py: 0.55 - dip * 0.02, px: b * 0.035, pz: 0.12, fxL: -0.17, fzL: -0.07, fxR: 0.17, fzR: 0.08, fpL: 0.22, fpR: 0.45, faL: 0.3, faR: 0.35, kL: 0.35, kR: 0.4, lean: 0.66 + 0.24 * dip, twist: b * 0.3, roll: b * -0.06, nod: 0.2 - dip * 0.08, turn: b * -0.12, gL: 1, gR: 1, rx: mix(0.08, at, a), ry: mix(0.44, 0.1, a), rz: mix(-0.36, -0.6 - vary(2) * 0.05, a), ru: -0.8, rv: 0.1, rw: -0.6, lx: -mix(0.08, at, c), ly: mix(0.44, 0.1, c), lz: mix(-0.36, -0.6 - vary(3) * 0.05, c), lu: 0.8, lv: 0.1, lw: -0.6 });
          // Butchering: the left hand holds the hide back while the knife draws long cuts.
          if (w.tool === 'knife') { Object.assign(t, { lx: -0.13, ly: 0.36, lz: -0.5, lean: 0.68 + b * 0.04, roll: 0, turn: 0, twist: b * 0.14, tx: 0.08 + b * 0.08, ty: 0.43 + c * 0.05, tz: -0.43 - b * 0.1, tu: -0.25, tv: -0.5, tw: -1, bu: 0, bv: -1, bw: 0.4 }); tool = 'knife'; held = [NaN, 0]; }
          break;
        }
        case 'lash': {
          if (w.tool === 'knife') {
            // Down on the haunches with the stick held out in the left fist, the knife pushed along it and away.
            const cut = u < 0.55 ? smooth(u / 0.55) : 1 - smooth((u - 0.55) / 0.45), off = u < 0.55 ? 0 : Math.sin((u - 0.55) / 0.45 * Math.PI) * 0.03, long = 1 + vary(1) * 0.25;
            Object.assign(t, { py: 0.55, pz: 0.12, fxL: -0.17, fzL: -0.07, fxR: 0.17, fzR: 0.08, fpL: 0.22, fpR: 0.45, faL: 0.3, faR: 0.35, kL: 0.35, kR: 0.4, lean: 0.36 + cut * 0.06, twist: cut * 0.12, roll: cut * -0.02, nod: 0.44, turn: 0.03, gL: 1, lx: -0.06, ly: 0.71, lz: -0.36, lu: 0.18, lv: 0.12, lw: -1, tx: 0.045 + cut * 0.02, ty: 0.735 + off, tz: -0.46 - cut * 0.13 * long, tu: -1, tv: 0.02, tw: -0.12 - cut * 0.2, bu: 0, bv: -0.45, bw: -1 });
            tool = 'knife'; held = [NaN, 0]; break;
          }
          // Winding cord round a pole and hauling it tight.
          // Round it goes, the arms and shoulders with it, then the weight goes back onto the heels to draw it tight.
          const a = Math.min(1, u / 0.5) * 6.283, pull = smooth((u - 0.46) / 0.14) * smooth((1 - u) / 0.22), wind = 1 - pull, big = 0.1 + vary(1) * 0.015, s = Math.sin(a), c = Math.cos(a);
          Object.assign(t, { fxL: -0.15, fzL: -0.14, fzR: 0.13, faR: 0.4, kL: 0.2, py: 0.915 - pull * 0.035, pz: mix(-0.03, 0.05, pull), px: s * 0.012 * wind, lean: 0.27 - pull * 0.17 + c * 0.02 * wind, nod: 0.4, turn: s * 0.05, twist: s * 0.09 * wind - pull * 0.16, roll: pull * -0.03, gL: 1, gR: 1, lx: -0.08 - pull * 0.12, ly: 1.12 - s * 0.02 * wind, lz: -0.44 + pull * 0.06, lu: 0.15, lv: 1, lw: -0.1, rx: 0.05 + s * big * wind + pull * 0.2, ry: 1.13 - c * 0.035 * wind + pull * 0.03, rz: -0.44 - c * big * wind + pull * 0.12, ru: -0.7, rv: 0.6, rw: -0.4 });
          break;
        }
      }
    }
    if (st.needs && !st.lying && !st.radio) rate = this.weigh(t, st.needs.low, st, act && !st.work ? act : null, rate, run, ph);
    // Once you're in your stride it's followed to the letter: easing would trail behind the feet and blur it.
    const J = this.j, k = moving && !st.work ? mix(ez(rate), 1, this.go ** 4) : ez(rate);
    for (const n of KEYS) J[n] += (t[n] - J[n]) * k;
    if (tool && !this.tools.get(tool)!.visible) for (const n of ['tx', 'ty', 'tz', 'tu', 'tv', 'tw', 'bu', 'bv', 'bw'] as const) J[n] = t[n]; // it's in your hand from the first
    for (const [n, o] of this.tools) o.visible = n === tool;
    this.lie += ((st.lying ? 1 : 0) - this.lie) * ez(5);
    this.solve(dt, now, st, tool, held, { v, run, limp, ph });
    this.dress(dt, st); this.bear(dt, st); this.show(dt, now, st);
  }

  /** Thumbs through the pack straps, wherever the chest is; and the left hand over the front of the logs on that shoulder. */
  private straps(t: Hold, s: 'L' | 'R', k: number, up: number) { const m = s === 'L' ? -1 : 1, h = s === 'L' ? 'l' : 'r', T = t as Record<string, number>; T[`g${s}`] = k; T[`c${s}`] = 1; T[`${h}x`] = m * 0.125; T[`${h}y`] = 1.27 + up; T[`${h}z`] = -0.165; T[`${h}u`] = m * -0.1; T[`${h}v`] = 1; T[`${h}w`] = -0.1; }
  private steady(t: Hold) { Object.assign(t, { gL: 1, cL: 1, lx: HOLDS.x, ly: at('chest').y + HOLDS.y, lz: at('chest').z + HOLDS.z, lu: 1, lv: 0.1, lw: 0.35 }); t.roll += 0.05; t.turn += 0.06; }
  /** What you carry that isn't always on you: logs on your shoulder, and what's tied on a full pack. Made as it's taken up, and gone when it's put down. */
  private burden = { key: '', at: [] as THREE.Group[], logs: null as THREE.Group | null, pack: 0.45 };
  private bear(dt: number, st: PersonState) {
    const b = st.bears, A = this.burden, W = this.body.bones; if (!b) return;
    A.pack += (b.pack - A.pack) * Math.min(1, dt * 3); W[BONE.pack].scale.set(...packSize(A.pack));
    const busy = !!st.work || !!st.lying, key = `${busy ? '' : b.logs.join()}|${b.pack > 0.72 ? 'full' : ''}`;
    if (key === A.key) return;
    this.lighten(); A.key = key;
    const on = (made: Build, bone: number) => { const g = made.group(); W[bone].add(g); A.at.push(g); return g; };
    if (!busy && b.logs.length) A.logs = on(shouldered(this.kit, b.logs), BONE.chest);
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
    const hung = st.look?.headDown && !st.work ? 0.35 : 1; // the head hangs already
    if (st.work) { t.nod += 0.26 * low; t.lean += 0.06 * low; return rate; }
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

  /** What the face shows: the needs, a yawn, and a blink every few seconds (slow and heavy when you're spent). */
  private show(dt: number, now: number, st: PersonState) {
    const n = st.needs, B = this.body.skin, F = this.face, S = this.skin;
    if (!n) return;
    const heavy = 1 + n.tired * 1.4, u = (now - this.lids.at) / (150 * heavy); if (now > this.lids.next) this.lids = { at: now, next: now + (2200 + Math.random() * 3600) / (1 + n.tired * 0.5) };
    const want = mixed(FACE, n, { yawn: this.yawn }), k = 1 - Math.exp(-dt * 5), slow = 1 - Math.exp(-dt * 1.5), shut = st.lying ? 1 : u >= 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
    if (st.lying) for (const q of ['jawOpen', 'tongueOut', 'squint', 'grit', 'lookDown']) want[q] = 0;
    want.thin = (st.look?.thin ?? 0) / 2; // as the weight goes, the same as everywhere else
    for (const [q, v] of Object.entries(want)) F[q] = (F[q] ?? v) + (v - (F[q] ?? v)) * k;
    pull(this.body, { ...F, lidL: Math.max(F.lidL, shut), lidR: Math.max(F.lidR, shut) });
    for (const [q, v] of Object.entries(mixed(SKIN, n))) S[q] = (S[q] ?? v) + (v - (S[q] ?? v)) * slow;
    B.a.value.set(S.tired, S.flush, S.dry); B.b.value.set(S.hollow, S.blue, S.bead); B.pale.value = S.pale; B.green.value = S.green; B.red.value = S.redeye; B.rag.value = n.bandage;
  }

  /** The shade under this one: a soft pool under the body, and a darker one under each foot while it's down (#168). */
  *footing(): Iterable<Patch> {
    const R = this.root.position, turn = this.root.rotation.y, shod = !!this.shoes?.pair[0].group.visible, c = Math.cos(turn), s = Math.sin(turn);
    yield { x: R.x, z: R.z, long: 0.62, wide: 0.55, turn, dark: 0.34 };
    for (let i = 0; i < 2; i++) { const f = this.feet[i]; yield { x: R.x + f.x * c + f.z * s, z: R.z - f.x * s + f.z * c, long: shod ? 0.7 : 0.27, wide: shod ? 0.24 : 0.17, turn, dark: shod ? 0.4 : 0.62, up: this.off[i] * 2 }; }
  }

  /** Puts every joint where the pose asks: hips, then feet and legs, back and head, and last the arms. */
  private solve(dt: number, now: number, st: PersonState, tool: ToolKind | null, held: [number, number] | null, g: { v: number; run: number; limp: number; ph: number }) {
    const J = this.j, P = this.p, Q = this.q, go = this.go, { v, run, limp } = g, B = BONE;
    const sy = Math.sin(this.root.rotation.y), cy = Math.cos(this.root.rotation.y), shod = !!st.shoes && !st.lying, sole = shod ? 0.02 : 0, land = (x: number, z: number) => (st.ground && !st.lying ? clamp(st.ground(x * cy + z * sy, z * cy - x * sy), -0.45, 0.45) : 0) + sole;
    // Feet: planted, swinging, or at rest where the pose has them.
    const pace = st.motion?.cadence ?? 1;
    let low = 0;
    const F = this.stand(dt, st, shod);
    LIMB.forEach((l, i) => {
      const p = ((g.ph - Math.PI / 2 - i * Math.PI) / (Math.PI * 2) % 1 + 1) % 1, f = footAt(p, v, st.deep ?? 0, pace, st.lying ? 0 : st.laden ?? 0), bad = limp && !i ? 0.7 : 1, me = F[i];
      const ry = i ? J.fyR : J.fyL, rp = i ? J.fpR : J.fpL;
      if (st.stride === null) { // standing where it was put, or on its way to somewhere better
        const h = land(me.lx, me.lz); this.heel[i] = rp + me.heel + clamp((me.lz - 0.2) * 1.8, 0, 0.7) * (st.work ? 0 : 1); // (a foot left behind is up on its toes)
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
    const hips = P[B.pelvis].set(J.px, J.py - (st.deep ?? 0) * 0.02 * go + Math.max(-0.3, low), J.pz);
    // Turning where you stand, the hips are between the feet and the shoulders.
    const behind = [0, 1].map((i) => (1 - go) * clamp(this.toes[i] + (i ? J.faR : J.faL) * LIMB[i].sign, -0.8, 0.8));
    Q[B.pelvis].setFromEuler(_e.set(-J.ppitch - J.lean * 0.3, J.pyaw + clamp((behind[0] + behind[1]) * 0.25, -0.35, 0.35), J.proll - this.bank * 0.7, 'YXZ'));
    const target = LIMB.map((l, i) => {
      // The ankle over the ball of the foot, which stays down as the heel comes up.
      const out = this.toes[i], F = this.feet[i], tip = this.lay(F.x, F.z, land, 1 - smooth((F.y - land(F.x, F.z) - 0.02) / 0.16)), q = tip.clone().multiply(new Q4().setFromEuler(_e.set(-this.heel[i], out, 0, 'YXZ'))), flat = _a.copy(l.toBall).applyAxisAngle(UP, out).applyQuaternion(tip);
      const ankle = _t.set(0, l.ankle, 0).applyQuaternion(tip).add(F).clone();
      if (this.heel[i] > 0) ankle.add(flat).sub(_b.copy(l.toBall).applyQuaternion(q)); else ankle.y -= this.heel[i] * 0.035; // up on the back of the heel
      Q[l.bones[5]].copy(q); Q[l.bones[6]].copy(tip).multiply(_q.setFromEuler(_e.set(-Math.max(-0.1, this.heel[i] * (F.y - land(F.x, F.z) < 0.03 ? 0.12 : 0.75)), out, 0, 'YXZ')));
      if (shod) this.strapOn(i, _b.copy(l.toBall).applyQuaternion(q).add(ankle), l.toBall.y + l.ankle, out, (x, z) => land(x, z) - sole);
      return ankle;
    });
    if (this.shoes) for (const s of this.shoes.pair) s.group.visible = shod;
    for (let n = 0; n < 2; n++) LIMB.forEach((l, i) => {
      const hip = _a.copy(l.hip).applyQuaternion(Q[B.pelvis]).add(hips), d = _b.copy(target[i]).sub(hip), far = (l.thigh + l.shin) * 0.998, flatLen = Math.hypot(d.x, d.z);
      // A foot in the air may trail out of reach; as it comes down, or has just left, the hips give.
      if (d.length() > far) hips.y -= (-d.y - Math.sqrt(Math.max(0.05, far * far - flatLen * flatLen))) * (1 - smooth(this.off[i] / 0.09));
    });
    LIMB.forEach((l, i) => {
      const hip = P[l.bones[3]].copy(l.hip).applyQuaternion(Q[B.pelvis]).add(hips), out = mix(i ? J.kR : J.kL, 0.05, go) * l.sign;
      const low2 = clamp((0.62 - hips.y) * 4) * (this.heel[i] > 0.8 ? 1 : 0), kneeAt = this.bend(hip, target[i], l.thigh, l.shin, _pole.set(out, -low2 * 0.9, -1).applyAxisAngle(UP, behind[i] * 0.75), P[l.bones[4]]);
      Q[l.bones[3]].copy(turnTo(_a.copy(kneeAt).sub(hip), _hinge, l.qThigh)); Q[l.bones[4]].copy(turnTo(_a.copy(P[l.bones[5]].copy(this.end)).sub(kneeAt), _hinge, l.qShin));
    });
    // Back: the lean and twist shared out up the spine; the pack rides on it a beat behind.
    const lean = J.lean, tw = J.twist, spine = Q[B.spine].setFromEuler(_e.set(-lean * 0.62, mix(J.pyaw, tw, 0.5), J.roll * 0.5 - this.bank * 0.85, 'YXZ')), shake = this.shiver(now, st);
    const chest = Q[B.chest].setFromEuler(_e.set(-lean + shake * 0.012 + this.chest * 0.014, tw + shake * 0.03, J.roll - this.bank + shake * 0.014, 'YXZ'));
    this.joint('spine', hips, Q[B.pelvis]); this.joint('chest', P[B.spine], spine); this.joint('neck', P[B.chest], chest);
    // The head keeps level and looks where you're going, whatever the shoulders do.
    const head = Q[B.head].setFromEuler(_e.set(-J.nod - lean * 0.22, J.turn + tw * 0.15 + shake * 0.02, J.roll * 0.25 - this.bank * 0.35, 'YXZ'));
    Q[B.neck].copy(chest).slerp(head, 0.5); this.joint('head', P[B.neck], Q[B.neck]);
    const W = this.load, kk = 190, dd = 15, h = Math.min(dt, 0.033), drive = hips.y;
    W.v += ((drive - W.y) * kk - W.v * dd) * h; W.y += W.v * h; W.vx += ((tw - W.x) * kk - W.vx * dd) * h; W.x += W.vx * h;
    if (Math.abs(drive - W.y) > 0.3) { W.y = drive; W.v = 0; }
    Q[B.pack].copy(chest).multiply(_q.setFromEuler(_e.set(clamp((drive - W.y) * 1.6, -0.09, 0.09), 0, clamp((W.x - tw) * 0.5, -0.07, 0.07)))); this.joint('pack', P[B.chest], chest);
    P[B.pack].y += clamp((W.y - drive) * 0.35, -0.018, 0.018);
    // Tool, then arms: free ones swing from the shoulder, held ones reach for their grip.
    const dir = _d.set(J.tu, J.tv, J.tw).normalize(), T = tool && this.tools.get(tool);
    if (this.piece && (this.piece.visible = tool === 'knife' && st.work?.pose === 'lash')) { this.piece.position.set(J.lx, J.ly, J.lz); this.piece.quaternion.setFromUnitVectors(_a.set(0, 0, -1), _b.set(J.lu, J.lv, J.lw).normalize()); }
    this.props?.show(st.work ? st.work.tool ?? null : null, J, st.work ? st.work.ms / (st.work.frameMs * POSE_FRAMES) : 0, st.work?.thick ?? 1);
    if (T) { T.position.set(J.tx, J.ty, J.tz); _x.copy(dir).negate(); _y.set(-J.bu, -J.bv, -J.bw).addScaledVector(_x, -_y.dot(_x)).normalize(); _z.crossVectors(_y, _x); T.quaternion.setFromRotationMatrix(_m.makeBasis(_z, _y, _x)); }
    // Logs on the shoulder lie level, or a little nose up, whatever the back does under them; the hand goes with them.
    const logs = this.burden.logs, hold = _hd.copy(HOLDS);
    if (logs) { logs.quaternion.copy(chest).invert().multiply(_q.setFromEuler(_e.set(0.05 - lean * 0.12, tw, J.roll * 0.4, 'YXZ'))); logs.position.copy(RESTS).sub(_a.copy(RESTS).applyQuaternion(logs.quaternion)); hold.applyQuaternion(logs.quaternion).add(logs.position).applyQuaternion(chest).add(P[B.chest]); }
    LIMB.forEach((l, i) => {
      const [bu, bf, bh] = l.bones, sh = P[bu].copy(l.shoulder).setY(l.shoulder.y + this.chest * 0.011).applyQuaternion(chest).add(P[B.chest]), s = l.sign;
      const S0 = i ? J.sR : J.sL, O = i ? J.oR : J.oL, E = i ? J.eR : J.eL, I = i ? J.iR : J.iL, on = held && !Number.isNaN(held[i]), w = on ? 1 : i ? J.gR : J.gL;
      const free = _q.copy(chest).multiply(_q2.setFromEuler(_e.set(S0 + lean * 0.75 * (1 - go) + shake * 0.04 * s, I * s, O * s, 'ZXY'))), hinge = _hinge.set(1, 0, 0).applyQuaternion(free), el = Math.max(0.06, E);
      const u = _a.set(0, -1, 0).applyQuaternion(free), f = _b.set(0, -Math.cos(el), -Math.sin(el)).applyQuaternion(free);
      Q[bu].copy(turnTo(u, hinge, l.qUpper)); Q[bf].copy(turnTo(f, hinge, l.qFore)); Q[bh].copy(Q[bf]);
      if (w > 0.002) {
        // The fist closes round the handle whichever way the forearm comes to it.
        const G = on ? _g.set(J.tx, J.ty, J.tz).addScaledVector(dir, -(held![i])) : i ? _g.set(J.rx, J.ry, J.rz) : _g.set(J.lx, J.ly, J.lz), ax = on ? _ax.copy(dir) : (i ? _ax.set(J.ru, J.rv, J.rw) : _ax.set(J.lu, J.lv, J.lw)).normalize();
        const along = on ? 0 : i ? J.cR : J.cL; if (along > 0.002) { if (logs && !i) G.lerp(hold, along); else G.lerp(_b.copy(G).sub(at('chest')).applyQuaternion(chest).add(P[B.chest]), along); ax.lerp(_b.copy(ax).applyQuaternion(chest), along).normalize(); }
        const from = _a.copy(G).sub(sh), down = _dn.copy(from).addScaledVector(ax, -from.dot(ax)).normalize(), pole = _pole.set(s * 0.5, -1, 0.3).applyQuaternion(chest);
        let palm = _pm.crossVectors(down, ax).multiplyScalar(-s);
        const wrist = _w.copy(G).addScaledVector(down, -GRIP.down).addScaledVector(palm, -GRIP.palm), elbow = this.bend(sh, wrist, l.upper, l.fore, pole, _el);
        // Once more, with the fist following the forearm it turned out to have.
        down.copy(this.end).sub(elbow); down.addScaledVector(ax, -down.dot(ax)).normalize(); palm = _pm.crossVectors(down, ax).multiplyScalar(-s);
        wrist.copy(G).addScaledVector(down, -GRIP.down).addScaledVector(palm, -GRIP.palm); this.bend(sh, wrist, l.upper, l.fore, pole, elbow);
        const qu = turnTo(_a.copy(elbow).sub(sh), _hinge, l.qUpper).clone(), qf = turnTo(_a.copy(this.end).sub(elbow), _hinge, l.qFore).clone(), qh = turnTo(down, ax, l.qHand);
        Q[bu].slerp(qu, w); Q[bf].slerp(qf, w); Q[bh].slerp(qh, w);
      }
    });
    // From where everything is to how each joint sits on the one before.
    const bones = this.body.bones;
    BONES.forEach((b, i) => {
      if (b.parent < 0) { bones[i].position.copy(P[i]); bones[i].quaternion.copy(Q[i]); } else bones[i].quaternion.copy(_q.copy(Q[b.parent]).invert()).multiply(Q[i]);
      if (i === B.upperL || i === B.upperR) bones[i].position.y = b.at.y - BONES[b.parent].at.y + this.chest * 0.011; // shoulders up and down with the breath
      if (i === B.pack) bones[i].position.y = b.at.y - BONES[b.parent].at.y + clamp((W.y - drive) * 0.35, -0.018, 0.018);
    });
    const m = this.body.mesh, a = this.lie * 1.5; wearBody(this.body, this.kind); m.position.y = this.lie * 0.16; m.rotation.x = a;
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
  private stand(dt: number, st: PersonState, shod: boolean): Foot[] {
    const J = this.j, R = this.root.position, yaw = this.root.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw), lead = yaw + clamp(this.spin * 0.13, -0.6, 0.6), ls = Math.sin(lead), lc = Math.cos(lead);
    const want = LIMB.map((l, i) => { const x = (i ? J.fxR : J.fxL) + (shod ? l.sign * 0.03 : 0), z = i ? J.fzR : J.fzL; return { x: R.x + x * lc + z * ls, z: R.z + z * lc - x * ls, a: lead - (i ? J.faR : J.faL) * l.sign }; });
    const fresh = !this.stood; this.stood ??= want.map((w, i) => ({ ...w, lx: i ? J.fxR : J.fxL, lz: i ? J.fzR : J.fzL, la: w.a - yaw, y: 0, heel: 0, wait: 0, u: -1, secs: 0.3, sx: 0, sz: 0, sa: 0, sy: 0 }));
    const F = this.stood, dx = R.x - this.at.x, dz = R.z - this.at.z; this.at.copy(R);
    if (st.stride !== null) { for (const f of F) f.u = -1; return F; }
    if (!fresh && Math.hypot(dx, dz) > dt * 1 + 1e-6) for (const f of F) { f.x += dx; f.z += dz; f.sx += dx; f.sz += dz; } // carried, or put somewhere else
    const off = F.map((f, i) => ({ d: Math.hypot(f.x - want[i].x, f.z - want[i].z), a: turnBetween(f.a, want[i].a) })), score = off.map((o, i) => o.d + Math.abs(o.a) * 0.22 + (o.a * LIMB[i].sign < -0.05 ? 0.03 : 0));
    F.forEach((f, i) => {
      if (off[i].d > 1.2 || st.lying) { Object.assign(f, want[i], { u: -1, y: 0 }); return; }
      f.wait = off[i].d > 0.02 || Math.abs(off[i].a) > 0.1 ? f.wait + dt : 0;
      const other = F[1 - i], due = off[i].d > 0.07 || Math.abs(off[i].a) > 0.42 || f.wait > 0.45;
      if (f.u < 0 && (f.y > 0.012 || due && other.u < 0 && other.y <= 0.012 && (score[i] >= score[1 - i] || other.wait === 0))) Object.assign(f, { u: 0, sx: f.x, sz: f.z, sa: f.a, sy: f.y, wait: 0, secs: clamp(0.36 - off[i].d * 0.25 - Math.abs(this.spin) * 0.05, 0.17, 0.36) });
      if (f.u >= 0) {
        f.u = Math.min(1, f.u + dt / f.secs); const k = smooth((f.u - 0.2) / 0.72), w = want[i], far = Math.hypot(w.x - f.sx, w.z - f.sz);
        f.x = mix(f.sx, w.x, k); f.z = mix(f.sz, w.z, k); f.a = f.sa + turnBetween(f.sa, w.a) * k; f.y = f.sy * (1 - k) + Math.sin(Math.PI * f.u) ** 1.35 * (0.02 + 0.1 * Math.min(0.4, far) + 0.03 * Math.min(1, Math.abs(turnBetween(f.sa, w.a)))); f.heel += (Math.sin(Math.PI * Math.min(1, f.u * 1.5)) * (0.06 + Math.min(0.4, far)) - f.heel) * Math.min(1, dt * 16);
        if (f.u >= 1) { f.u = -1; f.y = 0; }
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
    if (st.garb) dressIn(w.garb, st.garb, w.garb.uTuck.value + ((st.tuck ?? 0) - w.garb.uTuck.value) * Math.min(1, dt * 4));
  }
  // ---- Things of your own hung on you (the quiver, #290): each goes where its joint goes, and is made anew when what it's made for (`key`) changes; an empty key takes it off.
  private slung = new Map<string, { key: string; o: THREE.Object3D }>();
  sling(name: string, key: string, joint: string, at: [number, number, number], turn: [number, number, number], make: (b: Build, mat: THREE.Material) => Build) {
    const had = this.slung.get(name); if ((had?.key ?? '') === key) return;
    if (had) { had.o.removeFromParent(); dispose(had.o); this.slung.delete(name); } if (!key) return;
    const o = make(new Build(), this.kit).group(true, true); o.position.set(...at); o.rotation.set(...turn, 'YXZ'); this.body.bones[BONE[joint]].add(o); this.slung.set(name, { key, o });
  }
  dispose() {
    for (const { o } of this.slung.values()) { o.removeFromParent(); dispose(o); } this.slung.clear();
    this.unstrap(); this.lighten(); this.root.removeFromParent(); for (const m of this.body.mats) m.dispose(); this.body.mesh.skeleton.dispose(); this.kit.dispose(); this.made?.dispose(); // the shape itself is kept for the next one
    for (const o of [...this.tools.values(), ...(this.piece ? [this.piece] : []), ...(this.props ? [this.props.group] : [])]) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); });
  }
}

const UP = new V3(0, 1, 0), _e = new THREE.Euler(), _q = new Q4(), _q2 = new Q4(), _q3 = new Q4(), _a = new V3(), _b = new V3(), _d = new V3(), _g = new V3(), _ax = new V3(), _dn = new V3(), _pm = new V3(), _w = new V3(), _el = new V3(), _t = new V3(), _pole = new V3(), _hinge = new V3(), _hd = new V3();
/** The turn that lays a bone (whose sculpted axes are undone by `from`) along `dir`, bending on `hinge`. */
function turnTo(dir: THREE.Vector3, hinge: THREE.Vector3, from: THREE.Quaternion) { return _q3.setFromRotationMatrix(axes(dir, hinge)).multiply(from); }
