/**
 * Keeps the game smooth: it watches how long real frames take and trades detail for speed in small
 * steps, one at a time, till frames keep up with the screen. The step a device settles on is
 * remembered. Kept free of the renderer so tests can check it.
 */
export interface Step { px: number; shadows: 0 | 1 | 2; mirror: boolean; glow: boolean; reach: number; near: number; fine: number }
/** Sharpness (of the most the screen has), shadows (2 every frame, 1 every other), reflections, the halo round a fire at night (glow.ts), and how far off the ground is drawn finely, trees in full instead of as pictures, and small things with all their triangles (tiles). */
export const STEPS: Step[] = [
  { px: 1, shadows: 2, mirror: true, glow: true, reach: 62, near: 17, fine: 10 },
  { px: 0.86, shadows: 1, mirror: true, glow: true, reach: 54, near: 15, fine: 9 },
  { px: 0.74, shadows: 1, mirror: true, glow: true, reach: 50, near: 13, fine: 8 },
  { px: 0.64, shadows: 1, mirror: false, glow: false, reach: 46, near: 12, fine: 7 },
  { px: 0.54, shadows: 1, mirror: false, glow: false, reach: 42, near: 11, fine: 6 },
  { px: 0.5, shadows: 0, mirror: false, glow: false, reach: 38, near: 10, fine: 5 },
  { px: 0.4, shadows: 0, mirror: false, glow: false, reach: 34, near: 9, fine: 4 },
];
/** Renamed when drawing gets much cheaper, so devices that settled low before are measured afresh. */
const KEY = 'holdout3d.pace5', WINDOW = 1500;
/** The one before: a device that was up to everything then still is. The rest is measured afresh: a low step was hard to climb up from again. */
const OLD = 'holdout3d.pace4';
export const carried = (now: string | null, old: string | null) => now ?? (old === '0' || old === '1' ? old : null);

/** A device that draws a frame in so many milliseconds is up to everything. */
const QUICK = 15;
/**
 * How long a frame takes this device, in milliseconds: the best of a few. `draw` draws one and says how long it took.
 * The first makes the shaders and sends the pictures over, which takes even a quick card half a second or more, so it never
 * counts. A graphics card that had nothing to do runs slow to save power, and takes a second or so of work to get up to speed
 * (an RTX 2060: 40 to 55 ms a frame at first, 12 after), so a slow time is only believed once it has gone on for a while. What's
 * quick enough for everything needs no second look, and a really slow device is let off after a frame or two more. (`most`: for how long it's given, in ms.)
 */
export function timeFrames(draw: () => number, most = 2000): number {
  draw();
  let best = Infinity, spent = 0;
  while (best >= QUICK && spent < (best > 150 ? Math.min(most, 700) : most)) { const ms = draw(); best = Math.min(best, ms); spent += Math.max(1, ms); }
  return best;
}

/** A graphics card by these names is up to everything, going by what it's called: taken at its word till there's time to time it. */
export const STRONG = /\b[GR]TX\b|Radeon (RX|Pro) |Apple M\d/;

/**
 * How far the graphics chip is behind. Frames are handed to it without waiting, so when each takes a little longer than the
 * time between two, they pile up unseen till the browser stops everything for a third of a second to let it catch up, over
 * and over. Holding back one frame as soon as it falls behind costs a sixtieth or a thirtieth of a second instead.
 */
export class Backlog<T> {
  private sent: { at: number; mark: T }[] = [];
  /** `done`: whether the chip has got past a mark; `drop`: a mark isn't needed any more. */
  constructor(private done: (mark: T) => boolean, private drop: (mark: T) => void = () => { /* nothing to free */ }) { }
  /** A frame was handed over, with a mark at its end. */
  add(at: number, mark: T) { this.sent.push({ at, mark }); }
  /** Whether to let this screen refresh go by: a frame handed over a while ago still isn't drawn. One that never reports back doesn't hold the game up. */
  behind(now: number): boolean {
    while (this.sent.length && (now - this.sent[0].at > 1000 || this.done(this.sent[0].mark))) this.drop(this.sent.shift()!.mark);
    return this.sent.length > 0 && now - this.sent[0].at > LAG;
  }
  clear() { for (const s of this.sent) this.drop(s.mark); this.sent.length = 0; }
}
/** Milliseconds a frame may take to be drawn, waiting included, before the next is held back: more than a chip that keeps up ever needs, even at 30 a second. */
const LAG = 56;

