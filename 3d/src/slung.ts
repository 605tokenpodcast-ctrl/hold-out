/**
 * What hangs on your pack till it's wanted: the axe and the saw buckled up its back, the hatchet too, the bow down its left side and the quiver (quiver.ts) on
 * its right. Whatever a job has you take in hand comes off it there and goes back there after, so nothing is in two places, and no tool comes from nowhere.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { tool, toolsReady } from './gear';
import { bowSaw, toolShape } from './figure';
import { Build, clamp, mix } from './kit';
import type { Person } from './people';
import { quiverKey, quiverNow, quiverShape } from './quiver';

type V = [number, number, number];
const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const turned = (x: number, y: number, z: number) => new Q4().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
/** A tool lying flat on the back of the pack, head down: its edge to the left (`way` -1) or the right, leant over a little (`lean`, radians), its top nearer the pack than its foot. */
const flat = (way: number, lean: number) => new Q4().setFromAxisAngle(new V3(0, 0, 1), lean).multiply(turned(-0.15, 0, 0)).multiply(new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, -way), new V3(-way, 0, 0), new V3(0, 1, 0))));

/**
 * Where each hangs: a place on the pack from its own joint, how it lies, and how far down the thing itself that place is (metres along it: the foot of a tool rests there,
 * under the pack's back pocket). `foot`: how far it reaches below what the pack stands on, once that's set down; it's pushed up through its strap by as much.
 */
interface Place { at: V; lie: THREE.Quaternion; low: number; foot: number }
const PLACE: Record<'bow' | 'axe' | 'saw' | 'hatchet', Place> = {
  bow: { at: [-0.232, -0.13, 0.15], lie: turned(-0.05, 0, -0.07), low: 0, foot: 0.31 },
  axe: { at: [0.105, -0.455, 0.338], lie: flat(-1, -0.02), low: 0.502, foot: 0.05 },
  saw: { at: [-0.048, -0.465, 0.33], lie: flat(1, 0.02), low: 0.725, foot: 0.06 },
  hatchet: { at: [0.105, -0.35, 0.322], lie: flat(-1, -0.02), low: 0.343, foot: 0 },
};
type Kept = keyof typeof PLACE;
/** Where a tool is as the hand has just let go of it behind the hip, or is about to take it (people.ts, `drawn`), from the same joint. */
const HIP = new V3(0.2, -0.44, 0.07), HELD = new Q4().setFromRotationMatrix(new THREE.Matrix4().lookAt(new V3(), new V3(0.12, -0.75, 0.66), new V3(-0.2, -0.6, -0.75)));

/** The bow, strung, its middle at 0 and its string behind (+z): just as long and as bent as the one an act takes in hand (acts/gather.ts). */
export function bowShape(b: Build, mat: THREE.Material): Build {
  b.log(mat, [0, -0.2, 0.004], [0, -0.05, -0.003], 0.0125, '#5b371d', 0.0165, 8).log(mat, [0, -0.06, -0.003], [0, 0.045, -0.003], 0.0175, '#2a1c12', 0.0175, 8).log(mat, [0, 0.045, -0.003], [0, 0.2, 0.004], 0.0165, '#5b371d', 0.0125, 8);
  for (const s of [1, -1]) {
    const in_ = Math.cos(0.1), a = Math.sin(0.1), out = Math.cos(0.24), c = Math.sin(0.24), mid: V = [0, s * (0.185 + 0.262 * in_), 0.262 * a], tip: V = [0, mid[1] + s * 0.248 * out, mid[2] + 0.248 * c - 0.016];
    for (let i = 0; i < 3; i++) { const t = 0.045 + i * 0.09; b.box(mat, [0, s * (0.185 + t * in_), t * a - 0.0035 * (i - 1) ** 2], [mix(0.036, 0.029, i / 2), 0.096, mix(0.014, 0.012, i / 2)], i % 2 ? '#8a5b32' : '#83552e', [s * 0.1, 0, 0]); }
    for (const [t, w, d, l] of [[0.05, 0.027, 0.0115, 0.108], [0.143, 0.021, 0.0105, 0.09], [0.215, 0.0165, 0.01, 0.066]] as const) b.box(mat, [0, mid[1] + s * t * out, mid[2] + t * c], [w, l, d], '#83552e', [s * 0.24, 0, 0]);
    b.box(mat, tip, [0.014, 0.03, 0.0095], '#2a1c12', [s * -0.12, 0, 0]).log(mat, tip, [0, 0.05, 0.16], 0.0019, '#d9d2bd', 0.0019, 4);
  }
  return b;
}

