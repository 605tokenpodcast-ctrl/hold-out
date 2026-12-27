/**
 * Hands-on hunting: the 3D game hands you the shot that the 2D game rolls for. The hours of the stalk go by
 * as they always did, and whether an animal shows is the very roll that decides a 2D hunt, on the same odds
 * and the same shared luck. When one does, it's in front of you for some seconds (`course`) and you have to
 * hit it (`flight`). So the best aim there is brings home exactly what the odds alone would have, and
 * everything short of that brings home less.
 *
 * Everything here is worked out from the animal's own seed and the shot in the log, so a replay sees the same
 * arrow land in the same place. No sines or powers: only sums every browser does alike.
 *
 * Distances are metres from your eye: `u` to the right, `r` straight ahead, heights over level ground.
 */
import type { Game } from './game';
import * as B from './balance';
import { Rng, clamp, hash2 } from './rng';
import { darkness, dayOf, hourOf } from './climate';
import { ANYWHERE, bigKind, birdOf, huntedForNothing, takeBig, takeBird, type HuntOdds } from './wildlife';
import { yardHere, yardStirred } from './yard';
import { ranged } from './mind';
import * as ARROWS from './arrows';
import type { Action } from './state';

export type Weapon = 'bow' | 'sling';
export type Prey = 'deer' | 'moose' | 'grouse' | 'ptarmigan';
/** The animal in front of you. `rest`: minutes of the hunt still to go once it's settled. `tries`: shots it has already sat through; `from`: where it sat then (centimetres right and ahead, and which way it faced). */
export interface Quarry { kind: Prey; weapon: Weapon; seed: number; rest: number; tries: number; from?: [u: number, r: number, way: number]; /** The arrow on the string is one of your own (#290). */ rough?: true }
/**
 * A shot: milliseconds after the animal showed that the string was let go, how far it was drawn (percent), where
 * it pointed (ten-thousandths of a metre right and up, a metre out), and when the animal took fright (-1: it hadn't).
 */
export type Shot = [t: number, pull: number, ax: number, ay: number, fright: number];
export type Outcome = 'kill' | 'miss' | 'again' | 'lost' | 'left';

/** Which hunts can be done by hand. */
export const handsOn = (id: string) => id === 'hunt' || id === 'sling';
export const weaponOf = (id: string): Weapon => (id === 'sling' ? 'sling' : 'bow');

// ---------- The animal ----------

/** What it does for a while: walks, feeds with its head down, or stands with its head up looking about. */
export interface Spell { from: number; to: number; does: 'walk' | 'feed' | 'look'; u0: number; u1: number; r0: number; r1: number; /** Which way it's turned: `side` across you (1 broadside, 0 end on), `away` its tail to you (-1) or its face (1). */ way: 1 | -1; side: number; end: number }
export interface Course { spells: Spell[]; /** When it has had enough and goes (ms). */ over: number }

/** Its size: middle of the body and of the heart and lungs (height, and how far forward), and how big each is. */
interface Build { y: number; long: number; high: number; wide: number; vy: number; vf: number; vr: number; /** Neck and head: how far forward, how high, how big. */ neck: [number, number, number] | null }
export const BUILD: Record<Prey, Build> = {
  deer: { y: 0.86, long: 0.54, high: 0.24, wide: 0.17, vy: 0.85, vf: 0.22, vr: 0.19, neck: [0.6, 1.17, 0.13] },
  moose: { y: 1.5, long: 0.92, high: 0.47, wide: 0.29, vy: 1.38, vf: 0.33, vr: 0.33, neck: [1.05, 1.76, 0.22] },
  grouse: { y: 0.17, long: 0.17, high: 0.1, wide: 0.09, vy: 0.17, vf: 0.02, vr: 0.14, neck: null },
  ptarmigan: { y: 0.16, long: 0.16, high: 0.095, wide: 0.09, vy: 0.16, vf: 0.02, vr: 0.135, neck: null },
};
/** How far off it shows (metres, nearest and furthest), how fast it walks (m/s), and roughly how long it stays (s). */
const HABIT: Record<Prey, { near: number; far: number; pace: number; stay: number }> = {
  deer: { near: 12, far: 23, pace: 0.8, stay: 25 }, moose: { near: 15, far: 28, pace: 0.85, stay: 27 },
  grouse: { near: 7, far: 11, pace: 0.35, stay: 20 }, ptarmigan: { near: 7, far: 11, pace: 0.35, stay: 20 },
};
/** Ways it can be turned to you: how much of it lies across, and how much end on. */
const TURNS: [number, number][] = [[1, 0], [0.96, 0.28], [0.8, 0.6], [0.6, 0.8]];
export const EYE = 1.6;

