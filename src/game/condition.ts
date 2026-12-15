/**
 * #84: how you feel, as cues instead of numbers. The HUD has no bars, so the screen and the sound
 * carry your condition: frost creeping in from the edges as you chill (pulsing once you're
 * hypothermic), colour draining out with the cold and with low spirits, the world swimming when
 * you're weak from hunger, slow blinks when you're spent, a warm washed-out haze when you're
 * parched, and near a medic pull, tunnel vision, a heartbeat and a ringing in the ears.
 *
 * Every strength is 0..1, in 0.05 steps (so the screen only redraws when one moves a step), 0 at a
 * healthy day 1, and grows steadily as its need worsens. Phaser-free and pure, so tests can check
 * it with plain numbers. Looks and sound only: it reads the sim and never writes it.
 */
import { WEIGHT_PULL, DESPAIR_PULL_MIN, SNOW_BLIND_MIN, GLARE_WARN, GLARE_BLIND } from '../sim/balance';
import type { Game } from '../sim/game';

/** What the cues read: plain numbers, so tests don't need a Game. */
export interface Body {
  /** Core temperature, °F. */
  core: number;
  /** How cold it feels where you stand (awake), °F. */
  feels: number;
  /** 0..100. */
  hydration: number;
  /** 0..100. */
  morale: number;
  /** 0..100. */
  fatigue: number;
  /** Share of your starting weight lost (0..1). */
  lost: number;
  /** The sim's work slowdown from wasting away (1 = none). */
  slow: number;
  /** Minutes at rock bottom (morale ~0), towards the psych pull. */
  despair: number;
  /** Minutes since a cut (-1 none); past a day it's infected. */
  cut: number;
  /** #81: minutes of snow blindness left (0 none), and today's glare so far. */
  blind?: number;
  glare?: number;
}

export interface Cues {
  /** Frost crystals creeping in from the screen's edges: the cold you feel, and your body heat. */
  frost: number;
  /** The frost edge pulses slowly: you're hypothermic. */
  pulse: number;
  /** Colour draining out (cold, low spirits). */
  desat: number;
  /** The colour drifting to a cold grey-blue (low spirits). */
  gloom: number;
  /** The world swims and the edges darken: weak from hunger. */
  sway: number;
  /** A low thrum under everything: very weak. */
  thrum: number;
  /** Slow blinks, the screen dimming for a moment: exhausted. */
  blink: number;
  /** A warm, washed-out haze with bright edges: dehydrated. */
  haze: number;
  /** Vision closing in: near a medic pull. */
  tunnel: number;
  /** A heartbeat you can hear: near a medic pull. */
  heartbeat: number;
  /** A faint high ringing: very near a pull. */
  ringing: number;
  /** #81: a white glare, blurred and blown out: aching eyes, then snow blindness. */
  glare: number;
}

export const NO_CUES: Cues = { frost: 0, pulse: 0, desat: 0, gloom: 0, sway: 0, thrum: 0, blink: 0, haze: 0, tunnel: 0, heartbeat: 0, ringing: 0, glare: 0 };

const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0.05 steps. */
const step = (x: number) => Math.round(clamp(x) * 20) / 20;

/** How close you are to being pulled (0..1): hypothermia, weight, thirst, despair or an infected cut. */
export function critical(b: Body): number {
  return clamp(Math.max(
    (94 - b.core) / 4, // the medics pull at 92 °F held for hours; under 86 the rescue team comes
    (b.lost - (WEIGHT_PULL - 0.06)) / 0.06,
    (8 - b.hydration) / 8,
    (b.despair - 120) / (DESPAIR_PULL_MIN - 120),
    b.cut > 2 * 1440 ? (b.cut - 2 * 1440) / (2 * 1440) : 0, // an infected cut spreads at 4 days
  ));
}

