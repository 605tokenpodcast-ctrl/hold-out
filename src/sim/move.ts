import type { Game } from './game';
import { MAP_W, MAP_H } from './world';

/** Game minutes per real second while playing. */
export const GAME_MIN_PER_SEC = 1.4;

/**
 * One frame of walking, exactly as the game screen does it: x and y move separately (so you
 * slide along shores), positions snap to 1/256 of a tile, and each new tile is entered.
 * Returns the tile index you're on now. Shared with the tests so replays are checked against
 * the real movement (issue #17).
 */
export function walkFrame(g: Game, mx: number, my: number, throttle: number, dt: number, lastTile: number): number {
  const len = Math.hypot(mx, my);
  const sp = g.walkSpeed() * dt * throttle;
  const q = (v: number) => Math.round(v * 256) / 256;
  const nx = q(g.s.x + (mx / len) * sp), ny = q(g.s.y + (my / len) * sp);
  if (g.canWalk(Math.floor(nx), Math.floor(g.s.y))) g.s.x = Math.min(MAP_W - 0.5, Math.max(0.5, nx));
  if (g.canWalk(Math.floor(g.s.x), Math.floor(ny))) g.s.y = Math.min(MAP_H - 0.5, Math.max(0.5, ny));
  const tile = g.ty * MAP_W + g.tx;
  if (tile !== lastTile) g.enterTile(g.tx, g.ty);
  return tile;
}
