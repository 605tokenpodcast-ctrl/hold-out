/**
 * The survivor and the medics: one jointed figure, dressed two ways, that walks, works, shivers and
 * carries its condition the way the 2D game's sprite does (../../src/game/body.ts, work-look.ts).
 */
import * as THREE from 'three';
import type { BodyLook, BodyMotion } from '../../src/game/body';
import { POSE_FRAMES, type Pose } from '../../src/game/work-look';
import { Build, dispose, mix } from './kit';

/** Joint angles in radians. Positive swings a hanging limb forward; `lean` is forward too. */
interface Joints {
  lean: number; twist: number; roll: number; drop: number;
  hipL: number; hipR: number; kneeL: number; kneeR: number;
  armL: number; armR: number; outL: number; outR: number; elbowL: number; elbowR: number;
  nod: number; turn: number;
}
const REST: Joints = { lean: 0.03, twist: 0, roll: 0, drop: 0, hipL: 0, hipR: 0, kneeL: 0.04, kneeR: 0.04, armL: 0.08, armR: 0.08, outL: 0.14, outR: 0.14, elbowL: 0.28, elbowR: 0.28, nod: 0, turn: 0 };

export type ToolKind = 'axe' | 'hatchet' | 'saw' | 'chisel' | 'rod' | 'stick' | 'radio';
export interface PersonState {
  /** Stride phase in radians, or null standing still. */
  stride: number | null;
  /** How long the stride is, 0..1. */
  pace: number;
  work?: { pose: Pose; frameMs: number; ms: number; tool?: string } | null;
  look?: BodyLook; motion?: BodyMotion;
  radio?: boolean; lying?: boolean;
  /** Metres the head dips (a dry swallow), and a push from the wind. */
  dip?: number; sway?: number;
}

const HIP = 0.92, THIGH = 0.44, SHIN = 0.44, CHEST = 0.5, UPPER = 0.3, FORE = 0.27;

export class Person {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private legL: THREE.Group; private legR: THREE.Group; private shinL: THREE.Group; private shinR: THREE.Group;
  private armL: THREE.Group; private armR: THREE.Group; private foreL: THREE.Group; private foreR: THREE.Group;
  private cloth = new THREE.MeshLambertMaterial({ vertexColors: true });
  private plain = new THREE.MeshLambertMaterial({ vertexColors: true });
  private mitt = new THREE.MeshLambertMaterial({ color: 0x2b2622 });
  private j: Joints = { ...REST };
  private tools = new Map<ToolKind, THREE.Object3D>();
  private lie = 0;
  readonly lamp = new THREE.Object3D();
  private shell: THREE.Group;

