/**
 * The survivor and the medics: one jointed figure, dressed two ways, that walks, works, shivers and
 * carries its condition the way the 2D game's sprite does (../../src/game/body.ts, work-look.ts).
 */
import * as THREE from 'three';
import type { BodyLook, BodyMotion } from '../../src/game/body';
import { POSE_FRAMES, type Pose } from '../../src/game/work-look';
import { Build, dispose, hide, mix, roughen } from './kit';

type V = [number, number, number];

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
  /** How bitter the air you're breathing is, 0..1, for frost on the hood and shoulders (#142). */
  rime?: number;
}

const HIP = 0.92, THIGH = 0.44, SHIN = 0.44, CHEST = 0.5, UPPER = 0.3, FORE = 0.27;

export class Person {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private legL: THREE.Group; private legR: THREE.Group; private shinL: THREE.Group; private shinR: THREE.Group;
  private armL: THREE.Group; private armR: THREE.Group; private foreL: THREE.Group; private foreR: THREE.Group;
  /** #142: frost on the hood's ruff and the coat's shoulders in bitter cold, 0..1; it builds and melts slowly. */
  private frost = { value: 0 };
  private cloth = hide('cloth', [230, 230, 230], 0.16, 0.22, 1.1, {}, { uniform: this.frost, k: 0.55, up: 0.55 });
  private plain = hide('gear', [150, 150, 150], 0.14, 0.14, 0.8);
  private wool = hide('wool', [90, 260, 90], 0.35, 0.05, 1.3);
  private fur = hide('ruff', [160, 60, 160], 0.75, 0.2, 1.4, {}, { uniform: this.frost, k: 0.85, up: -0.4 });
  private mitt = hide('mitt', [200, 200, 200], 0.15, 0.2, 0.9, { color: 0x2b2622 });
  private j: Joints = { ...REST };
  private tools = new Map<ToolKind, THREE.Object3D>();
  private lie = 0;
  readonly lamp = new THREE.Object3D();
  private shell: THREE.Group;

