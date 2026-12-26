/**
 * #71 shadows that move with the sun: where the sun is by hour and season, and the shadow that casts
 * (direction, length and strength). The sun is always to the south up here, so shadows point north
 * (up the screen): north-west in the morning, north at midday, north-east before sunset, long when
 * the sun is low and longest in deep winter, faint under cloud and gone at night. Kept free of Phaser
 * so tests can check it. Looks only.
 */
import { sunSunk, sunTimes, type Weather } from '../sim/climate';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;

/**
 * The sun's bearing (radians from due south; negative to the east in the morning, positive to the
 * west in the afternoon) and height above the horizon (radians), or null while it's down. The long
 * fall days rise further round to the east; the short winter sun barely clears the trees.
 */
export function sunPos(day: number, hour: number): { az: number; elev: number } | null {
  const { rise, set } = sunTimes(day);
  if (hour <= rise || hour >= set) return null;
  const f = (hour - rise) / (set - rise);
  const sunk = sunSunk(day);
  const azRise = (78 - 30 * sunk) * DEG; // ESE in the fall, SE at midwinter
  const top = (30 - 18 * sunk) * DEG; // the noon sun: 30° in the fall, 12° at midwinter, higher again after
  return { az: -azRise + 2 * azRise * f, elev: top * Math.sin(Math.PI * f) };
}

/** How strong shadows are under each sky: crisp in sun, faint under cloud, none in a blizzard. */
const SHADOW_A: Record<Weather, number> = { clear: 0.3, wind: 0.27, overcast: 0.07, rain: 0.05, snow: 0.05, blizzard: 0 };

export interface Cast {
  /** Rotation for a shadow lying from an object's foot (Phaser: clockwise from straight up). */
  rot: number;
  /** Length, as a share of the object's height. */
  len: number;
  /** Opacity. */
  alpha: number;
}

/**
 * The shadow the sun casts at an hour, in steps (so the layer only redraws as it moves): away from
 * the sun, as long as the sun is low (kept within reason on screen), faded in and out at sunrise and
 * sunset. Null when there's no shadow to draw.
 */
export function shadowCast(day: number, hour: number, weather: Weather): Cast | null {
  const sun = sunPos(day, hour);
  const a0 = SHADOW_A[weather];
  if (!sun || a0 <= 0) return null;
  const elev = Math.max(sun.elev, 2 * DEG);
  const len = clamp(0.32 / Math.tan(elev), 0.5, 1.7);
  const fade = clamp((sun.elev - 0.5 * DEG) / (4 * DEG), 0, 1);
  const alpha = a0 * fade;
  if (alpha < 0.01) return null;
  return { rot: Math.round(sun.az * 50) / 50, len: Math.round(len * 20) / 20, alpha: Math.round(alpha * 50) / 50 };
}

/** The colour shadows are filled with: a cold blue on snow, near black on bare ground. */
export function shadowTint(snow: number): number {
  const k = clamp(snow, 0, 1);
  const r = Math.round(16 + (40 - 16) * k), g = Math.round(18 + (58 - 18) * k), b = Math.round(22 + (104 - 22) * k);
  return (r << 16) | (g << 8) | b;
}

/** Fair-weather clouds drifting over: their shadows' strength on the ground (0 none). */
export function cloudShadows(weather: Weather, day: number): number {
  if (weather === 'wind') return 0.5;
  if (weather === 'clear') return day <= 20 ? 0.3 : 0.15;
  return 0;
}
