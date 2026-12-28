import type { Game } from '../../src/sim/game';
import type { Weather } from '../../src/sim/climate';
import { sound } from '../../src/ui/sound';
import { fireFall, gustDepth } from '../../src/ui/sound-mix';
import { rand } from './kit';
import { goRound, rec } from './clips';
import { clack, type Inside } from './recordings';

/**
 * Sounds made in code for the 3D game alone, played through the shared sound's own volumes (recordings.ts reaches into it the same way): a pot
 * or pan on the fire (#279), the cabin's door and its chimney in a storm (#280), and ice being chopped (#281). The 2D game keeps what it had.
 */
const s = sound as unknown as Inside & { nextGust: number; white: AudioBuffer; noise: AudioBuffer };
/** The audio clock, if a sound started now would be heard now: not muted, not in a hidden tab, not still waiting for a tap. */
export const on = () => (s.ctx && s.enabled && s.ctx.state === 'running' ? s.ctx : null);
export const any = (a: number, b: number) => a + Math.random() * (b - a);

/** A note that slides from `hz` to `to` as it dies away. */
export function tone(ctx: AudioContext, out: AudioNode, t: number, hz: number, to: number, len: number, gain: number) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0004, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
/** A burst of noise through one filter, `rise` seconds in coming. */
export function burst(ctx: AudioContext, out: AudioNode, t: number, len: number, type: BiquadFilterType, hz: number, to: number, q: number, gain: number, rise = 0.003, buf = s.white) {
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = buf; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + rise); g.gain.exponentialRampToValueAtTime(0.0004, t + len);
  n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 1.2, len + 0.02);
}

/** The harmonica: the first bars of an old valley song, a note each time it's asked for (acts/camp.ts slides it along the lips to the same ones), and from the top again once it's been still. */
const AIR = [392, 523.3, 659.3, 659.3, 587.3, 523.3, 587.3, 523.3], UNDER = [0.841, 0.749, 0.794, 0.794, 0.667, 0.749, 0.667, 0.749]; let nth = 0, blown = -9;
export function reed(k = 0.5): boolean {
  const ctx = on(); if (!ctx) return false; const t = ctx.currentTime + 0.01; if (t - blown > 1.5) nth = 0; blown = t;
  const i = nth++ % AIR.length, len = i === AIR.length - 1 ? 0.6 : 0.27, f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 2300; f.Q.value = 0.7;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07 * k, t + 0.035); g.gain.setValueAtTime(0.07 * k, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0004, t + len); f.connect(g).connect(s.fx);
  // Two reeds a hair apart, which is what makes it waver, and a softer one of the chord below that the mouth takes in with it.
  for (const [r, loud] of [[1, 0.5], [1.004, 0.4], [UNDER[i], 0.22]] as const) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(AIR[i] * r * 0.985, t); o.frequency.linearRampToValueAtTime(AIR[i] * r, t + 0.05); q.gain.value = loud; o.connect(q).connect(f); o.start(t); o.stop(t + len + 0.03); }
  s.mark('harmonica'); return true;
}

// ---------- #279 a pot or pan on the fire ----------

export type Pot = 'boil' | 'sizzle' | 'spit';
/** What a job at the fire is heard doing: water in a pot (or a pan) boils, food or fat in a pan sizzles, and meat on a stick only spits. Smoking, salting and baking make no sound. */
export function onTheFire(id: string, has: (item: string) => boolean): Pot | null {
  if (id === 'boil' || id === 'tea' || id === 'tea-c' || id === 'broth') return 'boil';
  if (id === 'render') return 'sizzle';
  return id !== 'cook' ? null : has('pan') ? 'sizzle' : has('pot') ? 'boil' : 'spit';
}

