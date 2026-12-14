/**
 * Living tells of damp ground (#47): puddles that gather on it while it rains, and ground fog that
 * lies over it at dawn. Looks only; uses the sim's own dampOf, so what you see is what a camp there
 * would feel.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { dampOf, Tile } from '../sim/world';
import { hourOf, snowCover, iceState, sunTimes } from '../sim/climate';
import { hashXY } from './art/noise';
import { TS } from './textures';
import { OBJ_ART } from './art/sprites';

interface Cue { img: Phaser.GameObjects.Image; x: number; y: number; ph: number; on: number }

const R = 9; // tiles round you
const MAX_FOG = 36;

export class SiteCues {
  private puddles = new Map<number, Cue>();
  private fog = new Map<number, Cue>();
  private acc = 1;
  private t = 0;

  constructor(private scene: Phaser.Scene, private g: Game) {}

  update(dt: number) {
    this.t += dt;
    const g = this.g, s = g.s;
    const hour = hourOf(s.minute), wx = g.climate.weather;
    const bare = snowCover(g.day) < 0.25;
    const rain = wx === 'rain' && bare;
    // Ground fog from first light until the sun burns it off, on calm mornings.
    const rise = sunTimes(g.day).rise, from = rise - 0.8, to = rise + 2.6;
    const dawn = hour >= from && hour < to && wx !== 'wind' && wx !== 'blizzard' && iceState(g.day) !== 'solid';
    const fogA = dawn ? Math.min(1, (hour - from) / 1) * Math.min(1, (to - hour) / 1.5) : 0;
    this.acc += dt;
    if (this.acc > 0.6) { this.acc = 0; this.place(rain, fogA > 0); }
    for (const [k, p] of this.puddles) {
      p.on = Math.max(0, Math.min(1, p.on + (rain ? dt / 3 : -dt / 25)));
      p.img.setAlpha(p.on * 0.9);
      if (p.on <= 0 && !rain) { p.img.destroy(); this.puddles.delete(k); }
    }
    for (const [k, f] of this.fog) {
      f.on = Math.max(0, Math.min(1, f.on + (fogA > 0 ? dt / 4 : -dt / 6)));
      const drift = Math.sin(this.t * 0.15 + f.ph) * 10; // a slow wander
      f.img.setPosition(f.x + drift, f.y + Math.sin(this.t * 0.2 + f.ph) * 2);
      f.img.setAlpha(f.on * fogA * (0.21 + 0.08 * Math.sin(this.t * 0.3 + f.ph)));
      if (f.on <= 0 && fogA <= 0) { f.img.destroy(); this.fog.delete(k); }
    }
  }

  /** Damp land tiles round you get puddles (some of them) when it rains, fog at dawn. */
  private place(rain: boolean, fog: boolean) {
    if (!rain && !fog) return;
    const g = this.g, w = g.world;
    const tx = Math.floor(g.s.x), ty = Math.floor(g.s.y);
    const at = (x: number, y: number) => g.tileAt(x, y);
    for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
      if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
      const t = at(x, y);
      if (t === Tile.Water || t === Tile.Deep || t === Tile.Creek || t === Tile.Rock) continue;
      const d = dampOf(at, x, y);
      if (d <= 0) continue;
      const k = g.idx(x, y), h = hashXY(x, y, 4711);
      if (rain && !this.puddles.has(k) && (h & 7) < (d >= 1 ? 3 : 2) && !g.objIndex.get(k)?.length) {
        const px = (x + 0.2 + ((h >>> 4) & 15) / 25) * TS, py = (y + 0.3 + ((h >>> 8) & 15) / 30) * TS;
        const img = this.scene.add.image(px, py, 'puddle').setScale((0.7 + ((h >>> 12) & 7) / 14) / OBJ_ART).setDepth(-3.5).setAlpha(0);
        this.puddles.set(k, { img, x: px, y: py, ph: 0, on: 0 });
      }
      if (fog && !this.fog.has(k) && this.fog.size < MAX_FOG && (h >>> 16 & 3) === 0) {
        const px = (x + 0.5) * TS, py = (y + 0.5) * TS;
        const img = this.scene.add.image(px, py, 'puff').setScale((5 + ((h >>> 18) & 7)) / OBJ_ART, (2.4 + ((h >>> 21) & 3) * 0.4) / OBJ_ART).setDepth(py + 2).setAlpha(0);
        this.fog.set(k, { img, x: px, y: py, ph: (h & 255) / 40, on: 0 });
      }
    }
    // Let go of whatever is far behind you.
    for (const m of [this.puddles, this.fog]) for (const [k, c] of m) if (Math.abs(c.x / TS - tx) > R + 3 || Math.abs(c.y / TS - ty) > R + 3) { c.img.destroy(); m.delete(k); }
  }

  destroy() {
    for (const m of [this.puddles, this.fog]) { for (const c of m.values()) c.img.destroy(); m.clear(); }
  }
}
