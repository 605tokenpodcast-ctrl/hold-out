/**
 * What the survivor does with its hands: every job in the game as a movement of its own. An act says how long it takes to get to it, how long a
 * stroke is, what's in the hands, where it lands, and when (for the sounds and the chips); people.ts puts it on the figure, and
 * World3D.ts walks the figure up to the work. The acts themselves are in acts/, a file for each kind of work. Looks only: the rules never see them.
 */
import type { Moment } from './foley';
import { REST, type Hold } from './hold';
import { clamp, mix } from './kit';

/** A chance that's always the same for the same `n` and `k`, 0..1. */
const luck = (n: number, k: number) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
export const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
/** Up from 0 at `a` to 1 at `b`, gently at both ends. */
export const ramp = (a: number, b: number, t: number) => smooth((t - a) / (b - a));
/** There and back: up from `a` to `b`, down again from `c` to `d`. */
export const swell = (a: number, b: number, c: number, d: number, t: number) => ramp(a, b, t) * (1 - ramp(c, d, t));
/** A bump about `at`, `w` wide. */
export const bump = (at: number, w: number, t: number) => Math.exp(-(((t - at) / w) ** 2));

/**
 * Something to be heard or seen at a moment: `at`, 0..1 of a stroke (or of getting there, or of leaving), and how hard, 0..1. `only`, `not`: in the first or the last stroke, or in
 * all but that one. `chip`: a shaving comes away under that hand.
 */
export interface Beat { at: number; what: Moment; k?: number; /** The recording it's heard as (clips.ts), when that isn't what the work itself sounds like: a pack stood down, a bite. */ say?: string; only?: 'first' | 'last'; not?: 'first' | 'last'; chip?: 'L' | 'R' }

/** Where you are in an act. */
export interface Clock {
  /** Seconds since it was begun. */
  t: number;
  /** How far down to it, or up to it, you are: 0 as you stood, 1 at work, and 0 again when you've left it. */
  go: number;
  /** Which stroke, how far through it (0..1), and how many there will be. Getting there is before the first, 0 of it; leaving is after the last, all of it. */
  n: number; u: number; of: number;
  /** How far through leaving it, 0..1 (0 till the work's done). */
  over: number;
  /** How thick what you're at is, metres from its middle to its bark (a trunk; 0.065 for want of one). */
  r: number;
  /** Whether it came to anything: known only as you leave it, and not for every job. */
  got?: boolean;
  /** A chance for this stroke that turns into the next one's as it ends, -1..1. */
  vary(k: number): number;
}
/** Something in a hand, or on the ground before you. Long things run along -z, as tools do. */
export interface Put {
  /** Which it is (acts/props.ts). */
  what: string;
  /** In which hand (`at` and `dir` are then the hand's: -z out of the thumb's side of the fist, y up the wrist, x to the back of a right hand), or neither. */
  hand?: 'L' | 'R';
  at?: [number, number, number];
  /** Which way its -z and its y look. */
  dir?: [number, number, number]; up?: [number, number, number];
  size?: number;
  /** For what changes its shape as it goes (../src/spread.ts): how far into the act it is, seconds. */
  age?: number;
}
/** What a pose asks for besides how you stand. */
export interface Hands {
  /** The tool out, and where each hand is along it (metres behind the point the pose gives; NaN: not on it). */
  tool: string | null; held: [number, number];
  props: Put[];
}

export interface Act {
  /** How long getting to it takes, one stroke, and leaving it, ms. You can walk off at any time once the job's done: leaving is only for if you don't. */
  into: number; beat: number; out: number;
  /** How few strokes and how many, whatever the job takes (1 and 1: it's one movement, start to finish). */
  least?: number; most?: number;
  /** Where the work is from between your feet: you walk up until it's there. Left out: wherever you stand. */
  spot?: readonly [x: number, y: number, z: number];
  /** And which way the middle of what's worked on lies from there, over the ground (straight ahead, unless told). */
  toward?: readonly [x: number, z: number];
  /** It's done at the fire: indoors, that's before the hearth. */
  fire?: boolean;
  /** What you get down to: two acts alike in this follow on without your getting up between them. */
  low?: 'knee' | 'knees' | 'squat' | 'sit' | 'stoop' | 'lie';
  /** What's to be heard in each stroke, on the way in, and on the way out. */
  beats?: Beat[]; start?: Beat[]; end?: Beat[];
  /** Chips fly from the spot at a strike, or snow, dirt or ice. */
  flies?: 'wood' | 'ice' | 'dirt' | 'needles';
  /** How long what's on the ground is left there once you've got up from it or walked off, ms (gone at once, unless told). */
  stays?: number;
  /** How you hold yourself, put on `h` (which stands at rest). */
  pose(h: Hold, c: Clock, x: Hands): void;
}
/** An act as it's being done, for so long. `r`: how thick what it's done to is. */
export interface Doing { name: string; act: Act; of: number; into: number; r?: number; /** Whether it came to anything, once that's known (a fish on the line). */ got?: boolean }

