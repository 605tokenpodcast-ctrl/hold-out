/**
 * #48: the long dark. As the season turns the nights grow from thirteen hours to eighteen, and
 * the extra hours wear on you, settled once a night at midnight. A fire in the evening, something
 * to do with your hands (harmonica, cards, the journal) and a full day's work each take the edge
 * off. Deterministic: no dice, only the day and what you did.
 */
import { hash2 } from './rng';
import { daylightHours } from './climate';
import * as B from './balance';

/** Hours of night beyond the season's first nights (0 in early fall, 5 by deep winter). */
export function longNightHours(day: number): number {
  return Math.max(0, 24 - daylightHours(day) - B.LONG_NIGHT_FROM);
}

export interface NightOffsets {
  /** A fire burned by you for a while in the evening. */
  fire: boolean;
  /** Harmonica, cards or the journal that day. */
  company: boolean;
  /** A full day's work (walking counts; resting, waiting and sleep don't). */
  busy: boolean;
}

/** What's left of the long night's bite after the comforts: 1 = all of it. */
export function nightShare(o: NightOffsets): number {
  return (o.fire ? B.LONG_NIGHT_FIRE : 1) * (o.company ? B.LONG_NIGHT_COMPANY : 1) * (o.busy ? B.LONG_NIGHT_BUSY : 1);
}

/** Morale the night that ended on `day` costs (a positive number). */
export function longNightDrain(day: number, o: NightOffsets): number {
  return B.LONG_NIGHT_MORALE * longNightHours(day) * nightShare(o);
}

const LINES_FIRE = [
  'The night goes on and on. You keep the fire company.',
  'You feed the fire and watch it, a long time, with nothing else to watch.',
  'The fire is the only thing awake out here with you.',
];
const LINES_DARK = [
  'Hours of dark, and more to come. You lie there waiting for grey light.',
  'The dark comes at supper and stays past breakfast.',
  'The night is so long you lose track of it. You wake, and it is still night.',
];

/**
 * A line for the log when the long night really bit, or null: on the first night it bites, then
 * now and then (picked by the seed and day, never the dice). No numbers in it (#84).
 */
export function longNightLine(seed: number, day: number, o: NightOffsets): string | null {
  const hours = longNightHours(day);
  if (hours < 1 || nightShare(o) < 0.3) return null;
  const first = longNightHours(day - 1) < 1;
  const h = hash2(seed ^ 0x6e17, day);
  if (!first && (hours < 2 || h % 4 !== 0)) return null;
  const lines = o.fire ? LINES_FIRE : LINES_DARK;
  return lines[(h >>> 8) % lines.length];
}
