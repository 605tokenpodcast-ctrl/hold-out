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
import type { Weather } from '../sim/climate';
import { view } from './textures';
import { whiteoutRing } from './weather-look';

export interface Light { x: number; y: number; r: number; color: [number, number, number]; a: number }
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
}

interface Flake { x: number; y: number; z: number; ph: number }

const DAY: [number, number, number] = [255, 253, 248];
const OVERCAST: [number, number, number] = [222, 228, 236];
const DUSK: [number, number, number] = [255, 168, 120];
const NIGHT: [number, number, number] = [44, 56, 104];

const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Sky {
  private light!: Phaser.Textures.CanvasTexture;
  private lightImg!: Phaser.GameObjects.Image;
  private wx!: Phaser.Textures.CanvasTexture;
  private wxImg!: Phaser.GameObjects.Image;
  private dayKey = '';
  private flakes: Flake[] = [];
  private t = 0;
  private lw = 0; private lh = 0; private ww = 0; private wh = 0;

  constructor(private scene: Phaser.Scene) {
    this.resize();
  }

  /** Remakes the canvases at the screen's new size. */
  resize() {
    const s = this.scene;
    const cssW = s.scale.width / view.dpr, cssH = s.scale.height / view.dpr;
    this.lw = Math.max(8, Math.ceil(cssW / 4)); this.lh = Math.max(8, Math.ceil(cssH / 4));
    this.ww = Math.max(8, Math.ceil(cssW / 2)); this.wh = Math.max(8, Math.ceil(cssH / 2));
    for (const k of ['sky_light', 'sky_wx']) if (s.textures.exists(k)) s.textures.remove(k);
    this.lightImg?.destroy(); this.wxImg?.destroy();
    this.light = s.textures.createCanvas('sky_light', this.lw, this.lh)!;
    this.wx = s.textures.createCanvas('sky_wx', this.ww, this.wh)!;
    this.dayKey = '';
    this.lightImg = s.add.image(0, 0, 'sky_light').setOrigin(0, 0).setScrollFactor(0).setDepth(1e6).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.wxImg = s.add.image(0, 0, 'sky_wx').setOrigin(0, 0).setScrollFactor(0).setDepth(1e6 + 2);
    this.fit();
  }

  /** Scroll-factor-0 images still zoom round the screen centre with the camera: undo that. */
  fit() {
    const s = this.scene, z = s.cameras.main.zoom;
    const W = s.scale.width, H = s.scale.height;
    const pos = [(W / 2) * (1 - 1 / z), (H / 2) * (1 - 1 / z)];
    this.lightImg.setPosition(pos[0], pos[1]).setScale(W / this.lw / z, H / this.lh / z);
    this.wxImg.setPosition(pos[0], pos[1]).setScale(W / this.ww / z, H / this.wh / z);
  }

  draw(dt: number, st: SkyState) {
    this.t += dt;
    this.drawLight(st);
    this.drawWeather(dt, st);
  }

  private drawLight(st: SkyState) {
    const c = this.light.getContext();
    const w = this.lw, h = this.lh;
    const grey = st.weather === 'overcast' || st.weather === 'rain' || st.weather === 'snow' ? 1 : st.weather === 'blizzard' ? 0.8 : st.weather === 'wind' ? 0.4 : 0;
    let col = mix(DAY, OVERCAST, grey);
    const d = st.dark;
    // Dusk and dawn glow warm on the way down to night (less so under cloud).
    const twi = Math.max(0, Math.sin(Math.min(1, d * 1.6) * Math.PI)) * (1 - grey * 0.7);
    col = mix(col, DUSK, twi * 0.45);
    col = mix(col, NIGHT, Math.pow(d, 1.25));
    const fill = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
    // Plain daylight doesn't change from frame to frame: don't redraw or re-upload it.
    const still = d <= 0.02 && !st.aurora;
    if (still && this.dayKey === fill) return;
    this.dayKey = still ? fill : '';
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = fill;
    c.fillRect(0, 0, w, h);
    if (still) { this.vignette(c); this.light.refresh(); return; }
    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const k = (cam.zoom / view.dpr) / 4; // world px -> light-map px
    c.globalCompositeOperation = 'lighter';
    for (const L of st.lights) {
      const x = (L.x - wv.x) * k, y = (L.y - wv.y) * k, r = L.r * k;
      if (x < -r || y < -r || x > w + r || y > h + r) continue;
      const a = L.a * Math.min(1, d * 1.3);
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${L.color[0]},${L.color[1]},${L.color[2]},${a})`);
      g.addColorStop(0.45, `rgba(${L.color[0]},${L.color[1]},${L.color[2]},${a * 0.45})`);
      g.addColorStop(1, `rgba(${L.color[0]},${L.color[1]},${L.color[2]},0)`);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    if (st.aurora && d > 0.5) {
      // Slow green and violet curtains washing over the snow.
      for (let i = 0; i < 3; i++) {
        const y0 = h * (0.15 + i * 0.12) + Math.sin(this.t * 0.3 + i) * h * 0.05;
        const g = c.createLinearGradient(0, y0 - h * 0.2, 0, y0 + h * 0.25);
        const a = 0.16 * (d - 0.5) * 2 * (0.7 + 0.3 * Math.sin(this.t * 0.5 + i * 2));
        const tone = i === 1 ? '150,90,200' : '60,220,140';
        g.addColorStop(0, `rgba(${tone},0)`); g.addColorStop(0.5, `rgba(${tone},${a})`); g.addColorStop(1, `rgba(${tone},0)`);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, y0 - h * 0.2);
        for (let x = 0; x <= w; x += 8) c.lineTo(x, y0 - h * 0.2 + Math.sin(x * 0.04 + this.t * 0.6 + i) * h * 0.06);
        c.lineTo(w, y0 + h * 0.25); c.lineTo(0, y0 + h * 0.25); c.closePath(); c.fill();
      }
    }
    this.vignette(c);
    this.light.refresh();
  }

  /** Soft dark corners, multiplied in with the light. */
  private vignette(c: CanvasRenderingContext2D) {
    const w = this.lw, h = this.lh;
    c.globalCompositeOperation = 'source-over';
    const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }

  private drawWeather(dt: number, st: SkyState) {
    const c = this.wx.getContext();
    const w = this.ww, h = this.wh;
    const wx = st.weather;
    // #47: out in the open the weather drives harder and thicker; in deep timber it slows and thins.
    const open = st.open, thick = 0.7 + 0.6 * open;
    const blowing = wx === 'wind' && (st.snowGround > 0.3 || st.leaves > 0.2); // spindrift or leaves on a windy day
    const n = Math.round((wx === 'rain' ? 260 : wx === 'snow' ? 220 : wx === 'blizzard' ? 520 : blowing ? 40 + 200 * open : 0) * (blowing ? 1 : thick));
    const was = this.flakes.length;
    if (!n && !was) { this.wxImg.setVisible(false); return; }
    this.wxImg.setVisible(true);
    c.clearRect(0, 0, w, h);
    while (this.flakes.length < n) this.flakes.push({ x: Math.random() * w, y: Math.random() * h, z: Math.random(), ph: Math.random() * 6.28 });
    if (this.flakes.length > n) this.flakes.length = n;
    const rain = wx === 'rain', bliz = wx === 'blizzard';
    const wind = (bliz ? -150 : rain ? -50 : blowing ? -170 : -22) * (0.45 + 1.1 * open);
    // Night dims the flakes too (the light map sits under this layer).
    const lit = 1 - st.dark * 0.6;
    if (rain) {
      c.strokeStyle = `rgba(190,205,230,${0.4 * lit})`; c.lineWidth = 0.8;
      c.beginPath();
      for (const f of this.flakes) {
        const v = 380 + f.z * 260;
        f.y += v * dt; f.x += wind * (0.6 + f.z) * dt;
        if (f.y > h) { f.y = -8; f.x = Math.random() * (w + 60); }
        if (f.x < -10) f.x += w + 20;
        const len = 4 + f.z * 6;
        c.moveTo(f.x, f.y); c.lineTo(f.x + wind * 0.012 * len, f.y + len);
      }
      c.stroke();
    } else if (blowing) {
      // Spindrift skating along the ground, or the last leaves tumbling past.
      const snowy = st.snowGround > 0.3;
      for (const f of this.flakes) {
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
      for (const f of this.flakes) {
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
    if (bliz) {
      // Drifting curtains of blown snow.
      const g = c.createLinearGradient(0, 0, w, h);
      const p = (Math.sin(this.t * 0.7) + 1) / 2;
      g.addColorStop(0, `rgba(226,232,240,${(0.1 + p * 0.08) * lit})`);
      g.addColorStop(0.5, `rgba(226,232,240,${(0.16 - p * 0.05) * lit})`);
      g.addColorStop(1, `rgba(226,232,240,${(0.09 + p * 0.07) * lit})`);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    if ((bliz || wx === 'snow') && st.focus) this.whiteout(c, st, bliz);
    this.wx.refresh();
  }

  /**
   * #61 Whiteout: the world closes in round you. A clear ring a few tiles across (smaller out in
   * the open, wider in timber), then everything fades into blowing white that pulses with the
   * gusts. Heavy snow does the same, gentler and wider. At night the white is a dark grey.
   */
  private whiteout(c: CanvasRenderingContext2D, st: SkyState, bliz: boolean) {
    const w = this.ww, h = this.wh;
    const cam = this.scene.cameras.main, wv = cam.worldView;
    const k = (cam.zoom / view.dpr) / 2; // world px -> weather px
    const tile = 16 * k;
    const x = (st.focus!.x - wv.x) * k, y = (st.focus!.y - 8 - wv.y) * k;
    const gust = Math.sin(this.t * 0.9) * 0.5 + Math.sin(this.t * 2.3 + 1) * 0.25;
    const ring = whiteoutRing(bliz, st.open);
    const r0 = ring.clear * tile * (1 - 0.06 * gust);
    const r1 = r0 + ring.fade * tile;
    const a = ring.white * (0.94 + 0.06 * gust);
    const col = mix([226, 232, 240], [34, 42, 62], st.dark * 0.9).map(Math.round).join(',');
    const g = c.createRadialGradient(x, y, r0, x, y, r1);
    g.addColorStop(0, `rgba(${col},0)`);
    g.addColorStop(0.45, `rgba(${col},${(a * 0.5).toFixed(3)})`);
    g.addColorStop(1, `rgba(${col},${a.toFixed(3)})`);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }

  destroy() {
    this.lightImg?.destroy(); this.wxImg?.destroy();
  }
}
