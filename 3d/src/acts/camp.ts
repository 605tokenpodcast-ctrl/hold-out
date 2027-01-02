/** Living: sleeping, eating, drinking, dressing wounds, the pack, the coat, the journal, cards, the harmonica. */
import * as THREE from 'three';
import { DOWN, between, bump, down, hand, path, ramp, swell, type Act, type Beat, type Clock, type Hands } from '../acts';
import { BONE, BONES } from '../figure';
import { HOLDS, RESTS, shouldered } from '../carry';
import { gear, tool } from '../gear';
import { REST, type Hold } from '../hold';
import { Build, mix, trs } from '../kit';
import { carvedMan, harmonica as harp } from '../things';
import type { Job } from './index';
import type { Make } from './props';
import type { Stuffs } from './stuff';

type V = [number, number, number];
type Part = Partial<Hold>;

// ---- Setting a movement down

/** The left hand, and the right, somewhere: the middle of the fist, the way its thumb's side looks, how open it is, and the elbow swung out. */
const L = (lx: number, ly: number, lz: number, lu: number, lv: number, lw: number, hL = 0.1, wL = 0): Part => ({ gL: 1, lx, ly, lz, lu, lv, lw, hL, wL });
const R = (rx: number, ry: number, rz: number, ru: number, rv: number, rw: number, hR = 0.1, wR = 0): Part => ({ gR: 1, rx, ry, rz, ru, rv, rw, hR, wR });
/** Let go, and hanging again. */
const FREE: Part = { gL: 0, gR: 0, hL: 0.45, hR: 0.45, wL: 0, wR: 0 };
/** Thumbs through the pack's straps, where a hand with nothing to do goes. */
const STRAP_L: Part = { ...L(-0.125, 1.285, -0.165, 0.1, 1, -0.1, 0.3), cL: 1 };
/** A movement as it looks at certain moments (seconds), played smoothly through them. What a moment leaves out goes on from the one before it to the next that says. */
type Film = (h: Hold, t: number) => void;
const HANDS = /^[lr][xyzuvw]$|^[ghcw][LR]$/;
function shot(over: boolean, rows: [number, Part][]): Film {
  const tracks: { k: keyof Hold; a: number[][]; add: boolean }[] = [], seen = new Map<string, number[][]>();
  for (const [t, p] of rows) for (const [k, v] of Object.entries(p) as [keyof Hold, number][]) {
    let a = seen.get(k); if (!a) { seen.set(k, a = []); tracks.push({ k, a, add: over && !HANDS.test(k) }); if (t > rows[0][0] && !/^[lr][xyzuvw]$|^[hw][LR]$/.test(k)) a.push([rows[0][0], over || /^[gc]/.test(k) ? 0 : REST[k]]); }
    a.push([t, v]);
  }
  return (h, t) => { for (const { k, a, add } of tracks) { const v = path(t, a)[0]; h[k] = add ? h[k] + v : v; } };
}
/** The whole of it, from standing and back to it; or only what goes on top of how you're down (hands as they are, the body so much more than it was). */
const film = (...rows: [number, Part][]) => shot(false, rows), over = (...rows: [number, Part][]) => shot(true, rows);
/** How far through all of it you are, seconds: getting there, each stroke, and leaving. */
const when = (c: Clock, a: { into: number; beat: number; out: number }) => (c.over > 0 ? a.into + a.beat * c.of + a.out * c.over : c.n || c.u ? a.into + a.beat * (c.n + c.u) : a.into * c.go) / 1000;
/** What's heard of it, and when (seconds from its start), how loud, and as what: a recording, or nothing but the hand's own sleeve. */
type Heard = [t: number, k: number, say?: string, what?: Beat['what']];
/** One movement from start to finish: a film, what's in the hands as it goes, and what's heard. */
const once = (time: [into: number, beat: number, out: number], play: Film, more: Partial<Act> & { heard: Heard[]; with?: (x: Hands, t: number, h: Hold) => void }): Act => {
  const [into, beat, out] = time, { with: has, heard, ...rest } = more, done = into + beat, some = (a: number, long: number): Beat[] => heard.filter(([t]) => t * 1000 > a && t * 1000 <= a + long).map(([t, k, say, what]) => ({ at: (t * 1000 - a) / long, k, say, what: what ?? (say ? 'grab' : 'reach') }));
  return {
    into, beat, out, least: 1, most: 1, start: some(0, into), beats: some(into, beat), end: some(done, out), ...rest,
    pose(h, c, x) {
      const t = when(c, { into, beat, out }); play(h, t); has?.(x, t, h);
      if (rest.low && c.t < 0.25) for (const p of x.props) p.size = (p.size ?? 1) * ramp(0, 0.2, c.t); // (down there already, from the job before: it comes out of the fist)
    },
  };
};
/** Chewing: the jaw can't be seen for the beard, but the whole head goes a little with it, and dips as it goes down. */
const chew = (h: Hold, t: number, from: number, to: number) => { const k = swell(from, from + 0.15, to - 0.2, to, t), s = Math.sin((t - from) * 14); h.nod += 0.035 * s * k + 0.09 * bump(to + 0.08, 0.07, t); h.tilt += 0.02 * Math.sin((t - from) * 7) * k; };
/** And how it sounds, from the bite: two or three times round with it, each softer, and swallowed. */
const mouthful = (at: number, k = 1): Heard[] => [[at, 0.9 * k, 'chew'], [at + 0.44, 0.7 * k, 'chew'], [at + 0.86, 0.5 * k, 'chew'], [at + 1.28, 0.7, 'gulp']];

/** How big a thing is as it comes out of a pocket at `a` and goes back in at `b`: it isn't there all at once. */
const kept = (t: number, a: number, b: number) => 0.2 + 0.8 * Math.min(ramp(a, a + 0.12, t), 1 - ramp(b - 0.14, b, t));

// ---- Eating and drinking, on your feet

/** Your right side pocket, and the pouch on the pack behind it. */
const POCKET = R(0.215, 0.965, -0.04, -0.1, 0.25, -1, 0.35), POUCH = R(0.3, 1.0, 0.14, 0.1, 0.35, -0.9, 0.4, 0.5);
/** Something tough: out of the pocket, clamped in the back teeth, the head turned off one way and the hand pulling the other till it tears; and chewed, looking at nothing. */
const TEAR = film([0, {}], [0.24, { ...POCKET, ...STRAP_L, lean: 0.1, nod: 0.36, turn: -0.4, twist: -0.1, roll: -0.06, py: 0.955 }], [0.33, { hR: 0, rx: 0.215, ry: 0.965, rz: -0.04 }],
  [0.6, { ...R(0.078, 1.502, -0.234, -0.7, 0.45, 0.55, 0), lean: 0.1, nod: 0.1, turn: -0.06, twist: 0.05, roll: 0 }], [0.74, { rx: 0.09, ry: 1.5, rz: -0.22, nod: 0.13, turn: -0.12 }],
  [0.86, { rx: 0.185, ry: 1.38, rz: -0.37, ru: -0.6, rv: 0.45, rw: 0.7, nod: -0.05, turn: 0.22, tilt: 0.12, twist: -0.12, lean: 0.03 }], [0.94, { rx: 0.25, ry: 1.29, rz: -0.37, nod: -0.02, turn: 0.18, twist: -0.13, py: 0.958 }],
  [1.35, { ...STRAP_L, ...R(0.15, 1.2, -0.31, -0.6, 0.6, 0.3, 0), nod: 0.16, turn: 0.1, tilt: 0.02, twist: -0.02, lean: 0.05 }], [1.72, { ...POCKET, hR: 0.1, nod: 0.12, turn: -0.12 }], [1.9, { ...FREE, lean: REST.lean, nod: 0, turn: 0, twist: 0, roll: 0, tilt: 0, py: REST.py }]);
const tear = (what: string, bite: Heard[]): Act => once([250, 1150, 900], (h, t) => { TEAR(h, t); chew(h, t, 0.95, 2.1); }, {
  heard: [[0.2, 0.3], [0.31, 0.25, 'rummage'], ...bite, ...mouthful(0.92), [1.75, 0.3]],
  with: (x, t) => { if (t > 0.28 && t < 1.74) x.props.push({ what, hand: 'R', at: [0, 0, 0.05 * ramp(0.8, 0.86, t)], dir: [0, 0, -1], up: [1, 0, 0], size: kept(t, 0.28, 1.74) }); },
});
/** Something that breaks off clean: out of the pocket, turned up in the fist and picked at (a bar out of its foil, the dirt off a root); bitten with the other hand cupped under your chin for the crumbs; looked at; and the crumbs after it. */
const NIP = film([0, {}], [0.24, { ...POCKET, ...L(-0.13, 1.1, -0.2, 0.6, 0.6, -0.4, 0.45), lean: 0.1, nod: 0.36, turn: -0.4, twist: -0.1, roll: -0.05, py: 0.955 }], [0.33, { hR: 0, rx: 0.215, ry: 0.965, rz: -0.04 }],
  [0.52, { ...R(0.045, 1.2, -0.3, -0.35, 0.92, -0.15, 0), ...L(-0.03, 1.285, -0.315, 0.8, 0.5, -0.3, 0.1), nod: 0.46, turn: 0, twist: 0.02, roll: 0, lean: 0.1 }], [0.66, { ...L(-0.1, 1.19, -0.32, 0.85, 0.35, -0.4, 0.1), ry: 1.21 }], [0.88, { ...R(0.078, 1.5, -0.234, -0.7, 0.45, 0.55, 0), ...L(-0.035, 1.385, -0.255, -0.75, 0.1, -0.65, 0.6, 0.35), nod: 0.08, turn: -0.04, lean: 0.08 }],
  [0.95, { rx: 0.082, ry: 1.5, rz: -0.226, nod: 0.15 }], [1.03, { rx: 0.105, ry: 1.455, rz: -0.275, ru: -0.62, rv: 0.6, rw: 0.4, nod: 0.02, turn: 0.05, roll: 0.02 }], [1.3, { ...R(0.12, 1.25, -0.31, -0.4, 0.88, -0.2, 0), ...L(-0.05, 1.33, -0.27, -0.8, 0.1, -0.6, 0.45, 0.3), nod: 0.26, turn: -0.12, roll: 0 }],
  [1.5, { ...L(-0.03, 1.47, -0.215, -0.75, 0.55, -0.1, 0.5, 0.45), nod: 0.02, turn: 0.04, ry: 1.21 }], [1.58, { ly: 1.51, lz: -0.18, lv: 0.75, nod: -0.12 }], [1.78, { ...R(0.215, 0.99, -0.06, -0.1, 0.25, -1, 0.1), ...L(-0.12, 1.2, -0.25, 0.3, 0.7, -0.5, 0.45), nod: 0.1, turn: -0.12 }], [2.02, { ...FREE, lean: REST.lean, nod: 0, turn: 0, twist: 0, py: REST.py }]);
const nip = (what: string, bite: Heard[], k = 1): Act => once([250, 1150, 1000], (h, t) => { NIP(h, t); chew(h, t, 1.02, 2.2); }, {
  heard: [[0.2, 0.3], [0.31, 0.25, 'rummage'], ...bite, ...mouthful(1.02, k), [1.8, 0.3]],
  with: (x, t) => { if (t > 0.28 && t < 1.82) x.props.push({ what, hand: 'R', at: [0, 0, 0.035 * ramp(0.95, 1.02, t)], up: [1, 0, 0], size: kept(t, 0.28, 1.82) }); },
});
/** Dry stuff by the handful: a little bag from the left pocket, two fingers in it, and tipped in with the head back. */
const TIP = film([0, {}], [0.2, { ...L(-0.215, 0.965, -0.05, 0.1, 0.25, -1, 0.3), ...R(0.16, 1.05, -0.2, -0.5, 0.6, -0.6, 0.4), lean: 0.08, nod: 0.3, turn: 0.3 }], [0.28, { hL: 0 }],
  [0.46, { ...L(-0.06, 1.12, -0.31, 0.3, 0.9, -0.2, 0), ...R(0.04, 1.235, -0.31, -0.6, 0.15, -0.75, 0.35), nod: 0.42, turn: 0, lean: 0.12 }], [0.56, { ry: 1.2, hR: 0, ly: 1.15 }], [0.64, { ry: 1.235, hR: 0.05 }],
  [0.86, { ...R(0.034, 1.54, -0.175, -0.75, -0.35, 0.5, 0.25, 0.3), nod: -0.2, lean: 0.02, ly: 1.12 }], [0.98, { rx: 0.045, ry: 1.568, rz: -0.14, ru: -0.8, rv: -0.5, rw: 0.3, hR: 0.35, nod: -0.34 }], [1.14, { ...R(0.1, 1.34, -0.3, -0.7, 0.3, -0.5, 0.4), nod: 0.02 }],
  [1.4, { ...L(-0.1, 1.1, -0.28, 0.3, 0.9, -0.3, 0), ry: 1.16, nod: 0.12 }], [1.7, { ...L(-0.215, 0.965, -0.05, 0.1, 0.25, -1, 0.1), ...R(0.2, 0.9, -0.1, -0.4, 0, -1, 0.45), nod: 0.14, turn: 0.1 }], [1.9, { ...FREE, lean: REST.lean, nod: 0, turn: 0 }]);
const tip = (what: string, bite: Heard[], k = 1): Act => once([250, 1150, 900], (h, t) => { TIP(h, t); chew(h, t, 1.05, 2.15); }, {
  heard: [[0.2, 0.3], [0.54, 0.35, 'rummage'], ...bite, ...mouthful(1.05, k), [1.66, 0.3]],
  with: (x, t) => { if (t > 0.22 && t < 1.72) x.props.push({ what: 'camp-bag', hand: 'L', at: [0.02, -0.015, 0.005], dir: [0, 1, 0], up: [0, 0, -1], size: kept(t, 0.22, 1.72) }); if (t > 0.52 && t < 1.0) x.props.push({ what, hand: 'R', at: [-0.02, -0.035, -0.02], size: 1 - 0.8 * ramp(0.93, 1, t) }); },
});
/** Bread: broken across the thumbs with both hands, and half of it bitten into. */
const BREAK = film([0, {}], [0.24, { ...POCKET, ...L(-0.16, 1.0, -0.2, 0.5, 0.5, -0.6, 0.4), lean: 0.1, nod: 0.34, turn: -0.36, twist: -0.1 }], [0.33, { hR: 0 }], [0.5, { ...L(-0.068, 1.15, -0.32, 0.95, 0.2, -0.25, 0), ...R(0.068, 1.15, -0.32, -0.95, 0.2, -0.25, 0), nod: 0.42, turn: 0, twist: 0, lean: 0.1 }],
  [0.62, { ...L(-0.068, 1.165, -0.325, 0.95, 0.2, -0.25, 0), ...R(0.068, 1.165, -0.325, -0.95, 0.2, -0.25, 0) }], [0.7, { ...L(-0.12, 1.125, -0.315, 0.8, 0.6, -0.2, 0), ...R(0.12, 1.13, -0.315, -0.8, 0.6, -0.2, 0), lean: 0.12 }], [0.94, { ...R(0.022, 1.51, -0.224, -0.6, 0.45, 0.65, 0), ly: 1.1, lx: -0.12, nod: 0.08 }], [1.02, { nod: 0.16, rx: 0.024, ry: 1.5, rz: -0.218 }],
  [1.14, { rx: 0.1, ry: 1.4, rz: -0.31, nod: -0.02, turn: 0.1 }], [1.42, { ...R(0.12, 1.2, -0.31, -0.5, 0.6, -0.2, 0), ...L(-0.14, 1.08, -0.28, 0.6, 0.5, -0.6, 0), nod: 0.1, turn: 0.05 }], [1.72, { ...POCKET, hR: 0.1, ...L(-0.215, 0.965, -0.05, 0.1, 0.25, -1, 0.1), nod: 0.12 }], [1.9, { ...FREE, lean: REST.lean, nod: 0, turn: 0 }]);
