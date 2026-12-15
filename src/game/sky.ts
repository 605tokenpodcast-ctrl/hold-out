/**
 * Light and weather over the world, drawn into two small screen-sized canvases:
 *  - a light map multiplied over the scene: white by day, warm at dusk and dawn, deep blue at
 *    night, with warm pools round fires, a lit cabin window and your headlamp;
 *  - a weather layer on top: snow in two layers (near flakes bigger and faster), slanting rain,
 *    blizzard whiteout, plus a soft vignette.
 * Both are a quarter or half of the screen's CSS size (they're soft anyway), so they're cheap to
 * redraw every frame on a phone.
 */
import Phaser from 'phaser';
import type { Weather, Phase } from '../sim/climate';
import { view } from './textures';
import { whiteoutRing, type WeatherBlend, type SkySigns } from './weather-look';
import { nightLevel, nightColour, glintAt } from './night-sky';
import { lift } from './view';
import { vignetteOf } from './mood';

/** What's under a world point for the night's glints: nothing to see (0), snow (1) or open water (2). */
export type GlintGround = (wx: number, wy: number) => 0 | 1 | 2;

/**
 * A light in world px. `ry`: its height when it isn't a round pool on the ground (#94: firelight up
 * the side of a trunk). `shade`: not a light but the dark side of something lit (#95): it takes the
 * light back toward the night's colour instead of adding to it.
 */
export interface Light { x: number; y: number; r: number; color: [number, number, number]; a: number; ry?: number; shade?: boolean }
export interface SkyState {
  dark: number;
  weather: Weather;
  /** Lights in world pixels. */
  lights: Light[];
  /** The northern lights are out. */
  aurora: boolean;
  /** 0..1: how hard the snow on the ground is (flakes show white on dark ground, softer on snow). */
  snowGround: number;
  /** 0..1: wind exposure where you stand (#47): the weather blows harder and thicker in the open. */
  open: number;
  /** 0..1: leaves still on the birches, to blow about on a windy day. */
  leaves: number;
  /** Where you stand, in world pixels: a whiteout closes in round you (#61). */
  focus?: { x: number; y: number };
  /** #59: around midnight, today's weather fading into tomorrow's. */
  blend?: WeatherBlend;
  /** #48: low spirits (mood.lonelyOf), 0..1 in 0.05 steps: the edges close in. */
  lonely?: number;
  /** #59: what the evening sky says about tomorrow. */
  signs?: SkySigns;
  /** #55: 0..1 the low gold light before sunset and after sunrise (the hunt's good light), in 0.05 steps. */
  golden?: number;
  /** #55: the season, for its colour grade (warm late fall, blue-white deep winter). */
  phase?: Phase;
  /** #70: moonlight on the ground before the clouds (0 new or set .. 1 full and high). */
  moon?: number;
  /** #71: fair-weather clouds drifting over, their shadows' strength on the ground (0 none). */
  clouds?: number;
}

type FlakeKind = 'rain' | 'snow' | 'bliz' | 'blow';
const greyOf = (w: Weather) => (w === 'overcast' || w === 'rain' || w === 'snow' ? 1 : w === 'blizzard' ? 0.8 : w === 'wind' ? 0.4 : 0);
const mod = (a: number, n: number) => ((a % n) + n) % n;

interface Flake { x: number; y: number; z: number; ph: number }

const DAY: [number, number, number] = [255, 253, 248];
const OVERCAST: [number, number, number] = [222, 228, 236];
const DUSK: [number, number, number] = [255, 168, 120];
const NIGHT: [number, number, number] = [44, 56, 104];
/** #55: low sun, warm and gold. */
const GOLD: [number, number, number] = [255, 198, 128];
/** #55: daylight by season: late fall a touch warm, deep winter a cold blue-white. */
const SEASON: Record<Phase, [number, number, number]> = {
  'Late fall': [255, 250, 238], 'First freeze': [254, 253, 248], 'Freeze-up': [247, 250, 255], 'Deep winter': [238, 245, 255],
};

