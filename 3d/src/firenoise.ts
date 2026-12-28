import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { sound } from '../../src/ui/sound';
import { fireFall } from '../../src/ui/sound-mix';
import { burnOf } from './burning';
import { roarOf } from './chimney';
import { rand } from './kit';
import { any, burst, on, tone } from './noises';
import { rec } from './clips';
import type { Inside } from './recordings';

/**
 * What fire sounds like when it isn't burning as it should: the wet hiss of green wood and its pops (#291), a ferro rod and a bow drill (#297), and a
 * chimney that roars and burns, coughs, is swept or smothered (#298). Made in code, and played through the shared sound's own volumes, as in noises.ts.
 */
const s = sound as unknown as Inside & { white: AudioBuffer; noise: AudioBuffer };

// ---------- the ones that go on: a hiss, a roar and a howl ----------

export type Bed = 'hiss' | 'roar' | 'howl';
export const RATE = 24000; const ROUND = 4;
/** One round of each, worked out sample by sample so that its end runs into its start, and as loud as any other (0.1 on average). */
export function bedRound(kind: Bed): Float32Array<ArrayBuffer> {
  const n = RATE * ROUND, d = new Float32Array(n), r = rand({ hiss: 291, roar: 298, howl: 1298 }[kind]), white = new Float32Array(n).map(() => r() * 2 - 1);
  /** The noise through a plain low filter at `hz`. Twice round, so that it comes in as it went out. */
  const low = (x: Float32Array, hz: number) => { const k = 1 - Math.exp(-2 * Math.PI * hz / RATE), y = new Float32Array(n); let v = 0; for (let i = 0; i < 2 * n; i++) y[i % n] = v += k * (x[i % n] - v); return y; };
  /** What a pipe makes of it: only what's near `hz` rings on. */
  const ring = (x: Float32Array, hz: number, q: number) => { const w = 2 * Math.PI * hz / RATE, a = Math.exp(-w / (2 * q)), b = 2 * a * Math.cos(w), y = new Float32Array(n); let y1 = 0, y2 = 0; for (let i = 0; i < 2 * n; i++) { const v = x[i % n] * (1 - a) + b * y1 - a * a * y2; y2 = y1; y1 = v; y[i % n] = v; } return y; };
  const level = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / n), even = (x: Float32Array) => { const k = 1 / (level(x) || 1); return x.map((v) => v * k); };
  if (kind === 'hiss') {
    // Water boiling out of the wood: a hiss that swells and sinks and sputters, wet little bubbles in it, and here and there an end that sings.
    const deep = low(low(white, 2100), 2100), slow = even(low(low(white, 1.1), 1.1)), spit = even(low(low(white, 14), 14));
    for (let i = 0; i < n; i++) d[i] = (white[i] - deep[i]) * 0.3 * Math.max(0.25, 1 + 0.4 * slow[(i + 9000) % n]) * Math.max(0.35, 1 + 0.45 * spit[i]);
    const soft = low(d, 6200); d.set(soft);
    for (let b = 0; b < 30 * ROUND; b++) { const hz = 700 + 1900 * r() ** 1.6, tau = (2 + r() * 3) / hz, at = Math.floor(r() * n), much = 0.05 + 0.2 * r() ** 3; let turn = 0; for (let i = 0; i < tau * 6 * RATE; i++) { const t = i / RATE; turn += 2 * Math.PI * hz * (1 + 0.12 * t / tau) / RATE; d[(at + i) % n] += much * Math.min(1, t * 900) * Math.exp(-t / tau) * Math.sin(turn); } }
    for (let b = 0; b < 3; b++) { const hz = 2500 + r() * 1100, at = Math.floor(r() * n), len = (0.35 + r() * 0.5) * RATE; let turn = 0; for (let i = 0; i < len; i++) { turn += 2 * Math.PI * hz * (1 + 0.05 * i / len + 0.012 * spit[(at + i) % n]) / RATE; d[(at + i) % n] += 0.02 * Math.sin(Math.PI * i / len) * Math.sin(turn); } }
  } else if (kind === 'roar') {
    // Air dragged up a stone pipe, faster than it likes to go: a deep shaking roar. A phone can't play the depth of it, so there's body above that too.
    const deep = even(low(low(white, 130), 130)), body = low(low(white, 620), 620), under = low(body, 170), shake = even(low(low(white, 9), 9)), slow = even(low(low(white, 1.4), 1.4));
    for (let i = 0; i < n; i++) body[i] -= under[i]; const mid = even(body);
    for (let i = 0; i < n; i++) d[i] = (deep[i] + 0.85 * mid[i]) * Math.max(0.3, 1 + 0.3 * shake[(i + 700) % n] + 0.16 * slow[(i + 30000) % n]);
  } else {
    // And burning: it howls, like an engine; three notes of the pipe, that waver together, and fire tearing over the top of it.
    const a = even(ring(white, 186, 16)), b = even(ring(white, 377, 20)), c = even(ring(white, 571, 18)), high = low(white, 2600), under = low(high, 750), tear = even(low(low(white, 17), 17)), slow = even(low(low(white, 0.9), 0.9));
    for (let i = 0; i < n; i++) d[i] = (0.9 * a[i] + 0.85 * b[i] + 0.4 * c[i]) * Math.max(0.35, 1 + 0.3 * slow[i]) + 2.6 * (high[i] - under[i]) * Math.max(0.1, 1 + 0.7 * tear[i]);
  }
  let k = 0.1 / level(d); for (let i = 0; i < n; i++) d[i] = 0.6 * Math.tanh(d[i] * k / 0.6); // no lone peaks
  k = 0.1 / level(d); for (let i = 0; i < n; i++) d[i] *= k;
  return d;
}
/** How loud each gets at its loudest. The hiss is under the fire's own crackle; a chimney on fire is over everything. */
export const LEVEL: Record<Bed, number> = { hiss: 0.075, roar: 0.62, howl: 0.42 };

