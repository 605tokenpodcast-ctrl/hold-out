/**
 * How you kneel to strike a light, work a bow drill (#297), sweep a chimney or smother its hearth (#298), and what's in your hands for it. In the
 * figure's own space (people.ts): forward is -z, metres. Which job it is and how far on is deeds.ts's.
 */
import * as THREE from 'three';
import { Build, clamp, mix } from './kit';

export type FireTool = 'match' | 'ferro' | 'bowdrill' | 'broom' | 'snow';
type P = Record<string, number>;
const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };

/** Where the drill stands, and which way the bow lies from your hand. */
const SPIN = { x: 0.03, z: -0.47, high: 0.27 }, BOW = [-0.66, 0, -0.75] as const;
/** The ferro rod as the left hand has it: where, and which way it points, down into the tinder. */
const ROD = { at: [-0.05, 0.31, -0.45] as const, dir: [0.22, -0.66, -0.72] as const };
/** On one knee, bent over what's on the ground before you. */
const DOWN: P = { py: 0.5, pz: 0.05, fxL: -0.16, fzL: -0.33, fxR: 0.15, fzR: 0.46, fyR: 0.03, fpR: 1.25, kR: 0.06, kL: 0.26, lean: 0.62, nod: 0.42, gL: 1, gR: 1 };

/** How you hold yourself `u` (0..1) into stroke `n`, or null if it isn't one of these. `vary`: a chance for this stroke, -1..1. `held`: where each hand is along the tool (NaN: it isn't on it). */
export function firePose(tool: string | undefined, u: number, vary: (k: number) => number): { pose: P; tool: FireTool | null; held: [number, number] } | null {
  switch (tool) {
    case 'ferro': {
      // The striker set against the rod by your fist, shoved hard down the length of it, and brought back for the next.
      const push = u < 0.2 ? 0 : u < 0.32 ? ((u - 0.2) / 0.12) ** 1.6 : 1 - smooth((u - 0.42) / 0.5), lift = u > 0.42 ? Math.sin(Math.PI * clamp((u - 0.42) / 0.5)) : 0, s = 0.045 + push * 0.135, [x, y, z] = ROD.at, [a, b, c] = ROD.dir;
      return { tool: 'ferro', held: [NaN, 0], pose: { ...DOWN, lean: 0.66 + push * 0.07, twist: -0.1 + push * 0.16 + vary(1) * 0.03, roll: push * 0.03, lx: x, ly: y, lz: z, lu: a, lv: b, lw: c, tx: x + a * s + 0.03 + lift * 0.05, ty: y + b * s + 0.03 + lift * 0.05, tz: z + c * s + 0.01, tu: -0.86, tv: 0.12, tw: -0.45, bu: -0.3, bv: -0.8, bw: 0.5 } };
    }
    case 'match': {
      // Struck away from you on the box, cupped a moment, and held in under the bark.
      const f = u < 0.34 ? 0 : u < 0.44 ? (u - 0.34) / 0.1 : 1, in_ = smooth((u - 0.52) / 0.22);
      return { tool: 'match', held: [NaN, 0], pose: { ...DOWN, lean: 0.6 + in_ * 0.12, twist: f * 0.08, lx: mix(-0.06, -0.09, in_), ly: mix(0.42, 0.24, in_), lz: mix(-0.46, -0.52, in_), lu: 0.9, lv: 0, lw: -0.4, tx: mix(mix(0.07, 0.02, f), 0.05, in_), ty: mix(0.45 - f * 0.02, 0.2, in_), tz: mix(mix(-0.4, -0.54, f), -0.53, in_), tu: -0.55, tv: -0.25, tw: -0.8, bu: 0, bv: -1, bw: 0 } };
    }
    case 'bowdrill': {
      // The left foot holds the board, the left hand the block on top of the spindle, braced against that shin; the whole right side saws the bow, and the back rocks with it.
      const c = -Math.cos(u * 6.283 + 0.25 * Math.sin(u * 6.283)), far = 0.36 + c * 0.2 * (1 + vary(1) * 0.08);
      return { tool: 'bowdrill', held: [NaN, 0], pose: { ...DOWN, py: 0.49 - 0.008 * Math.abs(c), fxL: -0.12, fzL: -0.45, faL: 0.05, kL: 0.12, lean: 0.8 - c * 0.05, twist: -0.12 - c * 0.17, roll: 0.05 - c * 0.05, nod: 0.34, turn: 0.06, pyaw: -c * 0.05, lx: SPIN.x, ly: SPIN.high + 0.06, lz: SPIN.z, lu: 0.92, lv: 0.04, lw: -0.38, tx: SPIN.x + 0.018 - BOW[0] * far, ty: 0.16 + c * 0.006, tz: SPIN.z - BOW[2] * far, tu: BOW[0], tv: BOW[1], tw: BOW[2], bu: 0, bv: -1, bw: 0 } };
    }
    case 'broom': {
      // On both haunches before the hearth, the pole in under the stone and up the throat of it: shoved up, twisted, and dragged down.
      const up = u < 0.45 ? smooth(u / 0.45) : 1 - smooth((u - 0.5) / 0.45), s = (up - 0.5) * 0.3 * (1 + vary(1) * 0.1);
      return { tool: 'broom', held: [0.42, 0], pose: { ...DOWN, py: 0.5 + up * 0.03, pz: 0.03 - up * 0.04, lean: 0.44 + up * 0.13, twist: 0.12 - up * 0.1, nod: -0.02 + 0.1 * (1 - up), turn: 0.12, roll: 0.02 - up * 0.05, tx: 0.13, ty: 0.36 + s * 0.62, tz: -0.35 - s * 0.77, tu: -0.12, tv: 0.62, tw: -0.77, bu: up * 0.4 - 0.2, bv: -0.7, bw: -0.7 } };
    }
    case 'snow': {
      // Both arms full from the floor beside you, round, and flung in at the back of the hearth.
      const dip = u < 0.3 ? smooth(u / 0.22) : 1 - smooth((u - 0.32) / 0.2), fling = smooth((u - 0.46) / 0.16) * (1 - smooth((u - 0.72) / 0.26)), has = u > 0.2 && u < 0.62, x = mix(0.02, 0.34, dip), y = mix(0.5, 0.14, dip) + fling * 0.2, z = mix(-0.3, -0.18, dip) - fling * 0.34;
      return { tool: has ? 'snow' : null, held: [NaN, NaN], pose: { py: 0.56 + fling * 0.05, pz: 0.1 - fling * 0.08, fxL: -0.18, fzL: -0.16, fxR: 0.18, fzR: 0.1, fpL: 0.15, fpR: 0.45, faL: 0.25, faR: 0.35, kL: 0.3, kR: 0.36, lean: 0.62 + dip * 0.16 - fling * 0.1, twist: -dip * 0.45 + fling * 0.1, roll: -dip * 0.1, nod: 0.12 + dip * 0.12, turn: dip * 0.1, gL: 1, gR: 1, lx: x - 0.13, ly: y, lz: z - 0.02, lu: 0.5, lv: 0.6, lw: -0.6, rx: x + 0.13, ry: y, rz: z + 0.02, ru: -0.5, rv: 0.6, rw: -0.6, tx: x, ty: y + 0.03, tz: z - 0.05, tu: 0, tv: 0, tw: -1, bu: 0, bv: -1, bw: 0 } };
    }
    default: return null;
  }
}

