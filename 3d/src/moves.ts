/**
 * Movements recorded off real people (art/moves.py, art/moves.json: chopping, sawing, digging, getting down and up again), as curves of
 * how the survivor holds itself (hold.ts). An act (acts.ts) plays one, all of it or some, and lays its own on top.
 */
import file from './art/moves.json';
import { along, round } from './gait';
import type { Hold } from './hold';

interface Clip { sec: number; loop: number; k: Record<string, number[]> }
const CLIPS = file as unknown as Record<string, Clip>;
export type Move = keyof typeof file;
/** How long one takes as it was recorded, seconds. */
export const lasts = (m: Move) => CLIPS[m].sec;
/** One curve of it, `q` (0..1) of the way through. */
export function curve(m: Move, key: keyof Hold, q: number): number {
  const c = CLIPS[m], a = c.k[key];
  return !a ? 0 : (a.length === 1 ? a[0] : c.loop ? round(a, q) : along(a, q)) / 1000;
}
/** All of it (or only `keys`) as it is `q` of the way through, put on `h`. */
export function play(h: Hold, m: Move, q: number, keys: readonly string[] = Object.keys(CLIPS[m].k)): Hold {
  for (const k of keys) if (CLIPS[m].k[k]) h[k as keyof Hold] = curve(m, k as keyof Hold, q);
  return h;
}
