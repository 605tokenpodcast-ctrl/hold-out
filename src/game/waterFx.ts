/**
 * Living water (#63): foam lapping at the shore, cat's-paws running across the lake on windy days,
 * rain rings, and fish rising at dawn and dusk as often as the fish are really biting. Looks only:
 * reads the sim, never writes it, and uses Math.random / hashXY, never the sim's luck.
 */
import Phaser from 'phaser';
import { UP, lift } from './view';
import type { Game } from '../sim/game';
import { Tile, isWater } from '../sim/world';
import { hourOf, iceState } from '../sim/climate';
import { fishRate } from '../sim/wildlife';
import { hashXY } from './art/noise';
import { TS } from './textures';
import { OBJ_ART } from './art/sprites';
import { riseRate, lapStrength, catspawRate, rainRingRate } from './water-rates';

interface Lap { img: Phaser.GameObjects.Image; x: number; y: number; nx: number; ny: number; ph: number; on: number }
interface Fx { img: Phaser.GameObjects.Image; t: number; life: number; kind: 'ring' | 'rise' | 'splash' | 'paw'; sx: number; vx: number }

const R = 10; // tiles round you
const MAX_LAPS = 28;
const MAX_FX = 40;

export class WaterFx {
  private laps = new Map<number, Lap>();
  private fx: Fx[] = [];
  private acc = 1;
  private t = 0;
  /** Open water and shore tiles round you, refreshed as you move. */
  private water: number[] = [];
  private around = '';

  constructor(private scene: Phaser.Scene, private g: Game, private exposure: () => number) {}

  update(dt: number) {
    this.t += dt;
    const g = this.g;
    const open = iceState(g.day) === 'open';
    this.acc += dt;
    if (this.acc > 0.6) { this.acc = 0; this.scan(open); }
    const wx = g.climate.weather, hour = hourOf(g.s.minute);
    // Shore lapping: foam that swells up the beach and draws back.
    const lap = open ? lapStrength(wx, this.exposure()) : 0;
    for (const [k, l] of this.laps) {
      l.on = Math.max(0, Math.min(1, l.on + (open ? dt / 2 : -dt / 2)));
      const swell = Math.sin(this.t * (1.1 + lap * 0.9) + l.ph);
      l.img.setPosition(l.x + l.nx * swell * 1.6, l.y + l.ny * swell * 1.6);
      l.img.setAlpha(l.on * (0.18 + 0.5 * lap) * (0.55 + 0.45 * swell));
      if (l.on <= 0 && !open) { l.img.destroy(); this.laps.delete(k); }
    }
    if (open && this.water.length) {
      // Rain rings, cat's-paws and rises, each as often as its rate says.
      this.spawn(rainRingRate(wx) * dt, 'ring');
      this.spawn(catspawRate(wx) * dt, 'paw');
      this.spawn(riseRate(g.day, hour, fishRate(g)) * dt, 'rise');
    }
    for (const f of [...this.fx]) {
      f.t += dt;
      const p = f.t / f.life;
      if (p >= 1) { f.img.destroy(); this.fx.splice(this.fx.indexOf(f), 1); continue; }
      if (f.kind === 'ring') f.img.setScale((0.25 + p * 0.75) * f.sx / OBJ_ART).setAlpha(0.85 * (1 - p));
      else if (f.kind === 'rise') f.img.setScale((0.3 + p * 1.5) * f.sx / OBJ_ART).setAlpha(0.7 * (1 - p) * Math.min(1, p * 8));
      else if (f.kind === 'splash') f.img.setScale((0.5 + p * 0.6) / OBJ_ART, ((0.5 + p * 0.6) * UP) / OBJ_ART).setAlpha(1 - p).setY(f.img.y - lift(dt * 6 * (1 - p)));
      else { f.img.setX(f.img.x + f.vx * dt); f.img.setAlpha(0.6 * Math.sin(p * Math.PI)); }
    }
  }

  destroy() {
    for (const l of this.laps.values()) l.img.destroy();
    for (const f of this.fx) f.img.destroy();
    this.laps.clear(); this.fx = [];
  }