const rounds = new Map<Bed, AudioBuffer>(), beds = new Map<Bed, { ctx: AudioContext; src: AudioBufferSourceNode; out: GainNode; tone: BiquadFilterNode; was: number }>();
/** Bring one of them to this loudness (0..1 of its most), begun if it isn't going and ended if it's to be silent. `open`: how much of the top of it you hear, Hz. */
export function bed(kind: Bed, level: number, open = 12000, secs = 0.6) {
  const b = beds.get(kind), want = LEVEL[kind] * level;
  if (level < 0.004) { if (b) end(kind); return; }
  const ctx = on();
  if (!ctx) return;
  if (b) { if (Math.abs(b.was - want) > 0.0005) { b.out.gain.setTargetAtTime(want, ctx.currentTime, secs); b.was = want; } b.tone.frequency.setTargetAtTime(open, ctx.currentTime, secs); return; }
  if (!rounds.has(kind)) { const d = bedRound(kind), a = ctx.createBuffer(1, d.length, RATE); a.getChannelData(0).set(d); rounds.set(kind, a); }
  const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), out = ctx.createGain(), t = ctx.currentTime;
  src.buffer = rounds.get(kind)!; src.loop = true; tone.type = 'lowpass'; tone.Q.value = 0.3; tone.frequency.setValueAtTime(open, t);
  out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(want, t, secs); src.connect(tone).connect(out).connect(kind === 'hiss' ? s.fireOut : s.amb); src.start(t, Math.random() * ROUND);
  beds.set(kind, { ctx, src, out, tone, was: want }); s.mark(`fire:${kind}`);
}
function end(kind: Bed) {
  const b = beds.get(kind); if (!b) return;
  beds.delete(kind); const t = b.ctx.currentTime;
  if (b.ctx.state !== 'running') { b.out.disconnect(); b.src.stop(t); return; } // the clock stands still: gone before it goes on
  b.out.gain.cancelScheduledValues(t); b.out.gain.setTargetAtTime(0, t, 0.25); b.src.stop(t + 1.4);
}
/** You're out of hearing, or the run is over: they all die away. */
export function hushFires() { for (const k of [...beds.keys()]) end(k); }

