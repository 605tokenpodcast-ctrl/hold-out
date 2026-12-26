/**
 * Lays the paths in the snow (paths.ts, art/paths.ts) on the ground round the camera, a piece at a time: painted when it comes into
 * view and again when a path on it changes, one piece a frame, and given up when it's well out of view. Looks only.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { PIECE, pieceAt, type Piece } from './paths';
import { paintPiece } from './art/paths';
import { TS } from './textures';

/** Texels to a world px; and across a piece. */
const K = 2, SPAN = PIECE * TS, SIZE = SPAN * K;
interface Laid { img: Phaser.GameObjects.Image; tex: string; key: string }

export class PathLayer {
  private laid = new Map<string, Laid>();
  private due = new Map<string, Piece>();
  private free: string[] = [];
  private made = 0;
  private key = '';
  private spare: CanvasRenderingContext2D | null = null;
  /** In view when last looked over, for browser checks. */
  drawn = { packed: 0, trod: 0, beds: 0, runs: 0 };

  constructor(private scene: Phaser.Scene) {}

  update(g: Game, view: Phaser.Geom.Rectangle) {
    const x0 = Math.floor((view.x - TS) / SPAN), y0 = Math.floor((view.y - TS) / SPAN), x1 = Math.floor((view.right + TS) / SPAN), y1 = Math.floor((view.bottom + TS) / SPAN);
    // What's packed changes only as you step on it, or overnight.
    const key = `${x0},${y0},${x1},${y1}|${g.tx},${g.ty}|${g.s.lastDay}|${Math.floor(g.s.minute / 60)}|${g.s.trail?.[g.idx(g.tx, g.ty)] ?? 0}|${Object.keys(g.s.trail ?? {}).length}`;
    if (key !== this.key) { this.key = key; this.lookOver(g, x0, y0, x1, y1); }
    const next = this.due.entries().next().value;
    if (next) { this.due.delete(next[0]); this.lay(next[0], next[1]); }
  }

  private lookOver(g: Game, x0: number, y0: number, x1: number, y1: number) {
    this.drawn = { packed: 0, trod: 0, beds: 0, runs: 0 };
    this.due.clear();
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const at = `${cx},${cy}`, q = pieceAt(g, cx, cy), have = this.laid.get(at);
      if (!q) { if (have) this.lift(at, have); continue; }
      this.drawn.packed += q.own?.tiles.length ?? 0; this.drawn.trod += q.yard?.tiles.length ?? 0; this.drawn.beds += q.beds.length; this.drawn.runs += q.runs.length;
      if (have?.key !== q.key) this.due.set(at, q);
    }
    for (const [at, l] of this.laid) { const [cx, cy] = at.split(',').map(Number); if (cx < x0 - 1 || cx > x1 + 1 || cy < y0 - 1 || cy > y1 + 1) this.lift(at, l); }
  }
  private lift(at: string, l: Laid) { l.img.destroy(); this.free.push(l.tex); this.laid.delete(at); }

  private lay(at: string, q: Piece) {
    const [cx, cy] = at.split(',').map(Number), have = this.laid.get(at), tex = have?.tex ?? this.free.pop() ?? this.canvas(), t = this.scene.textures.get(tex) as Phaser.Textures.CanvasTexture;
    this.spare ??= Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }).getContext('2d')!;
    paintPiece(t.getContext(), this.spare, q, cx * SPAN, cy * SPAN, SIZE, K);
    t.refresh();
    // (As the ground's own pieces: or its far edge would bleed into this one.)
    t.setWrap(Phaser.Textures.WrapMode.CLAMP_TO_EDGE);
    if (have) { have.key = q.key; return; }
    this.laid.set(at, { tex, key: q.key, img: this.scene.add.image(cx * SPAN, cy * SPAN, tex).setOrigin(0, 0).setScale(1 / K).setDepth(-4.1) });
  }
  private canvas(): string { const key = `paths_${this.made++}`; this.scene.textures.createCanvas(key, SIZE, SIZE); return key; }

  destroy() { for (const l of this.laid.values()) l.img.destroy(); this.laid.clear(); this.due.clear(); }
}