  constructor(readonly kind: 'you' | 'medic') {
    const C = this.cloth, P = this.plain, you = kind === 'you';
    const coat = you ? '#a5372c' : '#d9641a', dark = you ? '#6e251d' : '#a84510', pants = you ? '#2f3439' : '#1f2937', boot = '#1d1815';
    const leg = () => {
      const a = new THREE.Group(), b = new THREE.Group();
      a.add(new Build().log(C, [0, 0.04, 0], [0, -THIGH, 0.01], 0.105, pants, 0.082, 10).ball(C, [0, -THIGH, 0], [0.083, 0.083, 0.083], pants, [0, 0, 0], 9).group());
      b.add(new Build().log(C, [0, 0, 0], [0, -SHIN + 0.1, 0], 0.08, pants, 0.07, 10).log(P, [0, -SHIN + 0.2, 0], [0, -SHIN + 0.03, 0], 0.085, boot, 0.09, 10)
        .ball(P, [0, -SHIN + 0.02, -0.05], [0.085, 0.07, 0.165], boot, [0, 0, 0], 10).box(P, [0, -SHIN - 0.02, -0.05], [0.15, 0.045, 0.3], '#0f0d0b').group());
      b.position.y = -THIGH; a.add(b);
      return [a, b] as const;
    };
    [this.legL, this.shinL] = leg(); [this.legR, this.shinR] = leg();
    this.legL.position.set(-0.105, 0, 0); this.legR.position.set(0.105, 0, 0);
    const shell = new Build();
    shell.ball(C, [0, 0.02, 0], [0.235, 0.2, 0.18], coat, [0, 0, 0], 14).log(C, [0, -0.12, 0], [0, 0.36, 0], 0.235, coat, 0.215, 14).ball(C, [0, 0.38, 0], [0.225, 0.17, 0.165], coat, [0, 0, 0], 14)
      .log(C, [0, -0.13, 0], [0, -0.08, 0], 0.242, dark, 0.24, 14).log(P, [0, 0.03, 0], [0, 0.07, 0], 0.238, '#2a211a', 0.236, 14).box(C, [0, 0.16, -0.212], [0.02, 0.5, 0.02], dark)
      .box(C, [-0.11, -0.01, -0.2], [0.1, 0.1, 0.035], dark).box(C, [0.11, -0.01, -0.2], [0.1, 0.1, 0.035], dark);
    if (you) shell.box(P, [0, 0.22, 0.24], [0.3, 0.4, 0.15], '#5b4a2f').box(P, [0, 0.44, 0.235], [0.31, 0.06, 0.17], '#463921').log(P, [-0.18, 0.5, 0.25], [0.18, 0.5, 0.25], 0.065, '#3d4a35', 0.065, 9).box(P, [-0.12, 0.3, -0.19], [0.045, 0.34, 0.02], '#463921', [0.1, 0, 0]).box(P, [0.12, 0.3, -0.19], [0.045, 0.34, 0.02], '#463921', [0.1, 0, 0]);
    else shell.box(P, [0, 0.3, 0.215], [0.24, 0.07, 0.01], '#ffffff').box(P, [0, 0.3, 0.216], [0.07, 0.24, 0.01], '#ffffff').box(P, [0, 0.12, 0], [0.45, 0.05, 0.4], '#e8e6c8');
    this.shell = shell.group();
    this.torso.add(this.shell);
    const arm = () => {
      const a = new THREE.Group(), b = new THREE.Group();
      a.add(new Build().ball(C, [0, 0, 0], [0.088, 0.085, 0.088], coat, [0, 0, 0], 10).log(C, [0, 0, 0], [0, -UPPER, 0], 0.08, coat, 0.075, 10).ball(C, [0, -UPPER, 0], [0.076, 0.076, 0.076], coat, [0, 0, 0], 9).group());
      b.add(new Build().log(C, [0, 0, 0], [0, -FORE, 0], 0.075, coat, 0.066, 10).log(C, [0, -FORE + 0.05, 0], [0, -FORE, 0], 0.07, dark, 0.07, 10).ball(this.mitt, [0, -FORE - 0.06, 0], [0.055, 0.085, 0.065], 0xffffff, [0, 0, 0], 9).ball(this.mitt, [0, -FORE - 0.03, -0.055], [0.025, 0.045, 0.03], 0xffffff, [0, 0, 0], 7).group());
      b.position.y = -UPPER; a.add(b);
      return [a, b] as const;
    };
    [this.armL, this.foreL] = arm(); [this.armR, this.foreR] = arm();
    this.armL.position.set(-0.25, 0.4, 0); this.armR.position.set(0.25, 0.4, 0);
    this.torso.add(this.armL, this.armR);
    const head = new Build().log(P, [0, -0.08, 0], [0, 0.04, 0], 0.06, '#b98062', 0.06, 9).ball(P, [0, 0.12, 0], [0.098, 0.125, 0.11], '#c98f70', [0, 0, 0], 14)
      .ball(P, [0, 0.105, -0.11], [0.018, 0.026, 0.024], '#bd7f60', [0, 0, 0], 6).ball(P, [-0.036, 0.135, -0.099], [0.012, 0.012, 0.01], '#1c1512', [0, 0, 0], 6).ball(P, [0.036, 0.135, -0.099], [0.012, 0.012, 0.01], '#1c1512', [0, 0, 0], 6);
    if (you) {
      head.ball(P, [0, 0.055, -0.045], [0.078, 0.068, 0.07], '#4a3324', [0, 0, 0], 10).ball(P, [0, 0.175, 0.01], [0.114, 0.095, 0.122], '#3a4a5c', [0, 0, 0], 14).log(P, [0, 0.14, 0.005], [0, 0.185, 0.005], 0.119, '#2d3a49', 0.121, 14).ball(P, [0, 0.275, 0.01], [0.035, 0.035, 0.035], '#c9c4b8', [0, 0, 0], 8)
        .log(P, [0, 0.165, 0.004], [0, 0.18, 0.004], 0.124, '#15181c', 0.124, 14).box(P, [0, 0.175, -0.125], [0.05, 0.035, 0.03], '#d8dee6')
        .ball(C, [0, 0.0, 0.07], [0.15, 0.095, 0.115], dark, [0.3, 0, 0], 12);
    } else head.ball(P, [0, 0.18, 0.01], [0.122, 0.105, 0.13], '#e9ecef', [0, 0, 0], 14).box(P, [0, 0.14, -0.105], [0.17, 0.05, 0.05], '#20262c').ball(C, [0, 0.0, 0.06], [0.14, 0.08, 0.11], dark, [0.3, 0, 0], 10);
    this.head.add(head.group());
    this.lamp.position.set(0, 0.18, -0.15); this.head.add(this.lamp);
    this.head.position.y = CHEST + 0.04;
    this.torso.add(this.head);
    this.body.add(this.torso, this.legL, this.legR);
    this.root.add(this.body);
    if (you) this.makeTools();
  }