/** The fire you hear, as the shared sound picks it: the nearest that's burning. */
export function nearFire(g: Game): { st: Structure; d: number } | null {
  let near: { st: Structure; d: number } | null = null;
  for (const st of g.s.structures) { if (st.type !== 'campfire' || !st.built || st.fuel <= 0) continue; const d = Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y); if (!near || d < near.d) near = { st, d }; }
  return near;
}
/** A chimney that roars, as you hear it: how loud (0..1), whether it howls as well, and how much of the top of it gets to you. All of it in the room under it; from outside, by how far off you are. */
export function flueHeard(g: Game, inside: boolean): { roar: number; howl: number; open: number } {
  const here = g.shelterHere(); let roar = 0, howl = 0, open = 400;
  for (const c of g.s.structures) {
    const k = c.type === 'cabin' ? roarOf(c, g.s.minute) : 0; if (!k) continue;
    const home = here === c, far = Math.hypot(c.x + 0.5 - g.s.x, c.y + 0.5 - g.s.y), near = home ? 1 : inside ? 0.12 : 0.75 / (1 + (far / 7) ** 2) * Math.max(0, 1 - far / 45), l = k * near; if (l <= roar) continue;
    roar = l; howl = c.flue !== undefined ? near : 0; open = c.flue !== undefined ? (home ? 4200 : 2600) : 320 + 900 * k;
  }
  return { roar, howl, open };
}

// ---------- the ones that come and go ----------

