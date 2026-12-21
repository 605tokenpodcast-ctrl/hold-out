/**
 * Keeps the game smooth: it watches how long real frames take and trades detail for speed in small
 * steps, one at a time, till frames keep up with the screen. The step a device settles on is
 * remembered. Kept free of the renderer so tests can check it.
 */
export interface Step { px: number; shadows: 0 | 1 | 2; mirror: boolean; reach: number; near: number }
/** Sharpness (of the most the screen has), shadows (2 every frame, 1 every other), reflections, how far trees stand, and how far they're drawn in full instead of as pictures (tiles). */
export const STEPS: Step[] = [
  { px: 1, shadows: 2, mirror: true, reach: 62, near: 17 },
  { px: 0.86, shadows: 1, mirror: true, reach: 54, near: 15 },
  { px: 0.74, shadows: 1, mirror: true, reach: 50, near: 13 },
  { px: 0.64, shadows: 1, mirror: false, reach: 46, near: 12 },
  { px: 0.54, shadows: 1, mirror: false, reach: 42, near: 11 },
  { px: 0.5, shadows: 0, mirror: false, reach: 38, near: 10 },
  { px: 0.4, shadows: 0, mirror: false, reach: 34, near: 9 },
];
const KEY = 'holdout3d.pace', WINDOW = 1500;

export class Pace {
  level: number;
  /** Told when the step changes. */
  changed: (() => void) | null = null;
  private t = 0; private times: number[] = []; private wait = 3000; private good = 0; private bad = 0;
  /** The best step worth trying again: raised when a try at it was too slow. */
  private best = 0; private tried = false;
  /** Typical frame time before each step down in this run of steps, to notice a screen that's simply capped (power saving). */
  private trail: { level: number; ms: number }[] = [];
  private capped = 0;

  constructor(private store: { get(): string | null; set(v: string): void }, phone: boolean) {
    const v = Number(store.get() ?? NaN);
    this.level = v >= 0 && v < STEPS.length ? Math.floor(v) : phone ? 2 : 0;
  }
  get step(): Step { return STEPS[this.level]; }
  /** Device pixels per page pixel: "Graphics: fast" in the menu (dpr 1) is a ceiling, and text-sized detail a floor. */
  ratio(dpr: number): number { return Math.max(0.65, Math.min(dpr, dpr * this.step.px)); }

  tick(ms: number) {
    if (ms > 700) { this.times.length = 0; this.t = 0; return; } // a hidden tab, or a one-off hitch
    if (this.wait > 0) { this.wait -= ms; return; }
    this.t += ms; this.times.push(ms);
    if (this.t < WINDOW) return;
    const a = this.times.sort((x, y) => x - y), mid = a[a.length >> 1], late = a.filter((x) => x > 21).length / a.length;
    this.times = []; this.t = 0;
    if (this.capped && mid < this.capped * 1.15) return;
    this.capped = 0;
    if (late > 0.22) { this.good = 0; if (++this.bad >= (mid > 30 ? 1 : 2)) this.down(mid); return; }
    this.bad = 0; this.trail.length = 0;
    if (late > 0.03) { this.good = 0; return; }
    if (this.level > this.best && ++this.good >= 14) { this.tried = true; this.go(this.level - 1); }
  }
  private down(mid: number) {
    if (this.tried) { this.best = this.level + 1; this.tried = false; }
    const T = this.trail;
    T.push({ level: this.level, ms: mid });
    // Three steps down made no difference: it isn't the drawing. Go back to where it started and leave it.
    if (T.length > 3 && mid > T[0].ms * 0.93) { this.capped = mid; const back = T[0].level; T.length = 0; this.go(back); return; }
    if (this.level < STEPS.length - 1) this.go(this.level + 1);
  }
  private go(level: number) {
    this.level = level; this.bad = this.good = 0; this.wait = 900;
    this.store.set(String(level));
    this.changed?.();
  }
}

export const pace = new Pace({
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* blocked */ } },
}, typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 560);
