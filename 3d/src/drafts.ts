/**
 * How the weather gets into a cabin once its chinking has worn out (#246): how leaky it is, which way the wind blows in there, and the snow
 * that has sifted in. Looks only, worked out from the wear and the weather the rules already keep. The room shows it (room.ts).
 */
import type { Game } from '../../src/sim/game';
import { clamp, ease } from './kit';
import { airNow } from './sky';

/** How much comes through the walls at this wear, 0..1: nothing while the chinking is sound, a little from when the journal first mentions it (40), most of it by the time the gaps show (50). */
export const leaks = (wear = 0) => ease(38, 52, wear);

/** The way the wind blows in a room, as [x, z] there, for a shelter that lies this way from its doorstep (Camp.dirOf). Out of doors it always blows west. */
export function windIn([dx, dy]: readonly [number, number]): [number, number] { const l = Math.hypot(dx, dy) || 1; return [dy / l, dx / l]; }

/** How much snow the wind has driven in at the gaps and lies there yet, 0..1: some four hours of a blizzard for all of it, and it goes again within ten. By the clock, so it's the same after a reload. */
export function sifted(g: Game): number {
  let got = 0;
  for (let ago = 0; ago < 600 && ago <= g.s.minute; ago += 20) { const a = airNow(g, g.s.minute - ago); got += a.snow * a.wind * (1 - ago / 600); }
  return clamp(got / 9.6); // twenty minutes at a time
}