/** The strap round the tools on the back of the pack, buckled at its middle, out over the saw at the left and the axe at the right: there as long as you've one of them, in its place or not. */
const strap = (saw: boolean, axe: boolean) => (b: Build, mat: THREE.Material): Build => {
  const path = [[-0.162, 0.1], ...(saw ? [[-0.182, 0.19], [-0.197, 0.283], [-0.17, 0.297], [-0.05, 0.293]] : [[-0.166, 0.19], [-0.135, 0.236], [-0.07, 0.25]]), [0.035, axe || saw ? 0.283 : 0.25], ...(axe ? [[0.085, 0.312], [0.122, 0.312], [0.158, 0.24]] : [[0.13, 0.238]]), [0.168, 0.18], [0.162, 0.1]], z = axe || saw ? 0.283 : 0.25;
  return b.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(([x, z]) => new V3(x, 0, z))), 26, 0.0032, 6).scale(1, 4.6, 1).translate(0, -0.06, 0), '#29231a').box(mat, [0.035, -0.06, z + 0.001], [0.034, 0.036, 0.006], '#777871').box(mat, [0.035, -0.06, z + 0.0025], [0.02, 0.022, 0.006], '#29231a');
};

const _s = new V3(), _p = new V3(), _h = new V3(), _q = new Q4(), ONE = new V3(1, 1, 1);
export class Slung {
  /** How far each is on its way from the hand back to its place, 1 there. */
  private home: Record<Kept, number> = { bow: 1, axe: 1, saw: 1, hatchet: 1 };

  /** Each frame, once you stand as you stand. `indoors`: there it all leans against the wall (room.ts). */
  wear(g: Game, you: Person, dt: number, indoors: boolean) {
    you.sling('quiver', quiverKey(g), 'pack', [0.212, -0.42, 0.17], [0.05, 0.4, -0.085], (b, m) => quiverShape(b, m, quiverNow(g)));
    const by = toolsReady(), saw = g.has('saw'), axe = g.has('axe') || g.has('hatchet'); you.sling('strap', indoors || !saw && !axe ? '' : `${saw}${axe}`, 'pack', [0, 0, 0], [0, 0, 0], strap(saw, axe));
    this.hang(you, 'bow', g.has('bow') && !indoors ? 'bow' : '', dt, 'gather-riser', bowShape);
    for (const k of ['axe', 'saw', 'hatchet'] as const) {
      // The axe has the place of the hatchet, if you've both: that one's in your belt, under the coat.
      this.hang(you, k, g.has(k) && !indoors && !(k === 'hatchet' && g.has('axe')) ? `${k}${by}` : '', dt, k, (b, m, made) => {
        if (by && made) return b.add(made, tool(k)); if (k === 'saw') { bowSaw(b, m); return b; } return b.add(m, toolShape(k, k === 'axe' ? 1.22 : 1.45, [0, 0, 0]));
      });
    }
  }
  /** One of them: gone while it's in your hands (`as`: what an act calls it), and drawn out and put back between there and its place. */
  private hang(you: Person, k: Kept, key: string, dt: number, as: string, make: (b: Build, mat: THREE.Material, made: THREE.Material | null) => Build) {
    const o = you.sling(k, key, 'pack', [0, 0, 0], [0, 0, 0], make); if (!o) return;
    const P: Place = PLACE[k], out = you.holds(as), bone = o.parent!; o.visible = out < 1;
    if (!o.visible) { this.home[k] = k === 'bow' ? 1 : 0; return; }
    const h = this.home[k] = Math.min(1, this.home[k] + dt / 0.26), way = Math.max(1 - h, clamp((out - 0.4) / 0.6)), w = way * way * (3 - 2 * way);
    // The pack swells and sags with what's in it (carry.ts); what's tied on it goes with its cloth, but keeps its own size.
    _s.copy(bone.scale); _p.set(0, 0, P.low).applyQuaternion(P.lie).add(_h.set(...P.at).multiply(_s)); _p.y += P.foot * you.set; if (w) { _q.copy(HELD); _p.lerp(_h.set(0, 0, k === 'axe' ? -0.17 : k === 'hatchet' ? -0.02 : 0).applyQuaternion(_q).add(HIP), w); _q.slerp(P.lie, 1 - w); } else _q.copy(P.lie);
    o.matrixAutoUpdate = false; o.matrix.compose(_p, _q, ONE).premultiply(_m.makeScale(1 / _s.x, 1 / _s.y, 1 / _s.z)); o.matrixWorldNeedsUpdate = true;
  }
}
const _m = new THREE.Matrix4();
