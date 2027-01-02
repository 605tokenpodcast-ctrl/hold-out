/**
 * Handwork: carving, sewing, cord, arrows, blades and hides. The long jobs are done sitting on the ground: the pack comes off and stands on your right, the left hand
 * goes down behind you as you lower yourself, and comes back with what you're going to work on, which lay there; the right one gets its tool. What's worked on is held close, under the eyes.
 */
import * as THREE from 'three';
import { between, bump, down, hand, path, ramp, smooth, swell, tool, type Act, type Beat, type Clock, type Hands } from '../acts';
import { gear } from '../gear';
import type { Hold } from '../hold';
import { Build, clamp, mix, type Stuff } from '../kit';
import { bent } from '../things';
import type { Job } from './index';
import type { Make } from './props';

type V = [number, number, number]; type W = readonly [number, number, number];
/** From `a`, so far along `d`, and along another way too. */
const off = (a: W, d: W, s: number, e: W = [0, 0, 0], t = 0): V => [a[0] + d[0] * s + e[0] * t, a[1] + d[1] * s + e[1] * t, a[2] + d[2] * s + e[2] * t];
const unit = (x: number, y: number, z: number): V => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross = (a: W, b: W): V => unit(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);

// ---- Sitting down to it

/** Ways of sitting: one leg out and the other knee up, for a knife; and cross-legged, for what wants a lap. */
const EASY = { py: 0.15, pz: 0.3, fxL: -0.15, fzL: -0.52, fxR: 0.2, fzR: -0.18, fpL: -0.5, fpR: 0, faL: 0.2, faR: 0.35, kL: 0.3, kR: 0.7, uL: 0.8, uR: 0.8, vL: 1, vR: 1, lean: 0.36, ppitch: -0.2, nod: 0.42, roll: 0, twist: 0 };
const TAILOR = { ...EASY, py: 0.13, pz: 0.24, fxL: 0.1, fzL: -0.12, fxR: -0.12, fzR: -0.26, fpL: 0, faL: 1.1, faR: 1.1, kL: 1.4, kR: 1.4, uL: 0.25, uR: 0.25, vL: 0.3, vR: 0.3, lean: 0.4 };
/** How long sitting down takes, ms, and how much of getting up is still spent sitting there, with what you've made. */
const SIT = 950;
/** Where you are in it: `k`, how far down; `q`, how far the hands are in fetching their things (they do that even if you sat there already); `r`, how far they are at the work with them; `has`: whether they've got them. */
interface Sat { /** Where the left hand gets its things: the ground behind you, or beside you. */ by?: V; k: number; q: number; r: number; has: boolean; /** Long things come out of the grass beside you, not out of nowhere. */ come: number }
/** Sits you down, as people do it (143_18): the seat goes back and down between the heels, the left hand to the ground behind you takes the last of it, and then the legs find their places. */
function sit(h: Hold, c: Clock, seat: typeof EASY = EASY, stay = 0.36, into = SIT): Sat {
  const k = c.over ? 1 - clamp((c.over - stay) / (1 - stay)) : c.go, q = c.over ? k : clamp(c.t * 1000 / into), T = h as Record<string, number>, S = seat;
  [h.py, h.pz, h.lean, h.ppitch, h.nod, h.roll, h.twist, h.kL, h.kR, h.uL, h.uR] = path(k, [
    [0, 0.962, 0, 0.03, 0, 0, 0, 0, 0.12, 0.12, 0, 0], [0.16, 0.9, 0.07, 0.42, 0.08, 0.34, 0.03, 0.06, 0.2, 0.2, 0.1, 0.1], [0.42, 0.5, 0.17, 0.86, 0.12, 0.2, 0.12, 0.16, 0.45, 0.5, 0.4, 0.4],
    [0.68, S.py + 0.015, S.pz + 0.03, 0.42, -0.06, 0.26, 0.13, 0.12, S.kL, S.kR, S.uL, S.uR], [1, S.py, S.pz, S.lean, S.ppitch, S.nod, S.roll, S.twist, S.kL, S.kR, S.uL, S.uR]]);
  const up = c.over ? 0.12 : 0, l = ramp(0.48 + up, 0.78 + up, k), r = ramp(0.6 + up, 0.86 + up, k); // (getting up, they're drawn in under you before your seat leaves the ground)
  for (const [s, w] of [['L', l], ['R', r]] as const) for (const n of ['fx', 'fz', 'fp', 'fa', 'v']) T[n + s] = mix(T[n + s], (S as Record<string, number>)[n + s], w);
  h.fyL += 0.14 * l * (1 - l); h.fyR += 0.12 * r * (1 - r); h.fpR += 0.5 * swell(0.12, 0.4, 0.5, 0.66, k); h.fpL += 0.3 * swell(0.12, 0.4, 0.46, 0.58, k); h.off = ramp(0.03, 0.6, k);
  return { k, q, r: ramp(0.7, 0.98, q), has: q > 0.69, come: mix(0.25, 1, ramp(0.69, 0.82, q)) };
}
/** A hand at the work, or on its way there or back: the left from the ground behind you, the right from the top of the pack. */
function at(h: Hold, s: Sat, side: 'L' | 'R', to: W, thumb: W, open = 0, out = 0) {
  const L = side === 'L', from: W = L ? s.by ?? [-0.34, 0.07, 0.4] : [0.5, 0.63, 0.1], lies: W = L ? [0.45, 0.1, -0.85] : [-0.9, 0, -0.4], low = Math.max(s.k, s.q), up = Math.sin(Math.PI * s.r);
  const p = between(from, to, s.r); p[1] += up * 0.09; p[0] += up * (L ? -0.05 : 0.02);
  hand(h, side, p, between(lies, thumb, s.r), L ? ramp(0.18, 0.4, low) : ramp(0.44, 0.58, low), mix(0.35, open, ramp(0.5, 0.75, s.q)), out * s.r);
}

/** What's heard as you do: a strap let go, the pack stood down beside you, your clothes, and a hand in it for what you need. */
const SETTLE: Beat[] = [{ at: 0.08, what: 'grab', say: 'buckle', k: 0.8 }, { at: 0.24, what: 'shift', k: 0.5 }, { at: 0.55, what: 'place', say: 'pack', k: 0.8 }, { at: 0.7, what: 'shift', k: 0.3 }, { at: 0.84, what: 'grab', say: 'rummage', k: 0.4 }];
/** And as you get up again, from so far through leaving it: your clothes, the pack swung up, its strap. */
const UP = (stay: number): Beat[] => ([[0.3, 'shift', 0.5], [0.5, 'pull', 0.5, 'pack'], [0.88, 'place', 0.8, 'pack'], [0.95, 'grab', 0.6, 'buckle']] as const).map(([t, what, k, say]) => ({ at: stay + (1 - stay) * t, what, k, say }));
/** A shaving come free, and down among the leaves. */
const FLICK = (at: number): Beat => ({ at, what: 'strike', say: 'leaf', k: 0.35, chip: 'R' });
/** A cord pulled straight between two places, whatever's between them: a piece from either end, overlapping, so that it's as long as it has to be and no thicker. */
function strung(x: Hands, a: W, b: W, kind = 'cord') {
  const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), n = l < 0.1 ? 5 : l < 0.2 ? 10 : l < 0.4 ? 20 : 40; if (l > 0.012) x.props.push({ what: `craft-${kind}${n}`, at: [...a], dir: d, up: [0.1, 0.3, 1] }, { what: `craft-${kind}${n}`, at: [...b], dir: [-d[0], -d[1], -d[2]], up: [0.1, 0.3, 1] });
}

// ---- With a knife

/** Laying an edge to a stick that runs along `a` from the left hand, so far from it, and drawing it along: the fist is this side of the stick, the blade over it. */
function pare(h: Hold, x: Hands, L: W, a: V, far: number, over: number, b: V) {
  const up = cross(a, b), p = off(L, a, far, up[1] < 0 ? off([0, 0, 0], up, -1) : up, over); tool(h, x, 'knife', off(p, b, -0.105), b, [a[0], a[1] - 0.45, a[2]], [NaN, 0]);
}
/**
 * Whittling, a stick held out from the left hand and long shavings taken off it, away from you: the edge is set, leans in and runs out to the end with the shoulder behind it, and flicks free;
 * the stick's turned a little in the fingers for the next one. When it's done with you hold it up, blow the dust off and turn it to the light.
 */
const whittle = (what: string, fat = 0): Act => ({
  into: SIT, beat: 640, out: 2300, least: 3, most: 4, low: 'sit', spot: [0.05, 0.42, -0.22], flies: 'wood',
  start: SETTLE, beats: [{ at: 0.2, what: 'push', k: 0.5 }, FLICK(0.58)], end: [{ at: 0.06, what: 'reach', k: 0.2 }, ...UP(0.52)],
  pose(h, c, x) {
    const s = sit(h, c, EASY, 0.52), look = swell(0.02, 0.2, 0.44, 0.56, c.over), u = c.u, run = path(u, [[0, 0], [0.12, 0.02], [0.3, 0.3], [0.56, 1], [0.64, 1.06], [0.86, 0.12], [1, 0]])[0], bite = swell(0.06, 0.18, 0.5, 0.6, u) * (1 - look), v = c.vary(1);
    const a = unit(...between([0.3 + 0.05 * c.vary(2), -0.12, -0.95], [0.35, 0.75, -0.55], look)), L = between([-0.1, 0.385, -0.1], [-0.07, 0.58, -0.14], look); L[2] += bite * 0.02;
    at(h, s, 'L', L, a); if (s.has) x.props.push({ what, hand: 'L', up: [Math.sin(c.n * 0.8 + ramp(0.6, 0.95, u) * 0.8 + look * 2), Math.cos(c.n * 0.8 + ramp(0.6, 0.95, u) * 0.8 + look * 2), 0] });
    at(h, s, 'R', between([0.2, 0.36, -0.12], [0.16, 0.38, -0.16], look), [-0.7, 0.2, -0.7]);
    if (s.q > 0.66 && c.over < 0.5) pare(h, x, L, a, mix(0.07, 0.26 + v * 0.012, run) * (1 - look), 0.012 + 0.035 * (1 - bite) + fat * swell(0.06, 0.13, 0.17, 0.25, mix(0.07, 0.26, run)), unit(-0.93, 0.18 + 0.1 * bite, -0.32 + run * 0.12));
    h.lean += bite * 0.05 + look * -0.08; h.twist += (0.1 - run * 0.16) * s.r; h.roll += -0.03 * run * s.r; h.nod += (0.12 - look * 0.12 + swell(0.12, 0.2, 0.26, 0.36, c.over) * 0.14) * s.r; h.turn = (-0.06 - run * 0.05 + look * 0.1) * s.r; h.tilt = (0.05 + look * 0.1) * s.r;
  },
});

/**
 * Hollowing a cup out of its burl: held up by the handle it's going to have, its mouth to you, and the point of the knife let in at the far side and rolled out toward you with the wrist, a curl
 * at a time, the cup turned a little between them. Then it's tipped over and rapped empty, and a thumb goes round the inside.
 */
const hollow: Act = {
  into: SIT, beat: 680, out: 2400, least: 3, most: 4, low: 'sit', spot: [-0.02, 0.44, -0.2], flies: 'wood',
  start: SETTLE, beats: [{ at: 0.2, what: 'push', say: 'scrape', k: 0.8 }, FLICK(0.6)], end: [{ at: 0.15, what: 'strike', say: 'knock', k: 0.35 }, { at: 0.36, what: 'reach', k: 0.3 }, ...UP(0.54)],
  pose(h, c, x) {
    const s = sit(h, c, EASY, 0.54), u = c.u, o = c.over, v = c.vary(1), run = path(u, [[0, 0], [0.14, 0.02], [0.34, 0.45], [0.56, 1], [0.64, 1.06], [0.9, 0.05], [1, 0]])[0], bite = swell(0.05, 0.16, 0.5, 0.6, u) * (o ? 0 : 1), tip = swell(0.02, 0.11, 0.19, 0.28, o), rap = bump(0.15, 0.025, o), feel = swell(0.24, 0.33, 0.44, 0.53, o);
    const q = 0.14 * Math.sin(c.n * 1.9 + ramp(0.62, 0.95, u) * 1.9), a = unit(0.74 + q, 0.05, -0.68 + q), L: V = [-0.15, 0.42 + 0.03 * tip - 0.05 * rap + 0.05 * feel, -0.09 - bite * 0.008], far = cross([0, 0.82, 0.57], a), U = cross(a, far), top = off([0, 0, 0], U, Math.cos(tip * 2.5), far, Math.sin(tip * 2.5));
    at(h, s, 'L', L, a); const l: V = [h.lx, h.ly, h.lz], B = off(l, a, 0.15, U, 0.018); if (s.has) x.props.push({ what: 'craft-cup', at: l, dir: between([0.45, 0.1, -0.85], a, s.r), up: top });
    const T = off(off(B, far, 0.026 - 0.056 * run), U, 0.012 - 0.014 * Math.sin(Math.PI * clamp(run)) + 0.04 * (1 - bite) * ramp(0, 0.1, 1 - bite)), b = unit(-0.62, -0.6 + 0.4 * run, -0.42 - 0.1 * v);
    at(h, s, 'R', between(between([0.2, 0.42, -0.1], [0.17, 0.4, -0.16], tip), off(B, [0.75, 0.5, 0.3], 0.045 + 0.008 * Math.sin(o * 90)), feel), unit(...between([-0.7, -0.1, -0.6], [-0.75, 0.1, -0.6], feel)), 0.25 * feel, 0.3 * feel);
    if (s.q > 0.66 && o < 0.03) tool(h, x, 'knife', off(T, b, -0.16), b, off([0, 0, 0], far, -1), [NaN, 0]);
    h.lean += (0.08 + bite * 0.02 - 0.05 * tip) * s.r; h.nod += (0.16 - 0.04 * tip) * s.r; h.twist += (0.06 - run * 0.06) * s.r; h.roll += (0.02 - 0.04 * run) * s.r; h.tilt = (0.07 + 0.05 * feel) * s.r; h.turn = (-0.04 - 0.05 * tip) * s.r;
  },
};

/** A small thing held close under the eyes, in the tips of the left hand, and shaved with the point of the knife: short pushes of the thumb, one or two a second, and turned between them. Then the barb's tried on a thumb. */
const hook: Act = {
  into: SIT, beat: 430, out: 2200, least: 4, most: 5, low: 'sit', spot: [0, 0.5, -0.12],
  start: SETTLE, beats: [{ at: 0.3, what: 'push', k: 0.25 }], end: [{ at: 0.25, what: 'reach', k: 0.2 }, ...UP(0.5)],
  pose(h, c, x) {
    const s = sit(h, c, EASY, 0.5), look = swell(0.02, 0.18, 0.4, 0.52, c.over), u = c.u, v = c.vary(1), run = path(u, [[0, 0], [0.12, 0], [0.45, 1], [0.62, 1], [1, 0]])[0], away = swell(0.42, 0.55, 0.75, 0.95, u), a = unit(...between([0.62 + 0.1 * c.vary(2), 0.3, -0.72], [0.5, 0.75, -0.45], look));
    const L = between([-0.075, 0.475 + run * 0.004, -0.1], [-0.05, 0.6, -0.1], look); at(h, s, 'L', L, a, 0.12, 0.25);
    if (s.has) x.props.push({ what: 'craft-hook', hand: 'L', at: [0.004, -0.012, -0.03], up: [Math.sin(c.n * 1.1 + ramp(0.6, 1, u) * 1.1), Math.cos(c.n * 1.1 + ramp(0.6, 1, u) * 1.1), 0] });
    const b = unit(-0.55, 0.12, -0.8), T = off(L, a, 0.07 + run * 0.022 * (1 + 0.2 * v), [0, 1, 0], 0.006 + away * 0.012); at(h, s, 'R', off(L, [1, -0.25, 0.1], 0.08), [-0.5, 0.5, -0.6], 0.1, 0.2);
    if (s.q > 0.66 && c.over < 0.4) tool(h, x, 'knife', off(T, b, -0.15), b, [a[0], a[1] - 0.8, a[2]], [NaN, 0]);
    h.lean += (0.13 + run * 0.012) * s.r - look * 0.12; h.nod += (0.2 - look * 0.16) * s.r; h.twist += (0.05 - run * 0.03) * s.r; h.tilt = (0.12 + 0.03 * v) * s.r; h.roll += 0.03 * s.r;
  },
};
/**
 * A spear's shaft across you, its butt behind your left hip: the bark comes off in long draws of the knife, out to the right as far as the arm goes and the body after it.
 * What's bare grows back toward the hand that holds it.
 */
