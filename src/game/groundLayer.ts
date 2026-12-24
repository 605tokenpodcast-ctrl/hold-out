/**
 * The ground under the camera, in 16×16-tile chunks painted by ground.ts. Painting runs in a
 * worker (two on bigger phones) so walking stays smooth; until a chunk arrives, a soft blurry
 * one-colour-per-tile underlay shows instead. Chunks far from the camera are dropped and their
 * textures reused, so memory stays flat however far you walk.
 */
import Phaser from 'phaser';
import type { World } from '../sim/world';
import { CHUNK, CHUNK_PX, GROUND_ART, GroundPainter, groundField, spruceMask, underlay, chunkBudget, axisChunks, MIN_CHUNKS, MARGIN, type GroundLook } from './art/ground';
import { TS } from './textures';
import { whenGone } from './gone';

interface Chunk { cx: number; cy: number; img: Phaser.GameObjects.Image; tex: string; tag: string }
interface Reply { key: string; cx: number; cy: number; tag: string; buf: Uint8ClampedArray }

export class GroundLayer {
  private chunks = new Map<string, Chunk>();
  private pending = new Map<string, string>(); // chunk key -> tag asked for
  private free: string[] = [];
  private texCount = 0;
  private workers: Worker[] = [];
  private busy: number[] = [];
  private painter: GroundPainter | null = null; // main-thread fallback
  private look: GroundLook = { snow: 0, ice: 'open', autumn: 0, dormant: 0, preFreeze: 0 };
  private tag = '';
  private under?: Phaser.GameObjects.Image;
  private underTag = '';
  private cw: number; private ch: number;
  private cap = MIN_CHUNKS;
  private fromWorker = 0;
  private spruce: Uint8Array;

  constructor(private scene: Phaser.Scene, private world: World) {
    this.cw = Math.ceil(world.w / CHUNK); this.ch = Math.ceil(world.h / CHUNK);
    const n = (navigator.hardwareConcurrency ?? 2) >= 4 ? 2 : 1;
    // #94: where the spruce stand, for the snow wells under them (the world's trees as generated).
    this.spruce = spruceMask(world.objects, world.w, world.h);
    try {
      for (let i = 0; i < n; i++) {
        const wk = new Worker(new URL('./art/ground.worker.ts', import.meta.url), { type: 'module' });
        wk.onmessage = (e: MessageEvent<Reply>) => { this.busy[i] = Math.max(0, this.busy[i] - 1); this.fromWorker++; this.arrive(e.data); };
        wk.onerror = () => this.dropWorkers();
        wk.postMessage({ type: 'world', tiles: world.tiles, w: world.w, h: world.h, seed: world.seed, spruce: this.spruce, heights: world.heights });
        this.workers.push(wk); this.busy.push(0);
      }
    } catch { this.dropWorkers(); }
    whenGone(scene, () => this.destroy());
  }

  private dropWorkers() {
    for (const w of this.workers) w.terminate();
    this.workers = []; this.busy = [];
    this.pending.clear();
  }

  destroy() {
    this.dropWorkers();
    for (const c of this.chunks.values()) c.img.destroy();
    this.chunks.clear();
  }

  /** The ground's look changed (a new day): repaint chunks as they come round, keeping the old ones meanwhile. */
  setLook(look: GroundLook) {
    const tag = `${look.snow}|${look.ice}|${look.autumn}|${look.dormant}|${look.preFreeze}`;
    if (tag === this.tag) return;
    this.look = look; this.tag = tag;
    this.pending.clear();
    this.paintUnderlay();
  }

  private paintUnderlay() {
    const w = this.world;
    const key = 'gnd_under';
    if (this.underTag === this.tag) return;
    this.underTag = this.tag;
    const buf = underlay(w.tiles, w.w, w.h, this.look);
    if (!this.scene.textures.exists(key)) this.scene.textures.createCanvas(key, w.w, w.h);
    const tex = this.scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    tex.getContext().putImageData(new ImageData(buf as Uint8ClampedArray<ArrayBuffer>, w.w, w.h), 0, 0);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    // One texel per tile, stretched with smooth filtering: texel centres sit on tile centres.
    this.under ??= this.scene.add.image(0, 0, key).setOrigin(0, 0).setScale(TS).setDepth(-11);
  }