/** How it fills about `ms`: whole strokes of it. */
export function begin(name: string, act: Act, ms: number, r?: number): Doing {
  return { name, act, r, into: act.into, of: Math.round(clamp((ms - act.into) / act.beat, act.least ?? 1, act.most ?? 99)) || 1 };
}
/** How long it's shown for before the job is done, ms. */
export const lastsFor = (d: Doing) => d.into + d.of * d.act.beat;

/** Where it is `ms` after it was begun; `from`: how far down you were already (0..1). */
export function clockAt(d: Doing, ms: number, from = 0): Clock {
  const { act } = d, x = (ms - d.into) / act.beat, n = clamp(Math.floor(x), 0, d.of - 1), u = clamp(x - n), done = lastsFor(d), over = act.out ? clamp((ms - done) / act.out) : ms > done ? 1 : 0;
  return {
    t: ms / 1000, go: over > 0 ? 1 - over : d.into ? mix(from, 1, clamp(ms / d.into)) : 1, n, u, of: d.of, over, r: d.r || 0.065, got: d.got,
    vary: (k) => (mix(luck(n, k), luck(n + 1, k), smooth(u)) - 0.5) * 2,
  };
}
/** Whether your pack's off and stood by your right side while you're at it. */
export function packOff(d: Doing) { const h = { ...REST }; d.act.pose(h, clockAt(d, d.into + d.act.beat * 0.5), { tool: null, held: [NaN, NaN], props: [] }); return h.off > 0.5; }
/** The recordings an act asks for by name. */
export const saysOf = (a: Act) => [...(a.start ?? []), ...(a.beats ?? []), ...(a.end ?? [])].flatMap((b) => b.say ?? []);
/** What's to be heard and seen between two moments of it, ms, in order, and whether it's the last stroke. */
export function* beatsIn(d: Doing, was: number, now: number): Iterable<Beat & { last: boolean }> {
  const { act } = d, done = lastsFor(d), pass = (t: number) => t > was && t <= now;
  for (const b of act.start ?? []) if (pass(b.at * d.into + 1e-3)) yield { ...b, last: false };
  const heard = (b: Beat, n: number) => { const is = (w?: 'first' | 'last') => w && n === (w === 'first' ? 0 : d.of - 1); return !(b.only && !is(b.only)) && !is(b.not); };
  for (let n = 0; n < d.of; n++) for (const b of act.beats ?? []) if (heard(b, n) && pass(d.into + (n + b.at) * act.beat + 1e-3)) yield { ...b, last: n === d.of - 1 };
  for (const b of act.end ?? []) if (pass(done + b.at * act.out + 1e-3)) yield { ...b, last: true };
}

// ---- Getting down to it

type Part = Partial<Hold>;
/** Ways of being down (or up) at work: how the hips, legs and back are when you're there. Hands are the act's own affair. */
export const DOWN: Record<NonNullable<Act['low']>, Part> = {
  // The right knee and its toes on the ground, the left foot flat before you.
  knee: { py: 0.525, pz: 0.05, fxL: -0.15, fzL: -0.31, fxR: 0.14, fzR: 0.47, fpR: 1.25, faL: 0.12, faR: 0.05, kR: 0.04, uR: -0.36, kL: 0.2, lean: 0.42, nod: 0.3 },
  // Both knees down, sat back on your heels.
  knees: { py: 0.42, pz: 0.12, fxL: -0.1, fxR: 0.1, fzL: 0.34, fzR: 0.36, fpL: 1.3, fpR: 1.3, faL: 0, faR: 0, kL: 0.22, kR: 0.22, uL: -0.55, uR: -0.55, lean: 0.34, nod: 0.3 },
  // On your haunches, heels up.
  squat: { py: 0.53, pz: 0.09, fxL: -0.18, fzL: -0.08, fxR: 0.19, fzR: 0.04, fpL: 0.2, fpR: 0.42, faL: 0.3, faR: 0.35, kL: 0.42, kR: 0.5, uL: 0.35, uR: 0.3, lean: 0.62, ppitch: -0.18, nod: 0.24 },
  // Bent at the waist, knees soft.
  stoop: { py: 0.86, pz: 0.13, fxL: -0.16, fzL: -0.09, fxR: 0.16, fzR: 0.08, faL: 0.15, faR: 0.3, kL: 0.15, kR: 0.18, lean: 0.95, ppitch: 0.16, nod: 0.2 },
  // On the ground, or on what's there to sit on (acts put `py` up for it).
  sit: { py: 0.17, pz: 0.16, fxL: -0.13, fzL: -0.33, fxR: 0.15, fzR: -0.4, faL: 0.2, faR: 0.25, kL: 0.5, kR: 0.55, uL: 0.8, uR: 0.8, lean: 0.24, ppitch: -0.22, nod: 0.3 },
  lie: { py: 0.13, pz: 0.3, fxL: -0.11, fzL: -0.55, fxR: 0.13, fzR: -0.52, fpL: -1.25, fpR: -1.25, faL: 0.3, faR: 0.35, kL: 0.1, kR: 0.1, uL: 1, uR: 1, vL: 0.4, vR: 0.4, lean: -1.42, ppitch: -0.98, nod: -0.72 },
};
/**
 * Lowers `h` into one of them, `k` of the way (a clock's `go`). As people do it (77_07, 115_06): the head and back go first, the hips drop back and then down between the
 * feet, and at the deepest of it the back is further over than it stays.
 */