export function conditionCues(b: Body): Cues {
  const coreCold = clamp((97.5 - b.core) / 5.5);
  const feltCold = clamp((20 - b.feels) / 45);
  const gloom = clamp((45 - b.morale) / 40);
  const crit = critical(b);
  return {
    frost: step(Math.max(coreCold, 0.6 * feltCold)),
    pulse: step((95 - b.core) / 3),
    desat: step(Math.max(0.6 * coreCold, 0.8 * gloom)),
    gloom: step(gloom),
    sway: step((b.slow - 1.04) / 0.3),
    thrum: step((b.slow - 1.2) / 0.2),
    blink: step((b.fatigue - 80) / 15),
    // #116: the haze comes with the first word of thirst (under 40), never after it.
    haze: b.hydration < 40 ? Math.max(0.05, step((40 - b.hydration) / 32)) : 0,
    tunnel: step(crit),
    heartbeat: step(crit),
    ringing: step((crit - 0.3) / 0.7),
    // #81: aching eyes past the warning, then full snow blindness fading as it heals.
    glare: (b.blind ?? 0) > 0 ? step(0.5 + 0.5 * (b.blind ?? 0) / SNOW_BLIND_MIN) : step(((b.glare ?? 0) - GLARE_WARN) / (GLARE_BLIND - GLARE_WARN) * 0.35),
  };
}

/** Reads a running game. */
export function bodyOf(g: Game): Body {
  const v = g.s.survivor;
  return {
    core: v.core, feels: g.feelsLike().temp, hydration: v.hydration, morale: v.morale, fatigue: v.fatigue,
    lost: g.lostPct(), slow: g.hungerSlow(), despair: g.s.despairMin, cut: v.cut, blind: g.s.snowBlindMin ?? 0, glare: g.s.glare ?? 0,
  };
}

/** A key that changes only when a cue moves a step (for redraw caches). */
export const cueKey = (c: Cues) => Object.values(c).map((x) => Math.round(x * 20)).join('.');

/**
 * The world swimming (sway): a slow, uneven drift in screen pixels, from real time (ms). Two
 * slow waves that don't line up, so it never settles into a rhythm.
 */
export function swayAt(ms: number, sway: number): { x: number; y: number } {
  if (sway <= 0) return { x: 0, y: 0 };
  const a = 9 * sway;
  return { x: a * (Math.sin(ms / 1300) * 0.7 + Math.sin(ms / 530 + 1.3) * 0.3), y: a * 0.6 * Math.sin(ms / 1710 + 0.6) };
}

/** Real ms until the next blink: about every 9 s at the start of exhaustion, every 3 s when spent. */
export function blinkGap(blink: number, u: number): number {
  return (9000 - 6000 * clamp(blink)) * (0.7 + 0.6 * u);
}
/** How long a blink holds dark (ms), and how dark. */
export function blinkShape(blink: number): { ms: number; dark: number } {
  return { ms: 150 + 130 * clamp(blink), dark: 0.55 + 0.4 * clamp(blink) };
}

/** Seconds between heartbeats: a slow thud at first, racing near the end. */
export const heartGap = (h: number) => 1.15 - 0.5 * clamp(h);

/** #84: the colour grade (see grade.ts): the 5x4 matrix for these cues (rows R, G, B, A; the fifth column is an offset in 0..1). */
export function gradeMatrix(desat: number, gloom: number): number[] {
  // Saturation: 1 untouched .. 0.25 nearly grey.
  const s = 1 - 0.75 * desat;
  const lr = 0.299, lg = 0.587, lb = 0.114;
  const sat = [
    lr + (1 - lr) * s, lg - lg * s, lb - lb * s,
    lr - lr * s, lg + (1 - lg) * s, lb - lb * s,
    lr - lr * s, lg - lg * s, lb + (1 - lb) * s,
  ];
  // Low spirits: warm channels pulled down, blue held, contrast eased toward a dim grey.
  const tint = [1 - 0.14 * gloom, 1 - 0.07 * gloom, 1 + 0.03 * gloom];
  const con = 1 - 0.16 * gloom, off = 0.5 * (1 - con) - 0.03 * gloom;
  const m: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) m.push(sat[r * 3 + c] * tint[r] * con);
    m.push(0, off);
  }
  m.push(0, 0, 0, 1, 0);
  return m;
}
