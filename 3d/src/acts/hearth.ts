/** At the fire: wood put on, coals blown, pots, pans and spits, smoking, tallow, the lamp. */
import * as THREE from 'three';
import { between, bump, down, hand, path, ramp, swell, tool, type Act, type Clock, type Hands, type Put } from '../acts';
import { cutReady, gear, type Gear } from '../gear';
import { piece, shorter } from '../firewood';
import type { Hold } from '../hold';
import { Build, clamp, mix, trs } from '../kit';
import { pan } from '../things';
import type { Job } from './index';
import type { Make } from './props';
import type { Stuffs } from './stuff';

type V = [number, number, number];
const v = (a: number[]) => a as V;

/** Down on both knees, and up again, one knee at a time: the right one first with the left foot before you, and then that foot drawn back beside the other. */
const kneel = (h: Hold, k: number, more: Partial<Hold> = {}) => {
  if (k >= 1) return void down(h, 'knees', 1, more); down(h, 'knee', clamp(k / 0.68), { lean: 0.5 });
  const T = h as Record<string, number>, one = { ...T }, back = ramp(0.46, 0.94, k); down(h, 'knees', 1, more); for (const n of Object.keys(one)) T[n] = mix(one[n], T[n], n === 'lean' || n === 'nod' ? ramp(0.3, 1, k) : /^.*L$/.test(n) ? back : ramp(0.5, 1, k));
  h.fyL = 0.07 * Math.sin(Math.PI * back);
};

/** A stick of firewood as long as goes on the fire, split, or a green one with its bark still on. */
const wood = (green: 'spruce' | 'birch' | null): Make => (S) => cutReady() ? new Build().add(S.bark.mat, shorter(piece(green ? 'half1' : 'quarter1', green), 0.47, green ? 0.6 : 0.78))
  : new Build().log(green === 'birch' ? S.birch : green ? S.spruce : S.bark, [0, 0, 0.31], [0, 0, -0.31], 0.066, 0xffffff, 0.06, 9);
/** Dead twigs, `n` of them, fanned a little, `long` metres. */
const twigs = (S: Stuffs, n: number, long: number, thick: number) => { const b = new Build(); for (let i = 0; i < n; i++) { const a = i * 2.4, s = Math.sin(a * 1.7) * 0.06, r = thick * 0.8 * (n > 1 ? 1 : 0);
  b.log(S.bark, [Math.cos(a) * r, Math.sin(a) * r, long * (0.36 + 0.05 * Math.sin(i * 5))], [Math.cos(a) * r + s * long, Math.sin(a) * r + 0.05 * long * Math.cos(a * 3), -long * (0.6 + 0.07 * Math.sin(i * 3))], thick * (0.8 + 0.25 * Math.sin(i * 7)),
  ['#b8a78e', '#9c8a72', '#cdbb9d'][i % 3], thick * 0.45, 6); } return b; };
/** A peeled stick, `long` metres of it past the fist. */
const peeled = (S: Stuffs, long: number) => new Build().log(S.wood, [0, 0, 0.1], [0.004, 0.006, -long * 0.5], 0.0095, '#e6cfa2', 0.0085, 7).log(S.wood, [0.004, 0.006, -long * 0.5], [0, 0, -long], 0.0085, '#cfae7a', 0.005, 7);
/** A pinch of something let fall: bits of it strung out as they drop. */
const pinch = (S: Stuffs, n: number, long: number, of: string[]) => { const b = new Build(); for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.026 * Math.sqrt((i + 0.5) / n), y = 0.07 * Math.sin(i * 1.7), l = long * (0.7 + 0.3 * Math.sin(i));
  b.log(S.plain, [Math.cos(a) * d, y, Math.sin(a) * d], [Math.cos(a) * d + l * Math.cos(i * 5), y + l * Math.sin(i * 3), Math.sin(a) * d + l * Math.sin(i * 5)], long < 0.01 ? long * 0.6 : 0.0009, of[i % of.length], long < 0.01 ? long * 0.6 : 0.0009, 4); } return b; };
/** One of the things that hang in camp (gear.ts), by its end; a plain one till they've come. */
const lay_ = (S: Stuffs, b: Build, what: Gear, color: string, at: THREE.Matrix4) => { if (S.gear) b.add(S.gear, gear(what, color), color, at); else b.ball(S.hide, [0, -0.15, 0], [0.03, 0.16, 0.012], color, [0, 0, 0], 9, 0.15, 2); };
let FLAME: THREE.Material | null = null;
/** How far the middle of the pan is from the fist. */
const PAN = 0.255;
export const props: Record<string, Make> = {
  'hearth-log': wood(null), 'hearth-spruce': wood('spruce'), 'hearth-birch': wood('birch'),
  'hearth-sticks': (S) => twigs(S, 4, 0.44, 0.012),
  'hearth-twig': (S) => twigs(S, 1, 0.3, 0.0075),
  'hearth-kindling': (S) => twigs(S, 6, 0.28, 0.006),
  // A curl of birch bark with shavings in it.
  'hearth-curl': (S) => { const b = new Build().add(S.cut, new THREE.CylinderGeometry(0.03, 0.026, 0.09, 10, 1, true, 0.4, 4.6).rotateX(Math.PI / 2), '#d8cbb2').add(S.cut, new THREE.CylinderGeometry(0.0285, 0.0245, 0.089, 10, 1, true, 0.4, 4.6).rotateX(Math.PI / 2).scale(-1, 1, 1),
    '#a9744a'); for (let i = 0; i < 9; i++) b.log(S.plain, [0.016 * Math.cos(i * 2.4), 0.016 * Math.sin(i * 2.4), 0.05], [0.02 * Math.cos(i * 2.4 + 1), 0.02 * Math.sin(i * 2.4 + 1), -0.06], 0.0022, '#cdb489', 0.0014, 4); return b; },
  // A peeled stick with chunks of meat on it, browned, or a rope of dough wound round the end; the fist has it by the butt.
  'hearth-spit': (S) => { const b = peeled(S, 0.78); for (let i = 0; i < 5; i++) { const z = -0.36 - i * 0.056, k = 0.85 + 0.2 * Math.sin(i * 4 + 1);
    b.ball(S.hide, [0.004 * Math.sin(i * 3), 0.003, z], [0.034 * k, 0.029 * k, 0.03], ['#7a3f24', '#5c2c18', '#8a4c2a'][i % 3], [0, 0, i * 1.3], 10, 0.22, i + 3); } return b; },
  'hearth-twist': (S) => { const b = peeled(S, 0.78); for (let i = 0; i < 26; i++) { const a = i * 0.78, z = -0.36 - i * 0.0098; b.ball(S.hide, [Math.cos(a) * 0.017, Math.sin(a) * 0.017, z], [0.0165, 0.0165, 0.0175], ['#d9b276', '#c08a46', '#e2c792', '#a86f33'][(i * 3) % 4],
    [0, 0, a], 7, 0.12, i); } return b; },
  // The frying pan, held a hand's breadth from the end of its handle; and what's in it: meat, or a round of bannock, about the middle of the pan.
  'hearth-pan': (S) => { const b = new Build(); pan(b, S as never, [0, -0.054, -PAN], -Math.PI / 2); return b; },
  'hearth-fry': (S) => { const b = new Build(); for (let i = 0; i < 6; i++) { const a = i * 2.4 + 0.4, d = 0.03 + 0.045 * ((i * 0.37) % 1);
    b.ball(S.hide, [Math.cos(a) * d, 0.011, Math.sin(a) * d], [0.036, 0.012, 0.024], ['#5a2616', '#74361f', '#46190f'][i % 3], [0.1 * Math.sin(i), a * 1.7, 0.1 * Math.cos(i * 2)], 9, 0.2, i + 2); } return b; },
  'hearth-bit': (S) => new Build().ball(S.hide, [0, 0, 0], [0.026, 0.011, 0.02], '#5a2616', [0, 0, 0], 9, 0.2, 3),
  'hearth-bannock': (S) => new Build().ball(S.hide, [0, 0, 0], [0.088, 0.017, 0.085], '#d3a865', [0, 0, 0], 16, 0.06, 4).ball(S.hide, [0.006, -0.006, 0.004], [0.08, 0.014, 0.078], '#8f5a28', [0, 0, 0], 14, 0.05, 9),
  'hearth-water': (S) => new Build().log(S.cut, [0, 0, 0], [0, 0.002, 0], 0.118, '#3c4a50', 0.118, 20).ball(S.plain, [0.03, 0.006, 0.02], [0.05, 0.016, 0.04], '#dde6ee', [0, 0.4, 0], 9, 0.2, 3),
  // Fat in the pan: the lumps going down in what's run out of them already.
  'hearth-fat': (S) => { const b = new Build().log(S.cut, [0, 0, 0], [0, 0.004, 0], 0.116, '#b98f4a', 0.118, 20);
    for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.027 * Math.sqrt(i); b.ball(S.plain, [Math.cos(a) * d, 0.008, Math.sin(a) * d], [0.024 + 0.006 * Math.sin(i * 5), 0.011, 0.019], ['#eadfc6', '#e2d0a8', '#d8bd86'][i % 3], [0, a, 0], 8, 0.25, i); } return b; },
  'hearth-snow': (S) => new Build().ball(S.plain, [0, 0, 0], [0.06, 0.042, 0.052], '#e6edf5', [0, 0, 0], 10, 0.22, 5).ball(S.plain, [0.022, 0.024, 0.012], [0.03, 0.022, 0.028], '#dbe5f0', [0, 0, 0], 8, 0.22, 9),
  // A tip of a spruce bough; and a pinch of needles, or of flour, on its way down.
  'hearth-sprig': (S) => { const b = new Build().log(S.bark, [0, 0, 0.09], [0, 0.004, -0.2], 0.0045, '#8a6d50', 0.002, 5); if (S.bough) b.bough(S.bough, [0, 0.002, 0.02], 0.2, 0.3, '#9fb08a', [-Math.PI / 2, 0, 0], 0.5);
    else for (let i = 0; i < 14; i++) b.log(S.plain, [0, 0, -i * 0.017], [0.05 * (i % 2 ? 1 : -1), 0.01, -0.03 - i * 0.017], 0.005, '#3b4a2c', 0.002, 4); return b; },
  'hearth-needles': (S) => pinch(S, 16, 0.012, ['#3f5130', '#54663a', '#2f3d25']), 'hearth-flour': (S) => pinch(S, 22, 0.0035, ['#efe8d8', '#e4dac4']), 'hearth-salt': (S) => pinch(S, 20, 0.003, ['#eef0f0', '#dfe3e4']),
  // A strip of meat to hang, folded over the pole at 0, and a bunch of them; a slab of it, and a side of fish, for the salting board.
  'hearth-strip': (S) => { const b = new Build(); lay_(S, b, 'strip', '#ffffff', trs([0, 0, 0])); return b; },
  'hearth-strips': (S) => { const b = new Build(); for (let i = 0; i < 4; i++) lay_(S, b, 'strip', ['#ffffff', '#c9b4ac'][i % 2],
    trs([(i - 1.5) * 0.028, -0.01 * (i % 3), 0.012 * Math.sin(i * 4)], [0.05 * Math.sin(i * 3), 0.5 * (i - 1.5) + (i % 2) * Math.PI, 0.09 * (i - 1.5)], [1, 1 + 0.08 * Math.sin(i * 5), 1])); return b; },
  'hearth-meat': (S) => { const b = new Build(); lay_(S, b, 'joint', '#8d8b80', trs([0, 0, 0], [0, 0, 0], [1.15, 1.25, 0.6])); return b; },
  'hearth-fish': (S) => { const b = new Build(); lay_(S, b, 'fishraw', '#ffffff', trs([0, 0, 0], [0, 0, 0], [1, 1.05, 1])); return b; },
  // A boot hung from the fist by its laces, and a pair of mittens on their cord.
  'hearth-boot': (S) => { const b = new Build(), M = S.cloth; b.log(M, [0, 0, 0], [0.045, -0.1, 0.01], 0.0028, '#b5a98f', 0.0028, 5).log(M, [0, 0, 0], [-0.045, -0.1, 0.01], 0.0028, '#b5a98f', 0.0028, 5).log(M, [0, -0.09, 0.02], [0, -0.33, 0.03], 0.066, '#33221a', 0.054, 14).log(M,
    [0, -0.086, 0.02], [0, -0.092, 0.02], 0.058, '#120d0a', 0.058, 14); for (let i = 0; i < 9; i++) { const a = i * 0.7; b.ball(M, [Math.cos(a) * 0.062, -0.09, 0.02 + Math.sin(a) * 0.062], [0.02, 0.014, 0.02], '#7a7264', [0, 0, 0], 6, 0.2, i); } return b.ball(M, [0, -0.36, -0.03],
    [0.049, 0.045, 0.132], '#2f1f17', [0.06, 0, 0], 14, 0.04, 3).ball(M, [0, -0.393, -0.028], [0.052, 0.015, 0.142], '#1a1310', [0, 0, 0], 12, 0.02, 3); },
  'hearth-mitts': (S) => { const b = new Build(), M = S.cloth; for (const q of [-1, 1]) { b.log(M, [0, 0, 0], [q * 0.035, -0.1, 0], 0.0025, '#8a7a5c', 0.0025, 5).log(M, [q * 0.035, -0.095, 0], [q * 0.042, -0.17, 0], 0.036, '#4a3b2c', 0.034, 10).ball(M, [q * 0.045, -0.225, 0],
    [0.043, 0.075, 0.026], '#3f3125', [0, 0, q * 0.08], 10, 0.06, 4 + q).ball(M, [q * 0.045, -0.2, -0.034], [0.015, 0.038, 0.017], '#3f3125', [0.5, 0, 0], 8, 0.05, 2); } return b; },
  // A burning twig, its end just past the fingers, and the flame on it.
  'hearth-match': (S) => new Build().log(S.bark, [0, 0, 0.05], [0, 0, -0.13], 0.0045, '#a08a68', 0.004, 6).log(S.plain, [0, 0, -0.128], [0, 0, -0.176], 0.0042, '#1c1613', 0.0028, 6),
  'hearth-flame': () => { const b = new Build(); FLAME ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    b.add(FLAME, new THREE.SphereGeometry(1, 9, 10).applyMatrix4(trs([0, 0.018, 0], [0, 0, 0], [0.0085, 0.027, 0.0085])), '#ffb648').add(FLAME, new THREE.SphereGeometry(1, 8, 8).applyMatrix4(trs([0, 0.011, 0], [0, 0, 0], [0.0105, 0.014, 0.0105])), '#ffe2a0'); return b; },
  // Earth and snow off the side of a boot, in lumps; a stone from the ring.
  'hearth-clod': (S) => { const b = new Build(); for (let i = 0; i < 13; i++) { const a = i * 2.4, d = 0.022 * Math.sqrt(i), r = 0.011 + 0.018 * ((i * 0.618) % 1);
    b.ball(S.plain, [Math.cos(a) * d, 0.05 * Math.sin(i * 1.9), Math.sin(a) * d * 1.7], [r, r * 0.8, r * 1.1], ['#5a4938', '#cfd3d6', '#483a2d', '#6d5a45'][i % 4], [0, a, 0], 6, 0.3, i); } return b; },
  'hearth-rock': (S) => new Build().ball(S.plain, [0, 0, 0], [0.125, 0.085, 0.105], '#4a4640', [0, 0.4, 0], 14, 0.2, 7),
  // A split board to work on; a flat stone, the stone that fits the hand, and meat and fat pounded together between them. What's worked on is at 0, the top of it.
  'hearth-board': (S) => new Build().plank(S.wood, [0, -0.006, 0], [0.34, 0.46, 0.022], '#c9b28c', [Math.PI / 2, 0, 0]),
  'hearth-slab': (S) => new Build().ball(S.plain, [0, -0.002, 0], [0.19, 0.05, 0.15], '#4d4a44', [0, 0.3, 0], 18, 0.1, 3),
  'hearth-pounder': (S) => new Build().ball(S.plain, [0, 0, 0], [0.041, 0.062, 0.043], '#5a554d', [0, 0, 0], 9, 0.17, 6),
  'hearth-mash': (S) => { const b = new Build().ball(S.hide, [0, 0.002, 0], [0.085, 0.017, 0.07], '#5e3325', [0, 0, 0], 13, 0.28, 5);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 0.022 * Math.sqrt(i) * 0.95, r = 0.006 + 0.008 * ((i * 0.618) % 1); b.ball(S.hide, [Math.cos(a) * d, 0.012 - d * 0.1, Math.sin(a) * d * 0.85], [r * 1.5, r * 0.7, r], ['#6b3a2a', '#d9cdb2', '#4d281d', '#7d4a35'][i % 4],
    [0, a, 0], 5, 0.3, i); } return b; },
  'hearth-pouch': (S) => { const b = new Build(); if (S.gear) b.add(S.gear, gear('sack', '#e0d4b8'), 0xffffff, trs([0, -0.1, 0], [0, 0.6, 0], [0.62, 0.6, 0.62])); else b.ball(S.cloth, [0, -0.04, 0], [0.05, 0.065, 0.05], '#cdbf9f', [0, 0, 0], 10); return b; },
};

