/**
 * #84: the condition cues drawn over the game (World and shelter alike), as a DOM canvas between
 * the game and the HUD: frost crystals creeping in from the edges, a dark tunnel closing in, a
 * dark uneven edge when you're weak, and a warm washed-out haze with bright edges when you're
 * parched. Blinks are a black sheet that dims for a moment. The colour grade (cold and low spirits
 * draining the colour) is a camera filter in each scene (see game/grade.ts); without WebGL a
 * grey-blue wash stands in for it here. The walls that lean in after too many days at camp are two
 * dark bands of their own (style.css .walls), which draw in and let go slowly by themselves.
 *
 * Shapes differ, not just colours: crystals, a closing ring, uneven dark edges, bright edges and
 * a blink each read on their own. With reduced motion there's no pulse, sway or blink: a still,
 * darker edge stands in for the blinks.
 */
import { conditionCues, bodyOf, cueKey, blinkGap, blinkShape, NO_CUES, type Cues } from '../game/condition';
import type { Game } from '../sim/game';

interface Crystal { side: 0 | 1 | 2 | 3; along: number; depth: number; size: number; ang: number; arms: number; ph: number }

/** Frost to draw in place of the crystals below, for a game that has better (the 3D one: 3d/src/frost.ts). */
export interface Frost {
  /** Changes when it should be drawn again: its picture has come. */
  readonly ready: boolean;
  /** Draws it, `f` 0..1 of the way in, over a canvas `W` by `H`. False if it can't, and the crystals are wanted after all. */
  draw(x: CanvasRenderingContext2D, f: number, W: number, H: number): boolean;
}

/** Real ms the walls take to let go (style.css .walls), and a little over. */
const WALLS_GO = 5500;

export class CueOverlay {
  /** The cues right now (all 0 once a run has ended). */
  now: Cues = NO_CUES;
  private key = '';
  private w = 0;
  private h = 0;
  private crystals: Crystal[] = [];
  private nextBlink = 0;
  private blinkUntil = 0;
  private walls = 0;
  private wallsGone = 0;
  private readonly still: boolean;
  /** Without WebGL the scenes can't grade the colour: wash it here instead. */
  gradeHere = false;

