/** At the water and on the ice: drinking, filling the pot, fishing, holes, nets, tip-ups. */
import * as THREE from 'three';
import { between, bump, down, hand, path, ramp, smooth, swell, tool, type Act, type Clock, type Hands } from '../acts';
import { gear, tool as tooled } from '../gear';
import type { Hold } from '../hold';
import { Build, mix, trs } from '../kit';
import { spear } from '../things';
import type { Job } from './index';
import type { Make } from './props';
import type { Stuffs } from './stuff';

type V = [number, number, number];

// ---- What's in the hands

const NET = '#7f8b74', TWINE = '#c6c4ae';
/** Twine along so many runs of places, three-sided and with no ends to it: a net is hundreds of lengths of it. */
function twine(b: Build, M: Stuffs, runs: V[][], r: number, color: string) {
  const pos: number[] = [], index: number[] = [], d = new THREE.Vector3(), a = new THREE.Vector3(), q = new THREE.Vector3();
  for (const run of runs) run.forEach((p, i) => {
    const s = run[Math.max(0, i - 1)], e = run[Math.min(run.length - 1, i + 1)], at = pos.length / 3; d.set(e[0] - s[0], e[1] - s[1], e[2] - s[2]).normalize(); a.set(d.y, d.z, d.x).cross(d).normalize(); q.crossVectors(d, a);
    for (let k = 0; k < 3; k++) { const w = k * 2.0944, c = Math.cos(w) * r, n = Math.sin(w) * r; pos.push(p[0] + a.x * c + q.x * n, p[1] + a.y * c + q.y * n, p[2] + a.z * c + q.z * n); }
    if (i) for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; index.push(at - 3 + k, at - 3 + j, at + k, at - 3 + j, at + j, at + k); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(index); g.computeVertexNormals(); b.add(M.plain, g, color);
}
const steps = <T>(n: number, f: (t: number, i: number) => T) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
/** A cooking pot hung by its wire bail from the fist at 0, black from the fire; `full`: with lake water to the brim. */
const pot = (full: boolean): Make => (S) => {
  if (S.tool) { const b = new Build().add(S.tool, tooled('potup'), 0xffffff, trs([0, -0.245, 0])); return full ? b.add(S.cut, new THREE.CircleGeometry(0.0945, 24).rotateX(-Math.PI / 2), '#22343b', trs([0, -0.137, 0])) : b; }
  const b = new Build(), R = 0.09, foot = -0.245, lip = -0.1, g = new THREE.LatheGeometry([[0, foot], [R * 0.93, foot], [R, foot + 0.02], [R, lip - 0.006], [R + 0.005, lip], [R - 0.004, lip + 0.001], [R - 0.006, foot + 0.03], [0, foot + 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  b.add(S.cut, g, '#ffffff').tone((_, y) => 0.014 + 0.11 * smooth((y - foot - 0.07) / 0.08));
  twine(b, S, [steps(14, (t): V => { const a = t * Math.PI; return [Math.cos(a) * (R + 0.004), lip - 0.012 + Math.sin(a) * 0.112, 0]; })], 0.0026, '#6a655c');
  for (const s of [-1, 1]) b.ball(S.cut, [s * (R + 0.002), lip - 0.014, 0], [0.006, 0.013, 0.012], '#55504a', [0, 0, 0], 6);
  if (full) b.add(S.cut, new THREE.CircleGeometry(R - 0.004, 20).rotateX(-Math.PI / 2), '#22343b', trs([0, lip - 0.012, 0]));
  return b;
};
const strand = (i: number, t: number, wide: number): V => { const a = i * 1.2566 + t * 5 + 0.7 * Math.sin(i * 2.1 + t * 7), r = (0.012 + wide * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.02))) * (0.8 + 0.3 * Math.sin(i * 5 + t * 9)); return [Math.cos(a) * r, Math.sin(a) * r * 1.3, -t]; };
/** A metre of net drawn together in the hand, its floats caught up in it. */
const webbing: Make = (S) => {
  const b = new Build(); twine(b, S, steps(4, (_, i) => steps(13, (t) => strand(i, t, 0.045))), 0.003, NET);
  twine(b, S, steps(23, (t, i) => [strand(i % 5, t, 0.045), strand((i * 2 + 1) % 5, Math.min(1, t + 0.06), 0.045)]), 0.0019, '#6f7a66');
  for (const [t, x] of [[0.3, 0.05], [0.72, -0.05]]) b.ball(S.cut, [x, -0.01, -t], [0.019, 0.017, 0.036], '#a58a5f', [0.2, x * 9, 0], 7);
  return b;
};
export const props: Record<string, Make> = {
  'water-pot': pot(false), 'water-potful': pot(true),
  /** A metre of line, for drawing tight between two places (`line`); and one that's thinner, for the long reach of a cast. */
  'water-line': (S) => { const b = new Build(); twine(b, S, [[[0, 0, 0], [0, 0, -1]]], 0.0015, TWINE); return b; },
  'water-cast': (S) => { const b = new Build(); twine(b, S, [[[0, 0, 0], [0, 0, -1]]], 0.0007, '#dcdccb'); return b; },
  'water-net': webbing, 'water-web': webbing,
  /** All that's been hauled in so far, let fall in a wet heap. */
  'water-heap': (S) => {
    const b = new Build().ball(S.cut, [0, 0.04, 0], [0.135, 0.07, 0.115], '#3d443a', [0, 0, 0], 8, 0.22, 4);
    twine(b, S, steps(3, (_, i) => steps(22, (t): V => { const a = t * 6.2832 * 1.6 + i * 1.7, q = 0.5 + 0.42 * Math.sin(a * 1.7 + i * 2), r = 0.165 - 0.1 * q * q; return [Math.cos(a) * r * 1.15, 0.02 + 0.11 * q + 0.006 * i, Math.sin(a) * r]; })), 0.0034, NET);
    for (const [x, y, z] of [[0.09, 0.1, 0.03], [-0.1, 0.085, -0.05], [0.0, 0.125, -0.05]]) b.ball(S.cut, [x, y, z], [0.036, 0.018, 0.019], '#a58a5f', [0.3, x * 20, 0.2], 7);
    return b;
  },
  /** The net gathered in loops, hanging from the hand at 0. */
  'water-skein': (S) => {
    const b = new Build(); twine(b, S, steps(5, (_, i) => steps(11, (t): V => { const a = t * 6.2832, w = 0.035 + 0.012 * Math.sin(i * 2.4), l = 0.15 + 0.025 * Math.sin(i * 1.9); return [Math.sin(a) * w * Math.cos(i * 0.5 - 1.2), -l + Math.cos(a) * l, Math.sin(a) * w * Math.sin(i * 0.5 - 1.2) * 1.6 + 0.006 * (i - 3)]; })), 0.0036, NET);
    for (const [y, z] of [[-0.24, 0.03], [-0.17, -0.045], [-0.29, -0.02]]) b.ball(S.cut, [0.02 * Math.sin(y * 40), y, z], [0.018, 0.034, 0.018], '#a58a5f', [0.3, 0, 0.3], 7);
    return b;
  },
  /** The net over your thighs as you sit on your heels, and out over the ground before them, torn in places. */
  'water-lap': (S) => {
    const b = new Build(), at = (i: number, j: number): V => { const x = -0.42 + i * 0.07, z = 0.05 - j * 0.095; return [x + 0.012 * Math.sin(j * 2 + i), Math.max(0.014 + 0.01 * Math.sin(i * 1.7 + j) ** 2, 0.41 - 1.02 * (0.05 - z) - 1.3 * Math.max(0, Math.abs(x) - 0.24) + 0.012 * Math.sin(i * 1.7 + j)), z]; }, runs: V[][] = [];
    for (let j = 0; j < 7; j++) for (let i = j % 2; i <= 12; i += 2) for (const s of [-1, 1]) if (i + s >= 0 && i + s <= 12 && !(j === 2 && (i === 6 || i === 8) && s > 0)) runs.push([at(i, j), at(i + s, j + 1)]);
    twine(b, S, runs, 0.0021, NET); return b;
  },
  /** A lake trout, or near enough, its mouth at 0 and its tail toward -z. */
  'water-fish': (S) => S.gear ? new Build().add(S.gear, gear('fishraw').rotateX(Math.PI / 2)) : new Build().ball(S.cut, [0, 0, -0.15], [0.02, 0.045, 0.15], '#8d9a8c', [0, 0, 0], 10).ball(S.cut, [0, 0, -0.32], [0.006, 0.05, 0.03], '#7c8878', [0, 0, 0], 6),
  /** The spear from things.ts, held a little behind its middle. */
  'water-spear': (S) => { const b = new Build(); spear(b, S, [0, 0, 0.62], [0, 0, -0.98]); return b; },
  /** A short stick with its line wound on between two notches, for jigging at a hole or wrapping a line on. */
  'water-jig': (S) => {
    const b = new Build().log(S.bark, [0, 0, 0.09], [0, 0.004, -0.36], 0.011, '#8f7d64', 0.0075, 7);
    twine(b, S, [steps(26, (t): V => { const a = t * 6.2832 * 8; return [Math.cos(a) * 0.0135, Math.sin(a) * 0.0135, -0.075 - t * 0.05]; })], 0.0022, TWINE); twine(b, S, [[[0.008, 0.009, -0.12], [0.004, 0.011, -0.25], [0, 0.004, -0.357]]], 0.0012, TWINE); return b;
  },
  /** Two sticks tied across each other, to lie over a hole; and the one that bends on them, with a rag of a flag at its end. */
  'water-sticks': (S) => { const b = new Build().log(S.bark, [-0.44, 0, 0.02], [0.42, 0.005, -0.02], 0.017, '#7d6c55', 0.013).log(S.bark, [0.02, 0.028, 0.34], [-0.02, 0.033, -0.33], 0.016, '#7d6c55', 0.012); twine(b, S, [steps(20, (t): V => { const a = t * 6.2832 * 3; return [Math.cos(a) * 0.024, 0.014 + Math.sin(a * 1.5) * 0.022, Math.sin(a) * 0.024]; })], 0.0028, '#a39c80'); return b; },
  'water-arm': (S) => {
    const b = new Build().log(S.wood, [0, 0, 0.17], [0, 0.012, -0.24], 0.0095, '#d8c6a2', 0.008, 7).log(S.wood, [0, 0.012, -0.24], [0, 0, -0.62], 0.008, '#d8c6a2', 0.005, 7), g = new THREE.PlaneGeometry(1, 1, 5, 3), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, v = p.getY(i); p.setXYZ(i, 0.015 * Math.sin(t * 7 + v * 2) * t, -t * 0.14 * (1 - 0.1 * v), -0.52 + v * 0.17); } g.computeVertexNormals(); return b.add(S.cloth, g, '#c4481f');
  },
  /** A flat netting needle whittled from a stick, wound with twine. */
  'water-needle': (S) => { const b = new Build().add(S.cut, new THREE.CylinderGeometry(0.0012, 0.0085, 0.05, 6).rotateX(-Math.PI / 2).scale(1, 0.4, 1), '#d8bd8c', trs([0, 0, -0.125])).box(S.cut, [0, 0, -0.03], [0.017, 0.006, 0.14], '#d2b684'); twine(b, S, steps(5, (_, i) => [[(i - 2.5) * 0.0026, 0.004, 0.035], [(i - 2.5) * 0.0026, 0.0045, -0.085]] as V[]), 0.0016, TWINE); return b; },
  /** The float at the end of a net, whittled and painted by the sun. */
  'water-float': (S) => { const b = new Build().ball(S.cut, [0, 0, -0.03], [0.024, 0.022, 0.055], '#b0925f', [0, 0, 0], 9); twine(b, S, [[[0.0, 0.0, 0.03], [0.012, -0.01, 0.07], [0, 0, 0.1]]], 0.0022, NET); return b; },
  /** A hook with a bit of meat on it. */
  'water-hook': (S) => { const b = new Build().ball(S.cut, [0.003, 0, -0.028], [0.012, 0.008, 0.018], '#8d3b30', [0.2, 0.3, 0], 7, 0.25, 3); twine(b, S, [steps(9, (t): V => [Math.sin(t * 4.2) * 0.009, 0, -0.012 - t * 0.035 + (t > 0.7 ? (t - 0.7) * 0.07 : 0)])], 0.0014, '#a7a6a0'); return b; },
  /** A handful of slush; and drops falling. */
  'water-slush': (S) => { const b = new Build(); for (const [x, y, z, r] of [[0, 0, 0, 0.034], [0.03, 0.005, 0.015, 0.022], [-0.028, 0.004, -0.012, 0.024], [0.008, 0.016, -0.026, 0.02], [-0.006, 0.02, 0.02, 0.016]]) b.ball(S.cut, [x, y, z], [r, r * 0.62, r * 0.9], r > 0.03 ? '#b9cfd8' : '#dbe8ee', [x * 30, z * 40, 0], 6, 0.25, r * 1000); return b; },
  'water-drops': (S) => { const b = new Build(); for (const [x, y, z, r] of [[0, 0, 0, 0.0055], [0.017, 0.035, 0.006, 0.0042], [-0.013, 0.06, -0.012, 0.005], [0.006, 0.1, 0.014, 0.0038], [-0.02, 0.14, 0.004, 0.0034]]) b.ball(S.cut, [x, y, z], [r, r * 1.7, r], '#c4d6da', [0, 0, 0], 5); return b; },
  /** A stick as long as your leg, for jabbing at the ice. */
  'water-staff': (S) => new Build().log(S.bark, [0, 0, 0.3], [0.006, -0.004, -0.25], 0.0155, '#8c7a62', 0.0145, 8).log(S.bark, [0.006, -0.004, -0.25], [-0.004, 0, -0.78], 0.0145, '#8c7a62', 0.011, 8),
};

/** Something drawn out from one place to another: a line, or a net. */
const line = (x: Hands, a: readonly number[], b: readonly number[], what = 'water-line') => { const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); if (l > 0.004) x.props.push({ what, at: [a[0], a[1], a[2]], dir: d, size: l }); };
/** Drops let go at `at`, `t` seconds after. */
const drops = (x: Hands, at: readonly number[], t: number, floor = 0) => { const y = at[1] - 0.03 - 4.9 * t * t; if (t > 0 && y > floor) x.props.push({ what: 'water-drops', at: [at[0], y, at[2]] }); };
/** Down at it till `a` of the way through leaving, and only then up. */
const stay = (c: Clock, a = 0.3) => (c.over ? 1 - ramp(a, 1, c.over) : c.go);
/** A hand put to it `a`..`b` of the way down, and let go of again `y`..`z` through leaving. */
const grips = (c: Clock, a: number, b: number, y: number, z: number) => (c.over ? 1 - ramp(y, z, c.over) : ramp(a, b, c.go));
/** The right hip, round behind: where things are fetched from and put back. */
const hip = (h: Hold): V => [0.24, h.py - 0.02 + Math.sin(h.lean) * 0.1, h.pz + 0.2];
/** From one lie to another that's nearly the other way round, by way of `side`: a stick is swung about, not turned inside out. */
const about = (a: readonly number[], b: readonly number[], k: number, side: V) => { const d = between(a, b, k), q = Math.sin(Math.PI * k); return [d[0] + side[0] * q, d[1] + side[1] * q, d[2] + side[2] * q] as V; };
/** Where your mouth is, as you hold yourself: the hand goes to it, not to where it ought to be. */
const mouth = (h: Hold): V => {
  const L = h.lean, a = h.ppitch + 0.3 * L, p = h.nod + 0.22 * L, q = (L + p) / 2, w = h.turn + 0.15 * h.twist;
  return [h.px - 0.16 * Math.sin(w) * Math.cos(p) - 0.33 * Math.sin(L) * Math.sin(h.twist), h.py + 0.1 * Math.cos(a) + 0.15 * Math.cos(0.62 * L) + 0.275 * Math.cos(L) + 0.075 * Math.cos(q) + 0.04 * Math.cos(p) - 0.15 * Math.sin(p), h.pz - 0.1 * Math.sin(a) - 0.15 * Math.sin(0.62 * L) - 0.275 * Math.sin(L) - 0.075 * Math.sin(q) - 0.15 * Math.cos(p) - 0.04 * Math.sin(p)];
};

// ---- At the water

/** On both knees and right down over it, back level, the chest nearly on your thighs: an arm reaches the water no other way. `up`: how far you've come back up off it. */
const over = (h: Hold, k: number, up = 0, more: Partial<Hold> = {}) => down(h, 'knees', k, { py: 0.45 + 0.03 * up, pz: 0.02 + 0.06 * up, lean: 1.84 - 1.2 * up, ppitch: 0.5 - 0.45 * up, nod: 0.55 - 0.13 * up, fzL: 0.4, fzR: 0.44, fxL: -0.13, fxR: 0.12, kL: 0.3, kR: 0.26, ...more });
/** By open water the ground runs down to it (a foot in two, or more): there it's the right knee, the left boot at the waterline, and down over that boot. */
const beside = (h: Hold, k: number, up = 0, more: Partial<Hold> = {}) => down(h, 'knee', k, { py: 0.46 + 0.06 * up, pz: 0.03 + 0.03 * up, lean: 1.8 - 1.2 * up, ppitch: 0.25 - 0.2 * up, nod: 0.5 - 0.12 * up, fxL: -0.2, fzL: -0.2, fxR: 0.15, fzR: 0.36, kL: 0.62, kR: 0.12, ...more });

const drink = (hole: boolean): Act => ({
  into: 520, beat: 540, out: 1300, least: 2, most: 2, spot: [0.02, 0, hole ? -0.63 : -0.5], low: hole ? 'knees' : 'knee',
  start: [{ at: 0.45, what: 'shift', k: 0.7 }], beats: [{ at: 0.1, what: 'dig', say: 'splash', k: 0.25, only: 'first' }, { at: 0.12, what: 'dig', say: 'slosh', k: 0.9 }, { at: 0.36, what: 'pull', say: 'drip', k: 0.9 }, { at: 0.58, what: 'reach', say: 'gulp', k: 1 }], end: [{ at: 0.02, what: 'reach', say: 'gulp', k: 0.6 }, { at: 0.24, what: 'pull', say: 'cloth', k: 0.9 }, { at: 0.6, what: 'shift', k: 0.6 }],
  // Down on your knees, or the one, and a hand; the other dips, comes up cupped and dripping to meet your mouth, twice; and you wipe your beard on your sleeve as you sit back.
  pose(h, c, x) {
    const last = c.n === c.of - 1, k = stay(c, 0.52), u = c.u, sip = swell(0.2, 0.46, last ? 2 : 0.66, last ? 3 : 0.95, u), sit = ramp(0, 0.3, c.over);
    (hole ? over : beside)(h, k, sip * 0.12 + sit * 0.62); h.twist = -0.1 + 0.2 * (1 - sip) * k; h.nod += 0.14 * (1 - sip) * k - 0.32 * bump(0.58, 0.12, u) * (1 - sit) - 0.25 * sit * k; h.roll = 0.05 * sip * k;
    hand(h, 'L', between(hole ? [-0.21, 0.045, -0.5] : [-0.36, 0.045, -0.2], [-0.17, 0.46, -0.2], ramp(0.08, 0.4, c.over)), [0.9, 0, -0.4], grips(c, 0.35, 0.85, 0.4, 0.66), 0.9);
    const M = mouth(h), lip: V = [M[0] + 0.045, M[1] - (hole ? 0.03 : -0.03), M[2] - 0.005], [q] = path(u, [[0, 0], [0.22, 0], [0.48, 1], [0.66, 1], ...(last ? [[1, 1]] : [[0.88, 0], [1, 0]])]), dip = path(u, [[0, 0.1, 0.03, -0.55], [0.09, 0.09, -0.045, -0.61], [0.2, 0.0, -0.04, -0.64], [0.34, 0.02, 0.1, -0.68], [0.66, 0.06, 0.1, -0.66], [0.84, 0.12, 0.15, -0.58], [1, 0.1, 0.03, -0.55]]), [a, b, d] = between([dip[0], dip[1] + (hole ? 0 : 0.18), dip[2] + (hole ? 0 : 0.13)], lip, q);
    const [e, f, g] = path(u, [[0, -0.7, 0, -0.7], [0.12, -0.5, 0, -0.85], [0.24, 0.1, 0.1, -1], [0.44, 0.75, 0.3, -0.6], [0.7, 0.75, 0.3, -0.6], ...(last ? [[1, 0.75, 0.3, -0.6]] : [[0.88, 0, 0, -1], [1, -0.7, 0, -0.7]])]);
    // Then the back of that sleeve across it, from the elbow to the cuff.
    const w = c.over, rub = path(w, [[0, 0.045, hole ? -0.03 : 0.03, -0.005], [0.14, -0.2, 0.0, -0.05], [0.2, -0.24, 0.01, -0.03], [0.38, -0.02, 0.0, -0.075], [0.5, 0.1, -0.12, -0.08], [0.6, 0.12, -0.3, 0.02]]), m = ramp(0.0, 0.14, w);
    hand(h, 'R', w ? [M[0] + rub[0], M[1] + rub[1], M[2] + rub[2]] : [a, b, d], w ? between([0.75, 0.3, -0.6], [-0.25, 0.9, 0.35], m) : [e, f, g], w ? 1 - ramp(0.42, 0.75, w) : ramp(0.3, 0.9, c.go), mix(0.42, 0.25, m), mix(0.1 + 1.6 * q, 0.8, m));
    if (!w && u > 0.28) drops(x, [a, b, d], (u - 0.28) * 0.54); if (!w && u > 0.42) drops(x, [a, b, d], (u - 0.42) * 0.54);
  },
});
const fill = (hole: boolean): Act => ({
  into: 560, beat: 1020, out: 1000, least: 1, most: 1, spot: [0.06, 0, hole ? -0.64 : -0.5], low: hole ? 'knees' : 'knee',
  start: [{ at: 0.14, what: 'grab', say: 'rummage', k: 0.5 }, { at: 0.24, what: 'grab', say: 'pot', k: 0.5 }, { at: 0.6, what: 'shift', k: 0.7 }], beats: [{ at: 0.14, what: 'dig', say: 'splash', k: 0.3 }, { at: 0.2, what: 'dig', say: 'fill', k: 1 }, { at: 0.52, what: 'pull', say: 'slosh', k: 0.9 }, { at: 0.7, what: 'pull', say: 'drip', k: 1 }, { at: 0.93, what: 'place', say: 'pot', k: 1 }], end: [{ at: 0.32, what: 'grab', say: 'pot', k: 0.5 }, { at: 0.55, what: 'shift', k: 0.6 }, { at: 0.86, what: 'place', say: 'rummage', k: 0.5 }],
  // The pot goes in on its side by the bail, mouth away from you, fills and rolls upright, and comes up heavy, the left hand under it, to be set down by your knee.
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.35), up = path(u, [[0, 0], [0.5, 0], [0.72, 0.5], [0.9, 0.34], [1, 0.4]])[0], heavy = swell(0.5, 0.62, 0.88, 0.95, u) * (1 - w), bank = hole ? 0 : 1 - ramp(0.55, 0.9, u);
    (hole ? over : beside)(h, k, up); h.twist = path(u, [[0, 0.12], [0.45, 0.14], [0.7, 0], [0.92, -0.34], [1, -0.3]])[0] * k; h.nod += 0.1 * k + 0.12 * heavy; h.lean += 0.06 * heavy; h.turn = path(u, [[0, 0], [0.6, 0], [0.92, -0.35], [1, -0.3]])[0] * k; h.roll = -0.06 * heavy;
    const at = path(u, [[0, 0.1, 0.2, -0.52], [0.1, 0.08, 0.1, -0.62], [0.24, 0.07, 0.045, -0.66], [0.42, 0.06, 0.035, -0.66], [0.52, 0.07, 0.12, -0.63], [0.7, 0.08, 0.52, -0.52], [0.8, 0.17, 0.47, -0.46], [0.93, 0.32, 0.25, -0.34], [1, 0.32, 0.25, -0.34]]) as V, tilt = path(u, [[0, 0.15], [0.12, 0.75], [0.3, 1.0], [0.42, 0.75], [0.54, 0.1], [0.66, -0.06], [0.8, 0.04], [0.93, 0], [1, 0]])[0], B = hip(h); at[1] += 0.2 * bank; at[2] += 0.13 * bank + (hole ? 0 : 0.2 * ramp(0.8, 0.93, u));
    // Out from beside the pack, and back there.
    const take = c.over ? 1 : ramp(0.24, 0.85, c.go), away = ramp(0.36, 0.86, w), P = between(between(B, at, take), B, away); if (away) P[0] += 0.12 * Math.sin(Math.PI * away);
    hand(h, 'R', P, between([-1, 0, 0], [-0.4, -0.1, -0.9], Math.max(1 - take, away)), grips(c, 0, 0.24, 0.9, 1), 0, 0.3 * (1 - take));
    const low = Math.max(0, heavy), L = path(u, [[0, -0.2, 0.05, -0.46], [0.46, -0.2, 0.05, -0.46], [0.62, -0.06, 0.1, -0.56], [0.7, -0.05, 0.27, -0.5], [0.8, 0.05, 0.22, -0.45], [0.88, 0.16, 0.12, -0.37], [1, -0.05, 0.36, -0.3]]) as V, brace = bank * (1 - ramp(0.46, 0.62, u)); L[0] -= 0.16 * brace; L[1] += 0.2 * (bank - brace); L[2] += 0.13 * (bank - brace) + 0.26 * brace;
    hand(h, 'L', L, between([0.9, 0, -0.4], [0.35, -0.25, -0.9], low), grips(c, 0.3, 0.85, 0.1, 0.5), 0.7 - 0.25 * low, 0.25 * low);
    if (c.go > 0.24 && !w || w && away < 1) x.props.push({ what: u > 0.36 ? 'water-potful' : 'water-pot', at: P, dir: between([0, 0, -1], [0.9, 0, -0.4], Math.max(1 - take, away)), up: [0, Math.cos(tilt), -Math.sin(tilt)], size: Math.min(1, 0.4 + (w ? (1 - away) * 5 : (c.go - 0.24) * 6)) });
    if (!w) for (const s of [0.56, 0.62, 0.7]) if (u > s) drops(x, [at[0] + (s - 0.62) * 0.7, at[1] - 0.2, at[2]], (u - s) * 1.02);
  },
});