const courses = new Map<string, Course>();
/** The whole of what an undisturbed animal will do, from its seed. */
export function course(q: Quarry): Course {
  const key = `${q.kind}|${q.weapon}|${q.seed}|${q.tries}|${q.from ?? ''}`, hit = courses.get(key);
  if (hit) return hit;
  const H = HABIT[q.kind], roll = new Rng(hash2(q.seed, 77 + q.tries)), bird = BUILD[q.kind].neck === null;
  // A second look at the same bird: it's where it was, and warier.
  const r = q.from ? q.from[1] / 100 : H.near + (H.far - H.near) * (q.weapon === 'sling' ? 0.8 : 1) * new Rng(hash2(q.seed, 5)).next();
  const stay = H.stay * (0.8 + 0.4 * roll.next()) * (q.tries ? 0.55 : 1) * 1000;
  let u = (roll.next() < 0.5 ? -1 : 1) * r * (0.05 + 0.13 * roll.next()), way: 1 | -1 = u > 0 ? -1 : 1, t = 0, d = r;
  const spells: Spell[] = [];
  const add = (does: Spell['does'], ms: number, go: number, turn: [number, number]) => {
    const to = Math.round(t + ms), u1 = u + way * go * turn[0], end = turn[1] * (roll.next() < 0.6 ? 1 : -1), r1 = clamp(d - go * end, H.near * 0.85, H.far * 1.1);
    spells.push({ from: t, to, does, u0: u, u1, r0: d, r1, way, side: turn[0], end }); t = to; u = u1; d = r1;
  };
  // It comes walking into sight, and then feeds, looks up and moves on by turns.
  const come = 1400 + 1000 * roll.next();
  if (q.from) { u = q.from[0] / 100; way = q.from[2] > 0 ? 1 : -1; add('look', come, 0, TURNS[1]); } else add('walk', come, H.pace * come / 1000, TURNS[0]);
  while (t < stay) {
    add('feed', (bird ? 2600 : 3600) + 2200 * roll.next(), 0, TURNS[Math.min(3, Math.floor(roll.next() * 4.6))]);
    add('look', 1100 + 1300 * roll.next(), 0, [spells[spells.length - 1].side, Math.abs(spells[spells.length - 1].end)]);
    if (roll.next() < 0.6) {
      // It never wanders far to one side: past a point it turns back.
      if (way * u > r * 0.16) way = way > 0 ? -1 : 1;
      const ms = 900 + 1300 * roll.next(); add('walk', ms, H.pace * ms / 1000, TURNS[Math.floor(roll.next() * 3)]);
    }
  }
  const out = { spells, over: t };
  if (courses.size > 60) courses.clear();
  courses.set(key, out);
  return out;
}

/** Between the head coming up and the animal making out what you are (ms): draw inside it and you've got away with it. */
export const NOTICE = 550;
/** From taking fright to being off (ms): a drawn arrow may still be in time. */
export const START = 450;
const FLEE = 9; // m/s

/** If you began to draw at `t`, when does it take fright? -1: it doesn't notice. */
export function frightens(q: Quarry, t: number): number {
  const s = course(q).spells.find((x) => t >= x.from && t < x.to);
  return s && s.does === 'look' && t >= s.from + NOTICE ? Math.round(t) : -1;
}

