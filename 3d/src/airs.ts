import type { Here } from './beds';
import { made, noise, RATE, shoot, STEP, top, wander, type Wave } from './grains';
import { clamp, ease, rand } from './kit';
import { spot } from './space';

/**
 * The wind's ups and downs. In the woods a gust is heard in the trees (beds.ts); out on the ice, a meadow or a bare shore there's nothing to hear it in but the ground: a breath
 * of air and, over dry snow, the hiss of grains driven along the surface, which starts a little after the wind does and is over a little before. It comes from the east as every
 * wind here does, passes you and dies away downwind. What else a gust sets going (a tarp) asks here when it comes by: no thing has gusts of its own.
 */
export interface Gust { /** When it's at its height at `x` (tiles), by the audio clock. */ at(x: number): number; /** 0..1. */ hard: number; /** How long it takes to come up, s. */ rise: number }
/** The last one that came, or is on its way. */
export let gust: Gust | null = null;
export const blows = (g: Gust | null) => { gust = g; };

/** How much of a gust is heard in the trees and how much along the ground, by how much of what's round you is forest: one hands over to the other at the wood's edge, and the two together are never louder than either. */
export function shares(trees: number): { wood: number; bare: number } { const k = ease(0.08, 0.45, trees) * Math.PI / 2; return { wood: Math.sin(k), bare: Math.cos(k) }; }
/** How much dry snow there is for the wind to drive, 0..1: none on open water, none that's wet or thawing. */
export const drySnow = (h: Pick<Here, 'air' | 'season' | 'ice' | 'thaw'>, water: number) => h.thaw ? 0 : ease(11, 24, h.season) * ease(33, 22, h.air) * (h.ice === 'open' ? 1 - water : 1);

/** How long one is, s, and when it's at its height. */
const LONG = 5.6, TOP = 2.5;
/** The air of a gust, or the snow it drives; `rough`, as in a blizzard, it comes in shoves. */
function blown(kind: 'air' | 'snow', rough: boolean): Wave {
  const n = Math.round(LONG * RATE), r = rand(319), d = noise(n, r), s = rand(rough ? 1319 : 2319), slow = wander(n, 1.6, s), quick = wander(n, 8, s);
  let a = 0, k = 0, g = 0, i1 = 0, i2 = 0, soft = 0, softer = 0;
  for (let i = 0; i < n; i++) {
    if (i % STEP === 0) {
      const t = i / RATE, j = i / STEP, e = (t < TOP ? ease(0, TOP, t) ** 1.2 : ease(LONG, TOP, t) ** 1.3) * Math.max(0.12, 1 + (rough ? 0.24 : 0.14) * slow[j] + (rough ? 0.3 : 0.12) * quick[j]);
      // Snow lies still until the wind is up to it, and then it all goes at once.
      a = kind === 'air' ? e : Math.max(0, e - 0.22) ** 1.5;
      const f = kind === 'air' ? 420 + 1500 * e : 2900 + 2100 * e; k = kind === 'air' ? 1.15 : 1.3; g = Math.tan(Math.PI * Math.min(0.42, f / RATE));
    }
    // Among the hiss of it, single grains.
    const x = kind === 'snow' ? d[i] * 0.45 + (r() < 0.045 ? (r() < 0.5 ? -1 : 1) * r() ** 2 * 7 : 0) : d[i], a1 = 1 / (1 + g * (g + k)), v3 = x - i2, v1 = a1 * i1 + g * a1 * v3, v2 = i2 + g * a1 * i1 + g * g * a1 * v3;
    i1 = 2 * v1 - i1; i2 = 2 * v2 - i2; soft += 0.72 * (v1 * k * a - soft); d[i] = softer += 0.72 * (soft - softer);
  }
  return top(d);
}
/** Both, by name, smooth and rough. */
export const WAVES = { 'air-smooth': () => blown('air', false), 'air-rough': () => blown('air', true), 'snow-smooth': () => blown('snow', false), 'snow-rough': () => blown('snow', true) };
/** How loud the air and the snow of one are at their loudest: just over the wind you hear all the time, and under a step in the snow. */
export const OPEN = { air: 0.25, snow: 0.16 };
let over = 0;
/** Send one over open ground, past `me`, into `to`. `much`: how much of it there is, 0..1. */
export function overOpen(ctx: AudioContext, to: AudioNode, me: { x: number; y: number }, h: Here, much: number, snow: number) {
  const t = ctx.currentTime; if (t < over) return;
  const rough = h.weather === 'blizzard', rate = (rough ? 1.3 : 1) * (0.88 + 0.24 * Math.random()), far = 11 + 6 * Math.random(), v = far * rate / TOP, from = { x: me.x + far, y: me.y - 6 + 12 * Math.random() }, way = rough ? 'rough' : 'smooth';
  const sp = spot(to, from, 1, { x: -v, y: -0.5 + Math.random() }, LONG / rate), hard = (0.5 + 0.7 * h.blow) * much * (h.roof ? 0.6 : 1) * (rough ? 0.83 : 0.9);
  over = t + LONG / rate; blows({ at: (x) => t + (from.x - x) / v, hard: clamp(h.blow), rise: TOP / rate / 2 });
  shoot(ctx, made(ctx, `air-${way}`, () => blown('air', rough)), sp.node, t, OPEN.air * hard, rate);
  if (snow > 0.05) shoot(ctx, made(ctx, `snow-${way}`, () => blown('snow', rough)), sp.node, t, OPEN.snow * hard * snow, rate);
}
/** The run is over: the next one starts with a still air. */
export const lull = () => { gust = null; over = 0; };
