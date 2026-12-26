/**
 * Marks in the snow that the rules care about (looks only, read from the sim, never written):
 * - #101 overflow: darker, sunken grey-blue patches on the lake ice where slush lies under the snow;
 * - #104 a packed path: a smooth, flattened band along tiles you have walked often enough;
 * - deep winter (owner, Dec 25): the glaze of the crust that carries you, and the grey wet hollows of the thaw.
 * One Graphics object, redrawn when the camera moves to a new block, the hour turns or the path changes.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { slushAt } from '../sim/winter';
import { snowCover, iceState } from '../sim/climate';
import { TRAIL_PACKED, TRAIL_SNOW, OVERFLOW_SNOW } from '../sim/balance';
import { hash2 } from '../sim/rng';
import { Tile } from '../sim/world';
import { glazeNow, meltNow } from './winter-look';
import { TS } from './textures';

const BLOCK = 8 * TS;

export class SnowMarks {
  private gfx: Phaser.GameObjects.Graphics;
  private key = '';
  /** Drawn last time, for browser checks. */
  drawn = { overflow: 0, packed: 0, glaze: 0, melt: 0 };

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(-4);
  }

  update(g: Game, view: Phaser.Geom.Rectangle) {
    const snow = snowCover(g.season);
    const trailN = Object.keys(g.s.trail ?? {}).length;
    const x0 = Math.max(0, Math.floor(view.x / BLOCK) * 8 - 1), y0 = Math.max(0, Math.floor(view.y / BLOCK) * 8 - 1);
    const x1 = Math.min(g.world.w - 1, Math.ceil((view.x + view.width) / BLOCK) * 8 + 1), y1 = Math.min(g.world.h - 1, Math.ceil((view.y + view.height) / BLOCK) * 8 + 1);
    const key = `${x0},${y0},${x1},${y1}|${g.day}|${trailN}|${g.s.lastDay}|${Math.floor(g.s.minute / 60)}`;
    if (key === this.key) return;
    this.key = key;
    const gx = this.gfx;
    gx.clear();
    this.drawn = { overflow: 0, packed: 0, glaze: 0, melt: 0 };
    if (snow < Math.min(TRAIL_SNOW, OVERFLOW_SNOW)) return;
    const ice = iceState(g.season) === 'solid' && snow >= OVERFLOW_SNOW;
    const trail = g.s.trail ?? {}, glaze = glazeNow(g.s.seed, g.day, g.hour, g.sky), melt = meltNow(g.s.seed, g.day, g.hour, g.sky);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = g.idx(x, y);
      const cx = x * TS + TS / 2, cy = y * TS + TS / 2;
      if (ice && slushAt(g, x, y)) {
        // Slush under the snow: an irregular, sunken, wet-looking grey patch with a faint yellow-green cast, never round.
        const h = hash2(k, 0x51);
        const blobs = 3 + (h % 2);
        for (let i = 0; i < blobs; i++) {
          const hh = hash2(h, i);
          const ox = ((hh % 9) - 4) * TS / 14, oy = (((hh >> 4) % 7) - 3) * TS / 16;
          const w = TS * (0.55 + ((hh >> 8) % 6) / 14), ht = TS * (0.35 + ((hh >> 12) % 5) / 16);
          gx.fillStyle(0x9aa69a, 0.32).fillEllipse(cx + ox, cy + oy, w * 1.25, ht * 1.25);
          gx.fillStyle(0x7f8c86, 0.38).fillEllipse(cx + ox, cy + oy + 1, w, ht);
        }
        this.drawn.overflow++;
      }
      if (glaze > 0) this.glazed(k, cx, cy, glaze);
      if (melt > 0 && g.tileAt(x, y) !== Tile.Creek && hash2(k, 0x71) % 3 === 0) {
        const h = hash2(k, 0x72);
        gx.fillStyle(0x7f8b98, 0.2 * melt).fillEllipse(cx + (h % 7) - 3, cy + ((h >> 4) % 7) - 3, TS * (0.7 + ((h >> 8) % 6) / 8), TS * (0.4 + ((h >> 12) % 5) / 10));
        this.drawn.melt++;
      }
      const n = trail[k] ?? 0;
      if (n >= TRAIL_PACKED) {
        // A packed path: a shallow trench of flattened snow, shaded at its edges, joining the packed tiles next to it.
        const a = 0.42 + 0.06 * (n - TRAIL_PACKED);
        gx.fillStyle(0x93a5b9, a).fillEllipse(cx, cy, TS * 0.8, TS * 0.62);
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
          if (g.inBounds(x + dx, y + dy) && (trail[g.idx(x + dx, y + dy)] ?? 0) >= TRAIL_PACKED) {
            gx.lineStyle(TS * 0.62, 0x93a5b9, a).lineBetween(cx, cy, cx + dx * TS, cy + dy * TS);
            gx.lineStyle(TS * 0.26, 0xe8eef5, 0.45).lineBetween(cx, cy, cx + dx * TS, cy + dy * TS);
          }
        }
        this.drawn.packed++;
      }
    }
  }

  /** Plates of ice on the snow, each shining along one side toward the low sun; not on every tile, or it reads as a pattern. */
  private glazed(k: number, cx: number, cy: number, a: number) {
    const h = hash2(k, 0x61), gx = this.gfx;
    if (h % 5 > 2) return;
    const x = cx + ((h >> 4) % 9) - 4, y = cy + ((h >> 8) % 9) - 4, w = TS * (0.7 + ((h >> 12) % 8) / 8), t = TS * (0.32 + ((h >> 16) % 6) / 16);
    gx.fillStyle(0x9dbbdc, 0.26 * a).fillEllipse(x, y, w, t);
    gx.lineStyle(1, 0xffffff, 0.85 * a).lineBetween(x - w * 0.28, y + t * 0.24, x + w * 0.2, y + t * 0.34);
    if (h % 7 === 0) gx.fillStyle(0xffffff, 0.95 * a).fillRect(x + w * 0.12, y - t * 0.1, 1.4, 1.4);
    this.drawn.glaze++;
  }

  destroy() { this.gfx.destroy(); }
}