const spear: Act = {
  into: SIT, beat: 760, out: 2300, least: 2, most: 3, low: 'sit', spot: [0.2, 0.4, -0.2], flies: 'wood',
  start: SETTLE, beats: [{ at: 0.16, what: 'push', k: 0.8 }, FLICK(0.62)], end: [{ at: 0.16, what: 'reach', k: 0.3 }, ...UP(0.5)],
  pose(h, c, x) {
    const s = sit(h, c, EASY, 0.5), look = swell(0.02, 0.2, 0.42, 0.54, c.over), u = c.u, v = c.vary(1), run = path(u, [[0, 0], [0.12, 0.02], [0.34, 0.42], [0.6, 1], [0.68, 1.04], [0.9, 0.08], [1, 0]])[0], bite = swell(0.06, 0.16, 0.56, 0.64, u);
    const a = unit(...between([0.92, 0.06 + 0.03 * c.vary(2), -0.36], [0.45, 0.62, -0.64], look)), L = between([-0.12, 0.385, -0.03], [-0.02, 0.5, -0.08], look), turned = c.n * 0.9 + ramp(0.66, 0.95, u) * 0.9, bare = (Math.min(c.n, c.of - 1) + ramp(0.14, 0.62, u) * (c.n < c.of ? 1 : 0)) / c.of;
    at(h, s, 'L', L, a);
    if (s.has) x.props.push({ what: 'craft-shaft', hand: 'L', up: [Math.sin(turned), Math.cos(turned), 0], size: s.come }, { what: 'craft-shaftbark', hand: 'L', at: [0, 0, (-0.06 + bare * 0.26) * s.come], up: [Math.sin(turned), Math.cos(turned), 0], size: s.come });
    at(h, s, 'R', off(L, a, mix(0.3, 0.5, look), [0, 1, 0], 0.03), unit(...between([-0.6, 0.2, -0.7], a, look)), 0.3 * look);
    if (s.q > 0.66 && c.over < 0.14) pare(h, x, L, a, mix(0.13, 0.52 + v * 0.02, run), 0.014 + 0.04 * (1 - bite), unit(-0.32 - 0.1 * run, 0.1, -0.94));
    h.lean += (0.03 + run * 0.09) * s.r - look * 0.12; h.twist += (0.16 - run * 0.42) * s.r + look * 0.12; h.roll -= (run * 0.1 - 0.02) * s.r; h.nod += (0.05 - look * 0.12) * s.r; h.turn = (-0.12 - run * 0.16 + look * 0.1) * s.r; h.px = run * 0.015 * s.r;
  },
};
/**
 * Arrows: the shaft across you in the left hand, a split feather laid along it, and sinew wound round to hold it: the right hand goes round and round the shaft, a little further along
 * each time, while the left rolls it to meet it. Pulled tight; and when it's done you look down it at arm's length to see that it's true.
 */
const fletch: Act = {
  into: SIT, beat: 2200, out: 2400, least: 1, most: 1, low: 'sit', spot: [0.05, 0.45, -0.15],
  start: SETTLE, beats: [{ at: 0.16, what: 'place', k: 0.15 }, { at: 0.36, what: 'pull', say: 'rope', k: 0.25 }, { at: 0.54, what: 'pull', say: 'rope', k: 0.25 }, { at: 0.72, what: 'pull', say: 'rope', k: 0.25 }, { at: 0.88, what: 'pull', say: 'rope', k: 0.6 }], end: [{ at: 0.1, what: 'reach', k: 0.2 }, ...UP(0.54)],
  pose(h, c, x) {
    const s = sit(h, c, EASY, 0.54), u = c.u, look = swell(0.02, 0.2, 0.46, 0.58, c.over), laid = ramp(0.05, 0.17, u), winds = ramp(0.2, 0.28, u) * (1 - look), turn = path(u, [[0, 0], [0.22, 0], [0.3, 0.35], [0.78, 3.7], [0.86, 4], [1, 4]])[0] * Math.PI * 2, tight = swell(0.82, 0.92, 0.97, 1.02, u) * (1 - look);
    const a = unit(...between([0.94, 0.08, -0.32], [0.1, 0.02, -1], look)), L = between([-0.13, 0.445, -0.08], [0.035, 0.66, -0.2], look), e1 = cross(a, [0, 1, 0]), e2 = cross(a, e1), up: V = [Math.sin(turn * 0.25 + look * 5), Math.cos(turn * 0.25 + look * 5), 0];
    at(h, s, 'L', L, a, 0.15); if (s.has) x.props.push({ what: 'craft-arrow', hand: 'L', at: [0, 0, -0.025], up, size: s.come });
    const bind = off(L, a, 0.185 + 0.025 * turn / 25), r = 0.07 + 0.012 * c.vary(3) + tight * 0.2, round = off(off(bind, e1, Math.cos(turn) * r), e2, -Math.sin(turn) * r), come: V = off(L, a, 0.19, [-0.1, 1, 0.35], 0.17 - laid * 0.16), R = between(between(come, round, winds), off(L, a, 0.32, [0, 1, 0], 0.01), look), feather = s.q > 0.62 && u < 0.24;
    at(h, s, 'R', R, unit(...between([-0.75, 0.15, -0.6], [-0.4, 0.55 * Math.sin(turn) + 0.2, -0.8], winds)), 0.12, 0.1);
    if (feather) x.props.push({ what: 'craft-vane', hand: 'R', at: [0, -0.02, -0.03 + 0.05 * laid], dir: [-0.2, 0, -1], size: 1.25 - ramp(0.16, 0.24, u) * 0.7 });
    if (winds > 0.2 && s.r > 0.9) strung(x, bind, R);
    h.lean += (0.08 + 0.012 * Math.sin(turn)) * s.r - look * 0.1; h.nod += (0.12 - look * 0.42 - 0.1 * (1 - laid) * (1 - look)) * s.r; h.twist += (0.03 - tight * 0.2 + 0.02 * Math.cos(turn)) * s.r - look * 0.05; h.tilt = (0.06 + look * 0.16) * s.r; h.roll -= tight * 0.04;
  },
};
/** Two pegs for a man through the ice to claw himself out by: one's pointed with a few hard cuts, its fellow comes up off your knee, the cord's hitched round that, and you try the two against each other. */
const picks: Act = {
  into: SIT, beat: 2150, out: 2100, least: 1, most: 1, low: 'sit', spot: [0.05, 0.42, -0.18], flies: 'wood',
  start: SETTLE, beats: [{ at: 0.07, what: 'push', k: 0.6 }, FLICK(0.15), { at: 0.24, what: 'push', k: 0.7 }, FLICK(0.32), { at: 0.52, what: 'grab', say: 'sticks', k: 0.5 }, { at: 0.68, what: 'pull', say: 'rope', k: 0.3 }, { at: 0.85, what: 'pull', say: 'rope', k: 0.7 }, { at: 0.95, what: 'pull', say: 'rope', k: 0.6 }], end: [{ at: 0.3, what: 'reach', k: 0.2 }, ...UP(0.46)],
  pose(h, c, x) {
    const s = sit(h, c, EASY, 0.46), u = c.u, cut = path(u, [[0, 0], [0.04, 0.02], [0.13, 1], [0.16, 1.05], [0.2, 0.05], [0.22, 0.02], [0.3, 1], [0.33, 1.05], [0.4, 0.5]])[0], bite = Math.max(swell(0.02, 0.05, 0.11, 0.15, u), swell(0.19, 0.22, 0.28, 0.32, u)), two = ramp(0.52, 0.6, u), wind = path(u, [[0.54, 0], [0.6, 0.15], [0.76, 2], [1, 2]])[0] * Math.PI * 2, tug = swell(0.79, 0.86, 0.89, 0.92, u) + swell(0.915, 0.955, 0.98, 1, u) * 0.8;
    const a = unit(...between([0.45, 0.1, -0.88], [-0.25, 0.85, -0.45], two)), aR = unit(...between([-0.6, -0.5, -0.6], [0.25, 0.85, -0.45], two)), L = between([-0.1, 0.41, -0.12], [-0.08 - 0.075 * tug, 0.485, -0.17], two); L[2] += bite * 0.015; at(h, s, 'L', L, a); if (s.has) x.props.push({ what: 'craft-peg', hand: 'L' });
    const pick = off([0, 0, 0], between([0.27, 0.2, 0.06], [0.03 + 0.05 * ramp(0.74, 0.8, u) + 0.085 * tug, 0.48, -0.18], ramp(0.5, 0.62, u)), 1), R: V = [pick[0] + Math.sin(wind) * 0.03, pick[1] - Math.sin(wind * 0.5) * 0.01, pick[2] - (1 - Math.cos(wind)) * 0.03]; at(h, s, 'R', R, aR);
    if (s.q > 0.66 && u < 0.36) pare(h, x, L, a, mix(0.05, 0.17, cut), 0.013 + 0.03 * (1 - bite), unit(-0.9, 0.16, -0.4)); else if (u > 0.5 && (!c.over || s.q > 0.7)) x.props.push({ what: 'craft-peg', hand: 'R' });
    if (u > 0.6 && !c.over || c.over && s.r > 0.6) strung(x, off(L, a, -0.05), off(R, aR, -0.05));
    h.lean += (0.06 + bite * 0.05 - tug * 0.05) * s.r; h.nod += (0.14 - two * 0.03) * s.r; h.twist += (0.08 - cut * 0.12 * (1 - two)) * s.r; h.roll -= 0.03 * cut * (1 - two); h.turn = -0.05 * s.r;
  },
};

const cords = (kind: string, r: number, color: string): Record<string, Make> => Object.fromEntries([5, 10, 20, 40].map((n) => [`craft-${kind}${n}`, (S: Parameters<Make>[0]) => new Build().log(S.plain, [0, 0, 0], [0, 0, -n / 100], r, color, r, 5)]));
/** A rod whittled round, through places along it: `[z, thickness]`. */
const rod = (b: Build, m: Stuff, pts: readonly (readonly [number, number])[], color: string, sides = 8) => { for (let i = 1; i < pts.length; i++) b.log(m, [0, 0, pts[i - 1][0]], [0, 0, pts[i][0]], pts[i - 1][1], color, pts[i][1], sides); return b; };
const PALE = '#dcc194', BARK = '#6d5539', BONE = '#e2d8bf', CORD = '#c9b283';
// ---- With a needle, a cord, and what lies in the lap

/** How high your lap is, cross-legged: what's laid over it lies so, and falls away past the knees. */
const lap = (x: number, z: number) => { const e = Math.max(Math.abs(x) - 0.33, -z - 0.32, z - 0.16, 0); return 0.25 - 0.03 * Math.exp(-((x / 0.09) ** 2) - (((z + 0.02) / 0.12) ** 2)) - 0.235 * smooth(e / 0.17); };
/** What's spread over it comes up off the ground in a bundle in the left hand, and opens out as it's drawn across. */
const spread = (x: Hands, what: string, s: Sat, L: V) => { const k = ramp(0.35, 1, s.r); if (s.has) x.props.push({ what, at: between([L[0], L[1] - 0.24, L[2]], [0, 0, 0], k), size: mix(0.22, 1, k) }); };
/** Drawing a thread through and out: in at the seam, the needle taken again on the far side, up and out as long as the thread is, a tug, and back. As it was recorded (80_04): most of the time goes to finding the place. */
const DRAW: readonly (readonly number[])[] = [[0, 0.06, 0.03, 0.02], [0.14, 0.03, 0.012, 0], [0.24, -0.015, 0.0, -0.005], [0.32, 0.0, 0.02, -0.01], [0.42, 0.13, 0.12, -0.03], [0.6, 0.35, 0.27, -0.03], [0.68, 0.37, 0.27, -0.02], [0.86, 0.12, 0.08, 0.02]];
/** Mending: the worst of it lies uppermost in your lap, a patch over it, and the needle goes in, and the thread's drawn out long to the side, and in again. Then the thread's bitten through, and your hand goes over the seam. */
const mend = (what: string, seam: V, holds: V, thumb: V): Act => ({
  into: SIT, beat: 1020, out: 2100, least: 2, most: 2, low: 'sit', spot: [0, 0.35, -0.15],
  start: SETTLE, beats: [{ at: 0.14, what: 'push', k: 0.15 }, { at: 0.44, what: 'pull', k: 0.35 }, { at: 0.64, what: 'pull', k: 0.2 }], end: [{ at: 0.34, what: 'strike', k: 0.4 }, ...UP(0.5)],
  pose(h, c, x) {
    const s = sit(h, c, TAILOR, 0.5), u = c.u, v = c.vary(1), [dx, dy, dz] = path(u, DRAW, true), pull = swell(0.32, 0.58, 0.68, 0.92, u), bite = swell(0.02, 0.13, 0.2, 0.3, c.over), pat = swell(0.26, 0.34, 0.44, 0.52, c.over), S = off(seam, [-1, 0, 0.15], (c.n + ramp(0.7, 1, u)) * 0.016), long = 1 + v * 0.12;
    const L = off(holds, [-0.6, 0.2, 0], 0.02 * pull); at(h, s, 'L', L, thumb, 0.25); spread(x, what, s, [h.lx, h.ly, h.lz]);
    const R = between(between([S[0] + dx * long, S[1] + 0.03 + dy * long, S[2] + dz], [0.05, 0.63, -0.09], bite), [S[0] + 0.05 * Math.sin(c.over * 60), S[1] + 0.035, S[2] - 0.02], pat); at(h, s, 'R', R, unit(-0.8, mix(-0.35, 0.35, pull), -0.5), 0.08 + 0.8 * pat, 0.15);
    if (s.has && pat < 0.05 && c.over < 0.4) { x.props.push({ what: 'craft-needle', hand: 'R', at: [0, -0.012, -0.035] }); if (s.r > 0.97) strung(x, S, [h.rx, h.ry, h.rz], 'thread'); }
    h.lean += (0.05 - pull * 0.05) * s.r + bite * 0.12; h.nod += (0.1 + 0.05 * pull) * s.r + bite * 0.1; h.twist += (0.03 - pull * 0.16) * s.r; h.roll -= pull * 0.05 * s.r; h.tilt = 0.08 * s.r + bite * 0.12; h.turn = (0.04 - pull * 0.02) * s.r;
  },
});
/**
 * A robe out of hides, too much for a needle: along the seam the awl goes in with your weight on it, one, two, three; it's laid by your knee, and the cord is drawn through what it has made,
 * the length of your arm and more, and hauled tight.
 */
