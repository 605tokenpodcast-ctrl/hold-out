import { Rng, hash2, clamp, lerp } from './rng';
import { wildEventOn } from './wild-days';
import { seasonLead, skyKey, winterBlocks, winterMark, type Sky, type WinterMark } from './winter-days';
import * as B from './balance';
export { seasonLead, type Sky, type WinterMark };

export type Weather = 'clear' | 'overcast' | 'rain' | 'wind' | 'snow' | 'blizzard';
export type Phase = 'Late fall' | 'First freeze' | 'Freeze-up' | 'Deep winter';

export const MIN_PER_DAY = 1440;

/** Day number (1-based) for an absolute game minute. */
export function dayOf(minute: number): number {
  return Math.floor(minute / MIN_PER_DAY) + 1;
}
export function hourOf(minute: number): number {
  return (minute % MIN_PER_DAY) / 60;
}

export function phaseOf(day: number): Phase {
  if (day <= 10) return 'Late fall';
  if (day <= 20) return 'First freeze';
  if (day <= 30) return 'Freeze-up';
  return 'Deep winter';
}

// Piecewise daily high temperature (°F) keyed by day.
const HIGHS: [number, number][] = [
  [1, 50], [10, 38], [20, 30], [30, 12], [40, -6], [60, -14],
];

export function baseHigh(day: number): number {
  for (let i = 0; i < HIGHS.length - 1; i++) {
    const [d0, t0] = HIGHS[i], [d1, t1] = HIGHS[i + 1];
    if (day <= d1) return lerp(t0, t1, clamp((day - d0) / (d1 - d0), 0, 1));
  }
  return HIGHS[HIGHS.length - 1][1];
}

/** The shortest day of the run. The days draw in till then, and after it they grow, slowly at first (owner, Dec 25). */
export const MIDWINTER = 35;
export function daylightHours(day: number): number {
  if (day <= MIDWINTER) return lerp(11, 6, clamp((day - 1) / (MIDWINTER - 1), 0, 1));
  const x = day - MIDWINTER;
  return Math.min(B.LIGHT_MOST, 6 + x * (B.LIGHT_BACK + x * B.LIGHT_FASTER));
}
/** How far the sun has sunk toward its winter low: 0 on the first day, 1 at midwinter, and up again as the days grow. The noon sun and the shadows of both games go by it. */
export function sunSunk(day: number): number { return clamp((11 - daylightHours(day)) / 5, 0, 1); }

export function sunTimes(day: number): { rise: number; set: number } {
  const d = daylightHours(day);
  return { rise: 12.5 - d / 2, set: 12.5 + d / 2 };
}

const WEATHER_WEIGHTS: Record<Phase, Record<Weather, number>> = {
  'Late fall': { clear: 30, overcast: 30, rain: 25, wind: 15, snow: 0, blizzard: 0 },
  'First freeze': { clear: 25, overcast: 30, rain: 10, wind: 15, snow: 20, blizzard: 0 },
  'Freeze-up': { clear: 25, overcast: 25, rain: 0, wind: 15, snow: 27, blizzard: 8 },
  'Deep winter': { clear: 25, overcast: 20, rain: 0, wind: 15, snow: 25, blizzard: 15 },
};

export interface DayClimate {
  day: number;
  phase: Phase;
  weather: Weather;
  high: number;
  low: number;
  /** Deep winter's own weather (owner, Dec 25): a cold spell or the thaw, or the day either side of one. */
  mark?: WinterMark;
}