/** Samples a second of the rounds below, and how long they are: longer than any job is shown for. */
export const POT_RATE = 24000; const ROUND = 4;
/** One round of a boil or a sizzle, worked out sample by sample so that its end runs into its start: as loud as any other (0.1 on average). */
export function potRound(kind: 'boil' | 'sizzle'): Float32Array<ArrayBuffer> {
  const n = POT_RATE * ROUND, d = new Float32Array(n), r = rand(279), white = new Float32Array(n).map(() => r() * 2 - 1);
  /** The noise through a plain low filter at `hz`. Twice round, so that it comes in as it went out. */
  const low = (x: Float32Array, hz: number) => { const k = 1 - Math.exp(-2 * Math.PI * hz / POT_RATE), y = new Float32Array(n); let v = 0; for (let i = 0; i < 2 * n; i++) y[i % n] = v += k * (x[i % n] - v); return y; };
  if (kind === 'boil') {
    // A rumble, and over it bubbles by the dozen: each a short note that climbs as it shrinks, the big ones low and few.
    low(low(white, 420), 420).forEach((v, i) => { d[i] = v * 0.7; });
    for (let b = 0; b < 62 * ROUND; b++) {
      const hz = 320 * Math.pow(2, r() ** 1.2 * 2.4), tau = (3.2 + r() * 3) / hz, len = Math.ceil(tau * 6 * POT_RATE), at = Math.floor(r() * n), much = (0.15 + 0.6 * r() ** 2) * Math.pow(500 / hz, 0.3); let turn = 0;
      for (let i = 0; i < len; i++) { const t = i / POT_RATE; turn += 2 * Math.PI * hz * (1 + 0.07 * t / tau) / POT_RATE; d[(at + i) % n] += much * Math.min(1, t * 700) * Math.exp(-t / tau) * Math.sin(turn); }
    }
  } else {
    // Fat: a thin steady hiss that comes and goes, made of countless tiny pops, with a bigger one now and then.
    const slow = low(low(white, 5), 5);
    for (let i = 0; i < n; i++) d[i] = white[(i * 7 + 11) % n] * 0.16 * Math.max(0.3, 1 + slow[i] * 26);
    const pops = (many: number, from: number, to: number, much: number) => { for (let b = 0; b < many * ROUND; b++) { const tau = (from + r() * (to - from)) * POT_RATE, at = Math.floor(r() * n), a = much * (0.15 + 0.85 * r() ** 3); for (let i = 0; i < tau * 6; i++) d[(at + i) % n] += a * Math.min(1, i / 6) * Math.exp(-i / tau) * (r() * 2 - 1); } };
    pops(320, 0.0004, 0.0014, 0.9); pops(7, 0.005, 0.016, 0.75);
    const deep = low(d, 2300); for (let i = 0; i < n; i++) d[i] -= deep[i];
  }
  const level = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / n);
  let k = 0.1 / level(d); for (let i = 0; i < n; i++) d[i] = 0.6 * Math.tanh(d[i] * k / 0.6); // no lone peaks
  k = 0.1 / level(d); for (let i = 0; i < n; i++) d[i] *= k;
  return d;
}
const rounds = new Map<Pot, AudioBuffer>();
/** How loud each is right by a burning fire: under its crackle. */
export const POT_LEVEL = { boil: 0.062, sizzle: 0.05, spit: 0.04 };

/** How much of that is right for this fire, `dist` tiles off: it falls away as the fire's own sound does, and over a dying fire or coals, which hardly crackle, the pot only simmers. */
export const underFire = (fuel: number, coals: number, dist: number) => fireFall(dist) * (fuel > 30 ? 1 : fuel > 0 ? 0.6 : 0.4 * Math.min(1, coals / 90));

/** Put a pot or pan on, for a job shown for `secs`: heard at the fire, and as loud as goes with it (`near`, underFire). It ends by itself; what comes back ends it sooner. */
export function simmer(kind: Pot, near: number, secs: number): (() => void) | null {
  const ctx = on(), level = POT_LEVEL[kind] * near;
  if (!ctx || !(level > 0)) return null;
  const t = ctx.currentTime, out = ctx.createGain(); let end = t + secs + 0.7, src: { stop(t: number): void };
  if (kind === 'spit') {
    // Meat on a stick: a drop of fat in the fire, at most, and more often none.
    if (Math.random() > 0.45 || !s.claim(secs * 1000)) return null;
    const at = t + any(0.1, Math.max(0.15, secs - 0.25)), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = any(3400, 5200); f.Q.value = 1.1; end = at + 0.22;
    out.gain.setValueAtTime(0, t); out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(level, at + 0.004); out.gain.linearRampToValueAtTime(level * 0.3, at + 0.03); out.gain.linearRampToValueAtTime(level * 0.55, at + 0.05); out.gain.exponentialRampToValueAtTime(0.0002, at + 0.2);
    const n = ctx.createBufferSource(); src = n; n.buffer = s.white; n.connect(f).connect(out).connect(s.fireOut); n.start(at, Math.random(), 0.22);
  } else {
    const real = goRound(kind, out, any(0.95, 1.05));
    if (!real && !rounds.has(kind)) { const d = potRound(kind), b = ctx.createBuffer(1, d.length, POT_RATE); b.getChannelData(0).set(d); rounds.set(kind, b); }
    // Neither end of it clicks: it swells in from nothing, and dies away as the job is done.
    out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(level, t, 0.07); out.gain.setTargetAtTime(0, t + secs, 0.12);
    out.connect(s.fireOut); if (real) src = real; else { const n = ctx.createBufferSource(); src = n; n.buffer = rounds.get(kind)!; n.loop = true; n.playbackRate.value = any(0.95, 1.05); n.connect(out); n.start(t, Math.random() * ROUND); }
    src.stop(end);
  }
  s.mark(`pot:${kind}`);
  let over = false;
  return () => {
    if (over) return;
    over = true; const now = ctx.currentTime;
    if (now >= end) return;
    if (ctx.state !== 'running') { out.disconnect(); src.stop(now); return; } // the clock stands still: gone before it goes on
    if (now >= t + secs) return; // dying away already
    out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0, now, 0.1); src.stop(now + 0.6);
  };
}