const robe: Act = {
  into: SIT, beat: 2300, out: 2000, least: 1, most: 1, low: 'sit', spot: [0, 0.3, -0.18],
  start: SETTLE, beats: [{ at: 0.075, what: 'strike', say: 'cloth', k: 0.8 }, { at: 0.185, what: 'strike', say: 'cloth', k: 1 }, { at: 0.295, what: 'strike', say: 'cloth', k: 0.8 }, { at: 0.4, what: 'place', say: 'knock', k: 0.15 }, { at: 0.6, what: 'pull', k: 0.5 }, { at: 0.87, what: 'pull', k: 1 }], end: [{ at: 0.16, what: 'strike', k: 0.3 }, ...UP(0.44)],
  pose(h, c, x) {
    const s = sit(h, c, TAILOR, 0.44), u = c.u, y = lap(0, -0.15) + 0.02, done = swell(0.02, 0.16, 0.3, 0.42, c.over), [rx, ry, rz] = path(u, [[0, 0.02, 0.14, 0.03], [0.04, 0.02, 0.16, 0.03], [0.075, 0.02, 0.045, 0], [0.09, 0.02, 0.045, 0], [0.14, 0.045, 0.16, 0.03], [0.185, 0.05, 0.042, 0], [0.2, 0.05, 0.042, 0], [0.25, 0.08, 0.15, 0.03], [0.295, 0.08, 0.045, 0], [0.315, 0.08, 0.05, 0],
      [0.4, 0.29, 0.03, 0.08], [0.43, 0.27, 0.04, 0.07], [0.5, 0.03, 0.04, 0], [0.53, 0.02, 0.05, 0], [0.64, 0.42, 0.26, -0.02], [0.68, 0.44, 0.27, 0], [0.78, 0.08, 0.05, 0], [0.8, 0.06, 0.05, 0], [0.89, 0.46, 0.22, -0.04], [0.95, 0.47, 0.22, -0.03], [1, 0.4, 0.2, -0.03]]);
    const stab = bump(0.08, 0.02, u) + bump(0.19, 0.02, u) + bump(0.3, 0.02, u), pull = swell(0.53, 0.62, 0.68, 0.77, u) + swell(0.8, 0.88, 1.2, 1.3, u) * (1 - ramp(0.02, 0.2, c.over));
    at(h, s, 'L', [-0.13 - pull * 0.05, y + 0.02 + pull * 0.03, -0.17 + done * 0.1], [0.9, 0.05, -0.4], 0.3 + 0.5 * done); spread(x, 'craft-robe', s, [h.lx, h.ly, h.lz]);
    at(h, s, 'R', between([rx - 0.0, y + ry, -0.16 + rz], [0.16, y + 0.05, -0.24 + 0.2 * Math.sin(c.over * 9)], ramp(0.02, 0.16, c.over)), unit(...between([-0.1, -1, -0.15], [-0.85, 0.2, -0.45], ramp(0.34, 0.42, u))), 0.75 * done, 0.3 * (1 - ramp(0.34, 0.42, u)));
    if (s.has && u < 0.41) x.props.push({ what: 'craft-awl', hand: 'R' }); if (u > 0.5 && c.over < 0.05) strung(x, u < 0.78 ? [0.0, y, -0.16] : [0.03, y, -0.16], [h.rx, h.ry, h.rz]);
    h.lean += (0.1 + stab * 0.07 - pull * 0.16) * s.r; h.nod += 0.06 * s.r; h.twist += (0.04 - pull * 0.26) * s.r; h.roll -= pull * 0.09 * s.r; h.pz += pull * 0.02; h.turn = -0.05 * pull;
  },
};
/**
 * Cord out of bark: two strands, held where they meet in the left hand. The right one twists the far strand away from you, a roll of the wrist, brings it back over the other, and takes that up;
 * and every so often the left hand draws the finished cord off along your thigh and takes hold again.
 */
const cord: Act = {
  into: SIT, beat: 620, out: 1900, least: 3, most: 4, low: 'sit', spot: [0, 0.4, -0.15],
  start: SETTLE, beats: [{ at: 0.15, what: 'pull', k: 0.12 }, { at: 0.55, what: 'pull', k: 0.18 }, { at: 0.85, what: 'pull', k: 0.12 }], end: [{ at: 0.12, what: 'pull', k: 0.7 }, ...UP(0.4)],
  pose(h, c, x) {
    const s = sit(h, c, TAILOR, 0.4), u = c.u, v = c.vary(1), roll = path(u, [[0, 0], [0.08, 0], [0.24, 1], [0.32, 0.55], [0.46, 1], [0.64, 0.4], [1, 0]])[0], back = swell(0.44, 0.62, 0.72, 0.95, u), draw = swell(0.68, 0.82, 0.86, 1, u), test = swell(0.02, 0.12, 0.18, 0.3, c.over);
    const P = off([-0.045 - 0.055 * draw - 0.1 * test, 0.435 + 0.02 * test, -0.16], [0, 0.3, 1], 0.012 * c.vary(2)), Q: V = [P[0] + 0.15 + 0.012 * v - 0.045 * back + 0.055 * draw + 0.16 * test, P[1] + 0.02 - 0.035 * roll + 0.05 * back, P[2] - 0.02 - 0.05 * roll + 0.075 * back];
    at(h, s, 'L', P, [0.85, 0.35 + 0.1 * back, -0.4], 0.12, 0.2); at(h, s, 'R', Q, unit(-0.75, mix(0.55, -0.35, roll) + 0.2 * back, -0.45), 0.15, 0.25);
    if (s.has) x.props.push({ what: 'craft-coil', at: between([h.lx, h.ly - 0.1, h.lz], [-0.44, 0.004, -0.12], ramp(0.4, 1, s.r)), size: mix(0.3, 1, s.r) });
    if (s.r > 0.84) { const g = ramp(0.7, 0.98, s.r), l: V = [h.lx, h.ly, h.lz], r: V = [h.rx, h.ry, h.rz], p = off(l, [0.92, 0, -0.35], 0.035); strung(x, l, between(l, [-0.4, 0.014, -0.13], g)); strung(x, p, between(p, [0.14 + 0.02 * back, lap(0.14, -0.1) + 0.015, -0.1], g), 'bast'); if (g > 0.95) strung(x, p, r, 'bast'); }
    if (s.has) x.props.push({ what: 'craft-fibre', at: between([h.lx, h.ly - 0.1, h.lz], [0.17, lap(0.17, -0.1), -0.1], ramp(0.4, 1, s.r)), size: mix(0.3, 1, s.r) });
    h.lean += (0.07 - 0.02 * back) * s.r - test * 0.06; h.nod += (0.12 + 0.03 * roll) * s.r; h.twist += (0.03 * roll - 0.05 * draw) * s.r; h.roll += (0.02 * back - 0.03 * draw) * s.r; h.tilt = 0.06 * s.r; h.py += 0.004 * roll;
  },
};
/** Snow goggles: a strip of bark on your knee, and the slit for the eyes cut along it with the point of the knife, drawn hard; then up to your eyes to see by, a hand to each end, and the cord tied at the back of your head. */
const goggles: Act = {
  into: SIT, beat: 640, out: 2600, least: 3, most: 3, low: 'sit', spot: [0, 0.36, -0.15],
  start: SETTLE, beats: [{ at: 0.18, what: 'push', k: 0.2 }, { at: 0.4, what: 'pull', k: 0.5 }], end: [{ at: 0.1, what: 'reach', k: 0.2 }, { at: 0.32, what: 'pull', say: 'rope', k: 0.4 }, { at: 0.41, what: 'pull', say: 'rope', k: 0.5 }, ...UP(0.6)],
  pose(h, c, x) {
    const s = sit(h, c, TAILOR, 0.6), u = c.u, o = c.over, run = path(u, [[0, 0], [0.14, 0], [0.2, 0.02], [0.5, 1], [0.58, 1.05], [0.9, 0.05], [1, 0]])[0], bite = swell(0.08, 0.17, 0.48, 0.56, u) * (o ? 0 : 1), up = swell(0.08, 0.2, 0.5, 0.62, o), tie = swell(0.24, 0.32, 0.42, 0.49, o), v = c.vary(1);
    const M = between([0, 0.36 - 0.006 * bite, -0.17], [0, 0.814, 0.022], up), front = unit(...between([0, 0.8, -0.6], [0, 0.02, -1], up)), top = unit(...between([0, 0.6, 0.8], [0, 1, 0.02], up));
    const knot = Math.sin(o * 130) * 0.014, L = between(off(M, [-1, 0, 0], 0.085, front, -0.02 - 0.02 * up), [-0.055 + knot, 0.79, 0.19], tie), R = between(off(M, [1, 0, 0], 0.085, front, -0.02 - 0.02 * up), [0.055 - knot, 0.79, 0.2], tie);
    at(h, s, 'L', L, unit(...between([0.9, 0.2, -0.4], [0.3, 0.9, -0.2], Math.max(up, tie))), 0.25, 0.9 * tie); at(h, s, 'R', between([0.18, 0.4, -0.12], R, ramp(0.06, 0.2, o)), unit(...between([-0.8, 0.2, -0.4], [-0.3, 0.9, -0.2], Math.max(up, tie))), 0.2, 0.9 * tie);
    if (s.has) x.props.push({ what: 'craft-goggles', at: tie > 0 || up > 0.99 ? M : off([h.lx, h.ly, h.lz], [1, 0, 0], 0.085, front, 0.02 + 0.02 * up), dir: front, up: top });
    if (s.q > 0.66 && o < 0.05) { const T: V = [M[0] - 0.058 + 0.112 * run, M[1] + 0.006 + 0.03 * (1 - bite) * (s.r), M[2] - 0.002 * v], b = unit(-0.72, -0.5, -0.45); tool(h, x, 'knife', off(T, b, -0.172), b, [-0.6, -0.7, 0.3], [NaN, 0]); }
    h.lean += (0.06 + bite * 0.05 - 0.02 * run) * s.r - up * 0.22; h.nod += (0.18 - up * 0.52) * s.r; h.twist += (0.03 - run * 0.07) * s.r * (1 - up); h.tilt = 0.06 * s.r * (1 - up); h.turn = 0.12 * Math.sin(o * 22) * swell(0.42, 0.48, 0.5, 0.58, o); h.roll -= 0.02 * run * s.r * (1 - up);
  },
};
/** Lacing a snowshoe across your knees: the cord goes down through the web, is caught again under the frame, and hauled out to the side with your back in it while a thumb holds what's done; and over again. A new one's frame is first bent round, a hand at each end. */
const lace = (fresh: boolean): Act => ({
  into: SIT, beat: fresh ? 760 : 830, out: 1900, least: fresh ? 3 : 2, most: 3, low: 'sit', spot: [0, 0.34, -0.14],
  start: SETTLE, beats: [{ at: 0.13, what: 'push', k: 0.2 }, { at: 0.5, what: 'pull', k: 0.7 }], end: [{ at: 0.1, what: 'strike', say: 'knock', k: 0.35 }, { at: 0.2, what: 'strike', say: 'knock', k: 0.25 }, ...UP(0.42)],
  pose(h, c, x) {
    const s = sit(h, c, TAILOR, 0.42), u = c.u, v = c.vary(1), bend = fresh && c.n === 0 && !c.over ? 1 : 0, force = swell(0.1, 0.4, 0.62, 0.86, u) * bend, rap = swell(0.02, 0.1, 0.24, 0.36, c.over), pull = swell(0.3, 0.58, 0.68, 0.94, u) * (1 - bend) * (1 - rap);
    const C: V = [-0.04, 0.345 - 0.01 * pull + 0.012 * force, -0.15], tip = unit(-1, 0.03 * v - 0.05 * pull, 0.1), face = unit(-0.03 + 0.08 * pull, 0.88, 0.42), out = path(u, [[0, 0.1, 0.09, 0.01], [0.13, 0.08, 0.03, 0], [0.22, 0.14, -0.035, 0.08], [0.3, 0.17, -0.02, 0.09], [0.44, 0.27, 0.07, 0.08], [0.6, 0.45, 0.19 + 0.03 * v, 0.07], [0.68, 0.46, 0.2, 0.07], [0.88, 0.16, 0.13, 0.04]], true);
    const ease = bend * swell(0, 0.1, 0.86, 1, u), L = between([-0.27, C[1] - 0.005, -0.045], [-0.38 + 0.03 * force, C[1] + 0.035, -0.16 + 0.03 * force], ease), R = between([C[0] + out[0], C[1] + out[1], C[2] + out[2]], [0.3 - 0.03 * force, C[1] + 0.035, -0.17 + 0.03 * force], ease), knuckle: V = [0.06, C[1] + 0.06 - 0.03 * Math.abs(Math.sin(c.over * 42)), -0.17];
    at(h, s, 'L', L, unit(...between([0.95, 0.1, -0.1], [0.25, 0.2, -0.9], ease)), 0.2, 0.2 * ease); at(h, s, 'R', between(R, knuckle, rap), unit(...between([-0.8, 0.3 * pull - 0.2, -0.5], [-0.25, 0.2, -0.9], ease)), 0.1, 0.25 * ease);
    const k = ramp(0.35, 1, s.r); if (s.has) x.props.push({ what: fresh ? 'craft-hoop' : 'craft-shoe', at: between([h.lx, h.ly, h.lz], C, k), dir: tip, up: face, size: mix(0.3, 1 - 0.02 * force, k) });
    if (s.r > 0.97 && c.over < 0.04 && !bend) strung(x, [C[0] + 0.085, C[1] + 0.005, C[2] + 0.01], [h.rx, h.ry, h.rz]);
    h.lean += (0.05 - pull * 0.14 + force * 0.09) * s.r; h.twist += (0.03 - pull * 0.24) * s.r; h.roll -= pull * 0.08 * s.r; h.nod += (0.1 + 0.05 * pull) * s.r; h.tilt = 0.05 * s.r; h.turn = 0.06 * pull; h.py += 0.006 * force;
  },
});
/**
 * A lamp out of a stone with a hollow in it: it sits in your lap in the crook of the left hand, and is pecked deeper with a smaller one, quick and light, round and round. Then the grit's
 * blown out of it and a wick of moss rolled between the fingers and laid in.
 */
const lamp: Act = {
  into: SIT, beat: 270, out: 2500, least: 6, most: 8, low: 'sit', spot: [0, 0.33, -0.14],
  start: SETTLE, beats: [{ at: 0.5, what: 'strike', say: 'clack', k: 0.35 }], end: [{ at: 0.2, what: 'reach', k: 0.2 }, { at: 0.44, what: 'place', say: 'grass', k: 0.5 }, ...UP(0.55)],
  pose(h, c, x) {
    const s = sit(h, c, TAILOR, 0.55), u = c.u, o = c.over, hit = path(u, [[0, 1], [0.3, 0.9], [0.5, 0], [0.58, 0.12], [1, 1]])[0], round = (c.n + smooth(u)) * 1.1, blow = swell(0.02, 0.08, 0.12, 0.2, o), wick = ramp(0.2, 0.3, o), B = between([-0.045, 0.31, -0.15], [-0.03, 0.44, -0.15], swell(0.02, 0.09, 0.44, 0.55, o));
    at(h, s, 'L', off(B, [-1, -0.12, 0], 0.075), unit(0.35, 0.2, -0.9), 0.5, 0.1); if (s.has) x.props.push({ what: 'craft-bowl', at: off([h.lx, h.ly, h.lz], [1, 0.12, 0], 0.075), dir: [Math.sin(round * 0.15), 0, -1], up: unit(0.12 + blow * 0.3, 1, 0.12 + blow * 0.2) });
    const spin = Math.sin(o * 95) * 0.02 * swell(0.22, 0.28, 0.36, 0.4, o), R = between(off(B, [1, 0, 0], 0.03 + 0.012 * Math.sin(round), [0.3, 1, 0.1], 0.118 + hit * (0.07 + 0.015 * c.vary(1))), between([0.1 + spin, 0.47, -0.13], off(B, [0.35, 1, 0], 0.045), ramp(0.36, 0.43, o)), wick);
    at(h, s, 'R', R, unit(...between([-0.3 - 0.12 * hit, -0.9, -0.25], [-0.6, 0.1, -0.7], wick)), 0.1 + 0.1 * wick, 0.55 * (1 - wick)); if (s.has && o < 0.19) x.props.push({ what: 'craft-pecker', hand: 'R', at: [-0.006, -0.012, -0.056], up: [0, 0, 1], dir: [0.3, 1, 0], size: 1 - ramp(0.15, 0.19, o) }); else if (o > 0.22 && s.q > 0.8) x.props.push({ what: 'craft-wick', hand: 'R', at: [0, -0.02, -0.02], size: ramp(0.22, 0.26, o) });
    h.lean += (0.06 + 0.012 * (1 - hit)) * s.r + blow * 0.12; h.nod += (0.16 - 0.03 * wick) * s.r; h.twist += (0.05 - 0.02 * hit) * s.r; h.tilt = (0.05 + 0.03 * c.vary(2)) * s.r; h.roll += 0.01 * hit;
  },
};

/**
 * Making a bow drill: the board's laid down between your feet and the spindle's cut to a blunt point, like a pencil: short cuts off the end, a roll of the fingers between them. And when
 * that's done, it's stood in its board and spun between your palms, down the length of it, to see that it runs true.
 */
