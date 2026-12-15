/**
 * #65 noise you can see: small birds in the trees round you, flushing at a loud noise and trickling
 * back once the woods are quiet again. Rules in songbirds.ts; this only draws them. Looks only:
 * Math.random for the flutter, never the sim's random numbers.
 */
import Phaser from 'phaser';
import { UP, lift } from './view';
import type { Game } from '../sim/game';
import { dayOf } from '../sim/climate';
import { TS } from './textures';
import { OBJ_ART } from './art/sprites';
import { BIRD_CAP, FLUSH_REACH, PERCH_REACH, RETURN_GAP, flushCount, fleeAngle, newNoise, perchTrees, perchedWant } from './songbirds';

type Mode = 'in' | 'on' | 'off' | 'flush';
interface Bird {
  img: Phaser.GameObjects.Image;
  mode: Mode;
  x: number; y: number; tx: number; ty: number;
  /** Flight: seconds in, how long it lasts, velocity (flush) in world px/s. */
  t: number; dur: number; vx: number; vy: number;
  /** Seconds before it starts (a flush goes off as a ragged burst, not all at once). */
  wait: number;
  /** The tree it sits in (tile), and its next fidget. */
  tree: { x: number; y: number } | null;
  next: number; face: number;
}

const SC = 1 / OBJ_ART;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Songbirds {
  private birds: Bird[] = [];
  private prevUntil: number;
  private plan = 0;
  private clock = 0;
  private nextReturn = 0;

  constructor(
    private scene: Phaser.Scene,
    private g: Game,
    private treeAt: (x: number, y: number) => Phaser.GameObjects.Image | null,
    /** Where a flush went up (tiles), for its sound. */
    private heard?: (x: number, y: number) => void,
  ) {
    this.prevUntil = g.s.noiseUntil ?? 0;
  }

  /** Inside a shelter nothing is drawn, but a noise made in there mustn't flush the birds later. */
  watch() {
    const s = this.g.s;
    this.prevUntil = Math.max(this.prevUntil, s.noiseUntil ?? 0);
  }

  update(dt: number, dark: number) {
    this.clock += dt;
    const s = this.g.s, until = s.noiseUntil ?? 0;
    if (newNoise(this.prevUntil, until, s.minute)) this.flush(dark);
    this.prevUntil = Math.max(this.prevUntil, until);
    this.plan -= dt;
    if (this.plan <= 0) { this.plan = 1; this.think(dark); }
    for (const b of [...this.birds]) this.animate(b, dt);
  }

  destroy() {
    for (const b of this.birds) b.img.destroy();
    this.birds = [];
  }

  /** Once a second: how many should be sitting about, and who leaves or comes back. */
  private think(dark: number) {
    const g = this.g, s = g.s;
    const noisy = s.minute < (s.noiseUntil ?? 0);
    if (noisy) this.nextReturn = this.clock + rnd(...RETURN_GAP);
    const want = perchedWant(g.seasonOf(dayOf(s.minute)), dark, g.climate.weather, noisy);
    // Birds whose tree is gone, or that you've walked well away from, slip off.
    for (const b of this.birds) {
      if (b.mode !== 'on' && b.mode !== 'in') continue;
      const far = !b.tree || Math.hypot(b.tree.x - s.x, b.tree.y - s.y) > PERCH_REACH + 3;
      if (far || !this.treeAt(b.tree!.x, b.tree!.y)) this.leave(b);
    }
    const sitting = this.birds.filter((b) => b.mode === 'on' || b.mode === 'in');
    while (sitting.length > want) this.leave(sitting.pop()!);
    if (sitting.length < want && this.clock >= this.nextReturn && this.birds.length < BIRD_CAP) {
      const taken = new Set(sitting.map((b) => `${b.tree!.x},${b.tree!.y}`));
      const tree = perchTrees(this.treesNear(PERCH_REACH), s.x, s.y, want + 3, s.seed, Math.floor(s.minute / 30))
        .find((t) => !taken.has(`${t.x},${t.y}`));
      if (tree) this.arrive(tree);
      this.nextReturn = this.clock + rnd(...RETURN_GAP);
    }
  }

  private treesNear(r: number) {
    const s = this.g.s, out: { x: number; y: number }[] = [];
    const cx = Math.floor(s.x), cy = Math.floor(s.y);
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (this.treeAt(x, y)) out.push({ x, y });
    return out;
  }

  /** A spot on a tree's crown (world px): out on a side branch, narrower near the top. */
  private crown(t: { x: number; y: number }) {
    const img = this.treeAt(t.x, t.y);
    if (!img) return null;
    const f = rnd(0.38, 0.72), side = Math.random() < 0.5 ? -1 : 1;
    return { x: img.x + side * (1 - f) * img.displayWidth * rnd(0.25, 0.42), y: img.y - img.displayHeight * f, depth: img.depth + 0.5 };
  }

  private add(x: number, y: number): Phaser.GameObjects.Image {
    return this.scene.add.image(x, y, 'sbird_fly0').setOrigin(0.5, 0.5).setScale(SC).setDepth(5e5);
  }

  /** One bird coming back: it flies in from out of the trees and lands on a branch. */
  private arrive(tree: { x: number; y: number }) {
    const at = this.crown(tree);
    if (!at) return;
    const a = Math.random() * Math.PI * 2, d = rnd(6, 8) * TS;
    const sx = at.x + Math.cos(a) * d, sy = at.y + Math.sin(a) * d;
    const img = this.add(sx, sy).setAlpha(0);
    this.birds.push({ img, mode: 'in', x: sx, y: sy, tx: at.x, ty: at.y, t: 0, dur: rnd(1.1, 1.6), vx: 0, vy: 0, wait: 0, tree, next: rnd(1, 3), face: at.x >= sx ? 1 : -1 });
  }

  /** A sitting bird drifting off quietly (dusk, rain, you walked away). */
  private leave(b: Bird) {
    const a = Math.random() * Math.PI * 2, d = rnd(6, 8) * TS;
    b.mode = 'off'; b.t = 0; b.dur = rnd(1.1, 1.5); b.tree = null; b.img.setOrigin(0.5, 0.5);
    b.tx = b.x + Math.cos(a) * d; b.ty = b.y + Math.sin(a) * d;
  }

  /** A loud noise: everything in the trees nearby bursts out and away from it. */
  private flush(dark: number) {
    const s = this.g.s;
    const nx = s.x * TS, ny = s.y * TS;
    const go = (b: Bird) => {
      const ang = fleeAngle(b.x, b.y, nx, ny, Math.random()), v = rnd(80, 115);
      b.mode = 'flush'; b.t = 0; b.dur = rnd(2, 2.5); b.tree = null; b.img.setOrigin(0.5, 0.5);
      b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v;
    };
    for (const b of this.birds) if (b.mode !== 'flush') { b.wait = rnd(0, 0.15); go(b); }
    const trees = this.treesNear(FLUSH_REACH);
    if (!trees.length) return;
    const n = Math.min(flushCount(this.g.seasonOf(dayOf(s.minute)), dark, Math.random()), BIRD_CAP - this.birds.length);
    let cx = 0, cy = 0, up = 0;
    for (let i = 0; i < n; i++) {
      const at = this.crown(trees[Math.floor(Math.random() * trees.length)]);
      if (!at) continue;
      cx += at.x; cy += at.y; up++;
      const b: Bird = { img: this.add(at.x, at.y).setAlpha(0), mode: 'flush', x: at.x, y: at.y, tx: 0, ty: 0, t: 0, dur: 0, vx: 0, vy: 0, wait: rnd(0.05, 0.4), tree: null, next: 0, face: 1 };
      go(b);
      this.birds.push(b);
    }
    if (up > 0) this.heard?.(cx / up / TS, cy / up / TS);
  }

  private animate(b: Bird, dt: number) {
    const img = b.img;
    if (b.wait > 0) { b.wait -= dt; return; }
    b.t += dt;
    if (b.mode === 'flush') {
      // Straight out and up, wings a blur, gone off the screen.
      b.x += b.vx * dt; b.y += b.vy * dt;
      const k = b.t / b.dur;
      img.setTexture(Math.floor(b.t * 18) % 2 ? 'sbird_fly1' : 'sbird_fly0')
        .setRotation(Math.atan2(b.vy, b.vx)).setFlipX(false)
        .setScale(SC * (1.25 + k * 0.45)).setAlpha(Math.min(1, b.t / 0.08) * Math.min(1, (1 - k) / 0.35))
        .setPosition(b.x, b.y).setDepth(5e5);
      if (b.t >= b.dur) this.drop(b);
      return;
    }
    if (b.mode === 'in' || b.mode === 'off') {
      const k = Math.min(1, dt / Math.max(0.05, b.dur - b.t + dt));
      const px = b.x, py = b.y;
      b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k;
      const heading = Math.atan2(b.y - py, b.x - px);
      img.setTexture(Math.floor(b.t * 16) % 2 ? 'sbird_fly1' : 'sbird_fly0').setFlipX(false)
        .setRotation(Number.isFinite(heading) ? heading : 0).setScale(SC * (b.mode === 'in' ? 1.2 - 0.2 * (b.t / b.dur) : 1 + 0.2 * (b.t / b.dur)))
        .setAlpha(b.mode === 'in' ? Math.min(1, b.t / 0.3) : Math.max(0, 1 - b.t / b.dur))
        .setPosition(b.x, b.y).setDepth(5e5);
      if (b.t >= b.dur) {
        if (b.mode === 'off') { this.drop(b); return; }
        const tree = b.tree && this.treeAt(b.tree.x, b.tree.y);
        b.mode = 'on'; b.x = b.tx; b.y = b.ty; b.face = Math.random() < 0.5 ? 1 : -1;
        img.setTexture('sbird').setRotation(0).setScale(SC, SC * UP).setAlpha(1).setOrigin(0.5, 1).setFlipX(b.face < 0)
          .setPosition(b.x, b.y).setDepth(tree ? tree.depth + 0.5 : b.y);
      }
      return;
    }
    // Sitting: look about, flick round, hop along the branch now and then.
    b.next -= dt;
    if (b.next <= 0) {
      b.next = rnd(0.6, 2.4);
      const r = Math.random();
      if (r < 0.45) { b.face = -b.face; img.setFlipX(b.face < 0); }
      else if (r < 0.75) img.setTexture(img.texture.key === 'sbird' ? 'sbird_turn' : 'sbird');
      else if (b.tree) {
        const at = this.crown(b.tree);
        if (at) { b.tx = at.x; b.ty = at.y; b.t = 0; img.setDepth(at.depth); b.face = at.x >= b.x ? 1 : -1; img.setFlipX(b.face < 0).setTexture('sbird'); }
      }
    }
    // A hop: a quick little arc to the new perch.
    if (Math.abs(b.tx - b.x) > 0.1 || Math.abs(b.ty - b.y) > 0.1) {
      const k = Math.min(1, dt / 0.18);
      b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k;
      img.setPosition(b.x, b.y - lift(Math.sin(Math.min(1, b.t / 0.25) * Math.PI) * 2));
    } else img.setPosition(b.x, b.y);
  }

  private drop(b: Bird) {
    b.img.destroy();
    this.birds.splice(this.birds.indexOf(b), 1);
  }

  /** For tests and checks: how many birds are up, and doing what. */
  stats() {
    const by: Record<Mode, number> = { in: 0, on: 0, off: 0, flush: 0 };
    for (const b of this.birds) by[b.mode]++;
    return { total: this.birds.length, ...by };
  }
}
