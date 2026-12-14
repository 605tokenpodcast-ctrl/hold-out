/**
 * #94: draws firelit trunks (rules in firelit.ts): for each tree within a burning fire's light, a
 * warm additive copy of it cut to the side facing the fire and the low part its light reaches.
 * Re-read when the fires change or you move a few tiles; flickers with the flames each frame.
 */
import Phaser from 'phaser';
import { FIRELIT_DARK, firelit } from './firelit';
import type { Light } from './sky';

export interface LitFire { x: number; y: number; r: number; a: number; flicker: number }
interface Glow { tree: Phaser.GameObjects.Image; img: Phaser.GameObjects.Image; a: number; side: -1 | 0 | 1 }

/** The part of a tree's height the fire's light reaches (from the ground up). */
const LOW = 0.62;
const TINT = 0xffa05a;
const MAX = 90;
/** Trunks that get a strip of light in the light map (the nearest; each is a gradient drawn every night frame). */
const LIGHTS = 24;

export class FireLitTrees {
  private glows: Glow[] = [];
  private free: Phaser.GameObjects.Image[] = [];
  private key = '';

  constructor(private scene: Phaser.Scene) {}

  /** Number of trees lit just now (for checks in the browser). */
  get count() { return this.glows.length; }

  /** `trees(x0, y0, x1, y1)`: tree images whose foot is in that box (world px). */
  update(dark: number, fires: LitFire[], trees: (x0: number, y0: number, x1: number, y1: number) => Phaser.GameObjects.Image[], t: number) {
    if (dark < FIRELIT_DARK || !fires.length) { if (this.glows.length) this.clear(); this.key = ''; return; }
    const key = fires.map((f) => `${Math.round(f.x)},${Math.round(f.y)},${Math.round(f.r / 4)}`).join('|');
    if (key !== this.key) { this.key = key; this.build(fires, trees); }
    const night = Math.min(1, (dark - FIRELIT_DARK) / 0.4);
    for (const g of this.glows) {
      const tr = g.tree;
      if (!tr.active) { g.img.setVisible(false); continue; }
      const flick = 0.9 + Math.sin(t / 110 + tr.x * 0.05) * 0.06 + Math.random() * 0.05;
      g.img.setVisible(tr.visible).setAlpha(g.a * night * flick * tr.alpha).setPosition(tr.x, tr.y).setRotation(tr.rotation);
    }
  }

  private build(fires: LitFire[], trees: (x0: number, y0: number, x1: number, y1: number) => Phaser.GameObjects.Image[]) {
    this.clear();
    const best = new Map<Phaser.GameObjects.Image, { lit: NonNullable<ReturnType<typeof firelit>>; a: number }>();
    for (const f of fires) {
      for (const tr of trees(f.x - f.r, f.y - f.r, f.x + f.r, f.y + f.r)) {
        const lit = firelit(tr.x, tr.y, f.x, f.y, f.r);
        if (!lit) continue;
        const a = lit.a * f.a;
        if ((best.get(tr)?.a ?? 0) < a) best.set(tr, { lit, a });
      }
    }
    const list = [...best].sort((p, q) => q[1].a - p[1].a).slice(0, MAX);
    for (const [tr, { lit, a }] of list) {
      const img = (this.free.pop() ?? this.scene.add.image(0, 0, tr.texture.key)).setTexture(tr.texture.key);
      const fw = tr.frame.width, fh = tr.frame.height;
      // Cut in texture space: a mirrored tree shows its texture's right half on the left.
      const cw = fw * lit.keep, cx = (lit.side === 'right') !== tr.flipX ? fw - cw : 0;
      img.setOrigin(tr.originX, tr.originY).setScale(tr.scaleX, tr.scaleY).setFlipX(tr.flipX)
        .setCrop(lit.side === 'full' ? 0 : cx, fh * (1 - LOW), lit.side === 'full' ? fw : cw, fh * LOW)
        .setTint(TINT).setBlendMode(Phaser.BlendModes.ADD).setDepth(tr.depth + 0.01).setVisible(true);
      this.glows.push({ tree: tr, img, a: Math.min(0.85, a * 0.9), side: lit.side === 'full' ? 0 : lit.side === 'right' ? 1 : -1 });
    }
  }

  /**
   * The firelight on the trunks for the night's light map (it darkens the warm copies too, so the
   * light has to reach them there): a tall soft strip up the lit side of each of the nearest trees.
   */
  lights(out: Light[], dark: number) {
    if (dark < FIRELIT_DARK) return;
    let n = 0;
    for (const g of this.glows) {
      const tr = g.tree;
      if (!tr.active || !tr.visible || n >= LIGHTS) continue;
      n++;
      const w = tr.displayWidth, h = tr.displayHeight;
      out.push({ x: tr.x + g.side * w * 0.2, y: tr.y - h * 0.3, r: w * (g.side ? 0.24 : 0.36), ry: h * 0.32, color: [255, 170, 96], a: g.a * 0.55 * tr.alpha });
    }
  }

  /** The trees changed (one felled, the view moved): build again next frame. */
  invalidate() { this.key = ''; }

  clear() {
    for (const g of this.glows) { g.img.setVisible(false); this.free.push(g.img); }
    this.glows = [];
  }
}