const DRILL_IN = 1250, BOARD: V = [0.04, 0.012, -0.3];
const drill: Act = {
  into: DRILL_IN, beat: 430, out: 2600, least: 3, most: 4, low: 'sit', spot: [0.05, 0.42, -0.22], flies: 'wood',
  start: [...SETTLE.slice(0, 3), { at: 0.66, what: 'grab', say: 'rummage', k: 0.4 }, { at: 0.8, what: 'place', say: 'knock', k: 0.3 }, { at: 0.95, what: 'grab', k: 0.3 }],
  beats: [{ at: 0.3, what: 'push', k: 0.4 }, FLICK(0.52)], end: [{ at: 0.15, what: 'place', say: 'knock', k: 0.2 }, ...[0.23, 0.31, 0.39, 0.47].map((at): Beat => ({ at, what: 'push', say: 'rubhands', k: 0.7 })), ...UP(0.6)],
  pose(h, c, x) {
    const s = sit(h, c, EASY, 0.6, DRILL_IN), u = c.u, o = c.over, run = path(u, [[0, 0], [0.12, 0.02], [0.48, 1], [0.58, 1.08], [0.9, 0.08], [1, 0]])[0], bite = swell(0.05, 0.16, 0.42, 0.54, u) * (o ? 0 : 1), try_ = swell(0.05, 0.17, 0.5, 0.6, o), rub = Math.sin(clamp((o - 0.17) / 0.33) * Math.PI * 6) * swell(0.15, 0.2, 0.46, 0.5, o), low = ramp(0.18, 0.48, o) * 0.07;
    const a = unit(...between([0.5 + 0.04 * c.vary(2), 0.02, -0.86], [0, 0.999, 0.02], try_)), turned = c.n * 1.05 + ramp(0.55, 0.95, u) * 1.05 + rub * 2.6, stood: V = [BOARD[0] - 0.02, 0, BOARD[2] + 0.02], L = between([-0.1, 0.4, -0.11], [stood[0] - 0.03, 0.24 - low, stood[2] + 0.012 + rub * 0.045], try_); L[2] += bite * 0.012;
    at(h, s, 'L', L, unit(...between(a, [0.25, 0.95, -0.2], try_)), 0.95 * try_, 0.2 * try_);
    const S = between([h.lx, h.ly, h.lz], [stood[0], 0.18, stood[2]], ramp(0.7, 1, try_)); if (s.has) x.props.push({ what: 'craft-spindle', at: S, dir: a, up: [Math.sin(turned) * 0.99, 0.05 + Math.cos(turned) * (1 - try_), Math.cos(turned) * try_] });
    // The right hand has the board first, out of the pack, and goes back for the knife.
    const give = { ...s, r: ramp(0.6, 0.78, s.q) }, work = between([0.2, 0.36, -0.12], [stood[0] + 0.03, 0.25 - low, stood[2] + 0.008 - rub * 0.045], try_), back = ramp(0.82, 0.95, s.q); at(h, give, 'R', between([BOARD[0] + 0.02, 0.045, BOARD[2] + 0.12], work, back), unit(...between([-0.1, -0.1, -1], between([-0.7, 0.2, -0.7], [-0.25, 0.95, -0.2], try_), back)), 0.95 * try_, 0.2 * try_);
    if (s.q > 0.6) x.props.push({ what: 'craft-board', at: between([h.rx - 0.02, h.ry - 0.033, h.rz - 0.12], BOARD, ramp(0.76, 0.81, s.q)), dir: [0.12, 0, -1], size: ramp(0.58, 0.66, s.q) });
    if (s.q > 0.83 && o < 0.03) pare(h, x, L, a, mix(0.1, 0.17, run), 0.011 + 0.028 * (1 - bite), unit(-0.88, 0.14, -0.45 + run * 0.1));
    h.lean += (0.05 + bite * 0.03) * s.r + swell(0.62, 0.72, 0.8, 0.92, s.q) * 0.3 * (o ? 0.6 : 1) + try_ * (0.36 + 0.3 * low); h.nod += (0.12 - try_ * 0.05) * s.r; h.twist += (0.06 - run * 0.07 * (1 - try_) + rub * 0.04) * s.r; h.tilt = 0.06 * s.r; h.roll -= rub * 0.015;
  },
};

// ---- On your knees, at what lies on the ground

const KNEEL = 880;
/** Down on both knees with the pack off, up off your heels and over the work: `up` 0..1, sat back to stretched out. The left hand has its things from the ground beside you. */
function kneel(h: Hold, c: Clock, over = 1.12, stay = 0.4, pack = true): Sat {
  const k = c.over ? 1 - clamp((c.over - stay) / (1 - stay)) : c.go, q = c.over ? k : clamp(c.t * 1000 / KNEEL); down(h, 'knees', k, { py: 0.39, pz: 0.09, fxL: -0.14, fxR: 0.14, fzL: 0.42, fzR: 0.45, kL: 0.3, kR: 0.34, lean: over, ppitch: 0.12, nod: 0.3 }); if (pack) h.off = ramp(0.03, 0.55, k);
  return { by: [-0.38, 0.09, -0.12], k, q, r: ramp(0.66, 0.98, q), has: q > 0.62, come: mix(0.25, 1, ramp(0.62, 0.8, q)) };
}
/** Rocks you to and fro on your knees over your planted toes. */
const rock = (h: Hold, k: number) => { h.pz -= 0.1 * k; h.py += 0.05 * k; h.lean += 0.14 * k; };
const DOWN_TO: Beat[] = [...SETTLE.slice(0, 3), { at: 0.72, what: 'grab', say: 'rummage', k: 0.4 }];
/** What's opened out on the ground before you, from a bundle in the left hand. */
const unroll = (h: Hold, x: Hands, what: string, s: Sat) => { const k = ramp(0.1, 0.85, s.r); if (s.has) x.props.push({ what, at: between([h.lx, h.ly - 0.05, h.lz], [0, 0, 0], k), size: mix(0.12, 1, k) }); };

/** Patching the tarp where it's torn: spread before your knees, the flat of the left hand keeping it still, the awl through both edges with your weight on it, and the cord hauled up through after it, as far as the arm goes. */
const patch: Act = {
  into: KNEEL, beat: 1050, out: 1700, least: 2, most: 2, low: 'knees', spot: [0.05, 0.03, -0.5],
  start: [...DOWN_TO, { at: 0.88, what: 'place', say: 'tarp', k: 0.9 }], beats: [{ at: 0.13, what: 'strike', say: 'tarp', k: 0.3 }, { at: 0.44, what: 'pull', say: 'rope', k: 0.7 }], end: [{ at: 0.14, what: 'push', say: 'tarp', k: 0.5 }, ...UP(0.4)],
  pose(h, c, x) {
    const s = kneel(h, c, 1.12, 0.4), u = c.u, v = c.vary(1), [dx, dy, dz] = path(u, DRAW, true), pull = swell(0.32, 0.58, 0.68, 0.92, u) * (1 - ramp(0, 0.2, c.over)), stab = bump(0.13, 0.05, u), press = swell(0.04, 0.16, 0.3, 0.42, c.over), S: V = [0.06 - (c.n + ramp(0.7, 1, u)) * 0.03, 0.02, -0.5];
    at(h, s, 'L', between([S[0] - 0.17, 0.05, S[2] + 0.03], [S[0] - 0.24, 0.05, S[2] + 0.05], press), [0.8, 0, -0.6], 0.9); unroll(h, x, 'craft-tarp', s);
    at(h, s, 'R', between([S[0] + dx * (1 + 0.1 * v), 0.075 + dy * 1.25 - stab * 0.01, S[2] + dz + pull * 0.08], [S[0] + 0.04 + 0.1 * Math.sin(c.over * 24), 0.055, S[2] - 0.02], press), unit(...between([-0.45, -0.85, -0.25], [-0.8, 0.3, -0.5], Math.max(pull, press))), 0.9 * press, 0.35 * (1 - pull));
    if (s.has && c.over < 0.42) x.props.push({ what: 'craft-awl', hand: 'R', size: 0.9 * (1 - ramp(0.02, 0.06, c.over)) + 0.001 }); if (s.r > 0.97 && u > 0.2 && c.over < 0.03) strung(x, S, [h.rx, h.ry, h.rz]);
    rock(h, (0.75 - 0.3 * pull) * s.r + 0.1 * stab); h.py -= 0.05 * s.r; h.lean += (0.1 - pull * 0.2) * s.r; h.twist += (0.05 - pull * 0.24) * s.r; h.roll -= 0.07 * pull * s.r; h.nod += 0.06 * s.r; h.turn = (0.03 - 0.06 * pull) * s.r;
  },
};
/**
 * Rawhide: a hide cut round and round from its edge in one long strip. Your knees hold it down, the left hand keeps the strip taut, and the knife, its back to the ground, is drawn towards you through it;
 * then both shift along.
 */
const rawhide: Act = {
  into: KNEEL, beat: 760, out: 1700, least: 2, most: 3, low: 'knees', spot: [0.15, 0.02, -0.55],
  start: [...DOWN_TO, { at: 0.88, what: 'place', say: 'curtain', k: 0.6 }], beats: [{ at: 0.22, what: 'pull', k: 0.8 }, { at: 0.82, what: 'push', say: 'curtain', k: 0.2 }], end: [{ at: 0.12, what: 'pull', say: 'cloth', k: 0.8 }, ...UP(0.36)],
  pose(h, c, x) {
    const s = kneel(h, c, 1.1, 0.36), u = c.u, v = c.vary(1), run = path(u, [[0, 0], [0.12, 0.01], [0.4, 0.55], [0.66, 1], [0.74, 1], [0.96, 0.02], [1, 0]])[0], bite = swell(0.04, 0.14, 0.64, 0.74, u) * (c.over ? 0 : 1), done = swell(0.02, 0.14, 0.28, 0.4, c.over), C = [0.25 - 0.09 * run + 0.02 * Math.sin(run * 3), 0.02, -0.74 + 0.33 * run + 0.02 * v] as V;
    const L = between([C[0] - 0.2, 0.2 + 0.08 * run, C[2] + 0.13], [-0.1, 0.5, -0.45], done); at(h, s, 'L', L, unit(0.9, 0.15, -0.35), 0.05); unroll(h, x, 'craft-hide', s);
    at(h, s, 'R', between([0.26, 0.2, -0.45], [0.12, 0.38, -0.5], done), unit(-0.7, 0.2, -0.6)); if (s.q > 0.6 && c.over < 0.02) { const b = unit(-0.12 - 0.1 * run, -0.7, -0.62 + 0.2 * run); tool(h, x, 'knife', off([C[0], C[1] + 0.05 * (1 - bite), C[2]], b, -0.165), b, [0.05, -0.5, 0.85], [NaN, 0]); }
    { const q = 1 - ramp(0.45, 0.95, s.r), a = c.n + ramp(0.66, 1, u); if (s.r > 0.06) x.props.push({ what: 'craft-thongs', at: between([-0.3, 0.012, -0.36], [h.lx + 0.02, h.ly - 0.07, h.lz], q), dir: [Math.sin(a), 0, -Math.cos(a)], size: (0.55 + 0.45 * clamp((c.n + u) / c.of)) * ramp(0.05, 0.4, s.r) }); }
    if (s.r > 0.97) { const l: V = [h.lx, h.ly, h.lz], j = [C[0] - 0.012, 0.016, C[2]] as V; if (!c.over || done > 0.02) strung(x, c.over ? [0.1, 0.02 + 0.3 * done, -0.5] : j, l, 'thong'); strung(x, l, [-0.28, 0.03, -0.36], 'thong'); }
    rock(h, (0.8 - run) * s.r * (1 - done) - 0.5 * done); h.twist += (0.02 - run * 0.14) * s.r; h.roll += (0.03 - 0.06 * run) * s.r; h.nod += 0.08 * s.r; h.turn = -0.05 * s.r;
  },
};
/** Scraping a hide laid over the ground, hair down: the knife across you, a hand at each end of it, and shoved away from you with your whole weight, and back light; and again beside that. */
const scrape: Act = {
  into: KNEEL, beat: 720, out: 1700, least: 3, most: 4, low: 'knees', spot: [0, 0.04, -0.6],
  start: DOWN_TO, beats: [{ at: 0.24, what: 'push', k: 0.8 }], end: [{ at: 0.14, what: 'grab', k: 0.2 }, ...UP(0.36)],
  pose(h, c, x) {
    const s = kneel(h, c, 1.02, 0.36), u = c.u, run = path(u, [[0, 0], [0.12, 0.0], [0.34, 0.5], [0.54, 1], [0.6, 1.03], [0.92, 0.05], [1, 0]])[0], bite = swell(0.04, 0.14, 0.52, 0.62, u) * (c.over ? 0 : 1), along = 0.07 * c.vary(3), rise = 0.06 * (1 - bite), O: V = [0.1 + along, 0.05 + rise, -0.39 - 0.27 * run], wipe = swell(0.03, 0.14, 0.26, 0.36, c.over);
    const d = unit(-1, 0.02 + 0.25 * wipe, -0.12 - 0.1 * run), K = between(O, [0.16, 0.36 + 0.03 * Math.sin(c.over * 50), -0.42], wipe);
    // (the left hand opens the hide out, and then takes the end of the knife)
    at(h, s, 'L', between([-0.13, 0.08, -0.45], off(K, d, 0.17), c.over ? 1 : ramp(0.8, 1, s.r)), [0.95, 0, -0.3], 0.4 * (1 - s.r)); unroll(h, x, 'craft-raw', s); at(h, s, 'R', between(O, [0.2, 0.36, -0.42], wipe), [-1, 0.05, -0.2]);
    if (s.q > 0.6 && c.over < 0.4) tool(h, x, 'knife', K, d, [0, -0.75 - wipe, -0.6 + 0.3 * bite], [s.r > 0.99 ? -0.17 : NaN, 0]);
    h.py -= (0.025 + 0.01 * run - 0.025 * wipe) * s.r; h.pz -= 0.05 * run * s.r; h.lean += (0.1 + 0.33 * run - 0.45 * wipe) * s.r; h.ppitch += 0.12 * run * s.r; h.nod += (0.05 - 0.14 * run + 0.1 * wipe) * s.r; h.twist += along * 0.8 * s.r; h.roll += 0.02 * c.vary(2) * s.r;
  },
};
/** Scraping one that's laced in its frame, standing before it: the knife laid across, a hand at each end, and drawn down with your knees and your weight, from as high as your breast to below your belt, where the skin is whether the frame stands on bare ground or deep in snow. */
const scrapeUp: Act = {
  into: 520, beat: 760, out: 700, least: 3, most: 4, spot: [0, 0.95, -0.56],
  start: [{ at: 0.5, what: 'grab', k: 0.4 }], beats: [{ at: 0.24, what: 'pull', k: 0.8 }], end: [{ at: 0.4, what: 'shift', k: 0.3 }],
  pose(h, c, x) {
    const k = c.go, u = c.u, run = path(u, [[0, 0], [0.12, 0.01], [0.36, 0.55], [0.58, 1], [0.64, 1.03], [0.92, 0.04], [1, 0]])[0], bite = swell(0.04, 0.14, 0.56, 0.66, u) * k, along = 0.08 * c.vary(3), y = mix(1.2, 0.74, run), slope = (1.05 - y) * 0.2;
    Object.assign(h, { fxL: mix(-0.115, -0.17, k), fzL: -0.14 * k, fxR: mix(0.115, 0.18, k), fzR: 0.2 * k, faR: 0.2 + 0.2 * k, kL: 0.2, kR: 0.2 }); h.py = mix(0.962, 0.925 - 0.105 * run, k); h.pz = (0.04 + 0.03 * run) * k; h.lean = 0.03 + (0.19 + 0.3 * run) * k; h.nod = (0.1 + 0.18 * run) * k; h.twist = along * 0.7 * k; h.roll = 0.03 * c.vary(2) * k; h.pyaw = -0.05 * k; h.fpR = 0.25 * k;
    const away = ramp(0.02, 0.22, c.over), K = between([0.1 + along, y, -0.505 + slope + 0.03 * (1 - bite)], [0.12, 1.08, -0.34], away), wipe = swell(0.08, 0.2, 0.4, 0.55, c.over);
    if (c.over < 0.42) tool(h, x, 'knife', K, unit(-1, 0.03 + 0.4 * away, 0.02 - 0.3 * away), [0, -0.55, -0.8], [c.t > 0.42 && !c.over ? -0.17 : NaN, 0]);
    hand(h, 'L', between([-0.07 + along, y, K[2]], [-0.02 + 0.05 * Math.sin(c.over * 40), 1.13, -0.37], away), [1, 0, 0], ramp(0.2, 0.8, k) * (c.over ? wipe + (1 - ramp(0, 0.24, c.over)) * (1 - wipe) : 1), 0.3);
  },
};