  constructor(readonly kind: 'you' | 'medic') {
    const C = this.cloth, P = this.plain, you = kind === 'you';
    const coat = you ? '#8e2b22' : '#c2560f', dark = you ? '#54201a' : '#8c3a0c', pants = you ? '#2b3036' : '#1c2531', boot = '#2a211a', sole = '#100e0c';
    const front = Math.PI / 2, off = (g: number, at: number) => Math.abs(Math.atan2(Math.sin(g - at), Math.cos(g - at)));
    /** Folds that ring a limb where it bends. */
    const folds = (n: number, k: number) => (g: number, t: number) => 1 + k * Math.sin(t * n + Math.sin(g * 2) * 0.9);
    const leg = () => {
      const a = new THREE.Group(), b = new THREE.Group();
      a.add(new Build().skin(C, [{ y: 0.09, w: 0.075, d: 0.085, c: pants }, { y: 0.03, w: 0.108, d: 0.118, c: pants }, { y: -0.16, w: 0.102, d: 0.112, c: pants }, { y: -0.34, w: 0.085, d: 0.094, c: pants }, { y: -THIGH, z: -0.004, w: 0.08, d: 0.088, c: pants }, { y: -THIGH - 0.05, w: 0.05, d: 0.055, c: pants }], { sides: 14, steps: 4, shape: folds(26, 0.022) }).group());
      b.add(new Build().skin(C, [{ y: 0.05, w: 0.05, d: 0.055, c: pants }, { y: 0, w: 0.08, d: 0.086, c: pants }, { y: -0.12, z: 0.012, w: 0.08, d: 0.086, c: pants }, { y: -0.2, z: 0.01, w: 0.086, d: 0.09, c: pants }, { y: -0.235, z: 0.01, w: 0.078, d: 0.082, c: pants }], { sides: 14, steps: 4, shape: folds(22, 0.025) })
        .skin(P, [{ y: -0.19, z: 0.012, w: 0.078, d: 0.082, c: '#6d5a45' }, { y: -0.215, z: 0.012, w: 0.09, d: 0.094, c: '#7a674f' }, { y: -0.24, z: 0.012, w: 0.08, d: 0.086, c: boot }, { y: -0.33, z: 0.012, w: 0.072, d: 0.082, c: boot }, { y: -0.4, z: 0.012, w: 0.074, d: 0.088, c: boot }], { sides: 14, steps: 3 })
        .skin(P, [{ z: 0.1, y: -0.4, w: 0.045, d: 0.035, c: boot }, { z: 0.06, y: -0.385, w: 0.074, d: 0.062, c: boot }, { z: -0.04, y: -0.375, w: 0.077, d: 0.068, c: boot }, { z: -0.13, y: -0.4, w: 0.082, d: 0.048, c: '#33281f' }, { z: -0.2, y: -0.41, w: 0.068, d: 0.036, c: '#33281f' }, { z: -0.232, y: -0.415, w: 0.03, d: 0.022, c: '#33281f' }], { sides: 14, steps: 4, square: 2.4 })
        .skin(P, [{ z: 0.112, y: -0.448, w: 0.05, d: 0.018, c: sole }, { z: 0.08, y: -0.448, w: 0.08, d: 0.02, c: sole }, { z: -0.12, y: -0.448, w: 0.088, d: 0.02, c: sole }, { z: -0.21, y: -0.446, w: 0.07, d: 0.019, c: sole }, { z: -0.244, y: -0.444, w: 0.035, d: 0.016, c: sole }], { sides: 12, steps: 3, square: 4 }).group());
      b.position.y = -THIGH; a.add(b);
      return [a, b] as const;
    };
    [this.legL, this.shinL] = leg(); [this.legR, this.shinR] = leg();
    this.legL.position.set(-0.105, 0, 0); this.legR.position.set(0.105, 0, 0);
    // A padded parka: baffles down its length, a storm flap up the front, drawn in at the waist.
    const cDark = new THREE.Color(dark), shell = new Build();
    shell.skin(C, [
      { y: -0.2, w: 0.2, d: 0.15, c: dark }, { y: -0.195, w: 0.232, d: 0.178, c: dark }, { y: -0.16, w: 0.24, d: 0.186, c: coat }, { y: -0.03, w: 0.225, d: 0.175, c: coat }, { y: 0.05, w: 0.205, d: 0.158, c: coat }, { y: 0.17, w: 0.222, d: 0.17, c: coat },
      { y: 0.3, w: 0.236, d: 0.172, c: coat }, { y: 0.39, w: 0.232, d: 0.158, c: coat }, { y: 0.445, w: 0.185, d: 0.138, c: coat }, { y: 0.49, w: 0.115, d: 0.112, c: coat }, { y: 0.54, w: 0.088, d: 0.095, c: dark },
    ], { sides: 28, steps: 5, square: 2.35, shape: (g, t) => 1 + (you ? 0.02 : 0.008) * Math.abs(Math.sin(t * 31)) + (off(g, front) < 0.14 ? 0.03 : 0), paint: (c, g, t) => { if (off(g, front) < 0.14 && t > 0.06) c.lerp(cDark, 0.75); if (you && Math.abs(Math.sin(t * 31)) < 0.18) c.multiplyScalar(0.72); if (!you && t > 0.4 && t < 0.47) c.set('#d9d8b8'); } });
    shell.skin(P, [{ y: 0.03, w: 0.2, d: 0.15, c: '#211a14' }, { y: 0.032, w: 0.215, d: 0.168, c: '#211a14' }, { y: 0.07, w: 0.216, d: 0.169, c: '#211a14' }, { y: 0.072, w: 0.2, d: 0.15, c: '#211a14' }], { sides: 24, steps: 2, square: 2.35 }).box(P, [0, 0.05, -0.17], [0.045, 0.04, 0.014], '#8d8a80');
    for (const s of [-1, 1]) shell.skin(C, [{ y: -0.15, w: 0.02, d: 0.01, c: coat }, { y: -0.14, w: 0.058, d: 0.022, c: coat }, { y: -0.06, w: 0.06, d: 0.026, c: coat }, { y: -0.035, w: 0.062, d: 0.028, c: dark }, { y: -0.015, w: 0.06, d: 0.02, c: dark }, { y: -0.01, w: 0.03, d: 0.008, c: dark }], { sides: 12, steps: 2, square: 4 }, [s * 0.115, 0, -0.158], [0, s * -0.35, 0]);
    const tube = (pts: V[], r: number, c: string, flat = 1) => shell.add(P, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 18, r, 7).scale(flat, 1, 1), c);
    if (you) {
      const canvas = '#5a4c33', deep = '#3b311f', roll = '#33402e';
      shell.skin(P, [{ y: 0, w: 0.1, d: 0.05, c: canvas }, { y: 0.015, w: 0.148, d: 0.082, c: canvas }, { y: 0.14, w: 0.162, d: 0.1, c: canvas }, { y: 0.32, w: 0.158, d: 0.092, c: canvas }, { y: 0.42, w: 0.14, d: 0.082, c: canvas }, { y: 0.445, w: 0.1, d: 0.06, c: deep }], { sides: 20, steps: 4, square: 4.5, shape: folds(17, 0.012) }, [0, 0.01, 0.262])
        .skin(P, [{ y: 0, w: 0.15, d: 0.095, c: deep }, { y: 0.03, w: 0.17, d: 0.112, c: deep }, { y: 0.075, w: 0.155, d: 0.1, c: deep }, { y: 0.095, w: 0.09, d: 0.06, c: deep }], { sides: 20, steps: 4, square: 3.6 }, [0, 0.4, 0.262])
        .skin(P, [{ y: 0, w: 0.06, d: 0.02, c: canvas }, { y: 0.02, w: 0.1, d: 0.04, c: canvas }, { y: 0.15, w: 0.1, d: 0.04, c: canvas }, { y: 0.17, w: 0.1, d: 0.036, c: deep }, { y: 0.19, w: 0.05, d: 0.015, c: deep }], { sides: 16, steps: 3, square: 4 }, [0, 0.06, 0.362]);
      for (const s of [-1, 1]) shell.skin(P, [{ y: 0, w: 0.02, d: 0.03, c: canvas }, { y: 0.02, w: 0.04, d: 0.058, c: canvas }, { y: 0.17, w: 0.038, d: 0.055, c: canvas }, { y: 0.2, w: 0.02, d: 0.03, c: deep }], { sides: 12, steps: 3, square: 3 }, [s * 0.172, 0.05, 0.26])
        .box(P, [s * 0.085, 0.3, 0.366], [0.02, 0.3, 0.012], '#2a2116', [0.05, 0, 0]).box(P, [s * 0.085, 0.27, 0.375], [0.028, 0.026, 0.01], '#8d8a80');
      // Bedroll on top, its end a spiral of layers.
      shell.add(P, new THREE.CylinderGeometry(0.072, 0.072, 0.4, 18, 6).rotateZ(Math.PI / 2).translate(0, 0.545, 0.265), roll);
      for (const s of [-1, 1]) shell.add(P, new THREE.TorusGeometry(0.074, 0.008, 6, 18).rotateY(Math.PI / 2).translate(s * 0.1, 0.545, 0.265), '#2a2116').add(P, new THREE.TorusGeometry(0.04, 0.007, 5, 14).rotateY(Math.PI / 2).translate(s * 0.2, 0.545, 0.265), '#1f281c');
      for (const s of [-1, 1]) tube([[s * 0.1, 0.4, 0.2], [s * 0.115, 0.468, 0.05], [s * 0.118, 0.43, -0.1], [s * 0.125, 0.3, -0.172], [s * 0.15, 0.14, -0.152], [s * 0.21, 0.06, -0.02], [s * 0.17, 0.06, 0.17]], 0.018, '#3b311f');
      tube([[-0.122, 0.3, -0.178], [0, 0.295, -0.192], [0.122, 0.3, -0.178]], 0.008, '#2a2116');
    } else shell.box(P, [0, 0.27, 0.176], [0.2, 0.06, 0.012], '#f1f1ee').box(P, [0, 0.27, 0.177], [0.06, 0.2, 0.012], '#f1f1ee').box(P, [0.12, 0.33, -0.168], [0.05, 0.05, 0.012], '#f1f1ee');
    // The hood lies back on the shoulders, with a ruff round its edge.
    shell.skin(C, [{ y: 0.36, z: 0.13, w: 0.05, d: 0.03, c: coat }, { y: 0.41, z: 0.125, w: 0.13, d: 0.06, c: coat }, { y: 0.5, z: 0.1, w: 0.15, d: 0.075, c: coat }, { y: 0.565, z: 0.075, w: 0.135, d: 0.07, c: dark }, { y: 0.575, z: 0.06, w: 0.1, d: 0.045, c: dark }], { sides: 18, steps: 4 });
    const ruff = new THREE.TorusGeometry(0.118, 0.03, 9, 30); roughen(ruff, 0.045, 3); shell.add(this.fur, ruff.rotateX(Math.PI / 2 - 0.42).scale(1.06, 1, 1).translate(0, 0.535, 0.025), you ? '#8b7152' : '#3a3430');
    this.shell = shell.group();
    this.torso.add(this.shell);
    const arm = () => {
      const a = new THREE.Group(), b = new THREE.Group();
      a.add(new Build().skin(C, [{ y: 0.075, w: 0.03, d: 0.035, c: coat }, { y: 0.05, w: 0.075, d: 0.082, c: coat }, { y: -0.04, w: 0.09, d: 0.095, c: coat }, { y: -0.18, w: 0.08, d: 0.084, c: coat }, { y: -UPPER, w: 0.075, d: 0.078, c: coat }, { y: -UPPER - 0.05, w: 0.045, d: 0.045, c: coat }], { sides: 14, steps: 4, shape: folds(28, 0.025) }).group());
      b.add(new Build().skin(C, [{ y: 0.05, w: 0.045, d: 0.045, c: coat }, { y: 0, w: 0.075, d: 0.078, c: coat }, { y: -0.13, w: 0.072, d: 0.074, c: coat }, { y: -0.215, w: 0.07, d: 0.072, c: coat }, { y: -0.235, w: 0.062, d: 0.064, c: dark }, { y: -FORE, w: 0.058, d: 0.06, c: dark }], { sides: 14, steps: 4, shape: folds(30, 0.028) })
        .skin(this.mitt, [{ y: -FORE + 0.045, w: 0.058, d: 0.06, c: '#fff' }, { y: -FORE + 0.01, w: 0.068, d: 0.072, c: '#fff' }, { y: -FORE - 0.02, w: 0.048, d: 0.056, c: '#fff' }, { y: -FORE - 0.08, w: 0.046, d: 0.064, c: '#fff' }, { y: -FORE - 0.13, z: -0.008, w: 0.036, d: 0.052, c: '#fff' }, { y: -FORE - 0.155, z: -0.012, w: 0.015, d: 0.025, c: '#fff' }], { sides: 12, steps: 3 })
        .skin(this.mitt, [{ y: -FORE - 0.02, z: -0.035, w: 0.02, d: 0.02, c: '#fff' }, { y: -FORE - 0.06, z: -0.066, w: 0.023, d: 0.024, c: '#fff' }, { y: -FORE - 0.1, z: -0.076, w: 0.017, d: 0.018, c: '#fff' }, { y: -FORE - 0.11, z: -0.077, w: 0.006, d: 0.006, c: '#fff' }], { sides: 9, steps: 2 }).group());
      b.position.y = -UPPER; a.add(b);
      return [a, b] as const;
    };
    [this.armL, this.foreL] = arm(); [this.armR, this.foreR] = arm();
    this.armL.position.set(-0.25, 0.385, 0); this.armR.position.set(0.25, 0.385, 0);
    this.torso.add(this.armL, this.armR);
    const skin = '#b67c5e', head = new Build();
    head.skin(P, [{ y: -0.09, z: 0.02, w: 0.055, d: 0.058, c: skin }, { y: -0.02, z: 0.012, w: 0.055, d: 0.06, c: skin }, { y: 0.015, z: -0.02, w: 0.058, d: 0.075, c: skin }, { y: 0.05, z: -0.012, w: 0.076, d: 0.092, c: skin }, { y: 0.11, z: -0.004, w: 0.089, d: 0.104, c: '#c08767' }, { y: 0.17, z: 0.004, w: 0.09, d: 0.108, c: skin }, { y: 0.23, z: 0.01, w: 0.07, d: 0.085, c: skin }, { y: 0.255, z: 0.012, w: 0.03, d: 0.035, c: skin }], { sides: 20, steps: 4 })
      .skin(P, [{ y: 0.15, z: -0.102, w: 0.009, d: 0.008, c: skin }, { y: 0.115, z: -0.115, w: 0.014, d: 0.018, c: '#b87354' }, { y: 0.095, z: -0.112, w: 0.018, d: 0.018, c: '#b06a4c' }, { y: 0.086, z: -0.1, w: 0.01, d: 0.008, c: skin }], { sides: 10, steps: 3 });
    for (const s of [-1, 1]) head.ball(P, [s * 0.035, 0.137, -0.098], [0.0135, 0.0085, 0.008], '#ddd5cb', [0, 0, 0], 8).ball(P, [s * 0.034, 0.137, -0.1035], [0.0065, 0.0072, 0.005], '#1d1613', [0, 0, 0], 6).ball(P, [s * 0.036, 0.157, -0.1], [0.021, 0.0055, 0.008], '#3a281c', [0, 0, s * -0.12], 8).ball(P, [s * 0.089, 0.12, 0.012], [0.012, 0.03, 0.02], skin, [0, 0, 0], 8);
    if (you) {
      const hat = '#2c3b4c', band = '#223040';
      // A short beard, a ribbed wool hat turned up at the brim, and a headlamp over it.
      head.skin(this.fur, [{ y: -0.012, z: -0.045, w: 0.03, d: 0.03, c: '#3b291d' }, { y: 0.01, z: -0.03, w: 0.066, d: 0.076, c: '#3b291d' }, { y: 0.05, z: -0.014, w: 0.084, d: 0.1, c: '#432f21' }, { y: 0.085, z: -0.002, w: 0.092, d: 0.103, c: '#432f21' }, { y: 0.12, z: 0.02, w: 0.088, d: 0.085, c: '#432f21' }, { y: 0.13, z: 0.02, w: 0.06, d: 0.06, c: '#432f21' }], { sides: 20, steps: 3, shape: (g, t) => (off(g, front) < 0.55 && t > 0.62 ? 0.9 : 1) })
        .ball(this.fur, [0, 0.115, 0.034], [0.097, 0.085, 0.089], '#432f21', [0, 0, 0], 16)
        .ball(P, [0, 0.062, -0.106], [0.024, 0.0065, 0.009], '#9a5a49', [0, 0, 0], 8)
        .skin(this.wool, [{ y: 0.168, z: 0.008, w: 0.09, d: 0.107, c: band }, { y: 0.166, z: 0.008, w: 0.108, d: 0.125, c: band }, { y: 0.215, z: 0.01, w: 0.11, d: 0.127, c: band }, { y: 0.222, z: 0.01, w: 0.103, d: 0.119, c: hat }, { y: 0.26, z: 0.016, w: 0.094, d: 0.108, c: hat }, { y: 0.292, z: 0.022, w: 0.062, d: 0.072, c: hat }, { y: 0.306, z: 0.026, w: 0.02, d: 0.022, c: hat }], { sides: 44, steps: 3, shape: (g) => 1 + 0.014 * Math.cos(g * 22) })
        .add(P, new THREE.TorusGeometry(0.12, 0.0075, 5, 30).scale(0.94, 1.09, 1.8).rotateX(Math.PI / 2).translate(0, 0.196, 0.009), '#14171a')
        .skin(P, [{ y: 0.178, w: 0.012, d: 0.01, c: '#23282d' }, { y: 0.182, w: 0.026, d: 0.018, c: '#23282d' }, { y: 0.212, w: 0.026, d: 0.018, c: '#23282d' }, { y: 0.216, w: 0.012, d: 0.01, c: '#23282d' }], { sides: 12, steps: 2, square: 4 }, [0, 0, -0.13])
        .ball(P, [0, 0.197, -0.147], [0.013, 0.011, 0.006], '#e9f0f6', [0, 0, 0], 9);
      const pom = new THREE.SphereGeometry(0.036, 12, 9); roughen(pom, 0.12, 6); head.add(this.fur, pom.translate(0, 0.325, 0.026), '#b9b2a2');
    } else head.skin(P, [{ y: 0.15, z: 0.012, w: 0.1, d: 0.115, c: '#d8dbdc' }, { y: 0.155, z: 0.012, w: 0.118, d: 0.136, c: '#e4e7e8' }, { y: 0.22, z: 0.014, w: 0.12, d: 0.138, c: '#eef0f0' }, { y: 0.28, z: 0.016, w: 0.09, d: 0.105, c: '#eef0f0' }, { y: 0.31, z: 0.018, w: 0.03, d: 0.035, c: '#eef0f0' }], { sides: 24, steps: 4, paint: (c, g, t) => { if (off(g, front) < 0.13 && t > 0.3) c.set('#c04a16'); } })
      .skin(P, [{ y: 0.112, w: 0.05, d: 0.012, c: '#15191d' }, { y: 0.12, w: 0.072, d: 0.02, c: '#15191d' }, { y: 0.155, w: 0.074, d: 0.02, c: '#22303c' }, { y: 0.163, w: 0.05, d: 0.012, c: '#15191d' }], { sides: 14, steps: 3, square: 3 }, [0, 0, -0.098]);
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
    this.frost.value += ((st.rime ?? 0) - this.frost.value) * Math.min(1, dt * 0.04);
    if (L) {
      const thin = 1 - L.thin * 0.07;
      this.shell.scale.set(thin, 1, thin);
      this.cloth.color.setScalar(L.wet ? 0.5 : 1);
      this.mitt.color.set(L.frost ? 0xb9c4cf : 0x2b2622);
    }
  }
  dispose() { dispose(this.root); this.cloth.dispose(); for (const m of [this.plain, this.wool, this.fur, this.mitt]) m.dispose(); }
}
const ease = (t: number) => t * t * (3 - 2 * t);