  constructor(private cv: HTMLCanvasElement, private blinkEl: HTMLElement, private wallsEl: HTMLElement, private pane: Frost | null = null) {
    this.still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  get reducedMotion(): boolean { return this.still; }

  /** Called with the HUD refresh (a few times a second, and on every change). */
  update(g: Game | null, ended: boolean, inside = false) {
    const c = !g || ended ? NO_CUES : conditionCues(bodyOf(g));
    this.now = c;
    this.wallsEl.classList.toggle('in', inside);
    if (c.walls !== this.walls) {
      this.walls = c.walls;
      this.wallsEl.style.setProperty('--walls', String(c.walls));
      // They're gone from the page only when they've finished letting go.
      window.clearTimeout(this.wallsGone);
      if (c.walls > 0) this.wallsEl.classList.add('on'); else this.wallsGone = window.setTimeout(() => this.wallsEl.classList.remove('on'), WALLS_GO);
    }
    const W = this.cv.clientWidth, H = this.cv.clientHeight;
    const key = `${cueKey({ ...c, walls: 0 })}|${W}x${H}|${this.gradeHere ? 1 : 0}${this.pane?.ready ? 1 : 0}`;
    if (key === this.key) return;
    this.key = key;
    this.draw(c, W, H);
  }

  /** Every frame (real ms): the pulse and the blinks. */
  tick(ms: number, paused: boolean) {
    const c = this.now;
    this.cv.style.opacity = !this.still && c.pulse > 0 ? (1 - 0.3 * c.pulse * (0.5 + 0.5 * Math.sin((ms / 2600) * Math.PI * 2))).toFixed(3) : '1';
    if (this.still || c.blink <= 0 || paused) {
      if (this.blinkUntil) { this.blinkUntil = 0; this.blinkEl.style.opacity = '0'; }
      this.nextBlink = Math.max(this.nextBlink, ms + 1500);
      return;
    }
    if (this.blinkUntil && ms > this.blinkUntil) { this.blinkUntil = 0; this.blinkEl.style.opacity = '0'; }
    if (!this.blinkUntil && ms > this.nextBlink) {
      const b = blinkShape(c.blink);
      this.blinkUntil = ms + b.ms;
      this.blinkEl.style.opacity = b.dark.toFixed(2);
      this.nextBlink = ms + b.ms + blinkGap(c.blink, Math.random());
    }
  }

  /** How many crystals and blinks are showing, for browser checks. */
  stats() {
    return { key: this.key, crystals: this.crystals.length, blinking: !!this.blinkUntil, opacity: this.cv.style.opacity, cues: this.now };
  }

  private draw(c: Cues, W: number, H: number) {
    const cv = this.cv;
    if (W !== this.w || H !== this.h) {
      this.w = W; this.h = H;
      cv.width = Math.max(1, W); cv.height = Math.max(1, H);
      this.crystals = makeCrystals(W, H);
    }
    const x = cv.getContext('2d');
    if (!x) return;
    x.clearRect(0, 0, W, H);
    const any = Object.entries(c).some(([k, v]) => v > 0 && k !== 'walls');
    cv.style.display = any ? 'block' : 'none';
    if (!any) return;
    const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
    const ring = (r0: number, r1: number, stops: [number, string][]) => {
      const gr = x.createRadialGradient(cx, cy, r0, cx, cy, r1);
      for (const [at, col] of stops) gr.addColorStop(at, col);
      x.fillStyle = gr; x.fillRect(0, 0, W, H);
    };
    const a = (v: number) => v.toFixed(3);
    // Low spirits without WebGL: a grey-blue wash (with WebGL the camera filter does it properly).
    if (this.gradeHere && (c.gloom > 0 || c.desat > 0)) { x.fillStyle = `rgba(70,88,116,${a(0.12 * c.desat + 0.12 * c.gloom)})`; x.fillRect(0, 0, W, H); }
    // Parched: the whole view washes warm and flat, brightest at the edges.
    // #116: from the first stage it can be seen, even on bright snow: a warm cast and a glare at the edges.
    if (c.haze > 0) {
      x.fillStyle = `rgba(255,204,146,${a(0.055 + 0.06 * c.haze)})`; x.fillRect(0, 0, W, H);
      ring(R * 0.3, R, [[0, 'rgba(255,222,172,0)'], [0.6, `rgba(255,222,172,${a(0.11 + 0.13 * c.haze)})`], [1, `rgba(255,228,182,${a(0.27 + 0.27 * c.haze)})`]]);
    }
    // #81 Snow glare: a cold white blown-out wash, brightest at the edges and pooling in the middle when you're snow-blind.
    if (c.glare > 0) {
      x.fillStyle = `rgba(244,250,255,${a(0.08 + 0.42 * c.glare)})`; x.fillRect(0, 0, W, H);
      ring(R * 0.15, R, [[0, `rgba(255,255,255,${a(c.glare > 0.45 ? 0.25 * c.glare : 0)})`], [0.5, 'rgba(240,248,255,0.05)'], [1, `rgba(250,253,255,${a(0.3 + 0.5 * c.glare)})`]]);
    }
    // Weak: dark, uneven edges (the world swims too: the scenes sway the camera).
    if (c.sway > 0) {
      ring(R * 0.5, R, [[0, 'rgba(14,12,18,0)'], [0.6, `rgba(14,12,18,${a(0.18 * c.sway)})`], [1, `rgba(14,12,18,${a(0.42 * c.sway)})`]]);
      // Lobes, so the dark edge isn't a clean ring. Each fades out to nothing: with an edge of their own they were grey discs on bright snow.
      const soft = x.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, k] of [[0, 1], [0.35, 0.8], [0.7, 0.25], [1, 0]] as const) soft.addColorStop(at, `rgba(14,12,18,${a(0.22 * c.sway * k)})`);
      x.fillStyle = soft;
      for (let i = 0; i < 7; i++) {
        const t = i / 7 * Math.PI * 2 + 0.4, r = R * (0.9 + 0.12 * Math.sin(i * 2.7));
        x.save(); x.translate(cx + Math.cos(t) * r, cy + Math.sin(t) * r); x.rotate(t); x.scale(R * 0.45, R * 0.32);
        x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore();
      }
    }
    // Exhausted, with reduced motion: a still dark edge instead of blinks.
    if (this.still && c.blink > 0) ring(R * 0.45, R, [[0, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${a(0.45 * c.blink)})`]]);
    // Near a pull: the view closes in.
    if (c.tunnel > 0) {
      const inner = R * (0.78 - 0.42 * c.tunnel);
      ring(inner, R * 0.98, [[0, 'rgba(6,8,14,0)'], [0.5, `rgba(6,8,14,${a(0.55 * c.tunnel)})`], [1, `rgba(6,8,14,${a(0.92 * c.tunnel)})`]]);
    }
    if (c.frost > 0) this.frost(x, c.frost, W, H);
  }

  /** Rime at the edges, and crystals reaching in as far as the cold has got. */
  private frost(x: CanvasRenderingContext2D, f: number, W: number, H: number) {
    const reach = Math.min(W, H) * (0.06 + 0.34 * f);
    // A pale rime band hugging each edge.
    for (const side of [0, 1, 2, 3] as const) {
      const [x0, y0, x1, y1] = side === 0 ? [0, 0, 0, reach * 0.6] : side === 1 ? [W, 0, W - reach * 0.6, 0] : side === 2 ? [0, H, 0, H - reach * 0.6] : [0, 0, reach * 0.6, 0];
      const gr = x.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, `rgba(226,240,255,${(0.32 * f).toFixed(3)})`); gr.addColorStop(1, 'rgba(226,240,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, W, H);
    }
    if (this.pane?.draw(x, f, W, H)) return;
    x.lineCap = 'round';
    for (const k of this.crystals) {
      const d = k.depth * reach;
      if (k.depth > 1) continue;
      const fade = 1 - k.depth;
      const [px, py, nx, ny] = k.side === 0 ? [k.along * W, d, 0, 1] : k.side === 1 ? [W - d, k.along * H, -1, 0] : k.side === 2 ? [k.along * W, H - d, 0, -1] : [d, k.along * H, 1, 0];
      const size = k.size * (0.6 + 0.6 * f) * Math.min(W, H) / 400;
      const base = Math.atan2(ny, nx) + k.ang;
      this.crystal(x, px, py, base, size, k.arms, 0.25 + 0.6 * fade * Math.min(1, f * 1.6), k.ph);
    }
  }

  /** One frost fern: a stem pointing inward with paired barbs, glowing then sharp. */
  private crystal(x: CanvasRenderingContext2D, px: number, py: number, ang: number, size: number, arms: number, alpha: number, ph: number) {
    for (const [w, col] of [[2.2, `rgba(200,225,255,${(alpha * 0.35).toFixed(3)})`], [0.8, `rgba(245,250,255,${alpha.toFixed(3)})`]] as const) {
      x.strokeStyle = col; x.lineWidth = w * Math.max(0.6, size / 14);
      x.beginPath();
      const ex = px + Math.cos(ang) * size, ey = py + Math.sin(ang) * size;
      x.moveTo(px, py); x.lineTo(ex, ey);
      for (let i = 1; i <= arms; i++) {
        const t = i / (arms + 1), bx = px + (ex - px) * t, by = py + (ey - py) * t;
        const len = size * 0.42 * (1 - t * 0.6);
        for (const s of [-1, 1]) {
          const a = ang + s * (0.75 + 0.2 * Math.sin(ph + i));
          x.moveTo(bx, by); x.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
        }
      }
      x.stroke();
    }
  }
}

/** Frost crystals for a screen this size: most near the edges, fewer reaching in. Fixed per size. */
function makeCrystals(W: number, H: number): Crystal[] {
  let s = 0x2f6b ^ (W * 31 + H);
  const rnd = () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) | 0; return ((s >>> 0) % 100000) / 100000; };
  const out: Crystal[] = [];
  const per = Math.round((W + H) / 9);
  for (let i = 0; i < per * 2; i++) {
    const side = (i % 4) as Crystal['side'];
    out.push({ side, along: rnd(), depth: Math.pow(rnd(), 1.7), size: 8 + rnd() * 18, ang: (rnd() - 0.5) * 1.6, arms: 2 + Math.floor(rnd() * 3), ph: rnd() * 6.28 });
  }
  return out;
}