/** A pocket of pitch goes off in green wood: a hard dry crack, and a patter of sparks. `k`: how big, `near`: how much of it gets to you (fireFall). */
export function pop(k: number, near: number) {
  const ctx = on(); if (!ctx || near * k < 0.02) return;
  if (rec('pop', { gain: (0.25 + 0.3 * k) * near, rate: 1.05 - 0.2 * k, stray: 0.15, out: s.fireOut, echo: 0 })) { for (let i = 0, late = 0.06; i < 2 + 3 * k; i++, late += any(0.03, 0.12)) rec('pop', { gain: any(0.03, 0.09) * near, rate: 1.5, stray: 0.2, late, out: s.fireOut, echo: 0 }); s.mark('fire:pop'); return; }
  const t = ctx.currentTime, out = s.fireOut, g = k * near;
  burst(ctx, out, t, 0.02, 'highpass', 1900, 1500, 0.8, 0.3 * g, 0.0008); burst(ctx, out, t, 0.05, 'bandpass', any(1100, 1700), 700, 1.2, 0.34 * g, 0.001); tone(ctx, out, t, any(420, 620), 170, 0.05, 0.12 * g);
  for (let i = 0, at = 0.05; i < 3 + 5 * k; i++, at += any(0.015, 0.07)) burst(ctx, out, t + at, 0.01, 'bandpass', any(2800, 6400), 3000, 4, any(0.05, 0.16) * g, 0.0008);
  s.mark('fire:pop');
}
/** A match on the box, and the flare of it. */
export function match() {
  const ctx = on(); if (!ctx) return; if (rec('match', { gain: 0.1, echo: 0, claim: false })) { s.mark('strike:match'); return; } const t = ctx.currentTime, out = s.fx;
  burst(ctx, out, t, 0.15, 'bandpass', 3000, 5200, 1.1, 0.09, 0.03); burst(ctx, out, t + 0.12, 0.5, 'bandpass', 1500, 520, 0.7, 0.085, 0.03); burst(ctx, out, t + 0.12, 0.3, 'highpass', 4200, 3000, 0.7, 0.03, 0.02); s.mark('strike:match');
}
/** Steel down a ferro rod, and the sizzle of what flies off it. `left`: how much of the rod there is, 0..1; a thin one scrapes higher and gives little. */
export function scrape(left: number) {
  const ctx = on(); if (!ctx) return; if (rec('ferro', { gain: 0.12, rate: 1 + 0.25 * (1 - left), echo: 0.08, claim: false })) { s.mark('strike:rod'); return; } const t = ctx.currentTime, out = s.fx, k = any(0.94, 1.06), hz = (2500 + 1300 * (1 - left)) * k;
  burst(ctx, out, t, 0.17, 'bandpass', hz, hz * 1.7, 2.6, 0.3, 0.035); burst(ctx, out, t + 0.01, 0.14, 'bandpass', hz * 2.1, hz * 2.9, 4, 0.16, 0.03); tone(ctx, out, t + 0.03, hz * 1.52, hz * 1.75, 0.11, 0.006);
  const fly = 0.25 + 0.75 * left; burst(ctx, out, t + 0.12, 0.12 + 0.3 * fly, 'highpass', 5200, 6800, 0.7, 0.055 * fly, 0.012);
  for (let i = 0; i < 6 * fly; i++) burst(ctx, out, t + any(0.14, 0.42), 0.008, 'bandpass', any(4200, 8200), 5000, 5, any(0.04, 0.12) * fly, 0.0008); s.mark('strike:rod');
}
/** One stroke of the bow, `out` or back, `p` of the way to an ember: dry wood rasping on dry wood, and the spindle's squeak, which climbs as it's driven harder. */
export function drillStroke(away: boolean, p: number, n: number) {
  const ctx = on(); if (!ctx) return; const t = ctx.currentTime, out = s.fx, len = 0.33 - 0.13 * p, hz = (away ? 520 : 440) * (1 + 0.25 * p) * any(0.96, 1.04), f = (away ? 1020 : 880) * (1 + 0.3 * p) * any(0.98, 1.02);
  burst(ctx, out, t, len, 'bandpass', hz, hz * 1.3, 1.5, 0.32 + 0.16 * p, 0.07, s.noise); burst(ctx, out, t, len, 'bandpass', 1900 * (1 + 0.3 * p), 2400, 1.1, 0.03 + 0.035 * p, 0.06);
  // Not every stroke squeaks alike; dry, and never a clean note.
  const much = (n * 7 % 5 === 0 ? 0.35 : 1) * any(0.6, 1); burst(ctx, out, t + 0.02, len * 0.9, 'bandpass', f, f * (away ? 1.14 : 0.93), 34, 0.5 * much, 0.05); burst(ctx, out, t + 0.02, len * 0.8, 'bandpass', f * 2.03, f * 2.03 * (away ? 1.12 : 0.94), 38, 0.3 * much, 0.05); if (away && !n) s.mark('strike:drill');
}
/** One breath of somebody working hard: out through the mouth, and in. */
export function pant(k: number) {
  const ctx = on(); if (!ctx || rec('breath', { gain: 0.03 + 0.045 * k, late: 0.05, echo: 0 })) return; const t = ctx.currentTime + 0.05, out = s.fx;
  burst(ctx, out, t, 0.4, 'bandpass', 1050, 620, 0.9, 0.024 + 0.04 * k, 0.12); burst(ctx, out, t + 0.44, 0.3, 'bandpass', 1500, 1950, 1.1, 0.012 + 0.022 * k, 0.13);
}
/** A bough broom shoved up a chimney, or dragged down: a stiff scrape, hollow in the pipe, and what it brings down with it. */
export function brush(up: boolean) {
  const ctx = on(); if (!ctx) return; if (rec('bough', { gain: 0.12, rate: up ? 1.1 : 0.9 })) { rec('scoop', { gain: up ? 0.05 : 0.11, late: 0.25 }); s.mark('chimney:brush'); return; } const t = ctx.currentTime, out = s.fx, a = any(0.93, 1.07);
  burst(ctx, out, t, 0.36, 'bandpass', (up ? 1250 : 2100) * a, (up ? 2300 : 1150) * a, 0.9, 0.12, 0.09); burst(ctx, out, t, 0.34, 'bandpass', 330 * a, 420, 3.2, 0.42, 0.1, s.noise);
  for (let i = 0, n = up ? 4 : 11; i < n; i++) burst(ctx, out, t + 0.22 + any(0, up ? 0.3 : 0.6), any(0.012, 0.03), 'bandpass', any(1300, 4200), 1200, 2.5, any(0.03, 0.12), 0.001);
  if (!up) tone(ctx, out, t + any(0.3, 0.5), 150, 80, 0.12, 0.05); s.mark('chimney:brush');
}
/** Snow, or wet earth, on a fire: the thump of it, a great rush of steam, and the coals cracking under it. */
export function douse(k: number) {
  const ctx = on(); if (!ctx) return; if (rec('hiss', { gain: 0.2 * k, claim: false })) { rec('snowslump', { gain: 0.14, late: 0 }); rec('settle', { gain: 0.1 * k, late: 0.35 }); s.mark('chimney:douse'); return; } const t = ctx.currentTime, out = s.fx;
  tone(ctx, out, t, 110, 58, 0.18, 0.13); burst(ctx, out, t, 0.2, 'lowpass', 700, 260, 0.6, 0.4, 0.008, s.noise); burst(ctx, out, t + 0.04, 1.1 + 0.9 * k, 'bandpass', 4600, 1900, 0.5, 0.24 * k, 0.05); burst(ctx, out, t + 0.05, 0.7, 'highpass', 5200, 3800, 0.6, 0.1 * k, 0.03);
  for (let i = 0; i < 9; i++) burst(ctx, out, t + any(0.1, 1.1), 0.014, 'bandpass', any(1200, 3600), 1000, 3, any(0.05, 0.2) * k, 0.001); s.mark('chimney:douse');
}
/** Logs dragged apart, and ash raked over them. */
export function rake() {
  const ctx = on(); if (!ctx) return; if (rec('rake', { gain: 0.13 })) { rec('settle', { gain: 0.07, late: 0.4 }); s.mark('hearth:rake'); return; } const t = ctx.currentTime, out = s.fx;
  burst(ctx, out, t, 0.42, 'bandpass', 1500, 850, 0.9, 0.09, 0.08); burst(ctx, out, t, 0.36, 'bandpass', 420, 300, 1.4, 0.3, 0.07, s.noise); tone(ctx, out, t + 0.05, 260, 200, 0.07, 0.05); tone(ctx, out, t + any(0.2, 0.28), 330, 250, 0.05, 0.03); burst(ctx, out, t + 0.3, 0.5, 'highpass', 3600, 2600, 0.7, 0.022, 0.1); s.mark('hearth:rake');
}
/** The chimney coughs: a soft heavy push of air out of the hearth. */
export function cough() {
  const ctx = on(); if (!ctx) return; const t = ctx.currentTime, out = s.fx;
  tone(ctx, out, t, 78, 40, 0.34, 0.16); burst(ctx, out, t, 0.75, 'lowpass', 520, 150, 0.7, 0.6, 0.06, s.noise); burst(ctx, out, t + 0.05, 0.9, 'bandpass', 900, 420, 0.7, 0.04, 0.16); s.mark('chimney:cough');
}

