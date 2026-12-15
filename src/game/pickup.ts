/**
 * #72: how a run ends on screen. When the medics pull you (or the week runs out), a ride comes in:
 * a boat across open water to the nearest shore, a bush plane on skis onto the lake ice, or a
 * helicopter into the nearest clearing when the ice is neither safe to land on nor open to a boat,
 * or when it's an emergency. Two medics walk over to you, and the camera eases out. A run won at
 * the deadline gets the same pickup in a warmer light. Also the floatplane banking away on day 1.
 *
 * Looks only, and free of Phaser so tests can check it. It runs after the run is over and never
 * touches the sim.
 */
import { Tile } from '../sim/world';
import { iceState, sunTimes } from '../sim/climate';
import { hash2 } from '../sim/rng';
import type { ExitKind } from '../sim/state';

export type Ride = 'boat' | 'heli' | 'plane';
export type Tone = 'warm' | 'plain' | 'cool';
export interface P { x: number; y: number }
/** What the pickup can see of the map: tiles, and whether something stands on a tile (a tree, a rock, a shelter). */
export interface Ground { w: number; h: number; tile(x: number, y: number): Tile; blocked(x: number, y: number): boolean }

export interface Pickup {
  ride: Ride;
  tone: Tone;
  /** Where the ride comes from (tiles; off screen, and in the air for the plane and the helicopter). */
  from: P;
  /** Where it reaches the water, the ice or the ground. */
  touch: P;
  /** Where it comes to rest. */
  stop: P;
  /** Where the medics stop, beside you. */
  meet: P;
  you: P;
}

/** The timeline in seconds: a beat, the ride arriving, the medics walking over, a moment together. */
export const LEAD = 0.3, ARRIVE = 2.7, WALK = 2.0, HOLD = 0.8;
export const TOTAL = LEAD + ARRIVE + WALK + HOLD;
/** How far (tiles) a boat or plane will come in to you; further than this, the helicopter. */
export const REACH = 10;

const lake = (t: Tile) => t === Tile.Water || t === Tile.Deep;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const DIRS: P[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => ({ x, y }));

/** An emergency (the SOS button, the rescue team) always brings the helicopter. */
export function emergency(kind: ExitKind, reason: string): boolean {
  return kind === 'evac' && /SOS|rescue team/i.test(reason);
}

/** Warm light for a win at the deadline, plain for the week running out, cool for a pull. */
export function toneFor(kind: ExitKind, reason: string): Tone {
  if (kind === 'won') return 'warm';
  if (kind === 'evac' && /deadline|week ended/i.test(reason)) return 'plain';
  return 'cool';
}

/** Tiles within r of you, nearest first. */
function around(g: Ground, you: P, r: number): P[] {
  const out: (P & { d: number })[] = [];
  const cx = Math.floor(you.x), cy = Math.floor(you.y);
  for (let y = Math.max(0, cy - r); y <= Math.min(g.h - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(g.w - 1, cx + r); x++) {
      const d = Math.hypot(x + 0.5 - you.x, y + 0.5 - you.y);
      if (d <= r) out.push({ x, y, d });
    }
  }
  return out.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
}
const inside = (g: Ground, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h;
/** How many lake tiles in a row from (x, y) along a direction (not counting the start), up to max. */
function run(g: Ground, x: number, y: number, d: P, max: number): number {
  let n = 0;
  while (n < max && inside(g, x + d.x * (n + 1), y + d.y * (n + 1)) && lake(g.tile(x + d.x * (n + 1), y + d.y * (n + 1)))) n++;
  return n;
}
const centre = (t: P): P => ({ x: t.x + 0.5, y: t.y + 0.5 });
const unit = (a: P, b: P): P => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };
/** Where the medics stop: a step short of you, on their side. */
export const meetAt = (you: P, from: P): P => { const u = unit(you, from); return { x: you.x + u.x * 1.1, y: you.y + u.y * 1.1 }; };

/**
 * #99: on a phone held upright, a visit's ride should come to rest above or below you, in sight:
 * how far a tile is out past the sides of a narrow screen (0 when the screen isn't narrow).
 */
const wide = (t: P, you: P, portrait: boolean) => portrait ? Math.max(0, Math.abs(t.x + 0.5 - you.x) - 2.5) : 0;

