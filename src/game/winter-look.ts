/**
 * Deep winter's own days (owner, Dec 25) as they look and sound, hour by hour, 0..1 each: the hard still sky of a
 * cold spell, the thaw's melting, the snow it takes off the boughs, and the glaze its crust leaves. Both games go
 * by these. Read from the challenge's own calendar, so they're the same after a reload; looks only.
 */
import { crustDays, sunTimes, type Sky } from '../sim/climate';
import { winterBlocks, winterMark } from '../sim/winter-days';

/** From 0 at `a` to 1 at `b`, easing in and out. */
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hard, pale and dead still: from the evening before a cold spell till the cloud comes over the morning it breaks. */
export function hardSky(seed: number, day: number, hour: number, sky: Sky = false): number {
  const mark = winterMark(seed, day, sky);
  if (mark === 'cold') return 1;
  if (mark === 'eve') { const { set } = sunTimes(day); return ease(set - 3, set + 1, hour); }
  return mark === 'breaks' ? 1 - ease(1, 7, hour) : 0;
}

/** Everything running with water: the two days of the thaw, till the cold comes back in the night after. */
export function meltNow(seed: number, day: number, hour: number, sky: Sky = false): number {
  const mark = winterMark(seed, day, sky);
  if (mark === 'thaw') return day === winterBlocks(seed, sky)[1].start ? ease(2, 9, hour) : 1 - 0.4 * ease(16, 24, hour);
  return mark === 'set' ? 0.6 * (1 - ease(0, 6, hour)) : 0;
}

/** How glazed the snow is: a sheen of ice on it, from the morning the crust sets till fresh snow has buried it. */
export function glazeNow(seed: number, day: number, hour: number, sky: Sky = false): number {
  const { from, to } = crustDays(seed, sky);
  if (day < from || day > to) return 0;
  return day === from ? ease(1, 8, hour) : day < to ? 1 : 1 - ease(1, 9, hour);
}

/** How much of their snow the trees have dropped: it slides off in the thaw, and the next snowfall puts it back. */
export function shedNow(seed: number, day: number, hour: number, sky: Sky = false): number {
  const { start } = winterBlocks(seed, sky)[1], { to } = crustDays(seed, sky);
  if (day < start || day > to) return 0;
  if (day < to) return ease(4, 40, (day - start) * 24 + hour);
  return 1 - ease(1, 22, hour);
}