const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Sky {
  private light!: Phaser.Textures.CanvasTexture;
  private lightImg!: Phaser.GameObjects.Image;
  /** #70: an additive layer over the light map for the night's own light: glints on snow, stars in the water. */
  private glow!: Phaser.Textures.CanvasTexture;
  private glowImg!: Phaser.GameObjects.Image;
  private wx!: Phaser.Textures.CanvasTexture;
  private wxImg!: Phaser.GameObjects.Image;
  private dayKey = '';
  private pools = new Map<FlakeKind, Flake[]>();
  private t = 0;
  private lw = 0; private lh = 0; private ww = 0; private wh = 0;

  constructor(private scene: Phaser.Scene, private seed = 0, private ground?: GlintGround) {
    this.resize();
  }

  /** Remakes the canvases at the screen's new size. */
  resize() {
    const s = this.scene;
    const cssW = s.scale.width / view.dpr, cssH = s.scale.height / view.dpr;
    this.lw = Math.max(8, Math.ceil(cssW / 4)); this.lh = Math.max(8, Math.ceil(cssH / 4));
    this.ww = Math.max(8, Math.ceil(cssW / 2)); this.wh = Math.max(8, Math.ceil(cssH / 2));
    for (const k of ['sky_light', 'sky_wx', 'sky_glow']) if (s.textures.exists(k)) s.textures.remove(k);
    this.lightImg?.destroy(); this.wxImg?.destroy(); this.glowImg?.destroy();
    this.light = s.textures.createCanvas('sky_light', this.lw, this.lh)!;
    this.wx = s.textures.createCanvas('sky_wx', this.ww, this.wh)!;
    this.glow = s.textures.createCanvas('sky_glow', this.ww, this.wh)!;
    this.dayKey = '';
    this.lightImg = s.add.image(0, 0, 'sky_light').setOrigin(0, 0).setScrollFactor(0).setDepth(1e6).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.glowImg = s.add.image(0, 0, 'sky_glow').setOrigin(0, 0).setScrollFactor(0).setDepth(1e6 + 1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.wxImg = s.add.image(0, 0, 'sky_wx').setOrigin(0, 0).setScrollFactor(0).setDepth(1e6 + 2);
    this.fit();
  }

  /**
   * Scroll-factor-0 images still zoom round the screen centre with the camera: undo that. The
   * camera zooms less up and down than across (the tilted view, #86), so each axis on its own.
   */
  fit() {
    const cam = this.scene.cameras.main, zx = cam.zoomX, zy = cam.zoomY;
    const W = this.scene.scale.width, H = this.scene.scale.height;
    const pos = [(W / 2) * (1 - 1 / zx), (H / 2) * (1 - 1 / zy)];
    this.lightImg.setPosition(pos[0], pos[1]).setScale(W / this.lw / zx, H / this.lh / zy);
    this.wxImg.setPosition(pos[0], pos[1]).setScale(W / this.ww / zx, H / this.wh / zy);
    this.glowImg.setPosition(pos[0], pos[1]).setScale(W / this.ww / zx, H / this.wh / zy);
  }

  /** World px -> canvas px across and up-down, for a canvas `div` times smaller than the screen in CSS px. */
  private scaleOf(div: number): { kx: number; ky: number } {
    const cam = this.scene.cameras.main;
    return { kx: cam.zoomX / view.dpr / div, ky: cam.zoomY / view.dpr / div };
  }

  /** A soft round light on the ground: an ellipse, as the ground is seen at an angle (#86). */
  private pool(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, stops: [number, string][]) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [at, col] of stops) g.addColorStop(at, col);
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    c.fillStyle = g;
    c.fillRect(-rx, -rx, rx * 2, rx * 2);
    c.restore();
  }

  draw(dt: number, st: SkyState) {
    this.t += dt;
    this.drawLight(st);
    this.drawGlow(st);
    this.drawWeather(dt, st);
  }

  private drawLight(st: SkyState) {
    const c = this.light.getContext();
    const w = this.lw, h = this.lh;
    // #59: near midnight the grey of today's sky fades into tomorrow's.
    const bl = st.blend ?? { a: st.weather, b: st.weather, t: 1 };
    const grey = greyOf(bl.a) * (1 - bl.t) + greyOf(bl.b) * bl.t;
    const S = st.signs && st.signs.k > 0 ? st.signs : null;
    let col = mix(st.phase ? SEASON[st.phase] : DAY, OVERCAST, grey);
    // #55: the golden hour: low, warm light before sunset and after sunrise (muted under cloud).
    const gold = (st.golden ?? 0) * (1 - grey * 0.7);
    if (gold > 0) col = mix(col, GOLD, gold * 0.4);
    // #59: a high veil or a low warm-grey lid moving in ahead of tomorrow's weather.
    if (S && S.tintA > 0) col = mix(col, S.tint, S.tintA);
    const d = st.dark;
    // Dusk and dawn glow warm on the way down to night (less so under cloud); a red one before a clear day.
    const twi = Math.max(0, Math.sin(Math.min(1, d * 1.6) * Math.PI)) * (1 - grey * 0.7);
    col = mix(col, S ? S.duskCol : DUSK, Math.min(0.8, twi * 0.45 * (S ? S.dusk : 1)));
    // #70: how dark the night is depends on the moon and the stars, the cloud, and snow to throw it back.
    const night = st.moon === undefined ? NIGHT : nightColour(nightLevel(st.moon, grey, st.snowGround));
    col = mix(col, S && S.nightA > 0 ? mix(night, S.nightCol, S.nightA) : night, Math.pow(d, 1.25));
    const fill = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
    // Plain daylight doesn't change from frame to frame: don't redraw or re-upload it.
    const drift = (st.clouds ?? 0) * (1 - d);
    const still = d <= 0.02 && !st.aurora && !(S && (S.race > 0.01 || S.halo > 0.01)) && drift <= 0.01;
    const lonely = st.lonely ?? 0, key = `${fill}|${lonely}`;
    if (still && this.dayKey === key) return;
    this.dayKey = still ? key : '';
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = fill;
    c.fillRect(0, 0, w, h);
    if (still) { this.vignette(c, gold, lonely); this.light.refresh(); return; }
    const wv = this.scene.cameras.main.worldView;
    const { kx, ky } = this.scaleOf(4); // world px -> light-map px
    c.globalCompositeOperation = 'lighter';
    for (const L of st.lights) {
      if (L.shade) continue;
      const x = (L.x - wv.x) * kx, y = (L.y - wv.y) * ky, rx = L.r * kx, ry = (L.ry ?? L.r) * ky;
      if (x < -rx || y < -ry || x > w + rx || y > h + ry) continue;
      const a = L.a * Math.min(1, d * 1.3), rgb = `${L.color[0]},${L.color[1]},${L.color[2]}`;
      this.pool(c, x, y, rx, ry, [[0, `rgba(${rgb},${a})`], [0.45, `rgba(${rgb},${a * 0.45})`], [1, `rgba(${rgb},0)`]]);
    }
    // #95: the far side of what the fire lights falls back toward the night.
    c.globalCompositeOperation = 'source-over';
    const nrgb = `${col[0] | 0},${col[1] | 0},${col[2] | 0}`;
    for (const L of st.lights) {
      if (!L.shade) continue;
      const x = (L.x - wv.x) * kx, y = (L.y - wv.y) * ky, rx = L.r * kx, ry = (L.ry ?? L.r) * ky;
      if (x < -rx || y < -ry || x > w + rx || y > h + ry) continue;
      const a = L.a * Math.min(1, d * 1.3);
      this.pool(c, x, y, rx, ry, [[0, `rgba(${nrgb},${a})`], [0.5, `rgba(${nrgb},${a * 0.6})`], [1, `rgba(${nrgb},0)`]]);
    }
    c.globalCompositeOperation = 'lighter';
    if (S && S.race > 0.01) this.raceClouds(c, S.race);
    else if (drift > 0.01) this.raceClouds(c, drift, 30); // #71 fair-weather clouds, drifting slowly
    if (S && S.halo > 0.01) this.halo(c, d, S.halo);
    if (st.aurora && d > 0.5) this.aurora(c, (d - 0.5) * 2);
    this.vignette(c, gold, lonely);
    this.light.refresh();
  }

  /**
   * #70: the northern lights washing over the ground. The light map multiplies the scene, so its
   * green lifts what's bright (snow, ice) a lot and dark timber a little, as real light would:
   * a soft green over everything, then slow green and violet curtains drifting across.
   */
  private aurora(c: CanvasRenderingContext2D, k: number) {
    const w = this.lw, h = this.lh;
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = `rgba(40,150,100,${(0.13 * k).toFixed(3)})`;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const y0 = h * (0.08 + i * 0.27) + Math.sin(this.t * 0.21 + i * 1.7) * h * 0.1;
      const span = h * (0.2 + 0.06 * Math.sin(this.t * 0.17 + i));
      const g = c.createLinearGradient(0, y0 - span, 0, y0 + span);
      const a = 0.42 * k * (0.65 + 0.35 * Math.sin(this.t * 0.45 + i * 2.3));
      const tone = i === 2 ? '150,80,210' : '50,230,140';
      g.addColorStop(0, `rgba(${tone},0)`); g.addColorStop(0.45, `rgba(${tone},${a.toFixed(3)})`); g.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, y0 - span);
      for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, y0 - span + Math.sin(x * 0.035 + this.t * 0.5 + i * 1.3) * h * 0.07);
      for (let x = w + 8; x >= 0; x -= 8) c.lineTo(x, y0 + span + Math.sin(x * 0.03 + this.t * 0.4 + i) * h * 0.05);
      c.closePath(); c.fill();
    }
  }

  /**
   * #70: the night's own light, added on top: on a clear night snow glints in the moon and starlight
   * and open water holds the stars, twinkling, pinned to the ground so they stay put as you walk.
   */
  private drawGlow(st: SkyState) {
    const d = st.dark, grey = greyOf(st.weather), clear = 1 - grey;
    const moon = st.moon ?? 0;
    const on = this.ground && d > 0.6 && clear > 0.3;
    this.glowImg.setVisible(!!on);
    if (!on) return;
    const c = this.glow.getContext(), w = this.ww, h = this.wh;
    c.clearRect(0, 0, w, h);
    const wv = this.scene.cameras.main.worldView;
    const { kx, ky } = this.scaleOf(2); // world px -> glow px
    const k = kx;
    const cell = 10, night = Math.min(1, (d - 0.6) * 4) * clear;
    const snowA = (0.25 + 0.75 * moon) * night * Math.min(1, st.snowGround * 2);
    const starA = 0.75 * night * clear;
    const dot = Math.max(1, Math.round(k * 0.9));
    for (let cy = Math.floor(wv.y / cell); cy <= Math.ceil((wv.y + wv.height) / cell); cy++) {
      for (let cx = Math.floor(wv.x / cell); cx <= Math.ceil((wv.x + wv.width) / cell); cx++) {
        const ph = glintAt(this.seed, cx, cy, 6);
        if (ph === null) continue;
        const wx = (cx + ph) * cell, wy = (cy + ((ph * 7) % 1)) * cell;
        const under = this.ground!(wx, wy);
        if (!under) continue;
        const base = under === 1 ? snowA : starA;
        if (base <= 0.01) continue;
        // A sharp twinkle: mostly faint, now and then a bright flash.
        const tw = Math.pow(Math.max(0, Math.sin(this.t * (1.1 + ph * 2.6) + ph * 40)), 6);
        const a = base * (under === 1 ? tw : 0.35 + 0.65 * tw);
        if (a < 0.03) continue;
        const x = (wx - wv.x) * kx, y = (wy - wv.y) * ky;
        c.fillStyle = under === 2 && st.aurora ? `rgba(150,255,200,${a.toFixed(3)})` : `rgba(225,235,255,${a.toFixed(3)})`;
        c.fillRect(x, y, dot, dot);
        if (tw > 0.7 && a > 0.3) { c.fillRect(x - dot, y, dot * 3, Math.max(1, dot / 2)); c.fillRect(x, y - dot, Math.max(1, dot / 2), dot * 3); }
      }
    }
    this.glow.refresh();
  }

  /**
   * #59: wind coming. Cloud shadows race west over the ground (wind blows from the east), anchored
   * to the world so they don't follow you about.
   */
  private raceClouds(c: CanvasRenderingContext2D, race: number, speed = 85) {
    const wv = this.scene.cameras.main.worldView;
    const { kx, ky } = this.scaleOf(4);
    const R = 230, L = wv.width + 2 * R, M = wv.height + 2 * R;
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 6; i++) {
      const size = 0.6 + ((i * 0.618) % 1) * 0.7;
      const x = wv.x - R + mod(i * 977 - speed * this.t * (0.8 + size * 0.3) - (wv.x - R), L);
      const y = wv.y - R + mod(i * 613 + 6 * this.t - (wv.y - R), M);
      const sx = (x - wv.x) * kx, sy = (y - wv.y) * ky, r = R * size;
      this.pool(c, sx, sy, r * kx, r * ky, [[0, `rgba(36,44,60,${(0.34 * race).toFixed(3)})`], [0.6, `rgba(36,44,60,${(0.18 * race).toFixed(3)})`], [1, 'rgba(36,44,60,0)']]);
    }
  }

  /**
   * #59: snow coming. A thin high veil puts a ring round the low sun: the sky inside it a shade
   * darker, a reddish inner edge, a bluish outer one, and sundogs either side as it sets. After
   * dark it's a pale ring round the moon. Drawn into the light map, so it shows on snow and bare
   * ground alike.
   */
  private halo(c: CanvasRenderingContext2D, d: number, halo: number) {
    const w = this.lw, h = this.lh;
    const R = Math.min(w, h) * 0.38, cx = w * 0.24, cy = h * 0.26;
    const night = Math.min(1, Math.max(0, (d - 0.55) * 2.2));
    const day = 1 - night;
    c.globalCompositeOperation = 'source-over';
    if (day > 0) {
      // The darker sky inside the ring, then its coloured edges.
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 1.16);
      const q = (x: number) => (x * halo * day).toFixed(3);
      g.addColorStop(0, `rgba(70,74,90,${q(0.05)})`);
      g.addColorStop(0.78, `rgba(70,74,90,${q(0.12)})`);
      g.addColorStop(0.84, `rgba(255,140,110,${q(0.26)})`);
      g.addColorStop(0.9, 'rgba(255,240,220,0)');
      g.addColorStop(0.97, `rgba(150,176,255,${q(0.2)})`);
      g.addColorStop(1, 'rgba(150,176,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      // Sundogs: two bright patches level with the sun while it's low.
      const low = Math.max(0, Math.sin(Math.min(1, d * 1.6) * Math.PI)) * day;
      if (low > 0.05) {
        c.globalCompositeOperation = 'lighter';
        for (const x of [cx - R * 0.87, cx + R * 0.87]) {
          const r = R * 0.2, sg = c.createRadialGradient(x, cy, 0, x, cy, r);
          sg.addColorStop(0, `rgba(120,96,60,${(0.7 * halo * low).toFixed(3)})`);
          sg.addColorStop(0.5, `rgba(110,60,30,${(0.3 * halo * low).toFixed(3)})`);
          sg.addColorStop(1, 'rgba(110,60,30,0)');
          c.fillStyle = sg; c.fillRect(x - r, cy - r, r * 2, r * 2);
        }
        c.globalCompositeOperation = 'source-over';
      }
    }
    if (night > 0) {
      // A pale ring of moonlight.
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 1.1);
      g.addColorStop(0, 'rgba(60,70,100,0)');
      g.addColorStop(0.5, `rgba(60,70,100,${(0.55 * halo * night).toFixed(3)})`);
      g.addColorStop(1, 'rgba(60,70,100,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'source-over';
    }
  }

  /** Soft dark corners, multiplied in with the light (#48: tighter and darker in low spirits). */
  private vignette(c: CanvasRenderingContext2D, gold = 0, lonely = 0) {
    const w = this.lw, h = this.lh, v = vignetteOf(gold, lonely);
    c.globalCompositeOperation = 'source-over';
    const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * v.inner, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${v.alpha.toFixed(3)})`);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }

  /** What a day's weather puts in the air where you stand: which flakes, how many, how hard they blow. */
  private air(w: Weather, st: SkyState): { kind: FlakeKind | null; n: number; wind: number } {
    // #47: out in the open the weather drives harder and thicker; in deep timber it slows and thins.
    const open = st.open, thick = 0.7 + 0.6 * open;
    const blowing = w === 'wind' && (st.snowGround > 0.3 || st.leaves > 0.2); // spindrift or leaves on a windy day
    const kind: FlakeKind | null = w === 'rain' ? 'rain' : w === 'snow' ? 'snow' : w === 'blizzard' ? 'bliz' : blowing ? 'blow' : null;
    const n = kind === 'blow' ? 40 + 200 * open : kind === 'rain' ? 260 * thick : kind === 'snow' ? 220 * thick : kind === 'bliz' ? 520 * thick : 0;
    const wind = (kind === 'bliz' ? -150 : kind === 'rain' ? -50 : kind === 'blow' ? -170 : -22) * (0.45 + 1.1 * open);
    return { kind, n, wind };
  }

  private drawWeather(dt: number, st: SkyState) {
    const c = this.wx.getContext();
    const w = this.ww, h = this.wh;
    // #59: over 23:00-01:00 today's weather thins out as tomorrow's comes in, instead of flipping at midnight.
    const bl = st.blend ?? { a: st.weather, b: st.weather, t: 1 };
    const layers = bl.a === bl.b || bl.t >= 1 ? [{ w: bl.b, share: 1 }] : [{ w: bl.a, share: 1 - bl.t }, { w: bl.b, share: bl.t }];
    const plan = layers.map((L) => ({ ...L, ...this.air(L.w, st) })).filter((p) => p.kind && p.share > 0);
    for (const k of this.pools.keys()) if (!plan.some((p) => p.kind === k)) this.pools.delete(k);
    if (!plan.length) { this.wxImg.setVisible(false); return; }
    this.wxImg.setVisible(true);
    c.clearRect(0, 0, w, h);
    // Night dims the flakes too (the light map sits under this layer).
    const lit = 1 - st.dark * 0.6;
    for (const p of plan) this.drawFlakes(c, dt, st, p.kind!, Math.round(p.n * p.share), p.wind, lit);
    const bliz = plan.find((p) => p.kind === 'bliz');
    if (bliz) {
      // Drifting curtains of blown snow.
      const g = c.createLinearGradient(0, 0, w, h);
      const q = (Math.sin(this.t * 0.7) + 1) / 2, a = lit * bliz.share;
      g.addColorStop(0, `rgba(226,232,240,${(0.1 + q * 0.08) * a})`);
      g.addColorStop(0.5, `rgba(226,232,240,${(0.16 - q * 0.05) * a})`);
      g.addColorStop(1, `rgba(226,232,240,${(0.09 + q * 0.07) * a})`);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    if (st.focus) for (const p of plan) if (p.kind === 'bliz' || p.kind === 'snow') this.whiteout(c, st, p.kind === 'bliz', p.share);
    this.wx.refresh();
  }

  private drawFlakes(c: CanvasRenderingContext2D, dt: number, st: SkyState, kind: FlakeKind, n: number, wind: number, lit: number) {
    const w = this.ww, h = this.wh;
    let flakes = this.pools.get(kind);
    if (!flakes) this.pools.set(kind, (flakes = []));
    while (flakes.length < n) flakes.push({ x: Math.random() * w, y: Math.random() * h, z: Math.random(), ph: Math.random() * 6.28 });
    if (flakes.length > n) flakes.length = n;
    if (kind === 'rain') {
      c.strokeStyle = `rgba(190,205,230,${0.4 * lit})`; c.lineWidth = 0.8;
      c.beginPath();
      for (const f of flakes) {
        const v = 380 + f.z * 260;
        f.y += v * dt; f.x += wind * (0.6 + f.z) * dt;
        if (f.y > h) { f.y = -8; f.x = Math.random() * (w + 60); }
        if (f.x < -10) f.x += w + 20;
        const len = 4 + f.z * 6;
        c.moveTo(f.x, f.y); c.lineTo(f.x + wind * 0.012 * len, f.y + len);
      }
      c.stroke();
    } else if (kind === 'blow') {
      // Spindrift skating along the ground, or the last leaves tumbling past.
      const snowy = st.snowGround > 0.3;
      for (const f of flakes) {
        f.x += wind * (0.6 + f.z) * dt;
        f.y += (Math.sin(this.t * 2.1 + f.ph) * 14 + 6) * dt;
        if (f.x < -12) { f.x = w + 10; f.y = Math.random() * h; }
        if (f.y > h + 2) f.y = -2;
        if (snowy) {
          c.strokeStyle = `rgba(255,255,255,${(0.25 + f.z * 0.35) * lit})`; c.lineWidth = 0.6 + f.z;
          c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - wind * 0.03 * (1 + f.z), f.y - 0.5); c.stroke();
        } else {
          const hue = f.ph > 3.1 ? '196,140,52' : '168,96,40';
          c.fillStyle = `rgba(${hue},${0.8 * lit})`;
          c.save(); c.translate(f.x, f.y); c.rotate(this.t * 4 + f.ph); c.fillRect(-1.2 - f.z, -0.6, 2.4 + f.z * 2, 1.2); c.restore();
        }
      }
    } else {
      const bliz = kind === 'bliz';
      for (const f of flakes) {
        const v = (bliz ? 90 : 26) + f.z * (bliz ? 120 : 40);
        f.y += v * dt;
        f.x += (wind * (0.5 + f.z) + Math.sin(this.t * 1.3 + f.ph) * (8 + f.z * 10)) * dt;
        if (f.y > h + 2) { f.y = -3; f.x = Math.random() * (w + 80); }
        if (f.x < -4) f.x += w + 8; else if (f.x > w + 4) f.x -= w + 8;
        const r = 0.45 + f.z * 1.1;
        c.fillStyle = `rgba(255,255,255,${(0.55 + f.z * 0.4) * lit})`;
        c.beginPath(); c.arc(f.x, f.y, r, 0, 6.283); c.fill();
      }
    }
  }

  /**
   * #61 Whiteout: the world closes in round you. A clear ring a few tiles across (smaller out in
   * the open, wider in timber), then everything fades into blowing white that pulses with the
   * gusts. Heavy snow does the same, gentler and wider. At night the white is a dark grey.
   */
  private whiteout(c: CanvasRenderingContext2D, st: SkyState, bliz: boolean, share = 1) {
    const w = this.ww, h = this.wh;
    const wv = this.scene.cameras.main.worldView;
    const { kx, ky } = this.scaleOf(2); // world px -> weather px
    const tile = 16 * kx;
    const x = (st.focus!.x - wv.x) * kx, y = (st.focus!.y - lift(8) - wv.y) * ky;
    const gust = Math.sin(this.t * 0.9) * 0.5 + Math.sin(this.t * 2.3 + 1) * 0.25;
    const ring = whiteoutRing(bliz, st.open);
    const r0 = ring.clear * tile * (1 - 0.06 * gust);
    const r1 = r0 + ring.fade * tile;
    const a = ring.white * (0.94 + 0.06 * gust) * share;
    const col = mix([226, 232, 240], [34, 42, 62], st.dark * 0.9).map(Math.round).join(',');
    // #85: tiles round you on the ground, so an ellipse like the ground itself.
    const sq = ky / kx;
    const g = c.createRadialGradient(0, 0, r0, 0, 0, r1);
    g.addColorStop(0, `rgba(${col},0)`);
    g.addColorStop(0.45, `rgba(${col},${(a * 0.5).toFixed(3)})`);
    g.addColorStop(1, `rgba(${col},${a.toFixed(3)})`);
    c.save(); c.translate(x, y); c.scale(1, sq);
    c.fillStyle = g; c.fillRect(-x, -y / sq, w, h / sq);
    c.restore();
  }

  destroy() {
    this.lightImg?.destroy(); this.wxImg?.destroy(); this.glowImg?.destroy();
  }
}
