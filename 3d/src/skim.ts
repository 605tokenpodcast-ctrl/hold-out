import type { Here } from './beds';
import { grit, low, made, RATE, Round, shoot, STEP, strip, struck, top, wander, type Wave } from './grains';
import { clamp, ease, rand } from './kit';

/**
 * The lake skinning over (`uSkim` in land.ts is the same days): panes no thicker than a window's, that the ripples lift and let down. First a tinkle now and then among the lapping, like thin glass
 * in a sack; then slush as well, that hushes and rubs along the stones. How much depends on the wind: on still water hardly a sound. Once the lake is covered nothing lifts the ice any more: the
 * slush sets on the first day, the tinkling thins out over the next few, and long before the ice will carry you it's gone. Out on the ice you never hear it: what cracks there is under your feet.
 */
export function skimLevels(h: Pick<Here, 'season' | 'ice' | 'lake' | 'blow'>, onIce: boolean): { tinkle: number; slush: number } {
  if (h.ice === 'solid' || (onIce && h.ice !== 'open') || h.lake >= 14) return { tinkle: 0, slush: 0 };
  const near = 1 / (1 + (h.lake / 3) ** 2), chop = clamp((h.blow - 0.2) * 1.7), set = h.ice === 'thin';
  return { tinkle: near * (0.1 + 0.9 * chop) * (set ? 0.55 * ease(25.5, 21.5, h.season) : ease(16.5, 20.5, h.season)), slush: near * (0.06 + 0.94 * chop) * (set ? 0.3 * ease(23.5, 21.5, h.season) : ease(18, 21.5, h.season)) };
}
const TAKES = 12, TAKE = 0.24, LONG = 6;
/** Two or three slivers touching: high short notes with no key between them, damped by the water they lie in. */
const tinkles = () => strip(TAKES, TAKE, 322, (d, r) => {
  for (let i = 0, t = 0.002, n = 2 + Math.floor(r() * 4); i < n; i++, t += 0.008 + 0.05 * r() ** 1.5) { const hz = 2700 + 3300 * r(), much = (0.35 + 0.65 * r()) * (1 - i * 0.12), tau = 0.0035 + 0.009 * r() ** 2; struck(d, t, hz, tau, much); struck(d, t, hz * 1.52, tau * 0.7, 0.55 * much); struck(d, t, hz * 2.13 > 10500 ? hz * 1.87 : hz * 2.13, tau * 0.45, 0.35 * much); grit(d, r, t, 0.0006, 0.5 * much, 0.1); }
});
/** Slush: each ripple shoves it up the stones with a hush, crumbs of ice rubbing in it, and lets it slide back. */
function rub(): Wave {
  const n = RATE * LONG, r = rand(1322), pace = new Float32Array(n), d = new Float32Array(n), rough = wander(n, 22, r);
  for (let k = 0, t = 0.3; k < 4; k++, t += 1.1 + 0.8 * r()) { const up = (0.3 + 0.2 * r()) * RATE, back = (0.75 + 0.4 * r()) * RATE, much = 0.5 + 0.5 * r(), from = Math.floor(t * RATE); for (let i = 0; i < up + back; i++) { const v = i < up ? i / up : 1 - (i - up) / back; pace[(from + i) % n] += much * v * v * (3 - 2 * v); } }
  for (let i = 0; i < n; i++) d[i] = (0.05 + pace[i]) * ((r() - 0.5) * 0.7 * Math.max(0.2, 1 + 0.45 * rough[Math.floor(i / STEP)]) + (r() < 0.01 * pace[i] ? (r() * 2 - 1) * 12 : 0));
  const high = low(low(d, 2400), 3400), under = low(high, 800); for (let i = 0; i < n; i++) d[i] = high[i] - under[i];
  return top(low(d, 6000));
}
/** Both of them, by name. */
export const WAVES = { tinkles, slush: rub };
/** The most each comes to right at the edge: among the lapping, not over it. */
export const SKIM = { tinkle: 0.25, slush: 0.2 };
let slush: Round | null = null;
export function calmed(secs = 0.6) { slush?.end(secs); slush = null; }
/** Each time the sound looks round it, `past` seconds after the last. `shore` is where the lake is heard from, by day and night. */
export function skimming(ctx: AudioContext, h: Here, onIce: boolean, shore: AudioNode | null, claim: (ms: number) => boolean, past: number) {
  const L = shore ? skimLevels(h, onIce) : { tinkle: 0, slush: 0 }, t = ctx.currentTime;
  if (!shore || L.slush < 0.03) { if (slush) calmed(1); } else { if (slush && slush.ctx !== ctx) slush = null; slush ??= new Round(ctx, made(ctx, 'slush', rub), shore, 0.92 + 0.16 * Math.random()); slush.level(SKIM.slush * L.slush, 1.2); }
  if (!shore || L.tinkle < 0.01) return;
  // The more there is of it the oftener, and the louder.
  if (Math.random() < 1 - Math.exp(-0.7 * past * Math.sqrt(L.tinkle)) && claim(300)) { const at = t + 0.05 + past * Math.random(); for (let j = 0, late = 0, many = 1 + Math.floor(3 * Math.random() * L.tinkle); j < many; j++, late += 0.08 + 0.2 * Math.random()) shoot(ctx, made(ctx, 'tinkles', tinkles), shore, at + late, SKIM.tinkle * (0.4 + 0.6 * L.tinkle) * (0.3 + 0.7 * Math.random()) * (1 - 0.25 * j), 0.86 + 0.3 * Math.random(), TAKE * Math.floor(Math.random() * TAKES), TAKE); }
}
