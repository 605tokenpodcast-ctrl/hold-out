/**
 * Jobs at a fire that are shown being done: striking a light with a match, a ferro rod or a bow drill (#297), and sweeping a chimney, smothering its
 * hearth or damping it down (#298). Which it is and how it goes, stroke by stroke; the poses are in people.ts and the sounds in firenoise.ts. Looks only:
 * the rules decide how it ends, and are only asked once it's over.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Action } from '../../src/sim/state';
import { ROD_THIN } from '../../src/sim/balance';
import { recipe } from '../../src/sim/data';
import { lighter } from '../../src/sim/tinder';
import { POSE_FRAMES, type Work } from '../../src/game/work-look';
import { PUFF, type Puffs } from './fx';
import { clamp, ease, mix } from './kit';
import * as N from './firenoise';

export type Deed = 'match' | 'ferro' | 'drill' | 'sweep' | 'choke' | 'damp';
/** For how long each is shown, ms: by the clock they'd be over before they had begun (#297). */
export const LASTS: Record<Deed, number> = { match: 1300, ferro: 2500, drill: 5600, sweep: 4200, choke: 2700, damp: 1900 };
/** A new fire is laid first, for so long, ms. And how far from its middle each is done, metres: the drill's board lies clear of the stones. */
export const LAYING = 1100; export const AWAY: Record<Deed, number> = { match: 0.92, ferro: 0.92, drill: 1.18, sweep: 0.7, choke: 0.95, damp: 0.85 };
/** One stroke of each, ms: at first and by the end. */
const STROKE: Record<Deed, [number, number]> = { match: [900, 900], ferro: [640, 560], drill: [760, 430], sweep: [1050, 900], choke: [1250, 1250], damp: [1050, 1050] };

/** The one an action is, or null. */
export function deedOf(a: Pick<Action, 'id' | 'st'>, g: Game): Deed | null {
  if (a.id === 'sweep' || a.id === 'choke' || a.id === 'damp') return a.id;
  const st = a.st === undefined ? undefined : g.s.structures.find((o) => o.id === a.st), by = lighter(g);
  const lights = a.id === 'build-campfire' || (a.id === 'relight' && !(st?.coals ?? 0)) || (a.id === 'work' && st?.type === 'campfire' && recipe('campfire').minutes - st.progress <= 5);
  return !lights || !by ? null : by === 'match' ? 'match' : by === 'bow drill' ? 'drill' : 'ferro';
}
/** How it's done, for people.ts: nothing of the 2D game's own beat or sound, as this keeps both. */
export const deedWork = (d: Deed): { work: Work; tool: string } => ({ work: { pose: d === 'choke' ? 'bend' : 'kneel', frameMs: 250, hits: [], sound: null }, tool: { match: 'match', ferro: 'ferro', drill: 'bowdrill', sweep: 'broom', choke: 'snow', damp: 'stick' }[d] });

/** The rod you'd strike, as the rules pick it (tinder.ts), 0..100: the issued one till it's gone, then the spare; and in the wet the spare first. */
export function rodNow(g: Game): { left: number; spare: boolean } {
  const one = g.s.gear.rod ?? 0, two = g.s.gear.rod2 ?? 0, w = g.climate.weather, foul = !g.shelterHere() && (w === 'rain' || w === 'snow' || w === 'blizzard' || w === 'wind') || g.s.survivor.wetness > 40, spare = two > 0 && (foul || one <= 0);
  return { left: clamp(spare ? two : one, 0, 100), spare };
}
/** How thick it is beside a new one, 0..1. */
export const rodThick = (left: number) => 0.3 + 0.7 * Math.sqrt(clamp(left / 100));
/** The shower one stroke throws: how many sparks, how far they fly, how big and how white they are. Full off a new rod, failing as it wears and poor once it's worn thin; a spare's are fatter. */
export function shower(left: number, spare = false): { n: number; reach: number; size: number; white: number } {
  const k = clamp(left / 100), thin = left <= ROD_THIN, n = thin ? 4 + 5 * left / ROD_THIN : 13 + 33 * ease(ROD_THIN, 90, left);
  return { n: Math.round(n * (spare ? 1.25 : 1)), reach: thin ? 0.55 : 0.75 + 0.35 * k, size: (thin ? 0.017 : 0.022 + 0.01 * k) * (spare ? 1.2 : 1), white: thin ? 0.12 : 0.4 + 0.6 * k };
}
/** Smoke off a bow drill's board, 0..1, so far into the work: none at first, then a thread, and a good deal at the last. */
export const drillSmoke = (p: number) => ease(0.22, 1, p) ** 1.6;

const any = () => Math.random();
/** What it's done with: the air of the place it's done in, how light it is there, and what a stroke does to the hearth or lights up. */
export interface Place { puffs: Puffs; sparks: Puffs; light: number; flash(k: number): void; douse(k: number): void }
/** Where you kneel and which way you face, in the world (or the room), as people.ts has it: a place `x` to your right, `y` up, and `z` behind you. */
export const from = (root: THREE.Object3D, x: number, y: number, z: number, out: THREE.Vector3) => { const s = Math.sin(root.rotation.y), c = Math.cos(root.rotation.y); return out.set(root.position.x + x * c + z * s, root.position.y + y, root.position.z + z * c - x * s); };

