import { hash2, hashString } from './rng';
import * as B from './balance';

/**
 * #117 wild challenges: when the shared events fall. A pure function of the challenge seed (no state, no
 * dice), so every player in the challenge meets the same storm, cold snap, bold bear, lean spell and
 * wolf night on the same in-game day, whenever they play and whatever they do. Standard runs never ask.
 */
export type WildKind = (typeof B.WILD_EVENTS)[number][0];
export interface WildEvent { kind: WildKind; start: number; days: number }

const SALT = hashString('wild');
/** A full avalanche on top of hash2, so the rare-event tail of these dice is as even as the middle. */
export function mix(h: number): number {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const roll = (seed: number, i: number, k: number) => mix(hash2(hash2(seed, SALT ^ i), k));
const cache = new Map<number, WildEvent[]>();

/** The challenge's shared events, in day order. */
export function wildEvents(seed: number): WildEvent[] {
  let out = cache.get(seed);
  if (out) return out;
  const placed: WildEvent[] = [];
  B.WILD_EVENTS.forEach(([kind, from, to, short, long], i) => {
    let start = from + Math.floor(roll(seed, i, 0) * (to - from + 1));
    const days = short + Math.floor(roll(seed, i, 1) * (long - short + 1));
    // One event at a time: a clash moves this one to the day after the other ends.
    for (let tries = 0; tries < placed.length + 1; tries++) {
      const clash = placed.find((e) => start <= e.start + e.days - 1 && e.start <= start + days - 1);
      if (!clash) break;
      start = clash.start + clash.days;
    }
    if (placed.some((e) => start <= e.start + e.days - 1 && e.start <= start + days - 1)) return;
    placed.push({ kind, start, days });
  });
  out = placed.sort((a, b) => a.start - b.start);
  if (cache.size > 200) cache.clear();
  cache.set(seed, out);
  return out;
}

/** The shared event on a day, if any. */
export function wildEventOn(seed: number, day: number): WildEvent | null {
  return wildEvents(seed).find((e) => day >= e.start && day < e.start + e.days) ?? null;
}

/** A player's own misfortune dice for a day: a pure hash of the seed, their drop point, the kind and the day. */
export function personalRoll(seed: number, slot: number, kind: string, day: number): number {
  return mix(hash2(hash2(hash2(seed, hashString(kind)), slot + 1), day));
}