/** The climate of a day depends only on the challenge seed (and, #117, its kind of season), so every player gets the same storms. */
const climateCache = new Map<string, DayClimate>();
/** The last answer for each of a few days in a row: every game minute asks many times over for today and the days either side. */
const lately: { seed: number; day: number; sky: string; c: DayClimate }[] = [];
/** The weather for a day. Called every game minute, so it's cached (it never changes for a seed and day). */
export function dayClimate(seed: number, day: number, sky: Sky = false): DayClimate {
  const k = skyKey(sky), last = lately[day & 7];
  if (last && last.day === day && last.seed === seed && last.sky === k) return last.c;
  const key = seed + ':' + day + k;
  let c = climateCache.get(key);
  if (!c) {
    if (climateCache.size > 5000) climateCache.clear();
    c = computeClimate(seed, day, k as Sky);
    climateCache.set(key, c);
  }
  lately[day & 7] = { seed, day, sky: k, c };
  return c;
}

/** Snow in the air: it buries a crust, and packed paths. */
const snows = (w: Weather) => w === 'snow' || w === 'blizzard';

function computeClimate(seed: number, day: number, sky: Sky): DayClimate {
  const wild = skyKey(sky).includes('w'), season = day + seasonLead(sky);
  const rng = new Rng(hash2(seed ^ 0x5eed, day));
  // A hard winter: the weather and the cold of HARD_LEAD days later (the dice stay the day's own).
  const phase = phaseOf(season);
  let weather = rng.weighted(WEATHER_WEIGHTS[phase]);
  const swing = rng.range(-6, 6);
  let high = baseHigh(season) + swing;
  // #117 wild: the long storm (a blizzard, in season or not) and the cold snap (clear, still, bitter).
  const ev = wild ? wildEventOn(seed, day) : null;
  if (ev?.kind === 'storm') weather = 'blizzard';
  if (ev?.kind === 'snap') { weather = 'clear'; high -= B.WILD_SNAP; }
  // Deep winter (owner, Dec 25): the cold spells come clear and still, the thaw on a warm wind.
  const mark = winterMark(seed, day, sky), thaw = winterBlocks(seed, sky)[1];
  if (mark === 'eve' || mark === 'cold' || mark === 'warming' || mark === 'set') weather = 'clear';
  if (mark === 'breaks') weather = 'overcast';
  if (mark === 'thaw') weather = day === thaw.start ? 'wind' : 'overcast';
  // The snow holds off a few days after the thaw, so its crust is worth something.
  if (snows(weather) && day >= thaw.start + thaw.days && day < thaw.start + thaw.days + B.CRUST_DAYS) weather = weather === 'snow' ? 'overcast' : 'wind';
  high += mark ? B.WINTER_MARK_HIGH[mark] : 0;
  if (weather === 'clear') high += 3;
  if (weather === 'blizzard') high -= 8;
  if (weather === 'snow') high -= 3;
  let nightDrop = weather === 'clear' ? 20 : weather === 'overcast' || weather === 'snow' ? 11 : 15;
  if (mark === 'thaw') { high = B.THAW_HIGH + swing / 4; nightDrop = B.THAW_NIGHT; }
  return { day, phase, weather, high: Math.round(high), low: Math.round(high - nightDrop), ...(mark && { mark }) };
}

const crusts = new Map<string, { from: number; to: number }>();
/** The last winter asked about: a walk asks for every step. */
let lastCrust: { seed: number; sky: string; c: { from: number; to: number } } | null = null;
/**
 * The days the snow carries you: from the day after the thaw, when the cold comes back and the wet snow sets, to
 * the next snowfall, which buries it (`to` is that day). No save holds it: like the weather, it is the seed's.
 */
export function crustDays(seed: number, sky: Sky = false): { from: number; to: number } {
  const kind = skyKey(sky);
  if (lastCrust && lastCrust.seed === seed && lastCrust.sky === kind) return lastCrust.c;
  const key = seed + ':' + kind;
  let c = crusts.get(key);
  if (!c) {
    const thaw = winterBlocks(seed, sky)[1], from = thaw.start + thaw.days;
    let to = from + B.CRUST_DAYS;
    while (!snows(dayClimate(seed, to, sky).weather)) to++;
    if (crusts.size > 200) crusts.clear();
    crusts.set(key, c = { from, to });
  }
  lastCrust = { seed, sky: kind, c };
  return c;
}
/** Does the snow carry you today? */
export function crustOn(seed: number, day: number, sky: Sky = false): boolean {
  const { from, to } = crustDays(seed, sky);
  return day >= from && day < to;
}

