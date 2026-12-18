/**
 * Living tells of damp ground (#47): puddles that gather on it while it rains, and ground fog that
 * lies over it at dawn. Looks only; uses the sim's own dampOf, so what you see is what a camp there
 * would feel. #67: and sea smoke, wisps of steam rising off open water on a cold dawn before freeze-up.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { dampOf, Tile } from '../sim/world';
import { hourOf, snowCover, iceState, sunTimes } from '../sim/climate';
import { hashXY } from './art/noise';
import { TS } from './textures';
import { OBJ_ART } from './art/sprites';
import { seaSmoke } from './cold-look';
import { UP, lift } from './view';
import { standingWater, wellStep } from './site-look';

interface Cue { img: Phaser.GameObjects.Image; x: number; y: number; ph: number; on: number }
/** A wisp of sea smoke: rises, leans downwind (west) and thins, then another starts in its place. */
interface Wisp extends Cue { t: number; life: number; w: number }

const R = 9; // tiles round you
const MAX_FOG = 36;

export class SiteCues {
  private puddles = new Map<number, Cue>();
  private fog = new Map<number, Cue>();
  private smoke = new Map<number, Wisp>();
  /** Dec 18: water standing in the hollows of soaked ground (not only when it rains). */
  private pools = new Map<number, Cue>();
  /** Dec 18: water welling up round your boots while you stand on soaked ground. */
  private well: Phaser.GameObjects.Image | null = null;
  private wellLevel = 0;
  private acc = 1;
  private t = 0;

  constructor(private scene: Phaser.Scene, private g: Game) {}

  /** `boots`: where you stand (world px, your feet) and whether you're standing still; null indoors or at the end. */
  update(dt: number, boots: { x: number; y: number; still: boolean } | null = null) {
    this.t += dt;
    const g = this.g, s = g.s;
    const hour = hourOf(s.minute), wx = g.climate.weather;
    const bare = snowCover(g.season) < 0.25;
    const rain = wx === 'rain' && bare;
    const frozen = iceState(g.season) !== 'open', snow = snowCover(g.season);
    // Water wells round your boots (soaked ground only).
    const tx = Math.floor(s.x), ty = Math.floor(s.y);
    const damp = boots && g.inBounds(tx, ty) && g.tileAt(tx, ty) !== Tile.Rock ? dampOf((a, b) => g.tileAt(a, b), tx, ty) : 0;
    this.wellLevel = wellStep(this.wellLevel, dt, !!boots?.still, damp, snow, frozen);
    if (this.wellLevel > 0 && boots) {
      if (!this.well) this.well = this.scene.add.image(0, 0, 'puddle').setDepth(-3.4);
      const k = this.wellLevel;
      this.well.setVisible(true).setPosition(boots.x, boots.y - 1).setScale((0.45 + 0.45 * k) / OBJ_ART, ((0.45 + 0.45 * k) * 0.8) / OBJ_ART).setAlpha(0.85 * k);
    } else this.well?.setVisible(false);
    for (const [k, p] of this.pools) {
      const on = standingWater(1, snow, frozen);
      p.on = Math.max(0, Math.min(1, p.on + (on ? dt / 2 : -dt / 8)));
      p.img.setAlpha(p.on * (0.62 + 0.06 * Math.sin(this.t * 0.4 + p.ph)));
      if (p.on <= 0 && !on) { p.img.destroy(); this.pools.delete(k); }
    }
    // Ground fog from first light until the sun burns it off, on calm mornings.
    const rise = sunTimes(g.day).rise, from = rise - 0.8, to = rise + 2.6;
    const dawn = hour >= from && hour < to && wx !== 'wind' && wx !== 'blizzard' && iceState(g.season) !== 'solid';
    const fogA = dawn ? Math.min(1, (hour - from) / 1) * Math.min(1, (to - hour) / 1.5) : 0;
    const smokeA = seaSmoke(s.seed, g.day, hour, g.sky);
    this.acc += dt;
    if (this.acc > 0.6) { this.acc = 0; this.place(rain, fogA > 0, smokeA > 0, standingWater(1, snow, frozen)); }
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
    for (const [k, w] of this.smoke) {
      w.on = Math.max(0, Math.min(1, w.on + (smokeA > 0 ? dt / 4 : -dt / 5)));
      w.t += dt;
      if (w.t >= w.life) w.t -= w.life; // a new wisp starts where the last one did
      const p = w.t / w.life;
      // A wisp rising off the water stands up off it (#86).
      w.img.setPosition(w.x - p * 9, w.y - lift(p * 12))
        .setScale((w.w * (0.5 + p * 0.6)) / OBJ_ART, (w.w * (1.1 + p * 1.6) * UP) / OBJ_ART)
        .setAlpha(w.on * smokeA * 0.42 * Math.sin(p * Math.PI));
      if (w.on <= 0 && smokeA <= 0) { w.img.destroy(); this.smoke.delete(k); }
    }
  }

