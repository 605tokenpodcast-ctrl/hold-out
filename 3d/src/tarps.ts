import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { gust, type Gust } from './airs';
import type { Here } from './beds';
import { even, grit, low, made, noise, RATE, ring, Round, shoot, STEP, strip, struck, top, wander, type Wave } from './grains';
import { clamp, ease, rand } from './kit';
import { move, spot, type Spot } from './space';

/**
 * A pitched tarp in the wind: a lean-to's, or one pulled over an A-frame or a debris hut. Nothing moves in a light air. In a wind it flutters, by fits and starts; as a gust comes over it
 * (airs.ts says when: the tarp has no gusts of its own) it flutters faster and harder and its loose corners crack like a wet towel, and in the lull after that it hangs slack. Lashed down it
 * hums instead, tight as a drum, and the cord creaks. You hear the nearest one: all round you when you're under it, and from where it stands when you aren't.
 */
const isTarp = (st: Structure) => st.built && (st.type === 'leanto' || (!!st.tarped && (st.type === 'aframe' || st.type === 'debris')));
/** How far off one can be heard at all, tiles. */
const REACH = 11;
export function nearestTarp(all: Structure[], x: number, y: number): { st: Structure; d: number } | null {
  let near: { st: Structure; d: number } | null = null; for (const st of all) { if (!isTarp(st)) continue; const d = Math.hypot(st.x + 0.5 - x, st.y + 0.5 - y); if (d < REACH && (!near || d < near.d)) near = { st, d }; }
  return near;
}
/** How hard a tarp works in this wind, 0..1: not at all till there's a wind to speak of. */
export const worked = (blow: number, blizzard: boolean) => ease(0.2, 0.85, blow) * (blizzard ? 1 : 0.85);
/** What's left of it `d` tiles away. */
export const carries = (d: number) => (d >= REACH ? 0 : 1 / (1 + (d / 5) ** 2));

/** One round of a tarp in the wind: loose, it flaps in runs, each flap a slap with a crackle after it; lashed, it shivers too fast to flap, and the cord hums. */
function round(taut: boolean): Wave {
  const n = RATE * (taut ? 4 : 5.5), r = rand(taut ? 1320 : 320), slap = new Float32Array(n), body = new Float32Array(n), snap = new Float32Array(n), slow = wander(n, 0.7, r), at = (i: number) => slow[Math.floor(i / STEP) % slow.length];
  for (let t = 0; t < n;) {
    // How hard it's flapping just now, by fits and starts; hard is quicker too.
    const h = clamp(0.5 + 0.42 * at(t)), much = (taut ? 0.35 + 0.65 * h : h ** 1.6) * (0.45 + 0.75 * r()), rise = RATE * (taut ? 0.007 : 0.003), fall = Math.exp(-1 / (RATE * (taut ? 0.009 : 0.013 + 0.017 * r()))), from = Math.floor(t);
    for (let i = 0, v = much; v > 0.004; i++, v *= fall) slap[(from + i) % n] += v * Math.min(1, i / rise);
    t += RATE / (taut ? 19 + 5 * h : 5.2 + 5 * h) * (0.78 + 0.44 * r());
  }
  for (let i = 0; i < n; i++) { body[i] = (r() * 2 - 1) * slap[i]; if (r() < 0.012) snap[i] = (r() * 2 - 1) * 6 * slap[i] ** 1.5; }
  const mid = low(body, taut ? 1400 : 1900), under = low(mid, 380), dry = low(low(snap, 3800), 5200), d = new Float32Array(n);
  if (taut) {
    // Wind over a cord makes a note, higher the harder it blows; the shivering breaks it up into a purr. (Left whole it would be a wolf a long way off.)
    const w = noise(n, r), hum = [[186, 9, 0.5], [396, 12, 1], [452, 13, 0.8], [905, 12, 0.35]].map(([hz, q, k]) => even(ring(w, hz, q), k)); even(mid, 1);
    for (let i = 0; i < n; i++) d[i] = 0.75 * (mid[i] - 0.5 * under[i]) + (hum[0][i] + hum[1][i] + hum[2][i] + hum[3][i]) * (0.12 + 1.1 * Math.min(1.4, slap[i])) * (0.5 + 0.35 * at(i + n / 3)) + 2.2 * dry[i];
  } else { const deep = low(low(body, 260), 260); for (let i = 0; i < n; i++) d[i] = mid[i] - under[i] + 1.1 * deep[i] + 1.1 * dry[i]; }
  even(d, 0.1); for (let i = 0; i < n; i++) d[i] /= Math.sqrt(1 + 4 * d[i] * d[i]); // no lone peaks
  return top(low(d, 5200));
}
const CRACKS = 6, SNAP = 0.26, CREAKS = 3, CREAK = 0.6;
/** A loose corner thrown out and brought up short: a crack, the boom of the cloth behind it, and often a second flick. */
const cracks = () => strip(CRACKS, SNAP, 1320, (d, r) => {
  const k = 0.85 + 0.3 * r(), lash = (at: number, much: number) => { grit(d, r, at, 0.0035 + 0.003 * r(), 1.5 * much); grit(d, r, at + 0.001, 0.02, 0.9 * much, 0.75); grit(d, r, at + 0.006, 0.05, 0.13 * much, 0.2); struck(d, at, 128 * k, 0.028, 0.26 * much); };
  lash(0.002, 1); if (r() < 0.65) lash(0.035 + 0.06 * r(), 0.25 + 0.35 * r());
});
/** Cord taking the strain: it slips a hair at a time over the wood, slower as it comes to rest. */
const creaks = () => strip(CREAKS, CREAK, 2320, (d, r) => { const hz = 780 + 300 * r(); for (let t = 0.01, gap = 0.011; t < CREAK - 0.08; t += gap * (0.8 + 0.4 * r()), gap *= 1.035) { const much = Math.sin(Math.PI * t / CREAK) * (0.5 + 0.5 * r()); struck(d, t, hz * (1 - 0.15 * t), 0.006, much); struck(d, t, hz * 2.3, 0.003, 0.5 * much); grit(d, r, t, 0.0015, 0.5 * much); } });