/** A spot a few steps off (not on top of you, so the ride and the medics have room), the nearest such first. */
function roomy(spots: P[], you: P, want: number, portrait = false): P[] {
  const d = (t: P) => Math.hypot(t.x + 0.5 - you.x, t.y + 0.5 - you.y);
  return spots.map((t) => ({ t, k: Math.max(0, want - d(t)) * 3 + Math.max(0, d(t) - want) + wide(t, you, portrait) * 3 })).sort((a, b) => a.k - b.k).map((e) => e.t);
}

/** A boat to a stretch of shore a few steps from you, coming in across the longest stretch of open water. */
function boatPlan(g: Ground, you: P, portrait = false): Omit<Pickup, 'tone'> | null {
  const shore = around(g, you, REACH).filter((t) => lake(g.tile(t.x, t.y)) && DIRS.slice(0, 4).some((d) => inside(g, t.x + d.x, t.y + d.y) && !lake(g.tile(t.x + d.x, t.y + d.y))));
  for (const t of roomy(shore, you, 4, portrait)) {
    const land = DIRS.slice(0, 4).map((d) => ({ x: t.x + d.x, y: t.y + d.y })).filter((n) => inside(g, n.x, n.y) && !lake(g.tile(n.x, n.y)));
    const n = land.sort((a, b) => Math.hypot(a.x - you.x, a.y - you.y) - Math.hypot(b.x - you.x, b.y - you.y))[0];
    const best = DIRS.map((d) => ({ d, n: run(g, t.x, t.y, d, 14) })).sort((a, b) => b.n - a.n)[0];
    const c = centre(t);
    const from = { x: c.x + best.d.x * Math.max(best.n, 4), y: c.y + best.d.y * Math.max(best.n, 4) };
    const stop = { x: c.x + (n.x - t.x) * 0.3, y: c.y + (n.y - t.y) * 0.3 };
    return { ride: 'boat', from, touch: from, stop, meet: meetAt(you, stop), you };
  }
  return null;
}

/** A plane on skis onto the lake ice a few steps from you, rolling out along the longest stretch of ice to stop there. */
function planePlan(g: Ground, you: P, portrait = false): Omit<Pickup, 'tone'> | null {
  for (const t of roomy(around(g, you, REACH).filter((t) => lake(g.tile(t.x, t.y))), you, 4.5, portrait)) {
    // It lands along the ice and rolls towards you: the run behind the stopping tile is the runway.
    const best = DIRS.map((d) => ({ d, n: run(g, t.x, t.y, { x: -d.x, y: -d.y }, 8) })).sort((a, b) => b.n - a.n)[0];
    const c = centre(t), roll = Math.max(best.n, 3);
    const touch = { x: c.x - best.d.x * roll, y: c.y - best.d.y * roll };
    const from = { x: touch.x - best.d.x * 14, y: touch.y - best.d.y * 14 };
    return { ride: 'plane', from, touch, stop: c, meet: meetAt(you, c), you };
  }
  return null;
}

/** A helicopter into the nearest clear spot a few steps away, with room round it for the rotor. */
function heliPlan(g: Ground, you: P, iceOk: boolean, portrait = false): Omit<Pickup, 'tone'> {
  const ok = (x: number, y: number) => {
    if (!inside(g, x, y) || g.blocked(x, y)) return false;
    const t = g.tile(x, y);
    return lake(t) ? iceOk : t !== Tile.Creek;
  };
  const clear = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!ok(x + dx, y + dy)) return false;
    return true;
  };
  const near = (t: P) => Math.hypot(t.x + 0.5 - you.x, t.y + 0.5 - you.y);
  const spots = around(g, you, 9).filter((t) => t.x !== Math.floor(you.x) || t.y !== Math.floor(you.y))
    .sort((a, b) => near(a) + wide(a, you, portrait) * 3 - near(b) - wide(b, you, portrait) * 3);
  // Far enough that the rotor clears you, near enough to see.
  const land = spots.find((t) => Math.hypot(t.x + 0.5 - you.x, t.y + 0.5 - you.y) >= 4 && clear(t.x, t.y))
    ?? spots.find((t) => Math.hypot(t.x + 0.5 - you.x, t.y + 0.5 - you.y) >= 2.5 && clear(t.x, t.y))
    ?? spots.find((t) => Math.hypot(t.x + 0.5 - you.x, t.y + 0.5 - you.y) >= 2 && ok(t.x, t.y))
    ?? { x: Math.floor(you.x) + 3, y: Math.floor(you.y) };
  const c = centre(land);
  // In from the north-east, low over the trees.
  const from = { x: c.x + 11, y: c.y - 9 };
  return { ride: 'heli', from, touch: c, stop: c, meet: meetAt(you, c), you };
}

