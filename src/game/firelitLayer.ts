/**
 * #94/#95: firelit trunks and shelters (rules in firelit.ts). For the trees and shelters nearest a
 * burning fire at night, a soft warm strip of light up the side facing it goes into the night light
 * map, and a strip of shade down the far side, so they catch the firelight and camp reads as a lit
 * room in the dark woods. Light only, no extra sprites: warm
 * additive copies of the trees broke the night scene into ~100 draw calls a frame (#97).
 * Re-read when the fires change; the light map redraws every night frame anyway.
 */
import type Phaser from 'phaser';
import { FIRELIT_DARK, firelit } from './firelit';
import type { Light } from './sky';

export interface LitFire { x: number; y: number; r: number; a: number; flicker: number }
interface Lit { tree: Phaser.GameObjects.Image; a: number; side: -1 | 0 | 1; keep: number; wide: boolean }

/** Trunks that get a strip of light (the nearest; each is a gradient drawn every night frame). */
const LIGHTS = 24;

export class FireLitTrees {
  private lit: Lit[] = [];
  private key = '';

  /** Number of trees lit just now (for checks in the browser). */
  get count() { return this.lit.length; }

  /** `trees(x0, y0, x1, y1)`: tree images whose foot is in that box (world px). */
  update(dark: number, fires: LitFire[], trees: (x0: number, y0: number, x1: number, y1: number) => Phaser.GameObjects.Image[], shelters: Phaser.GameObjects.Image[] = []) {
    if (dark < FIRELIT_DARK || !fires.length) { this.lit = []; this.key = ''; return; }
    const key = fires.map((f) => `${Math.round(f.x)},${Math.round(f.y)},${Math.round(f.r / 4)}`).join('|') + `|${shelters.length}`;
    if (key === this.key) return;
    this.key = key;
    const best = new Map<Phaser.GameObjects.Image, Lit>();
    const take = (tr: Phaser.GameObjects.Image, f: LitFire, wide: boolean) => {
      // #95: a shelter's front faces the fire from just past its edge; measure from its front, not its middle.
      const l = firelit(tr.x, tr.y, f.x, f.y, f.r + (wide ? tr.displayWidth * 0.4 : 0));
      if (!l) return;
      const a = l.a * f.a;
      if ((best.get(tr)?.a ?? 0) < a) best.set(tr, { tree: tr, a, side: l.side === 'full' ? 0 : l.side === 'right' ? 1 : -1, keep: l.keep, wide });
    };
    for (const f of fires) {
      for (const tr of trees(f.x - f.r, f.y - f.r, f.x + f.r, f.y + f.r)) take(tr, f, false);
      for (const sh of shelters) if (sh.active) take(sh, f, true);
    }
    this.lit = [...best.values()].sort((p, q) => q.a - p.a).slice(0, LIGHTS);
  }

  /** The strips of firelight for the night's light map. */
  lights(out: Light[], dark: number) {
    if (dark < FIRELIT_DARK) return;
    const night = Math.min(1, (dark - FIRELIT_DARK) / 0.4);
    for (const l of this.lit) {
      const tr = l.tree;
      if (!tr.active || !tr.visible) continue;
      const w = tr.displayWidth, h = tr.displayHeight, a = Math.min(0.7, l.a * 0.75) * night * tr.alpha;
      const up = l.wide ? 0.4 : 0.3, tall = l.wide ? 0.42 : 0.32;
      // Up the lit side (a thin rim when the fire's behind it), the low part the fire reaches.
      out.push({ x: tr.x + l.side * w * (0.5 - l.keep * 0.6), y: tr.y - h * up, r: w * (l.side ? 0.48 * l.keep : l.wide ? 0.42 : 0.36), ry: h * tall, color: [255, 150, 70], a });
      // #95: and the far side falls into shadow: the side away from the fire, or the face you see when it's behind.
      if (l.side) out.push({ x: tr.x - l.side * w * (l.keep < 0.5 ? 0.02 : 0.24), y: tr.y - h * up, r: w * (l.keep < 0.5 ? 0.3 : 0.2), ry: h * tall, color: [0, 0, 0], a: a * 0.55, shade: true });
    }
  }

  /** The trees changed (one felled, the day turned): work it out again next frame. */
  invalidate() { this.key = ''; }
}