// ---------- #280 the cabin's door, and its chimney ----------

/** The cabin's door: split boards meeting a log frame, deep and heavy, and the latch rattling after; or lifted off it, a much lighter knock. `late`: seconds from now. */
export function door(shut: boolean, late = 0) {
  const ctx = on();
  if (!ctx) return;
  const t = ctx.currentTime + 0.01 + late, k = any(0.95, 1.05), out = s.fx;
  if (rec(shut ? 'doorshut' : 'dooropen', { gain: shut ? 0.24 : 0.14, late, echo: 0.2, claim: false })) { if (shut) rec('latch', { gain: 0.07, late: late + 0.16 }); s.mark(shut ? 'door:shut' : 'door:open'); return; }
  const latch = (at: number, gain: number) => { burst(ctx, out, t + at, 0.03, 'bandpass', any(1700, 2500), 1500, 5, gain, 0.001); tone(ctx, out, t + at, 640 * k, 560 * k, 0.03, gain * 0.35); };
  const soft = (hz: number) => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.connect(out); return f; }; // boards, not a stick
  if (shut) {
    tone(ctx, out, t, 96 * k, 64 * k, 0.34, 0.1); tone(ctx, out, t, 168 * k, 142 * k, 0.24, 0.074); tone(ctx, out, t, 311 * k, 282 * k, 0.15, 0.052); tone(ctx, out, t, 498 * k, 470 * k, 0.09, 0.03);
    if (!clack(ctx, soft(1500), t, 0.13, 0.5)) burst(ctx, out, t, 0.12, 'bandpass', 620, 330, 0.7, 0.43, 0.003, s.noise);
    latch(0.07, 0.05); latch(any(0.115, 0.13), 0.032); latch(any(0.18, 0.2), 0.016);
  } else {
    latch(0, 0.045); latch(0.05, 0.026);
    tone(ctx, out, t + 0.06, 128 * k, 98 * k, 0.16, 0.045); tone(ctx, out, t + 0.06, 246 * k, 222 * k, 0.1, 0.036); if (!clack(ctx, soft(1800), t + 0.06, 0.06, 0.62)) burst(ctx, out, t + 0.06, 0.09, 'bandpass', 720, 420, 0.7, 0.3, 0.005, s.noise);
  }
  s.mark(shut ? 'door:shut' : 'door:open');
}

/** Whether a cabin's chimney howls in this weather, and how: the share of the gusts that set it off, and how loud (0..1). Seldom and faint on a windy day; more, and more so out in the open, in a blizzard. */
export function chimneyHowl(w: Weather, open: number, hearth: boolean): { odds: number; level: number } | null {
  if (!hearth || (w !== 'wind' && w !== 'blizzard')) return null;
  const k = gustDepth(w, open);
  return w === 'blizzard' ? { odds: 0.4, level: 0.7 + 0.43 * k } : { odds: 0.07, level: 0.35 + 0.6 * k };
}
/** How loud it gets at its loudest: under the wind at the walls, and no louder than the roof groans. */
export const HOWL = 0.3;
let howl: { ctx: AudioContext; out: GainNode; src: AudioBufferSourceNode; end: number } | null = null;
/** The wind across the top of the flue: breath more than a voice, low and hollow, which climbs a little as the gust swells and sinks away in the lull after it. */
export function moan(level: number) {
  const ctx = on(), t = ctx?.currentTime ?? 0;
  if (!ctx || (howl && t < howl.end)) return;
  const src = ctx.createBufferSource(), out = ctx.createGain(), hz = any(128, 146), top = t + any(1.3, 1.9), end = top + 3.2; src.buffer = s.noise; src.loop = true; src.playbackRate.value = any(0.82, 1.1);
  out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(HOWL * level * any(0.75, 1), t + 0.2, 0.5); out.gain.setTargetAtTime(0, top, 0.6);
  src.connect(out);
  for (const [n, q, much] of [[1, 15, 1], [2.04, 17, 0.85], [3.1, 13, 0.6]] as const) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.Q.value = q; g.gain.value = much;
    f.frequency.setValueAtTime(hz * n, t); f.frequency.setTargetAtTime(hz * n * 1.17, t + 0.2, 0.6); f.frequency.setTargetAtTime(hz * n * 0.94, top, 0.8);
    out.connect(f).connect(g).connect(s.amb); // down the flue, into the room: not through the walls
  }
  src.start(t, Math.random()); src.stop(end);
  howl = { ctx, out, src, end }; s.mark('chimney');
}
/** You've gone out, or the run is over: it dies away. */
export function hushChimney() {
  if (!howl) return;
  const { ctx, out, src, end } = howl, t = ctx.currentTime; howl = null;
  if (t >= end) return;
  if (ctx.state !== 'running') { out.disconnect(); src.stop(t); return; }
  out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, 0.12); src.stop(t + 0.7);
}