/** The ride for this ending: what the season allows on the lake, the helicopter in an emergency or with no lake near. */
/** `day`: the season day (Game.season), which says whether the lake takes a boat, a plane or neither. */
export function planPickup(g: Ground, you: P, day: number, kind: ExitKind, reason: string, portrait = false): Pickup {
  const tone = toneFor(kind, reason);
  const ice = iceState(day);
  let p: Omit<Pickup, 'tone'> | null = null;
  if (!emergency(kind, reason)) {
    if (ice === 'open') p = boatPlan(g, you, portrait);
    else if (ice === 'solid') p = planePlan(g, you, portrait);
  }
  return { ...(p ?? heliPlan(g, you, ice === 'solid', portrait)), tone };
}

const easeOut = (u: number) => 1 - (1 - u) * (1 - u);
const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
const lerp = (a: P, b: P, u: number): P => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });

/** Where the ride is at t seconds: position (tiles), height 0..1 (0 on the water, ice or ground), and heading (radians). */
export interface RidePose { x: number; y: number; alt: number; heading: number }
export function rideAt(p: Pickup, t: number): RidePose {
  const u = clamp((t - LEAD) / ARRIVE);
  const head = (a: P, b: P) => Math.atan2(b.y - a.y, b.x - a.x);
  if (p.ride === 'boat') return { ...lerp(p.from, p.stop, easeOut(u)), alt: 0, heading: head(p.from, p.stop) };
  if (p.ride === 'heli') {
    if (u < 0.65) return { ...lerp(p.from, p.touch, easeInOut(u / 0.65)), alt: 1, heading: head(p.from, p.touch) };
    return { ...p.touch, alt: 1 - easeOut((u - 0.65) / 0.35), heading: head(p.from, p.touch) };
  }
  if (u < 0.6) return { ...lerp(p.from, p.touch, u / 0.6), alt: 1 - u / 0.6, heading: head(p.from, p.touch) };
  return { ...lerp(p.touch, p.stop, easeOut((u - 0.6) / 0.4)), alt: 0, heading: head(p.touch, p.stop) };
}

/** The two medics at t seconds: none until the ride is in, then walking from it to you. */
export interface MedicPose { x: number; y: number; moving: boolean; dx: number; dy: number }
export function medicsAt(p: Pickup, t: number): MedicPose[] {
  const t0 = LEAD + ARRIVE;
  if (t < t0) return [];
  const n = unit(p.stop, p.meet), side = { x: -n.y, y: n.x };
  return [0, 1].map((i) => {
    const s = i === 0 ? -1 : 1, late = i * 0.25;
    const w = clamp((t - t0 - late) / (WALK - 0.25));
    const a = { x: p.stop.x + side.x * 0.35 * s, y: p.stop.y + side.y * 0.35 * s };
    const b = { x: p.meet.x + side.x * 0.5 * s, y: p.meet.y + side.y * 0.5 * s };
    const at = lerp(a, b, w);
    // Once there, they turn to you.
    const look = w < 1 ? unit(a, b) : unit(b, p.you);
    return { ...at, moving: w > 0 && w < 1, dx: look.x, dy: look.y };
  }).filter((_, i) => t >= t0 + i * 0.25);
}

/** What the camera should take in (tiles): you and where the ride comes to rest, with room round them. */
export function framing(p: Pickup): { x: number; y: number; w: number; h: number } {
  return { x: (p.you.x + p.stop.x) / 2, y: (p.you.y + p.stop.y) / 2, w: Math.abs(p.you.x - p.stop.x) + 7, h: Math.abs(p.you.y - p.stop.y) + 7 };
}

// ---------------------------------------------------------------- Day 1

