/**
 * How an arm comes to what its hand has hold of. A wrist gives about forty degrees down toward the palm or back from it, thirty-five toward the little finger and hardly any toward the thumb, and a forearm turns
 * some eighty either way: with no heed paid to that, hands stood off their arms at right angles to them. So the elbow swings out or in from where it would hang, the fist rolls round the handle, and a handle
 * lies aslant across the palm, as it does in anybody's hand. Looks only.
 */
import * as THREE from 'three';
import { clamp } from './kit';

/** An arm as sculpted: how long it is above and below the elbow, and 1 for the right, -1 for the left. */
export interface Arm { sign: number; upper: number; fore: number }
/** The body it has to keep clear of: where its chest is and how that's turned. */
export interface Trunk { at: THREE.Vector3; turn: THREE.Quaternion }
const V = () => new THREE.Vector3(), rad = Math.PI / 180;
/** How far a handle lies aslant in a fist at most, toward the little finger's side and toward the thumb's (and then a shape of the glove's is pulled: fingers.ts). */
export const SLANT = 27 * rad, BACK = 6 * rad;
const e1 = V(), e2 = V(), dn = V(), pm = V(), wr = V(), el = V(), en = V(), d = V(), p = V(), f = V(), hg = V(), q = V(), q2 = V(), b0 = V(), _g = V(), _q = new THREE.Quaternion();

export class Wrist {
  /** From the wrist to the knuckles, square to the handle; how far the elbow has swung from where it would hang; and how far the handle lies aslant. */
  readonly down = V(); swing = 0; slant = 0;
  /** What came of it: the elbow, the wrist, and the way the hand points and its thumb's side looks with the slant in it. */
  readonly elbow = V(); readonly wrist = V(); readonly points = V(); readonly thumb = V(); readonly hinge = V();
  /** The bends left over, radians: toward the palm, toward the little finger, and the turn of the forearm. */
  flex = 0; aside = 0; turned = 0; private fresh = true;
  constructor(private arm: Arm, private grip: { down: number; palm: number }) {}
  /** Nothing held: next time it starts over. */
  rest() { this.fresh = true; this.slant = 0; }
  /** Seconds left in which it may still change its mind for not much: at the start of a job, on its way to where it'll be working. */
  settling = 0;

