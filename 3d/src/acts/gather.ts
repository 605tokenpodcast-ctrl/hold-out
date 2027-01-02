/** Gathering and looking: berries, mushrooms, roots, stones, moss, bark, pitch, boughs and sticks, a blaze on a tree; an arrow that's lost, a place to camp, a photograph; and the hunter's part: bow, slingshot and horn. */
import * as THREE from 'three';
import { between, bump, down, hand, path, ramp, smooth, swell, tool, type Act, type Clock, type Hands } from '../acts';
import { BENT, tool as toolOf } from '../gear';
import type { Hold } from '../hold';
import { Build, clamp, mix, trs } from '../kit';
import { goodArrow } from '../quiver';
import type { Job } from './index';
import type { Make } from './props';
import type { Stuffs } from './stuff';
import { rising } from './wood';

type V = [number, number, number];
const plus = (a: readonly number[], b: readonly number[], k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: readonly number[]): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const three = (a: number[], i = 0): V => [a[i], a[i + 1], a[i + 2]];
/** How far through getting to it you are, 0..1, by the clock: what comes out of a pocket does so even if you're already down. */
const since = (c: Clock, into: number) => clamp(c.t * 1000 / into);
/** Where a hand finds the coat's side pocket and the breast one, however the back is bent (nearly). */
const pocket = (h: Hold, s: 1 | -1): V => [s * 0.2 + h.px, h.py + 0.03 + 0.04 * h.lean, h.pz - 0.1 - 0.12 * h.lean], breast = (h: Hold): V => [-0.05, h.py + 0.32, h.pz - 0.17 - 0.3 * h.lean];

/** Turned about z, then x, then y, as the figure's joints are (people.ts). */
const turned = (v: V, x: number, y: number, z: number): V => { const a = v[0] * Math.cos(z) - v[1] * Math.sin(z), b = v[0] * Math.sin(z) + v[1] * Math.cos(z), c = b * Math.sin(x) + v[2] * Math.cos(x); return [a * Math.cos(y) + c * Math.sin(y), b * Math.cos(x) - v[2] * Math.sin(x), c * Math.cos(y) - a * Math.sin(y)]; };
/** Where a shoulder is, held so. */
function shoulder(h: Hold, s: number): V {
  const p = turned([0, 0.1, 0], -h.ppitch - h.lean * 0.3, h.pyaw, h.proll), q = turned([0, 0.15, 0.01], -h.lean * 0.62, (h.pyaw + h.twist) / 2, h.roll * 0.5), r = turned([s * 0.182, 0.205, 0.002], -h.lean, h.twist, h.roll);
  return [h.px + p[0] + q[0] + r[0], h.py + p[1] + q[1] + r[1], h.pz + p[2] + q[2] + r[2]];
}
/** Nobody works with an arm that won't reach: the back goes over, and the hips down after it, till both hands are where they're wanted. Goes last in a pose. */
function stretch(h: Hold, x: Hands, most = 1.5) {
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1, on = s > 0 ? h.gR : h.gL; if (on < 0.02) continue;
    const S = shoulder(h, s), to: V = s < 0 ? [h.lx, h.ly, h.lz] : x.tool ? [h.tx, h.ty, h.tz] : [h.rx, h.ry, h.rz], d = plus(to, S, -1), l = Math.hypot(...d), over = Math.max(0, l - 0.6) * on * on; if (over < 1e-4) continue;
    const w = unit(d); h.lean += 0.02; const J = plus(shoulder(h, s), S, -1); h.lean -= 0.02; const g = (J[0] * w[0] + J[1] * w[1] + J[2] * w[2]) / 0.02;
    h.lean += Math.max(0, Math.min(over * Math.max(0, g) / (g * g + 0.04), most - h.lean)); h.py += w[1] * over * 0.3; h.pz += w[2] * over * 0.25;
  }
}
/** A tool in the right hand alone, and that hand on it from the moment it's out. */
const wield = (h: Hold, x: Hands, kind: string, at: V, dir: V, edge: V, up = 0, left = NaN) => { tool(h, x, kind, plus(at, dir, -up), dir, edge, [left, -up]); h.gR = 1; h.rx = at[0]; h.ry = at[1]; h.rz = at[2]; };
/** And let go of, to be put away behind the hip. */
const stow = (h: Hold, x: Hands) => { x.tool = null; h.gR = 0; };
/** Turned `t` round something long that lies along `a`: what to give a thing for its `dir` and `up`, if it's long along its x. */
const about = (a: V, t: number): { dir: V; up: V } => { const e = unit([-a[2], 0, a[0]]), f: V = [a[1] * e[2] - a[2] * e[1], a[2] * e[0] - a[0] * e[2], a[0] * e[1] - a[1] * e[0]], c = Math.cos(t), s = Math.sin(t); return { dir: [e[0] * c + f[0] * s, e[1] * c + f[1] * s, e[2] * c + f[2] * s], up: [f[0] * c - e[0] * s, f[1] * c - e[1] * s, f[2] * c - e[2] * s] }; };

// ---- What's in the hands

/** Turned about y, open, from [radius, height] places; both faces of it seen. */
const lathe = (b: Build, m: THREE.Material, pts: [number, number][], color: string, at?: THREE.Matrix4, sides = 14) => b.add(m, new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides), color, at);
const RED = ['#8f1419', '#780e14', '#9c2024'];
/** So many berries heaped on a floor `r` wide. */
const heap = (b: Build, m: THREE.Material, n: number, r: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = r * Math.sqrt(i / n), k = 0.0088 + 0.001 * (i % 3); b.ball(m, [Math.cos(a) * d, (1 - (d / r) ** 2) * r * 0.45, Math.sin(a) * d], [k, k, k], RED[i % 3], [0, 0, 0], 5); } return b; };
const fold = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
/** A spruce bough, its cut end at the hand and its tip ahead, drooping: cards of the trees' own picture, or plain sprays without it. */
function bough(S: Stuffs, w: number, l: number): Build {
  const b = new Build().log(S.bark, [0, 0, 0.1], [0, -0.01, -l * 0.55], 0.011, '#6d5a44', 0.005, 6);
  if (S.bough) for (const [x, turn, k, dip] of [[0, 0, 1, 0], [0.02, 0.42, 0.72, -0.1], [-0.02, -0.45, 0.68, -0.12]] as const) b.bough(S.bough, [x, 0.004, -0.04 - 0.1 * (1 - k)], w * k, l * k, '#a0aa8f', [-Math.PI / 2 - 0.1 + dip, turn, 0], 0.32);
  else for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.log(S.plain, [0, 0, -0.06 - i * l * 0.09], [s * w * 0.42 * (1 - i / 11), -0.03, -0.2 - i * l * 0.09], 0.02, i % 2 ? '#3c5230' : '#34482b', 0.004, 4);
  return b;
}
/** A dead branch along the hand's -z, `l` long about its middle, with what's left of its twigs; `snapped`: broken white at its near end. */
function branch(S: Stuffs, l: number, snapped: boolean): Build {
  const b = new Build(), h = l / 2, r = 0.017; b.log(S.bark, [0, 0, h], [0.012, 0.006, 0], r, '#8f8578', r * 0.92, 8).log(S.bark, [0.012, 0.006, 0], [-0.006, 0, -h], r * 0.92, '#8f8578', r * 0.6, 8);
  for (const [t, x, y, k] of [[-0.55, 0.06, 0.05, 0.1], [0.12, -0.07, 0.03, 0.07], [0.5, 0.05, -0.05, 0.08]] as const) b.log(S.bark, [0.004, 0, t * h], [x, y, t * h - k], 0.007, '#857b6e', 0.003, 5);
  if (snapped) for (let i = 0; i < 6; i++) { const a = i * 1.05; b.log(S.wood, [Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, h - 0.01], [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, h + 0.02 + 0.02 * ((i * 7) % 3)], 0.006, '#e8cf9c', 0.001, 4); }
  return b;
}
/** The dashes birch bark has across it, on a round of it `r` wide, from `a` to `b` round. */
const dashes = (b: Build, m: THREE.Material, r: number, high: number, from: number, to: number, n: number, color = '#3a3029') => { for (let i = 0; i < n; i++) { const o = (k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, a = mix(from, to, o(1) * 0.86 + 0.07), y = (o(2) - 0.5) * high * 0.94, w = 0.012 + 0.03 * o(3) ** 2; b.box(m, [Math.sin(a) * r, y, Math.cos(a) * r], [w, 0.0028, 0.0012], color, [0, a, 0]); } return b; };
const WHITE = '#d9d2c4', TAN = '#c79a63', CANVAS = '#7d6f4e';

export const props: Record<string, Make> = {
  // A little canvas bag held open by its rim: that's at the origin, and the rest hangs below.
  'gather-pouch': (S) => lathe(new Build(), S.cloth, [[0, -0.145], [0.045, -0.14], [0.063, -0.105], [0.064, -0.06], [0.056, -0.02], [0.062, 0.002], [0.058, 0.004], [0.052, -0.02], [0.057, -0.06], [0.056, -0.1], [0, -0.128]], CANVAS, trs([0, 0, 0], [0, 0, 0], [1.08, 1, 0.86])).add(S.cloth, new THREE.TorusGeometry(0.056, 0.0028, 4, 16).rotateX(Math.PI / 2).scale(1.08, 1, 0.86), '#cbb98a', trs([0, -0.019, 0])).log(S.cloth, [0.06, -0.019, 0], [0.074, -0.075, 0.01], 0.0026, '#cbb98a', 0.0022, 4),
  'gather-heap': (S) => heap(new Build(), S.plain, 15, 0.046),
  'gather-few': (S) => heap(new Build(), S.plain, 6, 0.018),
  // Cap up, its foot at the origin.
  'gather-shroom': (S) => lathe(lathe(lathe(new Build(), S.plain, [[0, 0.079], [0.02, 0.077], [0.036, 0.068], [0.045, 0.053], [0.0435, 0.048]], '#bd5f2a', undefined, 16), S.plain, [[0.0435, 0.048], [0.03, 0.0505], [0.012, 0.047]], '#e9b77c', undefined, 16), S.plain, [[0.0125, 0.05], [0.0115, 0.028], [0.0145, 0.004], [0.012, 0], [0, 0.001]], '#e8dcc4', undefined, 9),
  // A cattail out of the mud, held at the foot of its stalk: the fat pale root across it below (+z), and its leaves going up (-z).
  'gather-root': (S) => {
    const b = new Build(); b.log(S.plain, [-0.13, 0.01, 0.075], [-0.02, 0, 0.055], 0.017, '#a58a64', 0.021, 8).log(S.plain, [-0.02, 0, 0.055], [0.1, -0.012, 0.07], 0.021, '#b39870', 0.018, 8).log(S.plain, [0.1, -0.012, 0.07], [0.17, 0.004, 0.06], 0.018, '#a58a64', 0.005, 7).log(S.plain, [0, 0, 0.06], [0, 0, -0.16], 0.0175, '#d6cfa8', 0.014, 8);
    for (let i = 0; i < 9; i++) { const x = -0.11 + i * 0.03; b.log(S.plain, [x, 0, 0.075], [x + 0.02 * ((i % 3) - 1), 0.02 * ((i % 2) * 2 - 1), 0.12 + 0.015 * (i % 4)], 0.0028, '#6a5137', 0.0008, 3); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05, l = 0.62 + 0.09 * ((i * 5) % 4), x = Math.cos(a), y = Math.sin(a), was: V = [x * 0.009, y * 0.009, -0.13], mid: V = [x * 0.03, y * 0.03, -0.13 - l * 0.55]; b.log(S.plain, was, mid, 0.0085, i % 2 ? '#7d8446' : '#969256', 0.0075, 3).log(S.plain, mid, [x * 0.12, y * 0.12, -0.13 - l], 0.0075, i % 2 ? '#8f8c50' : '#b09f63', 0.001, 3); }
    return b;
  },
  'gather-stone': (S) => new Build().ball(S.plain, [0, 0, 0], [0.135, 0.098, 0.112], '#5b5449', [0.1, 0.4, 0], 12, 0.2, 11),
  // A mat of moss rolled up, green on the outside of the turn and black earth showing at the ends and the loose edge, lying along x.
  'gather-moss': (S) => {
    const g = new THREE.LatheGeometry([[0, -0.19], [0.046, -0.192], [0.064, -0.17], [0.069, -0.1], [0.061, -0.03], [0.07, 0.05], [0.063, 0.115], [0.067, 0.17], [0.047, 0.193], [0, 0.19]].map(([r, y]) => new THREE.Vector2(r, y)), 13), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.09 * Math.sin(y * 71 + Math.atan2(z, x) * 3) * Math.sin(y * 37 - Math.atan2(z, x) * 2 + 1); P.setX(i, x * k); P.setZ(i, z * k); } g.computeVertexNormals();
    const b = new Build().add(S.plain, g.rotateZ(Math.PI / 2), '#343a22');
    for (let i = 0; i < 12; i++) { const a = i * 2.4, x = -0.16 + i * 0.029, k = 0.017 + 0.006 * (i % 3); b.ball(S.plain, [x, Math.cos(a) * 0.057, Math.sin(a) * 0.057], [k * 1.5, k, k], ['#3f4629', '#2b2418', '#4a4d2c'][i % 3], [a, 0, 0], 5, 0.25, i + 1); }
    for (const e of [-1, 1]) for (const [r, c, d] of [[0.052, '#251c14', 0.194], [0.036, '#363d24', 0.196], [0.022, '#251c14', 0.198]] as const) b.log(S.plain, [e * 0.17, 0, 0], [e * d, 0, 0], r, c, r, 10);
    for (let i = 0; i < 9; i++) { const x = -0.15 + i * 0.038, a = 2 + (i * 1.7) % 1.6; b.log(S.plain, [x, Math.cos(a) * 0.06, Math.sin(a) * 0.06], [x + 0.014 * ((i % 3) - 1), Math.cos(a + 0.3) * 0.105, Math.sin(a + 0.3) * 0.105], 0.0024, '#43331f', 0.0006, 3); }
    return b;
  },
  'gather-camera': (S) => new Build().box(S.plain, [0, 0, 0], [0.104, 0.066, 0.034], '#2b2f36').box(S.plain, [0, 0.0335, 0], [0.104, 0.006, 0.034], '#9aa1a5').box(S.plain, [0, 0, 0.0175], [0.07, 0.048, 0.002], '#41616e').log(S.plain, [0.012, -0.002, -0.016], [0.012, -0.002, -0.032], 0.023, '#8f979c', 0.0215, 14).log(S.plain, [0.012, -0.002, -0.032], [0.012, -0.002, -0.0335], 0.0165, '#0c1014', 0.0165, 12).box(S.plain, [-0.034, 0.0385, 0], [0.016, 0.006, 0.012], '#b8432c'),
  // The slingshot, its handle through the fist and its fork along -z; and its rubber, in several lengths of the one thickness.
  'gather-fork': (S) => { const b = new Build().log(S.plain, [0, 0, 0.055], [0, 0, -0.055], 0.0125, '#7b5a37', 0.0115, 9); for (const s of [-1, 1]) b.log(S.plain, [0, 0, -0.045], [s * 0.03, 0, -0.085], 0.0105, '#86643f', 0.0095, 8).log(S.plain, [s * 0.03, 0, -0.085], [s * 0.04, 0, -0.14], 0.0095, '#86643f', 0.009, 8).ball(S.plain, [s * 0.04, 0, -0.14], [0.009, 0.009, 0.006], '#c7ab7c', [0, 0, 0], 7).log(S.plain, [s * 0.039, 0, -0.127], [s * 0.039, 0, -0.119], 0.0115, '#2b2622', 0.0115, 8); return b; },
  ...Object.fromEntries([0, 1, 2, 3, 4].map((k) => [`gather-band${k}`, (S: Stuffs) => new Build().log(S.plain, [0, 0, 0], [0, 0, -0.1 * 1.6 ** k], 0.0024, '#b98b45', 0.0024, 5)])),
  'gather-sling': (S) => new Build().ball(S.hide, [0, 0, 0], [0.019, 0.011, 0.006], '#5a3f28', [0, 0, 0], 8).ball(S.plain, [0, 0, -0.007], [0.0085, 0.0085, 0.0085], '#8a8478', [0, 0, 0], 6),
  // The bow in its parts, since it bends: the handle (its top toward -z, the string toward +y), a limb from its foot, half of the string.
  'gather-riser': (S) => S.tool ? new Build().add(S.tool, toolOf('bowgrip')) : new Build().log(S.plain, [0, -0.004, 0.2], [0, 0.003, 0.06], 0.0125, '#5b371d', 0.0155, 9).log(S.hide, [0, 0.003, 0.06], [0, 0.003, -0.045], 0.0175, '#2a1c12', 0.0175, 9).log(S.plain, [0, 0.003, -0.045], [0, -0.004, -0.2], 0.0165, '#5b371d', 0.0125, 9),
  'gather-limb': (S) => { const b = new Build(); if (S.tool) return b.add(S.tool, toolOf('bowlimb')); for (let i = 0; i < 3; i++) b.box(S.plain, [0, 0.0035 * (i - 1) ** 2, -0.045 - i * 0.09], [mix(0.036, 0.029, i / 2), mix(0.014, 0.012, i / 2), 0.096], i % 2 ? '#8a5b32' : '#83552e', [0.03 * (i - 1), 0, 0]); return b; },
  'gather-limbtip': (S) => { const b = new Build(); if (S.tool) return b.add(S.tool, toolOf('bowtip')); for (const [z, y, w, d, l, t] of [[-0.05, 0.001, 0.027, 0.0115, 0.108, 0.03], [-0.143, 0.001, 0.021, 0.0105, 0.09, -0.04], [-0.215, -0.007, 0.0165, 0.01, 0.066, -0.2], [-0.253, -0.018, 0.014, 0.0095, 0.03, -0.36]] as const) b.box(S.plain, [0, y, z], [w, d, l], z < -0.25 ? '#2a1c12' : '#83552e', [t, 0, 0]); return b; },
  'gather-string': (S) => S.tool ? new Build().add(S.tool, toolOf('bowstring')) : new Build().log(S.plain, [0, 0, 0], [0, 0, -0.5], 0.0019, '#d9d2bd', 0.0019, 4),
  'gather-arrow': (S) => goodArrow(S.plain),
  // The moose horn: a sheet of birch bark rolled into a cone and stitched with root, narrow end at the origin.
  'gather-horn': (S) => { const b = new Build(); lathe(b, S.plain, [[0.0125, 0], [0.0155, 0.02], [0.034, 0.18], [0.061, 0.37], [0.059, 0.37], [0.032, 0.18], [0.0125, 0.01]], '#c08f56', fold.clone(), 16); for (const [z, r] of [[0.03, 0.0175], [0.2, 0.0375], [0.35, 0.059]] as const) b.log(S.plain, [0, 0, -z + 0.004], [0, 0, -z - 0.004], r + 0.0012, '#4b3420', r + 0.0022, 14); for (let i = 0; i < 8; i++) { const z = 0.055 + i * 0.037, r = 0.0125 + z * 0.128; b.box(S.plain, [r * 0.75, r * 0.68, -z], [0.014, 0.0025, 0.004], '#4b3420', [0.12, 0, -0.8]); } return b; },
  // A pinch of spruce tips, and a bough: one to hold while you pick from it, one to cut and carry.
  'gather-tip': (S) => { const b = new Build(); for (let i = 0; i < 7; i++) { const a = i * 0.9, z = -0.012 - (i % 3) * 0.012; b.log(S.plain, [0, 0, z + 0.014], [Math.cos(a) * 0.014, Math.sin(a) * 0.014, z - 0.012], 0.0042, i % 2 ? '#86a34c' : '#6f8f42', 0.0012, 4); } return b; },
  'gather-sprig': (S) => bough(S, 0.42, 0.5),
  'gather-bough': (S) => bough(S, 0.62, 0.95),
  // A tin for the pitch, its rim at the origin; what's in it; and a lump on the blade.
  'gather-tin': (S) => lathe(new Build(), S.plain, [[0, -0.056], [0.036, -0.056], [0.037, -0.054], [0.037, 0], [0.0345, 0.0005], [0.0345, -0.052], [0, -0.052]], '#9ba2a5', undefined, 16),
  'gather-pitch': (S) => new Build().ball(S.plain, [0, 0, 0], [0.028, 0.013, 0.028], '#b9782a', [0, 0, 0], 9, 0.25, 3).ball(S.plain, [0.008, 0.009, -0.006], [0.013, 0.009, 0.011], '#d9a44a', [0, 0, 0], 6, 0.2, 8),
  // Birch bark, standing along y, its hollow to +z: a sheet as it springs off the trunk; half curled; and rolled up.
  'gather-bark': (S) => curl(S, 0.14, 1.9, 20), 'gather-curl': (S) => curl(S, 0.062, 4.2, 14), 'gather-scroll': (S) => curl(S, 0.036, 6.0, 9, curl(S, 0.026, 5.6, 0)),
  'gather-stick': (S) => branch(S, 0.92, false),
  'gather-half': (S) => branch(S, 0.46, true),
};
/** Birch bark bent `r` round, `arc` of a whole turn, white out and tan in, its middle at the origin's -z side. */
function curl(S: Stuffs, r: number, arc: number, n: number, b = new Build()): Build {
  const at = trs([0, 0, r > 0.1 ? r : 0]), round = (q: number) => new THREE.CylinderGeometry(q, q, 0.44, r > 0.1 ? 12 : 16, 1, true, Math.PI - arc / 2, arc); b.add(S.plain, round(r), WHITE, at).add(S.plain, round(r - 0.0028), TAN, at);
  if (n) b.add(S.plain, dashes(new Build(), S.plain, r + 0.0005, 0.44, Math.PI - arc / 2, Math.PI + arc / 2, n).geo(S.plain), 0xffffff, at); return b;
}