const breaks = once([250, 1150, 900], (h, t) => { BREAK(h, t); chew(h, t, 1.1, 2.15); }, {
  heard: [[0.2, 0.3], [0.31, 0.25, 'rummage'], [0.63, 0.8, 'crunch', 'free'], [1.0, 0.35, 'crunch'], ...mouthful(1.05), [1.75, 0.3]],
  with: (x, t) => {
    if (t < 0.28 || t > 1.74) return; const size = kept(t, 0.28, 1.74), what = 'camp-half', up: V = [1, 0, 0]; // (its two halves meet between the thumbs till it breaks)
    x.props.push({ what, hand: 'R', at: [-0.012, 0, -0.11 * size], dir: [0, 0, -1], up, size }, t < 0.62 ? { what, hand: 'R', at: [-0.012, 0, -0.03 * size], dir: [0, 0, 1], up, size } : { what, hand: 'L', at: [0.012, 0, -0.11 * size], dir: [0, 0, -1], up, size });
  },
});
/** Water: the bottle off the side of the pack, its cap undone, the head back for two long swallows, and the back of a mitten across the beard. */
const DRINK = film([0, {}], [0.24, { ...POUCH, ...L(-0.14, 1.02, -0.2, 0.5, 0.5, -0.6, 0.45), twist: -0.24, turn: -0.4, nod: 0.18, roll: -0.05, lean: 0.06 }], [0.32, { hR: 0, rx: 0.3, ry: 1.01, rz: 0.14 }],
  [0.54, { ...R(0.06, 1.12, -0.3, -0.2, 1, -0.05, 0), ...L(-0.02, 1.275, -0.31, 0.9, 0.2, -0.3, 0.1), twist: 0.02, turn: 0, nod: 0.4, lean: 0.1, roll: 0 }], [0.66, { ru: 0.1, lx: -0.02, lu: 0.5, lv: 0.1, lw: -0.85, ly: 1.29 }], [0.72, { ly: 1.31, lx: -0.04 }],
  [0.9, { ...R(-0.009, 1.593, -0.215, -0.12, 0.05, 1, 0, 0.35), ...L(-0.15, 1.12, -0.27, 0.6, 0.6, -0.4, 0), nod: -0.2, lean: -0.02 }], [1.04, { rx: 0.001, ry: 1.666, rz: -0.152, rv: -0.3, rw: 0.94, nod: -0.5, lean: -0.08 }], [1.4, { rx: 0.004, ry: 1.672, rz: -0.146, nod: -0.52 }], [1.78, { rx: 0.012, ry: 1.71, rz: -0.115, rv: -0.62, rw: 0.78, nod: -0.62, lean: -0.1 }],
  [1.98, { ...R(0.12, 1.3, -0.33, -0.2, 0.9, 0.2, 0), ...L(0.02, 1.49, -0.235, 1, 0.1, 0.1, 0.1, 0.6), nod: 0.06, lean: 0.06 }], [2.1, { ...L(-0.1, 1.47, -0.225, 0.95, 0.2, 0.3, 0.1, 0.6), turn: 0.12, nod: 0.02 }], [2.22, { ...R(0.24, 1.08, -0.1, -0.1, 0.6, -0.7, 0), ...L(-0.16, 1.15, -0.25, 0.5, 0.6, -0.4, 0.3), twist: -0.12 }],
  [2.38, { ...POUCH, hR: 0, twist: -0.22, turn: -0.3, nod: 0.12 }], [2.46, { hR: 0.4 }], [2.65, { ...FREE, lean: REST.lean, nod: 0, turn: 0, twist: 0 }]);
const drink = once([250, 1800, 600], (h, t) => { DRINK(h, t); const s = bump(1.18, 0.06, t) + bump(1.68, 0.06, t); h.nod += 0.05 * s; h.ry -= 0.008 * s; }, {
  heard: [[0.2, 0.3], [0.3, 0.4, 'rummage'], [0.64, 0.3, 'lid', 'free'], [0.93, 0.2, 'slosh'], [1.1, 1, 'drink'], [1.6, 0.8, 'drink'], [1.96, 0.5, 'breathcalm'], [2.08, 0.6, 'cloth'], [2.24, 0.25, 'lid'], [2.44, 0.4, 'rummage']],
  with: (x, t) => {
    if (t < 0.28 || t > 2.43) return; const size = kept(t, 0.28, 2.43);
    x.props.push({ what: 'camp-bottle', hand: 'R', at: [-0.01, 0, -0.01], dir: [0, 0, -1], size }, t < 0.7 || t > 2.3 ? { what: 'camp-cap', hand: 'R', at: [-0.01, 0, -0.01 - 0.143 * size], size } : { what: 'camp-cap', hand: 'L', at: [0.02, -0.02, -0.045] });
  },
});

// ---- Wounds

/** The right hand's way round the left forearm, which is held out before you: `turn` times round `c`, `r` off it, along `f`; `k` of the way there from where the film has it. */
function winds(h: Hold, turn: number, r: number, c: V, f: V, k: number) {
  if (k <= 0) return; const n = Math.hypot(f[0], f[2]), a = turn * Math.PI * 2, s = Math.sin(a) * (Math.sin(a) < 0 ? 0.7 : 1), { rx, ry, rz, ru, rv, rw, hR, wR } = h, at = between([rx, ry, rz], [c[0] - f[2] / n * r * s, c[1] + Math.cos(a) * r, c[2] + f[0] / n * r * s], k);
  hand(h, 'R', at, between([ru, rv, rw], f, k), h.gR, mix(hR, 0, k), mix(wR, 0.3, k)); h.roll += 0.02 * Math.sin(a) * k;
}
/** Its two ends drawn tight: from the forearm to the teeth, and to the right hand. `arm` and `teeth` are where those are at the time (seconds, x, y, z), and it's taken and let go in between the first of them and the last. */
const tight = (x: Hands, h: Hold, t: number, arm: number[][], teeth: number[][]) => {
  const a = arm[0][0], b = arm[arm.length - 1][0]; if (t <= a || t >= b) return; const from = path(t, arm) as V, n = Math.hypot(h.ru, h.rv, h.rw), hold: V = [h.rx + h.ru / n * 0.05, h.ry + h.rv / n * 0.05, h.rz + h.rw / n * 0.05];
  for (const [to, k] of [[path(t, teeth), swell(a, a + 0.07, b - 0.07, b, t)], [hold, swell(a, a + 0.03, b - 0.07, b, t)]] as const) { const d: V = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]; x.props.push({ what: 'camp-band', at: from, dir: d, up: [0.4, 0.3, -1], size: Math.max(0.01, k * Math.hypot(...d) / 0.25) }); }
};
/** A turn of the bandage, the `i`th from the wrist, going in under the sleeve as the hand comes by with it (from `a`). */
const sleeved = (i: number, a: number, t: number) => 1 - 0.9 * ramp(a + (2 - i) * 0.05, a + 0.1 + (2 - i) * 0.05, t);
/** A bandage: out of the pack's pouch, wound round the forearm toward the elbow, the end taken in the teeth and pulled tight, a fist made to try it, and the sleeve drawn down over it. */
const BIND = film([0, {}], [0.22, { ...POUCH, ...L(-0.13, 1.06, -0.3, 0.3, 0.9, -0.3, 0.2), twist: -0.2, turn: -0.3, nod: 0.2 }], [0.3, { hR: 0, rx: 0.3, ry: 1.0, rz: 0.14 }], [0.48, { ...R(-0.03, 1.27, -0.32, 0.46, 0.25, -0.85), ...L(-0.09, 1.15, -0.42, 0.25, 0.95, 0.1, 0), twist: 0.04, turn: 0.1, nod: 0.5, lean: 0.12 }],
  [1.12, { ...L(-0.09, 1.16, -0.42, 0.25, 0.95, 0.1, 0), nod: 0.52, turn: 0.12, lean: 0.12, ...R(0.02, 1.2, -0.3, 0.46, 0.25, -0.85) }], [1.27, { ...L(-0.09, 1.36, -0.37, 0.75, 0.65, -0.1, 0, 0.4), ...R(0.07, 1.38, -0.3, 0.5, 0.2, -0.8), nod: 0.32, turn: 0.05, lean: 0.14 }],
  [1.42, { ...R(0.24, 1.27, -0.36, 0.7, 0.1, -0.7, 0, 0.4), nod: 0.1, turn: 0.22, tilt: 0.12, lean: 0.06, ly: 1.36 }], [1.52, { rx: 0.25, ry: 1.25, nod: 0.12, turn: 0.2 }], [1.72, { ...L(-0.12, 1.14, -0.4, 0.4, 0.9, 0, 0.5), ...R(0.2, 1.08, -0.2, 0.2, 0.4, -0.8, 0.1), nod: 0.42, turn: 0.14, tilt: 0 }], [1.84, { hL: 0 }], [1.98, { ...POCKET, hR: 0.1, hL: 0.2, ly: 1.12, nod: 0.36 }], [2.06, { hR: 0.4 }], [2.26, { ...R(-0.16, 1.125, -0.27, 0.46, 0.25, -0.85, 0.1, 0.3), ...L(-0.12, 1.13, -0.4, 0.4, 0.9, 0, 0.1), nod: 0.46, turn: 0.12 }], [2.46, { ...R(-0.115, 1.155, -0.36, 0.46, 0.25, -0.85, 0.1, 0.3), ly: 1.125 }], [2.8, { ...FREE, lean: REST.lean, nod: 0, turn: 0, twist: 0 }]);
const WOUND = { from: 0.5, to: 1.12, turns: 2.25 }, wound = (t: number) => ramp(WOUND.from, WOUND.to, t) * WOUND.turns;
const bind = once([250, 1350, 1250], (h, t) => { BIND(h, t); const g = wound(t), q = g / WOUND.turns; winds(h, g + 0.06, 0.105, [-0.17 - 0.025 * q, 1.135 - 0.012 * q, -0.31 + 0.045 * q], [0.46, 0.25, -0.85], swell(0.42, 0.52, 1.1, 1.2, t)); }, {
  heard: [[0.2, 0.3], [0.28, 0.5, 'rummage'], [0.6, 0.7, 'cloth'], [0.8, 0.6, 'cloth'], [1.0, 0.6, 'cloth'], [1.4, 1, 'cloth', 'pull'], [1.42, 0.2, 'curtain', 'pull'], [1.96, 0.3], [2.3, 0.8, 'cloth']],
  with: (x, t, h) => { if (t > 0.27 && t < 1.99) x.props.push({ what: 'camp-roll', hand: 'R', at: [-0.01, 0, -0.055], size: 1 - 0.3 * ramp(0.5, 1.4, t) }); tight(x, h, t, [[1.2, -0.04, 1.277, -0.24], [1.27, -0.004, 1.269, -0.274], [1.42, -0.027, 1.302, -0.25], [1.62, -0.151, 1.254, -0.243]], [[1.2, -0.022, 1.5, -0.19], [1.35, -0.034, 1.535, -0.172], [1.42, -0.045, 1.55, -0.144], [1.62, -0.033, 1.53, -0.13]]); const n = wound(t); for (let i = 0; i < 3; i++) if (n > i * 0.8 + 0.1) x.props.push({ what: 'camp-wrap', hand: 'L', at: [-0.028, 0.145 + i * 0.03, 0.004], size: (0.92 + 0.08 * ramp(i * 0.8 + 0.1, i * 0.8 + 0.8, n)) * sleeved(i, 2.24, t) }); },
});
/** The pouch, where it is when you're halfway down. */
const LOW: Part = { ...POUCH, rx: 0.31, ry: 0.82, rz: 0.12 };
/** Down on both knees, the arm held clear of you and water poured down it out of a mug; the mug stood by, the wound rubbed clean, and the wet flicked off. */
const POUR = over([0, {}], [0.28, LOW], [0.34, { hR: 0, rx: 0.3, ry: 0.76, rz: 0.1, ru: 0, rv: 0.9, rw: -0.4 }], [0.58, { ...R(0.13, 0.8, -0.47, -0.25, 1, 0, 0), ...L(-0.05, 0.5, -0.56, 0.35, 0.9, 0.1, 0.5), lean: 0.1 }], [0.7, { rx: 0.06, ry: 0.78, rz: -0.49, ru: -0.9, rv: 0.5, rw: 0 }], [0.95, { rx: 0.02, ry: 0.785, rz: -0.505, ru: -0.93, rv: -0.25, rw: 0, ly: 0.48, lean: 0.12 }],
  [1.02, { rv: 0.5, ru: -0.6, lean: 0.2 }], [1.13, { ...R(0.27, 0.06, -0.26, -0.1, 1, 0, 0), ...L(-0.12, 0.42, -0.5, 0.5, 0.85, 0.1, 0.4), lean: 0.78, roll: -0.26, py: -0.07 }], [1.18, { ...R(0.27, 0.06, -0.26, -0.1, 1, 0, 0.2), lean: 0.76, py: -0.065 }], [1.22, { hR: 0.5, rx: 0.29 }], [1.32, { ...R(-0.07, 0.61, -0.44, -0.8, -0.1, -0.5, 0.35), ...L(-0.05, 0.5, -0.55, 0.5, 0.85, 0.1, 0.4), lean: 0.12, roll: 0.02, py: 0 }], [1.4, { rx: -0.03, ry: 0.57, rz: -0.52 }], [1.48, { rx: -0.09, ry: 0.62, rz: -0.42, lx: -0.06 }], [1.56, { rx: -0.02, ry: 0.57, rz: -0.53 }],
  [1.66, { ...R(0.16, 0.5, -0.38, -0.6, 0.5, -0.5, 0.4), ...L(-0.12, 0.6, -0.5, 0.7, 0.6, 0.1, 0.2), lean: 0.1 }], [1.74, { ly: 0.45, lz: -0.55, hL: 0.9 }], [1.82, { ly: 0.55, lean: 0.3 }], [1.9, { ly: 0.46, ...R(0.27, 0.075, -0.26, -0.1, 1, 0, 0.45), lean: 0.76, roll: -0.26, py: -0.065 }], [1.98, { ...R(0.27, 0.06, -0.26, -0.1, 1, 0, 0), lean: 0.77 }], [2.2, { ...L(-0.2, 0.7, -0.3, 0.6, 0.5, -0.4, 0.4), ...R(0.3, 0.72, 0.1, 0, 0.6, -0.8, 0), lean: 0.1, roll: 0, py: 0 }], [2.32, { ry: 0.9 }], [2.42, { hR: 0.4, gR: 1 }], [2.6, { ...FREE, lean: 0 }]);
