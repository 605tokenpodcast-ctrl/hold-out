/**
 * A cabin's chimney as tar builds in it, and as that burns (#298). Outside: smoke that crawls out of it, dark and low, and then flames and a stream of
 * sparks over the roof. Inside: smoke that hangs in the mouth of the hearth, flakes of soot, a cough of smoke into the room, sparks pouring down. How much
 * tar there is, and when it catches, is the rules'. Looks only; what it sounds like is in firenoise.ts.
 */
import * as THREE from 'three';
import type { Structure } from '../../src/sim/state';
import { RUMBLE_MIN, TAR_STAGES } from '../../src/sim/balance';
import { choked } from '../../src/sim/flue';
import { burnOf } from './burning';
import { Flame, PUFF, type Puffs, type Vent } from './fx';
import type { Glow } from './camp';
import { clamp, ease, mix } from './kit';

/** How far gone it is, 0..3: a clean one; one that draws lazily; soot falling; and a black shining crust. */
export const tarStep = (c: Structure) => TAR_STAGES.filter((n) => (c.tar ?? 0) >= n).length;
/** How black its stones are, 0..1: by the fires burned there (soot.ts), or by the tar, whichever is more. */
export const blackened = (soot: number, c: Structure) => Math.max(soot, [0, 0.58, 0.83, 1][c.scorched ? 3 : tarStep(c)]);
/** How loud it roars, 0..1: nothing; a mutter that grows until it catches; and all of it while it burns. `minute`: of the run. */
export const roarOf = (c: Structure | null | undefined, minute: number) => (!c ? 0 : c.flue !== undefined ? 1 : c.rumble !== undefined ? 0.2 + 0.4 * clamp(1 - (c.rumble - minute) / RUMBLE_MIN) : 0);
/** Whether there's anything of all this to be seen from outside, for the camp's key. */
export const flueKey = (c: Structure) => `${tarStep(c) || ''}${c.flue !== undefined ? 'F' : ''}${c.scorched ? 'S' : ''}`;

/** The smoke from this chimney, with this fire under it (Smoke in fx.ts). */
export function chimneySmoke(c: Structure, f: Structure | null): Omit<Vent, 'id' | 'at'> {
  if (c.flue !== undefined) return { thick: 2.6, wide: 0.95, last: 16, fire: 1, lift: 1.25, black: 0.85 };
  const lazy = ease(0.2, 0.8, choked(c)), B = f && f.fuel > 0 ? burnOf(f) : null, thick = B ? B.smoke : 0.4, up = c.rumble !== undefined ? 1 : 0;
  return { thick: 0.95 * thick * (1 + 1.1 * lazy) + 0.6 * up, wide: 0.5 * (B?.plume ?? 1) * (1 + 0.5 * lazy), last: 11 + 4 * lazy, fire: 0.25 * up, lift: up ? 1.1 : (B?.lift ?? 1) * mix(1, 0.3, lazy), black: Math.max(0.62 * lazy, 0.5 * up) };
}

const any = () => Math.random();
/** Flames and sparks out of the top of a chimney that's burning. */
export class ChimneyFire {
  readonly flames: Flame[]; private out = 0; private t = 0;
  constructor(seed: number, film: THREE.Texture | null, private group: THREE.Object3D) { this.flames = [0, 1, 2].map((i) => { const f = new Flame(seed * 5 + i * 31, film); group.add(f.mesh); return f; }); }
  /** `at`: its mouth. `few`: how much of it all to draw, 0..1. */
  update(dt: number, at: THREE.Vector3, sparks: Puffs, few: number) {
    this.t += dt; const t = this.t, puff = 0.82 + 0.18 * Math.sin(t * 9.1) * Math.sin(t * 3.7 + 1); // it comes in gusts, as it's drawn up
    this.flames.forEach((f, i) => { f.mesh.position.set(at.x + [0, 0.1, -0.09][i], at.y - 0.12, at.z + [0, -0.05, 0.07][i]); f.set([1.05, 0.72, 0.8][i], [2.5, 1.7, 1.15][i] * (0.82 + 0.3 * puff * (0.7 + 0.3 * Math.sin(t * 6 + i * 2))), 1); });
    for (this.out += dt * 62 * few * puff; this.out > 1; this.out--) { const a = any() * 6.283, r = any() * 0.14, v = any(); sparks.add(at.x + Math.cos(a) * r, at.y + 0.1, at.z + Math.sin(a) * r, Math.cos(a) * 0.5 * any(), 2.8 + 3.4 * v, Math.sin(a) * 0.5 * any(), 1.1 + any() * 1.7, 0.062, 0.024, 1, [1, 0.6 + 0.2 * any(), 0.22], 1.5); }
  }
  /** What it throws on the snow. */
  glow(at: THREE.Vector3): Glow { return { x: at.x, y: at.y + 0.9, z: at.z, color: 0xff9c4c, power: 150, reach: 19, flicker: 1 }; }
  dispose() { for (const f of this.flames) { this.group.remove(f.mesh); f.dispose(); } }
}