/** All of them, by name. */
export const WAVES = { 'tarp-loose': () => round(false), 'tarp-taut': () => round(true), 'tarp-cracks': cracks, 'tarp-creaks': creaks };
/** The most each comes to right under it: the flutter stays below the wind, and a crack below a step in the snow. */
export const TARP = { loose: 0.165, taut: 0.12, crack: 0.19, creak: 0.06 };
interface Hung { id: number; taut: boolean; under: boolean; run: Round; to: AudioNode; at: Spot | null; busy: number }
let hung: Hung | null = null, seen: Gust | null = null;
/** Let it hang: the wind has dropped, you've gone off, or the run is over. */
export function slack(secs = 0.5) { hung?.run.end(secs); if (hung?.at) hung.at.p.until = hung.run.ctx.currentTime + secs * 7; hung = null; }
/** Each time the sound looks round it. `amb` is the air under your own roof, `world` what's outside it. */
export function flutter(ctx: AudioContext, g: Game, h: Here, amb: AudioNode, world: AudioNode, claim: (ms: number) => boolean) {
  const near = h.roof === 'cabin' && h.inside ? null : nearestTarp(g.s.structures, g.s.x, g.s.y), k = near ? worked(h.blow, h.weather === 'blizzard') : 0;
  if (!near || k < 0.02) { if (hung) slack(0.8); seen = gust; return; }
  const { st, d } = near, under = g.shelterHere() === st && (h.inside || d < 1.8), taut = !!(st.lashed || st.rawhide), t = ctx.currentTime, there = { x: st.x + 0.5, y: st.y + 0.5 };
  if (hung && (hung.id !== st.id || hung.taut !== taut || hung.under !== under || hung.run.ctx !== ctx)) slack(0.25);
  if (!hung) { const at = under ? null : spot(world, there, 1), to = at?.node ?? amb; hung = { id: st.id, taut, under, at, to, busy: 0, run: new Round(ctx, made(ctx, taut ? 'tarp-taut' : 'tarp-loose', () => round(taut)), to, 0.9) }; }
  if (hung.at) move(hung.at, there);
  // Over boughs it's a little further off than right over your head.
  const loud = under ? (st.type === 'leanto' ? 1 : 0.7) : carries(d), level = TARP[taut ? 'taut' : 'loose'] * k * loud, rate = 0.84 + 0.2 * k, p = hung.run.src.playbackRate;
  if (gust && gust !== seen) {
    seen = gust; const over = Math.max(t + 0.05, gust.at(there.x)), hard = k * gust.hard;
    if (over < t + 6) {
      // It fills as the gust comes, works hardest under the height of it, and hangs slack behind it.
      const o = hung.run.out.gain, from = Math.max(t, over - gust.rise); o.setTargetAtTime(level * 1.5, from, gust.rise / 2.5); o.setTargetAtTime(level * 0.4, over + 0.35, 0.6); p.setTargetAtTime(rate * 1.13, from, gust.rise / 2.5); p.setTargetAtTime(rate * 0.93, over + 0.35, 0.6); hung.busy = over + 2.4; hung.run.was = level * 0.4;
      const many = taut ? (Math.random() < 0.3 * hard ? 1 : 0) : Math.round(hard * (0.6 + 2 * Math.random()));
      for (let i = 0; i < many && claim(400); i++) shoot(ctx, made(ctx, 'tarp-cracks', cracks), hung.to, Math.max(t + 0.02, over - 0.25 + 0.75 * Math.random()), TARP.crack * loud * (0.35 + 0.65 * Math.random()) * (0.5 + 0.5 * hard) * (taut ? 0.55 : 1), (taut ? 1.25 : 1) * (0.88 + 0.24 * Math.random()), SNAP * Math.floor(Math.random() * CRACKS), SNAP);
      if (Math.random() < (taut ? 0.6 : 0.25) * hard && claim(700)) shoot(ctx, made(ctx, 'tarp-creaks', creaks), hung.to, Math.max(t + 0.02, over - 0.2), TARP.creak * loud * (0.6 + 0.4 * Math.random()), 0.85 + 0.3 * Math.random(), CREAK * Math.floor(Math.random() * CREAKS), CREAK);
    }
  }
  if (t > hung.busy) { hung.run.level(level, 0.9); p.setTargetAtTime(rate, t, 0.9); }
}
