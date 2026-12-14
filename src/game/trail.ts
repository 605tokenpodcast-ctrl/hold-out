/**
 * #60 Your trail stays: boot prints kept by game time, filled in by new snow, blurred by wind,
 * washed out of sand and bog by rain. Phaser-free so tests can check it. Looks only: it reads
 * the day's weather (dayClimate is pure) and never the sim's RNG, and it isn't in the save.
 */
import { dayClimate, type Weather } from '../sim/climate';

export interface TrailPoint {
  /** World pixels. */
  x: number; y: number;
  /** Which way the boot points (radians). */
  ang: number;
  /** Game minute it was made. */
  minute: number;
  /** In sand or bog with no snow on the ground: a shallow print. */
  soft: boolean;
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
export const PRINT_ALPHA = { snow: 0.8, soft: 0.45 };
/** The most prints kept (the oldest go first). */
export const TRAIL_CAP = 4000;

/** Cumulative fill from the start of the run, by day, so any print's fill is two lookups. */
export class FillClock {
  private snow: number[] = [0, 0];
  private soft: number[] = [0, 0];
  constructor(private seed: number) {}

  /** Total fill from minute 0 to `minute`. */
  at(minute: number, soft: boolean): number {
    const day = Math.floor(minute / 1440) + 1;
    this.grow(day);
    const w = dayClimate(this.seed, day).weather;
    const into = minute - (day - 1) * 1440;
    return (soft ? this.soft : this.snow)[day] + into * (soft ? FILL_SOFT : FILL_SNOW)[w];
  }

  /** Fill a print made at `born` has taken by `now`. */
  fill(born: number, now: number, soft: boolean): number {
    return Math.max(0, this.at(now, soft) - this.at(born, soft));
  }

  private grow(day: number) {
    for (let d = this.snow.length; d <= day; d++) {
      const w = dayClimate(this.seed, d - 1).weather;
      this.snow[d] = this.snow[d - 1] + 1440 * FILL_SNOW[w];
      this.soft[d] = this.soft[d - 1] + 1440 * FILL_SOFT[w];
    }
  }
}

/** How dark a print is now: fresh prints dark, softening as weather fills them, gone at 1. */
export function printAlpha(clock: FillClock, p: TrailPoint, now: number): number {
  const f = clock.fill(p.minute, now, p.soft);
  return f >= 1 ? 0 : (p.soft ? PRINT_ALPHA.soft : PRINT_ALPHA.snow) * (1 - f) * (1 - 0.35 * f);
}

/** What a boot leaves where you step: a print in snow, a shallow one in sand or bog, else none. */
export function printKind(snowCover: number, tile: number, sand: number, bog: number): 'snow' | 'soft' | null {
  if (snowCover >= 0.25) return 'snow';
  return tile === sand || tile === bog ? 'soft' : null;
}

/** Kept on the device only, for the run it belongs to (never in the save). */
export interface TrailStore { run: string; pts: number[] }

export function packTrail(run: string, pts: TrailPoint[]): TrailStore {
  const out: number[] = [];
  for (const p of pts) out.push(Math.round(p.x), Math.round(p.y), Math.round(p.ang * 100), p.minute, p.soft ? 1 : 0);
  return { run, pts: out };
}

export function unpackTrail(run: string, st: TrailStore | null | undefined): TrailPoint[] {
  if (!st || st.run !== run || !Array.isArray(st.pts)) return [];
  const out: TrailPoint[] = [];
  for (let i = 0; i + 4 < st.pts.length; i += 5) {
    out.push({ x: st.pts[i], y: st.pts[i + 1], ang: st.pts[i + 2] / 100, minute: st.pts[i + 3], soft: st.pts[i + 4] === 1 });
  }
  return out.slice(-TRAIL_CAP);
}
