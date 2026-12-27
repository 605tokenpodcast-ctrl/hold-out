/**
 * #58 camp robbers, the rules behind the look (Phaser-free so tests can check them):
 * grey jays gather round camp when fresh meat and fish lie about (the same smell that draws a
 * bear at night), more food means more birds, none once a cache keeps it. A raven pair circles
 * over a kill left in the woods, and the carcass itself shrinks as the scavengers work on it.
 * Looks only: it reads the game and never changes it, and never touches the sim's random numbers.
 */
import type { Game } from '../sim/game';
import type { Carcass, Structure } from '../sim/state';
import type { Weather } from '../sim/climate';
import { darkness } from '../sim/climate';
import { CACHE_REACH, MUSIC_BEAR_MIN } from '../sim/balance';
import { bearSmell, perishableKcal } from '../sim/wildlife';
import { hash2 } from '../sim/rng';

/** Smell (kcal) for 1, 2, 3 and 4 jays, before the day's ±10% wobble. */
export const JAY_STEPS = [300, 700, 1100, 1500];
/** Camp robbers only show round a camp this close to you (tiles). */
export const CAMP_SEEN = 16;
/** Ravens and jays keep to daylight. */
export const BIRD_DARK = 0.45;

/** The thresholds wobble a little from day to day, so the count never gives away an exact number. */
export function jayJitter(seed: number, day: number): number {
  return 0.9 + 0.2 * (hash2(seed ^ 0x6a7e, day) / 4294967296);
}

export function jayCount(smell: number, jitter: number, cached: boolean, dark: number, weather: Weather): number {
  if (cached || dark > BIRD_DARK || weather === 'blizzard') return 0;
  return JAY_STEPS.filter((t) => smell >= t * jitter).length;
}

const CAMP_TYPES = new Set(['campfire', 'debris', 'leanto', 'aframe', 'quinzhee', 'cabin', 'rack']);

/** Your camp: the nearest built fire, shelter or rack within CAMP_SEEN tiles (tile coords). */
export function campOf(structures: Structure[], px: number, py: number): { x: number; y: number } | null {
  let best: Structure | null = null, bd = CAMP_SEEN;
  for (const st of structures) {
    if (!st.built || !CAMP_TYPES.has(st.type)) continue;
    const d = Math.hypot(st.x + 0.5 - px, st.y + 0.5 - py);
    if (d < bd) { bd = d; best = st; }
  }
  return best ? { x: best.x, y: best.y } : null;
}

export interface Robbers {
  /** The camp the jays gather round (tile), if one is near. */
  camp: { x: number; y: number } | null;
  jays: number;
  /** Where the ravens circle (tile centre), over a kill left out, by day. */
  ravens: { x: number; y: number } | null;
}

/** What the camp robbers are up to right now: the same smell nightEvents reads, read only. */
export function robbers(g: Game): Robbers {
  const s = g.s, dark = darkness(g.day, g.hour), w = g.climate.weather;
  const camp = campOf(s.structures, s.x, s.y);
  const cc = s.carcass;
  let jays = 0;
  if (camp) {
    const cached = s.structures.some((st) => st.type === 'cache' && st.built && Math.hypot(st.x - camp.x, st.y - camp.y) <= CACHE_REACH);
    const nearKill = cc && Math.hypot(cc.x - camp.x, cc.y - camp.y) < 10 ? cc.kcal * 0.5 : 0;
    jays = jayCount(perishableKcal(s.inv) + nearKill, jayJitter(s.seed, g.day), cached, dark, w);
  }
  // Over your own kill left out, or what you left where you dressed one (#295), or (#41) the one the wolves pulled down.
  const over = cc ?? s.guts ?? s.wolfKill ?? null;
  const ravens = over && dark <= BIRD_DARK && w !== 'blizzard' ? { x: over.x + 0.5, y: over.y + 0.5 } : null;
  return { camp, jays, ravens };
}

/**
 * How far gone a kill is: 0 whole, 1 opened up, 2 mostly bones. By what's left against what a
 * fresh kill leaves after your first load (a deer about 24,000 kcal, a moose about 82,000, a
 * deep-winter moose about 172,000: `late` from LATE_GAME_DAY), so it reads the same after a reload.
 */
export function carcassStage(kcal: number, kind: string, late = false): 0 | 1 | 2 {
  const full = kind === 'moose' ? (late || kcal > 100000 ? 172000 : 82000) : 24000;
  const f = kcal / full;
  return f > 0.7 ? 0 : f > 0.35 ? 1 : 2;
}

/** The same for one of yours: whole till you dress it (#295), and opened from then on however much is left. */
export function killStage(c: Carcass, late = false): 0 | 1 | 2 {
  if (c.whole) return 0;
  const n = carcassStage(c.kcal, c.kind, late);
  return c.at !== undefined && n === 0 ? 1 : n;
}

/** Scavengers have been at the kill: the log says so in the last three days. */
export function scavenged(g: Game): boolean {
  const s = g.s;
  for (let i = s.log.length - 1; i >= 0; i--) {
    const l = s.log[i];
    if (s.minute - l.minute > 3 * 1440) break;
    if (/worked on the (deer|moose) in the night/.test(l.text)) return true;
  }
  return false;
}

/**
 * Where each jay is this half hour (tile coords, fractional): on open ground within 3 tiles of
 * camp, half of them round the drying rack if there is one. `ok` says a tile can hold a bird.
 */
export function jaySpots(
  camp: { x: number; y: number }, n: number, slot: number, seed: number,
  ok: (x: number, y: number) => boolean, rack?: { x: number; y: number } | null,
): { x: number; y: number }[] {
  const near = (c: { x: number; y: number }, r: number) => {
    const out: { x: number; y: number }[] = [];
    for (let y = c.y - r; y <= c.y + r; y++) for (let x = c.x - r; x <= c.x + r; x++) {
      if ((x !== camp.x || y !== camp.y) && Math.hypot(x - c.x, y - c.y) <= r + 0.01 && ok(x, y)) out.push({ x, y });
    }
    return out;
  };
  const wide = near(camp, 3), byRack = rack ? near(rack, 1) : [];
  const spots: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const pool = byRack.length && i % 2 === 0 ? byRack : wide;
    if (!pool.length) break;
    const h = hash2(hash2(seed ^ 0x1a5, slot), i);
    const t = pool[h % pool.length];
    spots.push({ x: t.x + 0.2 + ((h >>> 8) & 255) / 255 * 0.6, y: t.y + 0.3 + ((h >>> 16) & 255) / 255 * 0.6 });
  }
  return spots;
}

/**
 * #82: what the bear smells where you are tonight, as nightEvents has it, and whether the camp is guarded (a cache in reach, or the
 * harmonica this evening). A read-only mirror for sound; nightEvents keeps its own numbers.
 */
export function campSmell(g: Game): { smell: number; guarded: boolean } {
  const s = g.s;
  const cache = s.structures.some((st) => st.type === 'cache' && st.built && Math.hypot(st.x + 0.5 - s.x, st.y + 0.5 - s.y) <= CACHE_REACH);
  const music = s.musicAt !== undefined && s.minute - s.musicAt < MUSIC_BEAR_MIN;
  return { smell: bearSmell(g), guarded: cache || music };
}
