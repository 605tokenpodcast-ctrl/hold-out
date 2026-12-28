/**
 * What your gear and your food are heard doing: a laden step and the breath that goes with it, a load let down (#293), and food frozen like stone (#294).
 * Made in code, like noises.ts, and through the shared sound's own volume.
 */
import type { Game } from '../../src/sim/game';
import { frozen } from '../../src/sim/frozen';
import { stiff } from '../../src/sim/carcass';
import { sound } from '../../src/ui/sound';
import { any, burst, on, tone } from './noises';
import { rec } from './clips';
import { clack, type Inside } from './recordings';

const s = sound as unknown as Inside & { noise: AudioBuffer; breath(level: number, every: number): void; wince(): void };

/** Under a load each foot comes down harder: a dull thump below the step itself, and at every other one the straps creak. `load` 0..1.3. */
export function tread(load: number, left: boolean) {
  const ctx = load > 0.12 ? on() : null; if (!ctx) return;
  const t = ctx.currentTime + 0.01, k = Math.min(1, load);
  burst(ctx, s.fx, t, 0.2, 'lowpass', 190, 70, 0.8, 0.42 * k * any(0.85, 1.1), 0.006, s.noise); tone(ctx, s.fx, t, 74 * any(0.93, 1.07), 44, 0.13, 0.13 * k);
  if (left && k > 0.3 && !rec('pack', { gain: 0.055 * k, late: 0.04, echo: 0 })) for (const at of [0.03, any(0.09, 0.14)]) burst(ctx, s.fx, t + at, any(0.05, 0.1), 'bandpass', any(420, 560), any(640, 820), 13, 0.075 * k, 0.02);
}
/** Labouring under it: breath after breath for as long as you walk, and a little while once you've stopped. Give it every frame; nothing is left running when it isn't. */
export class Labour {
  /** How hard you're breathing, 0..1. */
  k = 0; private due = 0;
  update(dt: number, load: number, moving: boolean) {
    const to = load > 0.3 && moving ? Math.min(1, load) : 0; this.k += (to - this.k) * Math.min(1, dt * (to > this.k ? 0.45 : 0.22)); if (!to && this.k < 0.02) this.k = 0;
    this.due -= dt; if (this.k < 0.2 || this.due > 0) return;
    const every = 2.5 - 1.15 * this.k; this.due = every * any(0.95, 1.08); if (on()) s.breath(0.035 + 0.075 * this.k, every);
  }
}