/** The mouth of the hearth, from the middle of its fire (metres): half its width, how high the stone over it is, and from where to where it's open (z, minus toward the back). */
export const MOUTH = { half: 0.4, high: 0.88, back: -0.62, front: -0.08 } as const;
/** What's being done in it just now (deeds.ts), and how hard, 0..1. */
export interface Doing { sweep: number; snow: number; ash: number }
/** What comes down the chimney, or out of the hearth, into the room. */
export class HearthMouth {
  private flakes = 0; private hangs = 0; private falls = 0; private rolls = 0; private cough = 0; private stale: number | null = null; private t = any() * 50; private gust = 0;
  /** `at`: the middle of the hearth's fire. `day`: how light the room is, `fire`: how bright its fire. `few`: how much of it all to draw. `coughs`: it has just blown back into the room. */
  update(dt: number, c: Structure, f: Structure | null, at: readonly [number, number, number], smoke: Puffs, sparks: Puffs, day: number, fire: number, few: number, doing: Doing, coughs: () => void) {
    const [x, y, z] = at, live = !!f && f.fuel > 0, stage = tarStep(c), lazy = live ? ease(0.2, 0.75, choked(c)) : 0, burns = c.flue !== undefined, up = c.rumble !== undefined; this.t += dt;
    const g = 0.1 + 0.3 * day, tone = (k: number, warm = 1): [number, number, number] => [g * k + 0.34 * fire * warm * k, g * k + 0.21 * fire * warm * k, g * 1.04 * k + 0.12 * fire * warm * k];
    const within = () => [x + (any() - 0.5) * 2 * MOUTH.half * 0.85, z + mix(MOUTH.back, MOUTH.front, any())] as const;
    // It hangs in the mouth and thinks about it: curls out under the stone, up the front of it, and thins there.
    for (this.hangs += dt * (9 * lazy + (burns ? 11 : 0)) * few; this.hangs > 1; this.hangs--) smoke.add(x + (any() - 0.5) * 0.7, y + 0.66 + any() * 0.18, z + mix(-0.35, 0.02, any()), (any() - 0.5) * 0.12, 0.1 + any() * 0.14, 0.1 + any() * 0.14 + (burns ? 0.25 : 0), 2 + any(), 0.2, burns ? 1.05 : 0.72, burns ? 0.5 : 0.3 + 0.16 * lazy, tone(burns ? 0.5 : 0.95), 0, PUFF.smoke);
    // The rules had it smoke you out: the air is all at once a good deal worse.
    const now = c.stale ?? 0; if (this.stale !== null && !burns && stage >= 2 && live && now - this.stale > 0.3) { this.cough = 1; coughs(); } this.stale = now;
    if (this.cough > 0) { this.cough -= dt / 1.1; for (this.rolls += dt * 34 * few; this.rolls > 1; this.rolls--) smoke.add(x + (any() - 0.5) * 0.75, y + 0.45 + any() * 0.4, z + 0.02, (any() - 0.5) * 0.7, 0.18 + any() * 0.3, 0.7 + any() * 0.9, 2.2 + any() * 1.2, 0.28, 1.35, 0.6, tone(0.72), 0, PUFF.smoke); }
    // Flakes, turning as they come, and now and then a small slide of them; a shower while you sweep, or while it roars.
    if ((this.gust -= dt) < -4 - 3 * any()) this.gust = 0.5; const much = doing.sweep ? 46 * doing.sweep : up ? 9 : stage >= 2 && !burns ? (stage === 3 ? 3.4 : 1.6) * (this.gust > 0 ? 3.2 : 0.8) : 0;
    for (this.flakes += dt * much * few; this.flakes > 1; this.flakes--) { const [fx, fz] = within(), k = any(), big = 0.011 + 0.024 * k * k; smoke.add(fx, y + MOUTH.high - any() * 0.1, fz, (any() - 0.5) * 0.22, -0.16 - 0.4 * (1 - k) - (doing.sweep ? 0.5 : 0), (any() - 0.3) * 0.22, doing.sweep ? 1 : 1.7 + k, big, big, 1.6, [0.016, 0.014, 0.013], doing.sweep ? 1.6 : 0.12); }
    if (doing.sweep) for (this.rolls += dt * 15 * doing.sweep * few; this.rolls > 1; this.rolls--) smoke.add(x + (any() - 0.5) * 0.6, y + 0.3 + any() * 0.3, z + 0.02, (any() - 0.5) * 0.3, 0.06, 0.3 + any() * 0.35, 2.1, 0.16, 0.95, 0.5, tone(0.2), 0, PUFF.smoke);
    // Burning, it rains fire on the hearth, and some of it skips out over the stones.
    if (burns || up) for (this.falls += dt * (burns ? 210 : 4) * few * (0.6 + 0.4 * Math.sin(this.t * 5.3) * Math.sin(this.t * 2.1)); this.falls > 1; this.falls--) {
      const [fx, fz] = within(), skip = any() < 0.3; if (skip) sparks.add(fx, y + 0.12, z - 0.1, (any() - 0.5) * 1.5, 0.7 + any() * 1.1, 0.5 + any() * 1.3, 0.5 + any() * 0.5, 0.036, 0.014, 1, [1, 0.6, 0.22], 4.4);
      else { const v = 1.1 + any() * 1.5; sparks.add(fx, y + MOUTH.high + 0.06, fz, (any() - 0.5) * 0.3, -v, (any() - 0.3) * 0.4, 0.86 / (v + 0.15), 0.046, 0.026, 1, [1, 0.66, 0.26], 0.6); } // (gone as they reach the coals)
    }
    if (doing.ash) for (this.rolls += dt * 10 * doing.ash * few; this.rolls > 1; this.rolls--) { const a = any() * 6.283; smoke.add(x + Math.cos(a) * 0.2, y + 0.14, z + Math.sin(a) * 0.2, Math.cos(a) * 0.25, 0.24 + any() * 0.2, Math.sin(a) * 0.25, 1.5, 0.1, 0.62, 0.34, tone(1.25), 0.1, PUFF.smoke); }
  }
  /** Snow or wet earth lands on the fire: a burst of steam back in your face, and ash in it. `k`: how much. */
  douse(at: readonly [number, number, number], smoke: Puffs, k: number, day: number, fire: number) {
    const [x, y, z] = at, l = 0.24 + 0.42 * day;
    for (let i = 0; i < 14 * k; i++) { const a = any() * 6.283, v = 0.4 + any() * 1.1; smoke.add(x + Math.cos(a) * 0.15, y + 0.2, z + Math.sin(a) * 0.15, Math.cos(a) * v * 0.7, 0.7 + any() * 1.1, Math.sin(a) * v * 0.5 + 0.35, 1.6 + any() * 1.3, 0.2, 1.3, 0.62, [l + 0.3 * fire, l + 0.21 * fire, l + 0.15 * fire], 0.25, i % 3 ? PUFF.smoke : PUFF.wisp); }
    for (let i = 0; i < 22 * k; i++) { const a = any() * 6.283, v = any() * 1.1; smoke.add(x, y + 0.2, z, Math.cos(a) * v, 1 + any() * 1.6, Math.sin(a) * v + 0.3, 0.8 + any() * 0.8, 0.018, 0.014, 1.3, any() < 0.5 ? [0.05, 0.047, 0.045] : [0.3 * l + 0.1, 0.3 * l + 0.1, 0.3 * l + 0.1], 2.6); }
  }
}

/** Tar baked on in the throat of the hearth: black runs and lumps hanging under the front stone, from its fire's middle, no two alike. `step`: tarStep. */
export function crust(step: number, r: () => number): { at: [number, number, number]; size: [number, number, number] }[] {
  return Array.from({ length: step < 3 ? 0 : 15 }, () => { const long = 0.014 + 0.075 * r() ** 3, wide = 0.012 + 0.03 * r() ** 2; return { at: [(r() - 0.5) * 0.78, MOUTH.high + 0.02 - long * 0.6, -0.05 - 0.14 * r()], size: [wide, long, wide * 0.8] }; });
}
/** What has fallen and lies about on the hearthstones: flat black flakes, more of them the worse it is. */
export function fallenSoot(step: number, r: () => number): { x: number; z: number; r: number; turn: number }[] {
  return Array.from({ length: [0, 0, 26, 58][step] ?? 0 }, () => { const a = -0.35 + r() * 3.84, d = 0.6 + 0.42 * r() * r(); return { x: Math.cos(a) * d, z: Math.sin(a) * d * 0.95, r: 0.007 + 0.016 * r() * r(), turn: r() * 6.283 }; }).filter((q) => q.z > -0.05 || Math.abs(q.x) < 0.5);
}