/** What deep winter is doing today, in both games' words and looks: a cold spell, the thaw, or the crust it left. Never what's coming. */
export type WinterNow = 'cold' | 'thaw' | 'crust';
export function winterNow(seed: number, day: number, sky: Sky = false): WinterNow | undefined {
  const { mark } = dayClimate(seed, day, sky);
  return mark === 'cold' || mark === 'thaw' ? mark : crustOn(seed, day, sky) ? 'crust' : undefined;
}

/** Air temperature at a minute: low near dawn, high at 3 PM. Evenings cool toward the next day's low, so there's no jump at midnight. */
export function airTemp(seed: number, minute: number, sky: Sky = false): number {
  const day = dayOf(minute);
  const h = hourOf(minute);
  const c = dayClimate(seed, day, sky);
  // Cosine from 5 AM (low) to 3 PM (high), then down to the next 5 AM low.
  if (h >= 5 && h <= 15) return c.low + (c.high - c.low) * (1 - Math.cos(((h - 5) / 10) * Math.PI)) / 2;
  const high = h > 15 ? c.high : dayClimate(seed, day - 1, sky).high;
  const low = h > 15 ? dayClimate(seed, day + 1, sky).low : c.low;
  const hh = h < 5 ? h + 24 : h;
  return low + (high - low) * (1 + Math.cos(((hh - 15) / 14) * Math.PI)) / 2;
}

export function windChill(weather: Weather): number {
  switch (weather) {
    case 'wind': return -10;
    case 'blizzard': return -18;
    case 'snow': return -3;
    case 'rain': return -4;
    default: return 0;
  }
}

/** 0 = full daylight, 1 = darkest night. */
export function darkness(day: number, hour: number): number {
  const { rise, set } = sunTimes(day);
  const twilight = 0.75;
  if (hour >= rise + twilight && hour <= set - twilight) return 0;
  if (hour <= rise - twilight || hour >= set + twilight) return 1;
  if (hour < 12) return clamp((rise + twilight - hour) / (2 * twilight), 0, 1);
  return clamp((hour - (set - twilight)) / (2 * twilight), 0, 1);
}

/** The hour and a half either side of sunrise and sunset, when game moves (#55): huntOdds' "good light". */
export function goldenWindow(day: number, hour: number): boolean {
  const { rise, set } = sunTimes(day);
  return Math.abs(hour - rise) < 1.5 || Math.abs(hour - set) < 1.5;
}

/**
 * #55: how gold the light looks (0..1): it comes on over 20 minutes as the window opens 1.5 h
 * before sunset and holds to sunset, then hands over to the dusk glow by half an hour after.
 * Mirrored at dawn. Never outside goldenWindow; looks only.
 */
export function goldenLight(day: number, hour: number): number {
  const { rise, set } = sunTimes(day);
  const ease = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
  const evening = hour < set ? ease((hour - (set - 1.5)) / 0.33) : 1 - ease((hour - set) / 0.5);
  const morning = hour > rise ? ease(((rise + 1.5) - hour) / 0.33) : 1 - ease((rise - hour) / 0.5);
  return Math.max(0, hour >= 12 ? evening : morning);
}

export type IceState = 'open' | 'thin' | 'solid';
/** By season day: a run's day plus its season lead (Game.season), so a hard winter freezes early. */
export function iceState(day: number): IceState {
  if (day < 22) return 'open';
  if (day < 27) return 'thin';
  return 'solid';
}

/** Snow cover 0..1, drives map colour and walking speed. By season day, like iceState. */
export function snowCover(day: number): number {
  return clamp((day - 11) / 16, 0, 1);
}