export interface Stand { u: number; r: number; lift: number; does: Spell['does'] | 'flee' | 'gone'; way: 1 | -1; side: number; end: number }
/** Where it is and what it's doing at `t`, if it took fright at `fright` (-1: not). */
export function standAt(q: Quarry, t: number, fright = -1): Stand {
  const c = course(q), at = fright >= 0 ? Math.min(t, fright) : t, s = c.spells.find((x) => at < x.to) ?? c.spells[c.spells.length - 1];
  const k = clamp((at - s.from) / (s.to - s.from), 0, 1), u = s.u0 + (s.u1 - s.u0) * k, r = s.r0 + (s.r1 - s.r0) * k;
  if (fright < 0) return { u, r, lift: 0, does: t >= c.over ? 'gone' : s.does, way: s.way, side: s.side, end: s.end };
  // Off and away: a deer in bounds across and back into the trees, a bird up and out.
  const run = Math.max(0, t - fright - START) / 1000, bird = BUILD[q.kind].neck === null, far = FLEE * run * Math.min(1, run * 1.6);
  return { u: u + s.way * far * 0.6, r: r + far * 0.8, lift: bird ? Math.min(6, far * 0.6) : 0, does: run > 2.2 ? 'gone' : run > 0 ? 'flee' : 'look', way: s.way, side: run > 0 ? 0.6 : s.side, end: run > 0 ? -0.8 : s.end };
}

// ---------- The shot ----------

/** Metres a second at full draw, the least draw (percent) that sends anything off, and the distance the sight is true at. */
export const SPEED: Record<Weapon, number> = { bow: 60, sling: 50 };
export const LEAST_PULL = 45;
const TRUE_AT: Record<Weapon, number> = { bow: 17, sling: 9 };
const G = 9.81;
/** Speed for a draw: half drawn, the arrow is a good deal slower and drops that much more. */
export const speedOf = (w: Weapon, pull: number, rough = false) => SPEED[w] * (0.4 + 0.6 * pull / 100) * (rough ? B.ROUGH_SPEED : 1);
/** #290: how far an arrow of your own making wanders from where you pointed it, for each metre it flies: [right, up]. The same for the same shot, whoever looks. */
export function wander(q: Quarry): [number, number] {
  if (!q.rough) return [0, 0];
  const roll = new Rng(hash2(q.seed, 700 + q.tries)), far = B.ROUGH_DRIFT / 20 * roll.next();
  // A direction without sines: a point in a square, brought to the ring.
  let a = 0, b = 0, d = 0;
  while (d < 0.05 || d > 1) { a = roll.next() * 2 - 1; b = roll.next() * 2 - 1; d = a * a + b * b; }
  d = Math.sqrt(d);
  return [far * a / d, far * b / d];
}
/** Height of the arrow over the line you aimed along, `d` metres out. */
export function dropAt(w: Weapon, pull: number, d: number, rough = false): number {
  const v = speedOf(w, pull, rough), full = SPEED[w];
  return d * TRUE_AT[w] * G / (2 * full * full) - G * d * d / (2 * v * v);
}

export interface Hit { where: 'vitals' | 'body' | 'miss'; /** When it gets there (ms after it was let go), and where (metres from your eye). */ ms: number; u: number; y: number; r: number; /** Which way it went wide of the heart, for the telling. */ wide: string }
/** Follows a shot to where the animal is by the time it arrives. */
export function flight(q: Quarry, shot: Shot): Hit {
  const [t, pull, ax, ay, fright] = shot, v = speedOf(q.weapon, pull, q.rough), b = BUILD[q.kind], [wu, wy] = wander(q);
  let r = standAt(q, t, fright).r, a = standAt(q, t, fright);
  for (let i = 0; i < 3; i++) { a = standAt(q, t + r / v * 1000, fright); r = a.r; }
  const ms = r / v * 1000, u = (ax / 10000 + wu) * r, y = EYE + (ay / 10000 + wy) * r + dropAt(q.weapon, pull, r, q.rough), hit = (where: Hit['where']): Hit => {
    // Of up and down and to and fro, whichever was further out: what to do differently next time.
    const up = (y - a.lift - b.vy) / b.vr, fore = (u - a.u - a.way * b.vf * a.side) * a.way / Math.max(b.vr, b.long * a.side);
    const wide = Math.abs(up) > Math.abs(fore) ? (up > 0 ? 'over its back' : 'low, under it') : fore > 0 ? 'ahead of it' : 'behind it';
    return { where, ms, u, y, r, wide };
  };
  if (a.does === 'gone' || y < 0) return hit('miss');
  // An ellipse for each part, seen from where you stand; a stone or a broadhead has a little width of its own.
  const edge = 0.012, inside = (cf: number, cy: number, w: number, h: number) => { const x = (u - a.u - a.way * cf * a.side) / (w + edge), z = (y - a.lift - cy) / (h + edge); return x * x + z * z <= 1; };
  const lying = Math.abs(a.end);
  // Turned end on, there's bone in front of the heart: the way in is narrower.
  if (inside(b.vf, b.vy, b.vr * (b.neck ? 1 - 0.45 * lying : 1), b.vr)) return hit('vitals');
  if (!b.neck) return hit(inside(0, b.y, b.long * a.side + b.wide * lying, b.high) ? 'vitals' : 'miss'); // a bird is all one
  const n = b.neck;
  if (inside(0, b.y, b.long * a.side + b.wide * lying, b.high) || (a.does !== 'feed' && inside(n[0], n[1], n[2], n[2]))) return hit('body');
  return hit('miss');
}