// ---- Wood on the fire

/** On one knee at the edge of the stones, the boot kept out of them. */
const KNEEL = { fzL: -0.2, fxL: -0.17, kL: 0.3, lean: 0.62, nod: 0.52 } as const;
/** Puts a load down to `y` at the ground by your right knee, and back: the shoulders have to go down for it. */
const dip = (h: Hold, k: number) => { h.lean += 0.42 * k; h.twist -= 0.36 * k; h.roll -= 0.2 * k; h.px += 0.03 * k; h.py -= 0.03 * k; h.turn -= 0.3 * k; };

/** A few sticks: down on your haunches, taken from beside you, and laid on with the arm held long and the face behind the other hand. */
const sticks: Act = {
  into: 440, beat: 720, out: 850, least: 1, most: 1, spot: [0, 0.2, -1], fire: true, low: 'squat',
  start: [{ at: 0.35, what: 'shift', k: 0.5 }, { at: 0.86, what: 'grab', say: 'sticks', k: 0.8 }], beats: [{ at: 0.72, what: 'place', k: 0.7 }], end: [{ at: 0.4, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const t = c.t, d = swell(0.16, 0.36, 0.42, 0.7, t), lay = swell(0.66, 0.92, 1.0, 1.3, t);
    down(h, 'squat', c.go, { lean: 0.7, nod: 0.24 }); dip(h, d); h.lean += 0.3 * lay; h.twist += 0.22 * lay; h.pz -= 0.05 * lay; h.nod -= 0.12 * lay; h.turn += 0.22 * lay * c.go; h.tilt = 0.08 * lay;
    const [rx, ry, rz] = path(t, [[0, 0.24, 0.84, -0.04], [0.36, 0.38, 0.09, -0.24], [0.43, 0.37, 0.1, -0.26], [0.68, 0.24, 0.5, -0.46], [0.94, 0.08, 0.36, -0.78], [1.02, 0.08, 0.37, -0.78], [1.3, 0.2, 0.52, -0.42], [2, 0.23, 0.82, -0.08]]);
    const wrist = path(t, [[0.36, -0.1, 0, -1], [0.68, -0.5, 0.25, -0.85], [0.94, -0.75, 0.05, -0.65], [1.3, -0.6, 0.3, -0.7]]);
    hand(h, 'R', [rx, ry, rz], v(wrist), ramp(0, 0.14, t) * (1 - ramp(0.5, 1, c.over)), 0.5 * (1 - ramp(0.34, 0.42, t)) + 0.7 * ramp(0.96, 1.04, t) * (1 - ramp(1.3, 1.8, t) * 0.4));
    // The other elbow on its knee, and then the hand up between the face and the heat.
    const up = swell(0.5, 0.85, 1.12, 1.5, t), l = between([-0.2, 0.62, -0.42], [-0.08, 0.93, -0.62], up); hand(h, 'L', l, [1, 0.25 * up, -0.2], ramp(0.15, 0.4, t) * (1 - ramp(0.4, 0.9, c.over)), 0.45 + 0.4 * up, 0.2 * up);
    if (t > 0.35 && !c.over) x.props.push(t < 0.95 ? { what: 'hearth-sticks', hand: 'R', size: ramp(0.32, 0.4, t) } : { what: 'hearth-sticks', at: v(between([0.08, 0.36, -0.78], [0.05, 0.25, -0.86], ramp(0.95, 1.05, t))), dir: [-0.6, -0.25, -0.75] });
  },
};
/** A log: one hand has it off the ground by its middle, the other comes under as it swings round, its far end goes down on the coals, and the near one's shoved home. */
const log = (what: string, heft: number, after: (h: Hold, c: Clock, x: Hands) => void): Act => ({
  into: 480, beat: 1020, out: after === dust ? 1150 : 1700, least: 1, most: 1, spot: [0, 0.2, -1.06], fire: true, low: 'knee',
  start: [{ at: 0.3, what: 'shift', k: 0.7 }, { at: 0.9, what: 'grab', say: 'logroll', k: 0.5 }], beats: [{ at: 0.24, what: 'grab', say: 'cloth', k: 0.6 }, { at: 0.61, what: 'place', k: 0.9 }, { at: 0.75, what: 'push', say: 'logroll', k: 0.6 }],
  end: after === dust ? [{ at: 0.32, what: 'push', say: 'rubhands', k: 0.7 }, { at: 0.5, what: 'push', say: 'rubhands', k: 0.5 }, { at: 0.62, what: 'shift', k: 0.5 }] : [{ at: 0.41, what: 'push', say: 'rake', k: 0.5 }, { at: 0.58, what: 'push', say: 'rake', k: 0.7 }, { at: 0.8, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const t = c.t, d = swell(0.14, 0.42, 0.5, 0.84, t), out = swell(0.78, 1.08, 1.26, 1.52, t), shove = swell(1.12, 1.24, 1.28, 1.5, t);
    down(h, 'knee', heft && c.over ? 1 - ramp(0.62, 1, c.over) : c.go, KNEEL); dip(h, d * 1.05); h.py -= 0.02 * heft * d; h.lean += (0.34 + 0.06 * shove) * out; h.pz -= 0.05 * out; h.twist += 0.1 * out + 0.1 * shove; h.nod -= 0.16 * out; h.turn += 0.16 * out; h.roll += 0.05 * out;
    // Where its middle is, and which way it points.
    const [x0, y0, z0] = path(t, [[0.42, 0.42, 0.065, -0.2], [0.5, 0.41, 0.09, -0.2], [0.78, 0.17, 0.48 - 0.05 * heft, -0.44], [1.08, 0.04, 0.33, -0.78], [1.14, 0.035, 0.27, -0.8], [1.25, 0.03, 0.24, -0.9]]),
      dir = v(path(t, [[0.42, 0.12, 0, -1], [0.6, 0.1, 0.12, -1], [0.8, -0.12, 0.04, -1], [1.08, -0.18, -0.3, -1], [1.25, -0.2, -0.12, -1]]));
    const on = (k: number, lift: number, side = 0): V => [x0 + dir[0] * k + side, y0 + dir[1] * k + lift, z0 + dir[2] * k], off = ramp(1.28, 1.5, t), gone = 1 - ramp(heft ? 0.7 : 0.8, 1, c.over);
    // The right one over it, then round to the end of it to push; the left under its far half.
    const slide = path(t, [[0.42, 0], [0.62, 0], [0.8, -0.2], [1.1, -0.24], [1.25, -0.27]])[0], turned = path(t, [[0.42, 0.1, 0, -1], [0.62, -0.2, 0.1, -0.95], [0.82, -0.85, 0.35, -0.35], [1.25, -0.9, 0.3, -0.2]]);
    const r = t < 0.42 ? path(t, [[0, 0.24, 0.84, -0.04], [0.42, 0.42, 0.115, -0.2]]) : between(on(slide, 0.05, 0.03 * ramp(0.7, 0.85, t)), [0.2, 0.52, -0.44], off);
    hand(h, 'R', v(r), v(turned), ramp(0, 0.14, t) * gone, t < 0.4 ? 0.6 : 0.42);
    const l = between(path(t, [[0, -0.2, 0.84, -0.06], [0.45, -0.14, 0.62, -0.4], [0.7, 0.04, 0.42, -0.6]]), on(path(t, [[0.6, 0.1], [0.8, 0.03], [1.1, -0.1]])[0], -0.055, -0.03), ramp(0.6, 0.76, t));
    hand(h, 'L', between(l, [-0.16, 0.56, -0.42], ramp(1.06, 1.3, t)), v(path(t, [[0, 0.6, 0, -0.8], [0.45, 0.9, 0.2, -0.4], [0.76, -0.9, 0.2, -0.4], [1.08, -0.9, 0.2, -0.3], [1.32, 0.9, 0.2, -0.4]])), ramp(0.1, 0.4, t) * gone, 0.6);
    if (t > 0.42 && !c.over) x.props.push({ what, at: [x0, y0, z0], dir, up: [0.2, 1, 0], size: 0.4 + 0.6 * ramp(0.4, 0.47, t) });
    if (heft && c.over) h.gR = 1 - ramp(0, 0.09, c.over); if (c.over) after(h, c, x);
  },
});
/** Up, knocking the bark off your gloves. */
const dust = (h: Hold, c: Clock) => {
  const k = swell(0.1, 0.36, 0.64, 0.9, c.over), s = Math.sin(c.over * 16.5) * k, y = mix(1.04, 0.7, c.go), g = c.over < 0.5 ? 1 : 1 - ramp(0.74, 0.98, c.over), turn = (a: number, b: number, w: number, m: number): V => between([a, b, w], [m * 0.2, 1, -0.4], k);
  hand(h, 'R', between([h.rx, h.ry, h.rz], [0.035 + 0.02 * s, y + 0.045 * s, -0.34], k), turn(h.ru, h.rv, h.rw, -1), g, mix(h.hR, 0.8, k)); hand(h, 'L', between([h.lx, h.ly, h.lz], [-0.035 + 0.01 * s, y - 0.045 * s, -0.36], k), turn(h.lu, h.lv, h.lw, 1), g, mix(h.hL, 0.8, k));
};
/** A stick as you get up with it: in front of you, and then down by your side, where it's put away from. */
const poker = (h: Hold, x: Hands, at: V, dir: V, up: number) => { h.gR = 1; tool(h, x, 'stick', between(at, [0.24, 0.8, -0.2], up), v(between(dir, [-0.1, -0.7, -0.75], up)), [0, -1, 0], [NaN, 0]); };
/** Green wood sulks: the coals under it are opened up with a stick. */
const poke = (h: Hold, c: Clock, x: Hands) => {
  const t = c.over * 1.7, j = swell(0.58, 0.72, 0.76, 0.9, t) + swell(0.86, 0.98, 1.02, 1.16, t), o = ramp(0.32, 0.58, t);
  h.lean += 0.2 * j; h.pz -= 0.04 * j; h.twist += 0.08 * j; h.turn += 0.14 * j; if (c.over > 0.1) poker(h, x, between([0.29, 0.5, -0.05], [0.17 - 0.05 * j, 0.44 - 0.08 * j, -0.38 - 0.13 * j], o),
    v(between([0.2, -0.5, -0.8], [-0.26, -0.45 + 0.3 * bump(0.82, 0.07, t) + 0.25 * bump(1.09, 0.07, t), -0.88], o)), ramp(0.7, 0.96, c.over));
};
/** Three logs in your arms, let down side by side and pressed close; and then the ash drawn up over them with a stick. */
const bank = (what: string): Act => ({
  into: 520, beat: 1080, out: 2000, least: 1, most: 1, spot: [0, 0.2, -1.06], fire: true, low: 'knee',
  start: [{ at: 0.3, what: 'shift', k: 0.8 }, { at: 0.86, what: 'grab', say: 'logroll', k: 0.9 }], beats: [{ at: 0.52, what: 'place', k: 1 }, { at: 0.6, what: 'place', say: 'logroll', k: 0.8 }, { at: 0.8, what: 'push', say: 'logroll', k: 0.5 }],
    end: [{ at: 0.25, what: 'pull', say: 'rake', k: 0.8 }, { at: 0.42, what: 'pull', say: 'rake', k: 1 }, { at: 0.6, what: 'pull', say: 'rake', k: 0.6 }, { at: 0.8, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const t = c.t, d = swell(0.14, 0.44, 0.52, 0.9, t), out = swell(0.82, 1.1, 1.42, 1.66, t), k = c.over ? 1 - ramp(0.66, 1, c.over) : c.go;
    down(h, 'knee', k, KNEEL); dip(h, d * 1.05); h.py -= 0.06 * d; h.lean += 0.08 * d + 0.38 * out - 0.06 * swell(0.6, 0.8, 0.85, 1, t); h.pz -= 0.05 * out; h.nod -= 0.12 * out; h.turn += 0.1 * out;
    const [X, Y, Z] = path(t, [[0.45, 0.38, 0.1, -0.24], [0.54, 0.37, 0.13, -0.25], [0.86, 0.06, 0.46, -0.46], [1.1, 0, 0.34, -0.72], [1.16, 0, 0.26, -0.78]]), dir = v(path(t, [[0.45, 0.15, 0, -1], [0.86, 0.05, 0.08, -1], [1.1, 0, -0.3, -1], [1.16, 0, -0.16, -1]]));
    // They lie two and one on your arms, roll off them, and are pushed together.
    const roll = ramp(1.06, 1.18, t), press = swell(1.28, 1.42, 1.46, 1.6, t), near = mix(0.145, 0.118, ramp(1.3, 1.42, t)), lie: V[] = [between([-0.055, 0, 0], [-near, 0, 0.02], roll), between([0.055, 0.005, 0.03], [near, 0, 0.04], roll), between([0.005, 0.085, -0.02], [0, 0.035, -0.04], roll)];
    if (t > 0.45 && !c.over) lie.forEach((o, i) => x.props.push({ what, at: [X + o[0], Y + o[1], Z + o[2]], dir: [dir[0] + (i - 1) * 0.05, dir[1], dir[2]], up: [i - 1, 1, 0], size: 0.4 + 0.6 * ramp(0.43, 0.51, t) }));
    // Both arms under them, then a palm on either side.
    const under = ramp(1.1, 1.26, t), away = ramp(1.5, 1.66, t), reach = path(t, [[0, 0.24, 0.84, -0.04], [0.45, 0.42, 0.05, -0.18]]);
    const r = between(t < 0.45 ? reach : [X + mix(0.04, 0.08, ramp(0.5, 0.8, t)), Y - 0.05, Z + 0.06], [near + 0.06 - 0.02 * press, 0.3, -0.72], under), l = between(between([-0.14, 0.6, -0.4], [X - 0.1, Y - 0.06, Z + 0.06], ramp(0.56, 0.74, t)), [-near - 0.06 + 0.02 * press, 0.3, -0.7], under);
    hand(h, 'R', between(r, [0.2, 0.52, -0.42], away), v(path(t, [[0.3, 0.2, 0, -1], [0.7, 0.8, 0.3, -0.5], [1.1, 0.7, 0.4, -0.5], [1.26, -0.35, 0.9, -0.3], [1.6, -0.6, 0.5, -0.6]])), ramp(0, 0.14, t) * k, 0.7);
    hand(h, 'L', between(l, [-0.18, 0.56, -0.4], away), v(path(t, [[0.3, -0.7, 0.2, -0.6], [1.1, -0.7, 0.4, -0.5], [1.26, 0.35, 0.9, -0.3], [1.6, 0.8, 0.3, -0.6]])), ramp(0.1, 0.4, t) * k, 0.7);
    if (c.over) {
      // Raked in from one side, from the other, and patted down.
      const o = c.over, a = path(o, [[0.14, 0.3, 0.5, -0.05], [0.22, 0.3, 0.38, -0.6], [0.3, 0.14, 0.36, -0.46], [0.38, 0.04, 0.38, -0.56], [0.48, 0.14, 0.36, -0.44], [0.58, 0.12, 0.42, -0.56], [0.63, 0.12, 0.35, -0.56], [0.72, 0.2, 0.55, -0.4]]),
        b = path(o, [[0.14, 0.25, -0.5, -0.8], [0.22, 0.1, -0.34, -0.9], [0.3, -0.25, -0.42, -0.85], [0.38, -0.55, -0.34, -0.75], [0.48, -0.2, -0.42, -0.86], [0.58, -0.25, -0.2, -0.9], [0.63, -0.25, -0.34, -0.9], [0.72, -0.2, -0.5, -0.8]]), on = swell(0.12, 0.2, 0.62, 0.74, o);
      h.lean += 0.26 * on; h.twist = mix(h.twist, a[0] * 0.7 - 0.12, on); h.nod -= 0.06 * on; h.gR = 1 - ramp(0, 0.07, o); if (o > 0.075) poker(h, x, v(a), v(b), ramp(0.7, 0.96, o));
    }
  },
});
/** Down on both knees and a forearm, face by the ground: a long breath into the coals, a curl of bark laid to them, and another breath; and back from the smoke of it. */
const blow: Act = {
  into: 640, beat: 1160, out: 1350, least: 1, most: 1, spot: [0, 0.12, -1.12], fire: true, low: 'knees',
  start: [{ at: 0.3, what: 'grab', say: 'cloth', k: 0.6 }, { at: 0.55, what: 'shift', k: 0.8 }], beats: [{ at: 0.1, what: 'reach', say: 'breathcalm', k: 1 }, { at: 0.64, what: 'place', say: 'barkpeel', k: 0.4 }, { at: 0.74, what: 'reach', say: 'breathcalm', k: 1 }], end: [{ at: 0.25, what: 'shift', k: 0.6 }, { at: 0.75, what: 'shift', k: 0.7 }],
  pose(h, c, x) {
    const t = c.t, k = c.over ? 1 - ramp(0.02, 0.36, c.over) : ramp(0.3, 1, c.go), puff = swell(0.72, 0.84, 1.1, 1.22, t) + swell(1.46, 1.56, 1.74, 1.9, t), full = swell(0.5, 0.68, 0.72, 0.84, t) + swell(1.26, 1.42, 1.46, 1.56, t), feed = swell(1.02, 1.32, 1.42, 1.66, t);
    kneel(h, c.go, { lean: mix(0.4, 1.8 - 0.09 * full + 0.06 * puff, k), ppitch: 0.42 * k, nod: mix(0.1, -0.22 - 0.12 * full + 0.04 * puff, k), py: mix(0.42, 0.44 + 0.02 * full, k), pz: mix(0.12, 0.17 - 0.05 * puff - 0.03 * feed, k), fzL: 0.42, fzR: 0.44, uL: -0.8, uR: -0.8 });
    h.twist = (-0.12 + 0.14 * feed) * k; h.roll = 0.07 * k; h.tilt = 0.14 * k; h.turn = 0.06 * k;
    hand(h, 'L', v(path(t, [[0, -0.2, 0.84, -0.06], [0.45, -0.27, 0.2, -0.3], [0.62, -0.25, 0.045, -0.4]])), v(path(t, [[0, 0.5, 0, -0.8], [0.5, 0.95, 0, -0.35]])), ramp(0.05, 0.3, t) * (1 - ramp(0.1, 0.36, c.over)), 0.9, 0.6);
    // Out of the breast of the coat, and in among the coals from the side, clear of your breath.
    const wave = swell(0.3, 0.42, 0.62, 0.78, c.over), a = Math.sin(c.over * 27), r = path(t, [[0, 0.2, 0.84, -0.06], [0.22, 0.06, 0.92, -0.24], [0.62, 0.3, 0.24, -0.5], [1.0, 0.29, 0.25, -0.52], [1.34, 0.13, 0.24, -0.76], [1.42, 0.13, 0.22, -0.77], [1.7, 0.27, 0.12, -0.5],
      [1.9, 0.27, 0.12, -0.48]]);
    hand(h, 'R', between(r, [0.09 + 0.08 * a, h.py + 0.5, h.pz - 0.42 - 0.03 * a], wave), v(between(path(t, [[0, 0.2, 0, -1], [0.22, -0.8, 0.5, 0.1], [0.62, -0.3, 0.1, -0.95], [1.34, -0.45, -0.1, -0.9], [1.8, -0.8, 0.1, -0.5]]), [-0.75, 0.6, -0.2], wave)),
      ramp(0, 0.16, t) * (1 - ramp(0.68, 0.95, c.over)), t > 1.36 ? 0.8 * ramp(1.36, 1.44, t) : 0.1, 0.3); h.turn += 0.22 * wave; h.nod -= 0.1 * wave;
    if (t > 0.24 && !c.over) x.props.push(t < 1.4 ? { what: 'hearth-curl', hand: 'R', at: [0, 0, -0.03], size: ramp(0.22, 0.32, t) } : { what: 'hearth-curl', at: between([0.1, 0.22, -0.82], [0.09, 0.15, -0.87], ramp(1.4, 1.5, t)), dir: [-0.45, -0.1, -0.9] });
  },
};
/** A new fire: a bare place scraped with the side of your hand, bark on it, and twigs leant together over that with your fingertips. What strikes the light comes after (deeds.ts), at the same knee. */
const lay: Act = {
  into: 350, beat: 750, out: 500, least: 1, most: 1, spot: [0, 0.05, -0.92], fire: true, low: 'knee',
  start: [{ at: 0.35, what: 'shift', k: 0.7 }, { at: 0.82, what: 'dig', say: 'rake', k: 0.8 }], beats: [{ at: 0.22, what: 'place', say: 'barkpeel', k: 0.5 }, { at: 0.52, what: 'place', say: 'sticks', k: 0.6 }, { at: 0.72, what: 'place', say: 'twig', k: 0.9 }],
  pose(h, c, x) {
    const t = c.t, sweep = path(t, [[0, 0], [0.24, 0.16], [0.42, -0.2], [0.6, 0.02], [0.75, -0.07], [0.95, 0.05]])[0];
    down(h, 'knee', c.go, { py: 0.5, pz: -0.02, fzL: -0.26, lean: 1.2 + 0.04 * bump(0.72, 0.1, t) + 0.26 * swell(0.1, 0.27, 0.42, 0.58, t), nod: 0.36 }); h.twist = sweep; h.turn = -sweep * 0.8; h.roll = -0.4 * sweep;
    hand(h, 'R', v(path(t, [[0, 0.22, 0.84, -0.06], [0.24, -0.06, 0.09, -0.54], [0.3, -0.03, 0.05, -0.55], [0.42, 0.23, 0.05, -0.51], [0.55, 0.1, 0.24, -0.44], [0.72, 0.08, 0.2, -0.55], [0.78, 0.1, 0.21, -0.54], [0.88, 0.06, 0.22, -0.56], [0.98, 0.075, 0.18, -0.57],
      [1.1, 0.1, 0.24, -0.5]])), v(path(t, [[0, 0.2, 0, -1], [0.24, -0.25, 1, -0.2], [0.42, -0.1, 1, -0.3], [0.55, -0.6, 0.5, -0.6], [0.72, -0.6, 0.65, -0.5], [1.1, -0.7, 0.45, -0.6]])), ramp(0, 0.12, t) * c.go, t < 0.48 ? 1 - 0.7 * ramp(0.42, 0.5, t) : 0.3 + 0.3 * bump(0.8, 0.05, t));
    hand(h, 'L', v(path(t, [[0, -0.18, 0.86, -0.08], [0.1, -0.19, 0.9, -0.1], [0.3, -0.2, 0.3, -0.44], [0.46, -0.05, 0.1, -0.55], [0.52, -0.05, 0.1, -0.55], [0.6, -0.12, 0.24, -0.46], [0.86, -0.08, 0.2, -0.55], [0.92, -0.1, 0.21, -0.54], [1.02, -0.07, 0.18, -0.57],
      [1.1, -0.1, 0.24, -0.5]])), v(path(t, [[0, 0.5, 0.2, -0.8], [0.3, 0.8, -0.1, -0.6], [0.5, 0.8, -0.3, -0.5], [0.62, 0.62, 0.5, -0.6], [0.86, 0.6, 0.65, -0.5], [1.1, 0.7, 0.45, -0.6]])), ramp(0, 0.1, t) * c.go, 0.1 + 0.3 * bump(0.5, 0.05, t) + 0.3 * ramp(0.86, 0.94, t));
    // The bark first, out of your pocket; then a few twigs from each hand, stood against each other over it.
    if (t > 0.1) x.props.push(t < 0.48 ? { what: 'hearth-curl', hand: 'L', at: [0, 0, -0.02], size: ramp(0.1, 0.18, t) } : { what: 'hearth-curl', at: between([-0.03, 0.09, -0.57], [0, 0.03, -0.6], ramp(0.48, 0.55, t)), dir: [0.9, 0, -0.4] });
    for (const [s, a, b, z] of [[1, 0.46, 0.74, -0.6], [-1, 0.56, 0.88, -0.61]] as const) if (t > a) x.props.push({ what: 'hearth-kindling', ...leant(s, z, s > 0 ? [h.rx, h.ry, h.rz] : [h.lx, h.ly, h.lz], 1 - ramp(b - 0.02, b + 0.03, t)), size: ramp(a, a + 0.08, t) });
  },
};
/** A few twigs leant over the middle from one side: in the hand (`held` 1) or let go. */
const leant = (s: number, z: number, f: V, held: number) => ({ at: between([s * 0.055, 0.135, z], [f[0] - s * 0.01, f[1] - 0.02, f[2]], held), dir: v(between([-s * 0.52, 0.85, -0.1], [-s * 0.6, 0.6, -0.55], held)) });

// ---- Over the flames, on your haunches

/** Before the fire, back out of the stones. */
const HAUNCH = { lean: 0.52, nod: 0.42 } as const;
/** The same, further over it: a pan's short in the handle. */
const CLOSE = { lean: 0.68, nod: 0.36 } as const;
/** Behind the right hip, under the pack, where things come from and go back to; and somewhere on the way there from `at` (`k` 1: there), out round your side. */
const stowed = (h: Hold, at: V, k: number): V => { const p = between(at, [0.23, h.py - 0.02, h.pz + 0.17], k); p[0] += 0.2 * Math.sin(Math.PI * k) * mix(0.6, 1, ramp(0.2, 0.8, k)); return p; };
/** How far it is from the work to there: out of it as you get down, and back as you get up. */
const away = (c: Clock) => c.over ? ramp(0.52, 0.8, c.over) : 1 - ramp(0.17, 0.46, c.t);
/** What's been fetched is only there while the hand has it. */
const got = (c: Clock) => c.t > 0.15 && c.over < 0.81;
const IN = [0.15, -0.5, 0.85] as const;
/** The other elbow on its knee, the hand hanging, or held out to the warmth of the fire (`warm`). */
const idle = (h: Hold, c: Clock, warm: number) => hand(h, 'L', between([-0.22, 0.56, -0.44], [-0.24, 0.66, -0.62], warm), [0.9, 0.35 * warm, -0.35], ramp(0.1, 0.4, c.t) * (1 - ramp(0.6, 0.95, c.over)), 0.45 + 0.45 * warm, 0.15);
/** A bite taken off something: it comes up to the mouth, is blown on, and pulled away from. `k`: how far up it is. */
const bite = (h: Hold, o: number) => { const tug = bump(0.4, 0.03, o), chew = swell(0.42, 0.46, 0.62, 0.7, o) * Math.sin(o * 95); h.nod += 0.12 * swell(0.2, 0.26, 0.36, 0.4, o) - 0.2 * tug + 0.035 * chew; h.lean += 0.08 * swell(0.16, 0.28, 0.36, 0.42, o); };

/** Meat (or dough) on a stick: held out over the flames and turned a half turn at a time, looked at, and when it's done tried with your teeth. */
const spit = (what: string): Act => ({
  into: 520, beat: 940, out: 1900, least: 1, most: 3, spot: [0, 0.42, -0.98], fire: true, low: 'squat',
  start: [{ at: 0.28, what: 'grab', say: 'sticks', k: 0.5 }, { at: 0.6, what: 'shift', k: 0.6 }], beats: [{ at: 0.36, what: 'reach', say: 'cloth', k: 0.4 }], end: [{ at: 0.41, what: 'pull', say: 'chew', k: 0.9 }, { at: 0.54, what: 'reach', say: 'chew', k: 0.7 }, { at: 0.68, what: 'reach', say: 'gulp', k: 0.6 }, { at: 0.8, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const o = c.over, stay = o ? 1 - ramp(0.62, 1, o) : c.go, look = swell(0.55, 0.72, 0.86, 1, c.u) * (o ? 0 : 1), up = swell(0.06, 0.26, 0.42, 0.52, o), b = away(c);
    down(h, 'squat', stay, HAUNCH); h.lean += 0.12 * look + 0.02 * c.vary(1) - 0.1 * up; h.nod += 0.05 * look - 0.1 * up; h.twist = 0.08 + 0.05 * look; h.turn = 0.05 * Math.sin(c.t * 1.1) - 0.06 * up; h.roll = 0.03 * c.vary(2); bite(h, o);
    // A knuckle at a time, and never quite over the same place.
    const turned = Math.PI * (c.n + ramp(0.22, 0.52, c.u)) + 0.5, at: V = between([0.17 + 0.015 * c.vary(3), 0.52 + 0.02 * look + 0.012 * c.vary(4), -0.44], [0.35, h.py + 0.53, h.pz - 0.36], up), dir = between([-0.2, 0.02 - 0.05 * look, -1], [-1, 0.02, 0.02], up);
    hand(h, 'R', stowed(h, at, b), v(between(dir, IN, b)), ramp(0, 0.14, c.t) * (1 - ramp(0.8, 0.98, o)), 0.12, 0.3 * up);
    if (got(c)) x.props.push({ what, hand: 'R', up: [Math.sin(turned), Math.cos(turned), 0], size: 0.3 + 0.7 * ramp(0.15, 0.24, c.t) });
    idle(h, c, swell(0.1, 0.4, 0.6, 1, c.u) * (o ? 0 : 1) * (0.7 + 0.3 * c.vary(5)));
  },
});
/** The pan over the flames, and what's to cook laid in it with the other hand: shaken by its handle so nothing sticks, two quick jerks at a time; a bannock's tossed at the last. And a bite straight out of it, if it's yours to eat hot. */
const fry = (what: string, toss: boolean, eat: boolean): Act => ({
  into: 560, beat: 860, out: eat ? 2000 : 1500, least: 1, most: 3, spot: [0, 0.4, -0.96], fire: true, low: 'squat',
  start: [{ at: 0.28, what: 'grab', say: 'pot', k: 0.7 }, { at: 0.55, what: 'shift', k: 0.6 }], beats: [{ at: 0.05, what: 'place', say: 'stir', k: 0.9, only: 'first' }, { at: 0.24, what: 'pull', say: 'stir', k: 0.6 }, { at: 0.44, what: 'pull', say: 'pot', k: 0.4, ...(toss && { not: 'last' as const }) }, ...(toss ? [{ at: 0.955, what: 'place', say: 'pot', k: 0.9, only: 'last' } as const] : [])],
    end: [...(eat ? [{ at: 0.41, what: 'reach', say: 'chew', k: 1 }, { at: 0.54, what: 'reach', say: 'chew', k: 0.8 }, { at: 0.66, what: 'reach', say: 'gulp', k: 0.6 }] as const : []), { at: 0.72, what: 'place', say: 'pot', k: 0.4 }, { at: 0.8, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const o = c.over, b = away(c), last = toss && c.n === c.of - 1 && !o, u = c.u, live = o ? 0 : 1, jerk = live * (last ? 0.5 * Math.sin(Math.PI * 4 * clamp((u - 0.04) / 0.28)) : Math.sin(Math.PI * 4 * clamp((u - 0.15) / 0.44)) * (0.85 + 0.2 * c.vary(1)));
    // Dipped and flicked up; the bannock goes over in the air, and the arm gives as it's caught.
    const dipped = last ? swell(0.32, 0.44, 0.46, 0.53, u) : 0, flick = last ? swell(0.46, 0.54, 0.57, 0.74, u) : 0, f = last ? clamp((u - 0.52) / 0.43) : toss && o ? 1 : 0, high = 0.76 * f * (1 - f), give = last ? bump(0.965, 0.03, u) : 0, look = swell(0.6, 0.72, 0.85, 1, u) * (last || o ? 0 : 1);
    down(h, 'squat', o ? 1 - ramp(0.62, 1, o) : c.go, CLOSE); const lay = o ? swell(0.02, 0.12, 0.17, 0.28, o) : swell(0.36, 0.54, 0.64, 0.86, c.t); h.twist = 0.05 + 0.05 * jerk - 0.16 * lay;
    h.lean += 0.03 * jerk + 0.09 * lay + 0.07 * look + 0.05 * dipped - 0.09 * flick + 0.03 * give; h.py -= 0.02 * give + 0.012 * dipped; h.nod += 0.04 * look - 0.45 * high; h.turn = -0.02; h.roll = -0.03 * jerk;
    const F: V = [0.14 + 0.01 * c.vary(3), 0.5 + 0.06 * flick - 0.03 * dipped - 0.03 * give + 0.02 * look + 0.07 * lay, -0.47 - 0.05 * jerk - 0.04 * dipped + 0.03 * flick + 0.09 * lay], tip = 0.09 * jerk - 0.3 * dipped + 0.42 * flick - 0.06 * give - 0.14 * look;
    const at = stowed(h, F, b), d = v(between([-0.24, Math.sin(tip) - 0.06, -Math.cos(tip)], IN, b)), up: V = between([0.02, 1, 0.06], [0.9, 0.3, 0.2], b), size = 0.3 + 0.7 * ramp(0.15, 0.24, c.t);
    hand(h, 'R', at, d, ramp(0, 0.14, c.t) * (1 - ramp(0.8, 0.98, o)), 0.05, 0.75 * lay); if (got(c)) x.props.push({ what: 'hearth-pan', at, dir: d, up, size });
    // What's in it slides a moment behind.
    const l = Math.hypot(...d), lag = live && !last ? 0.03 * Math.sin(Math.PI * 4 * clamp((u - 0.15) / 0.44) - 0.9) * swell(0.15, 0.21, 0.56, 0.66, u) : 0, mid = [0, 1, 2].map((i) => at[i] + d[i] / l * (PAN + lag - 0.035 * dipped)) as V, hop = 0.012 * Math.abs(jerk),
      over: V = [mid[0] - 0.05, mid[1] + 0.07, mid[2] + 0.06], turned = f * Math.PI, y = h.py + 0.49, z = h.pz - 0.46;
    // Out of a pouch on your left and into the pan; and out of it again, to your mouth or back into the pouch.
    const pouch: V = [-0.24, h.py + 0.04, h.pz + 0.06], knee: V = [-0.22, 0.56, -0.44], T = c.t, out = eat ? [0.12, 0.17, 0.33, 0.44, 0.6] : [0.12, 0.17, 0.4, 0.44, 0.6];
    const L: V = o ? v(path(o, [[0, ...knee], [out[0], ...over], [out[1], ...over], [out[2], ...(eat ? [-0.1, y - 0.05, z + 0.005] as const : pouch)], [out[3], ...(eat ? [-0.1, y - 0.05, z + 0.005] as const : pouch)], [out[4], -0.2, 0.6, -0.36]])) : v(path(T,
      [[0, -0.24, 0.8, -0.05], [0.16, ...pouch], [0.22, ...pouch], [0.4, -0.12, 0.62, -0.5], [0.56, ...over], [0.62, ...over], [0.86, ...knee]]));
    const thumb: V = o ? v(path(o, [[0, 0.9, 0, -0.35], [out[0], 0.85, -0.2, -0.5], [out[1], 0.85, -0.2, -0.5], [out[2], ...(eat ? [0.35, 0.4, 0.85] as const : [0.3, -0.7, 0.6] as const)], [out[3], ...(eat ? [0.35, 0.4, 0.85] as const : [0.3, -0.7, 0.6] as const)],
      [out[4], 0.9, 0.2, -0.35]])) : v(path(T, [[0, 0.3, -0.8, 0.2], [0.2, 0.3, -0.8, 0.2], [0.44, 0.85, -0.2, -0.5], [0.62, 0.85, -0.2, -0.5], [0.86, 0.9, 0, -0.35]]));
    hand(h, 'L', L, thumb, ramp(0, 0.12, T) * (1 - ramp(0.72, 0.95, o)), 0.25 + 0.5 * swell(0.54, 0.6, 0.66, 0.8, T) + 0.4 * swell(0.05, 0.1, 0.13, 0.17, o)); if (o && eat) bite(h, o);
    const has = o ? ramp(0.1, 0.16, o) : 1 - ramp(0.56, 0.66, T), arc = 0.05 * Math.sin(Math.PI * has), palm: V = [h.lx + 0.03, h.ly - 0.035, h.lz - 0.05], bed: V = [mid[0], mid[1] - 0.036 + hop + high, mid[2]], bit = eat && !!o;
    if (bit && has > 0 && o < 0.4) x.props.push(has < 1 ? { what: 'hearth-bit', at: v(between(bed, palm, has)), up: [0.2, 1, 0], dir: [0, 0, -1] } : { what: 'hearth-bit', hand: 'L', at: [0.035, -0.045, -0.035], size: 1 - 0.45 * ramp(0.36, 0.4, o) });
    if (T > 0.2 && (bit ? b < 0.75 : !(o > 0.42))) { const at_ = bit ? bed : v(between(bed, palm, has)); at_[1] += bit ? 0 : arc;
      x.props.push({ what, at: at_, dir: f > 0 ? [d[0] * Math.cos(turned), d[1] + Math.sin(turned) * l, d[2] * Math.cos(turned)] : between(d, [0, 0, -l], has), up: f > 0 ? [0, Math.cos(turned), Math.sin(turned)] : up,
      size: bit ? 1 - ramp(0.3, 0.7, b) : o ? 1 - 0.7 * ramp(0.28, 0.42, o) : 0.3 + 0.7 * ramp(0.2, 0.36, T) }); }
  },
});
/** No pot: the pan does for it, with snow dropped in a handful at a time from your other hand, or lake water kept moving. */
const panful = (snow: boolean, what = 'hearth-water'): Act => ({
  into: 520, beat: 980, out: 1300, least: 1, most: 3, spot: [0, 0.4, -0.96], fire: true, low: 'squat',
  start: [{ at: 0.28, what: 'grab', say: 'pot', k: 0.7 }, { at: 0.55, what: 'shift', k: 0.6 }], beats: snow ? [{ at: 0.14, what: 'dig', say: 'scoop', k: 0.7 }, { at: 0.7, what: 'place', say: 'slosh', k: 0.4 }] : [{ at: 0.3, what: 'push', say: what === 'hearth-fat' ? 'stir' : 'slosh', k: 0.4 }], end: [{ at: 0.6, what: 'place', say: 'pot', k: 0.4 }, { at: 0.75, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const o = c.over, stay = o ? 1 - ramp(0.62, 1, o) : c.go, b = away(c), u = o ? 0 : c.u, dug = snow ? swell(0, 0.14, 0.2, 0.42, u) : 0, over = snow ? swell(0.3, 0.54, 0.62, 0.86, u) : 0, a = u * Math.PI * 2, sw = snow ? 0 : 1;
    down(h, 'squat', stay, CLOSE); h.lean += 0.52 * dug + 0.1 * over + 0.04 * sw * Math.sin(a); h.py -= 0.1 * dug; h.px = -0.05 * dug; h.twist = 0.05 + 0.32 * dug - 0.16 * over; h.roll = 0.24 * dug; h.turn = 0.2 * dug + 0.1 * over; h.nod += 0.04 * over;
    const at = stowed(h, [0.15 + 0.012 * sw * Math.cos(a), 0.5 - 0.012 * over, -0.47 + 0.012 * sw * Math.sin(a)], b), d = v(between([-0.28, -0.03 + 0.03 * sw * Math.sin(a), -1], IN, b)), up: V = between([0.05 * sw * Math.cos(a), 1, 0.04], [0.9, 0.3, 0.2], b),
      size = 0.3 + 0.7 * ramp(0.15, 0.24, c.t), l = Math.hypot(...d);
    hand(h, 'R', at, d, ramp(0, 0.14, c.t) * (1 - ramp(0.8, 0.98, o)), 0.05);
    if (got(c)) { x.props.push({ what: 'hearth-pan', at, dir: d, up, size }); if (b < 0.5) x.props.push({ what, at: [at[0] + d[0] / l * PAN, at[1] + d[1] / l * PAN - 0.032, at[2] + d[2] / l * PAN], up, dir: [0, 0, -1], size: 1 - ramp(0.05, 0.4, b) }); }
    if (!snow) { idle(h, c, 0.6); return; }
    const p = path(u, [[0, -0.24, 0.5, -0.42], [0.18, -0.32, 0.08, -0.38], [0.22, -0.31, 0.09, -0.38], [0.54, 0.02, 0.62, -0.66], [0.64, 0.02, 0.62, -0.66], [1, -0.24, 0.5, -0.42]]);
    hand(h, 'L', v(p), v(path(u, [[0, 0.9, 0, -0.35], [0.15, 0.7, -0.2, -0.7], [0.32, -0.5, 0.2, -0.8], [0.5, 0.2, 0.3, -0.9], [0.62, 0.9, -0.1, -0.4], [1, 0.9, 0, -0.35]])), ramp(0.1, 0.4, c.t) * (1 - ramp(0.6, 0.95, o)), 0.3 + 0.5 * bump(0.63, 0.06, u), 0.1);
    if (!o && u > 0.15 && u < 0.76) x.props.push(u < 0.62 ? { what: 'hearth-snow', hand: 'L', at: [0.035, -0.03, 0], size: ramp(0.13, 0.2, u) } : { what: 'hearth-snow', at: [0.05, mix(0.58, 0.47, ramp(0.62, 0.72, u) ** 1.5), -0.69], size: 1 - 0.75 * ramp(0.68, 0.76, u) });
  },
});

// ---- At the pot

/** The pot stands by the stones to the right of the fire. From here it's straight before you on the ground, and the fire's off your left knee: indoors by the lie of the hearth (room.ts), out of doors by where you're stood for it. */
const FIRE = [-0.64, 0.2, -0.7] as const, POT = [0.02, 0.17, -0.89] as const;
/** Up on both knees and bent over it. */
const OVER = { py: 0.49, pz: -0.02, fzL: 0.36, fzR: 0.38, uL: -0.8, uR: -0.8, lean: 0.86, nod: 0.5 } as const;
/** A stick stood in the pot: where its foot is, and about where the hand has the other end. */
const stir = (h: Hold, x: Hands, foot: V, grip: V) => { const d = [0, 1, 2].map((i) => foot[i] - grip[i]) as V, l = Math.hypot(...d); h.gR = 1; tool(h, x, 'stick', [0, 1, 2].map((i) => foot[i] - d[i] / l * 0.46) as V, d, [0, 0, -1], [NaN, 0]); };
/** The other hand: braced on your thigh, or on the rim when you lean over that far (`k`), to hold the pot still. */
const steady = (h: Hold, c: Clock, k = 0) => hand(h, 'L', between([-0.19, 0.36, -0.29], [POT[0] - 0.12, POT[1] + 0.06, POT[2] + 0.06], k), v(between([0.9, 0.15, -0.3], [0.75, 0.1, -0.65], k)), ramp(0.15, 0.45, c.t) * (1 - ramp(0.55, 0.9, c.over)), 0.5);

/** The front of your mouth, as you hold yourself up on your knees. */
const mouth = (h: Hold): V => [0, h.py + 0.475, h.pz - 0.41];

/** Snow for water: a handful from beside you, pressed down into the pot, and another. */
const melt: Act = {
  into: 500, beat: 940, out: 1200, least: 1, most: 3, spot: FIRE, fire: true, low: 'knees',
  start: [{ at: 0.4, what: 'shift', k: 0.7 }], beats: [{ at: 0.15, what: 'dig', say: 'scoop', k: 0.8 }, { at: 0.64, what: 'place', say: 'crust', k: 0.4 }], end: [{ at: 0.6, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, dug = swell(0, 0.16, 0.2, 0.46, u), in_ = swell(0.3, 0.56, 0.68, 0.94, u), press = bump(0.66, 0.05, u);
    kneel(h, o ? 1 - ramp(0.4, 1, o) : c.go, OVER); h.lean += 0.34 * dug + (0.3 + 0.05 * press) * in_; h.twist = -0.3 * dug + 0.16 * in_; h.roll = -0.16 * dug + 0.04 * in_; h.turn = -0.25 * dug - 0.08 * in_; h.nod -= 0.1 * in_; h.pz -= 0.04 * in_; h.px = 0.02 * dug;
    const peer = swell(0.05, 0.2, 0.32, 0.48, o); h.lean += 0.2 * peer;
    hand(h, 'R', v(path(u, [[0, 0.26, 0.38, -0.5], [0.16, 0.4, 0.05, -0.34 - 0.04 * c.vary(1)], [0.21, 0.38, 0.07, -0.38], [0.36, 0.3, 0.34, -0.56], [0.56, 0.05, 0.33, -0.83], [0.66, 0.04, 0.25, -0.86], [0.74, 0.06, 0.32, -0.82], [1, 0.26, 0.38, -0.5]])),
      v(path(u, [[0, -0.9, 0.1, -0.3], [0.16, -0.7, -0.3, -0.7], [0.3, 0.2, 0.3, -0.9], [0.5, -0.1, 0.4, -0.9], [0.62, -0.85, 0, -0.5], [1, -0.9, 0.1, -0.3]])), ramp(0, 0.16, c.t) * (1 - ramp(0.6, 0.95, o)), 0.35 + 0.45 * swell(0.6, 0.66, 0.8, 1, u));
    if (!o && u > 0.16 && u < 0.78) x.props.push(u < 0.63 ? { what: 'hearth-snow', hand: 'R', at: [-0.035, -0.03, 0], size: 1.15 * ramp(0.14, 0.22, u) } : { what: 'hearth-snow', at: [0.03, mix(0.22, 0.14, ramp(0.63, 0.72, u)), -0.88], size: 1.15 - 0.6 * ramp(0.7, 0.78, u) });
    steady(h, c, 0.95 * in_);
  },
};
/** Stirred with a stick, slowly, all the way round the bottom of it; `skim`: and what comes to the top lifted off and flicked in the fire. */
const stirred = (skim: boolean): Act => ({
  into: 600, beat: skim ? 1300 : 1040, out: 1300, least: 1, most: 2, spot: FIRE, fire: true, low: 'knees',
  start: [{ at: 0.3, what: 'grab', say: 'sticks', k: 0.4 }, { at: 0.45, what: 'shift', k: 0.7 }], beats: skim ? [{ at: 0.1, what: 'push', say: 'stir', k: 0.8 }, { at: 0.8, what: 'swing', say: 'drip', k: 0.7 }] : [{ at: 0.1, what: 'push', say: 'stir', k: 0.8 }, { at: 0.55, what: 'push', say: 'stir', k: 0.6 }],
    end: [{ at: 0.1, what: 'strike', say: 'pot', k: 0.6 }, { at: 0.23, what: 'strike', say: 'pot', k: 0.4 }, { at: 0.7, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const o = c.over, u = c.u, a = Math.PI * 2 * (skim ? clamp(u / 0.62) : u) + 0.4, ca = Math.cos(a), sa = Math.sin(a), wide = 0.055 * (1 + 0.12 * c.vary(1)), look = 0.5 - 0.5 * Math.cos(Math.PI * 2 * u), off = skim ? swell(0.6, 0.72, 0.84, 1, u) : 0, fling = skim ? bump(0.8, 0.05, u) : 0;
    kneel(h, o ? 1 - ramp(0.4, 1, o) : c.go, OVER); h.lean += 0.06 + 0.05 * sa + 0.12 * look * (o ? 0 : 1); h.twist = 0.06 * ca + 0.02 + 0.2 * off; h.roll = -0.03 * ca; h.turn = 0.3 * off; h.pz -= 0.02 * sa;
    // Into the pot over its rim, round, and out again to knock the drops off on the edge of it.
    const enter = o ? 1 : ramp(0.34, 0.6, c.t), knock = bump(0.1, 0.022, o) + bump(0.23, 0.022, o), up = ramp(0.02, 0.07, o), gone = ramp(0.5, 0.92, o);
    let foot: V = [POT[0] + wide * ca, 0.045, POT[2] + wide * 0.8 * sa], grip: V = [0.15 + 0.022 * ca, 0.46 + 0.012 * sa, -0.6 + 0.02 * sa];
    if (skim) { foot = v([foot[0] - 0.34 * off * mix(0.35, 1, ramp(0.66, 0.78, u)) * ramp(0.6, 0.78, u), foot[1] + 0.2 * swell(0.6, 0.7, 0.86, 1, u), foot[2] + 0.02 * off]); grip = [grip[0] - 0.1 * off, grip[1] + 0.05 * off - 0.02 * fling, grip[2] - 0.03 * off]; }
    foot = between(foot, [POT[0] + 0.06, 0.215 - 0.03 * knock, POT[2] + 0.02], up); grip = between(grip, [0.17, 0.5, -0.5], up);
    foot = between([0.34, 0.42, -0.5], foot, enter); foot[1] += 0.16 * Math.sin(Math.PI * enter); grip = between([0.29, 0.5, -0.06], grip, ramp(0.3, 0.5, c.t));
    foot = between(foot, [0.2, 0.36, -0.42], gone); grip = between(grip, [0.24, 0.8, -0.2], gone); stir(h, x, foot, grip);
    steady(h, c);
  },
});
/** Needles for tea: a tip of spruce in one hand, stripped with the other into the pot, one pull and then another; and your face in the steam. */
const tea: Act = {
  into: 500, beat: 620, out: 1500, least: 2, most: 3, spot: FIRE, fire: true, low: 'knees',
  start: [{ at: 0.3, what: 'grab', say: 'rummage', k: 0.3 }, { at: 0.45, what: 'shift', k: 0.7 }], beats: [{ at: 0.3, what: 'pull', say: 'leaf', k: 1 }], end: [{ at: 0.1, what: 'reach', say: 'twig', k: 0.5 }, { at: 0.7, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, strip = ramp(0.2, 0.52, u), pull = swell(0.18, 0.4, 0.5, 0.8, u), sniff = swell(0.16, 0.32, 0.5, 0.62, o), toss = swell(0, 0.1, 0.14, 0.3, o);
    kneel(h, o ? 1 - ramp(0.56, 1, o) : c.go, OVER); h.lean += 0.2 + 0.05 * pull + 0.1 * sniff - 0.2 * ramp(0.56, 0.9, o); h.twist = -0.1 * pull + 0.05 + 0.22 * toss; h.roll = -0.04 * pull; h.nod += 0.06 * sniff; h.turn = 0.25 * toss; h.pz -= 0.03 * sniff;
    // The sprig over the middle of the pot, its tip to the right.
    const hold: V = [-0.13 - 0.02 * pull + 0.01 * c.vary(1), 0.4 + 0.012 * pull, -0.8], L = o ? v(path(o, [[0, ...hold], [0.12, -0.32, 0.44, -0.66], [0.3, -0.24, 0.42, -0.56]])) : between([-0.2, 0.7, -0.1], hold, ramp(0.16, 0.48, c.t));
    hand(h, 'L', L, v(between([0.95, 0.12 - 0.15 * pull, -0.3], [0.1, -0.6, 0.7], o ? 0 : 1 - ramp(0.1, 0.36, c.t))), ramp(0, 0.14, c.t) * (1 - ramp(0.6, 0.95, o)), o ? 0.7 * ramp(0.1, 0.14, o) : 0.05);
    if (c.t > 0.14 && o < 0.13) x.props.push({ what: 'hearth-sprig', hand: 'L', at: [0, 0, -0.01], up: [0, 1, 0], size: 0.35 + 0.65 * ramp(0.14, 0.26, c.t) });
    const R = path(u, [[0, 0.13, 0.35, -0.72], [0.2, -0.05, 0.415, -0.81], [0.52, 0.17, 0.4, -0.8], [0.66, 0.08, 0.31, -0.84], [0.78, 0.07, 0.31, -0.84], [1, 0.13, 0.35, -0.72]]), wave = [0.05 + 0.03 * Math.sin(o * 40), 0.42, -0.72];
    hand(h, 'R', between(R, wave, sniff * 0.8), v(path(u, [[0, -0.8, 0.2, -0.5], [0.2, -0.85, 0.3, 0.2], [0.52, -0.7, 0.4, 0.1], [0.7, -0.85, -0.1, -0.4], [1, -0.8, 0.2, -0.5]])), ramp(0.1, 0.4, c.t) * (1 - ramp(0.62, 0.95, o)), 0.15 + 0.6 * swell(0.64, 0.72, 0.84, 1, u));
    if (!o && strip > 0.4 && u < 0.9) { const f = ramp(0.68, 0.86, u); x.props.push({ what: 'hearth-needles', at: between([h.rx - 0.01, h.ry - 0.035, h.rz - 0.01], [POT[0] + 0.02, 0.14, POT[2]], f), size: 1.5 * ramp(0.3, 0.5, u) * (1 - 0.5 * ramp(0.7, 1, f)) }); }
  },
};
/** A fish broth: flour let fall between finger and thumb a pinch at a time, so that it doesn't lump; stirred in, and tasted off the end of the stick. */
const broth: Act = {
  into: 500, beat: 640, out: 2600, least: 2, most: 3, spot: FIRE, fire: true, low: 'knees',
  start: [{ at: 0.3, what: 'grab', say: 'rummage', k: 0.4 }, { at: 0.45, what: 'shift', k: 0.7 }], beats: [{ at: 0.12, what: 'grab', say: 'paper', k: 0.4 }, { at: 0.44, what: 'push', say: 'rubhands', k: 0.3 }], end: [{ at: 0.24, what: 'push', say: 'stir', k: 0.8 }, { at: 0.34, what: 'push', say: 'stir', k: 0.7 }, { at: 0.42, what: 'strike', say: 'pot', k: 0.4 }, { at: 0.61, what: 'reach', say: 'gulp', k: 1 }, { at: 0.85, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, over = swell(0.12, 0.4, 0.78, 1, u), rub = swell(0.38, 0.46, 0.72, 0.8, u) * Math.sin(u * 60), sip = swell(0.44, 0.56, 0.64, 0.74, o);
    kneel(h, o ? 1 - ramp(0.68, 1, o) : c.go, OVER); h.lean += 0.16 * over + 0.05 * swell(0.17, 0.25, 0.4, 0.46, o) - 0.2 * sip; h.twist = 0.08 * over - 0.06; h.nod += 0.02 * rub - 0.12 * sip + 0.1 * bump(0.61, 0.03, o); h.pz -= 0.03 * over;
    // The pouch by your chest in the left hand.
    const L = between([-0.2, h.py + 0.3, -0.06], [-0.12, 0.43, -0.6], ramp(0.12, 0.42, c.t)), put = ramp(0.02, 0.14, o); hand(h, 'L', between(L, [-0.21, h.py + 0.28, h.pz - 0.12], put), v(between([0.85, 0.25, -0.45], [0.4, 0.2, -0.8], put)), ramp(0, 0.14, c.t) * (1 - ramp(0.15, 0.3, o)), 0.1);
    if (c.t > 0.13 && o < 0.15) x.props.push({ what: 'hearth-pouch', at: [h.lx + 0.02, h.ly - 0.01, h.lz - 0.02], size: (0.35 + 0.65 * ramp(0.13, 0.24, c.t)) * (1 - 0.6 * ramp(0.1, 0.15, o)) });
    hand(h, 'R', v(path(u, [[0, -0.02, 0.46, -0.6], [0.14, -0.06, 0.42, -0.61], [0.4, 0.05, 0.4, -0.83], [0.78, 0.03, 0.39, -0.85], [1, -0.02, 0.46, -0.6]])), v([-0.75, -0.25 + 0.12 * rub, -0.55 + 0.1 * rub]), ramp(0.1, 0.36, c.t) * (1 - ramp(0, 0.08, o)), 0.35 + 0.12 * rub);
    if (!o) for (const s of [0.42, 0.6]) { const q = (u - s) / 0.3; if (q > 0 && q < 1) x.props.push({ what: 'hearth-flour', at: [0.04 + (s - 0.5) * 0.1, mix(0.35, 0.15, q * q), -0.85], size: 1.4 * ramp(0, 0.15, q) * (1 - 0.7 * ramp(0.85, 1, q)) }); }
    if (o > 0.09) {
      // Drawn round, tapped on the rim, the end of it brought up to be tried; and laid down along your side again before you get up.
      const enter = ramp(0.14, 0.23, o), a = o * 34, up = ramp(0.43, 0.56, o), gone = ramp(0.64, 0.8, o), on = swell(0.36, 0.4, 0.42, 0.46, o), m = mouth(h); let foot: V = [POT[0] + 0.05 * Math.cos(a), 0.05, POT[2] + 0.04 * Math.sin(a)], grip: V = [0.15 + 0.02 * Math.cos(a), 0.46, -0.6 + 0.02 * Math.sin(a)];
      foot = between([0.34, 0.42, -0.5], foot, enter); foot[1] += 0.16 * Math.sin(Math.PI * enter); grip = between([0.29, 0.5, -0.06], grip, ramp(0.12, 0.21, o)); foot = between(foot, [POT[0] + 0.06, 0.215 - 0.03 * bump(0.42, 0.015, o), POT[2] + 0.02], on);
      foot = between(foot, m, up); foot[1] += 0.06 * Math.sin(Math.PI * up); foot[2] -= 0.16 * Math.sin(Math.PI * up); grip = between(grip, [0.33, m[1] - 0.12, m[2] - 0.22], up); foot = between(foot, [0.26, h.py - 0.36, h.pz - 0.42], gone); foot[2] -= 0.2 * Math.sin(Math.PI * gone);
      grip = between(grip, [0.27, h.py - 0.02, h.pz - 0.16], gone); stir(h, x, foot, grip);
    }
  },
};

// ---- The rack and the frame

/** Strips hung to smoke: out of the bunch in your left hand, one after another, over the rack's top pole, each drawn straight; and the smoke fanned up through them. */
const smoke: Act = {
  into: 460, beat: 720, out: 700, least: 4, most: 4, spot: [0, 1.36, -0.53],
  start: [{ at: 0.35, what: 'grab', say: 'rummage', k: 0.6 }], beats: [{ at: 0.17, what: 'pull', say: 'cloth', k: 0.6, not: 'last' }, { at: 0.58, what: 'place', say: 'flop', k: 0.3, not: 'last' }, { at: 0.75, what: 'push', say: 'cloth', k: 0.4, not: 'last' }, { at: 0.35, what: 'swing', say: 'swish', k: 0.4, only: 'last' }, { at: 0.8, what: 'swing', say: 'swish', k: 0.4, only: 'last' }],
  pose(h, c, x) {
    // From your right to your left along the pole, as far apart as the rack has them (camp.ts); the last stroke's the flat of a hand, there and back.
    const o = c.over, last = c.n === c.of - 1 || o > 0, u = o ? 1 : c.u, T = c.t, go = o ? 1 - ramp(0.1, 1, o) : ramp(0, 0.4, T), place = (n: number) => 0.35 - 0.235 * n, X = place(c.n), up = last ? 0 : swell(0.2, 0.5, 0.78, 1, u),
      fan = last ? ramp(0, 0.24, u) * go : 0, wave = Math.sin((u - 0.12) * 13.5);
    h.px = 0.32 * X * up + 0.04 * go * (1 - up) * (1 - fan); h.pz = -0.05 * up - 0.03 * fan; h.lean = 0.04 + 0.05 * up * go + 0.22 * fan + 0.03 * wave * fan; h.twist = (0.16 - 0.5 * X) * up * go - 0.12 * (1 - up) * go * (1 - fan) + 0.14 * wave * fan;
    h.turn = -0.5 * X * up + 0.12 * (1 - up) * go * (1 - fan); h.nod = 0.12 * up + 0.4 * (1 - up) * go * (1 - 0.8 * fan); h.proll = -0.05 * X * up; h.fpR = 0.25 * up * clamp(-X * 3); h.fpL = 0.2 * up * clamp(X * 3);
    for (let n = 0; n <= Math.min(c.n, c.of - 2) && !o; n++) { const k = c.n - n + u - 0.6; if (k > 0) x.props.push({ what: 'hearth-strip', at: [place(n), 1.36, -0.53],
      up: [0.02 * Math.sin(n * 3) + 0.03 * wave * fan, 1, 0.16 * Math.exp(-k * 3) * Math.sin(k * 14) - 0.05 * fan * (1 + wave)], dir: [0.1 * Math.sin(n * 4), 0, -1] }); }
    // The bunch, fetched out of the bag behind you; thinner by one each time.
    const left = c.of - 1 - c.n - (u > 0.16 ? 1 : 0), L = between([-0.24, 0.93, 0.16], [-0.2 + 0.25 * h.px, 1.13 + 0.03 * up, -0.31 - 0.04 * up], ramp(0.16, 0.42, T));
    hand(h, 'L', last ? between(L, [-0.23, 0.98, -0.14], ramp(0, 0.3, u)) : L, v(between([0.4, -0.6, 0.7], [0.9, 0.1, -0.35], ramp(0.16, 0.42, T))), ramp(0, 0.14, T) * (last ? 1 - 0.65 * ramp(0, 0.4, u) : 1) * go, 0.1 + 0.3 * fan);
    // Pinched off it, over the pole, let down on it, and stroked straight.
    const R = last ? between([0.02, 1.13, -0.36], [0.1 + 0.19 * wave, 1.06 - 0.05 * wave * wave, -0.43], fan || 1 - go) : v(path(u,
      [[0, 0.02, 1.13, -0.36], [0.09, -0.15, 1.13, -0.33], [0.17, -0.15, 1.13, -0.33], [0.46, X, 1.46, -0.47], [0.6, X, 1.4, -0.51], [0.68, X, 1.38, -0.49], [0.84, X, 1.14, -0.48], [1, 0.02, 1.13, -0.36]]));
    hand(h, 'R', between([0.2, 0.95, -0.15], R, ramp(0.05, 0.4, T)), v(last ? between([-0.8, 0.2, -0.5], [-0.35, 0.9, 0.2], fan) : path(u, [[0, -0.8, 0.2, -0.5], [0.16, -0.8, 0.2, -0.5], [0.45, -0.95, 0.1, -0.15], [1, -0.8, 0.2, -0.5]])), go,
      last ? 0.15 + 0.8 * fan : 0.15 + 0.55 * swell(0.6, 0.68, 0.84, 1, u), 0.15 * up);
    if (!last && u > 0.16 && u <= 0.6) { const to = ramp(0.5, 0.6, u); x.props.push({ what: 'hearth-strip', at: between([h.rx, h.ry - 0.035, h.rz - 0.01], [X, 1.36, -0.53], to), up: [0.5 * Math.sin(u * 11) * (1 - u) * (1 - to), 1, 0.35 * swell(0.2, 0.35, 0.45, 0.6, u)], dir: between([0, 0, -1], [0.1 * Math.sin(c.n * 4), 0, -1], to) }); }
    if (T > 0.15 && left > 0) x.props.push({ what: left > 1 ? 'hearth-strips' : 'hearth-strip', at: [h.lx + 0.02, h.ly - 0.035, h.lz - 0.01], up: [0.05 * Math.sin(T * 7), 1, 0.06 * Math.sin(T * 5)], dir: [0.3, 0, -1], size: 0.4 + 0.6 * ramp(0.15, 0.28, T) });
  },
};
/** A hide worked soft as it smokes: both fists down it with your weight behind them, one and then the other; and then taken by its edges and leaned back on. */
const cure: Act = {
  into: 480, beat: 940, out: 1100, least: 2, most: 3, spot: [0, 1.05, -0.5],
  start: [{ at: 0.6, what: 'reach', k: 0.3 }], beats: [{ at: 0.1, what: 'push', say: 'rubhands', k: 1 }, { at: 0.34, what: 'push', say: 'rubhands', k: 0.8 }, { at: 0.7, what: 'pull', say: 'curtain', k: 0.4 }], end: [{ at: 0.2, what: 'reach', say: 'rubhands', k: 0.4 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 0 : c.u, go = o ? 1 - ramp(0.5, 1, o) : ramp(0, 0.9, c.go), rub = o ? 0 : swell(0, 0.06, 0.5, 0.62, u) * ramp(0.9, 1, c.go), haul = swell(0.56, 0.72, 0.8, 0.97, u) * (o ? 0 : 1), a = u / 0.54 * Math.PI * 2, s = Math.sin(a) * rub,
      press = Math.abs(Math.cos(a)) * rub, feel = o ? swell(0.04, 0.18, 0.4, 0.52, o) : 0;
    h.fxL = -0.17; h.fzL = -0.12 * go; h.fxR = 0.18; h.fzR = 0.16 * go; h.fpR = 0.32 * go * (1 - haul); h.kL = 0.2; h.pz = (-0.05 - 0.03 * press + 0.15 * haul) * go; h.py -= (0.035 + 0.05 * Math.abs(s) + 0.05 * haul) * go;
    h.lean = 0.03 + (0.34 + 0.06 * press - 0.42 * haul) * go; h.twist = 0.26 * s + 0.05 * go * c.vary(1) * (1 - haul); h.roll = 0.09 * s; h.nod = (0.2 + 0.12 * Math.abs(s) - 0.1 * haul) * go; h.turn = -0.12 * s + 0.12 * feel; h.ppitch = 0.05 * haul;
    // It leans back from you a little: further off the higher up.
    const on = (X: number, y: number, off = 0.045): V => [X, y, -0.5 - (y - 1.05) * 0.2 + off + 0.03 * press], wide = 0.31 + 0.02 * c.vary(2), grab = ramp(0.54, 0.66, u) * (1 - ramp(0.92, 1, u)) * (o ? 0 : 1);
    for (const [q, S] of [[-1, 'L'], [1, 'R']] as const) {
      const y = 1.14 + 0.24 * s * q + 0.03 * c.vary(q + 4), at = between(on(q * (0.15 + 0.03 * s * q), y), [q * wide, 1.2, -0.5 + 0.03 + 0.03 * haul], grab);
      hand(h, S, q > 0 && o ? between(at, on(0.2 - 0.3 * ramp(0.12, 0.42, o), 1.18, 0.03), ramp(0, 0.12, o)) : at, v(between([-q, 0.12, 0.05], [-q * 0.25, 0.95, 0.2], grab)), go * ramp(0, 0.75, c.go), 0.1 + 0.25 * (1 - rub) * (1 - grab) + (q > 0 && o ? 0.6 * ramp(0, 0.14, o) : 0), 0.35 * rub);
    }
  },
};
/** Boots and mittens that were hung too near: taken off their pole by the laces, shaken out, and swung away from the heat to hang there. */
const back: Act = {
  into: 340, beat: 1240, out: 520, least: 1, most: 1, spot: [-0.24, 0.7, -0.5],
  start: [{ at: 0.9, what: 'grab', say: 'cloth', k: 0.8 }], beats: [{ at: 0.33, what: 'swing', say: 'curtain', k: 0.35 }, { at: 0.48, what: 'swing', say: 'cloth', k: 1 }, { at: 0.93, what: 'place', say: 'cloth', k: 0.8 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, bent = o ? 1 - ramp(0.1, 0.9, o) : c.go * (1 - 0.72 * swell(0.06, 0.26, 0.56, 0.86, u)), over = ramp(0.52, 0.86, u), shake = swell(0.26, 0.34, 0.54, 0.62, u) * Math.sin((u - 0.3) * 52);
    down(h, 'stoop', bent, { py: 0.87, pz: 0.08, lean: 0.94, nod: 0.26 }); const turn = mix(0.42, -0.42, over) * (o ? 1 - ramp(0.1, 0.9, o) : ramp(0, 0.8, c.go)); h.twist = turn * 0.9; h.turn = turn * 0.4; h.px = -turn * 0.12; h.pyaw = turn * 0.35; h.fxR += 0.07 * over * (1 - o);
    h.fyR = 0.06 * swell(0.5, 0.6, 0.66, 0.76, u); h.fzR = -0.06 * over * (1 - o); h.fyL = 0.05 * swell(0.66, 0.74, 0.8, 0.88, u); h.lean += 0.05 * shake;
    for (const [q, S, d] of [[-1, 'L', 0.02], [1, 'R', 0]] as const) {
      const p = path(clamp(u - d), [[0, -0.24 + q * 0.15, 0.75, -0.5], [0.05, -0.24 + q * 0.15, 0.75, -0.5], [0.28, -0.08 + q * 0.16, 1.12, -0.46], [0.54, -0.04 + q * 0.16, 1.1, -0.46], [0.82, 0.26 + q * 0.16, 0.88, -0.46], [0.93, 0.28 + q * 0.15, 0.76, -0.48],
        [1, 0.28 + q * 0.15, 0.76, -0.48]]); p[1] += 0.045 * shake * (q > 0 ? 1 : 0.8);
      hand(h, S, v(p), [-q * 0.9, 0.05, -0.4], (o ? 1 - ramp(0.05, 0.6, o) : ramp(0, 0.85, c.go)), 0.5 * (1 - ramp(0.9, 1, c.go)) + 0.5 * ramp(0, 0.06, o));
      // They hang from the fist and swing after it.
      if (!o && u > 0.045) { const sway = 0.3 * swell(0.05, 0.2, 0.24, 0.34, u) + 0.5 * swell(0.56, 0.68, 0.76, 0.96, u), f = 0.22 * swell(0.26, 0.36, 0.54, 0.64, u) * Math.sin((u - 0.33) * 52);
        x.props.push({ what: 'hearth-boot', at: [p[0], p[1] - 0.03, p[2]], up: [sway * (u < 0.4 ? 0.6 : 1), 1, f], dir: [q * 0.35, 0, -1] }); if (q > 0) x.props.push({ what: 'hearth-mitts', at: [p[0] - 0.06, p[1] - 0.025, p[2] - 0.05], up: [sway * 1.2, 1, 1.5 * f], dir: [0.5, 0, -1] }); }
    }
  },
};

// ---- Lights lit and put out

/** The fat lamp: a burning twig brought to it behind your hand, held to the wick till it takes, and shaken out. */
const lamp: Act = {
  into: 520, beat: 940, out: 1000, least: 1, most: 1, spot: [0, 0.36, -0.58], low: 'squat',
  start: [{ at: 0.3, what: 'shift', k: 0.5 }, { at: 0.5, what: 'grab', say: 'match', k: 0.6 }], beats: [{ at: 0.34, what: 'reach', say: 'cloth', k: 0.3 }], end: [{ at: 0.1, what: 'swing', say: 'swish', k: 0.6 }, { at: 0.5, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, T = c.t, near = swell(0.05, 0.4, 0.86, 1, u), out_ = o ? swell(0.06, 0.12, 0.22, 0.3, o) * Math.sin(o * 95) : 0;
    down(h, 'squat', o ? 1 - ramp(0.42, 1, o) : c.go, { lean: 0.6, nod: 0.36 }); h.lean += 0.17 * near; h.nod += 0.06 * near; h.twist = 0.06 * near + 0.06 * out_; h.turn = 0.04 * near; h.roll = 0.03 * c.vary(1);
    // Lit at what's still burning, low on your right; up behind the hand, down to the wick, and off.
    const lit = path(T, [[0, 0.3, 0.75, -0.2], [0.24, 0.36, 0.6, -0.3], [0.5, 0.13, 0.56, -0.45], [0.58, 0.12, 0.55, -0.46], [0.86, 0.13, 0.44, -0.52], [1.28, 0.125, 0.435, -0.52], [1.46, 0.17, 0.54, -0.44]]), R: V = [lit[0] + 0.07 * out_, lit[1] + 0.05 * Math.abs(out_), lit[2]],
      point: V = [-0.62, -0.42 + 0.35 * (1 - ramp(0.5, 0.86, T)) + 0.4 * ramp(1.28, 1.46, T), -0.34];
    hand(h, 'R', between(R, [0.2, 0.62, -0.28], ramp(0.3, 0.6, o)), point, ramp(0, 0.18, T) * (1 - ramp(0.6, 0.95, o)), 0.2);
    const burn = (1 - ramp(0.1, 0.2, o)) * ramp(0.24, 0.34, T), l = Math.hypot(...point), end = [0, 1, 2].map((i) => R[i] + point[i] / l * 0.175) as V;
    if (T > 0.22 && o < 0.62) x.props.push({ what: 'hearth-match', hand: 'R', at: [0, 0, 0], size: 1 - ramp(0.5, 0.62, o) }); if (burn > 0.02) x.props.push({ what: 'hearth-flame', at: end, up: [0.12 * Math.sin(T * 9) - (h.rx - 0.12), 1, 0.1 * Math.sin(T * 13)], dir: [0, 0, -1],
      size: burn * (0.92 + 0.12 * Math.sin(T * 31)) });
    // The other hand round it, between the flame and you; and then only open to the light of it.
    const L = path(T, [[0, -0.2, 0.7, -0.2], [0.44, -0.08, 0.53, -0.4], [0.58, -0.085, 0.52, -0.42], [0.86, -0.11, 0.43, -0.5], [1.46, -0.12, 0.44, -0.5]]);
    hand(h, 'L', between(L, [-0.2, 0.55, -0.42], ramp(0.1, 0.4, o)), v(between([0.35, 0.8, -0.4], [0.9, 0.2, -0.3], ramp(0.1, 0.4, o))), ramp(0.05, 0.36, T) * (1 - ramp(0.5, 0.9, o)), 0.62);
  },
};
/** A fire done with: earth and snow kicked over it off the side of your boot, once and again; stamped on; and the back of a hand held down to it, for any heat. */
const putout: Act = {
  into: 260, beat: 680, out: 2300, least: 2, most: 3, spot: [0, 0.1, -1.04], flies: 'dirt',
  start: [{ at: 0.5, what: 'shift', k: 0.4 }], beats: [{ at: 0.38, what: 'dig', say: 'dig', k: 1 }, { at: 0.62, what: 'strike', say: 'scoop', k: 0.9 }], end: [{ at: 0.115, what: 'place', say: 'crust', k: 1 }, { at: 0.235, what: 'place', say: 'crust', k: 0.9 }, { at: 0.38, what: 'shift', k: 0.5 }, { at: 0.86, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, swing = 1 + 0.08 * c.vary(1), side = 0.05 * c.vary(2), go = o ? 1 - ramp(0.8, 1, o) : c.go;
    if (o) {
      // Two stamps, on what's left at the edge of it; then down, the glove's back to the ash, and up.
      const lift = swell(0, 0.055, 0.075, 0.115, o) + swell(0.13, 0.175, 0.195, 0.235, o), hit = bump(0.12, 0.022, o) + bump(0.24, 0.022, o), low = swell(0.27, 0.45, 0.72, 0.96, o), feel = swell(0.4, 0.5, 0.66, 0.74, o);
      down(h, 'squat', low, { py: 0.5, lean: 1.16, nod: 0.2, fzL: -0.06 }); const from = 1 - ramp(0, 0.09, o); h.fxL += 0.015 * from; h.fzL -= 0.045 * from; h.faL += 0.13 * from; h.fxR += 0.015 * from; h.fzR += 0.025 * from; h.kR += 0.08 * from; h.py -= 0.03 * from; h.pz -= 0.02 * from; h.nod += 0.12 * from; h.eL += 0.2 * from; h.eR += 0.25 * from; if (o < 0.27) { h.fzR = 0.02 * from - 0.14 * ramp(0, 0.05, o) * (1 - ramp(0.24, 0.27, o)); h.fyR = 0.26 * lift; h.fpR = -0.1 * lift; h.uR = 0.3 * lift; } h.py -= 0.05 * hit + 0.02 * lift;
      h.lean += 0.12 * (1 - low) * (1 - ramp(0.24, 0.3, o)) + 0.08 * hit + 0.12 * feel; h.nod += 0.24 * (1 - low) * (1 - ramp(0.9, 1, o)); h.roll = -0.06 * lift; h.px = -0.05 * lift; h.twist += 0.22 * feel; h.sL += 0.25 * lift; h.oL += 0.2 * lift; h.sR -= 0.15 * lift;
      hand(h, 'R', [0.1 + 0.05 * Math.sin(o * 17) * feel, mix(0.42, 0.23, feel), mix(-0.5, -0.61, feel)], [0.95, 0.05, 0.25], swell(0.28, 0.45, 0.74, 0.92, o), mix(0.45, 0.85, ramp(0.2, 0.4, o))); hand(h, 'L', [-0.2, 0.54, -0.44], [0.9, 0.1, -0.4], swell(0.32, 0.48, 0.74, 0.94, o), mix(0.45, 0.3, ramp(0.2, 0.4, o)), 0.15);
      return;
    }
    // Weight on the left; the right boot back, down through the loose stuff, and off the ground with it.
    const w = swell(0.02, 0.2, 0.78, 1, u) * swing, foot = path(u, [[0, 0.13, 0, 0.02], [0.24, 0.17, 0.1, 0.3], [0.38, 0.15 + side, 0.015, 0.02], [0.52, 0.08 + side, 0.13, -0.36], [0.62, 0.05 + side, 0.22, -0.44], [0.86, 0.12, 0.03, -0.04], [1, 0.13, 0, 0.02]]);
    h.fxL = -0.1; h.fzL = -0.05 * go; h.faL = 0.25; h.fxR = foot[0]; h.fyR = foot[1]; h.fzR = foot[2]; h.fpR = path(u, [[0, 0], [0.24, 0.75], [0.38, 0.1], [0.52, -0.25], [0.62, -0.35], [0.88, 0], [1, 0]])[0]; h.faR = 0.12 + 0.3 * swell(0.2, 0.4, 0.6, 0.85, u); h.kR = 0.2;
    h.px = -0.075 * w; h.py -= 0.03 * go + 0.03 * swell(0.2, 0.36, 0.42, 0.6, u); h.pz = -0.02 + 0.05 * swell(0.4, 0.56, 0.64, 0.9, u); h.pyaw = path(u, [[0, 0], [0.24, -0.22], [0.56, 0.3], [1, 0]])[0]; h.ppitch = -0.12 * swell(0.42, 0.56, 0.62, 0.8, u); h.twist = -h.pyaw * 1.5;
    h.lean = 0.03 + go * path(u, [[0, 0.16], [0.24, 0.26], [0.56, 0.04], [1, 0.16]])[0]; h.nod = 0.36 * go; h.roll = 0.05 * w;
    const arm = path(u, [[0, 0], [0.24, 1], [0.58, -1], [1, 0]])[0] * go; h.sL = 0.06 - 0.45 * arm; h.oL = 0.13 + 0.42 * w; h.eL = 0.5; h.sR = 0.06 + 0.4 * arm; h.oR = 0.13 + 0.25 * w; h.eR = 0.55;
    const f = (u - 0.42) / 0.2; if (f > 0 && f < 1) x.props.push({ what: 'hearth-clod', at: [foot[0] - 0.02 * f, mix(0.12, 0.13, f) + 0.75 * f * (1 - f), mix(-0.3, -1, f)], dir: [0.2, 0.1, -1], up: [Math.sin(f * 2), Math.cos(f * 2), 0], size: 0.95 + 0.6 * f });
  },
};
/** A cold one cleared away: its stones heaved out of the ring two-handed, and the ash spread with the side of a boot. */
const clear: Act = {
  into: 440, beat: 900, out: 1100, least: 1, most: 2, spot: [0, 0.15, -0.94], low: 'stoop', flies: 'dirt',
  start: [{ at: 0.5, what: 'shift', k: 0.6 }], beats: [{ at: 0.08, what: 'grab', say: 'gravel', k: 0.8 }, { at: 0.74, what: 'place', say: 'rock', k: 1 }], end: [{ at: 0.2, what: 'dig', say: 'rake', k: 0.7 }, { at: 0.42, what: 'dig', say: 'rake', k: 0.9 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, s = c.n % 2 ? -1 : 1, lift = swell(0.1, 0.3, 0.42, 0.62, u), out_ = swell(0.12, 0.46, 0.66, 1, u), give = bump(0.63, 0.05, u);
    if (o) { // The boot across it, and across it again.
      const w = swell(0.04, 0.16, 0.5, 0.62, o), a = Math.sin((o - 0.1) * 14); down(h, 'stoop', 1 - ramp(0, 0.3, o), { py: 0.49, pz: 0.14, lean: 1.24, nod: 0.16, fxL: -0.25, fzL: -0.1, fxR: 0.25, fzR: 0.0, faL: 0.35, faR: 0.4, kL: 0.45, kR: 0.5, uL: 0.2, uR: 0.2 }); h.px -= 0.07 * w; h.fxR = mix(h.fxR, 0.1 + 0.16 * a, w);
      h.fzR = mix(h.fzR, -0.34, w); h.fyR = 0.05 * w * (0.6 - 0.4 * Math.cos((o - 0.1) * 28)); h.faR = mix(h.faR, 0.12 - 0.5 * a, w); h.fpR = -0.12 * w; h.pyaw = 0.12 * a * w; h.twist = -0.2 * a * w + (c.n % 2 ? 0.14 : -0.14) * (1 - ramp(0, 0.2, o)); h.nod += 0.34 * w;
      h.lean += 0.12 * w; h.oL = 0.13 + 0.35 * w; h.oR = 0.13 + 0.25 * w; h.eL = h.eR = 0.3 + 0.2 * w;
      const k = 1 - ramp(0, 0.34, o), s = c.n % 2 ? -1 : 1; if (k > 0) for (const [q, S] of [[-1, 'L'], [1, 'R']] as const) hand(h, S, [s * 0.1 + q * (0.125 + 0.03 * ramp(0, 0.2, o)), 0.21 + 0.48 * ramp(0, 0.32, o), -0.45], [-q * 0.25, 0.25, -0.9], k, 0.6); return;
    }
    down(h, 'stoop', c.go, { py: 0.49, pz: 0.14, lean: 1.24, nod: 0.16, fxL: -0.25, fzL: -0.1, fxR: 0.25, fzR: 0.0, kL: 0.45, kR: 0.5, uL: 0.2, uR: 0.2, faL: 0.35, faR: 0.4 }); h.lean += 0.06 * swell(0, 0.05, 0.1, 0.24, u) - 0.3 * lift + 0.04 * give;
    h.py += 0.2 * lift + 0.06 * out_ * (1 - lift) - 0.02 * give; h.twist = -s * (0.5 * out_ - 0.14 * (1 - out_) * (1 - 2 * ramp(0.7, 1, u))); h.roll = -s * 0.16 * out_; h.px = s * 0.06 * out_; h.pyaw = -s * 0.16 * out_; h.turn = -s * 0.2 * out_;
    // Hands either side of it; swung out and let go a hand's breadth off the ground.
    const at = path(u, [[0, -s * 0.1, 0.19, -0.47], [0.09, -s * 0.1, 0.19, -0.47], [0.34, s * 0.06, 0.47, -0.44], [0.57, s * 0.36, 0.36, -0.36], [0.66, s * 0.37, 0.38, -0.36], [1, s * 0.1, 0.19, -0.47]]) as V, f = clamp((u - 0.57) / 0.17), loose = swell(0.55, 0.62, 0.88, 1, u);
    for (const [q, S] of [[-1, 'L'], [1, 'R']] as const) hand(h, S, [at[0] + q * (0.125 + 0.05 * loose), at[1] + 0.02 + 0.05 * loose, at[2] + 0.02 - q * s * 0.05 * out_], [-q * 0.25, 0.25, -0.9], ramp(0, 0.9, c.go), 0.6);
    const lies = (n: number, k: number): Put => { const q = n % 2 ? -1 : 1; return { what: 'hearth-rock', at: [q * (0.36 + 0.13 * k), mix(0.36, 0.075, k * k), -0.36], up: [q * 0.7 * ramp(0.12, 0.74, 0.57 + 0.17 * k), 1, 0.1], dir: [0.4, 0, -1], size: 0.9 }; };
    for (let n = 0; n < c.n; n++) x.props.push(lies(n, 1));
    if (u > 0.02 || c.go > 0.96) x.props.push(u < 0.57 ? { ...lies(c.n, 0), at, up: [s * 0.7 * ramp(0.12, 0.74, u), 1, 0.1] } : lies(c.n, f));
  },
};

// ---- On your knees with the pack beside you

/** Sat back on your heels, the pack off beside you; things come out of it, and go back in, past your right hip (`k` 1: at the pack). */
const settle = (h: Hold, c: Clock, more: Part) => { const o = c.over, T = c.t; h.off = o ? 1 - ramp(0.55, 0.9, o) : ramp(0.1, 0.46, T); kneel(h, o ? 1 - ramp(0.5, 1, o) : clamp(T / 0.54), more); if (!o) h.py += 0.07 * swell(0.3, 0.4, 0.44, 0.54, T); };
/** Your right hand goes up to the strap first; `k` of the way there. */
const strap = (R: V, T: number): V => between([0.27, 1.36, 0.05], R, ramp(0.2, 0.46, T));
type Part = Partial<Hold>;
/** From the pack to the ground before you, in both hands: how far it is along (0 at the pack), there and back. */
const brought = (c: Clock) => c.over ? 1 - ramp(0.06, 0.4, c.over) : ramp(0.5, 0.86, c.t);
const BY: V = [0.44, 0.5, -0.02], turnTo = (h: Hold, k: number) => { h.twist -= 0.7 * k; h.turn -= 0.25 * k; h.lean += 0.12 * k; h.roll -= 0.1 * k; };

/** Salt rubbed into it on a board, strip by strip, with the heel of a hand; the strip turned over and laid aside. */
const salt = (what: string): Act => ({
  into: 940, beat: 860, out: 1700, least: 2, most: 2, low: 'knees',
  start: [{ at: 0.1, what: 'grab', say: 'buckle', k: 0.7 }, { at: 0.46, what: 'place', say: 'pack', k: 0.9 }, { at: 0.6, what: 'grab', say: 'rummage', k: 0.7 }, { at: 0.92, what: 'place', say: 'knock', k: 0.3 }], beats: [{ at: 0.24, what: 'push', k: 0.6 }, { at: 0.5, what: 'push', k: 0.8 }, { at: 0.86, what: 'place', say: 'flop', k: 0.35 }],
    end: [{ at: 0.1, what: 'grab', say: 'knock', k: 0.15 }, { at: 0.38, what: 'place', say: 'rummage', k: 0.7 }, { at: 0.6, what: 'shift', k: 0.6 }, { at: 0.62, what: 'pull', say: 'pack', k: 0.5 }, { at: 0.83, what: 'place', say: 'pack', k: 0.8 }, { at: 0.94, what: 'grab', say: 'buckle', k: 0.7 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, b = brought(c), at_ = 1 - b, work = b * (o ? 0 : 1), rub = swell(0.2, 0.28, 0.62, 0.7, u) * work, bent = swell(0.14, 0.28, 0.68, 0.9, u) * work, a = (u - 0.2) * 44, s = Math.sin(a) * rub, over = swell(0.68, 0.78, 0.84, 0.98, u) * work;
    settle(h, c, { lean: 0.62 + 0.6 * b, nod: 0.4, pz: 0.12 - 0.05 * b, py: 0.42 + 0.02 * b }); turnTo(h, swell(0.36, 0.5, 0.54, 0.84, c.t) + (o ? swell(0.06, 0.34, 0.4, 0.56, o) : 0)); h.lean += 0.15 * bent + 0.045 * s; h.py -= 0.02 * bent; h.twist += 0.12 * rub - 0.1 * over; h.roll += 0.05 * rub;
    h.nod += 0.02 * s; h.pz -= 0.02 * s;
    // The board, with what's to be salted lying on it.
    const B = between(BY, [0, 0.03, -0.52], b); B[1] += 0.14 * Math.sin(Math.PI * b); const seen = c.t > 0.5 && !(o > 0.4), d: V = [0.4 * at_, 0, -1]; if (seen) x.props.push({ what: 'hearth-board', at: B, dir: d, up: [0.5 * at_, 1, 0], size: 0.6 + 0.4 * ramp(0, 0.4, b) });
    const row = (n: number) => 0.105 - 0.105 * n, X = row(c.n + (c.n < c.of - 1 ? ramp(0.84, 1, u) : 0)) - 0.05, flip = c.t > 0.95 && !o ? ramp(0.72, 0.84, u) : 0;
    if (seen) for (let n = 0; n < 3; n++) { const mine = n === c.n && !o, hop = mine ? 0.09 * Math.sin(Math.PI * flip) : 0; x.props.push({ what, at: [B[0] + (row(n) - 0.05) * (1 - 0.1 * at_), B[1] + 0.022 + hop, B[2] - 0.12 + (mine ? 0.01 * s : 0)], up: [0, 0.001, -1],
      dir: mine ? [Math.sin(Math.PI * flip), -Math.cos(Math.PI * flip), 0] : n < c.n || o && n === c.n ? [0, 1, 0] : [0, -1, 0], size: 0.72 }); }
    // On the board's edges as it's carried; then the left holds the strip's end, and the right takes salt, lets it fall and rubs it in.
    const carry = o ? ramp(0, 0.08, o) : 1 - ramp(0.88, 1.04, c.t), eL: V = [B[0] - 0.2 * (1 - 0.4 * at_), B[1] + 0.05, B[2] + 0.06], eR: V = [B[0] + 0.2 * (1 - 0.4 * at_), B[1] + 0.05, B[2] + 0.06], T = c.t;
    const R = path(u, [[0, 0.24, 0.12, -0.38], [0.06, 0.25, 0.1, -0.38], [0.14, X, 0.24, -0.46], [0.22, X, 0.2, -0.52], [0.28, X, 0.105, -0.5], [0.64, X, 0.105, -0.5], [0.72, X + 0.02, 0.12, -0.49], [0.8, X, 0.2, -0.5], [0.88, X, 0.12, -0.42], [1, 0.24, 0.12, -0.38]]); R[2] += 0.085 * s;
    hand(h, 'L', between([X - 0.03, 0.105, -0.33], eL, carry), v(between([0.95, 0.1, -0.3], [0.2, 0.3, -0.9], carry)), ramp(0.05, 0.4, T) * (1 - ramp(0.55, 0.9, o)), 0.35);
    hand(h, 'R', strap(between(v(R), eR, carry), T), v(between([-0.95, 0.15, -0.25], [-0.2, 0.3, -0.9], carry)), ramp(0, 0.12, T) * (1 - ramp(0.55, 0.9, o)), 0.35 + 0.5 * rub, 0.2 * rub);
    if (work > 0.9 && u > 0.12 && u < 0.3) x.props.push({ what: 'hearth-salt', at: [X, mix(0.2, 0.07, ramp(0.13, 0.28, u)), -0.52], size: 1.4 });
  },
});
/** Pemmican: dry meat and fat pounded together with one stone on another, and what jumps aside pushed back in between the blows. */
const pound: Act = {
  into: 960, beat: 440, out: 1700, least: 4, most: 4, low: 'knees',
  start: [{ at: 0.1, what: 'grab', say: 'buckle', k: 0.7 }, { at: 0.46, what: 'place', say: 'pack', k: 0.9 }, { at: 0.6, what: 'grab', say: 'rummage', k: 0.7 }, { at: 0.86, what: 'place', say: 'rock', k: 0.7 }], beats: [{ at: 0.42, what: 'strike', k: 0.8 }], end: [{ at: 0.05, what: 'place', say: 'rock', k: 0.4 }, { at: 0.42, what: 'place', say: 'rummage', k: 0.7 }, { at: 0.6, what: 'shift', k: 0.6 }, { at: 0.62, what: 'pull', say: 'pack', k: 0.5 }, { at: 0.83, what: 'place', say: 'pack', k: 0.8 }, { at: 0.94, what: 'grab', say: 'buckle', k: 0.7 }],
  pose(h, c, x) {
    const o = c.over, u = o ? 1 : c.u, b = c.over ? 1 - ramp(0.13, 0.42, o) : brought(c), at_ = 1 - b, T = c.t, on = o ? 0 : ramp(0.86, 1, T), hard = 1 + 0.12 * c.vary(1), up = o ? 0 : swell(0, 0.24, 0.3, 0.42, u) * on, hit = o ? 0 : bump(0.46, 0.05, u) * on, rake = o ? 0 : swell(0.5, 0.64, 0.8, 0.98, u) * on;
    settle(h, c, { lean: 0.62 + 0.6 * b, nod: 0.4, pz: 0.12 - 0.05 * b, py: 0.42 + 0.02 * b }); turnTo(h, swell(0.36, 0.5, 0.54, 0.82, T) + (o ? swell(0.06, 0.34, 0.4, 0.56, o) : 0)); h.lean += -0.3 * up * hard + 0.07 * hit; h.twist += -0.2 * up + 0.14 * hit; h.roll += -0.06 * up;
    h.py += 0.03 * up - 0.02 * hit; h.pz -= 0.03 * hit; h.nod += 0.09 * up;
    // The flat stone, the meat on it, and the other stone in your fist.
    const turned = 0.8 * (c.n + ramp(0.56, 0.82, u)), B = between(BY, [0.02, 0.045, -0.5], b); B[1] += 0.1 * Math.sin(Math.PI * b); const seen = T > 0.5 && !(o > 0.4); if (seen) { x.props.push({ what: 'hearth-slab', at: B, dir: [0.3 * at_, 0, -1], up: [0.4 * at_, 1, 0], size: 0.6 + 0.4 * ramp(0, 0.4, b) });
      if (b > 0.5) x.props.push({ what: 'hearth-mash', at: [B[0], B[1] + 0.044, B[2]], dir: [Math.sin(turned), 0, -Math.cos(turned)], size: (0.75 + 0.05 * (o ? c.of : c.n + ramp(0.42, 0.5, u))) * ramp(0.5, 0.9, b) }); }
    // The one it's done with is laid by on the flat one to be carried, so the hand goes from the edge to that, and back.
    const carry = o ? ramp(0.02, 0.12, o) : 1 - ramp(0.84, 0.98, T), eR: V = [B[0] + 0.15, B[1] + 0.06, B[2] + 0.05], eL: V = [B[0] - 0.17 * (1 - 0.3 * at_), B[1] + 0.05, B[2] + 0.05], j = 0.02 * c.vary(2), by: V = [B[0] + 0.11, B[1] + 0.12, B[2] + 0.04], has = o ? 1 - ramp(0, 0.05, o) : ramp(0.95, 1.08, T);
    const R = path(u, [[0, 0.12, 0.23, -0.45], [0.26, 0.17, 0.24 + 0.36 * hard, -0.36], [0.43, 0.04 + j, 0.2, -0.49], [0.5, 0.04 + j, 0.2, -0.49], [0.66, 0.07 + j, 0.27, -0.47], [1, 0.12, 0.23, -0.45]]);
    hand(h, 'R', strap(between(between(by, v(R), has), eR, o ? ramp(0.06, 0.13, o) : 1 - ramp(0.84, 0.94, T)), T), v(between([-0.75, 0.1 + 0.3 * up, -0.6], [-0.2, 0.3, -0.9], carry * at_)), ramp(0, 0.12, T) * (1 - ramp(0.55, 0.9, o)), 0.2 + 0.25 * carry, 0.25 * up);
    if (seen) x.props.push(T > 0.95 && !(o > 0.05) ? { what: 'hearth-pounder', hand: 'R', at: [-0.028, -0.04, -0.01] } : { what: 'hearth-pounder', at: [B[0] + 0.1, B[1] + 0.09, B[2] + 0.04], up: [0.3, 1, 0.1], dir: [0.2, 0, -1], size: 0.7 + 0.3 * ramp(0, 0.3, b) });
    // The other hand keeps clear till it's landed, then rakes the crumbs in from the edge.
    hand(h, 'L', between(v(path(u, [[0, -0.18, 0.13, -0.42], [0.42, -0.2, 0.15, -0.4], [0.58, -0.17, 0.13, -0.56], [0.78, -0.09, 0.13, -0.49], [1, -0.18, 0.13, -0.42]])), eL, carry), v(between([0.55, 0.2, -0.8], [0.2, 0.3, -0.9], carry)),
      ramp(0.05, 0.4, T) * (1 - ramp(0.55, 0.9, o)), 0.35 + 0.35 * rake);
  },
};

export const acts: Record<string, Act> = { 'fuel-sticks': sticks, 'fuel-dry': log('hearth-log', 0, dust), 'fuel-spruce': log('hearth-spruce', 1, poke), 'fuel-birch': log('hearth-birch', 1, poke),
  bank: bank('hearth-log'), 'bank-spruce': bank('hearth-spruce'), 'coals-blown': blow, 'lay-fire': lay,
  'cook-spit': spit('hearth-spit'), 'cook-pan': fry('hearth-fry', false, false), 'fry-pan': fry('hearth-fry', false, true), 'bannock-pan': fry('hearth-bannock', true, false), 'bannock-stick': spit('hearth-twist'),
  'pan-snow': panful(true), 'pan-water': panful(false), 'pan-render': panful(false, 'hearth-fat'), 'pot-snow': melt, 'pot-stir': stirred(false), 'pot-render': stirred(true), 'pot-tea': tea, 'pot-broth': broth,
  'smoke-rack': smoke, 'cure-hide': cure, 'hang-back': back, 'lamp-lit': lamp, 'fire-out': putout, 'pit-cleared': clear,
  'salt-meat': salt('hearth-meat'), 'salt-fish': salt('hearth-fish'), pound,
};
/** With a pan it's done in the pan, without one on a stick; in the pot, by what goes into it. */
export function pick({ id, label = '', has, inside }: Job): string | null {
  const snow = /snow/i.test(label) && !inside;
  switch (id) {
    case 'fuel-stick': return 'fuel-sticks';
    case 'fuel-log': return 'fuel-dry';
    case 'fuel-gspruce': return 'fuel-spruce';
    case 'fuel-gbirch': return 'fuel-birch';
    case 'bank': return 'bank';
    case 'bank-green': return 'bank-spruce';
    // The other ways to light it again are deeds.ts's, and so are a chimney swept or smothered and a bed of coals damped down.
    case 'relight': return /coals/i.test(label) ? 'coals-blown' : null;
    case 'build-campfire': return 'lay-fire';
    case 'cook': return has('pan') ? 'cook-pan' : 'cook-spit';
    case 'fry': return has('pan') ? 'fry-pan' : 'cook-spit';
    case 'bannock': return has('pan') ? 'bannock-pan' : 'bannock-stick';
    case 'boil': return /your pan/.test(label) || !has('pot') && has('pan') ? (snow ? 'pan-snow' : 'pan-water') : snow ? 'pot-snow' : 'pot-stir';
    case 'broth': return 'pot-broth';
    case 'tea': case 'tea-c': return 'pot-tea';
    case 'render': return has('pot') || !has('pan') ? 'pot-render' : 'pan-render';
    case 'smoke': return 'smoke-rack';
    case 'cure': return 'cure-hide';
    case 'back': return 'hang-back';
    case 'lamp': return 'lamp-lit';
    case 'putout': return /^clear/i.test(label) ? 'pit-cleared' : 'fire-out';
    case 'salt': return 'salt-meat';
    case 'salt-fish': return 'salt-fish';
    case 'pound': return 'pound';
  }
  return null;
}