  private spawn(chance: number, kind: 'ring' | 'paw' | 'rise') {
    // A rate can be above one per frame (rain): spawn the whole part, then the fraction by chance.
    let n = Math.floor(chance) + (Math.random() < chance % 1 ? 1 : 0);
    while (n-- > 0 && this.fx.length < MAX_FX) {
      const k = this.water[(Math.random() * this.water.length) | 0];
      const w = this.g.world.w, x = (k % w) + Math.random(), y = Math.floor(k / w) + Math.random();
      const px = x * TS, py = y * TS;
      if (kind === 'ring') {
        this.fx.push({ img: this.scene.add.image(px, py, 'ripple').setDepth(-3).setAlpha(0), t: 0, life: 0.9, kind, sx: 0.55 + Math.random() * 0.35, vx: 0 });
      } else if (kind === 'paw') {
        // Wind blows from the east: the streaks run west.
        this.fx.push({ img: this.scene.add.image(px, py, 'catspaw').setDepth(-3).setAlpha(0).setScale((1.4 + Math.random() * 1.1) / OBJ_ART), t: 0, life: 2.4 + Math.random() * 1.6, kind, sx: 1, vx: -(10 + Math.random() * 8) });
      } else {
        // A rise: a ring or two spreading slowly from a little splash.
        const sx = 0.8 + Math.random() * 0.5;
        this.fx.push({ img: this.scene.add.image(px, py, 'ripple').setDepth(-3).setAlpha(0), t: 0, life: 2.2, kind: 'rise', sx, vx: 0 });
        this.fx.push({ img: this.scene.add.image(px, py, 'ripple').setDepth(-3).setAlpha(0), t: -0.45, life: 2.2, kind: 'rise', sx: sx * 0.7, vx: 0 });
        this.fx.push({ img: this.scene.add.image(px, py - lift(2), 'splash').setDepth(-2.9).setAlpha(0), t: 0, life: 0.45, kind: 'splash', sx: 1, vx: 0 });
      }
    }
  }

  /** Which water tiles are round you, and foam along the shore ones. */
  private scan(open: boolean) {
    const g = this.g, w = g.world;
    const tx = Math.floor(g.s.x), ty = Math.floor(g.s.y);
    const key = `${tx},${ty},${open}`;
    if (key === this.around) return;
    this.around = key;
    this.water = [];
    for (const [k, l] of this.laps) if (Math.abs(l.x / TS - tx) > R + 3 || Math.abs(l.y / TS - ty) > R + 3) { l.img.destroy(); this.laps.delete(k); }
    if (!open) return;
    const shore: { k: number; x: number; y: number; nx: number; ny: number; d: number }[] = [];
    for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
      if (!g.inBounds(x, y) || !isWater(g.tileAt(x, y))) continue;
      const k = g.idx(x, y);
      this.water.push(k);
      // A shore tile: which way is land?
      let nx = 0, ny = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && g.inBounds(x + dx, y + dy) && !isWater(g.tileAt(x + dx, y + dy))) { nx += dx; ny += dy; }
      }
      const len = Math.hypot(nx, ny);
      if (len && !this.laps.has(k) && g.tileAt(x, y) !== Tile.Creek) shore.push({ k, x, y, nx: nx / len, ny: ny / len, d: Math.hypot(x - tx, y - ty) });
    }
    // Foam on the nearest stretches of shore.
    shore.sort((a, b) => a.d - b.d);
    for (const c of shore) {
      if (this.laps.size >= MAX_LAPS) break;
      const h = hashXY(c.x, c.y, 6131);
      // The foam sits at the waterline, on the land side of the tile.
      const px = (c.x + 0.5 + c.nx * 0.42) * TS, py = (c.y + 0.5 + c.ny * 0.42) * TS;
      const img = this.scene.add.image(px, py, 'foam').setDepth(-3.2).setAlpha(0)
        .setRotation(Math.atan2(c.ny, c.nx) + Math.PI / 2).setScale((0.9 + ((h >>> 3) & 7) / 20) / OBJ_ART);
      this.laps.set(c.k, { img, x: px, y: py, nx: c.nx, ny: c.ny, ph: (h & 1023) / 160, on: 0 });
    }
  }
}