// ---- The toboggan, an evening at a time (what's too big to come out of a hand comes up out of the snow or the grass beside you, where it lay, and sinks back into it)

/** How the boards lie: along `d` over the ground, on past the head of what splits them. */
const GRAIN = unit(0.28, 0, -0.96);
/** Splitting boards: the blade set along the grain on top of a birch log and tapped down into it with a billet, further on each time as the crack runs. With only a saw in the kit it's a wooden wedge that's driven. */
const split = (kind: 'hatchet' | 'axe' | null): Act => ({
  into: KNEEL + 190, beat: 470, out: 1700, least: 4, most: 5, low: 'knees', stays: 4000, spot: [0, 0.18, -0.58], flies: 'wood',
  start: [...DOWN_TO.map((q) => ({ ...q, at: q.at * 0.9 })), { at: 0.74, what: 'place', say: 'logroll', k: 0.6 }, { at: 0.93, what: 'grab', say: 'sticks', k: 0.6 }], beats: [{ at: 0.5, what: 'strike', say: 'peg', k: 0.8 }, { at: 0.56, what: 'free', say: 'snap', k: 0.4, only: 'last' }], end: [{ at: 0.1, what: 'free', say: 'wrench', k: 0.8 }, ...UP(0.36)],
  pose(h, c, x) {
    const s = kneel(h, c, 1.0, 0.36), u = c.u, v = c.vary(1), hit = path(u, [[0, 0.75], [0.2, 1], [0.32, 0.96], [0.5, 0], [0.56, 0.06], [0.78, 0.4], [1, 0.75]])[0] * (1 + 0.1 * v), sunk = 0.024 * smooth((u - 0.48) / 0.05) * (c.n === c.of - 1 ? 1 : 1 - ramp(0.64, 0.86, u)), wrench = swell(0.02, 0.1, 0.16, 0.26, c.over), done = ramp(0.2, 0.34, c.over), along = kind ? 0.055 * (c.n + ramp(0.62, 0.95, u)) : 0.022 * (c.n + ramp(0.62, 0.95, u)) - 0.08, crack = 0.3 + 0.13 * (c.n + ramp(0.48, 0.6, u)), far = kind === 'axe' ? 0.6 : 0.3, deep = kind === 'axe' ? 0.2 : 0.117, held = kind === 'axe' ? -0.33 : 0, ms = c.t * 1000;
    const H = off([-0.045, 0.172 + (kind ? deep : 0.085) - (kind ? 0.006 : 0.018) - sunk + 0.02 * ramp(0.62, 0.8, u) * (1 - ramp(0.8, 1, u)), -0.52], GRAIN, along), grip = off(H, GRAIN, -far), lie: V = [0.07 * wrench, 0, 0];
    if (s.has || c.over) { const B = off([-0.045, 0.09, -0.52], GRAIN, 0.2), k = c.over ? 1 : s.r, P = between([B[0] - 0.25, -0.105, B[2]], B, k); x.props.push({ what: 'craft-bolt', at: P, dir: GRAIN }, { what: 'craft-crack', at: off(off([-0.045, 0.173, -0.52], GRAIN, -0.215 + 0.5 * crack), [P[0] - B[0], P[1] - B[1], P[2] - B[2]], 1), dir: GRAIN, size: crack }); }
    const L = kind ? off(H, GRAIN, -Math.min(far, 0.27)) : off(H, [0, 1, 0], -0.012); at(h, s, 'L', L, kind ? GRAIN : [0.3, 0.9, -0.3]); if (!kind && s.r > 0.05) x.props.push({ what: 'craft-wedge', at: [h.lx, h.ly + 0.012, h.lz], dir: GRAIN, size: ramp(0.05, 0.6, s.r) });
    if (kind && s.q > 0.45 && c.over < 0.3) tool(h, x, kind, off(grip, lie, 1), GRAIN, [lie[0] * 6, -1, 0], [s.r > 0.93 ? -(far - Math.min(far, 0.27)) : NaN, !c.over && ms < 850 ? held : NaN]);
    const lift = Math.max(0, hit), swing = unit(...between([-0.72, -0.05, -0.62], [-0.25, 0.85, -0.42], lift)), hitAt = off(H, [0, 1, 0], kind ? 0.055 : 0.105), R = between(off(off(hitAt, unit(-0.72, -0.05, -0.62), -0.24), [0, 1, 0], 0.02), [0.3, 0.68, -0.34], lift); const from: V = c.over ? [0.5, 0.63, 0.1] : kind ? off(grip, GRAIN, -held) : [0.34, 0.12, -0.2], got = c.over ? ramp(0.8, 1, s.q) : ramp(850, 1080, ms), stoop = c.over ? 0 : Math.sin(Math.PI * got);
    // (it lets go of the handle once the left has it, and comes up again with the billet off the ground)
    hand(h, 'R', off(between(from, between(R, [0.3, 0.2, -0.3], done), got), [0.12, -0.2, 0], stoop), swing, ramp(0.44, 0.58, Math.max(s.k, s.q)), 0.3 * stoop, 0.35 * got);
    if (c.over ? s.q > 0.86 : got > 0.45) x.props.push({ what: 'craft-baton', hand: 'R', size: c.over ? ramp(0.86, 0.97, s.q) : ramp(0.45, 0.65, got) });
    rock(h, (0.05 - 0.14 * lift) * s.r); h.lean += (0.07 * (1 - lift) - 0.1 * lift) * s.r; h.twist += (0.04 - 0.16 * lift) * s.r; h.roll += 0.04 * lift * s.r; h.nod += 0.1 * s.r + 0.05 * lift; h.turn = 0.05 * s.r;
  },
});
/** Shaving a board thin: its near end against your belt, the far one on the ground, and the knife drawn up it to you in both hands, your back doing the work, a curl coming off the length of it. */
const shave: Act = {
  into: KNEEL, beat: 720, out: 1700, least: 3, most: 3, low: 'knees', stays: 4000, spot: [0, 0.22, -0.45], flies: 'wood',
  start: [...DOWN_TO, { at: 0.88, what: 'place', say: 'sticks', k: 0.5 }], beats: [{ at: 0.18, what: 'pull', k: 0.9 }, FLICK(0.64)], end: [{ at: 0.18, what: 'reach', k: 0.3 }, ...UP(0.38), { at: 0.5, what: 'place', say: 'knock', k: 0.3 }],
  pose(h, c, x) {
    const s = kneel(h, c, 1.08, 0.38), u = c.u, near: V = [0.0, 0.34, -0.17], b = unit(0.03, -0.32, -0.86), n: V = cross(cross(b, [0, 1, 0]), b), run = path(u, [[0, 0], [0.12, 0.0], [0.38, 0.5], [0.6, 1], [0.66, 1.04], [0.92, 0.05], [1, 0]])[0], bite = swell(0.05, 0.15, 0.56, 0.66, u) * (c.over ? 0 : 1), feel = swell(0.03, 0.14, 0.26, 0.38, c.over), P = off(near, b, 0.54 - 0.36 * run + 0.02 * c.vary(1), n, 0.024 + 0.035 * (1 - bite));
    if (s.has || c.over) { const k = s.r; x.props.push({ what: 'craft-stave', at: between([-0.2, c.over ? 0.012 : -0.025, -0.66], off(near, b, 0.5), k), dir: between([0, 0, -1], b, k), up: n }); }
    at(h, s, 'L', between([P[0] - 0.08, P[1], P[2]], off(near, b, 0.2 + 0.25 * swell(0.1, 0.2, 0.21, 0.32, c.over), n, 0.035), feel), [0.95, 0, -0.3], 0.7 * feel); at(h, s, 'R', off(P, [1, 0, 0], 0.095), [-1, 0, 0.05]);
    if (s.q > 0.6 && c.over < 0.3) tool(h, x, 'knife', off(off(P, [1, 0, 0], 0.09), [1, 0.4, 0.4], 0.14 * feel), unit(-1, 0.02, 0.02 + 0.1 * c.vary(2)), off([0, 0, 0], b, -1, n, -0.35), [s.r > 0.99 && !c.over ? -0.17 : NaN, 0]);
    h.lean += (0.16 - 0.42 * run * (1 - feel) - 0.2 * feel) * s.r; h.pz += (-0.03 + 0.05 * run) * s.r; h.py -= 0.02 * s.r; h.nod += (0.04 + 0.12 * run) * s.r; h.twist += 0.03 * c.vary(3) * s.r; h.roll += 0.02 * c.vary(2) * s.r;
  },
};
/** The curl of the front: `turn` radians of it, over so much of the boards. Where its lip is, forward from where the bend starts and up. */
const CURL = 0.52, lip = (turn: number): [number, number] => (turn < 0.05 ? [CURL, 0] : [CURL / turn * Math.sin(turn), CURL / turn * (1 - Math.cos(turn))]), BENDS = 10, MOST = 3.35;
/** Bending the front, hot out of the steam: both hands under the ends of the boards, heaved up, and again as they give, over and down; held there, shaking; and a cord thrown round and hauled tight to keep them so. */
const bend: Act = {
  into: KNEEL, beat: 2250, out: 1700, least: 1, most: 1, low: 'knees', stays: 4000, spot: [0, 0.2, -0.6],
  start: DOWN_TO, beats: [{ at: 0.02, what: 'grab', say: 'sticks', k: 0.7 }, { at: 0.12, what: 'pull', say: 'wrench', k: 0.8 }, { at: 0.34, what: 'push', say: 'wrench', k: 1 }, { at: 0.48, what: 'push', say: 'wrench', k: 0.6 }, { at: 0.6, what: 'reach', k: 0.3 }, { at: 0.7, what: 'pull', say: 'rope', k: 0.5 }, { at: 0.85, what: 'pull', say: 'rope', k: 1 }], end: [{ at: 0.1, what: 'strike', say: 'knock', k: 0.3 }, { at: 0.2, what: 'strike', say: 'knock', k: 0.25 }, ...UP(0.34)],
  pose(h, c, x) {
    const s = kneel(h, c, 1.1, 0.34), u = c.u, k = path(u, [[0, 0], [0.05, 0.0], [0.2, 0.4], [0.27, 0.42], [0.44, 0.9], [0.55, 1], [1, 1]])[0], tie = ramp(0.56, 0.64, u), pat = swell(0.02, 0.12, 0.2, 0.32, c.over), shake = 0.004 * Math.sin(c.t * 47) * swell(0.1, 0.3, 0.8, 0.95, u), turn = k * MOST, Z0 = -0.8, [f, y] = lip(turn), E: V = [0, 0.02 + y + shake, Z0 + f], n = Math.round(k * (BENDS - 1));
    const D = between([-0.25, -E[1] - 0.03, 0], [0, 0, 0], c.over ? 1 : s.r); if (s.has || c.over) x.props.push({ what: `craft-bend${n}`, at: [D[0], D[1], Z0] });
    const under = 1 - ramp(0.2, 0.44, u), [px, py, pz] = path(u, [[0.6, 0.13, 0.03, 0.02], [0.66, 0.06, 0.05, -0.05], [0.72, 0.0, -0.12, 0.02], [0.78, 0.1, -0.05, 0.12], [0.88, 0.26, 0.14, 0.32], [1, 0.25, 0.13, 0.3]]), hold: V = [0.14, E[1] - 0.02 * under + 0.02 * (1 - under), E[2] + 0.02];
    at(h, s, 'L', [-0.14 + 0.05 * tie, E[1] - 0.02 * under + 0.03 * (1 - under), E[2] + 0.02], unit(0.95, 0.1 + 0.2 * under, -0.2), 0.2); at(h, s, 'R', between(between(hold, [px, E[1] + py, E[2] + pz], tie), [0.12, E[1] + 0.05 + 0.05 * Math.abs(Math.sin(c.over * 32)), E[2] + 0.03], pat), unit(-0.95, 0.1 + 0.3 * tie, -0.3), 0.15 + 0.6 * pat);
    if (u > 0.64) { strung(x, off(E, D, 1, [0, -1, 0], 0.005), off([0.02, 0.03, Z0 - 0.06], D, 1)); if (!c.over) strung(x, off(E, [0, -1, 0], 0.005), [h.rx, h.ry, h.rz]); }
    const heave = swell(0.05, 0.14, 0.2, 0.28, u) + swell(0.27, 0.36, 0.46, 0.56, u), pull = swell(0.78, 0.87, 1.1, 1.2, u) * (1 - ramp(0, 0.2, c.over));
    h.pz -= 0.05 * s.r * (1 - ramp(0.05, 0.25, u)); h.lean += (0.24 - 0.46 * ramp(0.05, 0.25, u) + 0.24 * ramp(0.3, 0.5, u) - 0.12 * pull) * s.r; h.py += (-0.03 + 0.05 * heave) * s.r; h.pz -= 0.06 * ramp(0.28, 0.46, u) * s.r; h.nod += (0.12 - 0.05 * heave) * s.r; h.twist += (-0.14 * pull + 0.05 * tie) * s.r; h.roll += shake * 3 - 0.05 * pull;
  },
};
/** Lashing the crossbars down: a thumb on what's done, the cord thrown over the bar, caught under it, and hauled up tight with your back in it; and round again. Then the bar's shaken to see that it holds. */
const lash: Act = {
  into: KNEEL, beat: 920, out: 1800, least: 2, most: 3, low: 'knees', stays: 4000, spot: [0.02, 0.05, -0.48],
  start: DOWN_TO, beats: [{ at: 0.22, what: 'push', say: 'rope', k: 0.4 }, { at: 0.52, what: 'pull', say: 'rope', k: 1 }], end: [{ at: 0.1, what: 'strike', say: 'knock', k: 0.35 }, { at: 0.2, what: 'strike', say: 'knock', k: 0.25 }, ...UP(0.38)],
  pose(h, c, x) {
    const s = kneel(h, c, 1.14, 0.38), u = c.u, v = c.vary(1), [dx, dy, dz] = path(u, [[0, 0.09, 0.07, 0.0], [0.1, 0.01, 0.12, -0.02], [0.2, -0.08, 0.05, -0.02], [0.26, -0.07, 0.03, 0.0], [0.36, 0.07, 0.03, 0.01], [0.42, 0.1, 0.06, 0.03], [0.6, 0.32, 0.36, 0.17], [0.7, 0.33, 0.37, 0.18], [0.9, 0.15, 0.14, 0.05]], true), pull = swell(0.4, 0.58, 0.7, 0.88, u) * (1 - ramp(0, 0.16, c.over)), S: V = [0.02, 0.05, -0.48], test = swell(0.04, 0.12, 0.28, 0.38, c.over), jog = Math.sin(c.over * 75) * 0.012 * test;
    if (s.has || c.over) { const k = c.over ? 1 : s.r; x.props.push({ what: 'craft-sled', at: between([-0.2, -0.36, -0.6], [jog, 0, -0.56], k), dir: [-1, 0, 0] }); }
    at(h, s, 'L', between([-0.07 - 0.03 * pull, 0.085, -0.44], [-0.03 + jog, 0.075, -0.4], test), unit(0.8, 0.1, -0.6), 0.3); at(h, s, 'R', between([S[0] + dx * (1 + 0.08 * v), S[1] + 0.03 + dy, S[2] + 0.02 + dz], [0.05 + jog, 0.078, -0.6], test), unit(-0.8, 0.35 * pull - 0.1, -0.5), 0.05, 0.2);
    if (s.r > 0.97 && c.over < 0.04) strung(x, S, [h.rx, h.ry, h.rz]);
    h.lean += (0.12 - 0.24 * pull) * s.r; h.pz -= 0.03 * s.r; h.py += (-0.03 + 0.03 * pull) * s.r; h.pz += 0.02 * pull; h.twist += (0.05 - 0.22 * pull) * s.r; h.roll -= 0.07 * pull * s.r; h.nod += (0.05 + 0.1 * pull) * s.r;
  },
};

// ---- Quick jobs, on a knee or on your feet