/** Could a hand and a bow have made this shot? (The log of a run is only taken at its word for what it can't gain by.) */
export function fair(shot: unknown): shot is Shot | null {
  if (shot === null) return true;
  if (!Array.isArray(shot) || shot.length !== 5 || !shot.every((n) => Number.isInteger(n))) return false;
  const [t, pull, ax, ay, fright] = shot as Shot;
  return t >= 0 && t < 120_000 && pull >= LEAST_PULL && pull <= 100 && Math.abs(ax) <= 20000 && Math.abs(ay) <= 20000 && fright >= -1 && fright <= t;
}

/** How unsteady your hands are, 1 (rested, warm, still air) to about 2.6. The 3D view shakes the aim by it. */
export function unsteady(g: Game): number {
  const v = g.s.survivor, w = g.climate.weather;
  return 1 + clamp((97 - v.core) / 4, 0, 0.6) + clamp((v.fatigue - 55) / 90, 0, 0.4) + (v.stomach <= 0 ? 0.3 : 0) + (v.illnessMin > 0 ? 0.25 : 0) + (g.s.frostbite > 0 ? 0.25 : 0) + clamp((v.weight / v.startWeight - 0.92) * -3, 0, 0.35) + (w === 'wind' ? 0.35 : 0);
}

/** Does a bird that was missed sit tight for another try? Only one you hadn't frightened, and only once. */
export const sits = (q: Quarry, shot: Shot) => !BUILD[q.kind].neck && shot[4] < 0 && !q.tries && luckOf(q).next() < B.BIRD_SITS;
/** Is there anything left to try again with, once the shot in hand is gone? */
export const another = (g: Game, q: Quarry) => q.weapon !== 'bow' || ARROWS.quiver(g) > 0;
/** What's left to chance once the shot is away. */
const luckOf = (q: Quarry) => new Rng(hash2(q.seed, 900 + q.tries));

// ---------- The hunt ----------

const CAME: Record<Prey, [walking: string, sitting: string]> = {
  deer: ['You ease round a blowdown and stop dead. A deer.', 'You have sat against a spruce so long your legs are numb. Then a deer steps out.'],
  moose: ['Brush cracks ahead of you. A moose walks out.', 'You wait in the shadow of a root ball, hardly breathing. A moose comes out of the timber.'],
  grouse: ['Something scuffs in the leaves ahead. A grouse, walking.', 'You sit still until the woods forget you. A grouse picks its way out of the brush.'],
  ptarmigan: ['A lump of snow ahead of you moves. A ptarmigan.', 'You sit still in the snow until the woods forget you. A ptarmigan walks out of the willows.'],
};

/** Sets out on a hunt. The time and the odds are those of the action it was offered as. */
export function stalk(g: Game, a: Action, odds: HuntOdds) {
  const weapon = weaponOf(a.id), roll = g.shared('hunt', ANYWHERE);
  const big = roll() < odds.big, kind: Prey | null = big ? bigKind(odds, roll) : roll() < odds.small ? birdOf(g) : null;
  if (!kind) {
    const done = g.advance(a.minutes, a.activity);
    if (g.s.exit) return;
    if (done < a.minutes) { g.log('You ran out of time before finishing.', 'warn'); return; }
    if (odds.yard) yardStirred(g);
    huntedForNothing(g, weapon);
    ranged(g, a.minutes);
    return;
  }
  const seed = Math.floor(roll() * 4294967296), own = new Rng(hash2(seed, 1)), to = Math.max(1, clamp(showsAt(g, weapon, own.next()), 1, a.minutes - 5));
  const done = g.advance(to, a.activity);
  if (g.s.exit) return;
  if (done < to) { g.log('You ran out of time before finishing.', 'warn'); return; }
  if (odds.yard) yardStirred(g);
  g.s.quarry = { kind, weapon, seed, rest: a.minutes - to, tries: 0, ...(weapon === 'bow' && ARROWS.nextRough(g) ? { rough: true as const } : {}) };
  g.log(CAME[kind][own.next() < 0.6 ? 0 : 1]);
}