/** The floatplane that dropped you, taking off from the water beside you and banking away in a wide climbing turn. Seconds. */
export const INTRO = 6;
export interface Flight { start: P; dir: P; turn: 1 | -1 }
export function introFlight(g: Ground, you: P): Flight {
  const w = around(g, you, 6).find((t) => lake(g.tile(t.x, t.y)));
  const dir = w ? unit(you, centre(w)) : { x: 1, y: 0 };
  const start = { x: you.x + dir.x * 1.6, y: you.y + dir.y * 1.6 };
  // It banks round the way that keeps it in sight of you longest: up or down the screen, which is taller than it's wide on a phone.
  const off = (turn: 1 | -1) => { const p = flightAt({ start, dir, turn }, INTRO * 0.7); return Math.abs(p.x - you.x) * 1.6 + Math.abs(p.y - you.y); };
  return { start, dir, turn: off(1) <= off(-1) ? 1 : -1 };
}
/** Where the floatplane is at t seconds, how far it's banked (0..1), and how much of it is still in sight (fades at the end). */
export function flightAt(f: Flight, t: number): RidePose & { bank: number; fade: number } {
  const u = clamp(t / INTRO);
  const base = Math.atan2(f.dir.y, f.dir.x);
  const turn = (v: number) => f.turn * 2.1 * smooth(0.15, 0.95, v);
  // Fly it out step by step: a run along the water, then up and round, quicker as it goes.
  let x = f.start.x, y = f.start.y;
  const steps = Math.max(1, Math.round(u * 40));
  for (let i = 0; i < steps; i++) {
    const v = ((i + 0.5) / steps) * u, h = base + turn(v), speed = 1.2 + 2.8 * v;
    x += Math.cos(h) * speed * (u * INTRO) / steps; y += Math.sin(h) * speed * (u * INTRO) / steps;
  }
  const rate = (turn(Math.min(1, u + 0.02)) - turn(Math.max(0, u - 0.02))) / 0.04;
  return {
    x, y, alt: smooth(0.1, 0.8, u), heading: base + turn(u),
    bank: clamp(Math.abs(rate) / 3.2), fade: 1 - smooth(0.82, 1, u),
  };
}
const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

// ---------------------------------------------------------------- #99 check-in visits

/**
 * #99: on a check-in day the medics come to you: the same ride the season allows (boat on open water,
 * ski plane on solid ice, helicopter on thin ice or with no lake near), heard long before it shows.
 * The timeline in real seconds: the engine first (HEAR), the ride in, the medics over to you, a look
 * at you (the sim's verdict shows then), back to the ride, and away. Looks only: the sim already
 * decides everything at its own minute (s.checkinAt).
 */
export const HEAR = 24, V_HOLD = 4.5, V_LEAVE = 3.4;
/** When the medics reach you. */
export const MEET_AT = HEAR + ARRIVE + WALK;
/** When they turn back to the ride, and when it leaves. */
export const BACK_AT = MEET_AT + V_HOLD, LEAVE_AT = BACK_AT + WALK + 0.4;
export const VISIT_TOTAL = LEAVE_AT + V_LEAVE;
/** A visit you only catch the end of (you were asleep or busy when it came): it's already landed. */
export const LANDED_AT = HEAR + ARRIVE;

/**
 * The visit's ride: the season's ride (never the emergency helicopter), in plain light. The camera
 * doesn't move for a visit, so on a phone held upright (`portrait`) it lands above or below you, in sight.
 */
export function planVisit(g: Ground, you: P, day: number, portrait = false): Pickup {
  return { ...planPickup(g, you, day, 'medical', 'check-in', portrait), tone: 'plain' };
}

const reverse = (h: number) => h + Math.PI;
/** Where the ride is at t seconds of a visit, or null while it's still only a sound. */
export function visitRideAt(p: Pickup, t: number): RidePose | null {
  if (t < HEAR) return null;
  if (t < LEAVE_AT) return rideAt(p, Math.min(t - HEAR, ARRIVE) + LEAD);
  const u = clamp((t - LEAVE_AT) / V_LEAVE);
  const head = (a: P, b: P) => Math.atan2(b.y - a.y, b.x - a.x);
  if (p.ride === 'boat') return { ...lerp(p.stop, p.from, u * u), alt: 0, heading: head(p.stop, p.from) };
  if (p.ride === 'heli') {
    if (u < 0.35) return { ...p.stop, alt: easeInOut(u / 0.35), heading: reverse(head(p.from, p.touch)) };
    return { ...lerp(p.stop, p.from, easeInOut((u - 0.35) / 0.65)), alt: 1, heading: head(p.stop, p.from) };
  }
  // The plane turns about and takes off back down the ice it landed on.
  if (u < 0.5) return { ...lerp(p.stop, p.touch, (u / 0.5) ** 2), alt: 0, heading: head(p.stop, p.touch) };
  const k = (u - 0.5) / 0.5;
  return { ...lerp(p.touch, p.from, k), alt: k, heading: head(p.touch, p.from) };
}