/** One of them, from when it's begun till it's over. */
export class Doing {
  /** How far through a stroke it is and how many there have been, as people.ts reads them (`ms` over the four frames of a stroke). */
  ms = 0; private strokes = 0; private t = 0; private smoke = 0; private had = -1; private p = new THREE.Vector3();
  constructor(readonly deed: Deed, private g: Game, private lasts: number) { this.rod = rodNow(g); }
  private rod: { left: number; spare: boolean };
  /** How thick the rod in your hand is, 0..1. */
  get thick() { return rodThick(this.rod.left); }
  /** 0..1 of the way through. */
  get done() { return clamp(this.t / this.lasts); }
  /** What it does to a hearth, for HearthMouth (chimney.ts). */
  get mouth() { const on = this.t < this.lasts - 250; return { sweep: this.deed === 'sweep' && on ? ease(0, 600, this.t) : 0, snow: 0, ash: this.deed === 'damp' && on ? 1 : 0 }; }

  update(ms: number, root: THREE.Object3D, at: Place) {
    this.t += ms; const [a, b] = STROKE[this.deed], p = this.done; this.strokes += ms / mix(a, b, ease(0.1, 0.9, p)); this.ms = this.strokes * 250 * POSE_FRAMES;
    const n = Math.floor(this.strokes), over = this.t > this.lasts - 120;
    /** Once in each stroke, as it passes `k` of the way. */
    const hit = (k: number) => { const m = Math.floor(this.strokes - k); if (m <= this.had || over) return false; this.had = m; return m >= 0; };
    switch (this.deed) {
      case 'match': if (hit(0.42)) { N.match(); at.flash(0.5); from(root, 0.03, 0.34, -0.6, this.p); for (let i = 0; i < 7; i++) at.sparks.add(this.p.x, this.p.y, this.p.z, (any() - 0.5) * 0.5, 0.2 + any() * 0.5, (any() - 0.5) * 0.5, 0.25 + any() * 0.3, 0.03, 0.012, 1, [1, 0.7, 0.3], 1.5); } break;
      case 'ferro': {
        if (this.t < 420 || !hit(0.3)) break; // down on your knees first
        const S = shower(this.rod.left, this.rod.spare); N.scrape(this.rod.left / 100); at.flash(S.white * Math.min(1, S.n / 40));
        // Off the end of the rod, down and away into the bark, and up again off the stones.
        const o = from(root, 0.0, 0.17, -0.6, this.p), sy = Math.sin(root.rotation.y), cy = Math.cos(root.rotation.y);
        for (let i = 0; i < S.n; i++) { const x = (any() - 0.5) * 1.9 * S.reach, z = -(0.25 + any() * 1.5) * S.reach, up = (any() < 0.3 ? 0.4 : -0.5) + any() * 1.1 * S.reach, w = S.white * (0.6 + 0.4 * any()); at.sparks.add(o.x + (any() - 0.5) * 0.03, o.y, o.z + (any() - 0.5) * 0.03, x * cy + z * sy, up, z * cy - x * sy, (0.2 + any() * 0.42) * (0.6 + 0.4 * S.reach), S.size * (0.7 + 0.6 * any()), S.size * 0.35, 1, [1, 0.5 + 0.42 * w, 0.14 + 0.62 * w], 4.5); }
        break;
      }
      case 'drill': {
        if (this.t < 500) break;
        for (const k of [0.25, 0.75]) if (hitTwice(this.strokes, k, this.last)) N.drillStroke(k < 0.5, p, n);
        if (p > 0.45 && Math.floor(this.strokes / 2.2) !== Math.floor(this.last / 2.2)) N.pant(p);
        // A thread of it where the spindle meets the board, that thickens and creeps along the ground, and at the last a red speck in the dust.
        const l = at.light, m = drillSmoke(p); from(root, -0.02, 0.035, -0.5, this.p);
        for (this.smoke += ms / 1000 * 20 * m; this.smoke > 1; this.smoke--) at.puffs.add(this.p.x + (any() - 0.5) * 0.05, this.p.y, this.p.z + (any() - 0.5) * 0.05, (any() - 0.5) * 0.14, 0.2 + 0.22 * any(), (any() - 0.5) * 0.14, 1.3 + any(), 0.035, 0.16 + 0.42 * m, 0.42 + 0.3 * m, [0.86 * l, 0.87 * l, 0.9 * l], -0.04, PUFF.wisp);
        break;
      }
      case 'sweep': for (const k of [0.2, 0.7]) if (this.t > 350 && !over && hitTwice(this.strokes, k, this.last)) N.brush(k < 0.5); break;
      case 'choke': if (hit(0.62)) { from(root, 0, 0.5, -0.7, this.p); at.douse(p < 0.4 ? 1 : 0.7); N.douse(p < 0.4 ? 1 : 0.6); } break;
      case 'damp': if (hit(0.35)) N.rake(); break;
    }
    this.last = this.strokes;
  }
  private last = 0;
}
/** Whether a stroke has just passed `k` of its way. */
const hitTwice = (now: number, k: number, was: number) => Math.floor(now - k) > Math.floor(was - k);