const MUG: V = [0.206, 0.052, -0.283];
const wash = once([560, 1140, 900], (h, t) => { down(h, 'knees', there(t, 0.56, 1.95, 2.6), { lean: 0.5, nod: 0.36 }); POUR(h, t); }, {
  low: 'knees', heard: [[0.32, 0.4, 'rummage'], [0.48, 0.6, undefined, 'shift'], [0.7, 0.6, 'fill'], [1.04, 0.5, 'drip'], [1.15, 0.6, 'pot', 'place'], [1.36, 0.5, 'rubhands'], [1.8, 0.25, 'slosh', 'swing'], [1.97, 0.4, 'pot'], [2.15, 0.3, undefined, 'shift'], [2.42, 0.35, 'rummage']],
  with: (x, t) => {
    if (t > 0.3 && t < 1.16 || t > 1.95 && t < 2.42) x.props.push({ what: 'camp-mug', hand: 'R', at: [-0.068, 0, -0.005], size: kept(t, 0.3, 2.42) }); else if (t >= 1.16 && t <= 1.95) x.props.push({ what: 'camp-mug', at: MUG, dir: [-0.1, 1, 0], up: [0, 0, 1] });
    const run = swell(0.68, 0.74, 0.96, 1.02, t), k = ramp(0.7, 0.95, t); if (run > 0.02) x.props.push({ what: 'camp-pour', at: [mix(0.012, -0.028, k), mix(0.72, 0.688, k), -0.553], dir: [-0.12, -1, 0], up: [0, 0, 1], size: run * 0.9 }, { what: 'camp-drops', at: [-0.055, 0.47, -0.555], dir: [0, -1, 0], up: [0, 0, 1], size: run * 0.8 });
  },
});
/** Down and up again: 0 to 1 by `a`, and from `b` back to 0 by `c`. */
function there(t: number, a: number, b: number, c: number) { return t < a ? Math.max(0, t / a) : t < b ? 1 : Math.max(0, 1 - (t - b) / (c - b)); }

// ---- The coat

/** The collar held up with one hand and the zip run down with the other, eyes following it; then the collar taken in both and worked in and out, chin up, to let the heat out. */
const OPEN = film([0, {}], [0.2, { ...L(-0.045, 1.415, -0.165, 0.75, 0.5, 0.1, 0.1), ...R(0.02, 1.4, -0.205, -0.75, 0.5, 0.1, 0.15), cL: 1, cR: 1, nod: 0.1, lean: 0.03 }], [0.26, { ry: 1.39, hR: 0, nod: 0.24 }], [0.6, { ry: 1.07, rz: -0.215, nod: 0.54, lean: 0.07 }], [0.66, { ry: 1.06, hR: 0.3 }],
  [0.78, { ...L(-0.06, 1.41, -0.165, 0.4, 0.85, 0.2, 0), ...R(0.06, 1.41, -0.165, -0.4, 0.85, 0.2, 0), nod: 0 }], [0.86, { lx: -0.095, lz: -0.215, rx: 0.095, rz: -0.215, nod: -0.16, lean: -0.03, wL: 0.3, wR: 0.3 }], [0.94, { lx: -0.065, lz: -0.17, rx: 0.065, rz: -0.17 }], [1.02, { lx: -0.095, lz: -0.21, rx: 0.09, rz: -0.21, nod: -0.2, turn: 0.1, py: 0.968 }], [1.12, { ...L(-0.065, 1.4, -0.175, 0.4, 0.85, 0.2, 0.2), ...R(0.065, 1.4, -0.175, -0.4, 0.85, 0.2, 0.2), cL: 1, cR: 1, nod: -0.1 }],
  [1.45, { ...FREE, cL: 1, cR: 1, nod: 0, lean: REST.lean, turn: 0, py: REST.py }]);
/** The hem held down with one hand and the zip run up with the other, the chin lifted out of its way; the collar pulled close, and the chin sunk into it. */
const CLOSE = film([0, {}], [0.2, { ...L(-0.035, 1.03, -0.195, 0.75, 0.3, -0.3, 0.1), ...R(0.02, 1.07, -0.215, -0.75, 0.5, 0.1, 0.15), cL: 1, cR: 1, nod: 0.54, lean: 0.1 }], [0.3, { hR: 0, ry: 1.065, ly: 1.02 }], [0.62, { ry: 1.4, rz: -0.2, nod: 0.06, lean: 0.04 }], [0.68, { ry: 1.42, rz: -0.19, nod: -0.06, ly: 1.04, gL: 1 }],
  [0.82, { ...L(-0.085, 1.425, -0.145, 0.3, 0.95, 0.2, 0), ...R(0.085, 1.425, -0.145, -0.3, 0.95, 0.2, 0), nod: -0.05 }], [0.92, { lx: -0.055, rx: 0.055, ly: 1.44, ry: 1.44, lz: -0.17, rz: -0.17, nod: 0.3, py: 0.95, lean: 0.08 }], [1.04, { ly: 1.425, ry: 1.425, nod: 0.36, tilt: 0.05, py: 0.948, gL: 1, gR: 1, cL: 1, cR: 1 }], [1.4, { ...FREE, cL: 1, cR: 1, nod: 0, tilt: 0, lean: REST.lean, py: REST.py }]);
const coat = (open: boolean) => once([200, 850, 420], (h, t) => { (open ? OPEN : CLOSE)(h, t); if (!open) h.roll += 0.012 * Math.sin(t * 48) * swell(0.88, 0.94, 1.06, 1.18, t); }, {
  heard: open ? [[0.18, 0.4], [0.25, 0.8, 'zip'], [0.84, 0.7, 'cloth'], [1.0, 0.6, 'cloth'], [1.1, 0.5, 'breathcalm']] : [[0.18, 0.4], [0.29, 1, 'zip'], [0.86, 0.8, 'cloth'], [1.1, 0.4]],
});
/** Something frozen, out of the pocket and in under the coat: one hand holds the front open, the other slides it down against your ribs; pressed there through the cloth, and the cold of it goes right through you. */
const TUCK = film([0, {}], [0.24, { ...POCKET, ...L(-0.05, 1.33, -0.2, 0.2, 0.9, 0.2, 0.3), cL: 1, lean: 0.1, nod: 0.32, turn: -0.36, twist: -0.1 }], [0.33, { hR: 0, hL: 0 }], [0.58, { ...R(0.06, 1.38, -0.3, -0.8, 0.25, 0.3, 0, 0.5), ...L(-0.13, 1.34, -0.25, 0.2, 0.9, 0.2, 0, 0.3), nod: 0.55, turn: 0.1, twist: 0.05, lean: 0.06 }],
  [0.78, { ...R(-0.035, 1.27, -0.175, -0.7, -0.6, 0.2, 0, 0.6), lx: -0.12, nod: 0.6 }], [0.86, { hR: 0.4 }], [0.98, { ...R(0.05, 1.32, -0.29, -0.8, 0.2, 0.2, 0.4, 0.4), ...L(-0.05, 1.27, -0.215, 0.6, 0.75, 0.1, 0.5, 0.2), nod: 0.35 }], [1.08, { ...R(0.0, 1.23, -0.235, -0.8, 0.55, 0.1, 0.7), lz: -0.2, nod: -0.02, lean: -0.02, py: 0.968 }],
  [1.4, { ...R(0.0, 1.23, -0.23, -0.8, 0.55, 0.1, 0.7), ...L(-0.05, 1.27, -0.2, 0.6, 0.75, 0.1, 0.5, 0.2), cL: 1, nod: 0.3, lean: 0.12, py: 0.945 }], [1.8, { ...FREE, cL: 1, nod: 0, lean: REST.lean, turn: 0, twist: 0, py: REST.py }]);
const shudder = (h: Hold, t: number, a: number, b: number) => { const k = swell(a, a + 0.08, b - 0.2, b, t), s = Math.sin(t * 58); h.twist += 0.03 * s * k; h.roll += 0.012 * Math.sin(t * 47) * k; h.nod += 0.02 * Math.sin(t * 53) * k; };
const tuck = once([250, 1150, 420], (h, t) => { TUCK(h, t); shudder(h, t, 1.06, 1.5); }, {
  heard: [[0.2, 0.3], [0.31, 0.4, 'rummage'], [0.7, 1, 'cloth'], [1.07, 0.5, 'cloth'], [1.14, 0.7, 'breathcalm']],
  with: (x, t) => { if (t > 0.28 && t < 0.88) x.props.push({ what: 'camp-packet', hand: 'R', at: [-0.015, 0, -0.03], size: Math.min(kept(t, 0.28, 9), 1 - 0.35 * ramp(0.74, 0.86, t)) }); },
});
/** And out again some hours later, soft: felt for inside the coat, looked at, and torn at. */
const UNTUCK = film([0, {}], [0.26, { ...R(-0.02, 1.3, -0.19, -0.7, -0.55, 0.2, 0.3, 0.6), ...L(-0.12, 1.34, -0.24, 0.2, 0.9, 0.2, 0, 0.3), cL: 1, nod: 0.5, turn: 0.08, lean: 0.06 }], [0.38, { rx: -0.035, ry: 1.26, rz: -0.17, hR: 0 }], [0.58, { ...R(0.08, 1.25, -0.33, -0.6, 0.55, 0.5, 0), ...L(-0.1, 1.3, -0.22, 0.4, 0.8, 0.2, 0.3), nod: 0.44, turn: -0.06 }], [0.8, { ...R(0.08, 1.506, -0.205, -0.7, 0.45, 0.55, 0), ...L(-0.12, 1.1, -0.24, 0.6, 0.5, -0.5, 0.4), nod: 0.12, turn: -0.12 }],
  [0.94, { rx: 0.17, ry: 1.39, rz: -0.35, ru: -0.55, rv: 0.45, rw: 0.7, nod: -0.04, turn: 0.2, tilt: 0.12, twist: -0.1 }], [1.02, { rx: 0.21, ry: 1.32, rz: -0.35, twist: -0.11, nod: 0 }], [1.45, { ...R(0.14, 1.21, -0.31, -0.6, 0.6, 0.3, 0), ...L(-0.13, 1.08, -0.22, 0.6, 0.5, -0.5, 0.4), nod: 0.1, turn: 0.06, tilt: 0.02, twist: -0.02, lean: 0.06 }], [1.8, { ...POCKET, hR: 0.1, nod: 0.12, turn: -0.1 }], [2.0, { ...FREE, cL: 0, lean: REST.lean, nod: 0, turn: 0, twist: 0, tilt: 0 }]);
const untuck = once([300, 1200, 900], (h, t) => { UNTUCK(h, t); chew(h, t, 1.02, 2.2); }, {
  heard: [[0.24, 0.6, 'cloth'], [0.46, 0.5, 'cloth'], ...mouthful(0.96), [1.8, 0.3]],
  with: (x, t) => { if (t > 0.3 && t < 1.82) x.props.push({ what: 'camp-roast', hand: 'R', at: [0, 0, -0.01 + 0.03 * ramp(0.88, 0.94, t)], up: [1, 0, 0], size: Math.min(kept(t, 0.3, 1.82), 0.7 + 0.3 * ramp(0.36, 0.5, t)) }); },
});
/** Nothing in particular: the hands rubbed together, turned over and looked at. */
const busy: Act = {
  into: 320, beat: 620, out: 380, least: 1, most: 4, beats: [{ at: 0.1, what: 'grab', say: 'rubhands', k: 0.35, not: 'last' }, { at: 0.5, what: 'grab', k: 0.3 }],
  pose(h, c) {
    const k = ramp(0, 1, c.go), a = c.u * Math.PI * 4, s = Math.sin(a), w = Math.sin(c.u * Math.PI * 2);
    h.lean += 0.07 * k; h.nod += (0.4 + 0.03 * c.vary(1)) * k; h.turn = 0.05 * w * k; h.roll = 0.012 * w * k; h.px += 0.012 * w * k; h.py -= 0.006 * k;
    hand(h, 'L', [-0.045, 1.115 + 0.016 * s, -0.315 + 0.006 * w], [0.35, 0.9, -0.35], k, 0.55, 0.12 * k); hand(h, 'R', [0.045, 1.13 - 0.018 * s, -0.31], [-0.35, 0.9, -0.35], k, 0.55, 0.12 * k);
  },
};

/** A burn or a cut dressed with pitch: dabbed on warm off a stick, a pad of moss pressed over it, and a strip wound round and drawn tight in the teeth. */
const DAB = over([0, {}], [0.26, LOW], [0.33, { hR: 0, rx: 0.3, ry: 0.76, rz: 0.1, ru: 0, rv: 0.6, rw: -0.7 }], [0.55, { ...R(0.1, 0.92, -0.44, -0.75, -0.45, -0.4, 0), ...L(-0.07, 0.78, -0.58, 0.35, 0.9, 0.1, 0.2), turn: 0.1, nod: 0.1 }], [0.64, { rx: 0.045, ry: 0.9, rz: -0.43 }], [0.71, { rx: 0.075, ry: 0.94, rz: -0.43 }], [0.79, { rx: 0.03, ry: 0.895, rz: -0.46 }], [0.86, { rx: 0.06, ry: 0.93, rz: -0.45 }], [0.94, { rx: 0.035, ry: 0.9, rz: -0.42 }],
  [1.06, { ...R(0.27, 0.72, -0.35, -0.3, -0.3, -0.9, 0), turn: -0.1 }], [1.12, { hR: 0.6 }], [1.24, { ...R(0.22, 0.68, -0.04, -0.1, 0.25, -1, 0.3), ...L(-0.1, 0.77, -0.5, 0.35, 0.9, 0.1, 0.2), turn: -0.2 }], [1.3, { hR: 0.1 }], [1.46, { ...R(-0.1, 0.865, -0.38, -0.75, 0.1, -0.6, 0.35, 0.3), turn: 0.1, nod: 0.12, lean: 0 }], [1.54, { ry: 0.835, lean: 0.05 }], [1.62, { ry: 0.845 }],
  [1.7, { lean: 0, ...R(0.0, 0.9, -0.4, 0.4, 0.2, -0.9, 0.1, 0.3) }], [1.98, { ...L(-0.09, 0.79, -0.52, 0.4, 0.9, 0.1, 0), ...R(0.02, 0.88, -0.42, 0.4, 0.2, -0.9, 0) }], [2.12, { ...L(-0.06, 0.95, -0.52, 0.7, 0.7, 0, 0, 0.4), ...R(0.08, 0.95, -0.45, 0.5, 0.2, -0.8, 0), nod: 0.1, turn: 0 }], [2.24, { ...R(0.24, 0.86, -0.48, 0.7, 0.1, -0.7, 0, 0.4), nod: -0.25, turn: 0.2, tilt: 0.1 }], [2.34, { rx: 0.25, ly: 0.94, lx: -0.06, nod: -0.22, gL: 1, gR: 1 }], [2.52, { ...L(-0.09, 0.79, -0.52, 0.4, 0.9, 0.1, 0.1), ...R(-0.155, 0.8, -0.35, 0.4, 0.05, -0.9, 0.1, 0.3), nod: 0.12, turn: 0.1, tilt: 0 }], [2.74, { ly: 0.8, ...R(-0.105, 0.83, -0.46, 0.4, 0.05, -0.9, 0.1, 0.3) }], [3.15, { ...FREE, nod: 0, turn: 0, tilt: 0 }]);
