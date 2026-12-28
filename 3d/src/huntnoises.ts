import type { Game } from '../../src/sim/game';
import { sound } from '../../src/ui/sound';
import type { Broke } from './quiver';
import { rec } from './clips';
import { clack, type Inside } from './recordings';

/** The sounds of the hunt and its hides, made in code (noises.ts has the way of it): a shaft that breaks (#290), a wet knife (#295), hides scraped and worked (#296), and wolves nearer in when there's a kill lying out. */
const s = sound as unknown as Inside & { white: AudioBuffer; noise: AudioBuffer };
const on = () => (s.ctx && s.enabled && s.ctx.state === 'running' ? s.ctx : null);
const any = (a: number, b: number) => a + Math.random() * (b - a);
function tone(ctx: AudioContext, out: AudioNode, t: number, hz: number, to: number, len: number, gain: number, rise = 0.003, kind: OscillatorType = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = kind;
  o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + rise); g.gain.exponentialRampToValueAtTime(0.0004, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
function burst(ctx: AudioContext, out: AudioNode, t: number, len: number, type: BiquadFilterType, hz: number, to: number, q: number, gain: number, rise = 0.003, buf = s.white) {
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = buf; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + rise); g.gain.exponentialRampToValueAtTime(0.0004, t + len);
  n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 1.2, len + 0.02);
}

/** An arrow breaking, a way off: on stone a hard tick and the dry crack of the shaft with it, on wood a knock and the crack; then the loose end coming down. */
export function snap(on_: Broke) {
  const ctx = on(); if (!ctx) return;
  const t = ctx.currentTime + 0.02, out = s.fx, k = any(0.94, 1.07);
  if (on_ === 'rock') { tone(ctx, out, t, 3150 * k, 2900 * k, 0.05, 0.03, 0.001); tone(ctx, out, t, 1240 * k, 1080 * k, 0.045, 0.05, 0.001); burst(ctx, out, t, 0.02, 'bandpass', 4200, 2600, 1.2, 0.16, 0.001); }
  else if (!clack(ctx, out, t, 0.1, 0.9)) tone(ctx, out, t, 330 * k, 240 * k, 0.08, 0.12, 0.002);
  // The wood lets go in two or three close cracks, not one.
  if (rec('snap', { gain: 0.13, rate: 1.45, late: 0.03, echo: 0.4 })) { rec('twig', { gain: 0.04, late: any(0.28, 0.4) }); s.mark(`snap:${on_}`); return; }
  for (const [d, g] of [[0.012, 0.2], [0.021 + any(0, 0.006), 0.15], [0.043 + any(0, 0.012), 0.07]] as const) { burst(ctx, out, t + d, 0.028, 'bandpass', any(1900, 2700), 1300, 1.4, g, 0.001); tone(ctx, out, t + d, any(820, 980), 560, 0.03, g * 0.35, 0.001); }
  for (const d of [any(0.24, 0.32), any(0.38, 0.46)]) { tone(ctx, out, t + d, any(1050, 1500), 980, 0.022, 0.018, 0.001); burst(ctx, out, t + d, 0.018, 'bandpass', 2900, 2300, 2, 0.025, 0.001); }
  s.mark(`snap:${on_}`);
}