  /** Damp land tiles round you get puddles (some of them) when it rains, fog at dawn. */
  private place(rain: boolean, fog: boolean, smoke = false, pools = false) {
    if (!rain && !fog && !smoke && !pools) return;
    const g = this.g, w = g.world;
    const tx = Math.floor(g.s.x), ty = Math.floor(g.s.y);
    const at = (x: number, y: number) => g.tileAt(x, y);
    const wet: { x: number; y: number; k: number; h: number; d: number }[] = [];
    for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
      if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
      const t = at(x, y);
      if (t === Tile.Water || t === Tile.Deep || t === Tile.Creek) {
        // Steam off open water: a wisp over about one water tile in four (nearest first, below).
        const k = g.idx(x, y), h = hashXY(x, y, 2203);
        if (smoke && !this.smoke.has(k) && (h & 3) !== 0 && ((h >>> 2) & 7) < 3) wet.push({ x, y, k, h, d: Math.hypot(x - tx, y - ty) });
        continue;
      }
      if (t === Tile.Rock) continue;
      const d = dampOf(at, x, y);
      if (d <= 0) continue;
      const k = g.idx(x, y), h = hashXY(x, y, 4711);
      // "Water stands in the hollows between the tussocks": a pool or two on every soaked tile.
      if (pools && d >= 1 && !this.pools.has(k) && (h >>> 26 & 3) !== 0 && !g.objIndex.get(k)?.length) {
        const px = (x + 0.25 + ((h >>> 3) & 15) / 30) * TS, py = (y + 0.35 + ((h >>> 7) & 15) / 34) * TS;
        const img = this.scene.add.image(px, py, 'puddle').setScale((0.55 + ((h >>> 11) & 7) / 16) / OBJ_ART, (0.45 + ((h >>> 11) & 7) / 20) / OBJ_ART).setDepth(-3.6).setAlpha(0);
        this.pools.set(k, { img, x: px, y: py, ph: (h & 255) / 40, on: 0 });
      }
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
    // Sea smoke shares the fog's cap, the water nearest you first.
    wet.sort((a, b) => a.d - b.d);
    for (const { x, y, k, h } of wet) {
      if (this.fog.size + this.smoke.size >= MAX_FOG) break;
      const px = (x + 0.2 + ((h >>> 5) & 15) / 25) * TS, py = (y + 0.3 + ((h >>> 9) & 15) / 30) * TS;
      const img = this.scene.add.image(px, py, 'puff').setDepth(py + 2).setAlpha(0);
      const life = 5 + ((h >>> 13) & 7) * 0.6;
      this.smoke.set(k, { img, x: px, y: py, ph: 0, on: 0, t: (((h >>> 16) & 255) / 255) * life, life, w: 1.4 + ((h >>> 24) & 7) * 0.15 });
    }
    // Let go of whatever is far behind you.
    for (const m of [this.puddles, this.fog, this.smoke, this.pools] as Map<number, Cue>[]) for (const [k, c] of m) if (Math.abs(c.x / TS - tx) > R + 3 || Math.abs(c.y / TS - ty) > R + 3) { c.img.destroy(); m.delete(k); }
  }

  destroy() {
    for (const m of [this.puddles, this.fog, this.smoke, this.pools] as Map<number, Cue>[]) { for (const c of m.values()) c.img.destroy(); m.clear(); }
    this.well?.destroy(); this.well = null;
  }
}
