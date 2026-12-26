/**
 * The numbers behind the procedural sound (#50), kept pure so tests can check them without an
 * AudioContext: how loud each weather bed is where you stand, and what each kind of ground sounds
 * like underfoot.
 */
import type { Weather } from '../sim/climate';
import { Tile } from '../sim/world';
import { heartGap, type Cues } from '../game/condition';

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
  /** #84: a sharp breath in through the teeth, working while hurt. */
  wince: [number, number] | null;
}
export interface BodyState { core: number; fatigue: number; stomach: number; illnessMin: number; sprainMin: number }

export function bodyMix(v: BodyState, moving: boolean, working: boolean, hurt = false): BodyMix {
  const spent = v.fatigue > 80, hard = working && v.fatigue > 50;
  const breath = spent ? (moving || working ? 0.075 : 0.05) : hard ? 0.05 : moving && v.fatigue > 65 ? 0.04 : 0;
  return {
    breath, breathEvery: moving || working ? 1.7 : 2.6,
    chatter: v.core < 95 ? [6, 15] : v.core < 96 ? [10, 30] : null,
    growl: v.stomach < 50 ? [130, 260] : null,
    cough: v.illnessMin > 0 ? [25, 60] : null,
    limp: v.sprainMin > 0,
    wince: working && hurt ? [5, 12] : null,
  };
}
/** The bad foot with a sprain lands this much softer. */
export const LIMP_SOFT = 0.5;

export type Surface = 'grass' | 'forest' | 'sand' | 'rock' | 'bog' | 'snow' | 'squeak' | 'slush' | 'crust' | 'ice' | 'thinice' | 'thindeep' | 'wade' | 'shoes';

/**
 * #84: snow underfoot by how cold the air is: it squeaks when it's well below freezing, crunches
 * in between, and slushes near the thaw.
 */
export const SQUEAK_BELOW = 10;
export const SLUSH_ABOVE = 30;
export function snowStep(airF: number): Surface {
  return airF < SQUEAK_BELOW ? 'squeak' : airF > SLUSH_ABOVE ? 'slush' : 'snow';
}

/**
 * What a foot lands on: snow over everything once it lies deep enough, ice out on the frozen lake. `crust`: the snow carries you
 * (Game.crust). `deep`: how far you wade in the deep snow of late winter, 0 to 1 (wadeDepth in ../game/far-look.ts).
 */
export function surfaceAt(tile: number, snow: number, ice: 'open' | 'thin' | 'solid', airF = 20, crust = false, deep = 0): Surface {
  if (tile === Tile.Water || tile === Tile.Deep || tile === Tile.Creek) {
    if (ice === 'open') return 'bog';
    // #79: thin ice sounds hollow, and hollower still over deep water.
    if (ice === 'thin') return tile === Tile.Deep ? 'thindeep' : 'thinice';
    return snow > 0.5 ? crust ? 'crust' : snowStep(airF) : 'ice';
  }
  if (snow > 0.35 && deep > 0 && !crust && airF <= SLUSH_ABOVE) return deep > 0.5 ? 'wade' : 'shoes';
  if (snow > 0.35) return crust ? 'crust' : snowStep(airF);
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
  squeak: { kind: 'noise', hz: 1500, sweep: 2500, q: 12, gain: 0.08, ms: 120, grains: 2 }, // #84 hard cold: a resonant squeal rising
  slush: { kind: 'noise', hz: 950, sweep: 280, q: 1.3, gain: 0.07, ms: 160, grains: 2 }, // #84 near the thaw: wet and heavy
  crust: { kind: 'noise', hz: 3000, sweep: 1300, q: 2.2, gain: 0.1, ms: 130, grains: 6 }, // the thaw's crust: it breaks under every step like thin glass
  wade: { kind: 'noise', hz: 1100, sweep: 420, q: 0.7, gain: 0.085, ms: 340, grains: 3 }, // to the thighs: a long soft shove, no crunch in it
  shoes: { kind: 'noise', hz: 1900, sweep: 1000, q: 0.9, gain: 0.07, ms: 170, grains: 3 }, // snowshoes: the web pats down and sinks a little
  ice: { kind: 'thump', hz: 140, sweep: 70, q: 1, gain: 0.1, ms: 110, grains: 1 }, // a dull knock
  thinice: { kind: 'thump', hz: 330, sweep: 190, q: 6, gain: 0.09, ms: 95, grains: 3, zing: 0.25 }, // hollow, with tinkling cracks
  thindeep: { kind: 'thump', hz: 250, sweep: 120, q: 9, gain: 0.1, ms: 160, grains: 3, zing: 0.5 }, // hollower still, zings that run off
};