/** Food frozen hard, knocked on something: like two stones, dry, with a short high ring and no give in it. `n` pieces; `pot`: into an iron pot, which rings under it. */
export function clunk(n = 2, pot = false) {
  const ctx = on(); if (!ctx) return; if (pot) rec('pot', { gain: 0.09, late: 0.01, echo: 0 });
  for (let i = 0, t = ctx.currentTime + 0.01; i < n; i++, t += any(0.07, 0.15) * (1 + i * 0.3)) {
    const k = any(0.88, 1.16), much = 1 / (1 + i * 0.55);
    burst(ctx, s.fx, t, 0.018, 'bandpass', 2300 * k, 1500, 1.4, 0.34 * much, 0.001); tone(ctx, s.fx, t, 1130 * k, 1050 * k, 0.055, 0.085 * much); tone(ctx, s.fx, t, 1790 * k, 1740 * k, 0.032, 0.04 * much); tone(ctx, s.fx, t, 310 * k, 215, 0.06, 0.13 * much);
    if (pot) { tone(ctx, s.fx, t + 0.004, 612 * k, 604 * k, 0.5, 0.032 * much); tone(ctx, s.fx, t + 0.004, 1486 * k, 1478 * k, 0.32, 0.018 * much); }
  }
  s.mark('frozen:clunk');
}
/** A blade at meat like a plank: the knock of it going in no way at all, or a few short dry strokes sawn through it. */
export function frozenCut() {
  const ctx = on(); if (!ctx) return;
  const t = ctx.currentTime;
  if (Math.random() < 0.4 ? rec('chopboard', { gain: 0.13, rate: 1.1 }) : rec('scrape', { gain: 0.1, rate: 1.3 })) { s.mark('frozen:cut'); return; }
  if (Math.random() < 0.4) { burst(ctx, s.fx, t, 0.03, 'bandpass', 1700, 900, 1.2, 0.3, 0.001); tone(ctx, s.fx, t, 420 * any(0.9, 1.1), 260, 0.08, 0.13); tone(ctx, s.fx, t, 1240 * any(0.95, 1.05), 1180, 0.04, 0.04); }
  else for (let q = 0, at = 0; q < 3; q++, at += any(0.17, 0.21)) for (let i = 0; i < 9; i++) burst(ctx, s.fx, t + at + i * 0.0145, 0.013, 'bandpass', (q % 2 ? 2300 : 2900) + i * 45, 2100, 2.4, 0.13 * Math.sin((i + 1) / 10 * Math.PI), 0.002);
  s.mark('frozen:cut');
}
/** Teeth on it: scrapes over something with no give, and a splinter coming away. */
export function gnaw() {
  const ctx = on(); if (!ctx) return;
  if (rec('gnaw', { gain: 0.09, late: 0.05, echo: 0 })) { rec('crunch', { gain: 0.07, late: any(0.9, 1.2), echo: 0 }); rec('gnaw', { gain: 0.08, late: any(1.5, 1.8), echo: 0 }); s.mark('frozen:gnaw'); return; }
  for (let b = 0, t = ctx.currentTime + 0.05; b < 5; b++, t += any(0.34, 0.52)) {
    for (let i = 0, n = 6 + Math.floor(Math.random() * 4); i < n; i++) burst(ctx, s.fx, t + i * 0.017, 0.013, 'bandpass', any(1500, 2100) + i * 40, 1400, 4, 0.12 * (0.4 + 0.6 * Math.random()), 0.002);
    if (b % 2) { const c = t + any(0.17, 0.2); burst(ctx, s.fx, c, 0.012, 'highpass', 3200, 2600, 0.8, 0.13, 0.001); tone(ctx, s.fx, c, 860 * any(0.9, 1.1), 520, 0.03, 0.05); }
  }
  s.mark('frozen:gnaw');
}
/** A tooth going: one small hard crack inside your own head, and the breath sucked in after it. */
export function tooth() {
  const ctx = on(); if (!ctx) return;
  const t = ctx.currentTime + 0.5; burst(ctx, s.fx, t, 0.02, 'bandpass', 2600, 1300, 0.9, 0.5, 0.0008); tone(ctx, s.fx, t, 640, 240, 0.07, 0.22); tone(ctx, s.fx, t + 0.012, 1900, 1500, 0.03, 0.06);
  window.setTimeout(() => { if (on()) s.wince(); }, 640); s.mark('tooth');
}
export const wince = () => { if (on()) s.wince(); };