// ---------- #281 chopping ice ----------

/** One chop at the ice: a hard bright crack with a glassy ring in it, little body under it, and splinters skittering off over the ice. */
export function chip() {
  const ctx = on();
  if (!ctx || rec('icechop', { gain: 0.24, echo: 0.5 })) return;
  const t = ctx.currentTime, out = s.fx, k = any(0.92, 1.1);
  burst(ctx, out, t, 0.035, 'highpass', 3600 * k, 3000, 0.9, 0.125, 0.001); burst(ctx, out, t + any(0.008, 0.014), 0.05, 'bandpass', 5200 * k, 3600, 2, 0.09, 0.001);
  tone(ctx, out, t, 2350 * k, 2200 * k, 0.06, 0.018); tone(ctx, out, t, 3710 * k, 3600 * k, 0.04, 0.012); tone(ctx, out, t, 330 * k, 210, 0.07, 0.08);
  for (let i = 0, at = any(0.055, 0.08), n = 5 + Math.floor(Math.random() * 4); i < n; i++, at += any(0.02, 0.05) * (1 + i * 0.12)) burst(ctx, out, t + at, 0.014, 'bandpass', any(5200, 9200), 5000, 7, 0.3 * any(0.4, 1) * (1 - i / (n + 2)), 0.001);
}

/** Water welling up through a hole just opened: one short slosh, a smaller lap after it, and a bubble or two. */
export function slosh() {
  const ctx = on();
  if (!ctx) return;
  if (rec('slosh', { gain: 0.16, late: 0.06, echo: 0.1 })) { rec('icescoop', { gain: 0.09, late: 0.5 }); s.mark('ice:slosh'); return; }
  const t = ctx.currentTime + 0.06, out = s.fx;
  burst(ctx, out, t, 0.42, 'bandpass', 980, 300, 1.1, 0.36, 0.05, s.noise); burst(ctx, out, t + 0.02, 0.3, 'bandpass', 2300, 1100, 0.9, 0.012, 0.06);
  burst(ctx, out, t + 0.36, 0.42, 'bandpass', 480, 760, 1.3, 0.18, 0.14, s.noise);
  for (const at of [any(0.12, 0.18), any(0.26, 0.34), any(0.44, 0.6)]) { const hz = any(300, 480); tone(ctx, out, t + at, hz, hz * 1.7, 0.07, 0.02); }
  s.mark('ice:slosh');
}
const THROUGH = new Set(['icehole', 'shorehole', 'rechip']);
/** The holes that are open water now. */
export const openHoles = (g: Game): Set<number> => new Set(g.s.iceHoles.filter((h) => g.holeOpen(h)));
/** Whether that job broke through to water: there's a hole open that wasn't. Not if it was broken off, or the shelf gave way. */
export const brokeThrough = (id: string, g: Game, was: Set<number>): boolean => THROUGH.has(id) && [...openHoles(g)].some((h) => !was.has(h));

let done = false;
/** Hand the shared sound its ice, and have the chimney follow its gusts. Called once, after useRecordings. */
export function useNoises() {
  if (done) return;
  done = true;
  const work = s.work.bind(s), update = s.update.bind(s), silence = s.silence.bind(s);
  s.work = (kind, edge) => (kind === 'ice' ? chip() : work(kind, edge));
  s.update = (g, playing, view) => {
    const gust = s.nextGust; update(g, playing, view);
    const h = playing && view?.inside ? chimneyHowl(g.climate.weather, view.open ?? 0.5, g.shelterHere()?.type === 'cabin') : null; // every cabin has its hearth and chimney
    if (!h) hushChimney(); else if (s.nextGust !== gust && Math.random() < h.odds) moan(h.level);
  };
  s.silence = () => { silence(); hushChimney(); };
}
