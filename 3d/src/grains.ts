import { rand } from './kit';

/**
 * Small sounds worked out in code, sample by sample: rounds, which go on without a seam, and strips, which are a few takes laid end to end, one of them
 * played at a time. Each is made once, the first time it's wanted, and kept. All its filters are in the making, so that playing one is a source and its
 * loudness and nothing more: as little as a sound can cost a phone. Wind over open ground, tarps, logs and skim ice are made of them.
 */
export type Wave = Float32Array<ArrayBuffer>;
/** Samples a second: enough for all but the very top of what's heard. */
export const RATE = 24000;

export const noise = (n: number, r: () => number): Wave => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1; return d; };
/** Only what's below `hz`, by a plain filter. It has been over the end already when it begins, so that it comes in as it goes out and there's no seam. */
export function low(x: Wave, hz: number): Wave { const n = x.length, k = 1 - Math.exp(-2 * Math.PI * hz / RATE), y = new Float32Array(n); let v = 0; for (let i = n - Math.min(n, Math.ceil(1.5 * RATE / hz)); i < n; i++) v += k * (x[i] - v); for (let i = 0; i < n; i++) y[i] = v += k * (x[i] - v); return y; }
/** What something stretched or hollow makes of it: only what's near `hz` rings on. No seam either. */
export function ring(x: Wave, hz: number, q: number): Wave {
  const n = x.length, w = 2 * Math.PI * hz / RATE, a = Math.exp(-w / (2 * q)), b = 2 * a * Math.cos(w), y = new Float32Array(n); let y1 = 0, y2 = 0;
  for (let i = -Math.min(n, Math.ceil(2.5 * q * RATE / hz)); i < n; i++) { const v = x[i < 0 ? i + n : i] * (1 - a) + b * y1 - a * a * y2; y2 = y1; y1 = v; if (i >= 0) y[i] = v; }
  return y;
}
/** Something that comes and goes some `hz` times a second, by chance: about 1 either way, a value for every STEP samples, and no seam. */
export const STEP = 48;
export function wander(n: number, hz: number, r: () => number): Wave { const m = Math.ceil(n / STEP), x = noise(m, r); return even(low(low(x, hz * STEP), hz * STEP)); }
/** One average loudness for all of it. */
export function even(x: Wave, to = 1): Wave { let e = 0; for (const v of x) e += v * v; const k = to / (Math.sqrt(e / x.length) || 1); for (let i = 0; i < x.length; i++) x[i] *= k; return x; }
/** As loud as 0.1 through its loudest twentieth of a second, however long the rest of it is. */
export function top(x: Wave): Wave {
  const w = RATE / 20; let most = 1e-12; for (let i = 0; i < x.length; i += w) { let e = 0; const z = Math.min(x.length, i + w); for (let j = i; j < z; j++) e += x[j] * x[j]; most = Math.max(most, e / w); }
  const k = 0.1 / Math.sqrt(most); for (let i = 0; i < x.length; i++) x[i] *= k; return x;
}
/** `takes` of them end to end, each `secs` long and as loud as the next, dying away before the next begins. */
export function strip(takes: number, secs: number, seed: number, make: (d: Wave, r: () => number, nth: number) => void): Wave {
  const n = Math.round(secs * RATE), all = new Float32Array(n * takes), out = Math.round(n * 0.12);
  for (let i = 0; i < takes; i++) { const d = new Float32Array(n); make(d, rand(seed + i * 977), i); for (let j = 0; j < out; j++) d[n - 1 - j] *= j / out; all.set(top(d), i * n); }
  return all;
}
/** Something struck: a note that dies away in `tau` seconds, from second `at` of `d` on. */
export function struck(d: Wave, at: number, hz: number, tau: number, much: number) {
  const from = Math.round(at * RATE), n = Math.min(d.length - from, Math.ceil(tau * 7 * RATE)), w = 2 * Math.PI * hz / RATE; for (let i = 0; i < n; i++) d[from + i] += much * Math.min(1, i / 5) * Math.exp(-i / RATE / tau) * Math.sin(w * i);
}
/** The knock itself: a grain of noise that dies away in `tau` seconds. `dull` 0..1: how much of its top is gone. */
export function grit(d: Wave, r: () => number, at: number, tau: number, much: number, dull = 0) {
  const from = Math.round(at * RATE), n = Math.min(d.length - from, Math.ceil(tau * 7 * RATE)), k = 1 - 0.94 * dull; let v = 0; for (let i = 0; i < n; i++) { v += k * (r() * 2 - 1 - v); d[from + i] += much * Math.min(1, i / 3) * Math.exp(-i / RATE / tau) * v; }
}

const kept = new Map<string, AudioBuffer>();
/** The one called `name`, made now if it hasn't been. */
export function made(ctx: BaseAudioContext, name: string, make: () => Wave): AudioBuffer {
  let b = kept.get(name); if (!b) { const d = make(); b = ctx.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); kept.set(name, b); }
  return b;
}
/** For tests: what a buffer is called. */
export const nameOf = (b: unknown) => [...kept].find(([, k]) => k === b)?.[0];

/** Play one, or `secs` of it from second `from`, once. */
export function shoot(ctx: BaseAudioContext, b: AudioBuffer, out: AudioNode, at: number, gain: number, rate = 1, from = 0, secs?: number): AudioBufferSourceNode {
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g).connect(out); if (secs) src.start(at, from, secs); else src.start(at); return src;
}
/** One that goes round and round, silent until it's told how loud. */
export class Round {
  readonly src: AudioBufferSourceNode; readonly out: GainNode; was = 0;
  constructor(readonly ctx: AudioContext, b: AudioBuffer, to: AudioNode, rate = 1) {
    this.src = ctx.createBufferSource(); this.out = ctx.createGain(); this.src.buffer = b; this.src.loop = true; this.src.playbackRate.value = rate; this.out.gain.value = 0;
    this.src.connect(this.out).connect(to); this.src.start(0, Math.random() * b.duration);
  }
  level(v: number, secs: number) { if (Math.abs(v - this.was) > 0.02 * Math.max(v, this.was)) { this.out.gain.setTargetAtTime(v, this.ctx.currentTime, secs); this.was = v; } }
  /** It dies away and is let go; or at once, if the clock stands still and it would only be heard when it goes on. */
  end(secs = 0.4) {
    const t = this.ctx.currentTime; if (this.ctx.state !== 'running') { this.out.disconnect(); this.src.stop(t); return; }
    this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, secs); this.src.stop(t + secs * 7);
  }
}