  /** Called each frame: asks for the chunks around the camera, nearest first. */
  update(view: Phaser.Geom.Rectangle) {
    const span = CHUNK * TS;
    this.cap = chunkBudget(view.width, view.height);
    // On a screen too big for the whole margin, paint only what's on screen.
    const m = this.cap >= axisChunks(view.width) * axisChunks(view.height) ? MARGIN : 0;
    const x0 = Math.max(0, Math.floor((view.x - m) / span)), x1 = Math.min(this.cw - 1, Math.floor((view.right + m) / span));
    const y0 = Math.max(0, Math.floor((view.y - m) / span)), y1 = Math.min(this.ch - 1, Math.floor((view.bottom + m) / span));
    const want: { cx: number; cy: number; d: number }[] = [];
    const mx = view.centerX / span - 0.5, my = view.centerY / span - 0.5;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const k = `${cx},${cy}`;
      const have = this.chunks.get(k);
      if (have && have.tag === this.tag) continue;
      if (this.pending.get(k) === this.tag) continue;
      // Chunks actually on screen come before the margin around it.
      const onScreen = (cx + 1) * span > view.x && cx * span < view.right && (cy + 1) * span > view.y && cy * span < view.bottom;
      want.push({ cx, cy, d: Math.hypot(cx - mx, cy - my) - (onScreen ? 100 : 0) - (have ? 0 : 50) });
    }
    // The blurry underlay only needs drawing while some chunk on screen is still missing.
    if (this.under) {
      let gap = false;
      const sx0 = Math.max(0, Math.floor(view.x / span)), sx1 = Math.min(this.cw - 1, Math.floor(view.right / span));
      const sy0 = Math.max(0, Math.floor(view.y / span)), sy1 = Math.min(this.ch - 1, Math.floor(view.bottom / span));
      for (let cy = sy0; cy <= sy1 && !gap; cy++) for (let cx = sx0; cx <= sx1; cx++) if (!this.chunks.has(`${cx},${cy}`)) { gap = true; break; }
      this.under.setVisible(gap);
    }
    want.sort((a, b) => a.d - b.d);
    for (const wnt of want) {
      if (!this.ask(wnt.cx, wnt.cy)) break;
    }
    this.evict(view);
  }

  private ask(cx: number, cy: number): boolean {
    const k = `${cx},${cy}`;
    if (this.workers.length) {
      let best = -1;
      for (let i = 0; i < this.workers.length; i++) if (this.busy[i] < 1 && (best < 0 || this.busy[i] < this.busy[best])) best = i;
      if (best < 0) return false;
      this.busy[best]++;
      this.pending.set(k, this.tag);
      this.workers[best].postMessage({ type: 'paint', key: k, cx, cy, look: this.look, tag: this.tag });
      return true;
    }
    // No workers: paint one chunk per frame on the main thread.
    if (this.pending.size) return false;
    this.painter ??= new GroundPainter(groundField(this.world.tiles, this.world.w, this.world.h, this.world.seed, this.spruce, this.world.heights));
    this.pending.set(k, this.tag);
    const buf = this.painter.paint(cx, cy, this.look);
    this.arrive({ key: k, cx, cy, tag: this.tag, buf });
    return false;
  }

  private arrive(r: Reply) {
    if (this.pending.get(r.key) === r.tag) this.pending.delete(r.key);
    const have = this.chunks.get(r.key);
    // A stale look is still better than nothing, but never replaces a current one.
    if (r.tag !== this.tag && have) return;
    const tex = have?.tex ?? this.takeTexture();
    const t = this.scene.textures.get(tex) as Phaser.Textures.CanvasTexture;
    t.getContext().putImageData(new ImageData(r.buf as Uint8ClampedArray<ArrayBuffer>, CHUNK_PX, CHUNK_PX), 0, 0);
    t.refresh();
    // A power-of-two texture repeats by default: its far edge would bleed into this one as a seam.
    t.setWrap(Phaser.Textures.WrapMode.CLAMP_TO_EDGE);
    if (have) { have.tag = r.tag; have.img.setTexture(tex); return; }
    const img = this.scene.add.image(r.cx * CHUNK * TS, r.cy * CHUNK * TS, tex).setOrigin(0, 0).setScale(1 / GROUND_ART).setDepth(-10);
    this.chunks.set(r.key, { cx: r.cx, cy: r.cy, img, tex, tag: r.tag });
  }

  private takeTexture(): string {
    const k = this.free.pop();
    if (k) return k;
    const key = `gnd_${this.texCount++}`;
    this.scene.textures.createCanvas(key, CHUNK_PX, CHUNK_PX);
    return key;
  }

  /** Drops the chunks furthest from the view once there are too many. */
  private evict(view: Phaser.Geom.Rectangle) {
    if (this.chunks.size <= this.cap) return;
    const span = CHUNK * TS;
    const mx = view.centerX / span - 0.5, my = view.centerY / span - 0.5;
    const list = [...this.chunks.entries()].sort((a, b) => Math.hypot(b[1].cx - mx, b[1].cy - my) - Math.hypot(a[1].cx - mx, a[1].cy - my));
    while (this.chunks.size > this.cap) {
      const [k, c] = list.shift()!;
      c.img.destroy();
      this.free.push(c.tex);
      this.chunks.delete(k);
    }
  }

  /** How many chunks are painted and waiting (for tests and screenshots). */
  /** For the browser smoke test (#49): workers = 0 means the main-thread fallback is painting. */
  stats() { return { chunks: this.chunks.size, pending: this.pending.size, current: [...this.chunks.values()].filter((c) => c.tag === this.tag).length, workers: this.workers.length, fromWorker: this.fromWorker }; }
}