export class Pace {
  level: number;
  /**
   * Draw at a steady 30 frames a second. A graphics chip that can't make 60 doesn't slow down evenly: frames
   * queue up, then one hangs for four or five frames' time, several times a second. An even 30 looks far better.
   */
  half = false;
  /** Told when the step changes. */
  changed: (() => void) | null = null;
  private t = 0; private times: number[] = []; private wait = 3000; private good = 0; private bad = 0;
  /** The best step worth trying again: raised when a try at it was too slow. */
  private best = 0; private tried = false;
  private known: boolean; private start: number;
  /** Set while all that's known is a first guess: it may be far too low, so it's soon tried at full speed (`trying`), and climbs quicker. */
  private guessed = false; private trying = false; private failed = 0;
  /** How many slow spells it's let off lightly: it was timed and is up to everything, so a few late frames are more likely its card having slowed down to save power (an RTX 2060 does a second or two after a start) than the drawing. */
  private trust = 0;
  /** It was timed, or is remembered, as up to everything. */
  private quick = false;
  /** Average frame time before each step down in this run of steps, to notice a screen that's simply capped (power saving). */
  private trail: { level: number; ms: number }[] = [];
  private capped = 0;
  /** Pictures a second of late, for the More menu. */
  rate = 0;

  /** `calm`: no more than 60 frames a second, on a phone whose screen would take 120: twice the work is hardly to be seen in so quiet a game, but heats it till it slows itself down, and empties its battery. (A screen of 90 gets its 90.)
   * `day` counts days: half speed is remembered for a day or so, then full speed gets another try. */
  constructor(private store: { get(): string | null; set(v: string): void }, phone: boolean, private day = 0, private calm = phone) {
    const m = /^(\d+)(?:h(\d+))?$/.exec(store.get() ?? ''), v = m ? Number(m[1]) : NaN;
    this.start = phone ? 2 : 0; this.level = v >= 0 && v < STEPS.length ? v : this.start;
    this.known = v >= 0 && v < STEPS.length; this.quick = this.known && v < 2;
    this.half = !!m?.[2] && day - Number(m[2]) <= 1;
  }
  /** Nothing is known of this device yet. */
  get fresh(): boolean { return !this.known; }
  /**
   * A first guess for a new device, from how long whole frames take it at the step it starts on: a slow one would
   * otherwise spend its first half minute stuttering down the steps. Only a guess, as a chip just woken reads slow: it's put to the test in `tick`.
   */
  guess(ms: number) {
    if (this.known) return;
    this.known = true;
    const down = ms < QUICK ? 0 : ms < 21 ? 1 : ms < 30 ? 2 : ms < 45 ? 3 : 4;
    this.quick = !down; if (!down) { this.trust = 2; return; }
    this.guessed = true; this.half = ms >= 45;
    this.go(Math.min(STEPS.length - 1, Math.max(this.level, down)));
  }
  /** Timed again, with nothing else going on: what was guessed before counts no more. */
  again(ms: number) { const was = this.level, half = this.half; this.known = this.guessed = this.half = this.trying = false; this.good = this.bad = this.trust = this.best = this.failed = 0; this.level = this.start; this.guess(ms); if (!this.guessed && (this.level !== was || half)) this.go(this.level); }
  /** A run starts: its first seconds are slow for any card (new ground, a first look at everything), and say nothing of what it's up to. */
  begins() { this.wait = Math.max(this.wait, 3000); this.times.length = this.t = this.bad = 0; }
  get step(): Step { return STEPS[this.level]; }
  /** Device pixels per page pixel: "Graphics: fast" in the menu (dpr 1) is a ceiling, and text-sized detail a floor. */
  ratio(dpr: number): number { return Math.max(0.65, Math.min(dpr, dpr * this.step.px)); }
  /** Whether to let this screen refresh go by without drawing, so many ms after the last frame drawn. */
  skip(since: number): boolean { return since < (this.half ? 26 : this.calm ? 10 : 0); }