/** The toboggan coming along behind you, once a step: boards hissing over snow, and lower and louder with meat on them. */
export const SLIDE: Record<'empty' | 'loaded', { hz: number; sweep: number; q: number; gain: number; ms: number }> = {
  empty: { hz: 2600, sweep: 1900, q: 0.8, gain: 0.018, ms: 420 },
  loaded: { hz: 1300, sweep: 850, q: 0.8, gain: 0.034, ms: 520 },
};

/** Where to put a sound that comes from further off than you could hear it: on its own side of you, `within` tiles away. */
export function towards(me: { x: number; y: number }, at: { x: number; y: number }, within: number): { x: number; y: number } {
  const dx = at.x - me.x, dy = at.y - me.y, k = Math.min(1, within / (Math.hypot(dx, dy) || 1));
  return { x: me.x + dx * k, y: me.y + dy * k };
}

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

/** #84: snow melting into a burning fire hisses louder the colder it is (0..1). */
export function meltHiss(snow: number, airF: number): number {
  return snow > 0.3 ? Math.max(0, Math.min(1, (25 - airF) / 45)) : 0;
}

export function fireMix(fuel: number, coals: number, dist: number, inside = false, melt = 0): FireMix {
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
      hiss: (last ? 0.014 : 0) + (inside ? 0 : 0.011 * melt) * fall,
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

/** Is this line of the log about wolves you'd hear? Not the morning the crust sets, which only says where they can walk. */
export const wolvesIn = (line: string): boolean => /wolves|wolf/i.test(line) && !/crust/.test(line);

// ---------- #83 levels ----------

/** Player sound settings: on/off and three volumes (0..1). Not game information. */
export interface SoundPrefs { on: boolean; master: number; amb: number; fx: number }

/** Phones play quieter by default (small speakers, often in public). */
export const defaultPrefs = (small: boolean): SoundPrefs => ({ on: true, master: small ? 0.55 : 0.7, amb: 1, fx: 1 });

/** Read the saved settings: the old plain 'on'/'off' still works; anything broken falls back to defaults. */
export function readPrefs(raw: string | null, small: boolean): SoundPrefs {
  const d = defaultPrefs(small);
  if (raw === 'off') return { ...d, on: false };
  if (!raw || raw === 'on') return d;
  try {
    const p = JSON.parse(raw) as Partial<SoundPrefs>;
    const v = (x: unknown, dflt: number) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.min(1, x)) : dflt);
    return { on: p.on !== false, master: v(p.master, d.master), amb: v(p.amb, d.amb), fx: v(p.fx, d.fx) };
  } catch { return d; }
}

// ---------- #81 shelter acoustics ----------

/** Inside, the world outside is heard through the walls: everything above this is cut (Hz). */
export const WALLS_HZ = 900;

/** How hard the wind buffets the walls in gusts (0..1): only in wind, harder on exposed sites. */
export function gustDepth(w: Weather, open: number): number {
  const base = w === 'blizzard' ? 0.7 : w === 'wind' ? 0.55 : w === 'snow' ? 0.15 : 0;
  return base * (0.4 + 0.6 * Math.max(0, Math.min(1, open)));
}

/** Real seconds between roof groans under snow load: from 40% wear, more often as it climbs; none below. */
export function roofGroanEvery(wear: number): [number, number] | null {
  if (wear < 40) return null;
  const k = Math.min(1, (wear - 40) / 50); // 40% -> 0, 90% -> 1
  return [60 - 45 * k, 90 - 65 * k];
}

/**
 * Real seconds between drips heard inside, or null for none. #98: `drips` is room-look's
 * dripping(), the same rule the drops you see follow; the damp only sets how often.
 */
export function dripInsideEvery(damp: number, drips: boolean): [number, number] | null {
  if (!drips || damp < 0.5) return null;
  const k = Math.min(1, (damp - 0.5) / 0.5);
  return [6 - 4 * k, 12 - 7 * k];
}

// ---------- #82 a smelly camp gets visitors ----------

/**
 * How often something heavy is heard moving round a smelly camp at night (calls per real minute):
 * from the same smell that draws the bear (fresh food plus half a kill within 10 tiles), only
 * while bears are about (before day 26), and never with a cache in reach or after the harmonica.
 * More food, more often. A burning fire keeps it further off.
 */
