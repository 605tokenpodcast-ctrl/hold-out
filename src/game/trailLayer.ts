/**
 * #60: draws your trail (trail.ts) with a small pool of images: only the prints in view, redrawn
 * when the camera moves to a new block or every ten game minutes, so walking about costs
 * nothing per frame. The trail is kept on the device for the run it belongs to, outside the save.
 */
import Phaser from 'phaser';
import { OBJ_ART } from './art/sprites';
import { FillClock, PRINT_ALPHA, printAlpha, loadTrail, saveTrail, TRAIL_CAP, type TrailPoint } from './trail';
import type { Sky } from '../sim/climate';

const BLOCK = 128; // world px (8 tiles)
const SHOW_MAX = 900;

export class TrailLayer {
  private pts: TrailPoint[] = [];
  private buckets = new Map<string, number[]>();
  private pool: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private key = '';
  private clock: FillClock;
  private unsaved = 0;
  private lastSave = 0;

  constructor(private scene: Phaser.Scene, seed: number, private run: string, now: number, wild: Sky = false,
    /** How deep you waded where a print is, 0 to 1 (deep winter): there's a furrow, not a print. */ private waded: (p: TrailPoint) => number = () => 0) {
    this.clock = new FillClock(seed, wild);
    // #98: each run keeps its own trail, so switching runs on one device doesn't wipe it.
    let pts: TrailPoint[] = [];
    // '' (#124 a camp tour): prints for this visit only, nothing read or kept.
    if (run) try { pts = loadTrail(localStorage, run); } catch { /* storage blocked */ }
    // Prints from later than now belong to an earlier attempt at the same seed: start afresh.
    this.pts = pts.some((p) => p.minute > now) ? [] : pts;
    this.reindex();
  }

  get count() { return this.pts.length; }
  get shown() { return this.used; }

  add(p: TrailPoint) {
    this.pts.push(p);
    if (this.pts.length > TRAIL_CAP + 400) { this.pts.splice(0, this.pts.length - TRAIL_CAP); this.reindex(); }
    else this.bucket(p.x, p.y).push(this.pts.length - 1);
    // Show it now (it's where you stand, so in view); the next rebuild takes it from there.
    if (this.used < SHOW_MAX) this.place(this.used++, p, printAlpha(this.clock, p, p.minute));
    if (++this.unsaved >= 60 || performance.now() - this.lastSave > 20000) this.save();
  }

  /** Redraws the prints in view when the view moves a block or the game clock moves ten minutes. */
  update(view: Phaser.Geom.Rectangle, now: number) {
    const bx0 = Math.floor(view.x / BLOCK) - 1, by0 = Math.floor(view.y / BLOCK) - 1;
    const bx1 = Math.floor((view.x + view.width) / BLOCK) + 1, by1 = Math.floor((view.y + view.height) / BLOCK) + 1;
    const key = `${bx0},${by0},${bx1},${by1},${Math.floor(now / 10)}`;
    if (key === this.key) return;
    this.key = key;
    const idx: number[] = [];
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
      const list = this.buckets.get(`${bx},${by}`);
      if (list) idx.push(...list);
    }
    idx.sort((a, b) => b - a); // newest first, so a crowded view keeps the freshest
    let n = 0;
    for (const i of idx) {
      if (n >= SHOW_MAX) break;
      const p = this.pts[i];
      const a = printAlpha(this.clock, p, now);
      if (a > 0.02) this.place(n++, p, a);
    }
    for (let i = n; i < this.used; i++) this.pool[i].setVisible(false);
    this.used = n;
  }

  /** Writes the trail to the device (throttled; also on leaving the scene). */
  save() {
    this.unsaved = 0; this.lastSave = performance.now();
    if (!this.run) return;
    try { saveTrail(localStorage, this.run, this.pts); } catch { /* storage full or blocked */ }
  }

  destroy() {
    this.save();
    for (const img of this.pool) img.destroy();
    this.pool = [];
  }

  private place(i: number, p: TrailPoint, a: number) {
    let img = this.pool[i];
    if (!img) this.pool[i] = img = this.scene.add.image(0, 0, 'print').setScale(0.7 / OBJ_ART).setDepth(-3);
    const deep = this.waded(p), tex = deep ? 'furrow' : 'print';
    if (img.texture.key !== tex) img.setTexture(tex);
    // On snowshoes it's a trough, wider and shallow.
    img.setScale(deep ? (deep < 1 ? 1.1 : 1) / OBJ_ART : 0.7 / OBJ_ART).setPosition(p.x, p.y).setRotation(p.ang).setAlpha(deep ? Math.min(1, a / PRINT_ALPHA.snow) * (0.45 + 0.55 * deep) : a).setVisible(true);
  }

  private bucket(x: number, y: number): number[] {
    const k = `${Math.floor(x / BLOCK)},${Math.floor(y / BLOCK)}`;
    let list = this.buckets.get(k);
    if (!list) this.buckets.set(k, (list = []));
    return list;
  }

  private reindex() {
    this.buckets.clear();
    this.pts.forEach((p, i) => this.bucket(p.x, p.y).push(i));
    this.key = '';
  }
}