const dress = once([540, 1110, 1550], (h, t) => { down(h, 'knee', there(t, 0.54, 2.6, 3.15), { lean: 0.46, nod: 0.42 }); DAB(h, t); winds(h, ramp(1.66, 1.98, t) * 1.25 + 0.1, 0.1, [-0.16, 0.78, -0.38], [0.4, 0.05, -0.9], swell(1.62, 1.74, 1.96, 2.06, t)); }, {
  low: 'knee', heard: [[0.32, 0.35, 'rummage'], [0.46, 0.5, undefined, 'shift'], [0.64, 0.4, 'cloth'], [0.79, 0.4, 'cloth'], [0.94, 0.4, 'cloth'], [1.26, 0.3, 'rummage'], [1.49, 0.4, 'twig'], [1.54, 0.8, 'grass'], [1.75, 0.6, 'cloth'], [1.9, 0.5, 'cloth'], [2.22, 1, 'cloth', 'pull'], [2.6, 0.7, 'cloth'], [2.95, 0.4, undefined, 'shift']],
  with: (x, t, h) => {
    tight(x, h, t, [[2.02, -0.075, 0.87, -0.36], [2.12, -0.005, 0.889, -0.386], [2.24, -0.005, 0.875, -0.388], [2.42, -0.03, 0.8, -0.37]], [[2.02, -0.008, 0.99, -0.27], [2.12, -0.009, 1.018, -0.275], [2.24, -0.042, 1.07, -0.267], [2.42, -0.033, 1.133, -0.3]]);
    const f = Math.min(1, Math.max(0, (t - 1.12) / 0.37)); if (t > 0.3 && t < 1.12) x.props.push({ what: 'camp-dab', hand: 'R', at: [0, 0, 0] }); else if (t >= 1.12 && t < 3.1) x.props.push({ what: 'camp-dab', at: [0.24 + 0.1 * f, mix(0.69, 0.012, f * f), -0.4 - 0.08 * f], dir: [mix(-0.3, 0.6, f), mix(-0.3, -0.02, f), -0.8], size: 1 - 0.99 * ramp(2.85, 3.1, t) });
    if (t > 1.27 && t < 1.6) x.props.push({ what: 'camp-moss', hand: 'R', at: [-0.03, -0.03, -0.01], up: [1, 0, 0] }); else if (t >= 1.6) x.props.push({ what: 'camp-moss', hand: 'L', at: [-0.01, 0.17, 0.0], dir: [0, 1, 0], up: [0.35, 0, -1], size: 1 - 0.7 * ramp(2.55, 2.7, t) });
    const n = ramp(1.66, 1.98, t) * 1.25; for (let i = 0; i < 2; i++) if (n > i * 0.6 + 0.1) x.props.push({ what: 'camp-wrap', hand: 'L', at: [-0.028, 0.16 + i * 0.035, 0.004], size: (0.92 + 0.08 * ramp(i * 0.6 + 0.1, i * 0.6 + 0.6, n)) * sleeved(i + 1, 2.5, t) });
    if (t > 1.63 && t < 2.5) x.props.push({ what: 'camp-roll', hand: 'R', at: [-0.01, 0, -0.05], size: 0.6 * ramp(1.62, 1.72, t) + 0.01 - 0.4 * ramp(2.0, 2.4, t) });
  },
});

// ---- Sitting down to something

/** Off with the pack and down, as it's heard; and up from it (from `a` of the way through leaving), and on with it. */
const DOFF: Beat[] = [{ at: 0.05, what: 'pull', say: 'buckle', k: 0.6 }, { at: 0.18, what: 'pull', say: 'pack', k: 0.5 }, { at: 0.42, what: 'place', say: 'pack', k: 1 }, { at: 0.78, what: 'shift', k: 0.7 }];
const don = (a: number): Beat[] => ([[0.25, 'shift', 0.5], [0.55, 'pull', 0.5, 'pack'], [0.88, 'place', 0.8, 'pack'], [0.96, 'pull', 0.6, 'buckle']] as const).map(([u, what, k, say]) => ({ at: a + (1 - a) * u, what, k, say }));
/** The right hand up to the pack's strap, and down with it by the top as it's stood there. */
const strap = (x: number, y: number, z: number, g = 1): Part => ({ ...R(x, y, z, -0.85, 0.2, 0.4, 0.15), gR: g });
/** Down onto the ground by way of your haunches, a hand behind you for the last of it; the pack's off your shoulder and stood by you before that. Played backward it's getting up. `k`: 0 standing, 1 sat, as `as` has you. */
const SIT = (as: Part): Film => film([0, {}], [0.1, strap(0.17, 1.26, -0.08, 0.8)], [0.2, { ...strap(0.36, 1.16, 0.08), off: 0.35, lean: 0.42, nod: 0.3, turn: -0.22, twist: -0.16, py: 0.89, pz: 0.07, roll: -0.05, fxL: -0.15, fzL: -0.06, fxR: 0.16, fzR: 0.03, kL: 0.25, kR: 0.28 }], [0.42, { ...strap(0.5, 0.66, 0.08), off: 1, lean: 0.84, nod: 0.24, turn: -0.1, twist: -0.12, py: 0.6, pz: 0.12, roll: -0.03, kL: 0.4, kR: 0.48, uL: 0.35, uR: 0.3, fpL: 0.22, fpR: 0.4, ppitch: -0.1 }],
  [0.5, { gR: 1, ry: 0.64 }], [0.56, { hR: 0.5, gR: 0.7 }], [0.62, { gL: 0.8 }], [0.65, { gR: 0 }], [0.66, { ...L(-0.33, 0.1, 0.2, 0.6, 0, -0.8, 0.8), lean: 0.66, py: 0.3, pz: 0.21, twist: 0.12, roll: 0.05, turn: 0, fpL: 0.1, fpR: 0.15, ppitch: -0.2 }], [0.8, { gL: 1, ly: 0.05, lean: 0.42, py: 0.19, pz: 0.24, twist: 0.08, roll: 0.04, ppitch: -0.26 }],
  [1, { off: 1, gL: 0, py: 0.165, pz: 0.22, twist: 0, roll: 0, turn: 0, fpL: 0, fpR: 0, ppitch: -0.22, ...as }]);
/** Knees drawn up before you; or legs crossed. */
const UP: Part = { lean: 0.26, nod: 0.3, fxL: -0.12, fzL: -0.3, fxR: 0.14, fzR: -0.36, faL: 0.2, faR: 0.25, kL: 0.42, kR: 0.5, uL: 0.85, uR: 0.8, vL: 0.8, vR: 0.8 }, CROSSED: Part = { lean: 0.42, nod: 0.36, fxL: 0.1, fzL: -0.17, fxR: -0.12, fzR: -0.3, faL: 0.9, faR: 0.9, kL: 1.2, kR: 1.2, uL: 0.3, uR: 0.3, vL: 0.35, vR: 0.35 };
const upright = SIT(UP), crossed = SIT(CROSSED);
/** Hands laid on what the film has them at, `k` of the way over from there. */
const lift = (h: Hold, s: 'L' | 'R', at: V, thumb: V, k: number, open = 0, out = 0) => { const r = s === 'L' ? 'l' : 'r', T = h as Record<string, number>, g = T['g' + s], a: V = [T[r + 'x'], T[r + 'y'], T[r + 'z']], b: V = [T[r + 'u'], T[r + 'v'], T[r + 'w']], j = k / Math.max(1e-6, k + g * (1 - k)); hand(h, s, between(a, at, j), between(b, thumb, j), Math.max(g, k), mix(T['h' + s], open, k), out * k); };
/** The journal on your knees: a line, and another; the pencil to your lips while you look for the word; and on. */
const write: Act = {
  into: 1000, beat: 860, out: 1500, least: 2, most: 2, low: 'sit', start: [...DOFF, { at: 0.9, what: 'grab', say: 'leaf', k: 0.9 }],
  beats: [{ at: 0.02, what: 'pull', say: 'paper', k: 0.35, only: 'first' }, { at: 0.64, what: 'pull', say: 'paper', k: 0.2, only: 'first' }, { at: 0.9, what: 'pull', say: 'paper', k: 0.25, only: 'last' }], end: [{ at: 0.06, what: 'place', say: 'leaf', k: 1 }, ...don(0.24)],
  pose(h, c, x) {
    const leave = ramp(0.1, 0.32, c.over), k = c.over ? 1 - ramp(0.25, 0.5, c.over) : ramp(0.72, 1, c.go), think = c.n % 2 ? swell(0.3, 0.45, 0.8, 0.98, c.u) * (1 - leave) : 0;
    upright(h, c.over ? 1 - ramp(0.24, 1, c.over) : c.go);
    // Along the line in little loops, and quickly back to the next.
    const second = c.n % 2 > 0, across = path(c.u, second ? [[0, 0.62], [0.24, 1], [1, 1]] : [[0, 0], [0.42, 1], [0.52, 1], [0.66, 0], [1, 0.62]])[0], row = second ? 1 : ramp(0.5, 0.66, c.u), wig = Math.sin(c.t * 62) * (1 - think) * (c.u < 0.44 || c.u > 0.66 ? 1 : 0.2);
    const px = -0.045 + 0.1 * across, py = 0.524 - 0.02 * row + 0.004 * wig;
    lift(h, 'L', [-0.13, 0.43, -0.2], [0.3, 0.75, -0.6], k, 0.25, 0.1);
    lift(h, 'R', between([px + 0.06, py + 0.02, -0.2 + 0.015 * row + 0.004 * wig], [0.022, 0.728, -0.08], think), between([-0.5, -0.45, -0.75], [-0.75, 0.25, 0.6], think), k, 0.15, 0.15);
    h.nod += 0.3 * k * (1 - think) - 0.18 * think; h.turn += 0.32 * think + 0.05 * (across - 0.5) * k * (1 - think); h.lean += 0.05 * k * (1 - think) - 0.02 * think; h.roll += 0.02 * think;
    if (k > 0.05) {
      const born = ramp(0, 0.25, c.t), open = (c.over ? 1 - ramp(0.02, 0.2, c.over) : Math.min(ramp(0.82, 1, c.go), ramp(0.1, 0.4, c.t))) * 3.0, tilt = 0.62, size = (0.3 + 0.7 * ramp(0.05, 0.4, k)) * born, A: V = between([-0.09, 0.62, -0.1], [-0.01, 0.445, -0.215], ramp(0.1, 0.8, k)), dir: V = [0, Math.sin(tilt), -Math.cos(tilt)], n: V = [0, Math.cos(tilt), Math.sin(tilt)], a = 3.0 - open;
      x.props.push({ what: 'camp-leaves', at: A, dir, up: [0.06, n[1], n[2]], size }, { what: 'camp-leaf', at: A, dir, up: [Math.sin(a), n[1] * Math.cos(a), n[2] * Math.cos(a)], size }); if (c.go > 0.9 || c.over) x.props.push({ what: 'camp-pencil', hand: 'R', at: [-0.01, 0, -0.03], size: c.over ? 1 - ramp(0.12, 0.3, c.over) + 0.01 : ramp(0.88, 0.98, c.go) * born });
    }
  },
};
/** Patience: legs crossed, the pack of cards in the left hand, one after another turned up and laid along the row; then all of it swept together. */
const cards: Act = {
  into: 1000, beat: 400, out: 1600, least: 5, most: 5, low: 'sit', start: [...DOFF, { at: 0.9, what: 'grab', say: 'leaf', k: 0.6 }], beats: [{ at: 0.1, what: 'grab', say: 'leaf', k: 0.4 }, { at: 0.54, what: 'place', say: 'leaf', k: 0.9 }], end: [{ at: 0.05, what: 'pull', say: 'paper', k: 0.9 }, { at: 0.27, what: 'grab', say: 'leaf', k: 0.5 }, ...don(0.3)],
  pose(h, c, x) {
    const k = c.over ? 1 - ramp(0.3, 0.5, c.over) : ramp(0.72, 1, c.go), sweep = ramp(0.03, 0.2, c.over), up = ramp(0.2, 0.32, c.over), DECK: V = [-0.13, 0.36, -0.36], spot = (n: number): V => [-0.115 + 0.074 * n, 0.006, -0.455 + 0.012 * Math.sin(n * 2.3)];
    crossed(h, c.over ? 1 - ramp(0.3, 1, c.over) : c.go);
    const at = spot(c.n), S = path(c.u, [[0, 0], [0.12, 0], [0.52, 1], [0.62, 1], [1, 0]])[0], arc = Math.sin(Math.PI * S) * 0.05, above: V = [at[0] + 0.03, 0.075, at[2] + 0.055], home: V = [DECK[0] + 0.07, DECK[1] + 0.05, DECK[2] + 0.01];
    const p = between(home, above, S), away = between(above, [-0.05, 0.08, -0.4], sweep); p[1] += arc;
    lift(h, 'L', between(DECK, [-0.17, 0.25, -0.46], sweep), [0.35, 0.25, -0.9], k, 0.2, 0.1); lift(h, 'R', c.over ? between(between(p, [0.2, 0.075, -0.42], ramp(0, 0.05, c.over)), between(away, [0.1, 0.4, -0.3], up), ramp(0.02, 0.1, c.over)) : p, between([-0.75, 0.1, -0.65], [-0.9, -0.1, -0.4], S), k, 0.3, 0.15);
    h.lean += (0.46 + 0.06 * Math.max(S, swell(0, 0.05, 0.16, 0.24, c.over))) * k * (1 - up); h.nod += 0.12 * k; h.turn += (-0.12 * (at[0] + 0.1) * 4 * S + 0.12 * (1 - S)) * k; h.twist += 0.06 * S * k; h.roll += 0.01 * c.vary(1) * k;
    if (k > 0.03 && up < 1) x.props.push({ what: 'camp-deck', hand: 'L', at: [0.02, -0.03, -0.02], dir: [0, 0, -1], up: [1, 0.5, 0], size: (0.35 + 0.65 * ramp(0.03, 0.3, k)) * ramp(0, 0.25, c.t) });
    for (let n = 0; n <= c.n; n++) { const laid = n < c.n || c.over > 0 || c.u > 0.54, s = spot(n); if (laid && up < 0.85) x.props.push({ what: n % 2 ? 'camp-red' : 'camp-black', at: between(between(s, [-0.1 + n * 0.004, 0.008 + n * 0.002, -0.46], sweep), [-0.1, 0.3, -0.42], up), dir: [0.06 * Math.sin(n * 5), 0, -1], size: 1 - 0.6 * up }); else if (!laid && c.u > 0.1 && c.go >= 1) x.props.push({ what: n % 2 ? 'camp-red' : 'camp-black', hand: 'R', at: [-0.045, -0.05, -0.03], dir: [0.2, 0.3, -1], up: [-1, 0.2, 0] }); }
  },
};
/** Which way along the harmonica each note of it lies, low to high: the first bars of an old valley song, four to a stroke. */
const TUNE = [-1, 0, 1, 1, 0.6, 0, 0.6, 0];
/** The harmonica in both hands, slid along the lips from note to note, one hand fanning it; swaying, and a foot keeping time. */
const harmonica: Act = {
  into: 1000, beat: 960, out: 1300, least: 2, most: 2, low: 'sit', spot: [0, 0.1, -1.15], fire: true, start: DOFF, beats: [0, 0.25, 0.5, 0.75].map((at) => ({ at, what: 'strike' as const, k: 0.5 })), end: don(0.14),
  pose(h, c, x) {
    const k = c.over ? 1 - ramp(0.16, 0.4, c.over) : ramp(0.7, 1, c.go), a = c.u * Math.PI * 2, q = (c.n % 2 + c.u) * 4, i = Math.min(7, Math.floor(q)), tune = mix(TUNE[i], TUNE[i + 1] ?? 0, ramp(0.6, 1, q - i)), sway = Math.sin(a) * (0.8 + 0.2 * c.vary(1)), fan = Math.max(0, Math.sin(a * 4)) * swell(0.35, 0.5, 0.85, 1, c.u);
    upright(h, c.over ? 1 - ramp(0.14, 1, c.over) : c.go);
    h.roll += 0.055 * sway * k; h.twist += 0.03 * sway * k; h.lean += (0.14 + 0.025 * Math.cos(a * 2)) * k; h.nod += (0.04 + 0.04 * Math.sin(a * 2 + 0.6) + 0.02 * Math.cos(q * Math.PI * 2)) * k; h.tilt = 0.06 * sway * k; h.turn += 0.1 * tune * k;
    const mx = 0.008 - 0.029 * sway + 0.024 * tune, y = 0.688, z = -0.086; // at the lips, wherever the sway has taken them
    for (const s of ['L', 'R'] as const) { const m = s === 'L' ? -1 : 1; lift(h, s, [mx + m * (0.052 + (m > 0 ? 0.03 * fan : 0)), y - 0.012 + (m > 0 ? 0.012 * fan : 0), z - 0.03 - (m > 0 ? 0.03 * fan : 0)], [-m * 0.55, 0.45, 0.6], k, m > 0 ? 0.35 + 0.5 * fan : 0.3, 0.1); }
    h.fpR += (-0.2 + 0.2 * Math.abs(Math.sin(a + 0.2)) ** 0.7) * k; // (heel down, toes up between the beats)
    if (k > 0.04) x.props.push({ what: 'camp-harp', hand: 'L', at: [0.028, -0.004, -0.045], dir: [-0.2, 0.75, -0.6], up: [0.6, 0.6, 0.5], size: (0.4 + 0.6 * ramp(0.04, 0.3, k)) * ramp(0, 0.25, c.t) });
  },
};
/** The little figure stood on the ground across from you, turned till it's looking your way; and told about it, with a hand to help. */
const talk: Act = {
  into: 860, beat: 940, out: 1900, least: 1, most: 1, low: 'sit', start: DOFF, beats: [{ at: 0.36, what: 'place', say: 'stack', k: 0.15 }], end: [{ at: 0.43, what: 'grab', say: 'cloth', k: 0.5 }, ...don(0.4)],
  pose(h, c, x) {
    const t = c.over ? 0.94 + 1.9 * c.over : 0.94 * c.u, k = c.over ? 1 - ramp(0.42, 0.62, c.over) : ramp(0.62, 0.95, c.go), S: V = [0.03, 0, -0.5], B: V = [0.02, 0.62, -0.08];
    crossed(h, c.over ? 1 - ramp(0.4, 1, c.over) : c.go);
    const [rx, ry, rz, ru, rv, rw, open] = path(t, [[0, B[0], B[1], B[2], -0.6, 0.7, 0.2, 0.1], [0.32, 0.07, 0.1, -0.46, -0.55, 0.75, -0.35, 0.05], [0.42, 0.08, 0.1, -0.45, -0.6, 0.6, -0.5, 0.25], [0.5, 0.08, 0.11, -0.45, -0.4, 0.8, -0.3, 0.2], [0.62, 0.17, 0.3, -0.38, -0.1, 0.8, -0.6, 0.6], [0.86, 0.22, 0.45, -0.33, 0.75, 0.55, -0.35, 0.85], [1.05, 0.27, 0.4, -0.36, 0.85, 0.4, -0.3, 0.9], [1.25, 0.17, 0.48, -0.33, 0.6, 0.65, -0.4, 0.8], [1.45, 0.1, 0.3, -0.45, -0.3, 0.8, -0.4, 0.5], [1.68, 0.07, 0.1, -0.46, -0.55, 0.75, -0.35, 0.3], [1.76, 0.07, 0.1, -0.46, -0.55, 0.75, -0.35, 0.05], [2.05, B[0], B[1], B[2], -0.6, 0.7, 0.2, 0.1]]);
    lift(h, 'R', [rx, ry, rz], [ru, rv, rw], k, open, 0.1); lift(h, 'L', [-0.24, 0.31, -0.2], [0.8, 0.1, -0.6], k, 0.6, 0.1);
    const low = swell(0.1, 0.32, 0.5, 0.75, t) + swell(1.4, 1.66, 1.8, 2.05, t), say = swell(0.7, 0.85, 1.35, 1.5, t); h.lean += (0.36 * low + 0.06) * k; h.nod += (0.1 * low + 0.05 * Math.sin(t * 13) * say) * k; h.turn += (-0.05 + 0.1 * Math.sin(t * 5) * say) * k; h.tilt += 0.09 * say * k; h.roll += 0.03 * say * k;
    // In the hand till it's stood there, then turned a little by the shoulders.
    if (k > 0.05) { const stood = t > 0.34 && t < 1.74, turn = 0.5 * (1 - ramp(0.38, 0.5, t)); x.props.push(stood ? { what: 'camp-figure', at: S, dir: [Math.sin(turn), 0, -Math.cos(turn)] } : { what: 'camp-figure', hand: 'R', at: [-0.04, -0.02, -0.02], dir: [0.4, -0.6, -0.3], up: [0.1, 0.4, -1], size: (0.4 + 0.6 * ramp(0.05, 0.4, k)) * ramp(0, 0.25, c.t) }); }
  },
};
/** Waiting for it to blow over: knees up, arms round them; hands blown into and rubbed; and the head lifted to hear whether it's easing. */
const wait: Act = {
  into: 1000, beat: 850, out: 1200, least: 2, most: 2, low: 'sit', start: DOFF, beats: [{ at: 0.24, what: 'reach', say: 'breathcalm', k: 0.9, only: 'first' }, { at: 0.48, what: 'grab', say: 'rubhands', k: 0.6, only: 'first' }, { at: 0.4, what: 'reach', k: 0.3, only: 'last' }], end: don(0.1),
  pose(h, c) {
    const k = c.over ? 1 - ramp(0.1, 0.35, c.over) : ramp(0.7, 1, c.go), t = c.n + c.u, blow = swell(0.05, 0.25, 0.85, 1.1, t), hark = swell(1.05, 1.3, 1.85, 2.2, t), rub = Math.sin(c.t * 24) * swell(0.35, 0.5, 0.8, 0.95, t), rock = Math.sin(c.t * 2.6);
    upright(h, c.over ? 1 - ramp(0.1, 1, c.over) : c.go);
    h.lean += (0.16 + 0.03 * rock - 0.1 * hark) * k; h.nod += (0.12 * blow - 0.34 * hark) * k; h.turn += (0.5 * hark * Math.min(1, t)) * k; h.tilt += 0.06 * hark * k; h.roll += 0.015 * rock * k;
    const r = 0.013 * rub; // (one hand round the other's wrist, between whiles)
    lift(h, 'L', between([0.035, 0.49 - r, -0.325], [-0.045, 0.7 - r, -0.27], blow), between([0.75, 0.45, -0.45], [0.6, 0.6, -0.4], blow), k, mix(0.1, 0.35, blow), 0.1); lift(h, 'R', between([0.02, 0.455 + r, -0.405], [0.045, 0.7 + r, -0.27], blow), between([-0.75, 0.35, -0.55], [-0.6, 0.6, -0.4], blow), k, mix(0.55, 0.4, blow), 0.1);
  },
};

