/**
 * Deep winter, step 2 (owner, Dec 26): where the toboggan is in the 2D game. It comes along on its line behind you, taking the
 * short way round a bend, and at camp it's stood up in the snow beside your shelter so it won't freeze down. World pixels.
 * Looks only, and Phaser-free, so tests can check it.
 */
import type { Game } from '../sim/game';
import { FOOT, inFoot } from './depth';

export interface Px { x: number; y: number }
/** The line from you to its front, and how long it is: about as long as you are. */
export const LINE = 13, LONG = 19;
const TS = 16;

/** Where it lies: its bent-up front, and its back end. */
export interface Lying { front: Px; back: Px }
const reel = (p: Px, to: Px, l: number) => { const d = Math.hypot(p.x - to.x, p.y - to.y) || 1; p.x = to.x + ((p.x - to.x) / d) * l; p.y = to.y + ((p.y - to.y) / d) * l; };
/** You've moved to `me`: it follows if the line is taut, and lies where it is if it isn't. */
export function drawAlong(s: Lying, me: Px) {
  if (Math.hypot(s.front.x - me.x, s.front.y - me.y) <= LINE) return;
  reel(s.front, me, LINE);
  reel(s.back, s.front, LONG);
}

/** Where it stands at camp (its foot): at one side of your shelter, on a tile that's `free`. */
export function standBy(g: Game, free: (x: number, y: number) => boolean): Px | null {
  const a = g.haulAnchor();
  if (!a) return null;
  const st = g.s.structures.find((s) => s.built && s.x === a.x && s.y === a.y), half = FOOT[st?.type ?? 'campfire']?.half ?? 14;
  // Clear of everything else that stands there, a hand's breadth to spare.
  const clear = (x: number, y: number) => !g.s.structures.some((s) => { const cx = (s.x + 0.5) * TS, front = (s.y + 1) * TS, f = FOOT[s.type] ?? { half: 7, back: 6 }; return Math.abs(x - cx) < f.half + 5 && y > front - f.back - 4 && y < front + 9 || inFoot(s.type, cx, front, x, y); });
  for (const out of [7, 15, 24]) for (const up of [2, 10, -8]) for (const side of [1, -1]) {
    const x = (a.x + 0.5) * TS + side * (half + out), y = (a.y + 1) * TS - up;
    if (clear(x, y) && free(Math.floor(x / TS), Math.floor((y - 1) / TS))) return { x, y };
  }
  return null;
}