  /** What's in your hands: built to lie along the right mitt, blade forward. */
  private makeTools() {
    const P = this.plain, T = (k: ToolKind, b: Build) => { const g = b.group(); g.visible = false; g.position.set(0, -FORE - 0.06, 0); this.foreR.add(g); this.tools.set(k, g); };
    T('axe', new Build().log(P, [0, 0, 0.22], [0, 0, -0.55], 0.017, '#9a7448', 0.019, 7).box(P, [0, -0.045, -0.5], [0.03, 0.2, 0.075], '#8f979e').box(P, [0, -0.155, -0.5], [0.012, 0.03, 0.12], '#dfe5ea'));
    T('hatchet', new Build().log(P, [0, 0, 0.08], [0, 0, -0.3], 0.015, '#9a7448', 0.017, 7).box(P, [0, -0.035, -0.27], [0.025, 0.14, 0.06], '#8f979e').box(P, [0, -0.11, -0.27], [0.01, 0.025, 0.09], '#dfe5ea'));
    T('saw', new Build().log(P, [0, 0.0, 0], [0, 0.1, -0.12], 0.014, '#c2461c', 0.014, 6).log(P, [0, 0.1, -0.12], [0, 0.1, -0.62], 0.014, '#c2461c', 0.014, 6).log(P, [0, 0.1, -0.62], [0, -0.02, -0.72], 0.014, '#c2461c', 0.014, 6).box(P, [0, -0.02, -0.36], [0.004, 0.035, 0.74], '#cfd6dc'));
    T('chisel', new Build().log(P, [0, 0.55, 0], [0, -0.55, 0], 0.017, '#9a7448', 0.017, 7).box(P, [0, -0.62, 0], [0.055, 0.18, 0.014], '#b9c2c9'));
    T('rod', new Build().log(P, [0, 0, 0.12], [0, 0, -0.3], 0.013, '#3b2b1d', 0.011, 6).log(P, [0, 0, -0.3], [0, 0.18, -1.9], 0.009, '#6d5434', 0.003, 5).ball(P, [0, -0.04, -0.05], [0.03, 0.04, 0.04], '#2a2d30', [0, 0, 0], 8));
    T('stick', new Build().log(P, [0, 0.02, 0.2], [0, -0.03, -0.38], 0.024, '#7a5f43', 0.018, 6));
    T('radio', new Build().box(P, [0, -0.02, -0.02], [0.055, 0.13, 0.035], '#23272b').log(P, [0.018, 0.04, -0.02], [0.018, 0.17, -0.02], 0.005, '#111', 0.004, 5).box(P, [0, 0.03, -0.039], [0.035, 0.03, 0.004], '#c33'));
  }
  private hold(k: ToolKind | null) { for (const [n, o] of this.tools) o.visible = n === k; }