// ---- The pack, and wood on the shoulder

const PELVIS = BONES[BONE.pelvis].at, SPINE = BONES[BONE.spine].at.clone().sub(PELVIS), CHEST = BONES[BONE.chest].at.clone().sub(BONES[BONE.spine].at), _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _l = new THREE.Quaternion(), _e = new THREE.Euler();
/** Where the logs you carry lie as you stand like `h`, reckoned as people.ts does it: a load taken up ends just there, and one let down begins there. */
function onShoulder(h: Hold): { at: V; dir: V; up: V } {
  _p.copy(SPINE).applyQuaternion(_q.setFromEuler(_e.set(-h.ppitch - h.lean * 0.3, h.pyaw, h.proll, 'YXZ'))).add(_a.set(h.px, h.py, h.pz)).add(_a.copy(CHEST).applyQuaternion(_q.setFromEuler(_e.set(-h.lean * 0.62, mix(h.pyaw, h.twist, 0.5), h.roll * 0.5, 'YXZ'))));
  _q.setFromEuler(_e.set(-h.lean, h.twist, h.roll, 'YXZ')); _l.setFromEuler(_e.set(0.05 - h.lean * 0.12, h.twist, h.roll * 0.4, 'YXZ'));
  const at = _p.add(_a.copy(RESTS).applyQuaternion(_q)).sub(_a.copy(RESTS).applyQuaternion(_l)); _a.set(0, 0, -1).applyQuaternion(_l); _b.set(0, 1, 0).applyQuaternion(_l);
  return { at: [at.x, at.y, at.z], dir: [_a.x, _a.y, _a.z], up: [_b.x, _b.y, _b.z] };
}
/** The left hand over the front of the logs on that shoulder, as it's carried. */
const HOLDS_L: Part = { ...L(HOLDS.x, 1.2 + HOLDS.y, 0.01 + HOLDS.z, 1, 0.1, 0.35, 0.45), cL: 1 };
/** Up with the wood: down beside it with the legs, both arms round; up onto the thigh; a breath; and a heave from the hips that puts it on the shoulder as you duck under. */
const HOIST = film([0, {}], [0.28, { lean: 0.6, nod: 0.3, turn: 0.35, twist: 0.4, py: 0.8, pz: 0.08, fxL: -0.17, fzL: -0.02, fxR: 0.18, fzR: -0.1, kL: 0.2, kR: 0.45, ...L(-0.42, 0.62, -0.05, 0.2, -0.3, -0.9, 0.5), ...R(0.0, 0.62, -0.4, -0.5, -0.2, -0.85, 0.5) }],
  [0.5, { lean: 1.02, nod: 0.12, turn: 0.35, twist: 0.6, roll: 0.14, py: 0.48, pz: 0.12, kL: 0.28, kR: 0.55, uL: 0.3, uR: 0.3, fpL: 0.15, fpR: 0.35, ...L(-0.41, 0.15, 0.0, 0, 0, -1, 0.3), ...R(-0.23, 0.18, -0.36, 0, 0, -1, 0.3) }], [0.6, { lean: 1.0, py: 0.48, twist: 0.58, hL: 0.2, hR: 0.2 }],
  [0.84, { lean: 0.42, nod: 0.3, turn: 0.2, twist: 0.3, roll: -0.03, py: 0.87, pz: 0.04, fpL: 0, fpR: 0, ...L(-0.38, 0.72, -0.02, 0, 0.1, -1, 0.2), ...R(-0.12, 0.77, -0.37, 0.1, 0, -1, 0.2) }], [0.94, { lean: 0.44, py: 0.85, twist: 0.32, ly: 0.71, ry: 0.75 }],
  [1.1, { cL: 0, lean: 0.05, nod: -0.05, turn: 0.05, twist: 0.12, roll: -0.12, tilt: -0.22, py: 0.965, pz: -0.03, ...L(-0.36, 1.2, -0.2, 0.3, 0.2, -0.9, 0.3), ...R(-0.16, 1.24, -0.5, 0.4, 0, -0.9, 0.2) }], [1.22, { lean: 0.16, nod: 0.05, twist: -0.02, turn: -0.03, roll: 0.09, tilt: -0.12, py: 0.915, pz: 0.02, ...HOLDS_L, ...R(-0.13, 1.42, -0.46, 0.5, 0, -0.85, 0.2) }],
  [1.38, { lean: 0.2, py: 0.955, roll: 0.03, gL: 1, cL: 1, gR: 1, ...R(-0.1, 1.42, -0.42, 0.5, 0, -0.85, 0.3) }], [1.48, { py: 0.925, roll: 0.07, tilt: -0.08 }], [1.6, { py: 0.95, lean: 0.17, gR: 0.8 }], [2.02, { py: REST.py, lean: REST.lean + 0.02, roll: 0.05, tilt: 0, twist: 0, nod: 0, turn: 0.06, pz: 0, gL: 1, cL: 1, gR: 0, hR: 0.45, hL: 0.45, kL: REST.kL, kR: REST.kR, uL: 0, uR: 0, fxL: REST.fxL, fzL: REST.fzL, fxR: REST.fxR, fzR: REST.fzR }]);
const HEAPED: V = [-0.14, -0.18, -0.2], THIGH: V = [-0.0, 0.47, -0.2];
/** Where the wood lies as you take it up or put it down: along your left side. */
const BESIDE = { spot: [-0.42, 0.1, -0.12], toward: [-1, 0] } as const;
/** The logs as they're on the shoulder (carry.ts), each by its kind and its place among them; those on top come down on the rest with a `hop`. */
const wooden = (x: Hands, logs: readonly string[], at: V, dir: V, up: V, hop: number) => logs.forEach((k, i) => x.props.push({ what: `camp-log-${k}-${i}`, at: i > 1 && hop ? [at[0], at[1] + hop, at[2]] : at, dir, up }));
const THREE_LOGS = ['log', 'log', 'log'];
const hoist = (logs: readonly string[]) => once([480, 1120, 420], HOIST, {
  ...BESIDE,
  heard: [[0.46, 0.6, 'logroll'], [0.62, 0.6, 'leaf', 'free'], [0.86, 0.35, 'stack'], [1.0, 0.7, 'cloth', 'swing'], [1.2, 0.7, 'stack', 'place'], [1.25, 0.5, 'pack'], [1.5, 0.5, 'cloth']],
  with(x, t, h) {
    // Half in the snow or the litter till you've hold of it.
    const S = onShoulder(h), low: V = [HEAPED[0], HEAPED[1] - 0.3 * (1 - ramp(0, 0.34, t)), HEAPED[2]], a = between(low, THIGH, ramp(0.56, 0.84, t)), k = ramp(0.94, 1.2, t), at = between(a, S.at, k); at[0] -= 0.09 * Math.sin(Math.PI * k); at[1] += 0.05 * Math.sin(Math.PI * k);
    const dir = between([0.1, 0.02 + 0.12 * swell(0.56, 0.7, 0.8, 0.95, t), -1], S.dir, k), up = between([0.03, 1, 0], S.up, k), hop = 0.03 * bump(0.9, 0.04, t) + 0.045 * bump(1.25, 0.05, t); wooden(x, logs, at, dir, up, hop);
  },
});
/** And down with it: a shrug that lets it off the shoulder into both arms, down with the knees, and let go the last hand's breadth. */
const UNLOADS: [number, Part][] = [[0, { ...HOLDS_L, lean: REST.lean + 0.02, roll: 0.05, turn: 0.06 }], [0.2, { gL: 1, cL: 1, ...R(-0.12, 1.42, -0.45, 0.5, 0, -0.85, 0.3), py: 0.93, lean: 0.12, roll: 0.02, tilt: -0.16, turn: 0.1, twist: 0.06 }],
  [0.42, { ...L(-0.4, 0.95, -0.05, 0, 0.1, -1, 0.2), ...R(-0.14, 0.98, -0.42, 0.1, 0, -1, 0.2), cL: 0, py: 0.88, lean: 0.3, roll: 0.14, tilt: 0, twist: 0.3, turn: 0.25, nod: 0.3 }], [0.68, { ...L(-0.41, 0.2, 0.0, 0, 0, -1, 0.3), ...R(-0.23, 0.23, -0.36, 0, 0, -1, 0.3), cL: 0, py: 0.49, pz: 0.12, lean: 1.0, twist: 0.6, roll: 0.14, turn: 0.35, nod: 0.14, fxL: -0.17, fzL: -0.02, fxR: 0.18, fzR: -0.1, kL: 0.28, kR: 0.55, uL: 0.3, uR: 0.3, fpL: 0.15, fpR: 0.35 }],
  [0.78, { lean: 0.94, py: 0.54, ly: 0.27, ry: 0.3, hL: 0.7, hR: 0.7 }], [0.9, { ...L(-0.32, 0.5, -0.14, 0.2, 0.2, -1, 0.6), ...R(-0.06, 0.52, -0.34, -0.2, 0.2, -1, 0.6) }], [1.05, { py: 0.88, pz: 0.05, lean: 0.4, twist: 0.2, roll: 0.02, turn: 0.2, fpL: 0, fpR: 0, ...L(-0.2, 0.72, -0.3, 0.4, 0.5, -0.8, 0.5), ...R(0.1, 0.74, -0.32, -0.4, 0.5, -0.8, 0.5) }],
  [1.22, { ...L(-0.05, 1.0, -0.33, 0.5, 0.6, -0.5, 0.8), ...R(0.07, 1.02, -0.33, -0.5, 0.6, -0.5, 0.8), lean: 0.12, py: 0.955, twist: 0, nod: 0.3, turn: 0 }], [1.32, { ly: 0.93, ry: 1.07 }], [1.42, { ly: 1.04, ry: 0.95 }], [1.65, { gL: 0, gR: 0, lean: -0.06, nod: -0.12, roll: -0.04, py: 0.968, sL: -0.12, sR: -0.1 }],
  [2.05, { ...FREE, lean: REST.lean, nod: 0, roll: 0, py: REST.py, pz: 0, sL: REST.sL, sR: REST.sR, kL: REST.kL, kR: REST.kR, uL: 0, uR: 0, fxL: REST.fxL, fzL: REST.fzL, fxR: REST.fxR, fzR: REST.fzR }]];
