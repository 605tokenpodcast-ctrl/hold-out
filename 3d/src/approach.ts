/**
 * Walking up to a job (acts.ts): where to stand so that the axe meets the trunk and the hands the fire, which way to face, and the few steps that get you there.
 * It's only where you're drawn: the rules have you wherever on your tile you were (World3D.ts lets that catch up). Metres over the map; a `yaw` of 0 looks along -z.
 */
import { clamp, mix } from './kit';

export interface Pt { x: number; z: number }
/**
 * What's worked on: its middle, and how far that is from its outside (a trunk's thickness). `from`: the side it's to be come at from, wherever you are. `sides`: which ways from
 * it there's to be stood, if it has a front (radians, 0 is to the south of it, toward +z): the nearest of them. `turns`: the same as the ways you face there, for what your hands go to off to one side. `by`: the corner to go round to get there.
 */
export interface Aim extends Pt { r: number; from?: Pt; sides?: readonly number[]; turns?: readonly number[]; by?: Pt | null }
export interface Stance extends Pt { yaw: number }
const facing = (x: number, z: number) => Math.atan2(-x, -z), turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Where the middle of the work is from between your feet: how far off, and how far round from straight ahead. */
export function reach(spot: readonly [number, number, number], toward: readonly [number, number] = [0, -1], r = 0): { far: number; round: number } {
  const l = Math.hypot(...toward) || 1, x = spot[0] + toward[0] / l * r, z = spot[2] + toward[1] / l * r;
  return { far: Math.hypot(x, z), round: facing(x, z) };
}
const ROUND = [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, 1.9, -1.9];
/** The nearest place round about it to stand and work at it, or null if there's room at none. `free`: whether you can stand somewhere. */
export function standFor(you: Stance, to: Aim, R: { far: number; round: number }, free: (x: number, z: number) => boolean): Stance | null {
  const by = to.from ?? you, dx = by.x - to.x, dz = by.z - to.z, own = Math.hypot(dx, dz) < 0.08 ? Math.atan2(Math.sin(you.yaw), Math.cos(you.yaw)) : Math.atan2(dx, dz);
  const sides = to.turns ? to.turns.map((t) => t + R.round) : to.sides, from = sides ? sides.reduce((p, q) => (Math.abs(turn(own, q)) < Math.abs(turn(own, p)) ? q : p)) : own;
  for (const off of ROUND) {
    const x = to.x + Math.sin(from + off) * R.far, z = to.z + Math.cos(from + off) * R.far;
    if (free(x, z) && (to.from || free((x + you.x) / 2, (z + you.z) / 2))) return { x, z, yaw: facing(to.x - x, to.z - z) - R.round };
  }
  return null;
}

/** What to go round on the way from here to there (null: it's clear), or 'shut' if there's no going round it: you don't walk through a fire, a trunk or a wall. */
export function round(a: Pt, b: Pt, solids: readonly Aim[], free: (x: number, z: number) => boolean): Pt | null | 'shut' {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l < 0.5) return null;
  for (const c of solids) {
    const k = clamp(((c.x - a.x) * dx + (c.z - a.z) * dz) / l / l), off = ((c.x - a.x) * dz - (c.z - a.z) * dx) / l;
    if (Math.hypot(a.x + dx * k - c.x, a.z + dz * k - c.z) >= c.r * 0.9 || Math.hypot(c.x - a.x, c.z - a.z) <= c.r) continue;
    for (const s of off > 0 ? [-1, 1] : [1, -1]) { const x = c.x + dz / l * s * (c.r + 0.5), z = c.z - dx / l * s * (c.r + 0.5); if (free(x, z)) return { x, z }; }
    return 'shut';
  }
  return null;
}