/** On a knee, with the pack left on: how far down, how far the hands have got (whatever you were at before), and in and out of it. */
const onKnee = (h: Hold, c: Clock, into: number, stay: number, more: Partial<Hold>): Sat => { const k = c.over ? 1 - clamp((c.over - stay) / (1 - stay)) : c.go, q = c.over ? k : clamp(c.t * 1000 / into); down(h, 'knee', k, more); return { by: [-0.24, 0.7, 0.05], k, q, r: ramp(0.6, 0.96, q), has: q > 0.6, come: 1 }; };
const to = (h: Hold, s: Sat, side: 'L' | 'R', from: W, where: W, thumb: W, open = 0, out = 0) => hand(h, side, between(from, where, s.r), thumb, ramp(0.12, 0.4, s.q), mix(0.3, open, s.r), out * s.r);
/**
 * An edge put on with a whetstone, the way it's done in the woods: the helve in under your left arm and the head on that knee, held there by the cheek, and the stone gone over the bevel in
 * small rounds from heel to toe. Then a thumb across it, to feel.
 */
const whet = (kind: 'axe' | 'hatchet' | 'saw'): Act => { const far = kind === 'axe' ? 0.6 : kind === 'hatchet' ? 0.31 : 0.36, deep = kind === 'axe' ? 0.2 : kind === 'hatchet' ? 0.117 : 0.05, long = kind === 'saw' ? 0.13 : 0.03, d = unit(0.2, 0.02, -0.98), e = unit(0.66, 0.74, 0.12); return {
  into: 760, beat: kind === 'saw' ? 300 : 260, out: 1500, least: 3, most: 5, low: 'knee', spot: [-0.04, 0.66, -0.42],
  start: [{ at: 0.24, what: 'grab', k: 0.4 }, { at: 0.5, what: 'shift', k: 0.5 }, { at: 0.8, what: 'grab', k: 0.2 }], beats: [{ at: 0.3, what: 'push', k: 0.5 }], end: [{ at: 0.18, what: 'reach', k: 0.15 }, { at: 0.6, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const s = onKnee(h, c, 760, 0.42, { lean: 0.5, nod: 0.46 }), u = c.u, a = u * Math.PI * 2, feel = swell(0.06, 0.16, 0.3, 0.42, c.over), H = [-0.17, 0.625, -0.4 + 0.004 * Math.sin(a)] as V, grip = off(H, d, -far), sweep = Math.sin((c.n + u) * 1.05) * long * 0.8, E = off(H, e, deep, d, sweep + Math.sin(a) * 0.022);
    const G = between([0.24, 0.72, -0.1], grip, ramp(0.35, 0.72, s.q)), L = off(H, d, kind === 'saw' ? -0.3 : -0.12); hand(h, 'L', between([-0.2, 0.75, -0.15], L, ramp(0.3, 0.6, s.q)), d, ramp(0.1, 0.36, s.q)); if (s.q > 0.02 && c.over < 0.72) tool(h, x, kind, G, unit(...between([-0.3, 0.3, -0.9], d, ramp(0.3, 0.72, s.q))), e, [s.q > 0.62 && c.over < 0.57 ? -(far - (kind === 'saw' ? 0.3 : 0.12)) : NaN, s.q < 0.66 || c.over > 0.54 ? 0 : NaN]);
    const F = off(H, e, deep + 0.012, d, 0.03 * Math.sin(c.over * 30)); const work = between(off(E, e, 0.028 + 0.004 * Math.cos(a)), F, feel), there = ramp(0.66, 0.98, s.q) * (1 - ramp(0.41, 0.54, c.over)); hand(h, 'R', off(between(G, work, there), [0.12, -0.04, 0], Math.sin(Math.PI * there)), unit(...between([-0.72, 0.35, -0.6], [-0.6, 0.6, -0.5], feel)), 1 - ramp(0.74, 0.96, c.over), 0.35 * there, 0.3 * there); if (s.q > 0.72 && c.over < 0.3) x.props.push({ what: 'craft-whet', hand: 'R', at: [-0.03, 0, -0.012], up: [1, 0, 0], size: ramp(0.72, 0.92, s.q) * (1 - ramp(0.02, 0.1, c.over) * 0.4) });
    h.lean += 0.012 * Math.sin(a) * s.r; h.twist += (0.12 + 0.015 * Math.cos(a)) * s.r; h.roll += 0.04 * s.r; h.nod += 0.03 * Math.sin(c.n + u) * s.r - 0.02 * feel; h.tilt = 0.08 * s.r; h.turn = 0.12 * s.r;
  },
}; };
/** The same with nothing for it but a stone off the shore: that's set down before your knees, and the edge is rubbed over it, both hands on the head, away and back, your weight on the push. */
const rub = (kind: 'axe' | 'hatchet'): Act => { const far = kind === 'axe' ? 0.6 : 0.31, deep = kind === 'axe' ? 0.2 : 0.117, d = unit(-0.8, -0.22, -0.56), e = unit(0.48, -0.5, -0.49); return {
  into: KNEEL, beat: 520, out: 1500, least: 3, most: 3, low: 'knees', stays: 4000, spot: [0.02, 0.09, -0.5],
  start: [...DOWN_TO, { at: 0.9, what: 'place', say: 'gravel', k: 0.8 }], beats: [{ at: 0.24, what: 'push', k: 0.7 }, { at: 0.74, what: 'pull', k: 0.35 }], end: [{ at: 0.2, what: 'reach', k: 0.15 }, ...UP(0.36)],
  pose(h, c, x) {
    const s = kneel(h, c, 1.08, 0.36), u = c.u, a = u * Math.PI * 2, run = -Math.cos(a + 0.3 * Math.sin(a)) * (1 + 0.08 * c.vary(1)) * (c.over ? 1 - ramp(0, 0.1, c.over) : 1), feel = swell(0.04, 0.16, 0.26, 0.38, c.over), T: V = [0.01, 0.1, -0.5], H = off(off(T, e, -deep, [0, 1, 0], 0.012 * (1 - run)), [0.12, -0.05, -0.99], 0.055 * run); H[1] += 0.28 * feel; H[2] += 0.1 * feel;
    if (s.has || c.over) { const k = c.over ? 1 : s.r; x.props.push({ what: 'craft-rock', at: between([-0.2, -0.07, -0.42], [0.02, 0.045, -0.52], k) }); }
    at(h, s, 'L', off(H, d, 0.02), unit(0.7, 0.3, -0.6), 0.4); if (s.q > 0.42 && c.over < 0.5) tool(h, x, kind, off(H, d, -far), d, e, [s.r > 0.99 ? -(far + 0.02) : NaN, -(far - 0.24)]);
    rock(h, (0.1 + 0.32 * run) * s.r - 0.6 * feel); h.py -= 0.02 * s.r; h.twist += (0.06 - 0.03 * run) * s.r; h.roll += 0.02 * c.vary(2) * s.r; h.nod += 0.06 * s.r;
  },
}; };
/** Paracord, on your feet: the hank comes out of your pocket, a loop of it hangs from your left hand, the knife goes into that and up, and the ends drop apart. The lengths are wound over your fingers. */
const snip: Act = {
  into: 470, beat: 560, out: 1300, least: 2, most: 2, spot: [0.02, 1.0, -0.36],
  start: [{ at: 0.35, what: 'grab', k: 0.2 }, { at: 0.75, what: 'reach', k: 0.2 }], beats: [{ at: 0.08, what: 'pull', k: 0.25 }, { at: 0.44, what: 'strike', say: 'slice', k: 0.9 }], end: [{ at: 0.25, what: 'pull', k: 0.2 }, { at: 0.45, what: 'pull', k: 0.2 }, { at: 0.8, what: 'place', k: 0.2 }],
  pose(h, c, x) {
    const q = c.over ? 1 - clamp((c.over - 0.55) / 0.45) : clamp(c.t * 1000 / 470), k = ramp(0.35, 0.95, q), u = c.u, up = swell(0.26, 0.48, 0.54, 0.86, u) * (1 - ramp(0, 0.1, c.over)), cut = u > 0.48, feed = swell(0.0, 0.1, 0.16, 0.3, u), wind = ramp(0.18, 0.3, c.over) * (c.over * 40), pocket: V = [-0.19, 0.97, -0.13];
    const L = between(pocket, [-0.1 + 0.01 * c.vary(1), 1.15 + 0.03 * up + 0.012 * feed, -0.33], k), B: V = [L[0] + 0.05 + 0.25 * up, L[1] - 0.32 + 0.27 * up, L[2] - 0.02 - 0.03 * up]; hand(h, 'L', L, [0.55, 0.35, -0.7], ramp(0, 0.35, q), 0.1);
    const R: V = c.over ? between([0.2, 0.95, -0.26], [L[0] + 0.07 + 0.05 * Math.cos(wind), L[1] + 0.02 + 0.06 * Math.sin(wind), L[2] - 0.02], ramp(0.06, 0.2, c.over) * k) : between([0.2, 0.95, -0.26], off(B, unit(-0.8, 0.12, -0.5), -0.12), ramp(0.12, 0.3, u) * (1 - ramp(0.56, 0.9, u))); hand(h, 'R', R, unit(-0.8, 0.15, -0.5), k);
    if (q > 0.34) x.props.push({ what: 'craft-hank', hand: 'L', at: [0, -0.02, 0.03] });
    if (k > 0.96) { const l = off([h.lx, h.ly, h.lz], [0.03, -0.01, -0.03], 1), fall = c.over ? 1 : cut ? ramp(0.48, 0.66, u) * (c.n === c.of - 1 ? 1 : 1 - ramp(0.78, 0.98, u)) : 0, end = (s_: number): V => between(B, [l[0] + 0.02 + s_ * 0.03, l[1] - 0.36, l[2] + 0.01 * s_], fall), low = c.over ? 1 - ramp(0.2, 0.5, c.over) : 1; if (low > 0.05) for (const s_ of [-1, 1]) strung(x, off(l, [s_ * 0.004, 0, 0], 1), between(l, end(s_), low), 'para'); }
    if (q > 0.02 && c.over < 0.06) tool(h, x, 'knife', R, unit(-0.8, 0.12 + 0.2 * up, -0.5), [0, 1, 0.1], [NaN, 0]);
    h.lean = 0.03 + 0.09 * k; h.nod = 0.4 * k; h.twist = (0.05 - 0.1 * up) * k; h.roll = -0.02 * up; h.tilt = 0.04 * k; h.py = 0.962 - 0.012 * k; h.kR = 0.18; h.proll = 0.02 * k; h.px = -0.012 * k; h.turn = 0.04 * k;
  },
};
/** Rope unlaid for its strands: a turn or two back against the lay to open it, and a strand hauled out of it wide to the right, the rope spinning in the left hand. */
const unlay: Act = {
  into: 480, beat: 560, out: 1100, least: 2, most: 3, spot: [0, 1.05, -0.36],
  start: [{ at: 0.4, what: 'grab', k: 0.35 }], beats: [{ at: 0.1, what: 'grab', k: 0.2 }, { at: 0.42, what: 'pull', k: 0.7 }], end: [{ at: 0.3, what: 'shift', k: 0.2 }, { at: 0.7, what: 'place', k: 0.3 }],
  pose(h, c, x) {
    const q = c.over ? 1 - clamp((c.over - 0.35) / 0.65) : clamp(c.t * 1000 / 480), k = ramp(0.35, 0.95, q), u = c.u, twist = swell(0, 0.08, 0.2, 0.3, u) * Math.sin(u * 48), pull = swell(0.24, 0.5, 0.6, 0.94, u) * (1 - ramp(0, 0.25, c.over)), L = between([-0.24, 0.9, 0.14], [-0.12 - 0.04 * pull, 1.13 + 0.02 * pull, -0.32], k);
    hand(h, 'L', L, [0.35, 0.85, -0.4], ramp(0, 0.35, q), 0); if (q > 0.32) x.props.push({ what: 'craft-rope', hand: 'L', dir: [Math.sin(pull * 1.5) * 0.15, 0, -1], size: ramp(0.3, 0.46, q) });
    const T = off(L, unit(0.35, 0.85, -0.4), 0.065), R = off(T, [1, 0.12 + 0.05 * c.vary(1), 0.1], 0.06 + 0.42 * pull, [0, 1, 0], 0.02 * twist); hand(h, 'R', between([0.2, 1.0, -0.2], R, k), unit(-0.75, 0.3 + 0.5 * twist, -0.55), ramp(0.1, 0.5, q), 0.05, 0.3 * pull);
    if (k > 0.97 && c.over < 0.05) { strung(x, T, [T[0] + 0.03, T[1] - 0.16 - 0.03 * pull, T[2] - 0.05], 'strand'); strung(x, T, [h.rx, h.ry, h.rz], 'strand'); }
    h.lean = 0.03 + (0.1 - 0.06 * pull) * k; h.nod = 0.36 * k; h.twist = (0.06 - 0.3 * pull) * k; h.roll = -0.05 * pull * k; h.pyaw = -0.06 * pull * k; h.py = 0.962 - (0.012 + 0.01 * pull) * k; h.px = 0.02 * pull * k; h.fzR = 0.08; h.fxR = 0.14; h.turn = 0.05 * k;
  },
};
/** A moose call: a sheet of birch bark rolled up from one corner into a cone between your hands, a cord run twice round it and drawn tight. Then it's put to your lips, to try how it sits. */
const ROLLS = 7;
const call: Act = {
  into: 560, beat: 1080, out: 1700, least: 1, most: 1, low: 'knee', spot: [0, 0.8, -0.36],
  start: [{ at: 0.4, what: 'shift', k: 0.4 }, { at: 0.55, what: 'grab', k: 0.3 }], beats: [{ at: 0.1, what: 'pull', k: 0.2 }, { at: 0.3, what: 'pull', k: 0.25 }, { at: 0.62, what: 'pull', say: 'rope', k: 0.4 }, { at: 0.86, what: 'pull', say: 'rope', k: 0.8 }], end: [{ at: 0.1, what: 'reach', k: 0.2 }, { at: 0.6, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const s = onKnee(h, c, 560, 0.45, { lean: 0.3, nod: 0.44 }), u = c.u, roll = ramp(0.04, 0.44, u), n = Math.round(roll * (ROLLS - 1)), tie = ramp(0.46, 0.54, u), a = path(u, [[0.5, 0], [0.56, 0.1], [0.8, 2], [1, 2]])[0] * Math.PI * 2, tug = swell(0.8, 0.88, 0.94, 1.02, u) * (1 - ramp(0, 0.05, c.over)), lips = swell(0.04, 0.16, 0.3, 0.42, c.over);
    const M = between([0, 0.83, -0.37], [0.0, 0.98, -0.42], lips), d = unit(...between([0.25, 0.1, -0.96], [0, 0.12, -1], lips)), twirl = Math.sin(u * 40) * 0.012 * (1 - tie) * roll;
    const L: V = [M[0] - mix(0.13, 0.055, roll), M[1] - 0.01 + twirl, M[2] - 0.0], hitch = off(M, d, -0.09), R = between([M[0] + mix(0.14, 0.055, roll), M[1] + 0.01 - twirl, M[2] + 0.01], [hitch[0] + 0.1 + Math.sin(a) * 0.05 + tug * 0.2, hitch[1] - Math.cos(a) * 0.065 + 0.07 * tug, hitch[2] + 0.02 + 0.04 * tug], tie * (1 - lips));
    to(h, s, 'L', [-0.2, 0.62, 0.04], L, unit(0.2 + 0.5 * roll, 0.35, -0.8), 0.45 - 0.25 * roll); to(h, s, 'R', [0.24, 0.62, 0.1], R, unit(-0.3 - 0.4 * roll, 0.35, -0.8), 0.45 - 0.3 * roll);
    if (s.q > 0.42) x.props.push({ what: `craft-call${a > 7 ? ROLLS : n}`, at: between([(h.lx + h.rx) / 2, (h.ly + h.ry) / 2, (h.lz + h.rz) / 2], M, s.r), dir: d, up: [0, 1, 0], size: ramp(0.36, 0.62, s.q) });
    if (tie > 0.6 && !c.over) strung(x, hitch, [h.rx, h.ry, h.rz], 'strand');
    h.lean += (0.02 * Math.sin(u * 9) - 0.12 * lips) * s.r; h.nod += (0.06 * tie - 0.42 * lips) * s.r; h.twist += (0.04 - 0.2 * tug) * s.r; h.roll -= 0.04 * tug; h.tilt = 0.06 * s.r * (1 - lips);
  },
};

export const props: Record<string, Make> = {
  ...cords('cord', 0.0026, CORD),
  // A splinter of bone with its hook half cut out of it.
  // Things being whittled: a spoon, a cup out of a burl, held by the handle it's going to have, and game pieces, still all one stick.
  'craft-spoon': (S) => rod(new Build(), S.wood, [[0.1, 0.0125], [-0.1, 0.0105], [-0.16, 0.009]], PALE).ball(S.plain, [0, 0, -0.205], [0.024, 0.0125, 0.052], '#b8965f', [0, 0, 0], 12).ball(S.plain, [0, 0.0055, -0.207], [0.0165, 0.008, 0.036], '#8f6c3c', [0, 0, 0], 10),
  'craft-cup': (S) => rod(new Build(), S.wood, [[0.06, 0.012], [-0.06, 0.0135], [-0.1, 0.016]], PALE).ball(S.plain, [0, -0.008, -0.15], [0.046, 0.035, 0.052], '#a5814d', [0, 0, 0], 14, 0.06, 2).ball(S.plain, [0, 0.018, -0.15], [0.038, 0.014, 0.042], '#5f4425', [0, 0, 0], 12),
  'craft-men': (S) => rod(rod(new Build(), S.bark, [[0.09, 0.0135], [-0.07, 0.013]], '#84705a'), S.wood, [[-0.07, 0.0128], [-0.094, 0.0128], [-0.099, 0.008], [-0.104, 0.0126], [-0.13, 0.0126], [-0.135, 0.008], [-0.14, 0.0124], [-0.166, 0.0124], [-0.171, 0.008], [-0.176, 0.0122], [-0.202, 0.0122], [-0.207, 0.008], [-0.212, 0.012], [-0.25, 0.0112]], PALE),
  'craft-hook': (S) => { const b = new Build(); bent(b, S.plain, [[0, 0, 0.035], [0, 0.001, -0.005], [0, 0.002, -0.04], [0, 0.012, -0.052], [0, 0.022, -0.043], [0, 0.026, -0.028]], [0.0052, 0.0042, 0.0036, 0.0036, 0.0028, 0.0005], BONE); return b; },
  // A spear's shaft, its three prongs split out of the end and spread; and the bark still on it.
  'craft-shaft': (S) => { const b = rod(new Build(), S.wood, [[0.5, 0.0125], [-0.1, 0.0125], [-0.6, 0.0115]], PALE); for (let i = 0; i < 3; i++) { const t = i * 2.1, p = (z: number, r: number): V => [Math.cos(t) * r, Math.sin(t) * r, z]; b.log(S.plain, p(-0.59, 0.006), p(-0.74, 0.02), 0.0055, '#e6d2a8', 0.0045, 6).log(S.plain, p(-0.74, 0.02), p(-0.8, 0.021), 0.0045, '#e6d2a8', 0.0006, 6); } return b.log(S.plain, [0, 0, -0.585], [0, 0, -0.61], 0.0135, CORD, 0.0135, 8).log(S.bark, [0, 0, 0.52], [0, 0, 0.02], 0.0152, '#8d7a63', 0.015, 8); },
  'craft-shaftbark': (S) => rod(new Build(), S.bark, [[0.06, 0.0143], [-0.27, 0.014]], '#8d7a63').log(S.plain, [0, 0, -0.27], [0, 0, -0.3], 0.0141, '#a58a5e', 0.0118, 8),
  // An arrow being fletched, and the last split feather for it.
  'craft-arrow': (S) => { const b = rod(new Build(), S.plain, [[0.055, 0.0042], [-0.62, 0.0042], [-0.69, 0.0009]], '#c8a874', 6).log(S.plain, [0, 0, -0.148], [0, 0, -0.166], 0.0056, CORD, 0.0056, 6); for (const t of [0.5, 2.6, 4.7]) b.at = new THREE.Matrix4().makeTranslation(0, 0, -0.045), vane(b, S, t); return b; },
  'craft-vane': (S) => vane(new Build(), S, 1.57, 0.02),
  ...cords('thread', 0.0013, '#e8dcc0'), ...cords('bast', 0.0045, '#a07a50'),
  // A peg for the ice, its point fresh cut.
  'craft-peg': (S) => rod(new Build(), S.bark, [[0.065, 0.0145], [-0.07, 0.014]], '#84705a').log(S.plain, [0, 0, -0.07], [0, 0, -0.13], 0.014, PALE, 0.0012, 8).log(S.plain, [0, 0, 0.048], [0, 0, 0.04], 0.0165, CORD, 0.0165, 7),
  // What's being mended: a coat over your lap with a patch on its back, a boot, a mitten; and what mends it.
  'craft-coat': (S) => { const b = new Build(); sheet(b, S.cloth, 13, 8, (u, v) => { const X = mix(-0.36, 0.37, u) + 0.02 * Math.sin(v * 7), Z = mix(0.12, -0.37, v) + 0.02 * Math.sin(u * 9); return [X, lap(X, Z) + 0.018 + 0.011 * Math.sin(u * 19 + v * 5) + 0.007 * Math.sin(v * 21 - u * 6), Z]; }, (u, v) => (v > 0.93 || u < 0.05 ? '#281812' : Math.sin(u * 19 + v * 5) > 0.2 ? '#3f241a' : '#372017'));
    bent(b, S.cloth, [[0.2, 0.285, 0.02], [0.3, 0.28, -0.08], [0.38, 0.2, -0.2], [0.41, 0.09, -0.3]], [0.06, 0.058, 0.05, 0.044], '#3a2118', undefined, 8, 8); bent(b, S.cloth, [[0.405, 0.12, -0.28], [0.415, 0.07, -0.32]], [0.05, 0.049], '#6b5838', undefined, 2, 8); patchOn(b, S, [0.03, 0.283, -0.17], 0.075); return b; },
  'craft-boot': (S) => { const b = new Build(), W = '#716451'; b.log(S.cloth, [-0.17, 0.36, -0.02], [0.02, 0.325, -0.12], 0.068, W, 0.062, 12).log(S.cloth, [-0.215, 0.37, 0.005], [-0.17, 0.362, -0.02], 0.078, '#7e705b', 0.07, 12).ball(S.cloth, [0.025, 0.325, -0.125], [0.066, 0.06, 0.068], W, [0, 0, 0], 12).ball(S.cloth, [0.06, 0.345, -0.21], [0.05, 0.048, 0.115], W, [0.1, 0.35, 0], 12); b.box(S.plain, [0.075, 0.3, -0.2], [0.075, 0.018, 0.25], '#241b15', [0.1, 0.35, 0.2]); patchOn(b, S, [0.035, 0.392, -0.2], 0.05); return b; },
  'craft-mitt': (S) => { const b = new Build(), W = '#6f6350'; b.log(S.cloth, [-0.15, 0.33, -0.08], [-0.05, 0.345, -0.14], 0.05, '#7b6d58', 0.045, 10).ball(S.cloth, [0, 0.35, -0.17], [0.1, 0.028, 0.055], W, [0, 0.55, 0], 12).ball(S.cloth, [-0.005, 0.352, -0.115], [0.04, 0.02, 0.022], W, [0, -0.3, 0], 8); patchOn(b, S, [0.02, 0.376, -0.175], 0.035); return b; },
  'craft-needle': (S) => new Build().log(S.plain, [0, 0, 0.012], [0, 0, -0.03], 0.0016, '#b8bec2', 0.0005, 5),
  'craft-awl': (S) => rod(new Build(), S.wood, [[0.045, 0.012], [0.02, 0.0165], [-0.02, 0.013], [-0.045, 0.01]], '#a77b4c').log(S.plain, [0, 0, -0.045], [0, 0, -0.105], 0.0035, '#9aa2a7', 0.0006, 6),
  // Hides laid over your knees, the bare side up, sewn as far as the middle.
  'craft-robe': (S) => { const b = new Build(); for (const s of [0, 1]) hide(b, S, 13, 6, (u, v) => { const X = mix(-0.56, 0.55, u) + 0.025 * Math.sin(v * 5 + s), w = 0.03 * Math.sin(u * 8 + s * 2), Z = s ? mix(-0.158, -0.6 + w, v) : mix(0.13 + w * 0.3, -0.166, v); return [X, Math.max(0.012, lap(X, Z)) + 0.016 + 0.01 * Math.sin(u * 15 + v * 4 + s) + ((s ? v < 0.12 : v > 0.88) ? 0.006 : 0), Z]; }, s ? '#7c7f88' : '#676a74');
    for (let i = 0; i < 10; i++) { const X = -0.45 + i * 0.047; b.log(S.plain, [X, lap(X, -0.15) + 0.031, -0.142], [X + 0.02, lap(X, -0.18) + 0.031, -0.184], 0.003, CORD, 0.003, 4); } return b; },
  // A coil of cord that's made, and the bark it's made of.
  'craft-coil': (S) => coil(S, 0.062, 0.0032, CORD),
  'craft-fibre': (S) => { const b = new Build(); for (let i = 0; i < 9; i++) { const t = i * 0.7, a = (i % 3 - 1) * 0.012; bent(b, S.plain, [[a - 0.05, 0.012 + 0.003 * (i % 4), -0.13 + 0.01 * (i % 2)], [a + 0.01 * Math.sin(t), 0.02 + 0.003 * (i % 3), -0.03], [a + 0.03, 0.012, 0.05], [a + 0.06 + 0.01 * Math.cos(t), 0.006, 0.12 + 0.01 * (i % 3)]], [0.0035, 0.005, 0.0045, 0.002], i % 2 ? '#a07a50' : '#8a6540', undefined, 6, 4); } return b; },
  // Bark cut to go over the eyes, with a slit to see by.
  'craft-goggles': (S) => { const b = new Build(); for (const d of [0, 0.004]) sheet(b, S.plain, 14, 2, (u, v) => { const X = mix(-0.092, 0.092, u), H = mix(0.024, 0.016, Math.abs(u * 2 - 1) ** 2) * (Math.abs(u - 0.5) < 0.09 ? 0.75 : 1); return [X, mix(-H, H, v), 5.2 * X * X + d]; }, (u) => (d ? '#b98f5c' : (Math.floor(u * 40) * 7) % 5 === 0 ? '#5f452c' : '#c9a878')); for (const s of [-1, 1]) { b.box(S.plain, [s * 0.042, 0, 0.0085], [0.05, 0.0045, 0.009], '#120d0a', [0, s * -0.42, 0]); bent(b, S.plain, [[s * 0.09, 0, 0.044], [s * 0.1, -0.012, 0.06], [s * 0.097, -0.05, 0.066], [s * 0.103, -0.085, 0.06]], [0.0022, 0.0022], CORD, undefined, 6, 4); } return b; },
  // A snowshoe that's been worn, its web let go; and one whose frame has only just been bent, with the first of the web in its toe.
  'craft-shoe': (S) => S.gear ? new Build().add(S.gear, gear('snowshoe'), 0xffffff, new THREE.Matrix4().makeTranslation(0, 0, 0.4).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))) : hoop(S, 24),
  'craft-hoop': (S) => hoop(S, 9),
  // A stone with a hollow in it, the one it's pecked with, and a twist of moss.
  'craft-bowl': (S) => { const b = new Build(), g = new THREE.LatheGeometry([[0, -0.034], [0.05, -0.032], [0.082, -0.01], [0.086, 0.012], [0.074, 0.026], [0.06, 0.02], [0.04, 0.002], [0, -0.006]].map(([r, y]) => new THREE.Vector2(r, y)), 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.09 * Math.sin(a * 2 + 1) + 0.05 * Math.sin(a * 5); p.setXYZ(i, p.getX(i) * k, p.getY(i) + 0.004 * Math.sin(a * 3), p.getZ(i) * k * 0.92); } g.computeVertexNormals(); return b.add(S.plain, g, '#4d483b').ball(S.plain, [0, -0.004, 0], [0.045, 0.008, 0.042], '#6f6855', [0, 0, 0], 10); },
  'craft-pecker': (S) => new Build().ball(S.plain, [0, 0, 0], [0.03, 0.047, 0.027], '#453f33', [0.2, 0, 0.3], 9, 0.25, 4),
  'craft-wick': (S) => { const b = new Build(); for (let i = 0; i < 3; i++) bent(b, S.plain, [[0.004 * Math.sin(i * 2), 0.004 * Math.cos(i * 2), 0.03], [0.006 * Math.cos(i * 2), 0.006 * Math.sin(i * 2), -0.02], [0.003 * Math.sin(i * 3), 0.004 * Math.cos(i), -0.07]], [0.006, 0.0065, 0.003], i ? '#7d7f4a' : '#92905a', undefined, 5, 5); return b; },
  ...cords('thong', 0.0055, '#a08a66'),
  // The drill's spindle, blunt at the end that's been cut, and its board, notched.
  'craft-spindle': (S) => rod(new Build(), S.plain, [[0.12, 0.011], [-0.12, 0.0125]], '#957a50').box(S.plain, [0.0115, 0, 0.02], [0.003, 0.004, 0.16], '#6a5234').log(S.plain, [0, 0, -0.12], [0, 0, -0.165], 0.0125, PALE, 0.004, 8).log(S.plain, [0, 0, 0.12], [0, 0, 0.128], 0.011, PALE, 0.007, 8),
  'craft-board': (S) => new Build().plank(S.wood, [0, 0, 0], [0.085, 0.34, 0.02], '#a08a62', [Math.PI / 2, 0, 0]).ball(S.plain, [-0.02, 0.0095, 0.02], [0.016, 0.004, 0.016], '#2a1c14', [0, 0, 0], 8).box(S.plain, [-0.036, 0.004, 0.02], [0.018, 0.014, 0.011], '#2a1c14'),
  // On the ground before you: the tarp, torn; a cured hide with its edge cut away on the right; and a raw one, hair down.
  'craft-tarp': (S) => { const b = new Build(); sheet(b, S.cloth, 13, 9, (u, v) => { const X = mix(-0.72, 0.7, u), Z = mix(-0.24, -1.12, v), far = Math.min(1, Math.hypot(X - 0.05, (Z + 0.5) * 1.2) * 2.2); return [X + 0.02 * Math.sin(v * 11), 0.016 + (0.016 * Math.sin(u * 17 + v * 9) + 0.014 * Math.sin(v * 19 - u * 8)) * far + 0.018 * far, Z + 0.03 * Math.sin(u * 7)]; }, (u, v) => (v < 0.04 || v > 0.96 || u < 0.03 || u > 0.97 ? '#1a2a38' : Math.abs((u * 3.4) % 1 - 0.5) < 0.05 || Math.abs((v * 2.6) % 1 - 0.5) < 0.05 ? '#36536a' : '#26405a'));
    for (let i = 0; i < 6; i++) { const X = -0.16 + i * 0.028; b.log(S.plain, [X + 0.2, 0.022, -0.482], [X + 0.212, 0.022, -0.52], 0.0022, CORD, 0.0022, 4); } for (const w of [0.006, 0.012]) b.add(S.plain, new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2).scale(0.12, 1, w).translate(-0.07, 0.022 - w * 0.2, -0.5), w < 0.01 ? '#141210' : '#16222e'); return b; },
  'craft-hide': (S) => hide(new Build(), S, 13, 9, (u, v) => flat(u, v, true), '#b0bacc'),
  'craft-raw': (S) => hide(new Build(), S, 13, 9, (u, v) => flat(u, v, false), '#aa9aae'),
  'craft-thongs': (S) => { const b = new Build(); for (let t = 0; t < 6; t++) b.add(S.hide, new THREE.TorusGeometry(0.085 * (1 - 0.12 * (t % 3)), 0.0058, 4, 12).rotateX(Math.PI / 2 + 0.12 * Math.sin(t * 2)).rotateY(t), t % 2 ? '#a08a66' : '#85704f', new THREE.Matrix4().makeTranslation(0.018 * Math.sin(t * 2.3), 0.004 + t * 0.005, 0.018 * Math.cos(t * 1.7))); return b; },
  ...cords('para', 0.0034, '#b0481c'), ...cords('strand', 0.0042, '#b39a6a'),
  // The toboggan's birch: a log and the crack along it, what drives the blade, a board, the boards bending, and all of it put together.
  'craft-bolt': (S) => new Build().log(S.birch, [0, 0, 0.42], [0, 0, -0.46], 0.088, '#c9c0b0', 0.082, 12),
  'craft-crack': (S) => new Build().ball(S.plain, [0, 0, 0], [0.012, 0.014, 0.5], '#1a120c', [0, 0, 0], 8).ball(S.plain, [0.014, -0.002, 0.04], [0.009, 0.013, 0.44], '#b3935c', [0, 0, 0], 6),
  'craft-baton': (S) => new Build().log(S.birch, [0, 0, 0.07], [0, 0, -0.33], 0.02, '#b3a48c', 0.026, 9),
  'craft-wedge': (S) => { const g = new THREE.CylinderGeometry(0.022, 0.005, 0.17, 8).scale(0.75, 1, 1.5); return new Build().add(S.plain, g, '#a88a5a'); },
  'craft-stave': (S) => new Build().plank(S.wood, [0, 0, 0], [0.13, 1.02, 0.017], '#d2bd94', [Math.PI / 2, 0, 0]),
  ...Object.fromEntries(Array.from({ length: BENDS }, (_, i) => [`craft-bend${i}`, (S: Parameters<Make>[0]) => birch(S, i / (BENDS - 1) * MOST, 0.62)])),
  'craft-sled': (S) => { const b = birch(S, MOST, 1.35, 0.62); for (const z of [-0.5, 0, 0.5]) { b.log(S.plain, [-0.21, 0.035, z], [0.21, 0.037, z], 0.0125, '#8f7850', 0.0115, 7); for (const X of z ? [-0.134, 0, 0.134] : [0.134]) for (const q of [-0.012, 0.002]) b.log(S.plain, [X + q, 0.033, z - 0.001], [X + q + 0.011, 0.034, z + 0.001], 0.0185, q < 0 ? CORD : '#b59f70', 0.0185, 7); } return b; },
  // Stones to put an edge on with, a hank of paracord, a coil of rope, and bark being rolled up.
  'craft-whet': (S) => new Build().box(S.plain, [0, 0, 0], [0.032, 0.015, 0.105], '#5d584a').box(S.plain, [0, 0.008, 0], [0.028, 0.002, 0.1], '#6d6756'),
  'craft-rock': (S) => new Build().ball(S.plain, [0, 0, 0], [0.135, 0.05, 0.115], '#5a5446', [0, 0.4, 0], 12, 0.12, 3).ball(S.plain, [-0.005, 0.03, 0.004], [0.085, 0.021, 0.07], '#6e6753', [0, 0.4, 0], 9),
  'craft-hank': (S) => { const b = new Build(); for (let i = 0; i < 6; i++) b.add(S.plain, new THREE.TorusGeometry(0.042, 0.0026, 4, 10).scale(0.5, 1.15, 1), i % 2 ? '#b0481c' : '#983c17', new THREE.Matrix4().makeTranslation(0.004 * Math.sin(i * 2), -0.025, (i - 2.5) * 0.0052)); return b; },
  'craft-rope': (S) => { const b = new Build(); for (let i = 0; i < 5; i++) b.add(S.plain, new THREE.TorusGeometry(0.105 + 0.008 * Math.sin(i * 2), 0.0072, 4, 13).scale(0.62, 1.25, 1), i % 2 ? '#a88f60' : '#94794c', new THREE.Matrix4().makeRotationY(1.2 + 0.12 * (i - 2)).multiply(new THREE.Matrix4().makeTranslation(0.012 * (i - 2), -0.115, 0.004 * i))); return b.log(S.plain, [0, 0, 0.03], [0, 0, -0.065], 0.0078, '#a88f60', 0.0078, 6); },
  ...Object.fromEntries(Array.from({ length: ROLLS + 1 }, (_, i) => [`craft-call${i}`, (S: Parameters<Make>[0]) => { const b = rolled(S, Math.min(1, i / (ROLLS - 1))); if (i === ROLLS) for (const z of [0.086, 0.091, 0.096]) b.add(S.plain, new THREE.TorusGeometry(0.0315 + (0.096 - z) * 0.14, 0.0026, 4, 12), CORD, new THREE.Matrix4().makeTranslation(0, 0, z)); return b; }])),
};
/** The toboggan's three boards, their front bent up through `turn` radians: flat for `long` behind the bend (z -), the bend toward you; `back` moves it all that way. */
function birch(S: Parameters<Make>[0], turn: number, long: number, back = 0) {
  const b = new Build(), pts: [number, number][] = [[-long, 0], [-long * 0.5, 0.002]]; for (let i = 0; i <= 9; i++) { const t = turn * i / 9, r = turn < 0.05 ? 0 : CURL / turn; pts.push(r ? [r * Math.sin(t), r * (1 - Math.cos(t))] : [CURL * i / 9, 0]); }
  for (let k = -1; k <= 1; k++) sheet(b, S.wood, 1, pts.length - 1, (u, v) => { const i = Math.round(v * (pts.length - 1)), [z, y] = pts[i]; return [k * 0.134 + mix(-0.063, 0.063, u), 0.012 + y + 0.0015 * k, z + back]; }, () => ['#c9b083', '#bda274', '#d0b88c'][k + 1], undefined, (u, v) => [0.12 + 0.28 * (k + 1) + 0.16 * u, v * 0.8]);
  return b;
}
/** A sheet of birch bark, `k` of the way rolled up into a cone, its narrow end toward you. */
function rolled(S: Parameters<Make>[0], k: number) {
  return sheet(new Build(), S.plain, 14, 4, (u, v) => { const wide = mix(0.24, 0.32, v), r0 = mix(0.014, 0.052, v), all = Math.PI * 2.5, turn = Math.max(0.02, k * all), r = mix(wide / turn, Math.max(r0, wide / all), k), a = (u - 0.5) * turn, grow = 1 + 0.05 * u * k; return [r * Math.sin(a) * grow, r * (1 - Math.cos(a)) * grow - r * k, mix(0.13, -0.15, v)]; }, (u, v) => ((Math.floor(v * 4) * 5 + Math.floor(u * 14) * 3) % 7 < 1 ? '#6a5a48' : '#c2b094'), '#9a6f42');
}
/** A hide lying before your knees, its neck away from you; with a strip already gone from its right side, or whole. */
function flat(u: number, v: number, cut: boolean): V {
  const q = u * 2 - 1, legs = 0.07 * Math.exp(-(((v - 0.12) / 0.1) ** 2)) + 0.09 * Math.exp(-(((v - 0.72) / 0.09) ** 2)), wide = 0.4 - 0.16 * v ** 3 + legs + 0.015 * Math.sin(v * 31); let X = q * wide; if (cut && q > 0) X = Math.min(X, 0.25 + 0.05 * Math.sin(v * 4 + 1) - 0.12 * v * v);
  return [X, 0.014 + 0.007 * Math.sin(u * 13 + v * 7) + 0.006 * Math.sin(v * 17 - u * 5) + 0.012 * Math.abs(q) ** 6, mix(-0.12, -1.12, v) + 0.03 * q * q];
}
/** Half a feather, standing out of a shaft that way round it. */
function vane(b: Build, S: Parameters<Make>[0], turn: number, far = 0.0035) {
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.014, 0.021); sh.lineTo(0.088, 0.026); sh.lineTo(0.106, 0.005); sh.lineTo(0.106, 0); for (const s of [0, Math.PI]) b.add(S.plain, new THREE.ShapeGeometry(sh), s ? '#c2a67c' : '#d6c6a6', new THREE.Matrix4().makeRotationZ(turn).multiply(new THREE.Matrix4().makeTranslation(far, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationX(s)).multiply(new THREE.Matrix4().makeScale(1, s ? -1 : 1, 1))); return b;
}
/** Cloth, or anything thin, as `at` lays it (0..1 across and down), both its faces. */
function sheet(b: Build, m: Stuff, nu: number, nv: number, at: (u: number, v: number) => V, shade: (u: number, v: number) => string, back?: string, uv?: (u: number, v: number, under: boolean) => [number, number]) {
  for (const under of [false, true]) {
    const P: number[] = [], C: number[] = [], T: number[] = [], I: number[] = [], c = new THREE.Color(), w = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; P.push(...at(u, v)); c.set(under && back ? back : shade(u, v)); if (under && !back) c.multiplyScalar(0.7); C.push(c.r, c.g, c.b); T.push(...(uv ? uv(u, v, under) : [0.3 + 0.1 * u, v * 0.1] as [number, number])); if (i < nu && j < nv) { const k = j * w + i; if (under) I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); else I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.0015, p.getY(i) + n.getY(i) * 0.0015, p.getZ(i) + n.getZ(i) * 0.0015); b.add(m, g, 0xffffff);
  }
  return b;
}
/** A skin, laid like that: the picture is the one the camp's hides have (../gear.ts, 'hide'; where its two sides lie in it), or plain hide till that's come. It's a very orange picture, so what goes over it is blue. */
const hide = (b: Build, S: Parameters<Make>[0], nu: number, nv: number, at: (u: number, v: number) => V, color: string) => sheet(b, S.gear ?? S.hide, nu, nv, at, () => (S.gear ? color : '#8a6a48'), S.gear ? '#d8d0c4' : '#54402f', S.gear ? (u, v, under) => [under ? mix(0.66, 0.78, v) : mix(0.84, 0.965, v), mix(0.57, 0.715, u)] : undefined);
/** A patch of hide on something, stitched along two sides of it. */
function patchOn(b: Build, S: Parameters<Make>[0], [x, y, z]: V, r: number) { b.ball(S.hide, [x, y - 0.004, z], [r, 0.009, r * 0.8], '#6e5134', [0, 0.3, 0], 10); for (let i = 0; i < 7; i++) { const a = 2.2 + i * 0.42, p = (k: number): V => [x + Math.cos(a) * r * k, y + 0.003, z + Math.sin(a) * r * 0.8 * k]; b.log(S.plain, p(0.8), p(1.1), 0.0018, '#e8dcc0', 0.0018, 4); } }
/** A coil of cord lying down. */
function coil(S: Parameters<Make>[0], R: number, r: number, color: string) { const b = new Build(); for (let t = 0; t < 4; t++) b.add(S.plain, new THREE.TorusGeometry(R * (1 - 0.09 * (t % 2)), r, 4, 14).rotateX(Math.PI / 2).rotateY(t), t % 2 ? color : '#b8a274', new THREE.Matrix4().makeTranslation(0.004 * Math.sin(t * 2), r + t * r * 1.5, 0.004 * Math.cos(t * 3))); return b; }
/** The frame of a snowshoe, its tail towards you, and `n` turns of its web. */
function hoop(S: Parameters<Make>[0], n: number) {
  const b = new Build(), P: V[] = [[0.004, 0, 0.41], [0.018, 0, 0.27], [0.075, 0, 0.09], [0.115, 0, -0.1], [0.11, 0, -0.25], [0.06, 0.01, -0.36], [0, 0.015, -0.39], [-0.06, 0.01, -0.36], [-0.11, 0, -0.25], [-0.115, 0, -0.1], [-0.075, 0, 0.09], [-0.018, 0, 0.27], [-0.004, 0, 0.41]]; bent(b, S.plain, P, [0.009, 0.0095, 0.009], '#a87c4c', undefined, 26, 5);
  b.log(S.plain, [-0.11, 0.002, -0.2], [0.11, 0.002, -0.2], 0.0085, '#b98f60', 0.0085, 6).log(S.plain, [-0.1, 0.002, 0.03], [0.1, 0.002, 0.03], 0.0085, '#b98f60', 0.0085, 6); for (let i = 0; i < n; i++) { const z = -0.33 + i * 0.03, w = (q: number) => (q < -0.3 ? 0.07 : 0.11), s = i % 2 ? 1 : -1; b.log(S.plain, [-w(z) * s, 0, z], [w(z + 0.05) * s, 0, z + 0.05], 0.0028, CORD, 0.0028, 4); } return b;
}
/** With only a hatchet to whittle with, it's held up close under the head, and its edge goes where the knife's would have (`SWUNG`: turned on that, radians, and how much of its rise is kept, so that the rest of the helve goes by your right side and not into you). Each of these jobs has it that way too. */
const SWUNG: Record<string, [number, number]> = { spear: [0.9, 0.4], bonehook: [0.4, 1] }, edged = (all: Record<string, Act>): Record<string, Act> => Object.fromEntries(Object.entries(all).flatMap(([n, a]) => [[n, a], [`${n}-hatchet`, { ...a, pose(h: Hold, c: Clock, x: Hands) {
  a.pose(h, c, x); if (x.tool !== 'knife') return;
  const k = unit(h.tu, h.tv, h.tw), e0 = cross(cross(k, [h.bu, h.bv, h.bw]), k), w = cross(k, e0), s = w[0] > 0 ? 1 : -1, [t, up] = SWUNG[n] ?? [0, 1], b = unit(...off(off([0, 0, 0], k, Math.cos(t)), unit(s * w[0], s * w[1] * up, s * w[2]), -Math.sin(t))), e = cross(cross(b, e0), b);
  tool(h, x, 'hatchet', off(off([h.tx, h.ty, h.tz], k, 0.105), b, -0.31, e, -0.117), b, e, [NaN, x.held[1] === 0 ? -0.23 : NaN]);
} }]]));
export const acts: Record<string, Act> = {
  ...edged({ carve: whittle('whittle'), 'carve-spoon': whittle('craft-spoon'), 'carve-cup': whittle('craft-cup', 0.03), 'carve-men': whittle('craft-men'), bonehook: hook, spear, icepicks: picks, goggles, bowdrill: drill }), 'carve-cup': hollow, fletch,
  'mend-coat': mend('craft-coat', [0.09, 0.283, -0.19], [-0.13, 0.31, -0.18], [0.9, 0.05, -0.4]), 'mend-boot': mend('craft-boot', [0.075, 0.385, -0.2], [-0.1, 0.432, -0.055], [0.75, -0.1, -0.6]), 'mend-mitt': mend('craft-mitt', [0.05, 0.37, -0.185], [-0.11, 0.37, -0.1], [0.75, 0.1, -0.6]), robe, cordage: cord, snowshoes: lace(true), relace: lace(false), 'lamp-make': lamp, patch, rawhide, 'flesh-low': scrape, 'flesh-frame': scrapeUp,
  'sled-hatchet': split('hatchet'), 'sled-axe': split('axe'), 'sled-wedge': split(null), 'sled-shave': shave, 'sled-bend': bend, 'sled-lash': lash, 'whet-axe': whet('axe'), 'whet-hatchet': whet('hatchet'), 'whet-saw': whet('saw'), 'rub-axe': rub('axe'), 'rub-hatchet': rub('hatchet'), paracord: snip, unlay, mcall: call };