const LETS_DOWN: Heard[] = [[0.19, 0.6, 'cloth'], [0.38, 0.35, 'logroll'], [0.71, 1, 'logdrop', 'strike'], [0.8, 0.6, 'logdrop', 'place']], UNLOAD = film(...UNLOADS);
const unload = (logs: readonly string[]) => once([200, 900, 950], UNLOAD, {
  ...BESIDE, stays: 6000, heard: [...LETS_DOWN, [1.28, 0.7, 'rubhands']],
  with(x, t, h) { const S = onShoulder(h), k = ramp(0.2, 0.44, t), g = ramp(0.44, 0.71, t), at = between(between(S.at, [-0.05, 0.68, -0.2], k), HEAPED, g); at[0] -= 0.1 * Math.sin(Math.PI * k); const dir = between(S.dir, [0.1 + 0.05 * g, 0, -1], k), up = between(S.up, [0.03, 1, 0], k); wooden(x, logs, at, dir, up, 0.05 * bump(0.76, 0.05, t)); },
});
/** Your things into the pack: a hide pushed down in it, a bag of food on top of that, the lid leant on; then up onto the hip by the strap, and round. For a moment you only stand there under it. */
const LOADS: [number, Part][] = [[0, {}], [0.16, { off: 0.2, lean: 0.3, nod: 0.25, turn: -0.35, twist: -0.3, py: 0.9 }], [0.38, { off: 1, lean: 0.75, nod: 0.12, turn: -0.4, twist: -0.6, pyaw: -0.3, roll: -0.08, py: 0.6, pz: 0.06, px: 0.03, fxL: -0.15, fzL: -0.14, faL: -0.2, fxR: 0.2, fzR: 0.06, faR: 0.5, kL: 0.2, kR: 0.55, uL: 0.3, uR: 0.3, fpL: 0.35, fpR: 0.15, ...L(-0.02, 0.35, -0.36, 0.7, 0, -0.7, 0.5), ...R(0.52, 0.66, 0.02, -1, 0, 0.1, 0.4) }],
  [0.48, { ...L(0.02, 0.13, -0.33, 0.8, 0, -0.6, 0.2), ...R(0.52, 0.64, 0.02, -0.7, 0, 0.7, 0.3), lean: 1.04, turn: -0.1, twist: -0.44, py: 0.46 }], [0.64, { ...L(0.42, 0.8, 0.0, 0.8, 0, 0.5, 0.2), lean: 0.62, turn: -0.5, twist: -0.8, py: 0.64, rx: 0.6, ry: 0.66, rz: 0.12 }], [0.74, { ...L(0.46, 0.64, 0.08, 0.8, 0, 0.5, 0.4), py: 0.6, lean: 0.7, ...R(0.42, 0.42, -0.2, -0.7, 0, -0.7, 0.4), turn: -0.3, twist: -0.7 }],
  [0.82, { ...R(0.3, 0.21, -0.32, -0.6, 0, -0.8, 0.1), ...L(0.36, 0.62, -0.04, 0.8, 0, 0.5, 0.5), lean: 0.98, turn: -0.2, twist: -0.5, py: 0.49 }], [0.95, { ...R(0.54, 0.82, 0.04, -0.8, 0, 0.5, 0.2), lean: 0.6, turn: -0.5, twist: -0.8, py: 0.64 }], [1.06, { ...R(0.55, 0.62, 0.12, -0.8, 0, 0.5, 0.6), ...L(0.46, 0.67, 0.08, 0.8, 0, 0.5, 0.7), lean: 0.82, py: 0.58, off: 1 }],
  [1.14, { off: 1, lean: 0.86, py: 0.56, ly: 0.6, lx: 0.42 }], [1.32, { off: 0.62, lean: 0.4, py: 0.84, twist: -0.5, turn: -0.3, roll: -0.12, pyaw: -0.2, fpL: 0, fpR: 0, px: 0.02, pz: 0.02, ...L(0.22, 0.72, -0.12, 0.8, 0.2, 0.5, 0.3), ...strap(0.5, 0.96, 0.08) }], [1.4, { ...strap(0.47, 1.03, 0.07), off: 0.56, py: 0.81, lean: 0.42, gL: 0.8 }], [1.48, { cL: 0, cR: 0 }], [1.62, { ...strap(0.17, 1.28, -0.08), off: 0.02, py: 0.95, lean: 0.34, twist: 0.22, turn: 0, roll: 0.09, pyaw: 0.05, nod: 0.05, gL: 0.2 }],
  [1.7, { off: 0, py: 0.9, lean: 0.42, twist: 0.05, roll: 0, nod: -0.05, gL: 1, gR: 1, cL: 1, cR: 1, lx: -0.125, ly: 1.27, lz: -0.165, lu: 0.1, lv: 1, lw: -0.1, rx: 0.125, ry: 1.27, rz: -0.165, ru: -0.1, rv: 1, rw: -0.1, hL: 0.2, hR: 0.2, kR: 0.3 }], [1.84, { py: 0.965, lean: 0.24, ly: 1.24, ry: 1.24 }], [1.95, { py: 0.925, lean: 0.27 }], [2.3, { ...FREE, gL: 1, gR: 1, cL: 1, cR: 1, py: REST.py, lean: REST.lean, twist: 0, pyaw: 0, nod: 0, px: 0, pz: 0, fxL: REST.fxL, fzL: REST.fzL, faL: REST.faL, fxR: REST.fxR, fzR: REST.fzR, faR: REST.faR, kL: REST.kL, kR: REST.kR, uL: 0, uR: 0 }]];
/** With no hide, or no food, to go in: the left hand only holds the pack's mouth open meanwhile, or the right goes straight to the lid. */
const load = (hide: boolean, food: boolean) => once([460, 1200, 640], film(...LOADS.flatMap(([t, p]): [number, Part][] => (!hide && t === 0.64 ? [[0.62, { ...L(0.46, 0.64, 0.08, 0.8, 0, 0.5, 0.4), lean: 0.86, turn: -0.35, twist: -0.6, py: 0.55 }]] : !hide && (t === 0.48 || t === 0.74) || !food && (t === 0.82 || t === 0.95) ? [] : [[t, p]]))), {
  spot: [0.18, 0.1, -0.36], toward: [0, -1],
  heard: [[0.05, 0.6, 'buckle'], [0.16, 0.5, 'pack'], [0.38, 1, 'pack', 'place'], ...(hide ? [[0.48, 0.7, 'cloth'], [0.7, 1, 'rummage']] : []) as Heard[], ...(food ? [[0.82, 0.4, 'cloth'], [1.02, 0.8, 'rummage']] : []) as Heard[], [1.12, 0.6, 'buckle'], [1.24, 0.7, 'pack', 'pull'], [1.65, 1, 'pack', 'place'], [1.78, 0.6, 'buckle'], [1.84, 0.3, 'rope', 'pull']],
  with(x, t) {
    const dig = 1 - ramp(0, 0.3, t); // what's to go in lies there, sunk in a little
    const a = path(t, [[0, 0.04, 0.07, -0.33], [0.49, 0.04, 0.07, -0.33], [0.64, 0.44, 0.76, 0.03], [0.76, 0.5, 0.5, 0.1]]), b = path(t, [[0, 0.32, 0.075, -0.33], [0.83, 0.32, 0.075, -0.33], [0.95, 0.52, 0.72, 0.05], [1.07, 0.52, 0.5, 0.12]]);
    if (hide && t < 0.78) x.props.push({ what: 'camp-hide', at: [a[0], a[1] - 0.25 * dig, a[2]], dir: [1, 0, 0.3 + ramp(0.5, 0.64, t)], size: 1 - 0.3 * ramp(0.64, 0.76, t) }); if (food && t < 1.09) x.props.push({ what: 'camp-sack', at: [b[0], b[1] - 0.3 * dig, b[2]], size: 1 - 0.3 * ramp(0.95, 1.07, t) });
  },
});
/** The straps eased off, the pack swung round and down to stand by you; and the shoulders rolled, that float up without it. Then on with it again, hardly anything in it now. */
const EASES: [number, Part][] = [[0, {}], [0.2, { ...L(-0.12, 1.3, -0.165, 0.1, 1, -0.1, 0.2), ...R(0.12, 1.31, -0.165, -0.1, 1, -0.1, 0.2), cL: 1, cR: 1, lean: 0.14, py: 0.935, nod: 0.1 }], [0.3, { gL: 1, gR: 1, cR: 1, rx: 0.12, ry: 1.31, rz: -0.165, off: 0.04, py: 0.955, lean: 0.08, roll: -0.05 }], [0.48, { off: 0.55, lean: 0.42, twist: -0.42, roll: -0.12, turn: -0.4, nod: 0.2, py: 0.84, pz: 0.05, kL: 0.25, kR: 0.3, gL: 0.5, fxL: -0.14, fxR: 0.17, ...strap(0.44, 1.06, 0.07), cR: 0 }],
  [0.68, { off: 1, lean: 0.74, twist: -0.6, roll: -0.12, turn: -0.4, nod: 0.12, py: 0.7, pz: 0.08, kL: 0.3, kR: 0.4, gL: 0, ...R(0.5, 0.66, 0.08, -0.9, 0, 0.4, 0.2), cR: 0 }], [0.78, { off: 1, py: 0.71, lean: 0.7, hR: 0.5 }], [0.9, { gR: 0 }], [0.98, { off: 1, lean: -0.06, twist: 0.06, turn: 0, roll: 0.03, nod: -0.05, py: 0.965, pz: 0, sL: 0.02, sR: -0.05, eL: 0.5, eR: 0.5 }],
  [1.1, { lean: -0.1, twist: 0.14, roll: 0.07, nod: -0.22, tilt: 0.1, sL: -0.3, sR: 0.25, eL: 0.8, eR: 0.7, py: 0.97 }], [1.26, { twist: -0.13, roll: -0.07, nod: -0.1, tilt: -0.12, sL: 0.25, sR: -0.3, eL: 0.7, eR: 0.8, lean: -0.05 }], [1.4, { twist: -0.1, roll: -0.03, nod: 0.12, tilt: 0, lean: 0.12, turn: -0.3, sL: REST.sL, sR: 0.1, eL: REST.eL, eR: REST.eR, off: 1, py: 0.95 }],
  [1.5, strap(0.5, 0.66, 0.08)], [1.56, { ry: 0.68, off: 0.96, lean: 0.6, twist: -0.5, py: 0.78, roll: -0.1, pz: 0.06 }], [1.76, { ...strap(0.36, 1.2, 0.08), off: 0.4, lean: 0.3, twist: -0.2, py: 0.9, roll: -0.04 }], [1.96, { ...strap(0.16, 1.28, -0.12, 0.9), off: 0, lean: 0.12, twist: 0.16, turn: 0, roll: 0.05, py: 0.965, nod: 0 }], [2.2, { ...FREE, cL: 0, cR: 0, lean: REST.lean, twist: 0, roll: 0, py: REST.py, pz: 0, kL: REST.kL, kR: REST.kR, fxL: REST.fxL, fxR: REST.fxR, sR: REST.sR }]];
const EASED: Heard[] = [[0.2, 0.7, 'buckle'], [0.45, 0.5, 'pack', 'pull'], [0.68, 1, 'pack', 'place'], [1.02, 0.9, 'breathcalm'], [1.54, 0.5, 'pack'], [1.92, 0.8, 'pack'], [2.02, 0.5, 'buckle']], ease = once([240, 1100, 860], film(...EASES), { heard: EASED });
/** The same with wood on your shoulder: that goes down first, and then the pack. */
const LATER = 1.18, STOOD: Part = { pz: 0, twist: 0, turn: 0, roll: 0, uL: 0, uR: 0, fpL: 0, fpR: 0, kL: REST.kL, kR: REST.kR, fxL: REST.fxL, fzL: REST.fzL, fxR: REST.fxR, fzR: REST.fzR };
const both = (logs: readonly string[]) => once([200, 2320, 860], film(...UNLOADS.slice(0, 6), ...EASES.slice(1).map(([t, p], i): [number, Part] => [t + LATER, i ? p : { ...STOOD, ...p }])), {
  ...BESIDE, heard: [...LETS_DOWN, ...EASED.map(([t, ...q]): Heard => [t + LATER, ...q])],
  with(x, t, h) { const S = onShoulder(h), k = ramp(0.2, 0.44, t), g = ramp(0.44, 0.71, t), at = between(between(S.at, [-0.05, 0.68, -0.2], k), HEAPED, g); at[0] -= 0.1 * Math.sin(Math.PI * k); wooden(x, logs, at, between(S.dir, [0.1 + 0.05 * g, 0, -1], k), between(S.up, [0.03, 1, 0], k), 0.05 * bump(0.76, 0.05, t)); },
});

// ---- Sleep