export function prowlRate(smell: number, day: number, dark: number, guarded: boolean): number {
  if (guarded || day >= 26 || dark < 0.6 || smell < 500) return 0;
  return Math.min(2, (smell - 300) / 1000);
}

// ---------- #84 how you feel, out loud ----------

/** Squelching boots once you're wet through (0..1 of an extra wet grain on each step). */
export const squelch = (wetness: number) => Math.max(0, Math.min(1, (wetness - 40) / 50));

export interface CondMix {
  /** Seconds between heartbeats (0 = none heard), and how loud. */
  heartEvery: number; heartGain: number;
  /** A faint high ringing in the ears (gain of a quiet sine). */
  ring: number;
  /** A low thrum under everything when very weak. */
  thrum: number;
  /** A dry swallow now and then when parched: real seconds [min, max], or null. */
  dry: [number, number] | null;
  /** #116: badly parched: the swallow rasps, with a dry cough. */
  rasp: boolean;
  /** The wind louder and harsher to you when you're chilled (multipliers). */
  wind: number; windHz: number;
  /** Birds and the soundscape thin out as spirits fall: waits x this, loudness x level. */
  ambWait: number; ambLevel: number;
}

/** #116: thirst at this haze rasps (stage 2: under about 20). */
export const RASP_FROM = 0.6;
/** Real seconds between dry swallows (min, max), or null when you're not thirsty. */
export function dryGap(haze: number): [number, number] | null {
  if (haze <= 0) return null;
  const k = Math.min(1, haze);
  return [100 - 75 * k, 160 - 110 * k];
}

export function conditionMix(c: Cues): CondMix {
  const chill = Math.max(c.pulse, c.frost * 0.5);
  return {
    heartEvery: c.heartbeat > 0 ? heartGap(c.heartbeat) : 0, heartGain: 0.05 + 0.09 * c.heartbeat,
    ring: 0.0035 * c.ringing,
    thrum: 0.03 * c.thrum,
    // #116: a dry swallow from the first stage of thirst, rare at first, more often (and rasping) as it gets worse.
    dry: dryGap(c.haze),
    rasp: c.haze >= RASP_FROM,
    // #48: at rock bottom the wind drops back a little, so the quiet is something you notice.
    wind: (1 + 0.6 * chill) * (1 - 0.25 * Math.max(0, Math.min(1, (c.gloom - 0.6) / 0.4))), windHz: 1 + 0.45 * chill,
    // Deep winter: shut in for days, it all draws off a little too.
    ambWait: 1 + 1.6 * Math.max(c.gloom, 0.5 * c.walls), ambLevel: 1 - 0.45 * Math.max(c.gloom, 0.5 * c.walls),
  };
}

// ---------- #48 low spirits at night ----------

/** Morale under this, at night and out in the open, and the dark starts to play tricks. */
export const UNEASE_FROM = 35;
/** Real seconds between them: never more often than once a minute. */
export const UNEASE_GAP: [number, number] = [60, 120];

/** Deep winter: with the walls this close (Cues.walls), your own shelter begins to play tricks too. */
export const WALLS_FROM = 0.25;

/** How strongly (0 = not at all .. 1 at rock bottom) the dark gets to you right now, or, inside, the walls. */
export function unease(morale: number, dark: number, inside: boolean, walls = 0): number {
  if (inside) return walls < WALLS_FROM ? 0 : walls;
  if (dark <= 0.5 || morale >= UNEASE_FROM) return 0;
  return Math.max(0.05, Math.min(1, (UNEASE_FROM - morale) / UNEASE_FROM));
}
/** Seconds to the next one (`u` 0..1 random): sooner the lower you are, never under a minute. */
export function uneaseGap(strength: number, u: number): number {
  const [lo, hi] = UNEASE_GAP;
  return lo + (hi - lo) * (1 - 0.5 * strength) * u;
}
/** How loud (under 0.15). */
export function uneaseLevel(strength: number): number {
  return 0.07 + 0.07 * Math.min(1, strength);
}
/** Which: a branch breaking far off, a twig snapping close by, or a murmur from nowhere. */
export function uneasePick(u: number): 'crack' | 'snap' | 'murmur' {
  return u < 0.45 ? 'crack' : u < 0.75 ? 'snap' : 'murmur';
}
/** And inside: the walls easing in the cold, or the murmur. */
export const wallsPick = (u: number): 'creak' | 'murmur' => (u < 0.6 ? 'creak' : 'murmur');