/** What you hold for each: along -z from the right hand, an edge down. All of the tools' own material. */
export function fireTools(mat: THREE.Material): Record<FireTool, Build> {
  const bow = new Build(), broom = new Build(), snow = new Build(); let was: [number, number, number] = [0, 0, 0.09];
  // A bent stick as long as your arm, and its cord, which takes a turn round the spindle.
  for (let i = 1; i <= 9; i++) { const t = i / 9, now: [number, number, number] = [0.1 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.8, 0, 0.09 - t * 0.83]; bow.log(mat, was, now, 0.0135 - 0.004 * (t - 0.11), '#7a5f42', 0.0135 - 0.004 * t, 7); was = now; }
  bow.log(mat, [0.012, 0, 0.05], [0.004, 0, -0.73], 0.0032, '#d8c9a4', 0.0032, 5);
  // A peeled pole with its head of spruce tips lashed on.
  broom.log(mat, [0, 0, 0.5], [0, 0, -1.02], 0.0165, '#a48a63', 0.014, 8); for (let i = 0; i < 26; i++) { const a = i * 2.4, k = 0.05 + (i % 5) * 0.018; broom.log(mat, [Math.cos(a) * 0.012, Math.sin(a) * 0.012, -0.78 - (i % 4) * 0.04], [Math.cos(a) * k, Math.sin(a) * k, -1.03 - (i % 3) * 0.05], 0.006, i % 3 ? '#2f3b22' : '#4a3d28', 0.003, 4); }
  broom.log(mat, [0, 0, -0.77], [0, 0, -0.83], 0.021, '#c9b48a', 0.021, 8);
  snow.ball(mat, [0, 0, 0], [0.13, 0.085, 0.1], '#e4ecf6', [0, 0, 0], 10, 0.18, 5).ball(mat, [0.06, 0.05, 0.02], [0.07, 0.05, 0.06], '#dbe5f2', [0, 0, 0], 8, 0.2, 9);
  return {
    // The steel: a flat plate, its edge down.
    ferro: new Build().box(mat, [0, -0.006, -0.045], [0.0045, 0.024, 0.085], '#a9b0b6').log(mat, [0, 0, 0.035], [0, 0, -0.012], 0.0095, '#5c4630', 0.009, 7),
    match: new Build().box(mat, [0, 0, -0.03], [0.003, 0.003, 0.07], '#e2cd9c').ball(mat, [0, 0, -0.067], [0.0045, 0.0045, 0.006], '#c2542c', [0, 0, 0], 6),
    bowdrill: bow, broom, snow,
  };
}
/** What stands on the ground or is in your other hand for it: the drill's board, spindle and block; and the rod, on its toggle, which is thinner the more it's worn. */
export class FireProps {
  readonly group = new THREE.Group(); private drill: THREE.Object3D; private spindle: THREE.Object3D; private rod: THREE.Object3D; private haft: THREE.Object3D; private box: THREE.Object3D;
  constructor(mat: THREE.Material) {
    const { x, z, high } = SPIN, lay = (b: Build) => { const o = b.group(); o.visible = false; this.group.add(o); return o; };
    // The board, black in its notch, with a scrap of bark under that to catch the dust.
    this.drill = lay(new Build().box(mat, [x - 0.09, 0.012, z], [0.36, 0.02, 0.085], '#b0966c').ball(mat, [x, 0.02, z], [0.021, 0.006, 0.021], '#1d1612', [0, 0, 0], 8).box(mat, [x + 0.005, 0.0125, z + 0.034], [0.012, 0.022, 0.024], '#1d1612').box(mat, [x + 0.01, 0.004, z + 0.06], [0.11, 0.004, 0.08], '#c8b79c', [0, 0.3, 0]).ball(mat, [x + 0.008, 0.009, z + 0.052], [0.02, 0.007, 0.015], '#2a1c14', [0, 0, 0], 7).box(mat, [x, high + 0.045, z], [0.115, 0.042, 0.052], '#8b6f4c', [0, 0.38, 0]));
    this.spindle = lay(new Build().log(mat, [0, 0.022, 0], [0, high + 0.03, 0], 0.0125, '#c6a878', 0.0125, 6).log(mat, [0, 0.02, 0], [0, 0.05, 0], 0.0132, '#2b1f17', 0.0128, 6).box(mat, [0.0125, 0.15, 0], [0.004, 0.2, 0.009], '#8d7048').log(mat, [0, 0.146, 0], [0, 0.172, 0], 0.0172, '#d8c9a4', 0.0172, 8)); this.spindle.position.set(x, 0, z);
    this.rod = lay(new Build().log(mat, [0, 0, 0], [0, 0, -0.175], 0.0105, '#4c4e52', 0.0105, 8)); this.haft = lay(new Build().log(mat, [0, 0, 0.045], [0, 0, -0.03], 0.0135, '#8d5a2f', 0.0125, 8)); this.box = lay(new Build().box(mat, [0, 0, 0], [0.036, 0.013, 0.052], '#9c4a2e').box(mat, [0.0185, 0, 0], [0.0015, 0.011, 0.05], '#3a2a26'));
  }
  /** `tool`: what you have in hand; `L`: your left hand (lx.. lw of the pose); `turns`: strokes so far; `thick`: the rod beside a new one. */
  show(tool: string | null, L: { lx: number; ly: number; lz: number; lu: number; lv: number; lw: number }, turns: number, thick: number) {
    this.drill.visible = this.spindle.visible = tool === 'bowdrill'; this.rod.visible = this.haft.visible = tool === 'ferro'; this.box.visible = tool === 'match'; this.group.visible = this.drill.visible || this.rod.visible || this.box.visible;
    if (tool === 'bowdrill') this.spindle.rotation.y = -Math.cos(turns * 6.283) * 9;
    if (tool === 'ferro' || tool === 'match') for (const o of [this.rod, this.haft, this.box]) { o.position.set(L.lx, L.ly, L.lz); o.quaternion.setFromUnitVectors(BACK, _v.set(L.lu, L.lv, L.lw).normalize()); }
    this.rod.scale.set(thick, thick, 0.86 + 0.14 * thick);
  }
}
const BACK = new THREE.Vector3(0, 0, -1), _v = new THREE.Vector3();
