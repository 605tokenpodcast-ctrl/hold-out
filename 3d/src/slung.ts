/**
 * What hangs on your pack till it's wanted: the axe and the saw buckled up its back, the hatchet too, the bow down its left side and the quiver (quiver.ts) on
 * its right; or the bow slantwise across the back, with wood on your shoulder or a pack that's full. Whatever a job has you take in hand comes off it there and goes back there after, so nothing is in two places, and no tool comes from nowhere.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { tool, toolsReady } from './gear';
import { BONE, BONES, bowSaw, toolShape } from './figure';
import { Build, clamp, mix, trs } from './kit';
import type { Person } from './people';
import { quiverKey, quiverNow, quiverShape } from './quiver';

type V = [number, number, number];
const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const turned = (x: number, y: number, z: number) => new Q4().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
/** A tool lying flat on the back of the pack, head down: its edge to the left (`way` -1) or the right, leant over a little (`lean`, radians), its top nearer the pack than its foot. */
const TILT = 0.1, flat = (way: number, lean: number) => new Q4().setFromAxisAngle(new V3(0, 0, 1), lean).multiply(turned(-TILT, 0, 0)).multiply(new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, -way), new V3(-way, 0, 0), new V3(0, 1, 0))));

/**
 * Where each hangs: a place on the pack from its own joint, how it lies, and how far down the thing itself that place is (metres along it: the foot of a tool rests there,
 * under the pack's back pocket). `foot`: how far it reaches below what the pack stands on, once that's set down; it's pushed up through its strap by as much.
 */
interface Place { at: V; lie: THREE.Quaternion; low: number; foot: number }
const PLACE: Record<'bow' | 'axe' | 'saw' | 'hatchet', Place> = {
  bow: { at: [-0.232, -0.13, 0.15], lie: turned(-0.05, 0, -0.07), low: 0, foot: 0.44 },
  axe: { at: [0.105, -0.455, 0.37], lie: flat(-1, -0.02), low: 0.502, foot: 0.05 },
  saw: { at: [-0.07, -0.465, 0.342], lie: flat(-1, -0.03), low: 0.725, foot: 0.08 },
  hatchet: { at: [0.105, -0.35, 0.335], lie: flat(-1, -0.02), low: 0.343, foot: 0 },
};
type Kept = keyof typeof PLACE;
/** And the bow with wood on that shoulder, or a food bag tied on that side: slantwise across the back of it all. `bare`: with no tools there for it to lie over. */
const ACROSS = { lie: turned(-0.13, 0, 0).premultiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), -0.36)), at: new V3(0, -0.13, 0.35), bare: 0.3 };
/** Where a tool is as the hand has just let go of it behind the hip, or is about to take it (people.ts, `drawn`), from the same joint. */
const HIP = new V3(0.2, -0.44, 0.07), HELD = new Q4().setFromRotationMatrix(new THREE.Matrix4().lookAt(new V3(), new V3(0.12, -0.75, 0.66), new V3(-0.2, -0.6, -0.75)));

/** Where the pack's joint is on your back, from the chest's. */
const REST_AT = BONES[BONE.pack].at.clone().sub(BONES[BONES[BONE.pack].parent].at);

/** A length of a bow's limb with its grain running along it, lighter and darker, worn along the edges. */
function stave(size: V, seed: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(...size, 5, 4, 1), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color('#5e3f24');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / size[0], y = p.getY(i) * 30 + seed * 3, k = 0.9 + 0.09 * Math.sin(x * 19 + 0.5 * Math.sin(y)) + 0.07 * Math.sin(x * 41 + y * 0.6) - 0.3 * Math.abs(x) ** 3; col.set([c.r * k, c.g * k * 0.97, c.b * k * 0.92], i * 3); }
  return g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
/** The bow, strung, its middle at 0 and its string behind (+z): just as long and as bent as the one an act takes in hand (acts/gather.ts). */
export function bowShape(b: Build, mat: THREE.Material): Build {
  b.log(mat, [0, -0.2, 0.004], [0, -0.05, -0.003], 0.0125, '#5b371d', 0.0165, 8).log(mat, [0, -0.06, -0.003], [0, 0.045, -0.003], 0.0175, '#2a1c12', 0.0175, 8).log(mat, [0, 0.045, -0.003], [0, 0.2, 0.004], 0.0165, '#5b371d', 0.0125, 8);
  for (const s of [1, -1]) {
    const in_ = Math.cos(0.1), a = Math.sin(0.1), out = Math.cos(0.24), c = Math.sin(0.24), mid: V = [0, s * (0.185 + 0.262 * in_), 0.262 * a], tip: V = [0, mid[1] + s * 0.248 * out, mid[2] + 0.248 * c - 0.016];
    for (let i = 0; i < 3; i++) { const t = 0.045 + i * 0.09; b.add(mat, stave([mix(0.036, 0.029, i / 2), 0.096, mix(0.014, 0.012, i / 2)], i), 0xffffff, trs([0, s * (0.185 + t * in_), t * a - 0.0035 * (i - 1) ** 2], [s * 0.1, 0, 0])); }
    for (const [t, w, d, l] of [[0.05, 0.027, 0.0115, 0.108], [0.143, 0.021, 0.0105, 0.09], [0.215, 0.0165, 0.01, 0.066]] as const) b.add(mat, stave([w, l, d], t * 40), 0xffffff, trs([0, mid[1] + s * t * out, mid[2] + t * c], [s * 0.24, 0, 0]));
    b.box(mat, tip, [0.014, 0.03, 0.0095], '#2a1c12', [s * -0.12, 0, 0]).log(mat, tip, [0, 0.05, 0.16], 0.0019, '#d9d2bd', 0.0019, 4);
  }
  return b;
}