/** The medics at t seconds of a visit: over to wherever you are now, a look at you, and back to the ride. */
export function visitMedicsAt(p: Pickup, t: number, you: P): MedicPose[] {
  const q = { ...p, you, meet: meetAt(you, p.stop) };
  if (t < BACK_AT) return medicsAt(q, Math.min(t, MEET_AT + HOLD) - HEAR + LEAD);
  const n = unit(p.stop, q.meet), side = { x: -n.y, y: n.x };
  const out: MedicPose[] = [];
  [0, 1].forEach((i) => {
    const s = i === 0 ? -1 : 1, late = (1 - i) * 0.25;
    const w = clamp((t - BACK_AT - late) / (WALK - 0.25));
    if (w >= 1) return; // aboard
    const a = { x: q.meet.x + side.x * 0.5 * s, y: q.meet.y + side.y * 0.5 * s };
    const b = { x: p.stop.x + side.x * 0.35 * s, y: p.stop.y + side.y * 0.35 * s };
    const look = w > 0 ? unit(a, b) : unit(a, you);
    out.push({ ...lerp(a, b, w), moving: w > 0, dx: look.x, dy: look.y });
  });
  return out;
}

/**
 * The engine at t seconds of a visit: how loud (0..1 of the ride's full level), where (pan -1..1,
 * from where the ride is relative to you) and how bright (0 muffled by distance, 1 close). A far
 * drone from the start, swelling as it comes in, cut once it's landed (a helicopter idles), up
 * again as it goes, and fading away after it's out of sight.
 */
export function visitSound(p: Pickup, t: number, you: P): { gain: number; pan: number; bright: number } {
  const panOf = (x: number) => Math.max(-0.85, Math.min(0.85, (x - you.x) / 9));
  if (t < HEAR + ARRIVE) {
    // Coming in: heard from the direction of `from`, then from wherever the ride is.
    const pose = visitRideAt(p, t);
    const k = clamp(t / (HEAR + ARRIVE));
    const gain = 0.12 + 0.88 * k ** 2.2;
    return { gain, pan: panOf(pose ? pose.x : p.from.x), bright: k };
  }
  if (t < LEAVE_AT - 0.8) {
    const settle = clamp((t - HEAR - ARRIVE) / 1.2);
    const rest = p.ride === 'heli' ? 0.32 : 0;
    return { gain: 1 - (1 - rest) * settle, pan: panOf(p.stop.x), bright: 1 };
  }
  if (t < LEAVE_AT) return { gain: clamp((t - LEAVE_AT + 0.8) / 0.8), pan: panOf(p.stop.x), bright: 1 };
  const u = clamp((t - LEAVE_AT) / (V_LEAVE + 6));
  const pose = visitRideAt(p, Math.min(t, VISIT_TOTAL));
  return { gain: (1 - u) ** 2, pan: panOf(pose ? pose.x : p.from.x), bright: 1 - u };
}

// ---------------------------------------------------------------- #99 decoy planes

/** #99: now and then a bush plane drones over without landing (about one day in four), in daylight. */
export interface Decoy { minute: number; angle: number; offset: number }
const DECOY_SALT = 0xdec0;
export const DECOY_SECS = 16;
export function decoyOn(seed: number, day: number): Decoy | null {
  const h = (k: number) => hash2(hash2(hash2(seed, DECOY_SALT), day), k);
  if (h(0) % 4 !== 0) return null;
  const sun = sunTimes(day);
  const a = Math.ceil(sun.rise * 60) + 30, b = Math.floor(sun.set * 60) - 30;
  return { minute: (day - 1) * 1440 + a + (h(1) % Math.max(1, b - a)), angle: (h(2) % 360) * Math.PI / 180, offset: (h(3) % 13) - 6 };
}
/** Where a passing plane is at t seconds (tiles, high over the trees), crossing well wide of you. */
export function decoyAt(d: Decoy, you: P, t: number): RidePose & { fade: number } {
  const dir = { x: Math.cos(d.angle), y: Math.sin(d.angle) }, side = { x: -dir.y, y: dir.x };
  const u = clamp(t / DECOY_SECS), off = d.offset >= 0 ? d.offset + 5 : d.offset - 5;
  const x = you.x + side.x * off + dir.x * (u - 0.5) * 44, y = you.y + side.y * off + dir.y * (u - 0.5) * 44;
  return { x, y, alt: 1, heading: d.angle, fade: 1 };
}
/** A passing plane's drone: swelling and fading over its pass, panned across. Far off, so never loud. */
export function decoySound(d: Decoy, you: P, t: number): { gain: number; pan: number; bright: number } {
  const u = clamp(t / DECOY_SECS);
  const p = decoyAt(d, you, t);
  const near = Math.sin(Math.PI * u);
  return { gain: 0.45 * near * near, pan: Math.max(-0.85, Math.min(0.85, (p.x - you.x) / 14)), bright: 0.3 + 0.4 * near };
}