/** A load let down: a pack's soft whump and its straps after it, or logs rolling off your shoulder onto each other. */
export function letDown(wood: boolean) {
  const ctx = on(); if (!ctx) return;
  if (wood ? rec('logdrop', { gain: 0.24, echo: 0.35 }) : rec('sit', { gain: 0.16, echo: 0.05 }) || rec('fall', { gain: 0.16, echo: 0.05 })) {
    if (wood) for (const [late, g] of [[any(0.14, 0.22), 0.17], [any(0.38, 0.5), 0.12]] as const) rec('logdrop', { gain: g, late, echo: 0.25 }); else rec('buckle', { gain: 0.05, late: any(0.15, 0.25), echo: 0 });
    s.mark(wood ? 'load:wood' : 'load:pack'); return;
  }
  const t = ctx.currentTime + 0.02;
  if (wood) for (let i = 0, at = 0; i < 4; i++, at += any(0.13, 0.26)) { if (!clack(ctx, s.fx, t + at, 0.5 / (1 + i * 0.3), any(0.5, 0.68))) { burst(ctx, s.fx, t + at, 0.05, 'bandpass', 700, 380, 1.6, 0.4 / (1 + i * 0.3)); tone(ctx, s.fx, t + at, 190, 120, 0.09, 0.2); } tone(ctx, s.fx, t + at, 88, 52, 0.12, 0.12 / (1 + i * 0.4)); }
  else { burst(ctx, s.fx, t, 0.26, 'lowpass', 420, 90, 0.7, 0.75, 0.008, s.noise); tone(ctx, s.fx, t, 82, 46, 0.16, 0.2); burst(ctx, s.fx, t + 0.11, 0.12, 'bandpass', 900, 600, 1.5, 0.05, 0.03); burst(ctx, s.fx, t + 0.2, 0.02, 'bandpass', 3100, 2400, 5, 0.05, 0.001); }
  s.mark(wood ? 'load:wood' : 'load:pack');
}
/** Swung up on to your back: canvas and leather taking the strain. */
export function takeUp(wood: boolean) {
  const ctx = on(); if (!ctx) return;
  if (rec('cloth', { gain: 0.08, late: 0.02, echo: 0 }) && rec('pack', { gain: 0.1, late: 0.22, echo: 0 })) { rec('pack', { gain: 0.07, late: any(0.5, 0.65), echo: 0 }); if (wood) rec('logroll', { gain: 0.13, late: 0.1 }); s.breath(0.07, 1.6); s.mark('load:up'); return; }
  const t = ctx.currentTime + 0.02;
  burst(ctx, s.fx, t, 0.3, 'bandpass', 520, 980, 0.8, 0.12, 0.12, s.noise); for (const at of [0.2, 0.31, 0.47]) burst(ctx, s.fx, t + at, any(0.07, 0.13), 'bandpass', any(380, 520), any(640, 860), 12, 0.1, 0.03);
  if (wood) clack(ctx, s.fx, t + 0.12, 0.3, 0.62);
  s.breath(0.07, 1.6); s.mark('load:up');
}

/** Something on you, or by you, that would knock like a stone. */
export const FOODS = ['fish_raw', 'meat_raw', 'organ', 'fish_cooked', 'meat_cooked', 'fish_salted', 'meat_salted', 'fish_dried', 'meat_dried', 'pemmican', 'roots'];
export const hard = (g: Game, of: string[] = FOODS) => of.some((k) => g.count(k) >= 100 && frozen(g, k));
const IN_POT: Record<string, string[]> = { cook: ['fish_raw', 'meat_raw'], broth: ['fish_raw', 'meat_raw', 'organ', 'fish_cooked', 'meat_cooked'], tuck: FOODS };
/** What a job is heard to begin with, if it has to do with a load or with frozen food; and whether its strokes are cut into meat that's frozen through. */
export function begins(id: string, g: Game): { clunk?: 'pot' | 'dry'; cut?: true } {
  const c = g.s.carcass; if (IN_POT[id] && hard(g, IN_POT[id])) return { clunk: id !== 'tuck' && (g.has('pot') || g.has('pan')) ? 'pot' : 'dry' };
  return ['dress', 'skin', 'haul'].includes(id) && c && stiff(g, c) > 1 ? { cut: true } : {};
}
/** And what it ends with: taken up, or let down (`wood`: logs off the shoulder), with a knock of frozen food in it. `was`: what you'd taken up before it. */
export function ends(id: string, g: Game, was: 'gear' | 'wood' | undefined): { up?: true; down?: true; wood: boolean; clunk?: true } | null {
  if (id === 'shoulder' || id === 'shoulder-wood') return { up: true, wood: id === 'shoulder-wood' };
  if (id !== 'unshoulder' && id !== 'setdown') return null;
  const logs = ['log', 'green_birch', 'green_spruce'].some((k) => (g.s.inv[k] ?? 0) >= 1), wood = id === 'unshoulder' ? was === 'wood' : logs;
  return { down: true, wood, ...(was !== 'wood' && hard(g) ? { clunk: true as const } : {}) };
}
/** What a line of the story sounds like: teeth on frozen food, or one of them going. */
export const bites = (text: string): 'gnaw' | 'tooth' | null => (text.startsWith('You gnaw at it like a dog') ? 'gnaw' : /^Something cracks, and it isn.t the meat/.test(text) ? 'tooth' : null);
