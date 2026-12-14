/**
 * The numbers behind the procedural sound (#50), kept pure so tests can check them without an
 * AudioContext: how loud each weather bed is where you stand, and what each kind of ground sounds
 * like underfoot.
 */
import type { Weather } from '../sim/climate';
import { Tile } from '../sim/world';

export interface Where {
  /** A run is being played (not the title or end screen). */
  playing: boolean;
  /** Within a shelter's ring (the sim's shelterHere). */
  sheltered: boolean;
  /** Looking at the inside of the shelter. */
  inside: boolean;
  /** 0..1 wind exposure where you stand (#47). */
  open: number;
}

/** Gain targets for the beds: wind (lowpassed brown noise), rain patter, snow hush. */
export interface Mix { wind: number; windHz: number; rain: number; hush: number }

export function weatherMix(w: Weather, at: Where): Mix {
  if (!at.playing) return { wind: 0.03, windHz: 380, rain: 0, hush: 0 };
  // The wind: harder out in the open, muffled by walls.
  const base = w === 'blizzard' ? 0.5 : w === 'wind' ? 0.32 : w === 'snow' ? 0.14 : w === 'rain' ? 0.12 : 0.06;
  const open = at.inside || at.sheltered ? 1 : 0.6 + 0.8 * at.open;
  const walls = at.inside ? 0.35 : at.sheltered ? 0.45 : 1;
  // Rain drums on a roof: louder under one than out in it.
  const rain = w !== 'rain' ? 0 : at.inside ? 0.16 : at.sheltered ? 0.13 : 0.1;
  // Falling snow is only a soft hush; a blizzard hisses on top of its wind.
  const hush = (w === 'snow' ? 0.02 : w === 'blizzard' ? 0.05 : 0) * (at.inside ? 0.4 : 1);
  return { wind: base * open * walls, windHz: w === 'blizzard' ? 900 : w === 'wind' ? 650 : 380, rain, hush };
}

/** #59: one weather bed fading into another (t = the second's share). */
export function blendMix(a: Mix, b: Mix, t: number): Mix {
  const l = (x: number, y: number) => x + (y - x) * t;
  return { wind: l(a.wind, b.wind), windHz: l(a.windHz, b.windHz), rain: l(a.rain, b.rain), hush: l(a.hush, b.hush) };
}

/** #59: after dusk the wind starts to rise ahead of a windy day (ahead = 0..1 of the way); it never drops ahead of a calm one. */
export function windAhead(now: Mix, next: Mix, ahead: number): Mix {
  if (ahead <= 0 || next.wind <= now.wind) return now;
  return { ...now, wind: now.wind + (next.wind - now.wind) * ahead, windHz: now.windHz + (next.windHz - now.windHz) * ahead };
}

/**
 * #74: your own body, close and quiet. Breathing when spent (louder walking or at hard work),
 * teeth chattering in the cold, a stomach growl when it's empty, a cough when ill, and an
 * uneven step with a sprain. Intervals are real seconds [min, max], or null for none. At good
 * condition: silence.
 */
export interface BodyMix {
  breath: number; breathEvery: number;
  chatter: [number, number] | null;
  growl: [number, number] | null;
  cough: [number, number] | null;
  limp: boolean;
}
export interface BodyState { core: number; fatigue: number; stomach: number; illnessMin: number; sprainMin: number }

export function bodyMix(v: BodyState, moving: boolean, working: boolean): BodyMix {
  const spent = v.fatigue > 80, hard = working && v.fatigue > 50;
  const breath = spent ? (moving || working ? 0.075 : 0.05) : hard ? 0.05 : moving && v.fatigue > 65 ? 0.04 : 0;
  return {
    breath, breathEvery: moving || working ? 1.7 : 2.6,
    chatter: v.core < 95 ? [6, 15] : v.core < 96 ? [10, 30] : null,
    growl: v.stomach < 50 ? [130, 260] : null,
    cough: v.illnessMin > 0 ? [25, 60] : null,
    limp: v.sprainMin > 0,
  };
}
/** The bad foot with a sprain lands this much softer. */
export const LIMP_SOFT = 0.5;

export type Surface = 'grass' | 'forest' | 'sand' | 'rock' | 'bog' | 'snow' | 'ice' | 'thinice' | 'thindeep';

/** What a foot lands on: snow over everything once it lies deep enough, ice out on the frozen lake. */
export function surfaceAt(tile: number, snow: number, ice: 'open' | 'thin' | 'solid'): Surface {
  if (tile === Tile.Water || tile === Tile.Deep || tile === Tile.Creek) {
    if (ice === 'open') return 'bog';
    // #79: thin ice sounds hollow, and hollower still over deep water.
    if (ice === 'thin') return tile === Tile.Deep ? 'thindeep' : 'thinice';
    return snow > 0.5 ? 'snow' : 'ice';
  }
  if (snow > 0.35) return 'snow';
  if (tile === Tile.Rock) return 'rock';
  if (tile === Tile.Sand) return 'sand';
  if (tile === Tile.Bog) return 'bog';
  if (tile === Tile.Forest) return 'forest';
  return 'grass';
}