  update(dt: number, now: number, st: PersonState) {
    const t: Joints = { ...REST }, L = st.look, M = st.motion;
    let rate = 12, tool: ToolKind | null = null;
    if (st.stride !== null) {
      const s = Math.sin(st.stride), c = Math.cos(st.stride), a = 0.32 + 0.3 * st.pace, bad = M?.limp ? 0.55 : 1;
      t.hipL = s * a * bad; t.hipR = -s * a;
      t.kneeL = 0.12 + Math.max(0, c) * (0.5 + 0.5 * st.pace) * bad; t.kneeR = 0.12 + Math.max(0, -c) * (0.5 + 0.5 * st.pace);
      t.armL = -s * a * 0.85; t.armR = s * a * 0.85; t.elbowL = t.elbowR = 0.42 + 0.2 * st.pace;
      t.drop = 0.035 * Math.abs(s) + (M?.limp ? Math.max(0, s) * 0.03 : 0); t.lean = 0.07 + 0.07 * st.pace; t.twist = s * 0.07; t.roll = c * 0.025;
      rate = 24;
    } else {
      const br = Math.sin(now / 900) * 0.012;
      t.armL += br; t.armR += br; t.lean += br * 0.5;
      t.turn = Math.sin(now / 5200) * Math.sin(now / 2100) * 0.35;
      if (M?.shiver) { const k = Math.sin(now / 21) * M.shiver; t.roll += k * 0.03; t.twist += Math.sin(now / 17) * M.shiver * 0.06; t.armL += k * 0.08; t.armR -= k * 0.08; }
      if (M?.sway) t.roll += Math.sin(now / 700) * 0.05 * M.sway;
      t.roll += (st.sway ?? 0) * 0.05;
    }
    if (L) {
      if (L.hunch) { const h = L.hunch; t.lean += 0.07 * h; t.nod += 0.12 * h; if (st.stride === null) { t.armL = t.armR = 0.35 + 0.12 * h; t.outL = t.outR = -0.12; t.elbowL = t.elbowR = 1.3 + 0.3 * h; } else { t.outL = t.outR = 0.05; t.elbowL = t.elbowR = 1.0; } }
      if (L.headDown) { t.nod += 0.42; t.lean += 0.09; }
    }
    t.nod += (st.dip ?? 0) * 6;
    if (st.radio && !st.work) { t.armR = 0.75; t.outR = -0.25; t.elbowR = 2.25; t.nod += 0.12; tool = 'radio'; }
    if (st.work) {
      const w = st.work, u = (w.ms / (w.frameMs * POSE_FRAMES)) % 1, b = Math.sin(u * 6.283);
      rate = 30;
      switch (w.pose) {
        case 'chop': {
          // Up and back over half the cycle, then down hard so it bites on the sound (frame 2).
          const up = u < 0.42 ? ease(u / 0.42) : u < 0.52 ? 1 - ease((u - 0.42) / 0.1) : 0;
          t.armL = t.armR = mix(0.95, 2.45, up); t.elbowL = t.elbowR = mix(0.25, 0.95, up); t.outL = -0.38; t.outR = -0.3; t.lean = mix(0.4, -0.12, up); t.twist = mix(-0.12, 0.42, up);
          t.hipL = 0.35; t.hipR = -0.25; t.kneeL = 0.42; t.kneeR = 0.2; t.drop = 0.07; tool = w.tool === 'hatchet' ? 'hatchet' : 'axe'; break;
        }
        case 'saw': t.lean = 0.62 + b * 0.06; t.armR = 1.05 + b * 0.4; t.elbowR = 0.75 - b * 0.55; t.armL = 1.25; t.elbowL = 0.3; t.outL = 0.1; t.hipL = 0.6; t.hipR = -0.3; t.kneeL = 0.75; t.kneeR = 0.3; t.drop = 0.16; tool = 'saw'; break;
        case 'chip': { const up = u < 0.45 ? ease(u / 0.45) : u < 0.55 ? 1 - ease((u - 0.45) / 0.1) : 0; t.lean = 0.3; t.armL = t.armR = 0.8 + up * 0.6; t.elbowL = t.elbowR = 0.75 + up * 0.35; t.outL = t.outR = -0.33; t.kneeL = t.kneeR = 0.25; t.hipL = t.hipR = 0.15; t.drop = 0.04; tool = 'chisel'; break; }
        case 'cast': { const fl = w.ms < 640 ? Math.sin(Math.min(1, w.ms / 640) * Math.PI * 2) : 0; t.armR = 0.85 + fl * 0.9; t.elbowR = 0.7 + fl * 0.3; t.armL = 0.7; t.elbowL = 1.15; t.outL = -0.35; t.outR = -0.05; t.lean = 0.05 - fl * 0.1; tool = 'rod'; break; }
        case 'kneel': t.drop = 0.46; t.hipR = -0.05; t.kneeR = 1.62; t.hipL = 1.5; t.kneeL = 1.5; t.lean = 0.42; t.armR = 1.0 + b * 0.18; t.armL = 0.9 - b * 0.1; t.elbowL = t.elbowR = 0.6; t.outL = t.outR = -0.12; t.nod = 0.3; if (w.tool === 'stick') tool = 'stick'; break;
        case 'bend': { const d = 0.5 + 0.5 * Math.cos(u * 6.283); t.lean = 1.15 + d * 0.18; t.drop = 0.17 + d * 0.06; t.hipL = 0.62; t.hipR = 0.4; t.kneeL = 0.95; t.kneeR = 0.8; t.armR = 1.05 + b * 0.35; t.armL = 1.0 - b * 0.3; t.elbowL = t.elbowR = 0.2; t.outL = t.outR = 0; t.nod = 0.2; break; }
        case 'lash': t.lean = 0.3; t.armL = 1.05 + b * 0.22; t.armR = 1.05 - b * 0.22; t.elbowL = 0.9 - b * 0.3; t.elbowR = 0.9 + b * 0.3; t.outL = t.outR = -0.2; t.hipL = 0.15; t.kneeL = 0.2; t.nod = 0.25; break;
      }
    }
    const k = 1 - Math.exp(-dt * rate), J = this.j;
    for (const n of Object.keys(J) as (keyof Joints)[]) J[n] += (t[n] - J[n]) * k;
    this.lie += ((st.lying ? 1 : 0) - this.lie) * (1 - Math.exp(-dt * 5));
    this.hold(tool);
    this.body.position.y = HIP - J.drop - this.lie * (HIP - 0.2);
    this.body.rotation.set(this.lie * 1.5, 0, 0);
    this.torso.position.y = 0.06;
    this.torso.rotation.set(-J.lean, J.twist, J.roll, 'YXZ');
    this.head.rotation.set(-J.nod + J.lean * 0.55, J.turn, 0, 'YXZ');
    this.legL.rotation.x = J.hipL; this.legR.rotation.x = J.hipR; this.shinL.rotation.x = -J.kneeL; this.shinR.rotation.x = -J.kneeR;
    this.armL.rotation.set(J.armL + J.lean * 0.6, 0, -J.outL); this.armR.rotation.set(J.armR + J.lean * 0.6, 0, J.outR);
    this.foreL.rotation.x = J.elbowL; this.foreR.rotation.x = J.elbowR;
    if (L) {
      const thin = 1 - L.thin * 0.07;
      this.shell.scale.set(thin, 1, thin);
      this.cloth.color.setScalar(L.wet ? 0.5 : 1);
      this.mitt.color.set(L.frost ? 0xb9c4cf : 0x2b2622);
    }
  }
  dispose() { dispose(this.root); this.cloth.dispose(); this.plain.dispose(); this.mitt.dispose(); }
}
const ease = (t: number) => t * t * (3 - 2 * t);