// ---- The jobs

/** On one knee before the bush, a bag held open under the twigs in the left hand; the right goes in among them, rakes a sprayful off into the palm, and lets it down into the bag. */
const berries: Act = {
  into: 560, beat: 620, out: 1000, least: 3, most: 4, spot: [0.03, 0.52, -0.66], low: 'knee',
  start: [{ at: 0.3, what: 'reach', k: 0.6, say: 'cloth' }, { at: 0.6, what: 'shift', k: 0.6 }], beats: [{ at: 0.24, what: 'reach', k: 0.5 }, { at: 0.5, what: 'free', k: 0.8, say: 'leaf' }], end: [{ at: 0.3, what: 'reach', k: 0.3, say: 'cloth' }, { at: 0.5, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const g = since(c, this.into), u = c.u, v = c.vary(1), w = c.vary(2), in_ = swell(0.05, 0.4, 0.5, 0.82, u);
    down(h, 'knee', c.go, { lean: 0.56, nod: 0.62, twist: 0.08 }); h.lean += 0.07 * in_ * c.go; h.twist += 0.13 * in_ * c.go; h.px += 0.02 * in_; h.turn = (0.02 - 0.12 * v * in_) * c.go; h.nod -= 0.12 * in_ * (0.5 + w) * c.go; h.pyaw = 0.04 * in_;
    // The bag: out of the pocket, under the twigs, dipping a little with each handful, drawn shut and put away.
    const P = pocket(h, -1), O: V = [-0.1 + 0.05 * in_ + 0.02 * v, 0.6 + 0.02 * in_ - 0.012 * bump(0.88, 0.05, u), -0.47 - 0.05 * in_], q = c.over ? smooth((c.over - 0.12) / 0.34) : 1 - smooth((g - 0.32) / 0.5), L = between(O, P, q);
    hand(h, 'L', L, [0.55, 0.12, -0.8], c.over ? 1 - ramp(0.55, 0.85, c.over) : ramp(0, 0.3, g), 0.12 + 0.3 * q, 0.15);
    const s = c.over ? 1 - ramp(0.36, 0.47, c.over) : ramp(0.3, 0.46, g), bag = plus(L, [0.05, -0.01, -0.03]); if (s > 0.02) x.props.push({ what: 'gather-pouch', at: bag, size: 0.3 + 0.7 * s });
    const full = (c.n + (u > 0.9 ? 1 : 0)) / c.of; if (full > 0 && s > 0.6) x.props.push({ what: 'gather-heap', at: plus(bag, [0, -0.062 + 0.034 * full, 0]), size: 0.8 + 0.3 * full });
    // The other: in, a pull back toward you as the fingers close, over the bag, and open.
    const N: V = [0.09 + 0.1 * v, 0.62 + 0.13 * w, -0.76 - 0.02 * v], over: V = plus(bag, [0.03, 0.075, 0.015]);
    const [a, b] = path(u, [[0, 0, 0], [0.36, 1, 0], [0.44, 1, 0.1], [0.55, 0.78, 1], [0.8, 0, 0.3], [1, 0, 0]]), R = plus(between(over, N, a), [0.02, -0.05, 0.05], b * a), shut = path(u, [[0, 0.75], [0.28, 0.85], [0.42, 0.25], [0.55, 0.08], [0.82, 0.1], [0.9, 0.8], [1, 0.75]])[0];
    hand(h, 'R', R, unit([-0.75 + 0.45 * a, 0.35 + 0.5 * a, -0.55]), c.over ? 1 - ramp(0.2, 0.5, c.over) : ramp(0.35, 1, g), shut, 0.25 - 0.1 * a);
    if (!c.over && u > 0.45 && u < 0.94) x.props.push({ what: 'gather-few', at: u < 0.85 ? undefined : plus(over, [-0.025, -0.045 - 14 * (u - 0.85) ** 2, 0]), ...(u < 0.85 ? { hand: 'R' as const, at: [-0.035, -0.012, -0.012] as V } : {}), size: 0.85 });
    stretch(h, x); rising(h, c);
  },
};

/** On a knee over the clump: one is taken by its cap, cut off at the foot with the knife (or twisted out of the moss), turned over to see its gills, and goes in the pocket. */
const shroom = (knife: boolean): Act => ({
  into: 500, beat: 1180, out: 850, least: 1, most: 1, spot: [-0.02, 0.05, -0.6], low: 'knee',
  start: [{ at: 0.75, what: 'shift', k: 0.6 }], beats: knife ? [{ at: 0.08, what: 'grab', k: 0.3 }, { at: 0.2, what: 'pull', k: 0.5, say: 'slice' }, { at: 0.95, what: 'reach', k: 0.6, say: 'cloth' }] : [{ at: 0.08, what: 'grab', k: 0.4 }, { at: 0.2, what: 'dig', k: 0.3 }, { at: 0.32, what: 'free', k: 0.6, say: 'grass' }, { at: 0.95, what: 'reach', k: 0.6, say: 'cloth' }], end: [{ at: 0.35, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), up = ramp(0.3, 0.52, u), look = swell(0.4, 0.55, 0.72, 0.86, u);
    down(h, 'knee', c.go, { py: 0.47, fzL: -0.26, lean: mix(1.16, 0.62, up), nod: mix(0.72, 0.6, up) + 0.12 * ramp(0.76, 0.94, u) }); h.roll = 0.04 * (1 - up) * c.go; h.turn = (0.05 + 0.1 * look + 0.2 * ramp(0.78, 0.95, u)) * c.go; h.tilt = 0.12 * look; h.twist = (0.12 - 0.1 * up) * c.go;
    // The left hand has the cap from above, lifts it, turns it over before the eyes, and takes it to the pocket.
    const P = pocket(h, -1), [lx, ly, lz] = path(u, [[0, -0.045, 0.17, -0.585], [0.08, -0.04, 0.135, -0.59], [0.28, -0.045, 0.14, -0.585], [0.36, -0.06, 0.24, -0.55], [0.56, -0.05, 0.6, -0.44], [0.74, -0.055, 0.6, -0.42], [0.97, ...P], [1, ...P]]);
    const [tu, tv, tw] = path(u, [[0, 0.75, 0.05, -0.65], [0.36, 0.75, 0.05, -0.65], [0.56, 0.3, 0.9, 0.1], [0.74, 0.1, 0.95, 0.3], [0.97, 0.7, 0.1, -0.7], [1, 0.7, 0.1, -0.7]]);
    hand(h, 'L', [lx, ly, lz], [tu, tv, tw], c.over ? 1 - ramp(0.05, 0.4, c.over) : ramp(0.2, 0.95, g), path(u, [[0, 0.7], [0.1, 0.35], [0.97, 0.35], [1, 0.6]])[0]);
    if (u > 0.27 && u < 0.985 && !c.over) x.props.push({ what: 'gather-shroom', hand: 'L', at: [0.05, -0.05, 0.005], dir: [0, 0, -1], up: [-0.9, 0.45, 0], size: u > 0.9 ? mix(1, 0.4, ramp(0.9, 0.98, u)) : 1 });
    if (knife) { // The blade in flat at the foot of it, and drawn through toward you.
      const [a, b, d] = path(u, [[0, 0.17, 0.12, -0.45], [0.12, 0.1, 0.06, -0.5], [0.3, 0.11, 0.065, -0.4], [0.5, 0.2, 0.3, -0.36], [1, 0.2, 0.34, -0.34]]);
      wield(h, x, 'knife', [a, b, d], unit([-0.8, 0.02 - 0.3 * up, -0.58]), unit([0.55, -0.1, -0.8]));
      if (c.over > 0.1) stow(h, x);
    } else hand(h, 'R', path(u, [[0, 0.06, 0.1, -0.5], [0.14, 0.035, 0.07, -0.55], [0.3, 0.04, 0.075, -0.54], [0.5, 0.05, 0.5, -0.42], [0.74, 0.05, 0.52, -0.4], [1, 0.15, 0.55, -0.3]]) as V, unit(path(u, [[0, -0.9, 0.1, -0.4], [0.12, -0.9, 0.4, -0.3], [0.28, -0.5, -0.75, -0.4], [0.5, -0.8, 0.3, -0.5], [1, -0.7, 0.3, -0.6]])), c.over ? 1 - ramp(0.05, 0.4, c.over) : ramp(0.2, 0.95, g), 0.4);
    stretch(h, x); rising(h, c);
  },
});

/** On the haunches at the water's edge: both hands down the stalk into the mud, rocked from side to side till it gives, hauled out with the legs, swished clean and laid by. */
const roots: Act = {
  into: 540, beat: 1950, out: 1050, stays: 1600, least: 1, most: 1, spot: [0.02, 0.04, -0.5], low: 'squat', flies: 'dirt',
  start: [{ at: 0.6, what: 'shift', k: 0.6 }], beats: [{ at: 0.04, what: 'grab', k: 0.6 }, { at: 0.12, what: 'dig', k: 0.5 }, { at: 0.23, what: 'dig', k: 0.4 }, { at: 0.34, what: 'dig', k: 0.5 }, { at: 0.49, what: 'free', k: 1, say: 'bog' }, { at: 0.66, what: 'push', k: 0.9, say: 'slosh' }, { at: 0.79, what: 'push', k: 0.6, say: 'slosh' }, { at: 0.95, what: 'place', k: 0.8, say: 'grass' }], end: [{ at: 0.34, what: 'swing', k: 0.8, say: 'drip' }, { at: 0.6, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), rock = Math.sin((u - 0.14) * Math.PI * 2 / 0.2) * swell(0.12, 0.18, 0.4, 0.46, u), swish = Math.sin((u - 0.63) * Math.PI * 2 / 0.13) * swell(0.62, 0.67, 0.8, 0.86, u);
    const [py, pz, lean, tw] = path(u, [[0, 0.47, 0.1, 1.12, 0], [0.12, 0.44, 0.08, 1.24, 0], [0.4, 0.45, 0.1, 1.2, 0], [0.47, 0.5, 0.17, 1.08, 0], [0.55, 0.64, 0.24, 0.8, 0], [0.66, 0.55, 0.13, 1.02, 0.05], [0.82, 0.54, 0.12, 1.02, -0.05], [0.95, 0.5, 0.1, 1.05, -0.45], [1, 0.5, 0.1, 1.02, -0.42]]);
    down(h, 'squat', c.go, { py, pz, lean, twist: tw, nod: 0.72, fxL: -0.22, fxR: 0.23, kL: 0.6, kR: 0.65 }); h.px = 0.05 * rock * c.go; h.roll = -0.1 * rock * c.go; h.turn = (-0.3 * ramp(0.82, 0.94, u) + 0.06 * swish) * c.go; h.twist -= swish * 0.1; h.px += swish * 0.025;
    // The foot of the stalk, and the way it lies.
    const slid = 0.16 * (1 - ramp(0, 0.1, u)), F = plus(path(u, [[0, 0.02, 0.04, -0.5], [0.1, 0.02, 0.04, -0.5], [0.4, 0.02, 0.045, -0.49], [0.47, 0.02, 0.1, -0.45], [0.56, 0.03, 0.42, -0.4], [0.66, 0.05, 0.12, -0.5], [0.82, 0.06, 0.12, -0.5], [0.95, 0.36, 0.1, -0.32], [1, 0.36, 0.1, -0.32]]), [rock * 0.035 + swish * 0.09, 0, 0]);
    const D = unit(plus(path(u, [[0, 0, 1, -0.06], [0.42, 0, 1, 0.02], [0.56, -0.25, 0.85, 0.35], [0.68, -0.55, 0.65, 0.3], [0.82, -0.6, 0.6, 0.2], [0.95, -0.75, 0.05, -0.65], [1, -0.75, 0.03, -0.65]]), [rock * 0.2 + swish * 0.12, 0, 0])), k = c.over ? 1 - ramp(0, 0.22, c.over) : ramp(0.3, 1, g), far = mix(0.24, 0.17, ramp(0.6, 0.7, u));
    const off = plus(plus(F, D, slid), [0, 0.06, 0], c.over ? smooth(c.over / 0.2) : 0), shake = c.over ? Math.sin(c.over * 42) * 0.035 * swell(0.3, 0.38, 0.48, 0.58, c.over) : 0, rub = c.over ? smooth((c.over - 0.1) / 0.28) : 0, open = c.over ? 0.8 * smooth(c.over / 0.08) : 0.5 * (1 - ramp(0.75, 1, g));
    const up = c.over ? h.py : 0; // Then the wet's shaken off both hands as you get up.
    hand(h, 'R', between(off, [0.13, up + 0.12 + shake, -0.38], rub), between(D, [-0.9, 0.1, -0.4], rub), c.over ? 1 - ramp(0.56, 0.88, c.over) : k, open); hand(h, 'L', between(plus(F, D, far + slid), [-0.13, up + 0.12 - shake, -0.38], rub), between(D, [0.9, 0.1, -0.4], rub), c.over ? 1 - ramp(0.56, 0.88, c.over) : k, open);
    if (g > 0.86) x.props.push({ what: 'gather-root', at: F, dir: D, up: [0.2, 0.2, 1], size: ramp(0.8, 1, g) });
    stretch(h, x);
  },
};

/** Down on the haunches with both hands round a stone; up with the legs, hugging it to the belly, round to the side with it and down again where they're wanted. */
const stones: Act = {
  into: 430, beat: 1350, out: 750, stays: 1600, least: 1, most: 1, spot: [0, 0.14, -0.46], low: 'squat',
  start: [{ at: 0.7, what: 'shift', k: 0.6 }], beats: [{ at: 0.06, what: 'grab', k: 0.7 }, { at: 0.16, what: 'free', k: 0.8 }, { at: 0.58, what: 'shift', k: 0.6 }, { at: 0.88, what: 'place', k: 1 }], end: [{ at: 0.4, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), heave = bump(0.17, 0.05, u);
    const [py, pz, lean, tw, ya, nod] = path(u, [[0, 0.47, 0.1, 1.04, 0, 0, 0.75], [0.1, 0.44, 0.11, 1.12, 0, 0, 0.75], [0.17, 0.46, 0.15, 1.1, 0, 0, 0.7], [0.32, 0.68, 0.14, 0.72, -0.05, -0.05, 0.5], [0.46, 0.85, 0.06, 0.34, -0.3, -0.18, 0.5], [0.6, 0.84, 0.07, 0.4, -0.7, -0.34, 0.65], [0.86, 0.52, 0.1, 0.98, -0.95, -0.42, 0.75], [1, 0.53, 0.1, 0.94, -0.9, -0.42, 0.72]]);
    down(h, 'squat', c.go, { py, pz, lean, twist: tw, pyaw: ya, nod, ppitch: mix(-0.18, 0.02, ramp(0.1, 0.4, u) * (1 - ramp(0.6, 0.86, u))) }); h.roll = 0.03 * heave; h.turn = tw * 0.25 * c.go;
    // The right foot steps round toward where it's going.
    const s = ramp(0.42, 0.6, u) * c.go; h.fxR = mix(h.fxR, 0.33, s); h.fzR = mix(h.fzR, 0.12, s); h.faR += 0.45 * s; h.fyR = 0.05 * Math.sin(Math.PI * s); h.fpL += 0.35 * s;
    const M = path(u, [[0, 0, 0.14, -0.46], [0.13, 0, 0.13, -0.46], [0.2, 0, 0.2, -0.41], [0.32, 0.01, 0.5, -0.32], [0.46, 0.05, 0.86, -0.3], [0.6, 0.23, 0.82, -0.28], [0.86, 0.45, 0.12, -0.24], [1, 0.45, 0.12, -0.24]]) as V, a = tw * 0.95, across: V = [Math.cos(a), 0, Math.sin(a) * -1];
    const let_ = c.over ? smooth(c.over / 0.2) : 0, wide = 0.128 + 0.05 * let_ + 0.05 * (1 - ramp(0, 0.06, u)), k = c.over ? 1 - ramp(0.15, 0.55, c.over) : ramp(0.25, 1, g), lift = 0.1 * let_, fwd: V = [Math.sin(a), 0, -Math.cos(a)];
    hand(h, 'R', plus(plus(M, across, wide), [0, lift - 0.015, 0]), unit(plus(fwd, [0, 0.55, 0])), k, 0.62); hand(h, 'L', plus(plus(M, across, -wide), [0, lift - 0.02, 0]), unit(plus(fwd, [0, 0.55, 0])), k, 0.62);
    if (g > 0.88) x.props.push({ what: 'gather-stone', at: M, dir: fwd, size: mix(0.72, 1, ramp(0.02, 0.12, u)) });
    stretch(h, x);
  },
};

/** Pack off, both knees down, and the fingers in under the moss: it's peeled back toward you in a mat that rolls up as it comes, and stuffed in the pack. */
const moss: Act = {
  into: 640, beat: 950, out: 900, least: 2, most: 2, spot: [0, 0.03, -0.56], low: 'knees', flies: 'dirt',
  start: [{ at: 0.2, what: 'reach', k: 0.6, say: 'buckle' }, { at: 0.72, what: 'place', k: 0.9, say: 'pack' }, { at: 0.9, what: 'shift', k: 0.6 }], beats: [{ at: 0.2, what: 'dig', k: 0.5 }, { at: 0.34, what: 'pull', k: 0.8 }, { at: 0.86, what: 'place', k: 0.7, say: 'rummage' }], end: [{ at: 0.32, what: 'grab', k: 0.8, say: 'pack' }, { at: 0.55, what: 'shift', k: 0.6 }, { at: 0.75, what: 'place', k: 0.8, say: 'pack' }, { at: 0.86, what: 'place', k: 0.6, say: 'buckle' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), v = c.vary(1), tug = Math.sin((u - 0.24) * 40) * 0.02 * swell(0.22, 0.28, 0.42, 0.5, u);
    const [py, pz, lean, tw, nod, turn] = path(u, [[0, 0.5, 0.1, 1, -0.2, 0.75, 0], [0.18, 0.54, 0.02, 1.28, 0.04, 0.8, 0], [0.3, 0.52, 0.08, 1.2, 0, 0.85, 0], [0.5, 0.44, 0.15, 0.92, -0.05, 0.85, 0], [0.62, 0.46, 0.14, 0.7, -0.35, 0.75, -0.2], [0.82, 0.5, 0.14, 0.62, -0.95, 0.6, -0.55], [1, 0.5, 0.1, 1, -0.2, 0.75, 0]], true);
    down(h, 'knees', c.go, { py, pz, lean, twist: tw, nod }); h.turn = turn * c.go; h.roll = tw * 0.1 * c.go; h.off = c.over ? 1 - smooth((c.over - 0.25) / 0.6) : ramp(0.02, 0.78, g);
    const X = 0.05 * v, M = path(u, [[0, 0.1, 0.18, -0.46], [0.14, X, 0.05, -0.62], [0.24, X, 0.045, -0.6], [0.5, X, 0.085, -0.36], [0.6, 0.12, 0.3, -0.34], [0.72, 0.36, 0.6, -0.16], [0.82, 0.48, 0.66, 0.02], [0.88, 0.48, 0.52, 0.06], [1, 0.1, 0.18, -0.46]], true) as V; M[2] += tug;
    // The right hand takes the roll to the pack; the left sees it off, and is back at the moss first.
    const with_ = 1 - swell(0.58, 0.72, 0.9, 1, u), k = c.over ? 1 - ramp(0, 0.35, c.over) : ramp(0.72, 1, g), claw = path(u, [[0, 0.5], [0.12, 0.55], [0.24, 0.22], [0.6, 0.2], [0.84, 0.25], [0.9, 0.75], [1, 0.5]], true)[0], tu = path(u, [[0, -0.9, 0.1, -0.4], [0.2, -0.85, -0.25, -0.45], [0.5, -0.8, 0.35, -0.45], [0.8, -0.5, 0.3, 0.8], [1, -0.9, 0.1, -0.4]], true);
    hand(h, 'R', plus(M, [mix(0.11, 0.03, 1 - with_), 0.035 + 0.02 * (1 - with_), 0.02]), unit(tu), k, claw, 0.3); hand(h, 'L', [mix(-0.06, M[0] - 0.13, with_), mix(0.34, M[1] + 0.035, with_), mix(-0.38, M[2] + 0.02, with_)], unit([0.85, -0.05, -0.5]), c.over ? 1 - ramp(0, 0.35, c.over) : ramp(0.3, 1, g), claw, 0.3);
    const roll = ramp(0.2, 0.5, u) * (1 - ramp(0.84, 0.92, u)); if (roll > 0.03 && !c.over) x.props.push({ what: 'gather-moss', at: M, ...about(unit([1, 0.5 * (1 - with_) * (1 - ramp(0.8, 0.88, u)), 0.75 * (1 - with_)]), 9 * (1 - ramp(0.2, 0.52, u))), size: 0.25 + 0.75 * roll });
    stretch(h, x);
  },
};

/** Bent double over where it must have gone in: a hand parts what's lying there, first one and then the other, a step to the side each time, the eyes going with it. */
const seek: Act = {
  into: 380, beat: 700, out: 700, least: 3, most: 3, spot: [0, 0.12, -0.5], low: 'stoop',
  start: [{ at: 0.7, what: 'shift', k: 0.4 }], beats: [{ at: 0.18, what: 'shift', k: 0.4 }, { at: 0.36, what: 'push', k: 0.4 }, { at: 0.62, what: 'push', k: 0.3 }], end: [{ at: 0.4, what: 'shift', k: 0.3 }],
  pose(h, c, x) {
    // Where you've got to, sideways: out to the left, across to the right.
    const u = c.u, X = [0, -0.13, 0.12, 0], a = X[c.n] ?? 0, b = c.n + 1 < c.of ? X[c.n + 1] ?? 0 : 0, first = b < a ? 'L' : 'R', right = c.n % 2 ? 0 : 1, go = c.go, v = c.vary(1);
    const step = (s: 'L' | 'R') => { const from = s === first ? 0.02 : 0.4, k = ramp(from, from + 0.34, u), H = h as Record<string, number>; H[`fx${s}`] += mix(a, b, k) * go; H[`fy${s}`] = 0.06 * Math.sin(Math.PI * k) * go * Math.min(1, Math.abs(b - a) * 9); };
    const s = right ? 1 : -1, sweep = path(u, [[0, 0], [0.2, -0.6], [0.72, 1], [1, 0]])[0], low = swell(0.02, 0.22, 0.72, 0.98, u);
    down(h, 'stoop', go, { py: 0.8, lean: 1.12 + 0.12 * low, nod: 0.95, twist: 0 }); step('L'); step('R'); h.px = mix(a, b, ramp(0.1, 0.75, u)) * go; h.twist = -s * (0.05 + 0.16 * sweep) * low * go; h.roll = s * 0.05 * low * go; h.turn = (-s * 0.3 * sweep * low - 0.1 * v) * go; h.py -= 0.03 * low * go;
    // The one hand sweeps outward, fingers down in it, and holds it by to look; the other's braced over the knee.
    const free: V = [h.px + s * (0.16 + 0.2 * sweep * low), 0.42 - 0.28 * low, -0.52 - 0.04 * Math.cos(sweep * 2)], rest: V = [h.px - s * 0.15, 0.56, -0.2], k = c.over ? go : ramp(0.2, 1, go), swap = ramp(0, 0.16, u) * (1 - ramp(0.86, 1, u));
    const F = between([h.px + s * 0.16, 0.48, -0.34], free, swap), B = between([h.px - s * 0.16, 0.48, -0.34], rest, swap), tf = unit([-s * mix(0.7, 0.4, swap), mix(0.1, -0.25, swap), -0.75]), tb = unit([s * mix(0.7, 0.85, swap), 0.1, mix(-0.75, -0.5, swap)]);
    hand(h, right ? 'R' : 'L', F, tf, k, 0.5 + 0.35 * swap, 0.2 - 0.05 * swap); hand(h, right ? 'L' : 'R', B, tb, k, 0.5, 0.2 + 0.15 * swap); stretch(h, x);
  },
};

/** A slow look round from under a hand; then down, and the palm pressed to the ground to feel how wet it is and how cold; and as you get up, a look overhead for dead limbs. */
const study: Act = {
  into: 340, beat: 1500, out: 1200, least: 1, most: 1, spot: [0.14, 0, -0.42],
  start: [{ at: 0.5, what: 'reach', k: 0.5, say: 'cloth' }], beats: [{ at: 0.5, what: 'shift', k: 0.6 }, { at: 0.72, what: 'place', k: 0.5 }, { at: 0.88, what: 'push', k: 0.3 }], end: [{ at: 0.35, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.over ? 1 - smooth((c.over - 0.06) / 0.46) : ramp(0.38, 0.7, u), look = path(u, [[0, 0.5], [0.12, 0.62], [0.34, -0.62], [0.46, -0.5], [0.62, 0], [1, 0]])[0] * (c.over ? 0 : g), press = bump(0.88, 0.07, u);
    down(h, 'squat', k, { py: 0.47, lean: 1.02 + 0.03 * press, nod: 0.72 }); h.turn += look * 0.75; h.twist += look * 0.5; h.pyaw = look * 0.22; h.px = -look * 0.03; h.roll = -0.05 * k;
    // Up overhead, one way and the other, and down again.
    if (c.over) { const up = swell(0.3, 0.5, 0.78, 1, c.over), w = path(c.over, [[0.3, 0], [0.5, 0.35], [0.72, -0.4], [1, 0]])[0]; h.nod = mix(h.nod, -0.52, up); h.lean -= 0.12 * up; h.turn = w; h.twist = w * 0.35; }
    const way = h.turn + 0.15 * h.twist, shade = plus([h.px, 1.688, -0.005], turned([0.062, 0, -0.135], 0, way, 0)), floor: V = [0.14, 0.035 - 0.008 * press, -0.42], q = c.over ? 1 : ramp(0.36, 0.66, u), P = plus(between(shade, floor, q), [0.12, 0, -0.12], Math.sin(Math.PI * q));
    hand(h, 'R', P, unit(path(q, [[0, ...turned([-0.3, 0.12, 1], 0, way, 0)], [0.35, -0.8, 0.3, 0.5], [0.7, -0.9, 0.1, -0.3], [1, -0.88, 0, -0.45]])), c.over ? 1 - ramp(0.02, 0.3, c.over) : ramp(0.05, 0.9, g), 0.92, mix(0.55, 0.1, q));
    hand(h, 'L', [-0.17, mix(0.72, 0.43, k), mix(-0.24, -0.37, k)], unit([0.9, 0.15, -0.35]), ramp(0.5, 0.95, k), 0.5, 0.35); stretch(h, x);
  },
};

/** The camera out of the breast pocket and up to the eye in both hands, elbows in; the breath held; the press of a finger; and a look at what you got. `sky`: at the lights overhead. */
const photo = (sky: boolean): Act => ({
  into: 520, beat: 980, out: 800, least: 1, most: 1, spot: sky ? [0, 2.6, -1.6] : [0, 1.5, -2],
  start: [{ at: 0.35, what: 'grab', k: 0.4, say: 'rummage' }], beats: [{ at: 0.5, what: 'grab', k: 1, say: 'camera' }], end: [{ at: 0.45, what: 'place', k: 0.8, say: 'cloth' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), up = c.over ? 0 : ramp(0.42, 1, g) * (1 - ramp(0.7, 0.95, u)), hold = ramp(0, 0.25, u) * (1 - ramp(0.6, 0.8, u)), see = c.over ? 1 - ramp(0.1, 0.4, c.over) : ramp(0.7, 0.95, u), b = breast(h);
    Object.assign(h, { fxL: -0.15, fzL: -0.09 * c.go, fxR: 0.14, fzR: 0.09 * c.go, faR: 0.12 + 0.3 * c.go, py: 0.962 - 0.012 * hold * c.go }); h.lean = 0.03 + (sky ? -0.2 : 0.06) * up; h.twist = -0.08 * up; h.nod = (sky ? -0.42 : 0.04) * up + 0.5 * see + 0.35 * (c.over ? swell(0.2, 0.4, 0.5, 0.8, c.over) : (1 - ramp(0.4, 0.8, g))); h.pz = 0.02 * up; h.tilt = -0.05 * up;
    const eye: V = sky ? [0.015, 1.72, -0.22] : [0.015, 1.605, -0.245], back: V = [0.02, 1.33, -0.31], q = c.over ? smooth((c.over - 0.12) / 0.33) : 1 - ramp(0.36, 0.95, g), A = between(eye, back, c.over ? 1 : ramp(0.68, 0.95, u)), C = between(A, b, q); C[1] += 0.0025 * Math.sin(c.t * 7) * up; C[2] -= 0.05 * Math.sin(Math.PI * q);
    const f = unit(between(sky ? [0, 0.62, -0.8] : [0, 0.02, -1], [0, -0.75, -0.66], c.over ? 1 : ramp(0.68, 0.95, u))), click = bump(0.5, 0.05, u);
    if (c.over ? q < 0.96 : g > 0.32) x.props.push({ what: 'gather-camera', at: C, dir: f, up: unit([0, 1, 0.3 - f[1]]), size: c.over ? 1 - 0.5 * ramp(0.85, 0.96, q) : ramp(0.2, 0.42, g) });
    hand(h, 'R', plus(C, [0.074, -0.034 - 0.004 * click, 0.014]), unit([-0.35, 0.85, -0.4]), c.over ? 1 - ramp(0.5, 0.9, c.over) : ramp(0, 0.3, g), 0.3, 0.1);
    hand(h, 'L', plus(C, [-0.076, -0.042, 0.012]), unit([0.35, 0.8, -0.5]), c.over ? 1 - ramp(0.1, 0.45, c.over) : ramp(0.45, 0.95, g), 0.3, 0.1);
  },
});

/** Two lengths of rubber or of string: the prop that's nearest to `l` long, made just so. */
const band = (x: Hands, a: V, b: V) => { const d = plus(b, a, -1), l = Math.hypot(...d), k = clamp(Math.round(Math.log(l / 0.1) / Math.log(1.6)), 0, 4); x.props.push({ what: `gather-band${k}`, at: a, dir: unit(d), up: [0.1, 0.3, 1], size: l / (0.1 * 1.6 ** k) }); };
/** A pebble into the pouch, the fork up at arm's length and the shoulder turned to it; drawn to the cheek, held, let go; and you watch where it went. */
const sling: Act = {
  into: 560, beat: 2050, out: 800, least: 1, most: 1,
  start: [{ at: 0.35, what: 'reach', k: 0.5, say: 'cloth' }], beats: [{ at: 0.03, what: 'reach', k: 0.25, say: 'gravel' }, { at: 0.24, what: 'shift', k: 0.3 }, { at: 0.34, what: 'pull', k: 0.45, say: 'rubber' }, { at: 0.68, what: 'free', k: 1, say: 'rubber' }, { at: 0.69, what: 'swing', k: 1, say: 'swish' }], end: [{ at: 0.5, what: 'reach', k: 0.5, say: 'cloth' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.over ? 1 - ramp(0.35, 1, c.over) : ramp(0.3, 1, g), aim = ramp(0.2, 0.42, u) * (1 - ramp(0.84, 1, u)) * (c.over ? 0 : 1), pull = c.over || u > 0.68 ? 0 : ramp(0.26, 0.5, u), shot = u > 0.68 && !c.over ? ramp(0.68, 0.7, u) * Math.exp(-(u - 0.68) * 24) : 0, held = ramp(0.26, 0.5, u) * (1 - ramp(0.8, 1, u)), let_ = ramp(0.68, 0.72, u), life = 0.004 * Math.sin(c.t * 5.2) * aim;
    // Left foot and left shoulder toward it, the weight back over the right.
    Object.assign(h, { fxL: -0.115 - 0.02 * k, fzL: -0.17 * k, fxR: 0.115 + 0.05 * k, fzR: 0.14 * k, faR: 0.12 + 0.75 * k, faL: 0.12, kL: 0.12, kR: 0.16, py: 0.962 - 0.045 * k, pyaw: -0.3 * k - 0.25 * aim, twist: -0.12 * k - 0.62 * aim, pz: 0.05 * aim, lean: 0.03 + 0.09 * k - 0.07 * aim, roll: 0.03 * aim, nod: 0.6 * k * (1 - aim) + 0.03 * aim, turn: 0.08 * aim, tilt: -0.1 * held });
    const G = between([-0.05, 1.12, -0.33], [-0.03, 1.5 + life, -0.6], aim), back = c.over ? smooth((c.over - 0.2) / 0.4) : 1 - ramp(0.3, 0.75, g), L = between(G, [-0.21, 0.93, 0.05], back); L[1] -= 0.03 * shot; L[2] -= 0.015 * shot;
    const upy = unit(between([0.35, 0.75, -0.6], [0.05, 1, -0.1 - 0.35 * shot], aim)), side = unit([Math.cos(0.2), 0, -0.1]), tip = (s: number): V => plus(plus(L, upy, 0.128), side, s * 0.039);
    hand(h, 'L', L, upy, c.over ? 1 - ramp(0.55, 0.95, c.over) : ramp(0.02, 0.4, g), 0, -0.1);
    const out = back < 0.9; if (out) x.props.push({ what: 'gather-fork', at: L, dir: upy, up: unit([0.02, 0.1, 1]), size: 1 - 0.6 * ramp(0.6, 0.9, back) });
    // The pouch: hanging slack, taken with the pebble in it, back beside the jaw, and gone past the fork.
    const slack = plus(plus(L, upy, 0.04), [0.02, -0.03, 0.06]), cheek: V = [0.085, 1.515 + life, -0.085];
    const Q = u <= 0.68 && !c.over ? between(plus(plus(L, upy, 0.06), [0.045, 0, 0.1]), cheek, pull) : between(between(cheek, plus(plus(L, upy, 0.12), [0, 0, -0.11]), c.over ? 1 : ramp(0.68, 0.7, u)), slack, c.over ? 1 : ramp(0.71, 0.82, u));
    if (out && back < 0.4) { band(x, tip(1), plus(Q, side, 0.012)); band(x, tip(-1), plus(Q, side, -0.012)); if (u > 0.12 && u <= 0.68 || u > 0.69 || c.over) x.props.push({ what: 'gather-sling', at: Q, dir: unit(plus(plus(L, upy, 0.128), Q, -1)), size: 1 }); }
    // The right hand: to the pocket for the stone, to the pouch, back with it; and it's flung open as it goes.
    const P = pocket(h, 1), t0 = ramp(0.02, 0.13, u), R = c.over ? between(plus(Q, [0.1, -0.12, 0.05]), P, 0) : u <= 0.68 ? between(P, plus(Q, [0.012, -0.004, 0.014]), t0) : plus(cheek, [0.012 + 0.088 * ramp(0.68, 0.74, u) + 0.05 * ramp(0.74, 0.95, u), -0.004 - 0.356 * ramp(0.72, 1, u), 0.014 + 0.056 * ramp(0.68, 0.73, u) - 0.14 * ramp(0.76, 1, u)]);
    hand(h, 'R', c.over ? plus(cheek, [0.15, -0.36, -0.07]) : R, unit(between([-0.6, 0.5, -0.6], [-0.35, 0.85, 0.15], held)), c.over ? 1 - ramp(0, 0.4, c.over) : ramp(0.05, 0.6, g), 0.1 + 0.3 * (1 - t0) + 0.6 * let_, 0.75 * held);
  },
};

/**
 * The bow in the left fist: at `grip`, its upper limb toward `up`, pointed along `aim` (at right angles to that), drawn `pull` (0..1) of the way, with or without an arrow on.
 * The limbs come round as it's drawn. Gives back where the string's held.
 */
function bow(x: Hands, grip: V, up: V, aim: V, pull: number, arrow: boolean, size = 1): V {
  const back: V = [-aim[0], -aim[1], -aim[2]], nock = plus(plus(grip, up, 0.05 * size), back, (0.16 + 0.42 * pull) * size), side = 0.02 * size, X = unit([up[1] * back[2] - up[2] * back[1], up[2] * back[0] - up[0] * back[2], up[0] * back[1] - up[1] * back[0]]);
  x.props.push({ what: 'gather-riser', at: grip, dir: up, up: back, size });
  for (const s of [1, -1]) {
    // Each limb in two lengths, the outer one coming round more than the inner.
    const way = (a: number): [V, V] => [plus([up[0] * s * Math.cos(a), up[1] * s * Math.cos(a), up[2] * s * Math.cos(a)], back, Math.sin(a)), plus([-up[0] * s * Math.sin(a), -up[1] * s * Math.sin(a), -up[2] * s * Math.sin(a)], back, Math.cos(a))];
    const [d, n] = way(BENT[0] + BENT[2] * pull), [e, m] = way(BENT[1] + BENT[3] * pull), foot = plus(grip, up, s * 0.185 * size), mid = plus(foot, d, 0.262 * size), tip = plus(plus(mid, e, 0.248 * size), m, -0.016 * size), l = plus(nock, tip, -1);
    x.props.push({ what: 'gather-limb', at: foot, dir: d, up: n, size }, { what: 'gather-limbtip', at: mid, dir: e, up: m, size }, { what: 'gather-string', at: tip, dir: unit(l), up: X, size: Math.hypot(...l) / 0.5 });
  }
  if (arrow) x.props.push({ what: 'gather-arrow', at: nock, dir: unit(plus(plus(plus(grip, up, 0.052 * size), X, -side), nock, -1)), up });
  return nock;
}
/** Behind the pack, where the bow hangs: the hand goes there for it. And over the right shoulder, the feathers in the quiver. */
const SLUNG: V = [-0.24, 1.2, 0.2], QUIVER: V = [0.26, 1.51, 0.09];

/** Going quietly after something: the bow off the back, an arrow on the string; a foot lifted, held, and set down toes first, the weight let on to it; half drawn, stock still, and the head turning. */
const hunt: Act = {
  into: 640, beat: 2500, out: 800, least: 1, most: 1,
  start: [{ at: 0.4, what: 'reach', k: 0.6, say: 'cloth' }], beats: [{ at: 0.05, what: 'grab', k: 0.35, say: 'sticks' }, { at: 0.2, what: 'place', k: 0.35, say: 'twig' }, { at: 0.47, what: 'shift', k: 0.5, say: 'leaf' }, { at: 0.56, what: 'pull', k: 0.55, say: 'bowdraw' }, { at: 0.83, what: 'shift', k: 0.4, say: 'leaf' }], end: [{ at: 0.04, what: 'free', k: 0.3, say: 'bowdraw' }, { at: 0.55, what: 'reach', k: 0.6, say: 'cloth' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, s1 = ramp(0.24, 0.47, u), s2 = ramp(0.62, 0.84, u), low = ramp(0.16, 0.42, u) * k, pull = 0.42 * swell(0.52, 0.72, 2, 3, u) * (c.over ? 1 - ramp(0, 0.25, c.over) : 1), look = path(u, [[0, 0], [0.4, 0], [0.55, 0.1], [0.72, 0.42], [0.8, 0.44], [0.94, -0.25], [1, -0.3]])[0] * k;
    // First the left foot and then the right, each lifted clear and felt down.
    Object.assign(h, { fxL: -0.13, fzL: (0.02 - 0.34 * s1) * k, fyL: 0.13 * Math.sin(Math.PI * s1) ** 1.3 * k, fpL: 0.35 * Math.sin(Math.PI * s1) * k, fxR: 0.15, fzR: (0.12 - 0.02 * s2) * k, faR: 0.12 + 0.5 * k, fyR: 0.07 * Math.sin(Math.PI * s2) * k, fpR: (0.3 * swell(0.4, 0.6, 0.86, 0.98, u)) * k, kL: 0.12, kR: 0.16 });
    h.py = 0.962 - 0.12 * low - 0.02 * Math.sin(Math.PI * s1) * k; h.pz = (0.07 * swell(0.1, 0.28, 0.36, 0.5, u) - 0.12 * ramp(0.4, 0.58, u)) * k; h.px = (0.05 * swell(0.12, 0.26, 0.4, 0.52, u) - 0.03 * ramp(0.5, 0.62, u)) * k; h.lean = 0.03 + 0.3 * low; h.twist = (-0.25 - 0.45 * pull) * k + look * 0.35; h.pyaw = -0.2 * k + look * 0.1; h.turn = look; h.nod = (0.42 * (1 - ramp(0.16, 0.3, u)) - 0.05 * low + 0.18 * swell(0.24, 0.3, 0.38, 0.46, u)) * k; h.tilt = 0.05 * look;
    const off = c.over ? smooth((c.over - 0.3) / 0.45) : 1 - ramp(0.36, 0.95, g), life = 0.004 * Math.sin(c.t * 2.3), G = between(between([-0.13, 1.02, -0.42], [-0.12, 1.16 + life, -0.56], ramp(0.5, 0.72, u)), SLUNG, off); G[0] -= 0.12 * Math.sin(Math.PI * off); G[2] += h.pz;
    const cant = mix(0.75, 0.32, ramp(0.5, 0.72, u)), turn = look * 0.5, aim = unit([-0.12 - Math.sin(turn), -0.32 * (1 - ramp(0.5, 0.72, u)) - 0.06, -Math.cos(turn)]), raw: V = [cant * (1 - off), Math.cos(cant * (1 - off)), off * 0.05], dot = raw[0] * aim[0] + raw[1] * aim[1] + raw[2] * aim[2], up = unit(plus(raw, aim, -dot));
    hand(h, 'L', G, up, c.over ? 1 - ramp(0.72, 1, c.over) : ramp(0, 0.34, g), 0, -0.05);
    const set = u > 0.2 && !(c.over > 0.24); const nock = c.over ? c.over < 0.78 ? bow(x, G, up, aim, pull, set, 1) : G : g > 0.36 ? bow(x, G, up, aim, pull, set, 1) : G;
    // The other hand over the shoulder for an arrow, and down with it to the string.
    const q = path(u, [[0, 0], [0.05, 0], [0.2, 1], [1, 1]])[0], R = between(QUIVER, plus(nock, [0.014, -0.006, 0.012]), q); R[0] += 0.1 * Math.sin(Math.PI * q); R[2] -= 0.16 * Math.sin(Math.PI * q);
    hand(h, 'R', R, unit(between(between([-0.2, -0.4, -0.9], [-0.3, 0.6, -0.7], q), up, 0.6 * ramp(0.16, 0.24, u))), c.over ? 1 - ramp(0.2, 0.6, c.over) : ramp(0.3, 0.95, g), 0.12, 0.5 * q);
    if (!c.over && u > 0.04 && u <= 0.2) x.props.push({ what: 'gather-arrow', at: plus(R, [-0.012, 0.004, -0.01]), dir: unit(between([-0.1, -0.7, 0.75], aim, smooth((u - 0.08) / 0.1))), up });
  },
};

/** On one knee by the lodge with an arrow on the string, and nothing moves but your eyes. Then a ripple: up a little off the heel, drawn, held, loosed; and you listen for it. */
const lodge: Act = {
  into: 660, beat: 2450, out: 900, least: 1, most: 1, spot: [-0.05, 0.1, -2.6], low: 'knee',
  start: [{ at: 0.4, what: 'reach', k: 0.6, say: 'cloth' }, { at: 0.75, what: 'shift', k: 0.5 }], beats: [{ at: 0.04, what: 'grab', k: 0.35, say: 'sticks' }, { at: 0.17, what: 'place', k: 0.35, say: 'twig' }, { at: 0.46, what: 'reach', k: 0.6, say: 'cloth' }, { at: 0.54, what: 'pull', k: 0.9, say: 'bowdraw' }, { at: 0.8, what: 'free', k: 1, say: 'bowshot' }, { at: 0.88, what: 'swing', k: 0.6, say: 'plop' }], end: [{ at: 0.4, what: 'reach', k: 0.5, say: 'cloth' }, { at: 0.6, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), rise = ramp(0.46, 0.6, u), aimed = ramp(0.46, 0.62, u) * (c.over ? 1 - ramp(0, 0.25, c.over) : 1), pull = u < 0.8 && !c.over ? ramp(0.52, 0.68, u) : 0, shot = u >= 0.8 && !c.over ? ramp(0.8, 0.815, u) * Math.exp(-(u - 0.8) * 24) : 0, held = ramp(0.52, 0.68, u) * (1 - ramp(0.84, 1, u)), look = path(u, [[0, 0], [0.18, 0.05], [0.28, 0.32], [0.36, 0.3], [0.46, -0.04], [1, 0]])[0], life = 0.003 * Math.sin(c.t * 2.2);
    down(h, 'knee', c.go, { py: 0.5 + 0.06 * rise, pz: 0.06 - 0.05 * rise, lean: mix(0.3, 0.1, rise), nod: mix(0.3, 0.04, ramp(0.14, 0.24, u)), twist: -0.15 - 0.55 * aimed, pyaw: -0.12 - 0.15 * aimed, fxL: -0.17 }); h.turn = (look + 0.06 * aimed) * c.go; h.tilt = -0.1 * held; h.roll = 0.03 * aimed; h.px = -0.045 * aimed;
    const off = c.over ? smooth((c.over - 0.3) / 0.45) : 1 - ramp(0.36, 0.95, g), G = between(between([-0.1, 0.72, -0.5], [0.0, 1.115 + life, -0.66], aimed), [SLUNG[0], h.py + 0.24, h.pz + 0.22], off); G[0] -= 0.12 * Math.sin(Math.PI * off); G[2] -= 0.03 * shot; G[1] -= 0.02 * shot;
    const cant = mix(0.95, 0.16, aimed), aim = unit([-0.05 - 0.07 * (1 - aimed), mix(-0.28, -0.055, aimed), -1]), raw: V = [cant * (1 - off), Math.cos(cant * (1 - off)), off * 0.05 - 0.3 * shot], dot = raw[0] * aim[0] + raw[1] * aim[1] + raw[2] * aim[2], up = unit(plus(raw, aim, -dot));
    hand(h, 'L', G, up, c.over ? 1 - ramp(0.72, 1, c.over) : ramp(0, 0.34, g), 0, -0.05);
    const nock = c.over ? c.over < 0.78 ? bow(x, G, up, aim, 0, false, 1) : G : g > 0.36 ? bow(x, G, up, aim, pull - 0.1 * shot * Math.cos(u * 160), u > 0.17 && u < 0.8, 1) : G;
    const q = path(u, [[0, 0], [0.04, 0], [0.17, 1], [1, 1]])[0], flung = c.over ? 1 : ramp(0.8, 0.85, u), from = plus(plus(G, up, 0.05), aim, -0.58), R = u < 0.8 && !c.over ? between([QUIVER[0], h.py + 0.53, h.pz + 0.05], plus(nock, [0.014, -0.006, 0.012]), q) : plus(from, [0.06 * flung, -0.02 * flung - 0.3 * ramp(0.86, 1, u), 0.07 * flung - 0.16 * ramp(0.86, 1, u)]); if (u < 0.8 && !c.over) { R[0] += 0.1 * Math.sin(Math.PI * q); R[2] -= 0.16 * Math.sin(Math.PI * q); }
    hand(h, 'R', R, unit(between(between([-0.2, -0.4, -0.9], [-0.3, 0.6, -0.7], q), up, 0.6 * ramp(0.13, 0.2, u))), c.over ? 1 - ramp(0, 0.4, c.over) : ramp(0.3, 0.95, g), flung > 0.02 ? 0.12 + 0.5 * flung : 0.12, 0.5 * q - 0.1 * held);
    if (!c.over && u > 0.03 && u <= 0.17) x.props.push({ what: 'gather-arrow', at: plus(R, [-0.012, 0.004, -0.01]), dir: unit(between([-0.1, -0.7, 0.75], aim, smooth((u - 0.06) / 0.09))), up });
    rising(h, c);
  },
};

/** A cow moose, calling: the bark horn to the lips in both hands, its mouth by the ground, swung up and round in a long moan, and cut off high; then it's lowered, and you stand and listen with a hand behind the ear. */
const call: Act = {
  into: 560, beat: 2450, out: 800, least: 1, most: 1,
  start: [{ at: 0.35, what: 'reach', k: 0.35, say: 'barkpeel' }], beats: [{ at: 0.08, what: 'reach', k: 0.8, say: 'cloth' }, { at: 0.68, what: 'reach', k: 0.8, say: 'cloth' }], end: [{ at: 0.5, what: 'reach', k: 0.6, say: 'cloth' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, lip = ramp(0.02, 0.13, u) * (1 - ramp(0.62, 0.72, u)) * (c.over ? 0 : 1), hear = c.over ? 1 - ramp(0, 0.3, c.over) : ramp(0.68, 0.82, u);
    // Bent over it at first, and drawn up by it, the breath going out of you.
    const [lean, py, nod, turn, tw] = path(u, [[0, 0.1, 0.95, 0.25, 0, 0], [0.13, 0.42, 0.89, 0.62, 0.12, 0.12], [0.26, 0.4, 0.89, 0.5, 0.3, 0.24], [0.42, 0.16, 0.93, 0.05, 0, 0], [0.56, -0.08, 0.955, -0.24, -0.22, -0.2], [0.63, -0.08, 0.955, -0.24, -0.24, -0.22], [0.76, 0.06, 0.94, 0.06, -0.1, -0.05], [1, 0.07, 0.94, 0.08, 0.38, 0.12]]);
    Object.assign(h, { lean: mix(0.03, lean, k), py: mix(0.962, py, k), nod: nod * k, turn: turn * k, twist: tw * k, pyaw: tw * 0.4 * k, fxL: -0.115 - 0.05 * k, fzL: -0.08 * k, fxR: 0.115 + 0.05 * k, fzR: 0.07 * k, faR: 0.12 + 0.2 * k, pz: 0.05 * lean * k, tilt: 0.14 * hear * k, kL: 0.15, kR: 0.18 });
    const mouth: V = [-0.1 * tw - 0.115 * Math.sin(turn + tw * 0.15), h.py + 0.64 - 0.16 * Math.max(0, lean) - 0.035 * nod, h.pz - 0.12 - 0.5 * lean - 0.03 * nod], D = unit(path(u, [[0, 0.1, 0.1, -1], [0.13, -0.15, -0.95, -0.55], [0.26, -0.55, -0.6, -0.75], [0.36, -0.35, -0.1, -1], [0.44, 0.1, 0.05, -1], [0.56, 0.45, 0.55, -0.8], [0.63, 0.45, 0.6, -0.75], [0.76, -0.35, -0.55, -0.75], [1, -0.4, -0.6, -0.7]]));
    const rest: V = [0.08, h.py + 0.23, h.pz - 0.3], hip: V = [0.22, h.py - 0.02, h.pz + 0.14], away = c.over ? smooth((c.over - 0.3) / 0.35) : 1 - ramp(0.34, 0.95, g), A = between(between(rest, mouth, lip), hip, away); A[0] += 0.12 * Math.sin(Math.PI * away);
    const dir = unit(between(D, [0.1, -0.8, 0.6], away)); if (c.over ? away < 0.95 : g > 0.33) x.props.push({ what: 'gather-horn', at: A, dir, up: [0, 1, 0.05], size: c.over ? 1 - 0.5 * ramp(0.7, 0.95, away) : ramp(0.14, 0.5, g) });
    // The left hand has it under the bell. The right's at the narrow end, till you listen.
    const ear: V = [0.13 - 0.05 * h.turn, h.py + 0.67, h.pz - 0.02], swap = c.over ? 0 : hear;
    hand(h, 'L', plus(plus(A, dir, 0.2), [-0.015, -0.03, 0.0]), unit(plus(dir, [0.5, 0.2, 0])), c.over ? 1 - ramp(0.25, 0.55, c.over) : ramp(0.45, 1, g), 0.42);
    hand(h, 'R', between(plus(plus(A, dir, 0.055), [0.012, -0.012, 0.006]), ear, c.over ? hear : swap), unit(between(plus(dir, [-0.3, 0.2, 0]), [-0.15, 1, 0.25], c.over ? hear : swap)), c.over ? 1 - ramp(0.66, 1, c.over) : ramp(0, 0.32, g), 0.15 + 0.6 * (c.over ? hear : swap), 0.5 * (c.over ? hear : swap));
  },
};

/** A bough drawn down with one hand and its soft tips nipped off with the other; in at the mouth, and chewed, with your eyes going up the tree. */
const chew: Act = {
  into: 440, beat: 1100, out: 700, least: 1, most: 1, spot: [0, 1.3, -1.0], flies: 'needles',
  start: [{ at: 0.8, what: 'grab', k: 0.4 }], beats: [{ at: 0.26, what: 'free', k: 0.5, say: 'twig' }, { at: 0.6, what: 'reach', k: 0.9, say: 'chew' }, { at: 0.94, what: 'reach', k: 0.8, say: 'chew' }], end: [{ at: 0.1, what: 'free', k: 0.4, say: 'bough' }, { at: 0.42, what: 'reach', k: 0.5, say: 'chew' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, eat = ramp(0.28, 0.5, u), chews = Math.sin(c.t * 15) * ramp(0.52, 0.6, u) * (c.over ? 1 - ramp(0.6, 1, c.over) : 1), nip = bump(0.27, 0.035, u);
    Object.assign(h, { fxL: -0.13, fzL: -0.1 * k, fxR: 0.14, fzR: 0.06 * k, faR: 0.12 + 0.2 * k, lean: 0.03 + (0.1 - 0.08 * eat) * k, twist: (0.06 - 0.06 * eat) * k, nod: (0.32 - 0.3 * eat - 0.18 * ramp(0.62, 0.9, u) + 0.018 * chews) * k, turn: (0.05 + 0.18 * ramp(0.6, 0.9, u)) * k, pz: -0.03 * k, tilt: 0.03 * chews * k });
    const B: V = [-0.13, 1.2 + 0.09 * (1 - ramp(0.6, 1, g)) + 0.06 * (c.over ? smooth(c.over / 0.15) : 0) - 0.012 * nip, -0.5], kL = c.over ? 1 - ramp(0.12, 0.5, c.over) : ramp(0.1, 0.8, g);
    hand(h, 'L', B, unit([-0.75, 0.1, -0.6]), kL, c.over ? 0.05 + 0.7 * smooth(c.over / 0.12) : 0.05 + 0.6 * (1 - ramp(0.7, 0.95, g)), 0.2);
    if (g > 0.85 && c.over < 0.3) x.props.push({ what: 'gather-sprig', at: plus(B, [-0.09, 0.0, -0.17]), dir: unit([0.42, -0.16, 0.85]), up: [0, 1, 0.1] });
    const R = path(u, [[0, 0.06, 1.2, -0.42], [0.18, 0.0, 1.215, -0.4], [0.26, 0.0, 1.21, -0.4], [0.32, 0.04, 1.24, -0.36], [0.5, 0.025, 1.545, -0.165], [0.58, 0.025, 1.545, -0.165], [0.8, 0.12, 1.2, -0.28], [1, 0.14, 1.12, -0.26]]) as V;
    hand(h, 'R', R, unit(path(u, [[0, -0.6, 0.3, -0.7], [0.26, -0.6, 0.2, -0.75], [0.5, -0.8, 0.55, 0.1], [0.6, -0.8, 0.55, 0.1], [1, -0.6, 0.2, -0.7]])), c.over ? 1 - ramp(0, 0.5, c.over) : ramp(0.25, 1, g), path(u, [[0, 0.5], [0.2, 0.15], [0.5, 0.15], [0.6, 0.4], [1, 0.45]])[0], 0.1);
    if (u > 0.25 && u < 0.56 && !c.over) x.props.push({ what: 'gather-tip', hand: 'R', at: [-0.022, -0.035, -0.036], dir: [-0.5, -0.7, -0.6], size: 1 - 0.7 * ramp(0.49, 0.56, u) });
  },
};

/** Close in at a spruce that's bled: a tin held to the bark under the hard yellow runs of it, and the knife (or the fingers) prising them down into it. */
const pitch = (knife: boolean): Act => ({
  into: 540, beat: 520, out: 850, least: 3, most: 3, spot: [0.02, 1.2, -0.5],
  start: [{ at: 0.4, what: 'reach', k: 0.5, say: 'cloth' }, { at: 0.95, what: 'place', k: 0.3, say: 'pot' }], beats: [{ at: 0.24, what: 'push', k: 0.8 }, { at: 0.55, what: 'free', k: 0.4, say: 'barkpeel' }, { at: 0.8, what: 'place', k: 0.35, say: 'pot' }], end: [{ at: 0.35, what: 'reach', k: 0.5, say: 'cloth' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, v = c.vary(1), w = c.vary(2), scrape = path(u, [[0, 0.3], [0.18, 0], [0.55, 1], [0.8, 0.62], [1, 0.3]], true)[0], on = swell(0.05, 0.18, 0.55, 0.66, u);
    Object.assign(h, { fxL: -0.15, fzL: -0.14 * k, fxR: 0.15, fzR: 0.08 * k, faR: 0.12 + 0.35 * k, kL: 0.16, kR: 0.2, py: 0.962 - (0.05 + 0.012 * scrape * on) * k, lean: 0.03 + (0.2 + 0.03 * scrape * on) * k, twist: (0.06 + 0.07 * on) * k, nod: (0.34 + 0.05 * scrape) * k, tilt: 0.1 * k, turn: 0.04 * k, roll: 0.02 * on });
    // The tin comes out of the left pocket, and its rim goes to the bark.
    const P = pocket(h, -1), away = c.over ? smooth((c.over - 0.15) / 0.35) : 1 - ramp(0.36, 0.92, g), T = between([-0.03, 1.02 - 0.006 * bump(0.8, 0.06, u), -0.445], plus(P, [0.03, 0.03, -0.03]), away), s = c.over ? 1 - ramp(0.6, 0.95, away) : ramp(0.26, 0.5, g);
    hand(h, 'L', plus(T, [-0.045, -0.026, 0.022]), unit([0.25, 0.75, -0.6]), c.over ? 1 - ramp(0.55, 0.9, c.over) : ramp(0, 0.34, g), 0.3, 0.1);
    if (s > 0.02) x.props.push({ what: 'gather-tin', at: T, size: 0.4 + 0.6 * s });
    const got = (c.n + (u > 0.88 ? 1 : 0)) / c.of; if (got > 0 && s > 0.7) x.props.push({ what: 'gather-pitch', at: plus(T, [0, -0.036 + 0.012 * got, 0]), size: 0.6 + 0.4 * got });
    // Down the bark with the blade laid nearly flat to it, a lump riding on the edge; tapped off on the rim.
    const S: V = [0.03 + 0.035 * v, mix(1.29 + 0.03 * w, 1.13, scrape), -0.5], tap = bump(0.8, 0.07, u), lump = u > 0.3 && u < 0.89 && !c.over, let_ = ramp(0.77, 0.88, u), into_ = plus(T, [0.01, -0.022, 0.008]);
    if (knife) {
      const D = unit(between([-0.42, 0.42 - 0.3 * scrape, -0.8], [-0.62, -0.32, -0.6], ramp(0.58, 0.76, u) * (1 - ramp(0.86, 1, u)))), E = unit([-0.25, -0.85, -0.45]), tip = between(plus(S, [0, 0, 0.07 * (1 - on)]), plus(T, [0.012, 0.018 - 0.012 * tap, 0.012]), ramp(0.58, 0.76, u) * (1 - ramp(0.86, 1, u)));
      wield(h, x, 'knife', plus(tip, D, -0.14), D, E); if (c.over > 0.05) stow(h, x);
      if (lump) x.props.push({ what: 'gather-pitch', at: between(plus(tip, [0, 0.008, 0.004]), into_, let_), size: 0.01 + (0.35 + 0.24 * ramp(0.32, 0.55, u)) * ramp(0.29, 0.34, u) });
    } else {
      const q = ramp(0.58, 0.76, u) * (1 - ramp(0.86, 1, u)), R = between(plus(S, [0.03, 0, 0.075 + 0.05 * (1 - on)]), plus(T, [0.03, 0.075, 0.03]), q);
      hand(h, 'R', R, unit([-0.65, 0.65 - 0.4 * scrape, -0.35]), c.over ? 1 - ramp(0.05, 0.4, c.over) : ramp(0.3, 1, g), 0.4 + 0.3 * tap, 0.2); if (lump) x.props.push({ what: 'gather-pitch', at: between(plus(R, [-0.02, -0.055, -0.03]), into_, let_), size: 0.01 + 0.49 * ramp(0.29, 0.36, u) });
    }
  },
});

/** One long cut down a birch, the knees going with it; then the fingers in under the edge, and the whole sheet of it eased off round the trunk toward you, and rolled up. */
const bark = (knife: boolean): Act => ({
  into: 500, beat: 1700, out: 850, least: 1, most: 1, spot: [0, 1.2, -0.47],
  start: [{ at: 0.6, what: 'reach', k: 0.5, say: 'cloth' }], beats: [{ at: 0.05, what: 'strike', k: 0.25 }, { at: 0.14, what: 'pull', k: 0.7 }, { at: 0.42, what: 'grab', k: 0.4 }, { at: 0.5, what: 'pull', k: 0.7 }, { at: 0.65, what: 'free', k: 0.8, say: 'barkpeel' }, { at: 0.85, what: 'push', k: 0.35, say: 'barkpeel' }], end: [{ at: 0.4, what: 'place', k: 0.8, say: 'rummage' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, cut = ramp(0.05, 0.3, u), off = ramp(0.42, 0.66, u), rolled = ramp(0.7, 0.8, u), dip = swell(0.05, 0.3, 0.36, 0.55, u);
    Object.assign(h, { fxL: -0.16, fzL: -0.12 * k, fxR: 0.17, fzR: 0.1 * k, faR: 0.12 + 0.35 * k, kL: 0.2, kR: 0.25, py: 0.962 - (0.03 + 0.12 * dip) * k, pz: (0.03 * dip + 0.09 * off) * k, lean: 0.03 + (0.12 + 0.2 * dip - 0.02 * rolled) * k, twist: (0.05 + 0.12 * swell(0, 0.05, 0.2, 0.32, u) + 0.32 * off * (1 - rolled)) * k, pyaw: 0.1 * off * (1 - rolled) * k, nod: (-0.05 + 0.4 * cut * (1 - 0.35 * off) + 0.3 * rolled) * k, turn: 0.05 * k, roll: -0.04 * off * (1 - rolled) * k });
    // The left hand's flat on the trunk; then it has the edge, up where the cut begins, and walks it round and back.
    const turn = path(u, [[0.36, 0.05], [0.44, 0.3], [0.56, 0.95], [0.66, 1.25], [0.72, 0.95], [0.8, 0]])[0], along: V = [Math.cos(turn), 0, Math.sin(turn)], face: V = [Math.sin(turn), 0, -Math.cos(turn)], edge = path(u, [[0.36, 0.01, 1.24, -0.45], [0.44, 0, 1.24, -0.42], [0.56, -0.01, 1.22, -0.33], [0.66, 0.01, 1.19, -0.28], [0.8, 0.12, 1.13, -0.3], [1, 0.12, 1.12, -0.3]]) as V, M = plus(plus(edge, along, -0.12), face, 0.035);
    const hold = ramp(0.28, 0.4, u), wrist = 0.022 * Math.sin((u - 0.8) * 52) * swell(0.8, 0.83, 0.94, 0.99, u), L = between([-0.15, 1.32 - 0.12 * cut, -0.44], between(plus(edge, [-0.005, 0.12, 0.012]), plus(M, [-0.215, wrist, 0.02]), rolled), hold);
    const put = c.over ? smooth((c.over - 0.12) / 0.42) : 0, S = c.over ? between(M, [0.24, 1.14, 0.12], put) : M; if (c.over) S[0] += 0.12 * Math.sin(Math.PI * put);
    hand(h, 'L', L, unit(between([0.35, 0.85, -0.2], [0.9, 0.2, -0.3], rolled)), c.over ? 1 - ramp(0.05, 0.4, c.over) : ramp(0.15, 0.8, g), path(u, [[0, 0.9], [0.28, 0.9], [0.4, 0.3], [1, 0.25]])[0], 0.25);
    // The knife goes down as far as you can reach; it's put away, and the right hand comes back to the sheet's near edge.
    if (knife && u < 0.36 && !c.over) { const y = mix(1.6, 0.95, cut), D = unit([-0.2, mix(0.3, -0.15, cut), -0.9]); wield(h, x, 'knife', plus([0.02, y, -0.47 + 0.02 * (1 - ramp(0, 0.06, u))], D, -0.15), D, unit([0, -1, mix(-0.35, 0.2, cut)])); }
    else {
      const early = plus(edge, [0.005, -0.13, 0.012]), late = plus(M, [0.215, -wrist, 0.02]), y = mix(1.6, 0.95, cut);
      hand(h, 'R', c.over ? plus(S, [0.215 * (1 - put), 0, 0.02]) : between([0.05, y, -0.42], between(early, late, rolled), knife ? 1 : ramp(0.3, 0.42, u)), unit(between([-0.35, 0.85, -0.2], [-0.9, 0.2, -0.3], rolled)), c.over ? 1 - ramp(0.5, 0.95, c.over) : knife ? ramp(0.5, 0.62, u) : ramp(0.1, 0.8, g), knife ? 0.3 : path(u, [[0, 0.5], [0.3, 0.5], [0.42, 0.25], [1, 0.25]])[0], 0.25);
    }
    // The sheet's laid over on its side between the hands, and rolled: half a turn, and all the way.
    const ax = unit([1.2 * rolled, 1.001 - rolled, 0]), spin = 9 * ramp(0.8, 0.96, u), out: V = [Math.sin(turn) * (1 - rolled), 0, -Math.cos(turn * (1 - rolled))], side: V = [ax[1] * out[2] - ax[2] * out[1], ax[2] * out[0] - ax[0] * out[2], ax[0] * out[1] - ax[1] * out[0]];
    if (u > 0.36 && put < 0.97) x.props.push({ what: `gather-${u < 0.82 ? 'bark' : u < 0.89 ? 'curl' : 'scroll'}`, at: S, dir: unit(plus(plus([0, 0, 0], out, Math.cos(spin)), side, Math.sin(spin))), up: c.over ? unit(between(ax, [0.35, 0.2, -1], put)) : ax, size: 1 - 0.55 * ramp(0.6, 0.97, put) });
    stretch(h, x);
  },
});

/** A low bough drawn down across you with the left hand and taken off at the trunk: chopped, cut, or broken over; then slung down on the heap by your foot, and up for the next. */
const boughs = (by: 'hatchet' | 'knife' | null): Act => ({
  into: 460, beat: 1100, out: 1000, least: 2, most: 2, spot: [0.02, 1.2, -0.95], flies: 'needles',
  start: [{ at: 0.7, what: 'reach', k: 0.4 }], beats: by === 'hatchet' ? [{ at: 0.12, what: 'grab', k: 0.5 }, { at: 0.28, what: 'swing', k: 0.6, say: 'swish' }, { at: 0.34, what: 'strike', k: 0.7 }, { at: 0.5, what: 'strike', k: 1 }, { at: 0.94, what: 'place', k: 0.6 }] : [{ at: 0.12, what: 'grab', k: 0.5 }, { at: 0.32, what: 'reach', k: 0.6, say: by ? 'whittle' : 'bough' }, { at: 0.5, what: 'pull', k: 1 }, { at: 0.94, what: 'place', k: 0.6 }],
  end: [{ at: 0.22, what: 'grab', k: 0.6 }, { at: 0.55, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, v = c.vary(1), bent = ramp(0.12, 0.3, u) * (1 - ramp(0.54, 0.8, u)), drop = swell(0.54, 0.69, 0.76, 0.98, u);
    Object.assign(h, { fxL: -0.17, fzL: -0.13 * k, fxR: 0.17, fzR: 0.1 * k, faL: 0.2, faR: 0.12 + 0.35 * k, kL: 0.18, kR: 0.22, py: 0.962 - (0.04 + 0.05 * bent + 0.04 * drop) * k, px: -0.04 * drop * k, lean: 0.03 + (0.1 + 0.08 * bent + 0.12 * drop) * k, twist: (0.1 + 0.05 * bent + 0.3 * drop) * k, pyaw: (0.03 + 0.13 * drop) * k, nod: (0.02 + 0.3 * bent + 0.5 * drop) * k, turn: (-0.02 + 0.32 * drop) * k, roll: 0.05 * drop * k });
    // The left hand, and the bough in it: once it's off it's swung round by the hip and let go of there, and drops on the heap by itself.
    const arm = (t: number) => path(t, [[0, -0.16, 1.2, -0.38], [0.11, -0.1, 1.36 + 0.03 * v, -0.55], [0.3, -0.12, 1.16, -0.47], [0.53, -0.13, 1.13, -0.46], [0.63, -0.26, 0.98, -0.43], [0.72, -0.4, 0.82, -0.36], [1, -0.16, 1.2, -0.38]], true) as V, way = (t: number) => unit(path(t, [[0, -0.3, -0.1, 0.95], [0.12, -0.35, -0.02, 0.9], [0.32, -0.45, -0.3, 0.85], [0.53, -0.5, -0.35, 0.8], [0.63, -0.75, -0.3, 0.5], [0.72, -0.88, -0.28, 0.1], [1, -0.88, -0.28, 0.1]])), OFF = 0.68;
    const L = arm(u), D = way(Math.min(u, OFF)); if (by === null) { const yank = bump(0.49, 0.04, u); L[1] -= 0.1 * yank; h.py -= 0.03 * yank * k; h.lean += 0.05 * yank; }
    const lift = c.over ? smooth((c.over - 0.12) / 0.5) : 0, H = c.over ? path(c.over, [[0, -0.16, 1.2, -0.38], [0.16, -0.3, 0.5, -0.38], [0.3, -0.36, 0.3, -0.38], [0.5, -0.26, 0.9, -0.3], [0.72, -0.3, 1.32, 0.02], [1, -0.32, 1.3, 0.04]]) as V : L, bow_ = c.over ? swell(0, 0.2, 0.3, 0.55, c.over) : 0; if (c.over) { h.lean += 0.75 * bow_; h.py -= 0.26 * bow_; h.nod += 0.5 * bow_; h.twist += 0.25 * bow_; h.kL += 0.1 * bow_; h.kR += 0.1 * bow_; }
    hand(h, 'L', H, c.over ? unit(between([0.6, 0.1, -0.7], [0.3, 0.9, 0.3], lift)) : unit(between([-D[0], -D[1], -D[2]], [0.6, 0.1, -0.7], 1 - swell(0, 0.11, 0.74, 0.92, u))), c.over ? 1 - ramp(0.8, 1, c.over) : ramp(0.2, 0.95, g), path(u, [[0, 0.7], [0.08, 0.65], [0.13, 0.05], [OFF - 0.02, 0.05], [0.74, 0.8], [1, 0.7]], true)[0], 0.15);
    const lie = (i: number): [V, V] => [[-0.24, 0.08 + 0.05 * i, -0.3 - 0.06 * i], unit([-0.9, -0.06, -0.42 + 0.25 * i])];
    // Those that are off already, across each other by the left foot; and all of them up on the shoulder at the end.
    const heap = c.over ? c.of : c.n; for (let i = 0; i < heap; i++) { const [lay, da] = lie(i), db = unit(between(da, [-0.15 + 0.1 * i, 0.1, 1], smooth((c.over - 0.26) / 0.36))); if (c.over < 0.96) x.props.push({ what: 'gather-bough', at: between(lay, plus(plus(H, db, -0.24), [-0.07 * i, 0.05 * i, 0.03 * i]), ramp(0.22, 0.44, c.over)), dir: db, up: [0, 1, 0], size: 0.95 * (1 - 0.6 * ramp(0.84, 0.96, c.over)) }); }
    if (u > 0.1 && !c.over) { const [lay, da] = lie(c.n), f = clamp((u - OFF) / 0.29), P = plus(arm(Math.min(u, OFF)), D, -0.38); x.props.push({ what: 'gather-bough', at: [mix(P[0], lay[0], f), mix(P[1] + (u < OFF ? L[1] - arm(u)[1] : 0), lay[1], f * f), mix(P[2], lay[2], f)], dir: unit(between(D, da, smooth(f))), up: unit([0, 1, 0.12 * (1 - f)]), size: 0.95 * ramp(0.02, 0.17, u) }); }
    if (by) {
      const E = unit(by === 'hatchet' ? [-0.35, -0.9, -0.2] : [-0.3, -0.9, 0.1]), A = by === 'hatchet' ? path(u, [[0, 0.22, 1.22, -0.24], [0.17, 0.24, 1.35, -0.24], [0.26, 0.24, 1.54, -0.22], [0.34, 0.14, 1.31, -0.52], [0.38, 0.14, 1.31, -0.52], [0.44, 0.22, 1.5, -0.26], [0.5, 0.13, 1.28, -0.53], [0.55, 0.13, 1.27, -0.53], [0.74, 0.24, 1.12, -0.26], [1, 0.22, 1.22, -0.24]], true) : path(u, [[0, 0.24, 1.1, -0.3], [0.17, 0.24, 1.2, -0.36], [0.28, 0.12, 1.26, -0.66], [0.38, 0.16, 1.2, -0.6], [0.52, 0.24, 1.08, -0.48], [0.74, 0.26, 1.04, -0.3], [1, 0.24, 1.1, -0.3]], true);
      const Dk = unit(by === 'hatchet' ? path(u, [[0, -0.2, 0.75, -0.65], [0.17, -0.1, 0.85, -0.5], [0.26, 0.05, 0.98, 0.15], [0.34, -0.3, -0.05, -0.95], [0.38, -0.3, -0.05, -0.95], [0.44, 0, 0.98, 0.1], [0.5, -0.3, -0.12, -0.95], [0.55, -0.3, -0.12, -0.95], [0.74, -0.3, 0.55, -0.75], [1, -0.2, 0.75, -0.65]], true) : path(u, [[0, -0.4, 0.4, -0.8], [0.28, -0.6, 0.25, -0.75], [0.52, -0.55, 0.05, -0.85], [1, -0.4, 0.4, -0.8]], true));
      wield(h, x, by, three(A), Dk, E); if (c.over > 0.08) stow(h, x);
    } else { const q = swell(0.11, 0.27, 0.53, 0.66, u); hand(h, 'R', between([0.18, 1.1, -0.34], plus(H, [0.1, 0.03, -0.17]), q), unit(between([-0.5, 0.2, -0.8], [0.45, 0.3, -0.85], q)), c.over ? 1 - ramp(0, 0.3, c.over) : ramp(0.3, 1, g), 0.6 - 0.55 * q, 0.2); }
    stretch(h, x);
  },
});

/** Two or three short slanting cuts into the bark at the height of the eyes, and the chip flicked out: a pale mark to find by. */
const blaze = (by: 'hatchet' | 'axe', long = by === 'axe'): Act => ({
  into: 470, beat: 430, out: 700, least: 2, most: 3, spot: long ? [-0.02, 1.38, -0.9] : [-0.02, 1.45, -0.62], flies: 'wood',
  beats: [{ at: 0.32, what: 'swing', k: 0.5, say: 'swish' }, { at: 0.44, what: 'strike', k: 1, say: 'chopboard' }], end: [{ at: 0.17, what: 'free', k: 0.6, say: 'barkpeel' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, v = c.vary(1), odd = mix(c.n % 2, c.n + 1 < c.of ? (c.n + 1) % 2 : c.n % 2, smooth(u)), hit = bump(0.46, 0.05, u);
    const w = path(u, [[0, 0.35], [0.22, 1], [0.36, 0.72], [0.44, 0], [0.58, 0], [1, 0.35]], true)[0];
    Object.assign(h, { fxL: -0.15, fzL: -0.14 * k, fxR: 0.17, fzR: 0.13 * k, faR: 0.12 + 0.45 * k, kL: 0.15, kR: 0.18, py: 0.962 - (0.035 + 0.015 * hit) * k, pyaw: (-0.05 - 0.12 * w) * k, twist: (0.1 - 0.3 * w) * k, lean: 0.03 + (0.1 - 0.06 * w + 0.03 * hit) * k, roll: (0.03 * (1 - w)) * k, nod: (0.03 + 0.05 * odd) * k, turn: (0.03 + 0.12 * w) * k });
    // Down across the grain, and then in under it from the side.
    const at = this.spot!, flat = (long ? 0.55 : 0.3) - 0.22 * odd, S: V = [at[0] + 0.02 * v, at[1] + 0.05 - 0.09 * odd, at[2]], D = unit(path(u, [[0, -0.05, 0.75, -0.62], [0.22, 0.15, 0.95, 0.25], [0.36, 0, 0.95, -0.35], [0.44, -0.22, flat, -0.93], [0.58, -0.22, flat - 0.03, -0.93], [1, -0.05, 0.75, -0.62]], true)), E = unit(between([-0.3, -0.85, -0.4], [-0.75, -0.55, -0.35], odd)), A = between(plus(plus(S, D, long ? -0.38 : -0.31), E, long ? -0.2 : -0.1), long ? [0.16, 1.46, -0.3] : [0.2, 1.52, -0.2], w);
    // An axe is held short, one hand up its handle and the other at the foot of it.
    if (long) wield(h, x, by, A, D, E, 0.22, c.over || g < 0.6 ? NaN : 0.02); else wield(h, x, by, A, D, E); if (c.over > 0.3) stow(h, x); if (long) return;
    // The other hand's laid on the trunk, clear of it, and lifts away as the blade comes; the last chip's knocked off with it.
    hand(h, 'L', c.over ? path(c.over, [[0, -0.17, 1.33, -0.6], [0.12, -0.05, 1.45, -0.6], [0.22, 0.04, 1.42, -0.58], [0.4, 0, 1.2, -0.4], [1, -0.05, 1.1, -0.3]]) as V : [-0.17, 1.33 - 0.01 * w, -0.6], unit([0.4, 0.85, -0.25]), c.over ? 1 - ramp(0.3, 0.7, c.over) : ramp(0.2, 0.9, g), 0.85, 0.2);
  },
});
/** The same with a knife: pushed down and in with the weight of the shoulder, twice, a long curl off it. `saw`: two short strokes, and the slab between them prised away. */
const blazeKnife: Act = {
  into: 480, beat: 560, out: 700, least: 2, most: 2, spot: [-0.02, 1.45, -0.56], flies: 'wood',
  beats: [{ at: 0.26, what: 'push', k: 0.9 }], end: [{ at: 0.18, what: 'free', k: 0.6, say: 'barkpeel' }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, v = c.vary(1), s = path(u, [[0, 0.1], [0.2, 0], [0.62, 1], [0.78, 0.9], [1, 0.1]], true)[0], on = swell(0.1, 0.2, 0.6, 0.7, u);
    Object.assign(h, { fxL: -0.15, fzL: -0.15 * k, fxR: 0.16, fzR: 0.13 * k, faR: 0.12 + 0.45 * k, kL: 0.15, kR: 0.18, py: 0.962 - (0.03 + 0.03 * s * on) * k, lean: 0.03 + (0.12 + 0.05 * s * on) * k, twist: (0.12 * s * on - 0.02) * k, pyaw: -0.06 * k, nod: (0.05 + 0.1 * s) * k, turn: 0.05 * k, roll: 0.03 * on * k });
    const S: V = [0.015 * v, mix(1.56, 1.33, s), -0.555 + 0.07 * (1 - on)], D = unit([-0.88, 0.22 - 0.2 * s, -0.35]);
    wield(h, x, 'knife', plus(S, D, -0.1), D, unit([-0.1, -0.85, -0.5])); if (c.over > 0.3) stow(h, x);
    hand(h, 'L', c.over ? path(c.over, [[0, -0.16, 1.24, -0.53], [0.14, -0.03, 1.34, -0.52], [0.24, 0.03, 1.28, -0.48], [0.4, 0, 1.15, -0.38], [1, -0.05, 1.1, -0.3]]) as V : [-0.16, 1.24, -0.53], unit([0.4, 0.85, -0.25]), c.over ? 1 - ramp(0.3, 0.7, c.over) : ramp(0.2, 0.9, g), 0.85, 0.2);
  },
};
const blazeSaw: Act = {
  into: 520, beat: 420, out: 700, least: 3, most: 3, spot: [0, 1.45, -0.52], flies: 'wood',
  beats: [{ at: 0.02, what: 'pull', k: 0.5, say: 'sawpull' }, { at: 0.5, what: 'push', k: 0.5, say: 'sawpush' }], end: [{ at: 0.15, what: 'free', k: 0.5, say: 'barkpeel' }],
  pose(h, c, x) {
    const g = since(c, this.into), k = c.go, a = c.u * Math.PI * 2, s = Math.cos(a), low = smooth((c.n + c.u - 1.2) / 0.5) * 0.1;
    Object.assign(h, { fxL: -0.16, fzL: -0.12 * k, fxR: 0.17, fzR: 0.12 * k, faR: 0.12 + 0.45 * k, py: 0.962 - 0.03 * k, lean: 0.03 + 0.1 * k, twist: (-0.05 - 0.16 * s) * k, pyaw: -0.05 * s * k, nod: 0.06 * k, turn: 0.05 * k, roll: -0.03 * s * k });
    wield(h, x, 'saw', [0.4 + 0.1 * s, 1.5 - low, -0.45 + 0.02 * s], [-1, 0.06, -0.12], [-0.12, -0.15, -1]); if (c.over > 0.25) stow(h, x);
    hand(h, 'L', [-0.17, 1.24, -0.5], unit([0.4, 0.85, -0.25]), c.over ? 1 - ramp(0.2, 0.6, c.over) : ramp(0.2, 0.9, g), 0.85, 0.2);
  },
};

/** One foot up against the fallen trunk and the hatchet along it: a limb a stroke, always on the far side of the wood from your own leg, a shuffle further each time. */
const limb: Act = {
  into: 460, beat: 560, out: 750, least: 3, most: 3, spot: [0.05, 0.34, -0.62], low: 'stoop', flies: 'wood',
  start: [{ at: 0.7, what: 'shift', k: 0.5 }], beats: [{ at: 0.34, what: 'swing', k: 0.7 }, { at: 0.46, what: 'strike', k: 0.9 }, { at: 0.72, what: 'free', k: 0.4 }], end: [{ at: 0.4, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, k = c.go, v = c.vary(1), X = [-0.02, 0.07, -0.05, 0.05], along = mix(X[c.n % 4], X[(c.n + (c.n + 1 < c.of ? 1 : 0)) % 4], ramp(0.6, 1, u)), hit = bump(0.48, 0.05, u), w = path(u, [[0, 0.55], [0.24, 1], [0.37, 0.72], [0.46, 0], [0.62, 0.02], [1, 0.55]], true)[0];
    down(h, 'stoop', k, { py: 0.84, pz: 0.12, lean: 0.74, nod: 0.62, fxL: -0.16, fzL: -0.36, fxR: 0.2, fzR: 0.2, faL: 0.1, faR: 0.5, kL: 0.28 });
    h.py += (0.035 * w - 0.03 * hit) * k; h.lean += (-0.16 * w + 0.1 * hit) * k; h.twist = (0.12 - 0.34 * w) * k; h.pyaw = -0.1 * w * k; h.roll = 0.05 * (1 - w) * k; h.px = along * 0.5 * k; h.nod -= 0.1 * w * k; h.turn = (0.04 + 0.12 * w) * k;
    const S: V = [0.05 + along, 0.34 + 0.02 * v, -0.62], D = unit(path(u, [[0, -0.05, 0.55, -0.8], [0.24, 0.12, 0.92, 0.35], [0.37, 0, 0.9, -0.45], [0.46, -0.12, -0.32, -0.94], [0.62, -0.12, -0.3, -0.94], [1, -0.05, 0.55, -0.8]], true)), E = unit([-0.25, -0.95, 0.2]);
    wield(h, x, 'hatchet', between(plus(plus(S, D, -0.32), E, -0.1), [0.26 + along * 0.6, 1.12, -0.12], w), D, E); if (c.over > 0.2) stow(h, x);
    hand(h, 'L', [-0.14 + h.px * 0.6, 0.62 + 0.02 * w, -0.33], unit([0.75, 0.15, -0.6]), c.over ? 1 - ramp(0, 0.5, c.over) : ramp(0.4, 1, k), 0.5, 0.35);
    stretch(h, x);
  },
};
/** No tool for it: a dead branch up off the ground, broken over the knee, and both halves under the arm; and you're down for the next as it's done. */
const OVER = 0.065, sticks: Act = { // (they lie on the sleeve, not in it)
  into: 430, beat: 1500, out: 900, least: 1, most: 1, spot: [0, 0.1, -0.5],
  start: [{ at: 0.6, what: 'shift', k: 0.5 }], beats: [{ at: 0.05, what: 'grab', k: 0.6 }, { at: 0.5, what: 'strike', k: 1 }, { at: 0.8, what: 'place', k: 0.6, say: 'sticks' }], end: [{ at: 0.4, what: 'grab', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, g = since(c, this.into), k = c.go, up = c.over ? 1 : ramp(0.08, 0.32, u), knee = swell(0.34, 0.47, 0.55, 0.7, u), snap = u >= 0.5 || c.over > 0, crack = bump(0.51, 0.03, u);
    down(h, 'stoop', c.over ? 0 : g * (1 - up), { py: 0.68, pz: 0.16, lean: 1.2, nod: 0.75, kL: 0.3, kR: 0.32 });
    // Up on the left leg, the right knee brought up under the stick.
    Object.assign(h, { px: -0.06 * knee, fyR: 0.42 * knee, fzR: h.fzR - 0.24 * knee, fpR: h.fpR + 0.5 * knee * (1 - knee) + 0.1 * knee, py: h.py - 0.03 * knee }); h.lean += 0.26 * knee + 0.1 * crack + 0.08 * up * k; h.nod += (0.42 * swell(0.2, 0.36, 0.6, 0.9, u) + 0.15 * ramp(0.7, 0.9, u)) * k; h.roll = 0.05 * knee; h.turn = 0.25 * ramp(0.66, 0.85, u) * k;
    const M = path(u, [[0, 0, 0.1, -0.5], [0.08, 0, 0.1, -0.5], [0.32, 0, 0.92, -0.42], [0.42, 0, 1.0, -0.4], [0.5, 0.04, 0.83, -0.4], [0.6, 0.02, 0.88, -0.4], [1, 0.02, 0.9, -0.38]]) as V, tuck = ramp(0.62, 0.86, u), a = snap ? 0.55 * (1 - Math.exp(-(Math.max(u, c.over ? 1 : 0) - 0.5) * 40)) * (1 - tuck) : 0, far = 0.29 - 0.03 * crack;
    const b = a / 0.55, dR = unit([1, 0.4 * b, -0.12 * b]), R = plus(M, dR, far), dL = unit([-1, 0.4 * b, -0.12 * b]), arm: V = [-0.17, h.py + 0.16, -0.35], lay = unit([0.25, 0.08, -1]);
    const away = c.over ? smooth((c.over - 0.3) / 0.5) : 0, armful = plus(between(arm, [-0.27, h.py + 0.3, 0.16], away), [0, OVER, 0]), kb = c.over ? 1 - ramp(0.75, 1, c.over) : 1;
    // Both halves come round to lie along the left forearm; the right hand lays the second one on.
    hand(h, 'L', snap ? between(plus(M, dL, far), plus(armful, [0.05, -0.05 - OVER, -0.05]), tuck) : plus(M, [-1, 0, 0], far), unit(between([0.9, 0.15, -0.3], [0.7, 0.3, -0.6], tuck)), c.over ? kb : ramp(0.25, 1, g), 0.12 + 0.35 * (1 - ramp(0.8, 1, g)), 0.1);
    hand(h, 'R', snap ? between(R, plus(armful, [0.1, 0.05, 0.03]), tuck) : plus(M, [1, 0, 0], far), unit(between([-0.9, 0.15, -0.3], [-0.8, 0.1, -0.6], tuck)), c.over ? 1 - ramp(0.1, 0.5, c.over) : ramp(0.25, 1, g), 0.12 + 0.35 * (1 - ramp(0.8, 1, g)), 0.1);
    const s = 1 - 0.6 * ramp(0.7, 0.98, away); if (!snap && g > 0.7) x.props.push({ what: 'gather-stick', at: M, dir: [-1, 0, -0.02], up: [0, 1, 0], size: ramp(0.55, 0.9, g) });
    else if (snap && away < 0.98) x.props.push({ what: 'gather-half', at: between(plus(M, dL, 0.235), armful, tuck), dir: unit(between(dL, lay, tuck)), up: [0, 1, 0], size: s }, { what: 'gather-half', at: between(plus(M, dR, 0.235), plus(armful, [-0.04, 0.004, 0.02]), tuck), dir: unit(between(dR, plus(lay, [-0.06, 0, 0]), tuck)), up: [0, 1, 0], size: s });
    stretch(h, x);
  },
};

export const acts = {
  berries, 'mushrooms-knife': shroom(true), 'mushrooms-hand': shroom(false), roots, stones, moss, seek, study, photo: photo(false), 'photo-sky': photo(true), sling, hunt, bbow: lodge, call, chew, 'pitch-knife': pitch(true), 'pitch-hand': pitch(false), 'bark-knife': bark(true), 'bark-hand': bark(false),
  'boughs-hatchet': boughs('hatchet'), 'boughs-knife': boughs('knife'), 'boughs-hand': boughs(null), 'blaze-hatchet': blaze('hatchet'), 'blaze-axe': blaze('axe'), 'blaze-knife': blazeKnife, 'blaze-saw': blazeSaw, 'deadfall-hatchet': limb, 'deadfall-hand': sticks,
} satisfies Record<string, Act>;

const ONE = new Set(['berries', 'roots', 'stones', 'moss', 'seek', 'study', 'sling', 'hunt', 'bbow', 'call', 'chew']);
export function pick({ id, tool: by, label, has }: Job): string | null {
  const knife = has('knife') || has('multitool');
  if (ONE.has(id)) return id;
  switch (id) {
    case 'mushrooms': case 'pitch': case 'bark': return `${id}-${knife ? 'knife' : 'hand'}`;
    case 'photo': return label?.includes('northern lights') ? 'photo-sky' : 'photo';
    case 'boughs': return `boughs-${has('hatchet') ? 'hatchet' : knife ? 'knife' : 'hand'}`;
    case 'blaze': return `blaze-${has('hatchet') ? 'hatchet' : knife ? 'knife' : has('axe') ? 'axe' : 'saw'}`;
    case 'deadfall': return by === 'hatchet' || has('hatchet') ? 'deadfall-hatchet' : 'deadfall-hand';
    default: return null;
  }
}