/** The strap round the tools on the back of the pack, buckled at its middle, out over the saw at the left and the axe at the right: there as long as you've one of them, in its place or not. Its ends go in between the pack and your back. */
const strap = (saw: boolean, axe: boolean) => (b: Build, mat: THREE.Material): Build => {
  const path = [[-0.118, 0.012], [-0.149, 0.026], [-0.1575, 0.09], [-0.1535, 0.18], ...(saw ? [[-0.15, 0.25], [-0.137, 0.308], [-0.1, 0.3165], [-0.03, 0.3165]] : [[-0.134, 0.237], [-0.07, 0.2525]]), [0.035, saw ? 0.3165 : axe ? 0.3 : 0.2525], ...(axe ? [[0.086, 0.346], [0.124, 0.346], [0.156, 0.25]] : [[0.13, 0.24]]), [0.1525, 0.18], [0.1515, 0.09], [0.143, 0.022], [0.118, 0.012]], z = saw ? 0.3185 : axe ? 0.302 : 0.255;
  return b.add(mat, band(path.map(([x, z]) => new V3(x, -0.06, z))), 0xffffff).box(mat, [0.035, -0.06, z + 0.001], [0.034, 0.036, 0.006], '#777871').box(mat, [0.035, -0.06, z + 0.0025], [0.02, 0.022, 0.006], '#29231a');
};
/** What keeps the saw's teeth off all that while it's carried: a length of hose, slit and pushed on over the blade, tied in three places. */
function sheath(b: Build, mat: THREE.Material) {
  b.log(mat, [0, -0.0585, -0.022], [0, -0.0585, -0.694], 0.0082, '#22231e', 0.0082, 9).box(mat, [0, -0.0495, -0.358], [0.004, 0.004, 0.672], '#131410');
  for (const z of [-0.09, -0.36, -0.63]) b.log(mat, [0, -0.0585, z + 0.006], [0, -0.0585, z - 0.006], 0.0092, '#75684d', 0.0092, 9);
}
/** Flat webbing along a path that lies level, its face out: 2.8 cm broad and 3 mm thick, ribbed, its edges worn pale. */
function band(path: THREE.Vector3[]): THREE.BufferGeometry {
  const m = 44, at = new THREE.CatmullRomCurve3(path).getSpacedPoints(m), rows = [[-0.0135, -0.0012, 1], [-0.014, 0.0006, 1.5], [-0.0128, 0.0016, 1.35], [-0.006, 0.0018, 0.95], [0.006, 0.0018, 0.95], [0.0128, 0.0016, 1.35], [0.014, 0.0006, 1.5], [0.0135, -0.0012, 1]], P: number[] = [], C: number[] = [], I: number[] = [], t = new V3(), c = new THREE.Color('#2c261c');
  at.forEach((p, i) => { t.subVectors(at[Math.min(m, i + 1)], at[Math.max(0, i - 1)]).normalize(); for (const [y, out, k] of rows) { P.push(p.x - t.z * out, p.y + y, p.z + t.x * out); const w = k * (1 + 0.12 * Math.sin(i * 2.1) * Math.sin(i * 0.7 + y * 300)); C.push(c.r * w, c.g * w, c.b * w); } });
  for (let i = 0; i < m; i++) for (let k = 0; k + 1 < rows.length; k++) { const a = i * rows.length + k, n = a + rows.length; I.push(a, a + 1, n, a + 1, n + 1, n); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('color', new THREE.Float32BufferAttribute(C, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g.toNonIndexed();
}
type Shape = (b: Build, mat: THREE.Material, made: THREE.Material | null) => Build;
/** The straps there can be, by what's under them (1 the saw, 2 the axe or the hatchet); and the tools, as they're made. */
const STRAPS = [0, 1, 2, 3].map((n) => strap((n & 1) > 0, n > 1)), NAMED = ['', 'saw', 'axe', 'both'];
const TOOLS = (['axe', 'saw', 'hatchet'] as const).map((k) => ({ k, plain: `${k}-plain`, make: ((b, m, made) => {
  if (k === 'saw') sheath(b, m); if (toolsReady() && made) return b.add(made, tool(k)); if (k === 'saw') { bowSaw(b, m); return b; } return b.add(m, toolShape(k, k === 'axe' ? 1.22 : 1.45, [0, 0, 0]));
}) as Shape }));
const NIL: V = [0, 0, 0], QUIVER: V = [0.212, -0.42, 0.17], SLANT: V = [0.05, 0.4, -0.085];

const _s = new V3(), _p = new V3(), _h = new V3(), _q = new Q4(), _l = new Q4(), ONE = new V3(1, 1, 1);
export class Slung {
  /** How far each is on its way from the hand back to its place, 1 there. */
  private home: Record<Kept, number> = { bow: 1, axe: 1, saw: 1, hatchet: 1 };

  /** How far the bow has gone from the side of the pack to across its back. */
  private across = -1;
  private quiver: Shape = (b, m) => quiverShape(b, m, quiverNow(this.g!)); private g: Game | null = null;

  /** Each frame, once you stand as you stand. `indoors`: there it all leans against the wall (room.ts). */
  wear(g: Game, you: Person, dt: number, indoors: boolean) {
    this.g = g; you.sling('quiver', quiverKey(g), 'pack', QUIVER, SLANT, this.quiver);
    const big = !indoors && g.has('axe'), small = !indoors && !big && g.has('hatchet'), saw = !indoors && g.has('saw'), n = +saw + (big || small ? 2 : 0); you.sling('strap', NAMED[n], 'pack', NIL, NIL, STRAPS[n]);
    const to = you.crowded ? 1 : 0; this.across = this.across < 0 ? to : clamp(this.across + clamp(to - this.across, -dt / 0.4, dt / 0.4));
    this.hang(you, 'bow', !indoors && g.has('bow') ? 'bow' : '', dt, 'gather-riser#1', bowShape, n > 0);
    // The axe has the place of the hatchet, if you've both: that one's in your belt, under the coat.
    const by = toolsReady(); for (const { k, plain, make } of TOOLS) this.hang(you, k, (k === 'axe' ? big : k === 'saw' ? saw : small) ? by ? k : plain : '', dt, k, make, true);
  }
  /** One of them: gone while it's in your hands (`as`: what an act calls it), and drawn out and put back between there and its place. `over`: there are tools under it. */
  private hang(you: Person, k: Kept, key: string, dt: number, as: string, make: Shape, over: boolean) {
    const o = you.sling(k, key, 'pack', NIL, NIL, make); if (!o) return;
    const P: Place = PLACE[k], out = you.holds(as), bone = o.parent!; o.visible = out < 1;
    if (!o.visible) { this.home[k] = k === 'bow' ? 1 : 0; return; }
    const h = this.home[k] = Math.min(1, this.home[k] + dt / 0.26), way = Math.max(1 - h, clamp((out - 0.4) / 0.6)), w = way * way * (3 - 2 * way), a = k === 'bow' ? this.across * this.across * (3 - 2 * this.across) : 0;
    // The pack swells and sags with what's in it (carry.ts); what's tied on it goes with its cloth, but keeps its own size.
    _s.copy(bone.scale); _h.set(P.at[0], P.at[1], P.at[2]); _l.copy(P.lie); if (over && k !== 'bow') _l.premultiply(_q.setFromAxisAngle(_p.set(1, 0, 0), TILT * (1 - _s.z))); if (a) { _h.lerp(_p.copy(ACROSS.at).setZ(over ? ACROSS.at.z : ACROSS.bare), a); _h.z += 0.07 * Math.sin(Math.PI * a); _l.slerp(ACROSS.lie, a); }
    _p.set(0, 0, P.low).applyQuaternion(_l).add(_h.multiply(_s)); _p.y += P.foot * you.set; _q.copy(_l);
    if (w) {
      // From behind your hip, wherever the pack is by then: on your back, or stood beside you.
      _l.copy(bone.quaternion).invert(); _h.set(0, 0, k === 'axe' ? -0.17 : k === 'hatchet' ? -0.02 : 0).applyQuaternion(HELD).add(HIP).add(REST_AT).sub(bone.position).applyQuaternion(_l); _p.lerp(_h, w); _q.slerp(_l.multiply(HELD), w);
    }
    o.matrixAutoUpdate = false; o.matrix.compose(_p, _q, ONE).premultiply(_m.makeScale(1 / _s.x, 1 / _s.y, 1 / _s.z)); o.matrixWorldNeedsUpdate = true;
  }
}
const _m = new THREE.Matrix4();