/** Jobs that are always the same one, and those a hatchet does if there's nothing smaller to do them with. */
const SAME = new Set(['robe', 'cordage', 'fletch', 'snowshoes', 'relace', 'lamp-make', 'patch', 'rawhide', 'mcall']), SMALL = new Set(['carve', 'carve-spoon', 'carve-cup', 'carve-men', 'bonehook', 'spear', 'icepicks', 'goggles', 'bowdrill']);
/** What you're whittling, by the name it has in the list. */
const PIECE: [RegExp, string][] = [[/spoon/, 'carve-spoon'], [/cup/, 'carve-cup'], [/game pieces/, 'carve-men']];
export function pick({ id, label = '', has }: Job): string | null {
  const name = id === 'carve' ? PIECE.find(([r]) => r.test(label))?.[1] ?? 'carve' : id, axe = has('axe'), hatchet = has('hatchet');
  if (SMALL.has(name)) return hatchet && !has('knife') && !has('multitool') ? `${name}-hatchet` : name;
  if (SAME.has(id)) return id;
  if (id === 'mendwear') return /boots/.test(label) ? 'mend-boot' : /mittens/.test(label) ? 'mend-mitt' : 'mend-coat';
  if (id === 'paracord') return /^Unlay/.test(label) ? 'unlay' : 'paracord';
  if (id === 'sharpen') return axe || hatchet ? `${has('stone') ? 'whet' : 'rub'}-${axe ? 'axe' : 'hatchet'}` : 'whet-saw';
  if (id === 'flesh') return /\(4 sticks/.test(label) ? 'flesh-low' : 'flesh-frame'; // (the first on a frame is scraped on the ground, before there's a frame for it)
  if (id === 'relash') return 'sled-lash';
  if (id === 'toboggan') return /shave/.test(label) ? 'sled-shave' : /bend/.test(label) ? 'sled-bend' : /lash/.test(label) ? 'sled-lash' : hatchet ? 'sled-hatchet' : axe ? 'sled-axe' : 'sled-wedge';
  return null;
}