/** The way there; `by`: round this, if there's something between; `going`: how you were going already, metres a second. */
export class Way {
  /** How long it takes, ms, and whether it's walked: a hand's breadth, or a step back, is shuffled as you get down to it. */
  readonly ms: number; readonly walked: boolean; private far: number; private way: number; private bend: Pt | null; private legs: number[] = [0]; private brisk: number; private over: Pt;
  constructor(readonly from: Stance, readonly to: Stance, by: Pt | null = null, going: Pt = { x: 0, z: 0 }) {
    // Round a corner it's one curve that goes by the corner halfway.
    this.bend = by && { x: 2 * by.x - (from.x + to.x) / 2, z: 2 * by.z - (from.z + to.z) / 2 };
    let p: Pt = from; for (let i = 1; i <= 12; i++) { const q = this.on(i / 12); this.legs.push(this.legs[i - 1] + Math.hypot(q.x - p.x, q.z - p.z)); p = q; }
    this.far = this.legs[12]; this.way = facing(to.x - from.x, to.z - from.z);
    this.walked = !!by || this.far > 0.5 && Math.abs(turn(this.way, to.yaw)) < 1.35;
    const ms = this.far < 0.02 ? 0 : this.walked ? clamp(this.far / 2.3 * 1000 + 160, 400, by ? 1900 : 1500) : this.far / 0.8 * 1000, speed = Math.hypot(going.x, going.z); this.ms = speed > 0.8 ? Math.max(ms, 420) : ms;
    // What of it takes you along the way is made use of, and the rest carries you aside for a moment.
    const T = this.ms / 1000, q = this.far > 0.02 ? this.on(0.05) : from, l = Math.hypot(q.x - from.x, q.z - from.z) || 1, x = (q.x - from.x) / l, z = (q.z - from.z) / l, along = going.x * x + going.z * z;
    this.brisk = this.walked && along > 1 ? Math.min(2.8, along * T / this.far) : 0; const v = this.brisk * this.far / (T || 1); this.over = speed > 0.8 ? { x: going.x - v * x, z: going.z - v * z } : { x: 0, z: 0 };
  }
  private on(t: number): Pt { const { from: a, to: b, bend: c } = this; return c ? { x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, z: (1 - t) ** 2 * a.z + 2 * t * (1 - t) * c.z + t * t * b.z } : { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) }; }
  /** How far along the curve you are when you've gone this share of its length. */
  private along(s: number) { const L = this.legs, d = s * this.far; let i = 0; while (i < 11 && L[i + 1] < d) i++; return (i + clamp((d - L[i]) / (L[i + 1] - L[i] || 1))) / 12; }
  /** How far aside you're still being carried by the speed you came with, so long into it. */
  swept(ms: number): Pt { const D = Math.min(600, this.ms), k = ms < D ? ms / 1000 * (1 - ms / D) ** 2 : 0; return { x: this.over.x * k, z: this.over.z * k }; }
  /** How much of it has to be over before you start. */
  get wait() { return this.walked ? this.ms - 60 : Math.max(0, this.over.x || this.over.z ? 300 : 0, this.ms - 450); }
  /** Where you are, how fast you're going (metres a second) and which way you're turning, so long into it. */
  at(ms: number): Stance & { v: number } {
    const k = this.ms ? clamp(ms / this.ms) : 1, T = this.ms / 1000, m = this.brisk;
    // Setting off from a stand, or slowing to it from a run.
    const s = m ? k * k * (3 - 2 * k) + m * k * (1 - k) ** 2 : mix(k, k * k * (3 - 2 * k), 0.7), v = k >= 1 ? 0 : this.far / T * (m ? 6 * k * (1 - k) + m * (1 - k) * (1 - 3 * k) : mix(1, 6 * k * (1 - k), 0.7)), t = this.bend ? this.along(s) : s, p = k >= 1 ? this.to : this.on(t);
    let yaw = this.walked && k < 0.62 ? this.way : this.to.yaw; if (this.bend && k < 0.8) { const q = this.on(Math.min(1, t + 0.06)); yaw = facing(q.x - p.x, q.z - p.z); }
    return { x: p.x, z: p.z, v, yaw };
  }
}
