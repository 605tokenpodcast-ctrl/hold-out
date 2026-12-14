/**
 * How a campfire looks for the fuel it has left (#54): a fire is read by eye, never by a number.
 * Fresh logs burn tall and wide with a thick column of smoke; a fire burning down shrinks and its
 * light pulls in; in its last minutes it licks low and the light wavers; coals dim as they cool.
 * Phaser-free so tests can check it. Render only: reads the sim, never writes it.
 */
import { COAL_MIN } from '../sim/balance';

/** 0: last minutes (<= 30 min), 1: burning down (<= 2 h), 2: burning (<= 6 h), 3: fresh logs. */
export type FireTier = 0 | 1 | 2 | 3;
export const FIRE_TIERS = 4;

export function fireTier(fuel: number): FireTier {
  return fuel > 360 ? 3 : fuel > 120 ? 2 : fuel > 30 ? 1 : 0;
}

/** Flame height (and light) for each tier, 1 = the old single look. */
export const FIRE_SIZE: Record<FireTier, number> = { 0: 0.45, 1: 0.7, 2: 1, 3: 1.25 };

/** Coals as 1..4 (4 = just fallen in, 1 = nearly cold), 0 when there are none. */
export function coalStep(coals: number | undefined): number {
  const c = coals ?? 0;
  return c <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((c / COAL_MIN) * 4)));
}

export interface FireLook {
  /** Light map circle radius (world px) and strength. */
  r: number; a: number;
  /** How unsteady the light is: 0 steady, 1 guttering. */
  flicker: number;
  /** Additive glow sprite: scale (in sprite units) and brightness. */
  glow: number; glowA: number;
  /** Smoke: ms between puffs (0 = none), size it grows to, opacity. */
  smokeEvery: number; smokeEnd: number; smokeA: number;
  /** Sparks: ms between sparks (0 = none). */
  sparkEvery: number;
}

export function fireLook(fuel: number, coals: number | undefined): FireLook {
  if (fuel > 0) {
    const t = fireTier(fuel), s = FIRE_SIZE[t];
    return {
      r: 40 + 56 * s, a: 0.55 + 0.32 * Math.min(1, s),
      flicker: t === 0 ? 1 : t === 1 ? 0.45 : 0.2,
      glow: 3.4 * s, glowA: 0.6 + 0.4 * Math.min(1, s),
      smokeEvery: [700, 420, 240, 150][t], smokeEnd: 0.45 + 0.35 * s, smokeA: 0.18 + 0.16 * s,
      sparkEvery: [1400, 800, 420, 260][t],
    };
  }
  const k = coalStep(coals);
  if (!k) return { r: 0, a: 0, flicker: 0, glow: 0, glowA: 0, smokeEvery: 0, smokeEnd: 0, smokeA: 0, sparkEvery: 0 };
  const f = k / 4;
  return {
    r: 12 + 16 * f, a: 0.2 + 0.32 * f, flicker: 0.3,
    glow: 0.7 + 0.8 * f, glowA: 0.45 + 0.55 * f,
    // A thin wisp off hot coals.
    smokeEvery: k >= 3 ? 1100 : 0, smokeEnd: 0.4, smokeA: 0.12,
    sparkEvery: 0,
  };
}

/** The part of the camp's look a fire adds: changes only when its tier or coal step does. */
export function fireKey(fuel: number, coals: number | undefined): string {
  return fuel > 0 ? `f${fireTier(fuel)}` : coalStep(coals) ? `c${coalStep(coals)}` : 'o';
}