export function down(h: Hold, low: NonNullable<Act['low']>, k: number, more: Part = {}): Hold {
  const D: Part = { ...DOWN[low], ...more }, T = h as Record<string, number>, R = REST as Record<string, number>, deep = clamp((0.962 - (D.py ?? 0.962)) / 0.45), over = Math.sin(Math.PI * clamp(k)) * deep;
  for (const [n, v] of Object.entries(D) as [string, number][]) {
    const lead = n === 'lean' || n === 'nod' ? ramp(0, 0.75, k) : n === 'py' ? ramp(0.12, 1, k) : n === 'pz' ? ramp(0, 0.6, k) : /^f/.test(n) ? ramp(0.05, 0.5, k) : ramp(0, 1, k);
    T[n] = mix(R[n], v, lead);
  }
  if (low !== 'lie') { h.lean += 0.26 * over; h.pz += 0.05 * over; }
  return h;
}
/** Puts a hand somewhere, `k` (0..1) of the way from hanging free: where the fist is, and which way its thumb's side looks. */
export function hand(h: Hold, side: 'L' | 'R', at: readonly [number, number, number], thumb: readonly [number, number, number], k = 1, open = 0, out = 0) {
  const T = h as Record<string, number>, s = side === 'L' ? 'l' : 'r'; T['g' + side] = k; T['h' + side] = open; T['w' + side] = out;
  T[s + 'x'] = at[0]; T[s + 'y'] = at[1]; T[s + 'z'] = at[2]; T[s + 'u'] = thumb[0]; T[s + 'v'] = thumb[1]; T[s + 'w'] = thumb[2];
}
/** A tool in hand: a point on its handle, the way its head lies, and the way its edge looks. */
export function tool(h: Hold, x: Hands, kind: string, at: readonly [number, number, number], dir: readonly [number, number, number], edge: readonly [number, number, number], held: [number, number]) {
  [h.tx, h.ty, h.tz] = at; [h.tu, h.tv, h.tw] = dir; [h.bu, h.bv, h.bw] = edge; x.tool = kind; x.held = held;
}
/** Between two places. */
export const between = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => mix(v, b[i], k)) as [number, number, number];
/** A path through places set down in time: `[when, ...where]`, in order, taken smoothly (or round and round, if it's a stroke that repeats: the last row then leads on to the first, one whole turn later). */
export function path(u: number, rows: readonly (readonly number[])[], loops = false): number[] {
  const n = rows.length, t = loops ? ((u - rows[0][0]) % 1 + 1) % 1 + rows[0][0] : clamp(u, rows[0][0], rows[n - 1][0]);
  const at = (i: number): readonly number[] => rows[loops ? (i + n) % n : clamp(i, 0, n - 1)], when = (i: number) => at(i)[0] + (loops ? Math.floor(i / n) : 0);
  let i = 0; while (i < (loops ? n - 1 : n - 2) && t >= when(i + 1)) i++;
  const a = when(i - 1), b = when(i), c = when(i + 1), d = when(i + 2), w = c - b || 1, k = (t - b) / w, P = at(i - 1), Q = at(i), R = at(i + 1), S = at(i + 2), k2 = k * k, k3 = k2 * k;
  // As steep at each place as the way from the one before to the one after; flat where it turns back on itself, and never so steep that it overshoots a short step beside a long one.
  const slope = (p: number, q: number, r: number, wa: number, wb: number) => { const x = wa ? (q - p) / wa : 0, y = wb ? (r - q) / wb : 0; return x * y <= 0 ? 0 : (x * wb + y * wa) / (wa + wb); };
  return Q.slice(1).map((q, j) => { const up = R[j + 1] - q, held = (m: number) => (m * up <= 0 ? 0 : Math.sign(m) * Math.min(Math.abs(m), 3 * Math.abs(up))), m0 = held(slope(P[j + 1], q, R[j + 1], b - a, w) * w), m1 = held(slope(q, R[j + 1], S[j + 1], w, d - c) * w); return (2 * k3 - 3 * k2 + 1) * q + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * R[j + 1] + (k3 - k2) * m1; });
}
