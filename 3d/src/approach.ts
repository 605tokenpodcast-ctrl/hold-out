/**
 * Walking up to a job (acts.ts): where to stand so that the axe meets the trunk and the hands the fire, which way to face, and the few steps that get you there.
 * It's only where you're drawn: the rules have you wherever on your tile you were (World3D.ts lets that catch up). Metres over the map; a `yaw` of 0 looks along -z.
 */
import { clamp, mix } from './kit';

export interface Pt { x: number; z: number }
/** What's worked on: its middle, and how far that is from its outside (a trunk's thickness). */
export interface Aim extends Pt { r: number }
export interface Stance extends Pt { yaw: number }
const facing = (x: number, z: number) => Math.atan2(-x, -z), turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Where the middle of the work is from between your feet: how far off, and how far round from straight ahead. */
export function reach(spot: readonly [number, number, number], toward: readonly [number, number] = [0, -1], r = 0): { far: number; round: number } {
  const l = Math.hypot(...toward) || 1, x = spot[0] + toward[0] / l * r, z = spot[2] + toward[1] / l * r;
  return { far: Math.hypot(x, z), round: facing(x, z) };
}
/** The nearest place round about it to stand and work at it, or null if there's room at none. `free`: whether you can stand somewhere. */
export function standFor(you: Stance, to: Aim, R: { far: number; round: number }, free: (x: number, z: number) => boolean): Stance | null {
  const dx = you.x - to.x, dz = you.z - to.z, from = Math.hypot(dx, dz) < 0.08 ? Math.atan2(Math.sin(you.yaw), Math.cos(you.yaw)) : Math.atan2(dx, dz);
  for (const off of [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, 1.9, -1.9]) {
    const x = to.x + Math.sin(from + off) * R.far, z = to.z + Math.cos(from + off) * R.far;
    if (free(x, z) && free((x + you.x) / 2, (z + you.z) / 2)) return { x, z, yaw: facing(to.x - x, to.z - z) - R.round };
  }
  return null;
}

/** The way there. */
export class Way {
  /** How long it takes, ms, and whether it's walked: a hand's breadth, or a step back, is shuffled as you get down to it. */
  readonly ms: number; readonly walked: boolean; private far: number; private way: number;
  constructor(readonly from: Stance, readonly to: Stance) {
    this.far = Math.hypot(to.x - from.x, to.z - from.z); this.way = facing(to.x - from.x, to.z - from.z);
    this.walked = this.far > 0.5 && Math.abs(turn(this.way, to.yaw)) < 1.35;
    this.ms = this.far < 0.02 ? 0 : this.walked ? clamp(this.far / 2.3 * 1000 + 160, 400, 1500) : this.far / 0.8 * 1000;
  }
  /** How much of it has to be over before you start. */
  get wait() { return this.walked ? this.ms - 60 : Math.max(0, this.ms - 450); }
  /** Where you are, how fast you're going (metres a second) and which way you're turning, so long into it. */
  at(ms: number): Stance & { v: number } {
    const k = this.ms ? clamp(ms / this.ms) : 1, s = mix(k, k * k * (3 - 2 * k), 0.7), v = k >= 1 ? 0 : this.far / (this.ms / 1000) * mix(1, 6 * k * (1 - k), 0.7);
    return { x: mix(this.from.x, this.to.x, s), z: mix(this.from.z, this.to.z, s), v, yaw: this.walked && k < 0.62 ? this.way : this.to.yaw };
  }
}
