import { hash2, hashString } from './rng';
import { mix, wildEvents } from './wild-days';
import * as B from './balance';

/**
 * What kind of season a challenge has (#117): false or '' standard, true or 'w' wild (its shared long
 * storms and cold snap), 'h' a hard winter (twist: the season runs HARD_LEAD days early), 'wh' both.
 */
export type Sky = boolean | '' | 'w' | 'h' | 'wh';
export function skyKey(k: Sky): string { return k === true ? 'w' : k === false ? '' : k; }
/** How many days ahead of the calendar the season runs: HARD_LEAD in a hard winter, else 0. */
export function seasonLead(k: Sky | string): number { return typeof k === 'string' && k.includes('h') ? B.HARD_LEAD : 0; }

/**
 * Deep winter's own weather (owner, Dec 25): two cold spells with a thaw between them, every winter. A pure
 * function of the challenge seed and its kind of season, like the wild events, so everyone in a challenge
 * meets them on the same days. In days of the run.
 */
export interface WinterBlock { kind: 'cold' | 'thaw'; start: number; days: number }
/**
 * What such a day is: the day before a cold spell, a day of it, the day it breaks; the day before the thaw,
 * a day of it, and the day the cold comes back and the wet snow sets into a crust.
 */
export type WinterMark = 'eve' | 'cold' | 'breaks' | 'warming' | 'thaw' | 'set';

const SALT = hashString('deep winter');
const roll = (seed: number, i: number, k: number) => mix(hash2(hash2(seed, SALT ^ i), k));
const cache = new Map<string, WinterBlock[]>();

/** The winter's cold spells and its thaw, in day order. One thing at a time: in a wild challenge each waits till the shared events are over, with a day to spare on both sides. */
export function winterBlocks(seed: number, sky: Sky = false): readonly WinterBlock[] {
  const kind = skyKey(sky), key = seed + ':' + kind, known = cache.get(key);
  if (known) return known;
  const lead = seasonLead(kind), events = kind.includes('w') ? wildEvents(seed) : [], out: WinterBlock[] = [];
  B.DEEP_WINTER.forEach(([what, from, to, short, long, rest], i) => {
    const days = short + Math.floor(roll(seed, i, 1) * (long - short + 1)), last = out[out.length - 1];
    let start = from - lead + Math.floor(roll(seed, i, 0) * (to - from + 1));
    if (last) start = Math.max(start, last.start + last.days + rest);
    for (let e; (e = events.find((v) => v.start <= start + days && v.start + v.days >= start));) start = e.start + e.days + 1;
    out.push({ kind: what, start, days });
  });
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

/** What this day is in deep winter's own weather, if anything. */
export function winterMark(seed: number, day: number, sky: Sky = false): WinterMark | undefined {
  for (const b of winterBlocks(seed, sky)) {
    const at = day - b.start;
    if (at < -1 || at > b.days) continue;
    if (b.kind === 'cold') return at < 0 ? 'eve' : at < b.days ? 'cold' : 'breaks';
    return at < 0 ? 'warming' : at < b.days ? 'thaw' : 'set';
  }
  return undefined;
}