export type Knife = 'slice' | 'flay' | 'scrape' | 'rub';
/** What a job on an animal or its hide is heard doing, whatever blade it's done with; null for any other. */
export const knifeWork = (id: string): Knife | null => (id === 'dress' || id === 'haul' ? 'slice' : id === 'skin' || id === 'skin-small' ? 'flay' : id === 'flesh' ? 'scrape' : id === 'cure' ? 'rub' : null);
/** What each is recorded as: the first there is, and what comes with it now and then. */
const CUTS: Record<Knife, [string, number, string?, number?]> = { slice: ['slice', 0.1, 'bone', 0.12], flay: ['tear', 0.09, 'slice', 0.06], scrape: ['scrape', 0.11], rub: ['rubhands', 0.08] };
/** One stroke of it. */
export function stroke(kind: Knife) {
  const ctx = on(); if (!ctx) return;
  const [of, gain, also, much] = CUTS[kind];
  if (rec(of, { gain, late: any(0.005, 0.05), echo: 0.03, vary: 0.25 })) { if (also && Math.random() < 0.22) rec(also, { gain: much, late: any(0.15, 0.35) }); s.mark(`knife:${kind}`); return; }
  const t = ctx.currentTime + any(0.005, 0.05), out = s.fx, k = any(0.9, 1.12);
  const wet = (at: number, n: number, gain: number) => { for (let i = 0; i < n; i++) { const hz = any(170, 420); tone(ctx, out, t + at + any(0, 0.22), hz, hz * any(1.5, 2.1), any(0.025, 0.05), gain * any(0.4, 1), 0.008); } };
  if (kind === 'slice') {
    // A blade drawn through what's soft and wet: a low breath of it, and little sucking sounds as it parts.
    burst(ctx, out, t, 0.26 * k, 'bandpass', 620, 1350 * k, 1.1, 0.075, 0.09); burst(ctx, out, t + 0.02, 0.24, 'lowpass', 520, 260, 0.8, 0.12, 0.06, s.noise); wet(0.06, 5, 0.03);
  } else if (kind === 'flay') {
    // The skin drawn back and the knife laid along under it: a long peeling, with small ticks as it lets go.
    burst(ctx, out, t, 0.42 * k, 'bandpass', 880, 1900 * k, 0.9, 0.05, 0.2); burst(ctx, out, t + 0.05, 0.34, 'lowpass', 420, 300, 0.7, 0.07, 0.14, s.noise); for (let i = 0; i < 7; i++) burst(ctx, out, t + any(0.05, 0.36), 0.012, 'bandpass', any(1600, 3000), 1500, 2.5, 0.03, 0.002); wet(0.1, 2, 0.02);
  } else if (kind === 'scrape') {
    // A tight skin sounds like the drum it nearly is, under the rasp of the edge.
    burst(ctx, out, t, 0.3 * k, 'bandpass', 1500 * k, 2700 * k, 1.6, 0.085, 0.1); burst(ctx, out, t, 0.32, 'bandpass', 210, 176, 3.2, 0.2, 0.07, s.noise); tone(ctx, out, t + 0.27 * k, 148 * k, 122 * k, 0.12, 0.035, 0.006);
  } else { burst(ctx, out, t, 0.36 * k, 'bandpass', 420, 640 * k, 0.8, 0.055, 0.16, s.noise); burst(ctx, out, t + 0.04, 0.26, 'bandpass', 1500, 1100, 0.7, 0.013, 0.12); }
  s.mark(`knife:${kind}`);
}

/** How near the wolves come to where a kill or what was left of one lies out, once it's dark: how loud they are to you (0..1), or 0 for no nearer than ever. `dist`: tiles from you to it. */
export const wolfNear = (dark: number, dist: number, season: number): number => (dark < 0.6 || season < 12 || dist > 40 ? 0 : 0.62 + 0.38 * Math.max(0, 1 - dist / 30));
let next = 0;
/** Now and then, those nights, they howl from just beyond it. `now`: seconds. */
export function nightHowls(g: Game, dark: number, now: number) {
  const k = g.s.carcass ?? g.s.guts, dx = k ? k.x + 0.5 - g.s.x : 0, dy = k ? k.y + 0.5 - g.s.y : 0, d = Math.hypot(dx, dy), level = k && !g.s.exit ? wolfNear(dark, d, g.season) : 0;
  if (!level) { next = Math.max(next, now + 14); return; }
  if (now < next || !on() || !s.claim(6000)) return;
  next = now + any(55, 130); const a = d > 2 ? Math.atan2(dy, dx) + any(-0.6, 0.6) : any(0, 6.28), far = any(5, 9);
  s.wolves(level, { x: k!.x + 0.5 + Math.cos(a) * far, y: k!.y + 0.5 + Math.sin(a) * far }); s.mark('wolves:near');
}
/** For another run, or a test. */
export const hushHowls = () => { next = 0; };