/** Minutes into the hunt that it shows: some time in the first hours, while there's light to see it by if there is any. */
function showsAt(g: Game, weapon: Weapon, k: number): number {
  const span = B.STALK_SPAN[weapon], first = B.STALK_FROM + Math.floor(k * span), dark = (m: number) => darkness(dayOf(g.s.minute + m), hourOf(g.s.minute + m));
  let best = first;
  for (let m = 5; m <= B.STALK_FROM + span; m += 5) if (dark(first) > 0.25 && dark(m) < dark(best) - 0.01) best = m;
  return best;
}

/** What comes of a shot, or of letting it go. */
export function loose(g: Game, shot: Shot | null): Outcome {
  const q = g.s.quarry!, big = BUILD[q.kind].neck !== null, bow = q.weapon === 'bow';
  const after = (more: number, busy = 1.5) => { g.advance(q.rest + more, busy); ranged(g, bow ? B.HUNT_MIN : B.SLING_MIN); if (yardHere(g)) yardStirred(g); };
  g.s.quarry = null;
  if (!shot) { g.log(big ? `The ${q.kind} drifts back into the timber, and that was your chance.` : `The ${q.kind} is gone into the brush.`); if (bow) g.morale(-2); after(0); return 'left'; }
  const flown = flight(q, shot), hit = flown.where, luck = luckOf(q), roll = () => luck.next(), rough = bow && ARROWS.nock(g); // #290
  if (hit === 'vitals') {
    if (q.kind === 'deer' || q.kind === 'moose') takeBig(g, q.kind); else takeBird(g, roll, q.kind);
    if (bow) ARROWS.struck(g, roll, rough, big);
    after(0);
    return 'kill';
  }
  if (hit === 'body') {
    // Hit, but not where it counts: an hour on the blood trail, and most of the time it just peters out.
    g.log(`You hit the ${q.kind}, but not cleanly. It crashes off through the brush. You follow the blood.`, 'warn');
    if (g.advance(B.TRAIL_MIN, 2) < B.TRAIL_MIN || g.s.exit) return 'lost';
    if (roll() < B.TRAIL_FOUND) { takeBig(g, q.kind as 'deer' | 'moose'); if (bow) ARROWS.struck(g, roll, rough, true); after(0); return 'kill'; }
    g.morale(B.TRAIL_LOST_MORALE); g.log(`The blood thins to a drop here and there, and then nothing. The ${q.kind} is gone, and it's on your mind.`, 'bad');
    if (bow) ARROWS.carriedOff(g, roll, rough);
    after(0); return 'lost';
  }
  if (sits(q, shot) && another(g, q)) {
    const at = standAt(q, shot[0]);
    g.log(`A miss, ${flown.wide}. The ${q.kind} only stretches its neck and sits tight. You can try again.`);
    if (bow) ARROWS.missed(g, roll, rough);
    const { rough: _, ...same } = q;
    g.s.quarry = { ...same, tries: 1, from: [Math.round(at.u * 100), Math.round(at.r * 100), at.way], ...(bow && ARROWS.nextRough(g) ? { rough: true as const } : {}) };
    return 'again';
  }
  g.log(big ? `A miss, ${flown.wide}. The ${q.kind} is gone before the arrow stops shaking.` : `A miss, ${flown.wide}. The ${q.kind} goes up in a clatter of wings.`, 'warn');
  if (bow) ARROWS.missed(g, roll, rough);
  if (big) g.morale(B.BIG_MISS_MORALE); else if (bow) g.morale(-2);
  after(0);
  return 'miss';
}