/**
 * One footstep: a burst of noise through a band-pass filter (grains of it, for a crunch), or a
 * low thump for ice. Hz is the filter centre (or the thump's pitch), sweep where it slides to.
 */
export interface StepVoice {
  kind: 'noise' | 'thump'; hz: number; sweep: number; q: number; gain: number; ms: number; grains: number;
  /** #79: chance a step sends a zing out across the ice. */
  zing?: number;
}
export const STEP: Record<Surface, StepVoice> = {
  grass: { kind: 'noise', hz: 1400, sweep: 900, q: 0.8, gain: 0.05, ms: 70, grains: 1 },
  forest: { kind: 'noise', hz: 900, sweep: 600, q: 0.9, gain: 0.06, ms: 60, grains: 1 }, // needles and duff: soft
  sand: { kind: 'noise', hz: 3200, sweep: 2400, q: 1.2, gain: 0.05, ms: 55, grains: 2 }, // gritty
  rock: { kind: 'noise', hz: 2200, sweep: 1800, q: 3, gain: 0.08, ms: 28, grains: 1 }, // a hard tick
  bog: { kind: 'noise', hz: 700, sweep: 180, q: 2.5, gain: 0.07, ms: 140, grains: 1 }, // a squelch sliding down
  snow: { kind: 'noise', hz: 3800, sweep: 2600, q: 1.6, gain: 0.07, ms: 90, grains: 4 }, // crunch: several little grains
  ice: { kind: 'thump', hz: 140, sweep: 70, q: 1, gain: 0.1, ms: 110, grains: 1 }, // a dull knock
  thinice: { kind: 'thump', hz: 330, sweep: 190, q: 6, gain: 0.09, ms: 95, grains: 3, zing: 0.25 }, // hollow, with tinkling cracks
  thindeep: { kind: 'thump', hz: 250, sweep: 120, q: 9, gain: 0.1, ms: 160, grains: 3, zing: 0.5 }, // hollower still, zings that run off
};

/**
 * The campfire by ear (#75): a roar under fresh logs, crackle that thins as the fuel burns down,
 * sparse sharp pops and a hiss in the last minutes, faint ticks off cooling coals. It fades
 * smoothly with distance, so you can hear your camp from the woodline (about 8 tiles).
 */
export interface FireMix {
  /** Gain of the low roar bed. */
  roar: number;
  /** Mean ms between crackle bursts (0 = none). */
  popEvery: number;
  /** Scale on each pop's loudness. */
  popGain: number;
  /** True in the last minutes: short, bright pops. */
  sharp: boolean;
  /** Gain of the hiss bed (wet wood and cooling coals). */
  hiss: number;
}

export const FIRE_HEAR = 8; // tiles

/** 1 within a tile of the fire, easing to 0 at FIRE_HEAR tiles. */
export function fireFall(dist: number): number {
  if (dist <= 1) return 1;
  if (dist >= FIRE_HEAR) return 0;
  return Math.pow(1 - (dist - 1) / (FIRE_HEAR - 1), 1.6);
}

export function fireMix(fuel: number, coals: number, dist: number, inside = false): FireMix {
  const none: FireMix = { roar: 0, popEvery: 0, popGain: 0, sharp: false, hiss: 0 };
  const fall = fireFall(dist);
  if (fall <= 0) return none;
  const room = inside ? 1.25 : 1; // walls close round it
  if (fuel > 0) {
    const i = Math.min(1, fuel / 360);
    const last = fuel <= 30;
    return {
      roar: 0.07 * Math.pow(i, 1.5) * fall * room,
      popEvery: last ? 900 : Math.round(120 + 620 * (1 - i)),
      popGain: (last ? 0.85 : 0.45 + 0.55 * i) * fall * room,
      sharp: last,
      hiss: last ? 0.014 * fall * room : 0,
    };
  }
  if (coals > 0) {
    const f = Math.min(1, coals / 90);
    return { roar: 0, popEvery: 2400, popGain: 0.3 * f * fall * room, sharp: true, hiss: 0.012 * f * fall * room };
  }
  return none;
}

/**
 * #79: the frozen lake booms and pings as it thickens on cold, clear nights (below 0 °F). Only
 * once the ice is solid, and only after dark. Loudest standing out on the ice.
 */
export function iceBooms(ice: 'open' | 'thin' | 'solid', airF: number, dark: number, weather: Weather): boolean {
  return ice === 'solid' && airF < 0 && dark > 0.6 && (weather === 'clear' || weather === 'overcast');
}