// ---- Fishing

/** From the bank, with the rod: back over the shoulder, out, the slack taken up; a twitch and a twitch; and you strike. (79_34, somebody casting.) */
const cast: Act = {
  into: 480, beat: 2600, out: 900, least: 1, most: 1, spot: [0, 0, -0.75],
  start: [{ at: 0.3, what: 'grab', say: 'rummage', k: 0.3 }], beats: [{ at: 0.13, what: 'swing', say: 'swish', k: 0.5 }, { at: 0.237, what: 'swing', say: 'cast', k: 1 }, { at: 0.283, what: 'swing', say: 'swish', k: 0.4 }, { at: 0.37, what: 'place', say: 'plop', k: 0.8 }, { at: 0.43, what: 'pull', say: 'reel', k: 0.8 }, { at: 0.855, what: 'swing', say: 'swish', k: 0.8 }, { at: 0.92, what: 'pull', say: 'reel', k: 1 }], end: [{ at: 0.6, what: 'grab', say: 'cloth', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, k = stay(c, 0.1), wind = swell(0.08, 0.19, 0.205, 0.27, u), out = swell(0.2, 0.27, 0.36, 0.5, u), hit = ramp(0.845, 0.875, u), twitch = bump(0.6, 0.012, u) + 0.7 * bump(0.655, 0.012, u) + bump(0.77, 0.013, u), look = ramp(0.28, 0.4, u);
    Object.assign(h, { fxL: -0.14, fzL: -0.22 * k, fxR: 0.17, fzR: 0.13 * k, faR: 0.12 + 0.35 * k, kL: 0.16, kR: 0.2 });
    h.py -= (0.035 + 0.03 * wind + 0.02 * hit) * k; h.pz = (-0.05 + 0.11 * wind - 0.12 * out + 0.07 * hit) * k; h.lean = 0.06 + (0.1 * look - 0.1 * wind + 0.2 * out - 0.24 * hit + 0.02 * Math.sin(c.t * 1.3)) * k; h.twist = (-0.12 - 0.5 * wind + 0.34 * out - 0.14 * hit) * k; h.pyaw = (-0.12 - 0.2 * wind + 0.16 * out) * k; h.turn = (0.12 + 0.3 * wind - 0.2 * out) * k; h.nod = (-0.02 - 0.14 * wind + 0.16 * look - 0.08 * hit) * k; h.fpR = 0.25 * out;
    const at = path(u, [[0, 0.14, 1.1, -0.42], [0.1, 0.2, 1.16, -0.38], [0.185, 0.3, 1.43, -0.02], [0.215, 0.29, 1.47, -0.04], [0.262, 0.12, 1.48, -0.52], [0.31, 0.1, 1.28, -0.56], [0.42, 0.12, 1.1, -0.47], [0.52, 0.12, 1.1, -0.47], [0.76, 0.13, 1.09, -0.45], [0.84, 0.13, 1.09, -0.45], [0.875, 0.17, 1.3, -0.3], [1, 0.16, 1.27, -0.32]]) as V;
    const [e] = path(u, [[0, 0.5], [0.03, 0.56], [0.1, 1.24], [0.18, 2.08], [0.215, 2.35], [0.262, 1.05], [0.3, 0.32], [0.42, 0.22], [0.5, 0.21], [0.8, 0.2], [0.84, 0.2], [0.875, 0.95], [0.92, 0.86], [1, 0.92]]), rise = e + 0.13 * twitch, side = path(u, [[0, 0], [0.19, 0.22], [0.262, 0.04], [0.4, 0], [1, -0.04]])[0];
    // Leaving it, the line's wound in and the rod comes round upright by your side.
    const w = c.over, a = mix(rise, 1.25, ramp(0.5, 0.9, w)), dir: V = [Math.sin(side), Math.sin(a), -Math.cos(a)], tip: V = [0, 1, 2].map((i) => at[i] + dir[i] * 1.89) as V;
    const reel = swell(0.39, 0.43, 0.54, 0.58, u) + swell(0.88, 0.92, 2, 3, u) * (1 - ramp(0.5, 0.62, w)), q = c.t * 15, L: V = [at[0] - 0.07 - 0.02 * reel, at[1] - 0.03 + 0.035 * Math.sin(q) * reel, at[2] - 0.03 + 0.035 * Math.cos(q) * reel];
    const both = swell(0.03, 0.12, 0.3, 0.38, u), butt: V = [at[0] - dir[0] * 0.13 - 0.02, at[1] - dir[1] * 0.13, at[2] - dir[2] * 0.13];
    tool(h, x, 'rod', at, dir, [0, -dir[2] ? -Math.cos(a) : -1, -Math.sin(a)], [NaN, 0]); hand(h, 'L', between(L, butt, both), between([0.5, 0.5, -0.7], dir, both), ramp(0.3, 0.9, k), 0.2 * (1 - both), 0.2);
    // The hook hangs off the tip, drags behind it going back, and is thrown.
    const hang: V = [tip[0], tip[1] - 0.55, tip[2]], sea: V = [0.12, -0.3, -4.6], fly = ramp(0.235, 0.37, u), home = ramp(0.05, 0.5, w), to = u < 0.235 ? between(hang, [tip[0] + 0.05, tip[1] - 0.35, tip[2] + 0.45], ramp(0.05, 0.225, u)) : between(between([tip[0] + 0.05, tip[1] - 0.35, tip[2] + 0.45], sea, fly), hang, home);
    if (u >= 0.235) to[1] += 1.5 * Math.sin(Math.PI * fly) * (1 - fly * 0.6) * (1 - home);
    if (c.go > 0.72) line(x, tip, to, 'water-cast');
  },
};
/** On your heels over a hole in the ice with a short stick, the other arm over your knees: little lifts, a wait, the line felt with a finger; and up with it. */
const jig: Act = {
  into: 600, beat: 2400, out: 1000, least: 1, most: 1, spot: [0.05, 0, -0.6], low: 'squat',
  start: [{ at: 0.2, what: 'grab', say: 'rummage', k: 0.4 }, { at: 0.7, what: 'shift', k: 0.7 }], beats: [{ at: 0.08, what: 'pull', say: 'drip', k: 0.5 }, { at: 0.29, what: 'pull', say: 'drip', k: 0.7 }, { at: 0.5, what: 'shift', k: 0.2 }, { at: 0.68, what: 'pull', say: 'drip', k: 0.5 }, { at: 0.865, what: 'swing', say: 'swish', k: 0.6 }, { at: 0.95, what: 'pull', say: 'slosh', k: 0.4 }], end: [{ at: 0.25, what: 'pull', say: 'drip', k: 1 }, { at: 0.6, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.45), lift = bump(0.08, 0.022, u) + 0.8 * bump(0.15, 0.022, u) + 1.1 * bump(0.29, 0.025, u) + 0.7 * bump(0.36, 0.02, u) + 0.9 * bump(0.68, 0.022, u) + 0.6 * bump(0.745, 0.02, u), hit = ramp(0.85, 0.885, u), feel = swell(0.42, 0.5, 0.6, 0.66, u);
    down(h, 'squat', k, { py: 0.41, pz: 0.13, nod: 0.46, lean: 0.86, ppitch: -0.1, fpL: 0.32, fpR: 0.62, fzL: -0.13, fzR: 0.02 }); const b = Math.sin(c.t * 1.7) * 0.006; h.px = (0.012 * Math.sin(c.t * 0.9) + 0.02 * feel) * k; h.lean += (b - 0.12 * hit + 0.22 * feel - 0.02 * lift) * k; h.nod += (0.12 * feel - 0.1 * hit) * k; h.turn = (0.05 - 0.16 * bump(0.5, 0.07, u) + 0.05 * Math.sin(c.t * 1.1)) * k; h.twist = (0.06 + 0.1 * hit) * k; h.py += 0.03 * hit * k;
    const B = hip(h), take = c.over ? 1 : ramp(0.2, 0.8, c.go), away = ramp(0.4, 0.75, w), at = [0.14, 0.53 + 0.035 * lift + 0.2 * hit + b, -0.29 + 0.03 * hit] as V, P = between(between(B, at, take), B, away), a = mix(-0.08 + 0.26 * lift + 0.75 * hit, 0.5, away), dir = about([-0.2, Math.sin(a), -Math.cos(a)], [0.1, 0.3, 0.9], Math.max(1 - take, away), [0.9, 0.3, 0]);
    hand(h, 'R', P, dir, grips(c, 0, 0.2, 0.8, 1), 0, 0.1);
    // The other arm lies over your knees, but for when that hand feels the line, and at the end when it takes hold of it.
    const l = Math.hypot(...dir), tip: V = [0, 1, 2].map((i) => P[i] + dir[i] / l * 0.357) as V, hole: V = [0.05, -0.1, -0.61], held = Math.max(feel, ramp(0.88, 0.95, u) * (1 - ramp(0.4, 0.55, w))), pull = Math.max(ramp(0.94, 1, u) * 0.12, 0) + 0.2 * bump(0.25, 0.08, w);
    hand(h, 'L', between([0.07, 0.56, -0.38], [0.03, mix(0.42, 0.58, hit) + pull, mix(-0.57, -0.47, hit)], held), between([0.95, 0.1, 0.3], [0.75, 0.3, -0.6], held), grips(c, 0.35, 0.95, 0.55, 0.9), mix(0.35, 0.12, held), 0.15);
    if (c.go > 0.2 || w) { x.props.push({ what: 'water-jig', hand: 'R', size: Math.min(1, 0.4 + (w ? (1 - away) * 5 : (c.go - 0.2) * 5)) }); if ((c.go > 0.7 && !w) || (w && w < 0.45)) { const end = between(hole, [0.05, tip[1] - 0.3, -0.6], ramp(0.2, 0.44, w)), s = clamp01((tip[1] - h.ly) / (tip[1] - end[1] || 1)), mid = between(between(tip, end, s), [h.lx, h.ly, h.lz], held > 0.9 ? (held - 0.9) * 10 : 0); line(x, tip, mid); line(x, mid, end); } }
  },
};
/** Still as a heron, the spear up by your ear and its point over the water; then all your weight down it. */
const stab: Act = {
  into: 560, beat: 2200, out: 900, least: 1, most: 1, spot: [0, 0, -0.95], low: 'stoop',
  start: [{ at: 0.18, what: 'grab', say: 'sticks', k: 0.5 }], beats: [{ at: 0.4, what: 'shift', k: 0.2 }, { at: 0.6, what: 'swing', say: 'swish', k: 1 }, { at: 0.64, what: 'strike', say: 'splash', k: 0.8 }, { at: 0.86, what: 'free', say: 'slosh', k: 0.9 }, { at: 0.95, what: 'pull', say: 'drip', k: 1 }], end: [{ at: 0.4, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.15), coil = swell(0.46, 0.57, 0.585, 0.63, u), hit = path(u, [[0, 0], [0.58, 0], [0.65, 1], [0.78, 1], [0.9, 0.42], [1, 0.36]])[0], s = Math.sin(c.t * 0.8) * 0.5 + Math.sin(c.t * 1.9) * 0.2;
    down(h, 'stoop', k, { py: 0.91, pz: 0.02, lean: 0.52, ppitch: 0.1, nod: 0.62, fxL: -0.13, fzL: -0.27, fxR: 0.19, fzR: 0.2, faL: 0.1, faR: 0.5, kL: 0.2, kR: 0.2 });
    h.py += (-0.03 * coil - 0.11 * hit) * k; h.pz -= (0.1 * hit - 0.05 * coil) * k; h.lean += (0.42 * hit - 0.08 * coil + 0.008 * s) * k; h.twist = (-0.34 - 0.12 * coil + 0.62 * hit + 0.02 * s) * k; h.turn = (0.3 - 0.36 * hit + 0.05 * s) * k; h.roll = 0.06 * hit * k; h.fpR = 0.55 * hit * k; h.nod += 0.12 * hit * k;
    const hold = between([0.27, 1.4, -0.0], [0.13, 0.66, -0.56], hit) as V; hold[1] += 0.035 * coil + 0.004 * s; hold[2] += 0.07 * coil;
    const spot: V = [0.03 * s * (1 - hit), 0, -0.95], aim: V = [spot[0] - hold[0], spot[1] - hold[1], spot[2] - hold[2]], l = Math.hypot(...aim), B = hip(h), take = c.over ? 1 : ramp(0.18, 0.85, c.go), away = ramp(0.35, 0.8, w), off = Math.max(1 - take, away), P = between(hold, B, off); P[1] += 0.25 * Math.sin(Math.PI * off); P[0] += 0.14 * Math.sin(Math.PI * off);
    const dir = about([aim[0] / l, aim[1] / l, aim[2] / l], [0.1, 0.96, 0.15], smooth(off), [0.75, 0, -0.35]); hand(h, 'R', P, dir, grips(c, 0, 0.18, 0.85, 1), 0, 0.55 * (1 - hit));
    // The left hand out for balance, and on the shaft to lift it clear.
    const on = swell(0.8, 0.9, 2, 3, u) * (1 - ramp(0, 0.3, w)), shaft: V = [0, 1, 2].map((i) => P[i] + dir[i] * 0.13) as V;
    hand(h, 'L', between([-0.34, 0.98 - 0.12 * hit, -0.52 + 0.1 * hit], shaft, on), between([0.8, 0.1, -0.6], dir, on), ramp(0.3, 0.9, k), 0.6 * (1 - on), 0.3);
    if (c.go > 0.18 || w) x.props.push({ what: 'water-spear', hand: 'R', size: Math.min(1, 0.35 + (w ? (1 - away) * 5 : (c.go - 0.18) * 5)) }); if (u > 0.84 && !w) drops(x, [0.02, 0.35, -0.9], (u - 0.84) * 2.2);
  },
};

// ---- Through the ice

const LAND = 0.55;
/** Which way the blade leans, turn about from stroke to stroke, so a wedge comes out and not a slot. */
const lean = (c: Clock) => mix(c.n % 2 ? 1 : -1, c.n % 2 ? -1 : 1, ramp(0.62, 0.95, c.u));
/** A swing seen from the side: how the head lies (`a`: up from straight ahead, past your ear at 2) and which way its edge then looks. */
const swung = (a: number, s = 0): [V, V] => [[-0.05 * s, Math.sin(a), -Math.cos(a)], [0.28 * s, -Math.cos(a), -Math.sin(a)]];

/** Done with, a tool comes up with you to your side, `k` of the way, before it's put by (`along`: how far up it you have it). */
const aside = (h: Hold, k: number, along = 0) => { for (const [n, v] of [['tx', 0.27], ['ty', 0.82 + 0.42 * along], ['tz', -0.14 + 0.9 * along], ['tu', 0.05], ['tv', -0.42], ['tw', -0.9], ['bu', 0], ['bv', -0.9], ['bw', 0.42]] as const) h[n] = mix(h[n], v, k); };

/** Two hands to the axe and the feet well apart, up past the ear and down through the ice between them. Then its blade drags the broken ice out. */
const hew: Act = {
  into: 480, beat: 720, out: 1500, least: 2, most: 4, spot: [0, 0, -0.84], low: 'stoop', flies: 'ice', stays: 9000,
  start: [{ at: 0.4, what: 'grab', k: 0.4 }], beats: [{ at: 0.1, what: 'free', say: 'wrench', k: 0.5 }, { at: LAND - 0.08, what: 'swing' }, { at: LAND, what: 'strike' }, { at: LAND, what: 'strike', say: 'icecrack', k: 0.8, only: 'last' }], end: [{ at: 0.14, what: 'pull', say: 'icescoop', k: 1 }, { at: 0.42, what: 'pull', say: 'icescoop', k: 0.8 }, { at: 0.75, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.55), v = c.vary(1), first = c.n ? 1 : ramp(0, 0.2, u) * 0.4 + 0.6, s = lean(c) * (1 - w), high = path(u, [[0, 0], [0.06, 0.02], [0.28, 1], [0.37, 0.96], [LAND + 0.02, 0], [0.7, 0], [1, 0]])[0] * (0.97 + 0.03 * v), jar = bump(LAND + 0.04, 0.035, u);
    down(h, 'stoop', k, { py: 0.74, pz: 0.08, lean: 1.13, ppitch: 0.17, nod: 0.28, fxL: -0.29, fxR: 0.3, fzL: -0.07, fzR: 0.05, faL: 0.3, faR: 0.35, kL: 0.42, kR: 0.45 });
    h.py += (0.165 * high - 0.02 * jar) * k; h.pz -= 0.07 * high * k; h.lean -= (0.93 * high + 0.03 * jar) * k; h.twist = (0.15 - 0.35 * high + 0.05 * s) * k; h.roll = 0.05 * s * (1 - high) * k; h.nod += 0.22 * high * k; h.turn = 0.1 * high * k; h.fpR = 0.12 * high * k;
    // Broken ice, dragged up over the edge toward you, twice.
    const rake = path(w, [[0, 0, 0], [0.1, -0.02, 0.03], [0.26, 0.14, 0], [0.32, 0.1, 0.06], [0.4, -0.03, 0.02], [0.52, 0.16, 0], [0.75, 0.1, 0.12], [1, 0.1, 0.12]]);
    const [px, py, pz] = path(u, [[0, 0, 0.465, -0.43], [0.09, 0, 0.5, -0.4], [0.2, 0.11, 0.98, -0.4], [0.29, 0.17, 1.38, -0.2], [0.35, 0.14, 1.47, -0.16], [0.47, 0.05, 0.94, -0.47], [LAND, 0, 0.465, -0.43], [0.7, 0, 0.465, -0.43]], true), [a] = path(u, [[0, -0.55], [0.09, -0.42], [0.2, 0.6], [0.29, 1.75], [0.35, 2.2], [0.47, 0.8], [LAND, -0.55], [0.7, -0.55]], true), [near] = path(u, [[0, -0.02], [0.11, -0.03], [0.23, -0.32], [0.33, -0.42], [LAND, -0.02], [0.8, -0.02]], true);
    const [dir, edge] = swung(a, s), flat = ramp(0, 0.12, w); tool(h, x, 'axe', [px + 0.045 * s * first + 0.1 * rake[0], py + rake[1] + 0.03 * v * high, pz + rake[0] * 1.3], dir, between(edge, [0.55, -0.75, 0.3], flat), [0.085, near]); aside(h, 1 - k);
    for (const [a, b, X, Z, size, D] of [[0.12, 0.27, 0.05, -0.56, 1.3, 0], [0.41, 0.53, -0.06, -0.53, 1.1, 1]] as const) if (w > a) { const q = ramp(a, b, w); x.props.push({ what: 'water-slush', at: [X, 0.03 * Math.sin(Math.PI * q) - 0.03 * (1 - q) + 0.012 * q, mix(-0.8, Z, q)], dir: [D, 0, D ? 0.3 : -1], size }); }
  },
};
/** A slushy handful off the near side of the hole with your left hand, from your knee, and away to the side: `t` 0..1. Gives back where the hand is, and shows what it has. */
function skim(t: number, x: Hands, turn: number): V {
  const at = (t: number) => path(t, [[0, -0.23, 0.52, -0.33], [0.16, -0.2, 0.34, -0.46], [0.34, -0.06, -0.015, -0.535], [0.48, -0.1, 0.02, -0.5], [0.6, -0.17, 0.12, -0.47], [0.75, -0.36, 0.22, -0.44], [1, -0.23, 0.52, -0.33]]) as V, has = (p: V): V => [p[0], p[1] - 0.045, p[2] - 0.03], P = at(t), f = clamp01((t - 0.72) / 0.22), lies = flung(turn), go = between(has(at(0.72)), lies.at, f);
  if (t > 0.4) x.props.push({ ...lies, at: f ? [go[0], go[1] + 0.12 * f * (1 - f), go[2]] : has(P), size: Math.min(1, (t - 0.4) * 8) });
  return P;
}
/** Where that has been flung to: the first of it, or the next. */
const flung = (n: number) => ({ what: 'water-slush', at: [-0.62 - 0.05 * n, 0.012, -0.46 + 0.09 * n] as V, dir: [n ? 0.6 : -0.3, 0, -1] as V });
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
/** One hand's short blows on one knee: how high it's lifted (0 bitten in .. 1), and the hatchet, or an axe held short, with its edge then on `z`. */
function peck(h: Hold, x: Hands, axe: boolean, high: number, s: number, z: number, rest = 0) {
  const a = -0.5 + 2.35 * smooth(high), [dir, edge] = swung(a, s), along = axe ? 0.3 : 0, deep = axe ? 0.2 : 0.117, bite: V = [0.03 * s - 0.3 * dir[0] - deep * edge[0], 0.3 * 0.479 + deep * 0.878 - 0.015, z + 0.3 * 0.878 - deep * 0.479], fist = between(between(bite, [0.22, 0.86, -0.3], path(high, [[0, 0], [0.5, 0.55], [1, 1]])[0]), [0.3, 0.46, -0.32], rest), d = between(dir, [-0.35, -0.55, -0.75], rest);
  const l = Math.hypot(...d); tool(h, x, axe ? 'axe' : 'hatchet', [fist[0] - along * d[0] / l, fist[1] - along * d[1] / l, fist[2] - along * d[2] / l], d, between(edge, [0.3, -0.8, 0.5], rest), [NaN, -along]);
}
const KNEELT: Partial<Hold> = { py: 0.5, pz: 0.03, lean: 1.22, ppitch: 0.1, nod: 0.5, fxL: -0.23, fzL: -0.27, kL: 0.62 };
/** With the hatchet it's done on one knee, the left hand braced on the other, and at the end the slush is scooped out. */
const chip: Act = {
  into: 480, beat: 460, out: 1700, least: 3, most: 5, spot: [0, 0, -0.64], low: 'knee', flies: 'ice', stays: 9000,
  start: [{ at: 0.4, what: 'grab', k: 0.3 }, { at: 0.7, what: 'shift', k: 0.6 }], beats: [{ at: LAND - 0.1, what: 'swing', k: 0.6 }, { at: LAND, what: 'strike', k: 0.8 }, { at: LAND, what: 'strike', say: 'icecrack', k: 0.6, only: 'last' }], end: [{ at: 0.11, what: 'dig', say: 'icescoop', k: 0.8 }, { at: 0.24, what: 'place', say: 'slosh', k: 0.4 }, { at: 0.37, what: 'dig', say: 'icescoop', k: 0.7 }, { at: 0.5, what: 'place', say: 'slosh', k: 0.4 }, { at: 0.75, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.56), s = lean(c), high = path(u, [[0, 0], [0.07, 0.02], [0.29, 1], [0.35, 0.97], [LAND, 0], [0.7, 0], [1, 0]])[0] * (0.9 + 0.1 * c.vary(2)), jar = bump(LAND + 0.04, 0.05, u), t = w < 0.02 ? 0 : clamp01((w - 0.02) / 0.52) * 2, dig = w > 0.02 && w < 0.54 ? Math.sin(Math.PI * (t % 1)) : 0;
    down(h, 'knee', k, KNEELT); h.lean += (-0.24 * high + 0.05 * jar + 0.42 * dig) * k; h.py += (0.025 * high - 0.012 * jar - 0.05 * dig) * k; h.twist = (0.06 - 0.3 * high - 0.18 * dig) * k; h.roll = 0.04 * s * (1 - high) * k; h.nod += (0.12 * high + 0.1 * dig) * k; h.turn = 0.1 * high * k;
    peck(h, x, false, high, s, -0.64, ramp(0, 0.1, w)); aside(h, 1 - k);
    if (t >= 1) x.props.push(flung(0)); const L = skim(t < 1 ? t : Math.max(0.001, t - 1), x, t < 1 ? 0 : 1);
    hand(h, 'L', L, between([0.9, 0.1, -0.2], [0.35, 0.1, -0.9], dig), grips(c, 0.35, 0.9, 0.56, 0.8), 0.6 - 0.2 * dig, 0.15);
  },
};
/** A night's skin on an old hole is only tapped through, and skimmed off the water with the hand. */
const reopen = (axe: boolean): Act => ({
  into: 470, beat: 1120, out: 1300, least: 1, most: 1, spot: [0, 0, -0.64], low: 'knee', flies: 'ice', stays: 9000,
  start: [{ at: 0.4, what: 'grab', k: 0.3 }, { at: 0.7, what: 'shift', k: 0.6 }], beats: [{ at: 0.165, what: 'strike', k: 0.5 }, { at: 0.345, what: 'strike', k: 0.45 }, { at: 0.52, what: 'strike', k: 0.3 }, { at: 0.72, what: 'dig', say: 'icescoop', k: 0.8 }, { at: 0.89, what: 'place', say: 'slosh', k: 0.4 }], end: [{ at: 0.14, what: 'dig', say: 'icescoop', k: 0.6 }, { at: 0.32, what: 'place', say: 'slosh', k: 0.3 }, { at: 0.55, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.45), high = 0.62 * bump(0.08, 0.055, u) + 0.52 * bump(0.255, 0.05, u) + 0.34 * bump(0.435, 0.045, u), t = w ? clamp01(w / 0.42) : 0, one = clamp01((u - 0.58) / 0.42), dig = Math.sin(Math.PI * (w ? t : one)), rest = ramp(0.54, 0.68, u);
    down(h, 'knee', k, KNEELT); h.lean += (-0.18 * high + 0.42 * dig) * k; h.twist = (0.05 - 0.26 * high - 0.18 * dig) * k; h.nod += (0.08 * high + 0.1 * dig) * k; h.py += (0.02 * high - 0.05 * dig) * k;
    peck(h, x, axe, high, u < 0.3 ? -1 + 2 * ramp(0.17, 0.3, u) : 1 - 1.5 * ramp(0.35, 0.48, u), -0.64, rest); aside(h, 1 - k, axe ? 0.3 : 0);
    if (w) x.props.push(flung(0)); const L = skim(w ? t : one, x, w ? 1 : 0);
    hand(h, 'L', L, between([0.9, 0.1, -0.2], [0.35, 0.1, -0.9], dig), grips(c, 0.35, 0.9, 0.46, 0.75), 0.6 - 0.2 * dig, 0.15);
  },
});
/** Or stood over it and jabbed at with a pole, straight down, two-handed; and the pole stirred round to clear it. */
const jab: Act = {
  into: 470, beat: 400, out: 1300, least: 3, most: 3, spot: [0.02, 0, -0.62], low: 'stoop', flies: 'ice',
  start: [{ at: 0.4, what: 'grab', k: 0.4 }], beats: [{ at: LAND - 0.08, what: 'swing', k: 0.3 }, { at: LAND, what: 'strike', k: 0.7 }], end: [{ at: 0.1, what: 'dig', say: 'slosh', k: 0.8 }, { at: 0.32, what: 'dig', say: 'icescoop', k: 0.7 }, { at: 0.75, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.5), up = path(u, [[0, 0], [0.08, 0.02], [0.34, 1], [0.42, 1], [LAND, 0], [0.72, 0], [1, 0]])[0] * (0.9 + 0.14 * c.vary(3)), jar = bump(LAND + 0.04, 0.05, u), r = ramp(0.03, 0.14, w) * (1 - ramp(0.5, 0.62, w)), a = w * 13;
    down(h, 'stoop', k, { py: 0.87, pz: 0.09, lean: 0.6, ppitch: 0.12, nod: 0.62, fxL: -0.2, fxR: 0.21, fzL: -0.12, fzR: 0.1, kL: 0.3, kR: 0.3 });
    h.py += (0.035 * up - 0.03 * jar) * k; h.lean += (-0.2 * up + 0.06 * jar + 0.2 * r) * k; h.twist = (0.1 - 0.06 * up + 0.06 * r * Math.sin(a)) * k; h.px += 0.015 * r * Math.cos(a);
    const side = 0.07 * lean(c) * (1 - w), foot: V = [0.02 + side * (1 - up) + 0.11 * r * Math.sin(a), 0.3 * up - 0.02 - 0.05 * r + 0.2 * ramp(0.52, 0.7, w), -0.62 + 0.1 * r * Math.cos(a)], top: V = [0.15, 1.42 + 0.3 * up, -0.2 - 0.05 * up], l = Math.hypot(top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]), d: V = [(foot[0] - top[0]) / l, (foot[1] - top[1]) / l, (foot[2] - top[2]) / l];
    tool(h, x, 'chisel', [foot[0] - d[0] * 1.01, foot[1] - d[1] * 1.01, foot[2] - d[2] * 1.01], d, [0, 0.2, -1], [w > 0.72 ? NaN : -0.13, 0.08]); aside(h, 1 - k);
  },
};
/** The ice at the bank tried two ways: a blow or a jab, to see how thick it is, and then a foot put out on it and your weight let down on that a little at a time. */
const foot = (h: Hold, t: number, k: number) => { // the left foot out, the weight coming over it, a bounce, and back off it
  const a = clamp01(t / 0.18), b = clamp01((t - 0.82) / 0.18), out = smooth(a) * (1 - smooth(b)), on = swell(0, 0.18, 0.82, 1, t), bear = path(t, [[0, 0], [0.22, 0], [0.45, 0.55], [0.55, 0.5], [0.7, 1], [0.78, 0.9], [1, 0]])[0];
  h.fzL = mix(h.fzL, -0.5, out); h.fyL = 0.06 * (Math.sin(Math.PI * a) + Math.sin(Math.PI * b)); h.fxL = mix(h.fxL, -0.1, on * k); h.fzR = mix(h.fzR, 0.1, on * k); h.faR = mix(h.faR, 0.5, on * k); h.pz += (-0.03 * on - 0.17 * bear) * k; h.py -= (0.045 * on + 0.03 * bear) * k; h.px -= 0.03 * bear * k; h.lean += (0.14 * on - 0.06 * bear) * k; h.nod += 0.42 * on * k; h.fpR = 0.45 * bear * k; h.kL += 0.05 * on; return on;
};
const tryAxe: Act = {
  into: 470, beat: 1500, out: 900, least: 1, most: 1, spot: [0, 0, -0.84], low: 'stoop', flies: 'ice',
  start: [{ at: 0.4, what: 'grab', k: 0.4 }], beats: [{ at: 0.14, what: 'swing' }, { at: 0.2, what: 'strike', k: 0.9 }, { at: 0.58, what: 'place', say: 'crust', k: 0.6 }, { at: 0.9, what: 'shift', say: 'icecrack', k: 0.3 }], end: [{ at: 0.75, what: 'place', say: 'crust', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, high = path(u, [[0, 0.35], [0.07, 1], [0.1, 0.97], [0.2, 0], [0.26, 0], [0.4, 0]])[0], up = w ? 1 : ramp(0.27, 0.52, u), k = c.go, bent = k * (1 - up), t = mix(clamp01((u - 0.46) / 0.54) * 0.8, 1, w);
    down(h, 'stoop', bent, { py: 0.71, pz: 0.07, lean: 1.2, ppitch: 0.18, nod: 0.26, fxL: -0.2, fxR: 0.24, fzL: -0.05, fzR: 0.06, faL: 0.3, faR: 0.35, kL: 0.36, kR: 0.4 });
    h.py += 0.165 * high * bent; h.pz -= 0.07 * high * bent; h.lean -= 0.88 * high * bent; h.nod += 0.2 * high * bent; h.twist = (0.15 - 0.35 * high) * bent; foot(h, t, 1);
    const p = path(u, [[0, 0.08, 1.05, -0.4], [0.07, 0.15, 1.45, -0.16], [0.1, 0.12, 1.44, -0.2], [0.16, 0.04, 0.96, -0.46], [0.2, 0, 0.465, -0.43], [0.26, 0, 0.47, -0.43], [0.5, -0.1, 0.96, -0.3], [1, -0.1, 0.96, -0.3]]) as V, [a] = path(u, [[0, 0.8], [0.07, 2.1], [0.1, 2.1], [0.16, 0.8], [0.2, -0.55], [0.26, -0.5], [0.5, 0.25], [1, 0.25]]), [near] = path(u, [[0, -0.4], [0.09, -0.42], [0.2, -0.02], [0.26, -0.02], [0.5, -0.33], [1, -0.33]]);
    const [dir, edge] = swung(a), q = ramp(0.28, 0.5, u); tool(h, x, 'axe', [p[0] + h.px, p[1], p[2] + (h.pz * q)], between(dir, [0.8, 0.3, -0.42], q), between(edge, [0.3, -0.9, 0], q), [0.085, near]);
  },
};
const tryHatchet: Act = {
  into: 480, beat: 1000, out: 1900, least: 1, most: 1, spot: [0, 0, -0.64], low: 'knee', flies: 'ice',
  start: [{ at: 0.4, what: 'grab', k: 0.3 }, { at: 0.7, what: 'shift', k: 0.6 }], beats: [{ at: 0.24, what: 'strike', k: 0.7 }, { at: 0.55, what: 'strike', k: 0.8 }, { at: 0.8, what: 'place', say: 'icescoop', k: 0.4 }], end: [{ at: 0.1, what: 'shift', k: 0.5 }, { at: 0.37, what: 'place', say: 'crust', k: 0.6 }, { at: 0.72, what: 'shift', say: 'icecrack', k: 0.3 }, { at: 0.93, what: 'place', say: 'crust', k: 0.3 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = c.over ? 1 - ramp(0.06, 0.34, w) : c.go, high = path(u, [[0, 0.3], [0.1, 0.85], [0.13, 0.82], [0.24, 0], [0.3, 0], [0.4, 0.95], [0.44, 0.92], [0.55, 0], [0.64, 0], [1, 0]])[0], rest = ramp(0.62, 0.76, u), feel = ramp(0.68, 0.82, u) * (1 - ramp(0.02, 0.1, w));
    down(h, 'knee', k, KNEELT); h.lean += (-0.24 * high + 0.4 * feel) * k; h.twist = (0.05 - 0.28 * high - 0.12 * feel) * k; h.nod += 0.1 * high * k; h.py += (0.02 * high - 0.05 * feel) * k; foot(h, w ? clamp01((w - 0.22) / 0.72) : 0, 1);
    peck(h, x, false, high, u < 0.4 ? -1 : 1 - 2 * (1 - ramp(0.4, 0.5, u)), -0.64, rest); aside(h, w ? ramp(0.05, 0.36, w) : 0);
    hand(h, 'L', between(between([-0.23, 0.52, -0.33], [-0.06, 0.03, -0.56], feel), [-0.32, 0.92, -0.25], ramp(0.06, 0.34, w)), [0.9, 0.1, -0.2], grips(c, 0.35, 0.9, 0.75, 1), 0.6 + 0.3 * feel, 0.15);
  },
};
const tryStick: Act = {
  into: 520, beat: 1450, out: 900, least: 1, most: 1, spot: [0.04, 0, -0.76], low: 'stoop', flies: 'ice',
  start: [{ at: 0.2, what: 'grab', say: 'sticks', k: 0.5 }], beats: [{ at: 0.12, what: 'strike', say: 'knock', k: 0.5 }, { at: 0.3, what: 'strike', say: 'knock', k: 0.8 }, { at: 0.62, what: 'place', say: 'crust', k: 0.6 }, { at: 0.92, what: 'shift', say: 'icecrack', k: 0.3 }], end: [{ at: 0.75, what: 'place', say: 'crust', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = w ? 1 - ramp(0.2, 1, w) : c.go, up = path(u, [[0, 0.8], [0.04, 0.8], [0.12, 0], [0.16, 0], [0.24, 1], [0.255, 1], [0.3, 0], [0.4, 0], [1, 0]])[0], easy = ramp(0.35, 0.52, u), t = mix(clamp01((u - 0.5) / 0.5) * 0.8, 1, w);
    down(h, 'stoop', k * (1 - 0.75 * easy), { py: 0.84, pz: 0.05, lean: 0.85, ppitch: 0.12, nod: 0.5, fxL: -0.17, fxR: 0.2, fzL: -0.06, fzR: 0.12 }); h.lean -= 0.16 * up * k; h.py += 0.03 * up * k; h.twist = 0.08 * (1 - easy) * k; foot(h, t, k);
    // It stays stood in the hole it made, to lean on.
    const B = hip(h), take = w ? 1 : ramp(0.2, 0.85, c.go), away = ramp(0.35, 0.85, w), off = Math.max(1 - take, away), tip: V = [0.04, 0.26 * up - 0.03, -0.76], top: V = [mix(0.12, 0.2, easy), mix(0.72, 0.86, easy) + 0.26 * up, -0.52 + 0.14 * easy], P = between(top, B, off), d = between([tip[0] - top[0], tip[1] - top[1], tip[2] - top[2]], [0.05, 0.75, 0.2], smooth(off)) as V; d[2] -= 0.7 * Math.sin(Math.PI * smooth(off)); P[0] += 0.14 * Math.sin(Math.PI * off); P[1] += 0.1 * Math.sin(Math.PI * off);
    const l = Math.hypot(...d) || 1, back = [-d[0] / l, -d[1] / l, -d[2] / l], above = swell(0.4, 0.95, 2, 3, c.go) * (1 - easy); hand(h, 'R', P, back as V, grips(c, 0, 0.18, 0.86, 1), 0, 0.3); hand(h, 'L', between([-0.3, 0.95, -0.35], [P[0] + back[0] * 0.24, P[1] + back[1] * 0.24, P[2] + back[2] * 0.24], above), between([0.6, 0.3, -0.6], back, above), ramp(0.3, 0.9, k), 0.6 * (1 - above), 0.25);
    if (c.go > 0.18 || w) x.props.push({ what: 'water-staff', at: between(P, [tip[0] + back[0] * 0.78, tip[1] + back[1] * 0.78, tip[2] + back[2] * 0.78], easy * (1 - ramp(0, 0.2, off))), dir: d, size: Math.min(1, 0.4 + (w ? (1 - away) * 6 : (c.go - 0.18) * 5)) });
  },
};

// ---- Lines and nets

/** Hand over hand: which hand has it after `t` hauls (the right first), where each is between reaching down for it (`far`) and having it in (`near`), how open, how far back you've leant into it (`heave`: over again for the next by the end), and which shoulder's forward (`turn`: the one that reaches). */
function haul(t: number, far: V, near: V) {
  const i = Math.floor(t), f = t - i, pull = path(f, [[0, 0], [0.08, 0.03], [0.4, 0.62], [0.72, 1], [1, 1]])[0], back = path(f, [[0, 0], [0.12, 0.04], [0.55, 0.5], [0.95, 1], [1, 1]])[0], has: V = between(far, near, pull), goes = between(near, far, back); goes[1] += 0.07 * Math.sin(Math.PI * back); const right = i % 2 === 0, arc = 0.09 * Math.sin(Math.PI * back); goes[0] += right ? -arc : arc;
  return { right, f, has, goes, open: swell(0.02, 0.24, 0.76, 0.98, f) * 0.7, heave: Math.sin(Math.PI * smooth(f)), turn: (right ? 1 : -1) * Math.cos(Math.PI * smooth(f)) };
}
/** Both hands put to it, on a line that runs from `down` in the water: its way in the hand, and the hands to the sides of it. */
function hands(h: Hold, H: ReturnType<typeof haul>, down: V, k: number, out = 0.15) {
  for (const s of ['L', 'R'] as const) {
    const has = H.right === (s === 'R'), a = has ? H.has : H.goes, open = has ? 0 : H.open, d: V = [a[0] - down[0], a[1] - down[1], a[2] - down[2]], l = Math.hypot(...d); hand(h, s, a, [d[0] / l + (s === 'L' ? 0.4 : -0.4) * open, d[1] / l, d[2] / l - 0.3 * open], k, open, out);
  }
}
/** The net from the water to the hand that has it, from there to the hand that had it a moment ago (after the first haul, `t`), and what's in already, down to the heap. */
function netted(x: Hands, H: ReturnType<typeof haul>, t: number, near: V, sea: V, heap: V, big: number) {
  const q = t < 1 ? 1 : ramp(0, 0.3, H.f), slack = between(near, H.has, q); slack[1] -= 0.8 * q * (1 - q) ** 2;
  heaped(x, slack, between(H.has, [heap[0], 0.05, heap[2]], ramp(0, 0.7, t)), heap, big); if (q < 0.97) line(x, slack, H.has, 'water-web'); line(x, H.has, sea, 'water-net');
}
/** From a hand down to what's in already. */
const heaped = (x: Hands, from: V, to: V, heap: V, big: number) => { line(x, from, to, 'water-web'); if (big > 0.004) x.props.push({ what: 'water-heap', at: [heap[0], -0.02, heap[2]], size: 1.05 * Math.sqrt(big) }); };

/** On a knee at the edge, or on both at the hole over it: the net in hand over hand till there's a stretch of it across your hands; what's in it picked out and put by; and it's let slide back. */
const net = (iced: boolean): Act => {
  const Z = iced ? -0.66 : -0.95, sea: V = iced ? [0.02, -0.35, -0.66] : [0, -0.35, -1.5], far: V = iced ? [0.03, 0.12, -0.54] : [0.03, 0.28, -0.62], near: V = [0.05, 0.55, -0.3], heap: V = [0.02, 0, -0.26], kneel = iced ? over : beside;
  return {
    into: 560, beat: 1300, out: 2400, least: 1, most: 1, spot: [0, 0, iced ? Z : -1.5], low: iced ? 'knees' : 'knee',
    start: [{ at: 0.5, what: 'shift', k: 0.7 }, { at: 0.92, what: 'grab', say: 'slosh', k: 0.6 }], beats: [{ at: 0.03, what: 'pull', k: 0.7 }, { at: 0.27, what: 'pull', k: 0.6 }, { at: 0.4, what: 'pull', say: 'drip', k: 0.8 }, { at: 0.54, what: 'pull', k: 0.7 }, { at: 0.85, what: 'reach', say: 'drip', k: 0.8 }], end: [{ at: 0.1, what: 'grab', k: 0.2 }, { at: 0.2, what: 'free', say: 'flop', k: 0.4 }, { at: 0.37, what: 'place', say: 'pack', k: 0.4 }, { at: 0.55, what: 'pull', k: 0.4 }, { at: 0.67, what: 'pull', say: 'slosh', k: 0.6 }, { at: 0.85, what: 'shift', k: 0.6 }],
    pose(h, c, x) {
      const u = c.u, w = c.over, k = stay(c, 0.76), t = w ? path(w, [[0.38, 3], [0.46, 2.75], [0.76, 0.25], [0.82, 0]])[0] : 3 * clamp01(u / 0.78), H = haul(Math.min(t, 2.999), far, near), show = w ? 1 - ramp(0.36, 0.46, w) : ramp(0.78, 0.92, u), got = !!w && c.got !== false;
      kneel(h, k, 0.13 + 0.38 * H.heave * (1 - show) + 0.47 * show); h.twist = (0.16 * H.turn * (1 - show) - 0.1 * show * swell(0.05, 0.12, 0.3, 0.4, w)) * k; h.roll = 0.04 * H.turn * (1 - show) * k; h.px = 0.02 * H.turn * (1 - show) * k;
      hands(h, H, sea, grips(c, 0.4, 0.95, 0.78, 0.94));
      // The stretch across your hands, looked over; the right picks at it, and what it frees goes back to the pack.
      const L: V = [-0.17, 0.66, -0.42], work = [0.012 * Math.sin(c.t * 21), 0.01 * Math.sin(c.t * 17)] as const, pick = path(w, [[0, 0.17, 0.64, -0.42], [0.06, 0.02, 0.6, -0.46], [0.2, 0.03, 0.61, -0.46], [0.27, 0.16, 0.7, -0.45], [0.32, 0.26, 0.66, -0.36], [0.4, 0.3, h.py + 0.02, 0.06], [0.44, 0.24, 0.5, -0.2], [1, 0.05, 0.4, -0.4]]) as V, busy = swell(0.05, 0.08, 0.18, 0.22, w), R: V = w ? [pick[0] + work[0] * busy, pick[1] + work[1] * busy, pick[2]] : [0.17, 0.64, -0.42];
      const wid = show > 0.001; if (wid) { h.lx = mix(h.lx, L[0], show); h.ly = mix(h.ly, L[1], show); h.lz = mix(h.lz, L[2], show); h.rx = mix(h.rx, R[0], show); h.ry = mix(h.ry, R[1], show); h.rz = mix(h.rz, R[2], show); [h.lu, h.lv, h.lw] = between([h.lu, h.lv, h.lw], [0.2, 0.9, -0.4], show); [h.ru, h.rv, h.rw] = between([h.ru, h.rv, h.rw], [-0.3, 0.9, -0.4], show); h.hL = mix(h.hL, 0.1, show); h.hR = mix(h.hR, 0.15 + 0.35 * busy, show); }
      h.nod += (0.06 * show + 0.1 * busy) * k; h.turn = (-0.25 * swell(0.3, 0.36, 0.42, 0.48, w)) * k;
      if (c.go < 0.8 && !w || w > 0.84) return;
      const LL: V = [h.lx, h.ly, h.lz], RR: V = [h.rx, h.ry, h.rz], big = t / 3;
      if (!wid) netted(x, H, t, near, sea, heap, big); else { const free = w ? ramp(0.02, 0.07, w) * (1 - ramp(0.38, 0.44, w)) : 0, end = between(RR, [0.1, 0.42, -0.4], free), at = between(H.has, [LL[0] - 0.01, LL[1] - 0.05, LL[2] - 0.035], show); heaped(x, end, [heap[0], 0.05, heap[2]], heap, big); line(x, at, sea, 'water-net'); line(x, LL, end, 'water-web'); }
      if (got && w < 0.41) { const out = ramp(0.18, 0.25, w); x.props.push({ what: 'water-fish', at: [RR[0] - 0.02 * out, RR[1] + mix(-0.02, 0.05, out), RR[2] - 0.02], dir: between([-0.5, -0.75, -0.2], [0.02, -1, 0.06 + 0.25 * Math.sin(w * 60) * (1 - ramp(0.24, 0.36, w))], out), up: [0, 0, 1], size: 0.86 * ramp(0, 0.05, w) }); }
      if (!w) drops(x, [0.02, 0.3, -0.6], (H.f - 0.35) * 0.44);
    },
  };
};
/** Frozen in: the snow swept off to see, and the line at its head pulled on, twice, with all your back. It doesn't give. */
const stuck: Act = {
  into: 560, beat: 1050, out: 900, least: 1, most: 1, spot: [0, 0, -0.68], low: 'knees',
  start: [{ at: 0.5, what: 'shift', k: 0.7 }], beats: [{ at: 0.04, what: 'dig', say: 'scoop', k: 0.4 }, { at: 0.2, what: 'dig', say: 'scoop', k: 0.5 }, { at: 0.55, what: 'pull', say: 'rope', k: 0.6 }, { at: 0.8, what: 'pull', say: 'rope', k: 1 }, { at: 0.86, what: 'pull', say: 'icecrack', k: 0.25 }], end: [{ at: 0.45, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.2), tug = 0.8 * swell(0.54, 0.6, 0.66, 0.74, u) + swell(0.78, 0.84, 0.92, 1, u), on = ramp(0.36, 0.47, u), shake = 0.006 * Math.sin(c.t * 70) * clamp01(tug), [sx, sz] = path(u, [[0, 0.24, -0.5], [0.13, -0.12, -0.66], [0.22, 0.2, -0.62], [0.35, -0.14, -0.6]]), drop = 0.2 * ramp(0, 0.3, w);
    over(h, k, 0.1 + 0.1 * on + 0.3 * tug); h.twist = 0.5 * sx * (1 - on) * k - 0.08 * on * k; h.pz += 0.05 * tug * k; h.nod += 0.12 * tug * k; h.roll = 0.04 * tug * k; h.turn = (0.25 * sx * (1 - on) - 0.2 * ramp(0.05, 0.4, w)) * k;
    const R: V = between([sx, 0.045, sz], [0.05, 0.3 + 0.035 * tug + shake - drop, -0.55 + 0.03 * tug], on), L: V = between([-0.23, 0.045, -0.47], [0.0, 0.19 + 0.03 * tug + shake - drop * 0.6, -0.6 + 0.02 * tug], on), up: V = [0.1, 0.85, 0.35];
    hand(h, 'R', R, between([-0.7, 0.1, -0.7], up, on), grips(c, 0.4, 0.95, 0.3, 0.6), 0.8 * (1 - on) + 0.4 * ramp(0, 0.2, w), 0.2); hand(h, 'L', L, between([0.9, 0, -0.4], up, on), grips(c, 0.4, 0.95, 0.3, 0.6), 0.8 * (1 - on) + 0.4 * ramp(0, 0.2, w), 0.2);
    if (c.go > 0.8 || w) { const top: V = between([0.08, 0.02, -0.52], [R[0], R[1] + 0.03, R[2] + 0.01], w ? 1 - ramp(0, 0.25, w) : on), bed: V = [-0.02, -0.01, -0.68]; line(x, top, bed, 'water-net'); }
  },
};
/** The whole of it, stood to it and leaning back: in over your knees to a heap at your feet, gathered up and put away. */
const netIn = (iced: boolean): Act => {
  const sea: V = iced ? [0.02, -0.35, -0.7] : [0, -0.35, -1.6], far: V = iced ? [0.02, 0.62, -0.58] : [0.02, 0.7, -0.66], near: V = [0.06, 0.92, -0.27], heap: V = [0, 0, -0.32];
  return {
    into: 460, beat: 700, out: 1900, least: 2, most: 3, spot: [0, 0, iced ? -0.7 : -1.6], low: 'stoop',
    start: [{ at: 0.4, what: 'shift', k: 0.5 }, { at: 0.9, what: 'grab', say: 'slosh', k: 0.6 }], beats: [{ at: 0.05, what: 'pull' }, { at: 0.17, what: 'pull', say: 'drip', k: 0.9 }, { at: 0.55, what: 'pull', k: 0.9 }, { at: 0.67, what: 'pull', say: 'drip', k: 0.7 }], end: [{ at: 0.2, what: 'grab', k: 0.7 }, { at: 0.42, what: 'pull', say: 'drip', k: 1 }, { at: 0.72, what: 'place', say: 'pack', k: 0.8 }, { at: 0.86, what: 'place', say: 'buckle', k: 0.7 }],
    pose(h, c, x) {
      const u = c.u, w = c.over, t = (c.n + u) * 2, H = haul(w ? c.of * 2 - 0.001 : t, far, near), swing = H.turn * (1 - ramp(0, 0.12, w)), big = t / (c.of * 2), bow = swell(0.02, 0.2, 0.32, 0.6, w), k = w ? 1 - ramp(0.5, 0.95, w) * 0.999 : c.go;
      down(h, 'stoop', k, { py: 0.84, pz: 0.08, lean: 0.74, ppitch: 0.1, nod: 0.5, fxL: -0.2, fxR: 0.21, fzL: -0.2, fzR: 0.1, faR: 0.45, kL: 0.24, kR: 0.28 });
      const heave = w ? 0 : H.heave, reach = 1 - heave; h.lean += (0.42 * reach - 0.3 * heave + 0.34 * bow) * k; h.pz += (0.09 * heave - 0.03 * reach + 0.03 * bow) * k; h.py += (0.02 * heave - 0.06 * reach - 0.3 * bow) * k; h.twist = (0.2 * swing) * k; h.roll = 0.06 * swing * k; h.px = 0.025 * swing * k; h.nod += (0.1 * heave - 0.12 * reach + 0.12 * bow) * k; h.fpR = 0.25 * reach * k;
      const go = grips(c, 0.35, 0.95, 0.88, 1); hands(h, H, sea, go, 0.25);
      // Both arms round the heap, up with it against your chest, and round into the pack.
      if (w) {
        const g = ramp(0.0, 0.2, w), at = path(w, [[0, 0, 0.12, -0.32], [0.24, 0, 0.13, -0.32], [0.42, 0.01, 0.46, -0.36], [0.56, 0.03, 0.74, -0.32], [0.67, 0.07, 0.83, -0.29], [0.86, 0.26, 0.9, 0.12], [1, 0.26, 0.92, 0.14]]) as V, lift = ramp(0.24, 0.54, w), put = ramp(0.66, 0.84, w), squeeze = mix(0.17, 0.13, lift);
        h.lx = mix(h.lx, at[0] - squeeze, g); h.ly = mix(h.ly, at[1], g); h.lz = mix(h.lz, at[2], g); h.rx = mix(h.rx, at[0] + squeeze * (1 - put), g); h.ry = mix(h.ry, at[1], g); h.rz = mix(h.rz, at[2], g); [h.lu, h.lv, h.lw] = between([h.lu, h.lv, h.lw], [0.3, 0.2, -0.9], g); [h.ru, h.rv, h.rw] = between([h.ru, h.rv, h.rw], [-0.3, 0.2, -0.9], g); h.hL = 0.4 * g; h.hR = 0.4 * g; h.gL = 1 - ramp(0.64, 0.74, w); h.twist -= 0.3 * put * (1 - ramp(0.9, 1, w)); h.turn = -0.2 * put * (1 - ramp(0.9, 1, w));
        if (w < 0.86) x.props.push({ what: 'water-heap', at: between([heap[0], -0.02, heap[2]], [at[0], at[1] - 0.14 + 0.05 * lift, at[2]], ramp(0, 0.12, lift)), up: [0, 1 - 0.65 * lift, 0.95 * lift], size: mix(1.05, 0.86, lift) }); if (w < 0.17) { const q = ramp(0, 0.18, w), from = between(near, [0, 0.1, -0.36], q); line(x, from, [heap[0], 0.05, heap[2]], 'water-web'); line(x, from, between(sea, [0, 0.02, -0.5], q), 'water-net'); } return;
      }
      if (c.go > 0.8) { netted(x, H, t, near, sea, heap, big); drops(x, [0.03, 0.55, -0.6], (H.f - 0.3) * 0.35); }
    },
  };
};
/** Sat back on your heels with it spread over your knees and out before them: the mesh held up and opened with the left hand, and the needle through, round and drawn tight, knot by knot. */
const mend: Act = {
  into: 900, beat: 560, out: 1700, least: 3, most: 4, spot: [0, 0, -1.3], low: 'knees',
  start: [{ at: 0.16, what: 'grab', say: 'net', k: 0.6 }, { at: 0.5, what: 'shift', k: 0.8 }, { at: 0.78, what: 'place', say: 'net', k: 0.8 }], beats: [{ at: 0.2, what: 'reach', say: 'net', k: 0.2 }, { at: 0.62, what: 'pull', k: 0.45 }], end: [{ at: 0.16, what: 'push', say: 'net', k: 0.8 }, { at: 0.5, what: 'shift', k: 0.6 }, { at: 0.7, what: 'place', say: 'rummage', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.36), n = c.vary(1), a = c.t * 1.4, tug = bump(0.66, 0.09, u) * (1 - w), lay = w ? 1 - ramp(0.1, 0.36, w) : ramp(0.62, 0.96, c.go), spread = Math.sin(Math.PI * lay);
    down(h, 'knees', k, { py: 0.36, pz: 0.22, fzL: 0.46, fzR: 0.48, kL: 0.26, kR: 0.26, uL: -1.4, uR: -1.4, lean: 0.48, nod: 0.6 }); h.lean += (0.05 * bump(0.3, 0.15, u) - 0.06 * tug + 0.01 * Math.sin(a) + 0.2 * spread) * k; h.twist = (0.05 - 0.1 * tug + 0.03 * n) * k; h.nod += 0.03 * n * k; h.turn = 0.06 * k; h.tilt = 0.08 * k;
    // Under the mesh, up through it, round, and off to the side to pull the knot down.
    const move = 0.035 * n, mesh: V = [-0.08 + move, 0.5 + 0.012 * tug, -0.27 + 0.01 * Math.sin(a)], p = path(u, [[0, 0.1, 0.51, -0.27], [0.16, 0.04, 0.445, -0.31], [0.32, -0.005, 0.48, -0.32], [0.44, 0.03, 0.55, -0.29], [0.54, 0.07, 0.5, -0.25], [0.7, 0.28, 0.55, -0.21], [0.82, 0.23, 0.54, -0.22], [1, 0.1, 0.51, -0.27]]) as V, d = path(u, [[0, -0.9, -0.15, -0.35], [0.16, -0.8, 0.4, -0.3], [0.32, -0.75, 0.5, -0.1], [0.44, -0.9, -0.3, -0.1], [0.54, -0.85, -0.45, -0.3], [0.7, -0.7, 0.2, -0.6], [1, -0.9, -0.15, -0.35]]) as V; p[0] += move * 0.8;
    // It comes in loops from under the pack, with the needle stuck in it, is shaken out over your knees, and goes back the same way.
    const B = hip(h), come = w ? 1 : ramp(0.16, 0.6, c.go), away = ramp(0.42, 0.74, w), mid: V = [0.02, 0.4 + 0.08 * spread, -0.26 - 0.1 * spread], got = between(between(B, mid, come), B, away);
    hand(h, 'R', between(got, p, lay), between([-0.4, 0.3, -0.85], d, lay), grips(c, 0, 0.14, 0.76, 0.92), 0.12 + 0.3 * spread, 0.15); hand(h, 'L', between(between([-0.16, 0.42, -0.3], mid, 0.6), mesh, lay), [0.75, 0.5, -0.4], grips(c, 0.3, 0.6, 0.36, 0.52), 0.18 - 0.1 * tug + 0.3 * spread, 0.1);
    if (lay > 0.01) { const LL: V = [h.lx, h.ly, h.lz]; x.props.push({ what: 'water-lap', at: between(mid, [0, 0, 0], lay), size: 0.2 + 0.8 * lay }); line(x, LL, between(LL, [-0.12, 0.3, -0.1], lay), 'water-net'); if (lay > 0.8) line(x, [h.rx, h.ry, h.rz], [LL[0] + 0.02, LL[1] + 0.015, LL[2] - 0.01]); }
    if (lay < 0.9 && (w ? w < 0.76 : c.go > 0.13)) x.props.push({ what: 'water-skein', at: [got[0], got[1] + 0.02, got[2]], dir: [0.7, 0, -0.7], size: 0.9 * (1 - ramp(0.3, 0.9, lay)) * (w ? 1 : ramp(0.12, 0.3, c.go)) }); if (lay > 0.4) x.props.push({ what: 'water-needle', hand: 'R', at: [0, 0, -0.02] });
  },
};
/** The float thrown out as far as it'll go, and the net let run after it, a hand's breadth and a hand's breadth, off the loops on your left arm. */
const netOut: Act = {
  into: 560, beat: 1750, out: 900, least: 1, most: 1, spot: [0, 0, -0.75], low: 'stoop',
  start: [{ at: 0.25, what: 'grab', say: 'rummage', k: 0.6 }, { at: 0.8, what: 'grab', say: 'net', k: 0.4 }], beats: [{ at: 0.17, what: 'swing', say: 'swish', k: 0.7 }, { at: 0.36, what: 'place', say: 'splash', k: 0.4 }, { at: 0.42, what: 'push', say: 'net', k: 0.8 }, { at: 0.6, what: 'push', say: 'net', k: 0.7 }, { at: 0.78, what: 'push', say: 'net', k: 0.8 }, { at: 0.86, what: 'place', say: 'slosh', k: 0.6 }], end: [{ at: 0.4, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.1), back = swell(0.02, 0.11, 0.13, 0.2, u), fling = swell(0.12, 0.205, 0.24, 0.38, u), pay = clamp01((u - 0.36) / 0.54), t = pay * 3, f = t % 1, give = pay >= 1 ? 1 : path(f, t < 2 ? [[0, 0], [0.55, 1], [1, 0]] : [[0, 0], [0.6, 1], [1, 1]])[0], on = ramp(0.3, 0.4, u);
    down(h, 'stoop', k, { py: 0.88, pz: 0.04, lean: 0.42, ppitch: 0.06, nod: 0.36, fxL: -0.15, fzL: -0.26, fxR: 0.17, fzR: 0.17, faR: 0.5, kL: 0.2, kR: 0.22 });
    h.twist = (-0.36 * back + 0.34 * fling + 0.1 * on * (0.5 - give)) * k; h.pz += (0.06 * back - 0.12 * fling - 0.03 * give * on) * k; h.lean += (0.08 * back + 0.14 * fling + 0.42 * give * on) * k; h.py -= (0.05 * back + 0.05 * give * on) * k; h.nod += (-0.3 * fling - 0.1 * on) * k; h.fpR = 0.5 * fling * k; h.turn = 0.1 * back * k;
    const B = hip(h), take = w ? 1 : ramp(0.25, 0.85, c.go), away = ramp(0.45, 0.8, w), loops: V = [-0.17 + 0.02 * give * on, 1.0 - 0.04 * back - 0.05 * give * on, -0.36 - 0.05 * give * on], L = between(between([0.05, 0.85, -0.3], loops, take), [0.05, 0.9, -0.3], away), thrown: V = path(u, [[0, 0.16, 0.86, -0.42], [0.09, 0.3, 0.78, 0.12], [0.13, 0.31, 0.78, 0.14], [0.205, 0.14, 1.12, -0.68], [0.25, 0.1, 1.3, -0.66], [0.36, 0.02, 1.02, -0.42]]) as V, paid = between([-0.08, 0.98, -0.42], [0.1, 0.84, -0.7], give), hold = between(thrown, paid, on), R = between(between(B, hold, take), B, ramp(0.08, 0.55, w));
    hand(h, 'R', R, between([0, 0.2, -1], [0.1, -0.4, -0.9], on), grips(c, 0, 0.22, 0.85, 1), Math.max(0.8 * swell(0.2, 0.22, 0.32, 0.38, u), pay > 0 && pay < 1 ? 0.5 * ramp(0.55, 0.65, f) * (1 - ramp(0.9, 1, f)) : 0), 0.2); hand(h, 'L', L, [0.55, 0.3, -0.8], grips(c, 0.15, 0.7, 0.5, 0.8), 0.1, 0.25);
    // How much of it's still on your arm; the float on its way, its end of the net after it, and that end then lying out in the water.
    const left = Math.max(0, 1 - 0.18 * ramp(0.2, 0.36, u) - 0.82 * pay), fly = clamp01((u - 0.205) / 0.16), sea: V = [0.1, -0.3, -2.3], F: V = u < 0.205 ? [R[0], R[1] - 0.05, R[2]] : [mix(0.14, 0.1, fly), mix(1.1, -0.1, fly) + 1.3 * fly * (1 - fly), mix(-0.72, -2.2, fly)];
    if (c.go > 0.25 && left > 0.03) x.props.push({ what: 'water-skein', at: [L[0], L[1] + 0.01, L[2]], dir: [0.7, 0, -0.7], size: (0.45 + 0.75 * left) * Math.min(1, 0.4 + (c.go - 0.25) * 4) });
    if (c.go < 0.3) return; if (u < 0.36 && !w) x.props.push({ what: 'water-float', at: F, dir: between([0, -0.9, -0.4 + 0.8 * back], [0.2, 0.7 - 1.6 * fly, -1], ramp(0.15, 0.25, u)) });
    { if (w || u > 0.97) return; const from: V = [L[0], L[1] - 0.03, L[2]], out = u < 0.36 ? F : between([0.1, -0.1, -2.2], [0.05, -0.3, mix(sea[2], -1.2, 0.4)], pay), by = between(between(from, out, 0.12), R, ramp(0.27, 0.36, u)); line(x, by, out, 'water-net'); if (left > 0.03) line(x, from, by, 'water-net'); }
  },
};

// ---- Tip-ups

/** The sticks laid over the hole, a bit of meat threaded on the hook, its line let down through your fingers, and the flag bent down and caught. */
const tipSet: Act = {
  into: 620, beat: 1500, out: 900, least: 1, most: 1, spot: [0, 0, -0.66], low: 'knees',
  start: [{ at: 0.2, what: 'grab', say: 'sticks', k: 0.7 }, { at: 0.6, what: 'shift', k: 0.7 }], beats: [{ at: 0.09, what: 'place', say: 'sticks', k: 1 }, { at: 0.24, what: 'grab', say: 'cloth', k: 0.3 }, { at: 0.5, what: 'push', say: 'plop', k: 0.4 }, { at: 0.78, what: 'pull', say: 'rope', k: 0.25 }, { at: 0.94, what: 'grab', say: 'twig', k: 0.9 }], end: [{ at: 0.4, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.12), laid = ramp(0.0, 0.1, u), bait = swell(0.12, 0.22, 0.34, 0.42, u), pay = clamp01((u - 0.38) / 0.26), bend = swell(0.68, 0.78, 0.94, 1, u), wrist = c.t * 19;
    over(h, k, 0.24 + 0.48 * (1 - laid) * (1 - w) + 0.4 * bait + 0.14 * bump(0.84, 0.07, u)); h.twist = (-0.24 * bend + 0.05 * Math.sin(u * 20) * swell(0.38, 0.42, 0.6, 0.66, u)) * k; h.turn = -0.2 * bend * k; h.nod += 0.1 * bait * k;
    // The sticks come in both hands from beside the pack.
    const B = hip(h), take = ramp(0.22, 0.85, c.go), X = between(between([B[0], B[1], B[2]], [0, 0.52, -0.5], take), [0, 0.045, -0.66], laid), put = w > 0 ? 0 : 1, sag = Math.sin(Math.PI * laid) * 0.04; X[1] += sag;
    const lift = path(u, [[0, 0.03], [0.68, 0.03], [0.77, 0.62], [0.82, 0.66], [0.94, 0.04], [1, 0.03]])[0], tip: V = [X[0] + 0.02 + 0.4 * Math.cos(lift), X[1] + 0.05 + 0.4 * Math.sin(lift), X[2] - 0.04];
    const Lr = path(u, [[0, -0.26, 0.54, -0.5], [0.1, -0.26, 0.075, -0.66], [0.13, -0.24, 0.08, -0.64], [0.22, -0.05, 0.6, -0.42], [0.35, -0.05, 0.6, -0.43], [0.42, -0.02, 0.34, -0.5], [0.52, 0.0, 0.36, -0.54], [0.64, -0.02, 0.34, -0.52], [0.74, -0.16, 0.08, -0.58], [1, -0.16, 0.08, -0.58]]) as V, Rr = path(u, [[0, 0.26, 0.54, -0.5], [0.1, 0.26, 0.075, -0.66], [0.13, 0.24, 0.09, -0.64], [0.22, 0.05, 0.61, -0.42], [0.35, 0.05, 0.61, -0.43], [0.42, 0.05, 0.45, -0.46], [0.47, 0.05, 0.22, -0.6], [0.53, 0.05, 0.46, -0.48], [0.58, 0.05, 0.22, -0.6], [0.65, 0.08, 0.4, -0.5], [0.76, tip[0], tip[1], tip[2]], [1, tip[0], tip[1], tip[2]]]) as V;
    const carried = 1 - take, sticks = 1 - laid; const LL: V = [X[0] - 0.24 * (1 - carried * 0.4), X[1] + 0.02, X[2] + 0.02], RR: V = [X[0] + 0.24 * (1 - carried * 0.9), X[1] + 0.02, X[2] + 0.02], hold = u < 0.1 ? 1 : 1 - ramp(0.1, 0.14, u), onTip = ramp(0.72, 0.77, u), Rt = between(between(Rr, RR, hold), tip, onTip), Lt = between(Lr, LL, hold);
    Rt[0] += 0.008 * Math.sin(wrist) * bait; Rt[1] += 0.008 * Math.cos(wrist) * bait;
    hand(h, 'L', Lt, between([0.85, 0.1, -0.5], [0.7, 0.5, -0.5], bait), grips(c, 0.2, 0.6, 0.02, 0.35), 0.12 + 0.5 * ramp(0.7, 0.76, u), 0.15); hand(h, 'R', Rt, between([-0.85, 0.1, -0.5], [-0.6, 0.6, -0.5], bait), grips(c, 0, 0.22, 0.02, 0.35), 0.12 + 0.3 * ramp(0.95, 1, u), 0.15);
    if (put && c.go > 0.22) { x.props.push({ what: 'water-sticks', at: X, dir: between([0.2, 0.9, 0.3], [0, 0.0, -1], smooth(take)), up: between([0.9, 0, 0.2], [0, 1, 0.45 * sticks], take), size: Math.min(1, 0.5 + (c.go - 0.22) * 4) }); const A = between([0.2, 0.9, 0.3], [Math.cos(lift), Math.sin(lift), -0.04], smooth(take)); x.props.push({ what: 'water-arm', at: [X[0] + 0.02, X[1] + 0.05, X[2] - 0.05], dir: A, up: [0, 1, 0.02], size: Math.min(1, 0.5 + (c.go - 0.22) * 4) }); }
    // The hook, baited in your fingers, goes down through them.
    if (u > 0.15 && u < 0.97 && !w) { const from: V = [0.05, h.ry, h.rz], in_: V = [0, 0.63, -0.45], deep = pay, hook: V = u < 0.38 ? in_ : [mix(in_[0], 0.03, ramp(0, 0.2, deep)), mix(in_[1], -0.3, ramp(0, 0.6, deep)), mix(in_[2], -0.66, ramp(0, 0.2, deep))]; if (hook[1] > -0.12) x.props.push({ what: 'water-hook', at: hook, dir: [0.1, -1, 0], size: ramp(0.15, 0.19, u) }); if (u > 0.38) line(x, between(from, [0.02, 0.09, -0.66], ramp(0.62, 0.72, u)), [hook[0], Math.min(hook[1], from[1] - 0.02), hook[2]]); }
  },
};
/** Where the line goes down the hole, and where a hand takes it low and brings it up to. */
const LINE: V = [0.05, -0.3, -0.66], LOW: V = [0.06, 0.16, -0.56], HIGH: V = [0.08, 0.52, -0.38];
/** A look at it: the line up hand over hand, the bait turned to the light, and down with it again through your fingers. */
const tipLook: Act = {
  into: 540, beat: 1060, out: 1000, least: 1, most: 1, spot: [0, 0, -0.66], low: 'knees',
  start: [{ at: 0.6, what: 'shift', k: 0.7 }], beats: [{ at: 0.06, what: 'pull', say: 'rope', k: 0.3 }, { at: 0.32, what: 'pull', say: 'drip', k: 1 }, { at: 0.45, what: 'pull', say: 'slosh', k: 0.4 }, { at: 0.62, what: 'grab', say: 'drip', k: 0.7 }, { at: 0.87, what: 'push', say: 'plop', k: 0.4 }], end: [{ at: 0.45, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.18), H = haul(Math.min(2.999, 1 + u / 0.255), LOW, HIGH), swing = H.turn * (1 - ramp(0.51, 0.6, u)), see = swell(0.5, 0.58, 0.74, 0.82, u), run_ = ramp(0.76, 1, u), low = ramp(0.8, 1, u);
    over(h, k, 0.17 + 0.26 * H.heave * (1 - run_) * (1 - see) + 0.36 * see + 0.1 * run_ * (1 - see)); h.twist = 0.13 * swing * k; h.roll = 0.04 * swing * k; h.nod += 0.16 * see * k; h.turn = 0.1 * see * k; h.tilt = 0.1 * see * k;
    hands(h, H, LINE, grips(c, 0.4, 0.95, 0.15, 0.45));
    // After the second haul the right hand has it, and the left takes the hook to see to it; then the line runs back down through the right.
    const e = ramp(0.51, 0.6, u), R = between(HIGH, [0.05, 0.2, -0.6], low), bob = mix(-0.3, 0.42, ramp(0.36, 0.51, u)), hook: V = [mix(0.05, 0.02, see), mix(bob, -0.3, ramp(0.8, 0.95, u)), mix(-0.6, -0.5, see)], L = between([-0.1, 0.38, -0.42], [hook[0] - 0.035, hook[1] + 0.01, hook[2]], see); if (e) { h.rx = mix(h.rx, R[0], e); h.ry = mix(h.ry, R[1], e); h.rz = mix(h.rz, R[2], e); h.lx = mix(h.lx, L[0], e); h.ly = mix(h.ly, L[1], e); h.lz = mix(h.lz, L[2], e); [h.lu, h.lv, h.lw] = between([h.lu, h.lv, h.lw], [0.6, 0.6, -0.5], e); h.hL = mix(h.hL, 0.25, e); h.hR = 0.2 * run_; }
    if (c.go < 0.85 && !w || w > 0.16) return; const A = H.right || u > 0.51 ? [h.rx, h.ry, h.rz] as V : H.has, out = u > 0.36; if (u > 0.255 && u < 0.51 && H.f < 0.3) line(x, between(HIGH, H.has, H.f / 0.3), H.has); line(x, A, out ? hook : LINE);
    if (out && hook[1] > -0.1) x.props.push({ what: 'water-hook', at: hook, dir: [0.15, -1, 0.1] }); if (u > 0.44) drops(x, [hook[0], 0.4, hook[2]], (u - 0.44) * 1.15);
  },
};
/** The flag's up: line in by the armful, all your back in it, and the fish out over the edge and away from the hole, where you fall on it before it's back in. */
const tipFish: Act = {
  into: 440, beat: 1220, out: 1500, least: 1, most: 1, spot: [0, 0, -0.66], low: 'knees',
  start: [{ at: 0.6, what: 'shift', k: 0.8 }], beats: [{ at: 0.05, what: 'pull', say: 'rope', k: 0.6 }, { at: 0.26, what: 'pull', say: 'rope', k: 0.7 }, { at: 0.47, what: 'pull', say: 'rope', k: 0.8 }, { at: 0.6, what: 'swing', say: 'splash', k: 0.8 }, { at: 0.74, what: 'pull', say: 'drip', k: 1 }, { at: 0.89, what: 'place', say: 'flop', k: 1 }], end: [{ at: 0.07, what: 'place', say: 'flop', k: 0.7 }, { at: 0.19, what: 'grab', say: 'cloth', k: 0.8 }, { at: 0.55, what: 'shift', k: 0.6 }, { at: 0.78, what: 'place', say: 'rummage', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.36), top: V = [0.1, 0.56, -0.32], H = haul(Math.min(2.999, u / 0.21), LOW, top), e = ramp(0.62, 0.7, u), up = ramp(0.58, 0.8, u), swing = H.turn * (1 - e), grab = swell(0.06, 0.18, 0.34, 0.5, w), tugs = Math.sin(c.t * 24) * 0.02 * swell(0.05, 0.15, 0.6, 0.68, u);
    over(h, k, 0.13 + 0.62 * H.heave * (1 - up) + 0.83 * up * (1 - 0.72 * grab)); h.pz += 0.06 * H.heave * (1 - up) * k; h.twist = (0.2 * swing * (1 - e) - 0.42 * ramp(0.74, 0.9, u) * (1 - ramp(0.45, 0.7, w))) * k; h.roll = 0.06 * swing * k; h.turn = -0.34 * ramp(0.72, 0.88, u) * (1 - ramp(0.4, 0.6, w)) * k;
    const go = grips(c, 0.4, 0.95, 0.85, 1); hands(h, H, LINE, go, 0.3); h[H.right ? 'ry' : 'ly'] += tugs * Math.sin(Math.PI * H.f);
    // Up and out on a short line, swung wide to the right, and let drop.
    const mouthAt = path(u, [[0, 0.05, -0.75, -0.66], [0.48, 0.05, -0.62, -0.66], [0.64, 0.05, 0.06, -0.62], [0.73, 0.12, 0.44, -0.56], [0.81, 0.44, 0.44, -0.46], [0.9, 0.6, 0.05, -0.36], [1, 0.62, 0.035, -0.35]]) as V, lost = w && c.got === false ? ramp(0.03, 0.2, w) : 0, pull = path(u, [[0, 0.08, 0.7, -0.4], [0.62, 0.08, 0.7, -0.4], [0.73, 0.16, 0.88, -0.46], [0.81, 0.4, 0.84, -0.42], [0.9, 0.44, 0.66, -0.34], [1, 0.43, 0.6, -0.34]]) as V, on: V = [0.5, 0.07, -0.42], B = hip(h), stow = path(w, [[0, 0.43, 0.6, -0.34], [0.16, 0.5, 0.09, -0.4], [0.32, 0.5, 0.09, -0.4], [0.58, 0.36, 0.72, -0.3], [0.82, B[0], B[1], B[2]], [1, B[0], B[1], B[2]]]) as V, R = w ? stow : pull;
    if (e) { h.rx = mix(h.rx, R[0], e); h.ry = mix(h.ry, R[1], e); h.rz = mix(h.rz, R[2], e); [h.ru, h.rv, h.rw] = between([h.ru, h.rv, h.rw], between([-0.2, 0.7, -0.7], [-0.5, 0.0, -0.9], ramp(0.04, 0.16, w)), e); h.hR = 0.5 * swell(0.02, 0.1, 0.16, 0.22, w); const L = between([-0.1, 0.62, -0.42], [-0.2, 0.5, -0.32], ramp(0.8, 1, u)); h.lx = mix(h.lx, L[0], e); h.ly = mix(h.ly, L[1], e); h.lz = mix(h.lz, L[2], e); h.gL = go * (w ? 1 - ramp(0.3, 0.6, w) : 1); h.hL = mix(h.hL, 0.5, e); }
    // It thrashes on the line, flops about on the ice, and hangs limp from your fist after; or it's off the hook and back down the hole before you have it.
    const wag = Math.sin(c.t * 31), held = ramp(0.2, 0.24, w), lies = ramp(0.84, 0.9, u), flop = lies * (1 - ramp(0.1, 0.24, w)), hang = between([0.25 * wag + 0.5 * bump(0.8, 0.05, u), -1, 0.25 * bump(0.76, 0.05, u)], [0.5, 0.0, -0.85 + 0.3 * wag * flop], lies), dir = between(hang, [0.12 + 0.1 * Math.sin(w * 30) * (1 - ramp(0.5, 0.8, w)), -1, 0.15], ramp(0.3, 0.46, w)), at: V = [mix(mouthAt[0], 0.05, lost), mouthAt[1] + 0.05 * Math.abs(wag) * flop - 0.6 * ramp(0.6, 1, lost), mix(mouthAt[2], -0.66, lost)];
    if (!w || w < 0.82) { const f = held && !lost ? between(at, [h.rx - dir[0] * 0.13, h.ry - dir[1] * 0.13, h.rz - dir[2] * 0.13], held) : at; if (f[1] > -0.5) x.props.push({ what: 'water-fish', at: f, dir, up: between([0, 0, 1], [0.86, 0.35 * wag * flop, 0.5], lies * (1 - ramp(0.3, 0.46, w))), size: 1.2 }); }
    if ((c.go > 0.85 || w) && w < 0.1) { const A = u > 0.62 ? [h.rx, h.ry, h.rz] as V : H.has; if (u > 0.21 && u < 0.62 && H.f < 0.3) line(x, between(top, H.has, H.f / 0.3), H.has); line(x, A, u > 0.55 ? at : LINE); if (u > 0.64) drops(x, [0.08, 0.35, -0.6], (u - 0.64) * 1.3); if (u > 0.7) drops(x, [0.16, 0.45, -0.56], (u - 0.7) * 1.3); }
  },
};
/** Taking it up for good. */
const tipIn: Act = {
  into: 540, beat: 1060, out: 1400, least: 1, most: 1, spot: [0, 0, -0.66], low: 'knees',
  start: [{ at: 0.2, what: 'grab', say: 'cloth', k: 0.5 }, { at: 0.6, what: 'shift', k: 0.7 }], beats: [{ at: 0.1, what: 'pull', say: 'rope', k: 0.25 }, { at: 0.36, what: 'pull', say: 'drip', k: 0.8 }, { at: 0.6, what: 'pull', say: 'rope', k: 0.2 }, { at: 0.7, what: 'pull', say: 'drip', k: 1 }, { at: 0.95, what: 'reach', say: 'cloth', k: 0.6 }], end: [{ at: 0.1, what: 'grab', say: 'sticks', k: 0.7 }, { at: 0.2, what: 'free', say: 'icescoop', k: 0.5 }, { at: 0.55, what: 'shift', k: 0.6 }, { at: 0.72, what: 'place', say: 'sticks', k: 0.6 }],
  // The line's wound on its stick, turn on turn, till the hook's in; that's pocketed, and the sticks come up off the hole and go with you.
  pose(h, c, x) {
    const u = c.u, w = c.over, k = stay(c, 0.24), a = 6.2832 * 4 * path(u, [[0, 0], [0.12, 0.08], [0.72, 0.95], [0.82, 1], [1, 1]])[0], wind = swell(0, 0.08, 0.74, 0.82, u), stow = ramp(0.84, 1, u);
    over(h, k, mix(0.76, 0.24, swell(0, 0.14, 0.2, 0.34, w))); h.twist = (0.03 * Math.sin(a) * wind - 0.1 * stow) * k; h.nod += 0.05 * Math.sin(a) * wind * k; h.lean += 0.012 * Math.cos(a) * wind * k;
    const S0: V = [-0.03, 0.62, -0.42], up: V = [0.8, 0.2, -0.5], T: V = [S0[0] + 0.15, S0[1] + 0.03, S0[2] - 0.09], round: V = [T[0] + 0.02, T[1] + 0.055 * Math.cos(a), T[2] - 0.055 * Math.sin(a)], B = hip(h);
    const sticks = path(w, [[0, 0, 0.055, -0.66], [0.16, 0, 0.055, -0.66], [0.42, 0, 0.62, -0.46], [0.58, 0.05, 0.9, -0.36], [0.8, B[0], B[1], B[2]], [1, B[0], B[1], B[2]]]) as V, away = ramp(0.58, 0.8, w), pocket: V = [-0.17, 0.98, -0.14], take = ramp(0.02, 0.14, w);
    const R = between(between(round, [0.1, 0.42, -0.42], stow), [sticks[0] + 0.24 * (1 - away), sticks[1] + 0.02, sticks[2] + 0.02], take), L = between(S0, [sticks[0] - 0.24, sticks[1] + 0.02, sticks[2] + 0.02], take);
    hand(h, 'R', R, between([-0.4, 0.4, -0.8], [-0.9, 0.1, -0.4], take), grips(c, 0.3, 0.9, 0.88, 1), 0.1 + 0.3 * stow * (1 - take), 0.2); hand(h, 'L', L, between(up, [0.9, 0.1, -0.4], take), grips(c, 0, 0.4, 0.58, 0.72), 0.1, 0.15);
    // The left hand comes from your pocket with the little stick, and goes back there with it.
    const from = w ? 1 - take : Math.max(1 - ramp(0.2, 0.8, c.go), stow); [h.lx, h.ly, h.lz] = between([h.lx, h.ly, h.lz], pocket, from); h.cL = from;
    if (!w && c.go > 0.15 && stow < 0.96) x.props.push({ what: 'water-jig', hand: 'L', at: [0, 0, 0.0], size: Math.min(1, (c.go - 0.1) * 5) });
    const come = ramp(0.55, 0.8, u), hook: V = [0.05, mix(-0.3, 0.5, come), mix(-0.66, -0.52, come)]; if (!w && c.go > 0.85 && stow < 0.5) { line(x, R, hook); if (!stow) line(x, R, T); if (hook[1] > -0.1) x.props.push({ what: 'water-hook', at: hook, dir: [0.1, -1, 0] }); }
    if (w && w < 0.8) { const D = between([0, 0, -1], [0.2, 0.9, 0.3], away), U = between([0, 1, 0.4 * ramp(0.2, 0.5, w)], [0.9, 0, 0.2], away); x.props.push({ what: 'water-sticks', at: sticks, dir: D, up: U }, { what: 'water-arm', at: [sticks[0] + 0.02, sticks[1] + 0.05, sticks[2] - 0.05], dir: between([1, 0.03, -0.04], [0.2, 0.9, 0.3], away), up: [0, 1, 0.02] }); }
  },
};

export const acts = { 'water-drink': drink(false), 'water-drink-hole': drink(true), 'water-fill': fill(false), 'water-fill-hole': fill(true), 'water-cast': cast, 'water-jig': jig, 'water-spear': stab, 'water-hew': hew, 'water-chip': chip, 'water-reopen-axe': reopen(true), 'water-reopen': reopen(false), 'water-jab': jab, 'water-try-axe': tryAxe, 'water-try-hatchet': tryHatchet, 'water-try-stick': tryStick,
  'water-net-look': net(false), 'water-net-ice': net(true), 'water-net-stuck': stuck, 'water-net-in': netIn(false), 'water-net-up': netIn(true), 'water-net-mend': mend, 'water-net-out': netOut, 'water-tip-set': tipSet, 'water-tip-look': tipLook, 'water-tip-fish': tipFish, 'water-tip-in': tipIn } satisfies Record<string, Act>;
export function pick({ id, label = '', has, hole, frozen }: Job): string | null {
  if (id === 'drink-raw') return hole ? 'water-drink-hole' : 'water-drink';
  if (id === 'fill') return hole ? 'water-fill-hole' : 'water-fill';
  if (id === 'fish') return /^Spear/.test(label) ? 'water-spear' : hole ? 'water-jig' : 'water-cast';
  const blade = has('axe') ? 0 : has('hatchet') ? 1 : 2;
  if (id === 'icehole' || id === 'shorehole') return blade ? 'water-chip' : 'water-hew';
  if (id === 'rechip') return ['water-reopen-axe', 'water-reopen', 'water-jab'][blade];
  if (id === 'check' && /^Check the gill net/.test(label)) return !/under the ice/.test(label) ? 'water-net-look' : frozen ? 'water-net-stuck' : 'water-net-ice';
  if (id === 'netup') return /through the hole/.test(label) ? 'water-net-up' : 'water-net-in';
  if (id === 'mend') return 'water-net-mend';
  if (id === 'build-gillnet') return 'water-net-out';
  if (id === 'build-tipup') return 'water-tip-set';
  if (id === 'tipup') return /^The flag is up/.test(label) ? 'water-tip-fish' : 'water-tip-look';
  if (id === 'tipup-pull') return 'water-tip-in';
  if (id === 'icetest') return ['water-try-axe', 'water-try-hatchet', 'water-try-stick'][blade];
  return null;
}