/** Bedtime: the pack off, down on a knee and a hand, round onto the seat; the blanket pulled off the pack and thrown over the feet; back, with the edge of it drawn up after you to the chin; and still. Then morning: up on an elbow, over onto the feet, and the pack on. */
const BED = { into: 1700, beat: 1500, out: 2300 }, LIE: Part = { ...DOWN.lie, py: 0.13, pz: 0.3, fxL: -0.1, fzL: -0.66, fxR: 0.13, fzR: -0.62, fpL: -0.98, fpR: -1.02, faL: 0.5, faR: 0.58, kL: 0.12, kR: 0.16 };
const NIGHT = film([0, {}], [0.09, strap(0.17, 1.26, -0.08, 0.8)], [0.18, { ...strap(0.38, 1.12, 0.08), off: 0.4, lean: 0.4, nod: 0.3, turn: -0.2, twist: -0.16, py: 0.89, pz: 0.05, roll: -0.05 }], [0.4, { ...strap(0.5, 0.66, 0.08), off: 1, lean: 0.72, nod: 0.25, turn: 0.05, twist: 0.05, roll: 0.06, py: 0.64, pz: 0.06, fxL: -0.15, fzL: -0.26, fxR: 0.14, fzR: 0.36, fpR: 1.15, fpL: 0, kL: 0.22, kR: 0.06, uL: 0, uR: -0.36, vL: 1, vR: 1, ...L(-0.3, 0.36, -0.2, 0.7, -0.1, -0.7, 0.6) }],
  [0.48, { hR: 0.5, gR: 0.8 }], [0.6, { gR: 0, lean: 0.82, nod: 0.12, twist: 0.22, roll: 0.16, turn: 0.1, py: 0.5, pz: 0.08, px: -0.01, ppitch: 0, ...L(-0.36, 0.2, -0.16, 0.8, 0, -0.6, 0.8), fzR: 0.42, fxR: 0.17, fpR: 1.2, vR: 0.9 }], [0.74, { ly: 0.065, lx: -0.34, lz: -0.08, lean: 0.84, py: 0.35, roll: 0.24 }], [0.86, { lean: 0.5, twist: 0.2, roll: 0.16, turn: -0.1, py: 0.23, pz: 0.17, ppitch: -0.15, gL: 1, lx: -0.38, ly: 0.06, lz: 0.04, fxR: 0.42, fzR: 0.02, fpR: 0.2, fzL: -0.32, kR: 1.1, uR: 0.35, vR: 0.5, kL: 0.3, uL: 0.6, vL: 0.85 }],
  [1.04, { lean: 0.26, twist: -0.32, roll: 0, turn: -0.5, nod: 0.15, py: 0.165, pz: 0.22, ppitch: -0.24, gL: 1, ...L(0.12, 0.5, -0.12, 0.8, 0.3, 0.5, 0.4), ...R(0.42, 0.66, 0.02, -0.9, 0, 0.4, 0.4), fxR: 0.18, fzR: -0.34, fpR: 0, kR: 0.4, uR: 0.85, vR: 0.8, uL: 0.85, vL: 0.8 }], [1.12, { hR: 0, rx: 0.43, ry: 0.68, rz: 0.04, lx: 0.24, ly: 0.58, lz: -0.04, hL: 0.2 }],
  [1.34, { ...L(-0.2, 0.5, -0.24, 0.7, 0.2, -0.6, 0), ...R(0.22, 0.52, -0.2, -0.7, 0.2, -0.6, 0), lean: 0.4, twist: 0.08, turn: 0, nod: 0.3 }], [1.52, { ...L(-0.21, 0.42, -0.42, 0.8, 0, -0.5, 0), ...R(0.21, 0.42, -0.42, -0.8, 0, -0.5, 0), lean: 0.66, twist: 0, nod: 0.16, py: 0.16, pz: 0.22, fxL: -0.12, fzL: -0.34, fxR: 0.14, fzR: -0.4, fpL: 0 }],
  [1.7, { ...L(-0.21, 0.44, -0.22, 0.8, 0.2, -0.3, 0), ...R(0.21, 0.44, -0.22, -0.8, 0.2, -0.3, 0), lean: 0.2, nod: 0.2, ppitch: -0.45, py: 0.15, pz: 0.26, fpL: -0.4, fpR: -0.4 }], [2.12, { ...LIE, lean: -1.22, nod: -0.3, ppitch: -0.9, ...L(-0.2, 0.45, 0.34, 0.9, 0.3, 0, 0), ...R(0.2, 0.45, 0.34, -0.9, 0.3, 0, 0) }],
  [2.4, { ...LIE, lean: -1.42, nod: -0.62, ...L(-0.14, 0.42, 0.66, 0.9, 0.35, 0, 0), ...R(0.14, 0.42, 0.66, -0.9, 0.35, 0, 0), turn: 0, roll: 0, twist: 0 }], [2.62, { turn: 0.25, tilt: 0.1, roll: 0.07, twist: 0.07, hL: 0.2, hR: 0.2, lx: -0.12, rx: 0.1 }], [2.9, { turn: 0.36, tilt: 0.12, nod: -0.68, gL: 1, gR: 1, ly: 0.41, ry: 0.415 }],
  [3.2, { ...LIE, turn: 0.36, tilt: 0.12, nod: -0.68, roll: 0.07, twist: 0.07, off: 1, ...L(-0.12, 0.41, 0.66, 0.9, 0.35, 0, 0.2), ...R(0.1, 0.415, 0.66, -0.9, 0.35, 0, 0.2) }], [3.52, { lean: -1.02, nod: -0.05, turn: 0.2, tilt: 0, roll: 0.34, twist: 0.26, ppitch: -0.95, ...L(-0.34, 0.09, 0.52, 0.8, 0, -0.6, 0.6), ...R(0.06, 0.4, 0.24, -0.9, 0.3, -0.2, 0.4), uL: 1, uR: 1 }],
  [3.84, { lean: -0.1, nod: 0.22, roll: 0.24, twist: 0.3, turn: 0, ppitch: -0.56, py: 0.15, pz: 0.26, gL: 1, lx: -0.36, ly: 0.06, lz: 0.38, hL: 0.8, ...R(0.02, 0.42, -0.12, -0.8, 0.3, -0.5, 0.4), fxL: -0.14, fzL: -0.36, fxR: 0.16, fzR: -0.3, fpL: 0, fpR: 0, kL: 0.45, kR: 0.5, uL: 0.85, uR: 0.8, vL: 0.8, vR: 0.8 }], [4.1, { lean: 0.62, nod: 0.14, roll: 0.14, twist: 0.2, ppitch: -0.2, py: 0.27, pz: 0.2, gL: 1, lx: -0.34, ly: 0.06, lz: 0.2, gR: 0.6, ...R(0.3, 0.5, -0.02, -0.85, 0.2, -0.2, 0.4), fzL: -0.14, fzR: -0.1, fpL: 0.15, fpR: 0.25 }],
  [4.36, { lean: 0.9, nod: 0.05, roll: 0.02, twist: -0.1, turn: -0.1, ppitch: 0, py: 0.55, pz: 0.12, gL: 0.4, ...strap(0.5, 0.66, 0.06), off: 1, fzL: -0.08, fzR: -0.02, kL: 0.35, kR: 0.4, uL: 0.35, uR: 0.35, vL: 1, vR: 1 }], [4.62, { lean: 0.62, twist: -0.3, roll: -0.06, turn: -0.15, py: 0.8, pz: 0.07, gL: 0, ...strap(0.51, 0.87, 0.08), off: 0.72, fpL: 0, fpR: 0 }], [4.8, strap(0.37, 1.16, 0.06)], [4.95, { ...strap(0.17, 1.28, -0.1), off: 0.08, lean: 0.16, twist: 0.1, roll: 0.04, turn: 0, nod: 0.05, py: 0.95, pz: 0.01 }],
  [5.2, { off: 0, lean: -0.05, twist: 0, roll: 0, nod: -0.1, py: 0.968 }], [5.5, { ...FREE, lean: REST.lean, nod: 0, py: REST.py, pz: 0, px: 0, ppitch: 0, fxL: REST.fxL, fzL: REST.fzL, fxR: REST.fxR, fzR: REST.fzR, kL: REST.kL, kR: REST.kR, uL: 0, uR: 0, vL: 1, vR: 1, faL: REST.faL, faR: REST.faR }]);
/** How much higher than flat on the ground a cover lies over the feet, shins, knees, belly and chest, and how it slopes there. */
const LIES = [[0.05, 0], [0.04, 0], [0.07, 0], [0.115, 0.03], [0.135, -0.06]];
/** `with`: what's pulled over you, in folds (null: nothing but your coat, held shut across you). */
const sleep = (cover: string | null): Act => once([BED.into, BED.beat, BED.out], (h, t) => { NIGHT(h, t); const br = Math.sin((t - 2.3) * 2.6) * swell(2.3, 2.7, 3.2, 3.3, t); h.lean += 0.014 * br; h.ly += 0.006 * br; h.ry += 0.006 * br; }, {
  low: 'lie', heard: [[0.05, 0.6, 'buckle'], [0.17, 0.5, 'pack'], [0.4, 1, 'pack', 'place'], [0.62, 0.7, undefined, 'shift'], [0.86, 0.6, 'cloth'], ...(cover ? [[1.12, 0.5, 'rummage'], [1.38, 0.6, 'curtain', 'swing'], [1.74, 0.9, 'bed'], [2.32, 0.6, 'bed']] : [[1.1, 0.4], [1.74, 0.7, 'cloth'], [2.2, 0.6, 'cloth']]) as Heard[], [2.62, 0.4, 'cloth'], [2.84, 1, 'breathcalm'],
    [3.5, 0.7, cover ? 'bed' : 'cloth'], [4.05, 0.5, undefined, 'shift'], [4.4, 0.5, 'pack'], [4.93, 0.8, 'pack'], [5.05, 0.6, 'buckle']],
  with(x, t) {
    if (!cover || t < 1.1 || t >= 3.2) return; // (it's dark by then: in the morning it's rolled up on the pack again)
    // In a heap over the feet to begin with, then the edge of it comes up with the hands, and the folds are drawn flat one after another, and lie as you do under them; and it goes up and down with your breath.
    const out = ramp(1.12, 1.36, t), size = mix(0.22, 0.66, ramp(1.1, 1.4, t)) + 0.34 * ramp(1.62, 1.95, t), top = path(t, [[1.12, 0.05], [1.36, -0.2], [1.54, -0.52], [1.72, -0.36], [2.12, 0.18], [2.42, 0.51], [3.2, 0.51]])[0], foot = path(t, [[1.12, -0.05], [1.36, -0.34], [1.6, -0.67], [3.2, -0.67]])[0], n = 5, tight = 1 - ramp(0.04, 0.25, (top - foot) / (n - 1)), up = 0.12 * swell(1.2, 1.38, 1.46, 1.66, t), br = 0.007 * Math.sin((t - 2.3) * 2.6) * swell(2.3, 2.7, 3.2, 3.3, t);
    for (let i = 0; i < n; i++) { const k = i / (n - 1), p = ((i % 2 ? 0.35 : -0.35) * tight + LIES[i][1] * ramp(1.9, 2.25, t)) * out; x.props.push({ what: cover + (i ? i === n - 1 ? '-hem' : '' : '-foot'), at: between([0.43, 0.6, 0.06], [0.012 * Math.sin(i * 2), 0.03 * tight + LIES[i][0] * ramp(1.9, 2.25, t) + br * k * 2 + (up + 0.07 * swell(1.62, 1.76, 1.95, 2.15, t)) * (0.4 + 0.6 * k), mix(foot, top, k)], out), dir: [0.12 * Math.sin(i * 3) * tight * out, Math.sin(p), -Math.cos(p)], up: [0, Math.cos(p), Math.sin(p)], size: size * mix(0.88, 1.03, k) }); }
  },
});

// ---- What's in the hands

