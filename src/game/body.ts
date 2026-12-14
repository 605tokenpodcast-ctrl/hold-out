/**
 * #53: the survivor's figure carries their condition: thinner as the weight goes, hunched and
 * shivering in the cold, a dark soaked parka, head down when spent, white-tipped mitts with
 * frostbite, and a limp with a sprain. No numbers: players learn to read it. Phaser-free so
 * tests can check it; looks only.
 */
import type { Survivor } from '../sim/state';
import { WEIGHT_WARN } from '../sim/balance';

export interface BodyLook {
  /** 0 as you came, 1 the parka hangs looser, 2 gaunt (near the medics' line). */
  thin: 0 | 1 | 2;
  /** 0 upright, 1 shoulders up and arms in (cold), 2 curled tight (very cold). */
  hunch: 0 | 1 | 2;
  /** Soaked: the parka goes dark. */
  wet: boolean;
  /** Spent (or beaten down): head hangs. */
  headDown: boolean;
  /** Frostbite: white-tipped mitts. */
  frost: boolean;
}

export function bodyLook(v: Survivor, frostbite: number): BodyLook {
  const lost = (v.startWeight - v.weight) / Math.max(1, v.startWeight);
  return {
    thin: lost >= WEIGHT_WARN - 0.05 ? 2 : lost >= 0.1 ? 1 : 0,
    hunch: v.core < 95 ? 2 : v.core < 96 ? 1 : 0,
    wet: v.wetness > 40,
    headDown: v.fatigue > 80 || v.morale < 15,
    frost: frostbite > 0,
  };
}

/** The look as 5 digits; '00000' is the plain figure (the textures made at start). */
export const PLAIN = '00000';
export function bodyKey(l: BodyLook): string {
  return `${l.thin}${l.hunch}${+l.wet}${+l.headDown}${+l.frost}`;
}
export function parseBodyKey(k: string): BodyLook {
  return { thin: +k[0] as BodyLook['thin'], hunch: +k[1] as BodyLook['hunch'], wet: k[2] === '1', headDown: k[3] === '1', frost: k[4] === '1' };
}
/** The texture for a facing, walk frame and look. */
export function survKey(dir: string, frame: number, key: string): string {
  return key === PLAIN ? `surv_${dir}${frame}` : `surv_${dir}${frame}_${key}`;
}

export interface BodyMotion {
  /** World px of a fast shiver while standing in the cold. */
  shiver: number;
  /** World px of a slow side-to-side sway while standing spent. */
  sway: number;
  /** How fast the legs move (the sim decides how fast you go; this is only the stride). */
  cadence: number;
  /** A sprain: an uneven step. */
  limp: boolean;
}

export function bodyMotion(v: Survivor, frostbite: number): BodyMotion {
  return {
    shiver: v.core < 95 ? 0.55 : v.core < 96 ? 0.28 : 0,
    sway: v.fatigue > 80 ? 0.7 : 0,
    cadence: (v.fatigue > 80 ? 0.75 : 1) * (frostbite > 0 ? 0.85 : 1) * (v.sprainMin > 0 ? 0.85 : 1),
    limp: v.sprainMin > 0,
  };
}

/** With a limp the walk clock hurries through the bad leg's step (frame 1) and lingers on the good one (frame 3). */
export function limpRate(frame: number): number {
  return frame === 1 ? 1.7 : frame === 3 ? 0.6 : 1;
}