  /** How hard it is on the arm with the fist rolled to `a` (from `e1`) and the elbow swung `s`; fills in the rest. */
  private near: THREE.Vector3 | null = null;
  private cost(a: number, s: number, sh: THREE.Vector3, G: THREE.Vector3, ax: THREE.Vector3, pole: THREE.Vector3, T: Trunk, most: number, least: number, set = false): number {
    const A = this.arm; dn.copy(e1).multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)); pm.crossVectors(dn, ax).multiplyScalar(-A.sign);
    const t = this.slant, c = Math.cos(t), n = Math.sin(t); hg.copy(dn).multiplyScalar(c).addScaledVector(ax, n); // (the hand leans along the handle)
    wr.copy(G).addScaledVector(hg, -this.grip.down).addScaledVector(pm, -this.grip.palm);
    d.subVectors(wr, sh); const far = d.length(), len = clamp(far, Math.abs(A.upper - A.fore) + 0.04, (A.upper + A.fore) * 0.9985); d.divideScalar(far || 1);
    p.copy(pole).addScaledVector(d, -pole.dot(d)).normalize().applyAxisAngle(d, s);
    const k = (A.upper * A.upper + len * len - A.fore * A.fore) / (2 * A.upper * len); el.copy(sh).addScaledVector(d, k * A.upper).addScaledVector(p, Math.sqrt(Math.max(0, 1 - k * k)) * A.upper); en.copy(sh).addScaledVector(d, len);
    f.subVectors(en, el).normalize(); const along = f.dot(ax), flex = Math.atan2(f.dot(pm), f.dot(dn)), all = Math.asin(clamp(along, -1, 1)), lean = clamp(all * 0.7, -least, most), aside = all - lean;
    hg.crossVectors(p, d); q.copy(pm).addScaledVector(f, -pm.dot(f)); b0.copy(hg).addScaledVector(f, -hg.dot(f)).multiplyScalar(-A.sign); const turned = Math.atan2(q2.crossVectors(b0, q).dot(f), q.dot(b0));
    // Clear of the ribs, and of the coat over them.
    q.subVectors(el, T.at).applyQuaternion(_q); let inside = q.y > -0.3 && q.y < 0.24 ? Math.max(0, 1 - (q.x / 0.25) ** 2 - (q.z / 0.2) ** 2) : 0;
    for (const t of FORE) { q.copy(el).lerp(en, t).sub(T.at).applyQuaternion(_q); if (q.y > -0.34 && q.y < 0.24) inside += Math.max(0, 1 - (q.x / 0.23) ** 2 - (q.z / 0.2) ** 2); }
    if (set) { this.elbow.copy(el); this.wrist.copy(en); this.hinge.copy(hg); this.flex = flex; this.aside = aside; this.turned = turned; this.want = lean; }
    return (flex / (38 * rad)) ** 2 + (aside / ((aside > 0 ? 24 : 15) * rad)) ** 2 + (s / (70 * rad)) ** 2 + (Math.max(0, Math.abs(turned) - 70 * rad) / (20 * rad)) ** 2 + (Math.max(0, el.y - this.high - 0.03) / 0.13) ** 2 + inside * 9 + (Math.abs(far - len) / 0.005) ** 2 + (this.near ? (1 - dn.dot(this.near)) * 3 : 0);
  }
  private want = 0; private goal = V(); private to = 0; /** How high the elbow is where it would hang: it's tiring to hold it up over that. */ private high = 9;

  /**
   * From the shoulder `sh` to a fist at `G` round something that runs along `ax` to the thumb's side, the elbow hanging toward `pole`. `held`: whether there's something in it: an empty hand turns with the
   * arm as far as it likes, and what it's about looks no different. `near`: how what's in it was laid in the fist, for what has more to it than a handle. `dt` 0: at once.
   */
  solve(sh: THREE.Vector3, G: THREE.Vector3, ax: THREE.Vector3, pole: THREE.Vector3, T: Trunk, held: boolean, dt: number, near: THREE.Vector3 | null = null) {
    this.near = near;
    _q.copy(T.turn).invert(); const most = held ? SLANT : 60 * rad, least = held ? BACK : 45 * rad;
    if (this.fresh) { this.goal.subVectors(G, sh); this.to = 0; this.slant = 0; }
    const face = (v: THREE.Vector3) => { e1.copy(v).addScaledVector(ax, -v.dot(ax)); if (e1.lengthSq() < 1e-4) e1.set(ax.y, ax.z, ax.x).cross(ax); e1.normalize(); e2.crossVectors(ax, e1); };
    // The easiest way there is: on from the last one; or quite another, if that's a good deal easier by now.
    const ask = (x: number, y: number) => this.cost(x, y, sh, G, ax, pole, T, most, least); face(this.goal); this.high = 9; ask(0, 0); this.high = el.y; let a = 0, s = this.to, best = ask(a, s);
    if (this.fresh) best = 1e9; for (let i = 0; i < 8; i++) for (const y of SWINGS) { const v = ask(i * Math.PI / 4, y); if (v < best - (this.fresh ? 0 : this.settling > 0 ? 0.25 : 1.2)) { best = v; a = i * Math.PI / 4; s = y; } }
    for (let step = 0.24; step > 0.006; step *= 0.5) for (let n = 0; n < 2; n++) {
      let moved = false; for (const [x, y] of WAYS) { const v = ask(a + x * step, s + y * step); if (v < best - 1e-7) { best = v; a += x * step; s += y * step; moved = true; break; } } if (!moved) break;
    }
    this.goal.copy(e1).multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)); this.to = s;
    // And there no quicker than an arm turns.
    if (!this.fresh && dt > 0) { const k = 1 - Math.exp(-dt * 20), r = dt * 12; _g.copy(this.goal); face(this.down); a = clamp(Math.atan2(_g.dot(e2), _g.dot(e1)) * k, -r, r); s = this.swing + clamp((s - this.swing) * k, -r, r); }
    this.settling -= dt; const settle = () => this.cost(a, s, sh, G, ax, pole, T, most, least, true), quick = this.fresh || dt <= 0; settle(); this.slant += quick ? this.want - this.slant : clamp((this.want - this.slant) * (1 - Math.exp(-dt * 18)), -dt * 8, dt * 8);
    settle(); this.down.copy(dn); this.swing = s; this.fresh = false;
    const c = Math.cos(this.slant), n = Math.sin(this.slant); this.points.copy(dn).multiplyScalar(c).addScaledVector(ax, n); this.thumb.copy(ax).multiplyScalar(c).addScaledVector(dn, -n);
  }
}
/** Where along the forearm it's looked at. */
const FORE = [0.3, 0.6];
const SWINGS = [-0.7, 0, 0.7];
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]] as const;
