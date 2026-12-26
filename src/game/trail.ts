/**
 * #60 Your trail stays: boot prints kept by game time, filled in by new snow, blurred by wind,
 * washed out of sand and bog by rain. Phaser-free so tests can check it. Looks only: it reads
 * the day's weather (dayClimate is pure) and never the sim's RNG, and it isn't in the save.
 */
import { dayClimate, type Sky, type Weather } from '../sim/climate';

export interface TrailPoint {
  /** World pixels. */
  x: number; y: number;
  /** Which way the boot points (radians). */
  ang: number;
  /** Game minute it was made. */
  minute: number;
  /** In sand or bog with no snow on the ground: a shallow print. */
  soft: boolean;
  /** A snowshoe's, not a boot's (the 3D game draws them apart, #197). */
  shoe?: boolean;
  /** On the crust the thaw left, which carries you: a scuff, no more. */
  crust?: boolean;
}

/** Per game minute, how much of a print the day's weather fills or wipes (1 = gone). */
export const FILL_SNOW: Record<Weather, number> = {
  clear: 1 / (6 * 1440), // settles slowly over days
  overcast: 1 / (4 * 1440),
  wind: 1 / (1.5 * 1440), // drifting snow blurs it in a day and a half
  rain: 1 / 600,
  snow: 1 / 1200, // a day's snow fills it
  blizzard: 1 / 240, // a blizzard in about four hours
};
export const FILL_SOFT: Record<Weather, number> = {
  clear: 1 / (3 * 1440),
  overcast: 1 / (2.5 * 1440),
  wind: 1 / 1440,
  rain: 1 / 120, // gone with the next rain
  snow: 1 / 900,
  blizzard: 1 / 200,
};
/** How dark a fresh print is. */
export const PRINT_ALPHA = { snow: 0.8, soft: 0.45, crust: 0.26 };
/** The most prints kept (the oldest go first). */
export const TRAIL_CAP = 4000;

/** Cumulative fill from the start of the run, by day, so any print's fill is two lookups. */
export class FillClock {
  private snow: number[] = [0, 0];
  private soft: number[] = [0, 0];
  /** Each day's weather, looked up once: this is asked for every print near you, many times a second. */
  private days: Weather[] = [];
  constructor(private seed: number, private wild: Sky = false) {}
  private weather(day: number): Weather { return this.days[day] ??= dayClimate(this.seed, day, this.wild).weather; }

  /** Total fill from minute 0 to `minute`. */
  at(minute: number, soft: boolean): number {
    const day = Math.floor(minute / 1440) + 1;
    this.grow(day);
    const w = this.weather(day);
    const into = minute - (day - 1) * 1440;
    return (soft ? this.soft : this.snow)[day] + into * (soft ? FILL_SOFT : FILL_SNOW)[w];
  }

  /** Fill a print made at `born` has taken by `now`. */
  fill(born: number, now: number, soft: boolean): number {
    return Math.max(0, this.at(now, soft) - this.at(born, soft));
  }

  private grow(day: number) {
    for (let d = this.snow.length; d <= day; d++) {
      const w = this.weather(d - 1);
      this.snow[d] = this.snow[d - 1] + 1440 * FILL_SNOW[w];
      this.soft[d] = this.soft[d - 1] + 1440 * FILL_SOFT[w];
    }
  }
}

/** How dark a print is now: fresh prints dark, softening as weather fills them, gone at 1. */
export function printAlpha(clock: FillClock, p: TrailPoint, now: number): number {
  const f = clock.fill(p.minute, now, p.soft);
  return f >= 1 ? 0 : (p.crust ? PRINT_ALPHA.crust : p.soft ? PRINT_ALPHA.soft : PRINT_ALPHA.snow) * (1 - f) * (1 - 0.35 * f);
}

/**
 * What a boot leaves where you step: a print in snow, a shallow one in sand or bog, else none.
 * Dec 18: and on damp ground (the sim's damp > 0) too, where "your boot print slowly darkens".
 */
