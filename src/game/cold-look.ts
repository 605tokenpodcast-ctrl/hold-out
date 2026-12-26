/**
 * #67 cold you can see: breath in the air, hoarfrost on the trees after a bitter clear night, and
 * sea smoke over the lake on cold dawns before it freezes. Looks only, from the sim's own weather
 * (airTemp, dayClimate): kept free of Phaser so tests can check the rules. Nothing here touches the
 * sim or its random numbers.
 */
import { dayClimate, iceState, seasonLead, sunTimes, type Sky } from '../sim/climate';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Breath shows below this air temperature (°F). */
export const BREATH_BELOW = 35;
export type Pace = 'rest' | 'walk' | 'work';

/** Seconds between breaths you can see, or null when it's too warm to see them. Faster when working hard. */
export function breathGap(air: number, pace: Pace): number | null {
  if (air >= BREATH_BELOW) return null;
  return pace === 'work' ? 0.9 : pace === 'walk' ? 1.3 : 2.1;
}

/** How a breath looks: thicker, bigger and slower to clear the colder it is. Size in world px. */
export function breathLook(air: number): { alpha: number; size: number; life: number } {
  const k = clamp((BREATH_BELOW - air) / 50, 0, 1); // 35 °F faint ... -15 °F and below thick
  return { alpha: 0.45 + 0.4 * k, size: 4.5 + 4.5 * k, life: 0.9 + 1 * k };
}

/**
 * Hoarfrost on the trees (0..1): it grows on still, clear nights colder than about 0 °F and is
 * there at dawn, then the sun takes it off by midday. Deeper cold, thicker frost.
 */
export function rimeAt(seed: number, day: number, hour: number, wild: Sky = false): number {
  const c = dayClimate(seed, day, wild), thick = (low: number) => clamp(-low / 15, 0.35, 1);
  // Deep winter's cold spells (owner, Dec 25): that sun has no warmth in it, so the frost stays till the cold breaks.
  if (c.mark === 'cold') return thick(c.low) * (dayClimate(seed, day - 1, wild).mark === 'cold' ? 1 : clamp(hour / 6, 0, 1));
  if (c.mark === 'breaks') return thick(dayClimate(seed, day - 1, wild).low) * clamp(1 - hour / RIME_GONE, 0, 1);
  if (c.weather !== 'clear' || c.low >= 0 || hour >= RIME_GONE) return 0;
  const strength = thick(c.low);
  const full = sunTimes(day).rise + 1;
  return hour <= full ? strength : (strength * (RIME_GONE - hour)) / (RIME_GONE - full);
}
/** The hour the last of the frost is gone, just past the winter sun's midday. */
export const RIME_GONE = 13;

/**
 * Sea smoke over open water (0..1): steam off the lake on a cold, calm dawn while the water is
 * still warmer than the air, so the late days before freeze-up. Gone once the sun is up a while,
 * blown away in a gale, and there's no open water to steam once the ice is in.
 */
export function seaSmoke(seed: number, day: number, hour: number, wild: Sky = false): number {
  if (iceState(day + seasonLead(wild)) !== 'open') return 0;
  const c = dayClimate(seed, day, wild);
  if (c.weather === 'wind' || c.weather === 'blizzard' || c.weather === 'rain') return 0;
  const cold = clamp((24 - c.low) / 10, 0, 1); // the colder the dawn, the thicker
  if (cold <= 0) return 0;
  const rise = sunTimes(day).rise, from = rise - 1, to = rise + 2.5;
  if (hour < from || hour >= to) return 0;
  return cold * Math.min(1, (hour - from) / 1) * Math.min(1, (to - hour) / 1.5);
}

/** The screen tint that frosts a tree: black (no change) up to a pale blue-grey at full rime. */
export function rimeTint(r: number): number {
  const k = clamp(r, 0, 1);
  return (Math.round(150 * k) << 16) | (Math.round(166 * k) << 8) | Math.round(186 * k);
}