  /** `making`: shaders are being made on the side, which slows any card. One that's known to be up to everything isn't judged by that (an RTX 2060 went down four steps while its camp was made ready). */
  tick(ms: number, making = false) {
    if (ms > 700) { this.times.length = 0; this.t = 0; return; } // a hidden tab, or a one-off hitch
    if (this.wait > 0) { this.wait -= ms; return; }
    this.t += ms; this.times.push(ms);
    if (this.t < WINDOW) return;
    const a = this.times.sort((x, y) => x - y), mid = a[a.length >> 1], mean = this.t / a.length, late = a.filter((x) => x > (this.half ? 45 : 21)).length / a.length;
    this.times = []; this.t = 0; this.rate = Math.round(1000 / mean);
    const slow = late > (this.half ? 0.18 : 0.22) || mean > (this.half ? 40 : 20.5);
    if (this.trying) { this.trying = false; if (slow) { this.guessed = ++this.failed < 2; this.half = true; this.best = 2; this.go(this.level); return; } this.best = 0; } // guessed right: straight back, and one more try in case something else was in the way
    if (slow && making && this.quick) { this.bad = this.good = 0; return; }
    if (this.capped && mean < this.capped * 1.15) return;
    this.capped = 0;
    // The average counts as well as the share of late frames: a few long hangs among quick frames is a chip that can't keep up.
    // At half speed frames are held back as soon as the chip falls behind (Backlog), so one in five late means it's over its time.
    if (slow) { this.good = 0; if (++this.bad >= (this.trust ? 3 : mean > (this.half ? 55 : 24) ? 1 : 2)) this.down(mean, mid); return; }
    this.bad = 0; this.trail.length = 0;
    // A few late frames among many on time are as a rule the game's own work (a tree felled, more land coming into sight) and not the drawing. They used to start the count again, and a phone
    // that has a few in every second or two never got up from the lowest step (owner's Galaxy A37, Jan 1). Now they only make it wait longer.
    if (late > 0.12) { this.good = 0; return; } const well = late > 0.03 ? 0.5 : 1;
    if (this.half && this.guessed) { if ((this.good += well) >= (this.failed ? 20 : 2)) { this.half = false; this.trying = true; this.go(this.level); } return; }
    if (this.level > this.best && (this.good += well) >= (this.guessed || this.trust ? 4 : 14)) { this.tried = true; this.go(this.level - 1); }
  }
  private down(mean: number, mid: number) {
    this.guessed = false; if (this.trust) this.trust--; if (this.tried) { this.best = this.level + 1; this.tried = false; }
    const T = this.trail, last = STEPS.length - 1;
    T.push({ level: this.level, ms: mean });
    // Steps down made no difference and every frame is as slow as the next: it isn't the drawing. Go back to where it started and leave it.
    if (!this.half && T.length > 2 && mid > 25 && mean > T[0].ms * 0.93) { this.capped = mean; const back = T[0].level; T.length = 0; this.go(back); return; }
    if (this.level < last) { this.go(Math.min(last, this.level + (!this.half && mean > 30 ? 2 : 1))); return; }
    if (!this.half) { this.half = true; T.length = 0; this.best = 2; this.go(3); }
  }
  private go(level: number) {
    this.level = level; this.bad = this.good = 0; this.wait = 900;
    this.store.set(this.half && !this.guessed ? `${level}h${this.day}` : String(level));
    this.changed?.();
  }
}

export const pace = new Pace({
  get: () => { try { return carried(localStorage.getItem(KEY), localStorage.getItem(OLD)); } catch { return null; } },
  set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* blocked */ } },
}, typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 560, Math.floor(Date.now() / 864e5));

/** How finely the game is drawn just now, which it settles by itself, and how smoothly: so that someone who plays on a phone can tell us. */
export const nowAt = (p: { level: number; rate: number }) => `Detail now: ${STEPS.length - p.level} of ${STEPS.length}${p.rate ? `, ${p.rate} pictures a second` : ''}. It sets itself by what your device can keep up with.`;