export function printKind(snowCover: number, tile: number, sand: number, bog: number, damp = 0): 'snow' | 'soft' | null {
  if (snowCover >= 0.25) return 'snow';
  return tile === sand || tile === bog || damp > 0 ? 'soft' : null;
}

/** Kept on the device only, for the run it belongs to (never in the save). */
export interface TrailStore { run: string; pts: number[] }

export function packTrail(run: string, pts: TrailPoint[]): TrailStore {
  const out: number[] = [];
  for (const p of pts) out.push(Math.round(p.x), Math.round(p.y), Math.round(p.ang * 100), p.minute, (p.soft ? 1 : 0) + (p.shoe ? 2 : 0) + (p.crust ? 4 : 0));
  return { run, pts: out };
}

export function unpackTrail(run: string, st: TrailStore | null | undefined): TrailPoint[] {
  if (!st || st.run !== run || !Array.isArray(st.pts)) return [];
  const out: TrailPoint[] = [];
  for (let i = 0; i + 4 < st.pts.length; i += 5) {
    out.push({ x: st.pts[i], y: st.pts[i + 1], ang: st.pts[i + 2] / 100, minute: st.pts[i + 3], soft: (st.pts[i + 4] & 1) === 1, ...(st.pts[i + 4] & 2 ? { shoe: true } : {}), ...(st.pts[i + 4] & 4 ? { crust: true } : {}) });
  }
  return out.slice(-TRAIL_CAP);
}

// ---------- #98 one trail per run, kept on the device ----------

/** localStorage's three calls (tests pass a stand-in). */
export interface Shelf { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const TRAIL_PREFIX = 'holdout.trail.';
/** The runs with a trail kept, oldest first. */
export const TRAIL_LIST = 'holdout.trails';
/** Trails kept for this many runs (a full one is up to ~120 KB); the oldest goes first. */
export const TRAIL_RUNS = 3;
/** Before #98 every run shared one key, so switching runs wiped the other's trail. */
const OLD_KEY = 'holdout.trail';

function runList(shelf: Shelf): string[] {
  try { const l = JSON.parse(shelf.getItem(TRAIL_LIST) ?? '[]'); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
/** Puts run last (newest) and drops the oldest past TRAIL_RUNS, removing their trails. */
function keep(shelf: Shelf, run: string) {
  const list = runList(shelf).filter((r) => r !== run);
  list.push(run);
  while (list.length > TRAIL_RUNS) shelf.removeItem(TRAIL_PREFIX + list.shift()!);
  shelf.setItem(TRAIL_LIST, JSON.stringify(list));
}
/** The old single-key trail moves to its own run's key, once. */
function moveOld(shelf: Shelf) {
  const raw = shelf.getItem(OLD_KEY);
  if (raw === null) return;
  shelf.removeItem(OLD_KEY);
  try {
    const st = JSON.parse(raw) as TrailStore;
    if (st && typeof st.run === 'string' && Array.isArray(st.pts) && shelf.getItem(TRAIL_PREFIX + st.run) === null) {
      shelf.setItem(TRAIL_PREFIX + st.run, raw);
      keep(shelf, st.run);
    }
  } catch { /* a broken old entry is just dropped */ }
}

/** This run's trail as kept on the device ([] if none). */
export function loadTrail(shelf: Shelf, run: string): TrailPoint[] {
  moveOld(shelf);
  let st: TrailStore | null = null;
  try { st = JSON.parse(shelf.getItem(TRAIL_PREFIX + run) ?? 'null'); } catch { /* bad entry */ }
  return unpackTrail(run, st);
}

/** Keeps this run's trail, alongside the last few other runs'. */
export function saveTrail(shelf: Shelf, run: string, pts: TrailPoint[]) {
  keep(shelf, run);
  shelf.setItem(TRAIL_PREFIX + run, JSON.stringify(packTrail(run, pts)));
}