/** Something about the size of a hand with nothing even about it: `size` across, up and along. */
const lump = (size: V, seed: number, k = 0.16): THREE.BufferGeometry => { const g = new THREE.BoxGeometry(...size, 4, 2, 6), p = g.attributes.position, r = (i: number, q: number) => { const v = Math.sin((Math.round(p.getX(i) * 900) * 3 + Math.round(p.getY(i) * 900) * 7 + Math.round(p.getZ(i) * 900) * 11 + q * 5 + seed) * 12.9898) * 43758.5; return v - Math.floor(v) - 0.5; }; for (let i = 0; i < p.count; i++) { const e = 1 - 0.35 * Math.abs(p.getZ(i) / size[2] * 2) ** 4, a = r(i, 1), b = r(i, 2), c = r(i, 3); p.setXYZ(i, p.getX(i) * e + a * size[0] * k, p.getY(i) * e + b * size[1] * k * 1.5, p.getZ(i) + c * size[2] * k * 0.6); } g.computeVertexNormals(); return g; };
/** Turned on a lathe about -z: [radius, how far along] points. */
const round = (pts: [number, number][], sides = 14) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), sides).rotateX(-Math.PI / 2);
const slab = (long: V, color: string, seed: number, off = 0.055, k = 0.16): Make => (S) => new Build().add(S.plain, lump(long, seed, k), color, trs([0, 0, -off]));
/** Half of an open book, its back along z at 0: `s` which way from there its leaves lie. */
const book = (S: Stuffs, s: number) => new Build().add(S.hide, new THREE.BoxGeometry(0.155, 0.004, 0.222), '#38271b', trs([s * 0.0775, 0, 0])).add(S.plain, new THREE.BoxGeometry(0.146, 0.011, 0.208), '#aa9f86', trs([s * 0.075, 0.0075, 0])).add(S.plain, new THREE.BoxGeometry(0.002, 0.0112, 0.208), '#8f8468', trs([s * 0.001, 0.0075, 0]));
const covers = (name: string, a: string, b: string, c: string): Record<string, Make> => Object.fromEntries([['', 0], ['-foot', -1], ['-hem', 1]].map(([part, end]) => [name + part, (S: Stuffs) => {
  const g = new THREE.PlaneGeometry(1, 0.42, 16, 5), p = g.attributes.position, col = new Float32Array(p.count * 3), C = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) / 0.42, hang = Math.abs(u) ** (end === 1 ? 2.4 : 2.05), dive = 0.045 * (2 * v) ** 4, mid = 1 - (2 * v) ** 2, legs = end === 1 ? 0 : 0.06 * Math.exp(-((u / 0.16) ** 2)), off = end === -1 ? 1 - Math.max(0, v * 2) ** 2.4 : 1; // (over the feet it goes down to the ground; and each fold's edges dip into the next)
    p.setXYZ(i, u * 0.46 + 0.03 * Math.sin(u * 3), (0.46 * (1 - hang) - legs + 0.012 * Math.sin(u * 7) + 0.008 * Math.sin(u * 13 + 1) + mid * (0.02 * Math.sin(u * 8 + v * 9) + 0.013 * Math.sin(u * 17 - v * 11))) * off - 0.05 - dive, -v * 0.42);
    C.set(end === 1 && Math.abs(v + 0.24) < 0.12 ? c : Math.sin(u * 8 + v * 9) * mid > 0.1 ? b : a); col.set([C.r, C.g, C.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return new Build().add(S.cloth, g);
}]));
const card = (S: Stuffs, c: string) => { const b = new Build().add(S.plain, new THREE.BoxGeometry(0.063, 0.0016, 0.088), '#bdb6a4'); for (const [x, z, k] of [[0, 0, 1], [-0.022, -0.032, 0.5], [0.022, 0.032, 0.5]]) b.add(S.plain, new THREE.BoxGeometry(0.018 * k, 0.0022, 0.018 * k), c, trs([x, 0, z], [0, 0.785, 0])); return b; };
export const props: Record<string, Make> = {
  // Food: jerky, a side of smoked fish, a piece of roast meat, a cake of pemmican or fat, a bar half out of its foil, a peeled cattail root.
  'camp-jerky': slab([0.032, 0.007, 0.17], '#432417', 3, 0.05, 0.22),
  'camp-smoked': (S) => new Build().add(S.plain, lump([0.05, 0.012, 0.18], 5, 0.14), '#6e4524', trs([0, 0.003, -0.055])).add(S.plain, lump([0.052, 0.004, 0.182], 8, 0.1), '#4a4436', trs([0, -0.006, -0.055])),
  'camp-roast': slab([0.05, 0.034, 0.1], '#40261a', 7, 0.045, 0.2),
  'camp-cake': slab([0.05, 0.026, 0.085], '#574232', 11, 0.045, 0.1),
  'camp-foil': (S) => new Build().add(S.plain, lump([0.036, 0.016, 0.07], 13, 0.04), '#46301f', trs([0, 0, -0.07])).add(S.plain, lump([0.04, 0.02, 0.075], 17, 0.12), '#27414f', trs([0, 0, -0.012])).add(S.plain, lump([0.052, 0.004, 0.03], 19, 0.5), '#b9c4c8', trs([0, 0.012, -0.052], [0.5, 0, 0])),
  'camp-root': (S) => new Build().log(S.plain, [0, 0, 0.05], [0.006, 0.004, -0.06], 0.013, '#c9b48c', 0.012, 7).log(S.plain, [0.006, 0.004, -0.06], [0, 0, -0.14], 0.012, '#d8cba6', 0.006, 7),
  'camp-half': (S) => new Build().add(S.plain, new THREE.CylinderGeometry(0.052, 0.058, 0.026, 12, 1, false, -Math.PI / 2, Math.PI), '#6b4a2a', trs([0, 0, 0.04], [0, 0, 0])).add(S.plain, lump([0.1, 0.022, 0.006], 23, 0.3), '#b3a27e', trs([0, 0, 0.041])),
  'camp-bag': (S) => new Build().add(S.cloth, new THREE.LatheGeometry([[0, -0.07], [0.026, -0.066], [0.036, -0.04], [0.032, -0.012], [0.017, 0.012], [0.026, 0.034], [0.022, 0.03], [0.012, 0.008]].map(([r, y]) => new THREE.Vector2(r, y)), 12), '#9c8558'),
  'camp-caps': (S) => { const b = new Build(); for (let i = 0; i < 4; i++) b.ball(S.plain, [Math.cos(i * 1.7) * 0.012, i * 0.004, Math.sin(i * 1.7) * 0.014], [0.012, 0.006, 0.012], ['#8a6a45', '#a5865c'][i % 2], [0.4, i, 0], 8).ball(S.plain, [Math.cos(i * 1.7) * 0.012, i * 0.004 - 0.008, Math.sin(i * 1.7) * 0.014], [0.004, 0.008, 0.004], '#c9bb9c', [0.4, i, 0], 6); return b; },
  'camp-flour': (S) => new Build().ball(S.plain, [0, 0, 0], [0.024, 0.008, 0.02], '#d3cab4', [0, 0, 0], 10, 0.25, 4),
  'camp-berries': (S) => { const b = new Build(); for (let i = 0; i < 11; i++) b.ball(S.plain, [Math.cos(i * 2.4) * 0.007 * Math.sqrt(i), (i % 3) * 0.004, Math.sin(i * 2.4) * 0.007 * Math.sqrt(i)], [0.0065, 0.006, 0.0065], ['#5e1013', '#701616', '#420c10'][i % 3], [0, 0, 0], 6); return b; },
  'camp-nuts': (S) => { const b = new Build(); for (let i = 0; i < 11; i++) b.ball(S.plain, [Math.cos(i * 2.4) * 0.007 * Math.sqrt(i), (i % 3) * 0.004, Math.sin(i * 2.4) * 0.007 * Math.sqrt(i)], [0.008, 0.005, 0.006], ['#5c4028', '#2c1a13', '#8a7048'][i % 3], [0, i, 0], 6); return b; },
  // A bottle, its green paint worn, neck to the thumb; and its cap.
  'camp-bottle': (S) => new Build().add(S.plain, round([[0, -0.085], [0.034, -0.085], [0.037, -0.078], [0.037, 0.058], [0.033, 0.075], [0.019, 0.092], [0.0165, 0.096], [0.0165, 0.112], [0.012, 0.112], [0.012, 0.09]]), '#2c3a30'),
  // A roll of white bandage, and a turn of it round the forearm.
  'camp-roll': (S) => new Build().add(S.cloth, round([[0, 0.03], [0.026, 0.03], [0.028, 0.026], [0.028, -0.026], [0.026, -0.03], [0, -0.03]], 14), '#aaa595').log(S.plain, [0, 0, 0.031], [0, 0, -0.031], 0.007, '#8f8b80', 0.007, 6),
  'camp-wrap': (S) => new Build().add(S.cloth, new THREE.CylinderGeometry(0.068, 0.066, 0.042, 16, 1, true), '#aaa595', trs([0, 0, 0], [0.12, 0, 0.1])),
  'camp-band': (S) => new Build().add(S.cloth, new THREE.BoxGeometry(0.026, 0.0022, 0.25), '#aaa595', trs([0, 0, -0.125])),
  // A stick with a lump of soft pitch on the end, and a pad of moss.
  'camp-dab': (S) => new Build().log(S.bark, [0, 0, 0.07], [0.004, 0.003, -0.13], 0.007, '#8a7a63', 0.006, 6).ball(S.plain, [0.004, 0.003, -0.135], [0.011, 0.011, 0.018], '#4a2a10', [0, 0, 0], 8, 0.15, 3),
  'camp-moss': (S) => new Build().ball(S.cloth, [0, 0, 0], [0.036, 0.014, 0.046], '#3d4424', [0, 0, 0], 12, 0.35, 5),
  // The journal lying open, hinged at its back: the half you hold, its cover down, and the half that turns; and a stub of pencil.
  'camp-leaves': (S) => book(S, -1), 'camp-leaf': (S) => book(S, 1),
  'camp-pencil': (S) => new Build().log(S.plain, [0, 0, 0.05], [0, 0, -0.05], 0.0042, '#b98a2e', 0.0042, 6).log(S.plain, [0, 0, -0.05], [0, 0, -0.066], 0.0042, '#cfae7c', 0.0008, 6),
  // The pack of cards, backs up, and two of them turned over.
  'camp-deck': (S) => new Build().add(S.plain, new THREE.BoxGeometry(0.063, 0.014, 0.088), '#aea68f').add(S.plain, new THREE.BoxGeometry(0.056, 0.0152, 0.081), '#5e1f1d'),
  'camp-red': (S) => card(S, '#9c1f1c'), 'camp-black': (S) => card(S, '#1d1d22'),
  'camp-harp': (S) => { const b = new Build(); harp(b, S, [0, -0.012, 0], Math.PI / 2); return b; },
  'camp-figure': (S) => { const b = new Build(); carvedMan(b, S, [0, 0, 0], 0, 0.55); return b; },
  // Logs, as they lie on the shoulder; a hide rolled up and tied; a bag of food.
  ...Object.fromEntries(['log', 'green_birch', 'green_spruce'].flatMap((k) => [0, 1, 2, 3].map((i): [string, Make] => [`camp-log-${k}-${i}`, (S) => shouldered(S, ['', '', '', ''].fill(k, i, i + 1))]))),
  'camp-hide': (S) => { const b = new Build().add(S.cloth, new THREE.CylinderGeometry(0.068, 0.072, 0.4, 12, 1).rotateX(Math.PI / 2), '#46372a'); for (const z of [-0.11, 0.12]) b.add(S.plain, new THREE.TorusGeometry(0.072, 0.006, 4, 12).translate(0, 0, z), '#33271c'); for (const e of [-1, 1]) b.add(S.plain, new THREE.TorusGeometry(0.036, 0.013, 5, 12).translate(0, 0, e * 0.2), '#7a6a52'); return b; },
  'camp-sack': (S) => (S.gear ? new Build().add(S.gear, gear('sack', '#cdb48a'), 0xffffff, trs([0, -0.075, 0])) : new Build().ball(S.cloth, [0, 0.03, 0], [0.09, 0.11, 0.085], '#b8a27c', [0, 0, 0], 12)),
  // A fold of a blanket over you, from one side to the other: red wool with a pale stripe, a sleeping bag's quilting, or fur.
...covers('camp-wool', '#7d2925', '#8f2f2a', '#d8ccb2'), ...covers('camp-quilt', '#625d4b', '#6e6854', '#4a4638'), ...covers('camp-fur', '#33291f', '#3d3226', '#271f18'),
  // A tin mug, its mouth to the thumb; water falling out of it, and off the arm.
  'camp-mug': (S) => S.tool ? new Build().add(S.tool, tool('mug').rotateX(Math.PI / 2)) : new Build().add(S.plain, round([[0, 0.045], [0.036, 0.045], [0.039, 0.04], [0.041, -0.045], [0.0425, -0.047], [0.039, -0.045], [0.036, 0.036], [0, 0.036]], 16), '#8f979a').add(S.plain, new THREE.TorusGeometry(0.022, 0.004, 5, 10, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2), '#7f878a', trs([0.041, 0, 0])),
  'camp-pour': (S) => new Build().log(S.plain, [0, 0, 0], [0.004, 0, -0.1], 0.009, '#b9cdd6', 0.006, 6).log(S.plain, [0.004, 0, -0.1], [0, 0.004, -0.23], 0.006, '#c8d8de', 0.007, 6),
  'camp-drops': (S) => { const b = new Build(); for (let i = 0; i < 14; i++) { const z = -0.04 - i * 0.046, x = Math.sin(i * 2.7) * (0.008 + i * 0.0025); b.log(S.plain, [x, Math.cos(i * 1.9) * 0.01, z], [x, Math.cos(i * 1.9) * 0.01, z - 0.03], 0.0045, '#c3d4db', 0.002, 5); } return b; },
  // Meat frozen in a scrap of cloth.
  'camp-packet': (S) => new Build().add(S.cloth, lump([0.075, 0.045, 0.12], 29, 0.12), '#8d7f66').log(S.plain, [-0.04, 0.026, -0.005], [0.04, 0.026, 0.005], 0.003, '#4b3f2c', 0.003, 4),
  'camp-cap': (S) => new Build().add(S.plain, round([[0, 0.012], [0.0165, 0.012], [0.019, 0.008], [0.019, -0.008], [0.016, -0.01]], 12), '#23282a'),
};
export const acts: Record<string, Act> = {
  'eat-jerky': tear('camp-jerky', [[0.84, 0.9, 'crunch', 'free']]), 'eat-smoked': tear('camp-smoked', [[0.85, 0.5, 'crunch', 'free']]), 'eat-roast': tear('camp-roast', [[0.84, 0.3, 'cloth', 'free']]),
  'eat-cake': nip('camp-cake', [[0.6, 0.4, 'cloth'], [0.96, 0.25, 'crunch', 'free']], 0.9), 'eat-bar': nip('camp-foil', [[0.54, 0.9, 'paper', 'pull'], [0.95, 0.9, 'crunch', 'free']]), 'eat-root': nip('camp-root', [[0.6, 0.4, 'cloth'], [0.95, 0.4, 'snap', 'free'], [0.97, 1, 'crunch']]),
  'eat-berries': tip('camp-berries', [], 0.7), 'eat-caps': tip('camp-caps', [], 0.8), 'eat-flour': tip('camp-flour', [], 0.6), 'eat-mix': tip('camp-nuts', [[1.0, 1, 'crunch'], [1.3, 0.7, 'crunch']], 0.8), 'eat-bread': breaks, 'camp-drink': drink, 'camp-bind': bind, 'camp-wash': wash, 'camp-dress': dress, 'camp-write': write, 'camp-cards': cards, 'camp-harmonica': harmonica, 'camp-talk': talk, 'camp-wait': wait, 'camp-hoist': hoist(THREE_LOGS), 'camp-unload': unload(THREE_LOGS), 'camp-load': load(true, true), 'camp-ease': ease, 'sleep-blanket': sleep('camp-wool'), 'sleep-bag': sleep('camp-quilt'), 'sleep-robe': sleep('camp-fur'), 'sleep-bare': sleep(null), 'coat-open': coat(true), 'coat-close': coat(false), 'camp-tuck': tuck, 'camp-untuck': untuck, busy,
};
/** What each thing to eat is eaten as (its name in the rules). */
const MEAL: Record<string, string> = { berries: 'eat-berries', mushrooms: 'eat-caps', trailmix: 'eat-mix', flour: 'eat-flour', roots: 'eat-root', bannock: 'eat-bread', bars: 'eat-bar', pemmican: 'eat-cake', tallow: 'eat-cake', fat: 'eat-cake', meat_dried: 'eat-jerky', meat_salted: 'eat-jerky', fish_dried: 'eat-smoked', fish_salted: 'eat-smoked', fish_cooked: 'eat-smoked', fish_raw: 'eat-smoked' };
const JOBS: Record<string, string> = { drink: 'camp-drink', treat: 'camp-bind', tuck: 'camp-tuck', tucked: 'camp-untuck', wash: 'camp-wash', 'pitch-dress': 'camp-dress', wait: 'camp-wait', shoulder: 'camp-load', write: 'camp-write', cards: 'camp-cards', harmonica: 'camp-harmonica', talk: 'camp-talk' };
/** One for the logs there are, or the things: `camp-hoist:log,green_birch`, `camp-load:hide`. */
export function made(name: string): Act | null {
  const [act, of = ''] = name.split(':'), logs = of.split(',');
  return act === 'camp-hoist' ? hoist(logs) : act === 'camp-unload' ? unload(logs) : act === 'camp-ease' ? both(logs) : act === 'camp-load' ? load(logs.includes('hide'), logs.includes('food')) : null;
}
export function pick({ id, label, item, has, load: heft }: Job): string {
  const logs = heft && (typeof heft.logs === 'number' ? Array<string>(Math.min(4, heft.logs)).fill('log') : heft.logs), wood = logs?.length ? `:${logs.join()}` : '';
  if (id === 'eat') return MEAL[item ?? ''] ?? 'eat-roast';
  if (id === 'sleep') return has('bag') ? 'sleep-bag' : has('robe') ? 'sleep-robe' : has('blanket') ? 'sleep-blanket' : 'sleep-bare';
  if (id === 'coat') return /^Open/.test(label ?? '') ? 'coat-open' : 'coat-close';
  if (id === 'unshoulder' && /wood/.test(label ?? '')) return `camp-unload${wood}`;
  if (id === 'shoulder' && heft) return `camp-load:${[heft.hide ? 'hide' : '', heft.meat ? 'food' : ''].filter(Boolean).join()}`;
  if (id === 'shoulder-wood' || id === 'unshoulder' || id === 'setdown') return (id === 'shoulder-wood' ? 'camp-hoist' : 'camp-ease') + wood;
  return JOBS[id] ?? 'busy';
}
