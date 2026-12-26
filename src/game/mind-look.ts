/**
 * Deep winter, step 3: how the days shut in at camp look on you, in both games. Looks only, and Phaser-free so tests
 * can check it. The walls that close in at the edges are in condition.ts (`walls`) and ui/cues.ts, the sounds in
 * ui/sound-mix.ts, and the 3D survivor's face and stance in 3d/src/needs.ts.
 */
import type { Game } from '../sim/game';
import { MIND_FREE, MIND_NEW } from '../sim/balance';
import { countryNew, daysShut } from '../sim/mind';

/** From here on (mind.shutIn, 0..1) you can't stand still. */
export const RESTLESS_FROM = 0.25;
/** Real ms you stand before the first turn, how long a turn takes (two steps on the spot), and from one turn to the next at first and at worst. */
const SETTLE = 3000, TURN = 620, EVERY: [number, number] = [6300, 3800];
/** The ways you turn, one after the other (never twice the same). */
const WAYS: [facing: 'down' | 'side' | 'up', flip: boolean][] = [['side', false], ['side', true], ['down', false], ['side', false], ['up', false], ['side', true], ['down', false]];

/** Which way you've turned `still` ms after you stopped walking, and the step you're in (0: standing). Null: you stand as you stopped. */
export function restless(shut: number, still: number): { facing: 'down' | 'side' | 'up'; flip: boolean; frame: 0 | 1 | 3 } | null {
  const t = still - SETTLE;
  if (shut < RESTLESS_FROM || t < 0) return null;
  const every = EVERY[0] + (EVERY[1] - EVERY[0]) * Math.min(1, (shut - RESTLESS_FROM) / (1 - RESTLESS_FROM)), n = Math.floor(t / every), into = t - n * every;
  const [facing, flip] = WAYS[n % WAYS.length];
  return { facing, flip, frame: into < TURN / 2 ? 1 : into < TURN ? 3 : 0 };
}

/** How much wider the view goes when the country opens out: 2D zoom, 3D distance. */
export const OPEN_ZOOM = 0.12, OPEN_BACK = 0.45;
/** Real ms it comes on, holds and goes off again. */
const COME = 2500, HOLD = 4500, GO = 4500;
const ease = (x: number) => { const k = x < 0 ? 0 : x > 1 ? 1 : x; return k * k * (3 - 2 * k); };

/** The country opening out for a few seconds: when you break out of a long run at camp, and at country you have never stood in. */
export class Opening {
  private run: Game | null = null;
  private long = false;
  private trip = false;
  private fresh = false;
  private from = -Infinity;
  /** 0..1 at `ms` (real time). Called every frame, or as often as whoever asks likes. */
  step(g: Game, ms: number): number {
    const trip = g.s.dayFlags.got === 'trip', fresh = countryNew(g) >= MIND_NEW;
    if (this.run !== g) { this.run = g; this.from = -Infinity; } // what's past when a run loads is past
    else if ((fresh && !this.fresh) || (trip && !this.trip && this.long)) this.from = ms;
    this.trip = trip; this.fresh = fresh; this.long = daysShut(g) > MIND_FREE;
    const t = ms - this.from;
    return t < COME ? ease(t / COME) : 1 - ease((t - COME - HOLD) / GO);
  }
}