let done = false;
/** Have the shared sound's fire burn as its wood does, and its chimneys roar. Called once, before useRecordings, so that the recorded fire is thinned with the rest. */
export function useFireNoises() {
  if (done) return;
  done = true;
  const update = s.update.bind(s), silence = s.silence.bind(s);
  s.update = (g, playing, view) => {
    update(g, playing, view);
    if (!on()) return hushFires();
    const near = playing ? nearFire(g) : null, B = near && burnOf(near.st), k = near ? fireFall(near.d) * (view?.inside ? 1.25 : 1) : 0;
    // Green wood has less of a crackle, and no roar in it; and it hisses.
    if (B && B.dull > 0.02 && k > 0) { const f = s.fire; s.fire = { ...f, roar: f.roar * (1 - 0.6 * B.dull), popGain: f.popGain * (1 - 0.45 * B.dull), popEvery: f.popEvery * (1 + 0.8 * B.dull) }; s.roarGain.gain.setTargetAtTime(s.fire.roar, s.ctx!.currentTime, 0.6); }
    bed('hiss', B ? k * B.jets * (0.55 + 0.45 * Math.min(1, near!.st.fuel / 200)) : 0);
    const F = playing ? flueHeard(g, !!view?.inside) : { roar: 0, howl: 0, open: 400 }; bed('roar', F.roar, F.open, 1); bed('howl', F.howl, view?.inside ? 9000 : 3200, 1.2);
  };
  s.silence = () => { silence(); hushFires(); };
}
