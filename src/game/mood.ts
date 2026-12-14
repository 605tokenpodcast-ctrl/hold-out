/**
 * #96: the colour grade of the season, the hour and the weather, in the one camera ColorMatrix the
 * #84 cues already use. The night light map can only darken and tint; this does what it can't:
 * saturation, contrast and warm highlights. Late fall is rich and warm, deep winter thin and blue,
 * golden hour warm, dusk and dawn drained, a grey day flat, a blizzard nearly colourless.
 * #84's cold and low-spirits drain go on top. Phaser-free, so tests can check it.
 */
import { goldenLight, snowCover, type Weather } from '../sim/climate';

export interface Mood {
  /** Saturation: 1 untouched. */
  sat: number;
  /** Channel gains (white balance). */
  r: number; g: number; b: number;
  /** Contrast round mid-grey: 1 untouched. */
  con: number;
  /** Added to every channel (0..1 scale). */
  lift: number;
}

export const NO_MOOD: Mood = { sat: 1, r: 1, g: 1, b: 1, con: 1, lift: 0 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const q = (v: number, step = 0.01) => Math.round(v / step) * step;

/** The look of a moment: `dark` is the sky's darkness 0..1 (climate.darkness). */
export function moodOf(day: number, hour: number, weather: Weather, dark: number): Mood {
  // Season: rich, warm late fall (snow 0) to a thin, blue deep winter (snow 1).
  const w = snowCover(day);
  let sat = lerp(1.08, 0.86, w), r = lerp(1.02, 0.96, w), g = 1, b = lerp(0.97, 1.05, w), con = lerp(1.02, 1.05, w), lift = 0;
  // Golden hour: warm highlights and a little more colour (muted under cloud).
  const cloud = weather === 'clear' || weather === 'wind' ? 0 : weather === 'blizzard' ? 1 : 0.7;
  const gold = goldenLight(day, hour) * (1 - cloud * 0.8);
  sat += 0.06 * gold; r += 0.06 * gold; g += 0.015 * gold; b -= 0.06 * gold;
  // Twilight drains the colour; full night is colder still (the light map does the darkening).
  const twi = Math.max(0, Math.sin(Math.min(1, dark) * Math.PI)) * (1 - gold);
  sat -= 0.12 * twi + 0.14 * dark;
  b += 0.03 * dark; r -= 0.02 * dark;
  // Weather: grey days are flat, snow softer, a blizzard almost colourless and washed out.
  if (weather === 'overcast') { sat -= 0.1; con -= 0.05; }
  else if (weather === 'rain') { sat -= 0.08; con -= 0.06; b += 0.01; }
  else if (weather === 'snow') { sat -= 0.12; con -= 0.06; lift += 0.015; }
  else if (weather === 'blizzard') { sat -= 0.32; con -= 0.14; lift += 0.04; b += 0.02; }
  return { sat: q(sat), r: q(r), g: q(g), b: q(b), con: q(con), lift: q(lift, 0.005) };
}

/** Is this mood the plain look (no pass needed for it)? */
export function plainMood(m: Mood): boolean {
  return m.sat === 1 && m.r === 1 && m.g === 1 && m.b === 1 && m.con === 1 && m.lift === 0;
}

/**
 * The 4x5 colour matrix (Phaser ColorMatrix order, offsets 0..1) for a mood with #84's cue drain on
 * top: `desat` 0..1 takes the colour out, `gloom` 0..1 pulls the warm channels down toward a dim grey.
 */
export function moodMatrix(m: Mood, desat = 0, gloom = 0): number[] {
  const s = m.sat * (1 - 0.75 * desat);
  const lr = 0.299, lg = 0.587, lb = 0.114;
  const sat = [
    lr + (1 - lr) * s, lg - lg * s, lb - lb * s,
    lr - lr * s, lg + (1 - lg) * s, lb - lb * s,
    lr - lr * s, lg - lg * s, lb + (1 - lb) * s,
  ];
  const gain = [m.r * (1 - 0.14 * gloom), m.g * (1 - 0.07 * gloom), m.b * (1 + 0.03 * gloom)];
  const con = m.con * (1 - 0.16 * gloom), off = 0.5 * (1 - con) - 0.03 * gloom + m.lift;
  const out: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) out.push(sat[r * 3 + c] * gain[r] * con);
    out.push(0, off);
  }
  out.push(0, 0, 0, 1, 0);
  return out;
}
