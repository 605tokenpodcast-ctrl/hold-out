/**
 * How the weather looks round you, Phaser-free so tests can check it. Looks only.
 */
import { dayClimate, sunTimes, type Sky, type Weather } from '../sim/climate';
import { hashXY } from './art/noise';

/**
 * #61: how far you can see in a blizzard or heavy snow, in tiles: a clear ring, then a fade over
 * `fade` tiles into white at `white` opacity. Out in the open the ring closes in.
 */
export function whiteoutRing(blizzard: boolean, open: number): { clear: number; fade: number; white: number } {
  const shut = 1 - 0.3 * Math.max(0, Math.min(1, open));
  return blizzard ? { clear: 4.4 * shut, fade: 4.5, white: 0.86 } : { clear: 7.5 * shut, fade: 9, white: 0.36 };
}


type RGB = [number, number, number];

/**
 * #59: the weather changes at midnight in the sim, but on screen it blends over 23:00-01:00:
 * `a` fades out as `b` comes in (t = b's share). The rest of the day a = b = today's weather.
 */
export interface WeatherBlend { a: Weather; b: Weather; t: number }
export function weatherBlend(seed: number, day: number, hour: number, wild: Sky = false): WeatherBlend {
  const today = dayClimate(seed, day, wild).weather;
  if (hour >= 23) return { a: today, b: dayClimate(seed, day + 1, wild).weather, t: ((hour - 23) / 2) };
  if (hour < 1 && day > 1) return { a: dayClimate(seed, day - 1, wild).weather, b: today, t: 0.5 + hour / 2 };
  return { a: today, b: today, t: 1 };
}

/**
 * #59: what tonight's sky says about tomorrow. Never words or numbers, and never wrong: each
 * sign belongs to one kind of weather coming. How plain the signs are varies night to night
 * (a hash of seed and day), and a sky you can't see through today hides most of them.
 */
export interface SkySigns {
  /** 0..1: how strongly the sky shows tomorrow right now. */
  k: number;
  /** The light leans toward this colour by tintA: a high grey-yellow veil, a low warm-grey dusk. */
  tint: RGB; tintA: number;
  /** The sunset glow: its strength (1 = an ordinary evening) and colour. */
  dusk: number; duskCol: RGB;
  /** The night colour leans toward this by nightA: crisp and blue before a clear day, dull grey before snow. */
  nightCol: RGB; nightA: number;
  /** 0..1 a halo round the sun (sundogs at sunset), then a ring round the moon: snow coming, or deep winter's one thaw. */
  halo: number;
  /** 0..1 cloud shadows racing over the ground: wind coming. */
  race: number;
  /** 0..1 of the way the wind's sound rises toward tomorrow's after dusk. */
  windAhead: number;
}

/** Night to night, how plain the signs are: now and then they're faint, as real ones are. */
export function signStrength(seed: number, day: number): number {
  const h = hashXY(day, 59, seed) / 4294967296;
  return h < 0.15 ? 0.3 : 0.6 + 0.4 * h;
}

/** How much of the sky you can see today: a blizzard hides nearly all of it. */
export const SKY_SEEN: Record<Weather, number> = { clear: 1, wind: 0.9, overcast: 0.55, rain: 0.5, snow: 0.45, blizzard: 0.25 };

/** How far into the evening the signs are: in from two hours before sunset, gone by midnight as the weather itself arrives. */
export function signRamp(day: number, hour: number): number {
  const { set } = sunTimes(day);
  const up = Math.max(0, Math.min(1, (hour - (set - 2)) / 1.5));
  const down = hour < 23 ? 1 : Math.max(0, 1 - (hour - 23));
  return up * down;
}

const NONE: Omit<SkySigns, 'k'> = { tint: [255, 255, 255], tintA: 0, dusk: 1, duskCol: [255, 168, 120], nightCol: [44, 56, 104], nightA: 0, halo: 0, race: 0, windAhead: 0 };

/** `wild`: the run's kind of season (Game.sky): a #117 wild challenge's long storms and cold snaps show the evening before like any weather. */
export function skySigns(seed: number, day: number, hour: number, wild: Sky = false): SkySigns {
  const { weather, mark } = dayClimate(seed, day, wild), k = signRamp(day, hour) * signStrength(seed, day) * SKY_SEEN[weather];
  if (k <= 0) return { k: 0, ...NONE };
  // Deep winter's own evenings (owner, Dec 25): hard, pale and dead still before a cold spell; before the thaw a soft veil and a ring round the moon.
  if (mark === 'eve') return { k, ...NONE, tint: [220, 232, 242], tintA: 0.24 * k, dusk: 1 - 0.3 * k, duskCol: [250, 218, 204], nightCol: [40, 62, 118], nightA: 0.4 * k };
  if (mark === 'warming') return { k, ...NONE, tint: [230, 224, 206], tintA: 0.22 * k, dusk: 1 - 0.3 * k, duskCol: [244, 200, 158], halo: k, windAhead: 0.45 * k };
  const next = dayClimate(seed, day + 1, wild).weather;
  switch (next) {
    case 'blizzard': return { k, tint: [226, 220, 186], tintA: 0.4 * k, dusk: 1 - 0.5 * k, duskCol: [240, 190, 140], nightCol: [58, 62, 78], nightA: 0.45 * k, halo: k, race: 0.35 * k, windAhead: 0.5 * k };
    case 'snow': return { k, tint: [232, 228, 202], tintA: 0.28 * k, dusk: 1 - 0.35 * k, duskCol: [244, 196, 150], nightCol: [60, 64, 80], nightA: 0.3 * k, halo: 0.7 * k, race: 0, windAhead: 0.15 * k };
    case 'wind': return { k, ...NONE, dusk: 1 + 0.2 * k, duskCol: [255, 150, 100], race: k, windAhead: 0.6 * k };
    case 'clear': return { k, ...NONE, dusk: 1 + 0.4 * k, duskCol: [255, 118, 90], nightCol: [28, 42, 120], nightA: 0.35 * k };
    case 'rain': return { k, ...NONE, tint: [204, 194, 182], tintA: 0.38 * k, dusk: 1 - 0.6 * k, duskCol: [220, 170, 140], race: 0.2 * k, windAhead: 0.15 * k };
    default: return { k, ...NONE, tint: [222, 226, 230], tintA: 0.15 * k, dusk: 1 - 0.3 * k };
  }
}
