/**
 * #91: draws each fire's smoke plume (rules in plume.ts) from a small pool of puffs. The column
 * rises above the trees, so it draws over every upright once it clears the canopy, and a fire just
 * off the screen shows as a faint smudge at the edge on its side. Looks only: never the sim's random.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import type { Structure } from '../sim/state';
import { OBJ_ART } from './art/sprites';
import { TS } from './textures';
import { UP, lift } from './view';
import { fireLook } from './fire-look';
import { hardSky } from './winter-look';
import { PLUME_PUFFS, plumeFor, plumePuff, plumeSeen, type Plume } from './plume';

/** Above every upright, under the night light map (1e6) and the ghost (4e5). */
export const PLUME_DEPTH = 4.5e5;
/** Below this climb (screen px) the smoke is still among the trees, so it sorts with the fire. */
const CANOPY = 36;
/** Smudge puffs at the screen's edge for a fire off screen. */
const EDGE_PUFFS = 3;
/** Re-read fires and weather this often (s): fuel changes slowly. */
const REREAD = 0.5;
const TINT = 0xc9cdd3; // blue-grey woodsmoke: reads on snow and sand as well as on timber

interface Source { id: number; x: number; y: number; base: number; plume: Plume; imgs: Phaser.GameObjects.Image[] }

export class Plumes {
  private sources: Source[] = [];
  private free: Phaser.GameObjects.Image[] = [];
  private t = 0;
  private since = REREAD;
  private lastDark = -1;

  constructor(private scene: Phaser.Scene, private g: Game) {}

  /** Puffs drawn this frame (for checks in the browser). */
  shown = 0;

  update(dt: number, dark: number) {
    this.t += dt;
    this.since += dt;
    const d = Math.round(dark * 20) / 20;
    if (this.since >= REREAD || d !== this.lastDark) { this.since = 0; this.lastDark = d; this.read(dark); }
    const wv = this.scene.cameras.main.worldView;
    this.shown = 0;
    for (const src of this.sources) {
      const p = src.plume;
      const seen = p.thick > 0 ? plumeSeen(src.x, src.y - lift(src.base), lift(p.high), wv) : null;
      if (!seen || seen.mode === 'none') { for (const img of src.imgs) img.setVisible(false); continue; }
      if (seen.mode === 'in') {
        for (let i = 0; i < PLUME_PUFFS; i++) {
          const pf = plumePuff(p, i, this.t), img = src.imgs[i]!;
          const up = src.base + pf.up;
          img.setPosition(src.x + pf.dx, src.y - lift(up)).setScale(pf.size / OBJ_ART, (pf.size * UP) / OBJ_ART)
            .setAlpha(pf.alpha).setDepth(up > CANOPY ? PLUME_DEPTH : src.y + 40).setVisible(pf.alpha > 0.01);
          if (pf.alpha > 0.01) this.shown++;
        }
        for (let i = PLUME_PUFFS; i < src.imgs.length; i++) src.imgs[i]!.setVisible(false);
      } else {
        // Off screen: a soft smudge of the column's top, drifting up at the edge on its side.
        for (let i = 0; i < PLUME_PUFFS; i++) src.imgs[i]!.setVisible(false);
        for (let j = 0; j < EDGE_PUFFS; j++) {
          const img = src.imgs[PLUME_PUFFS + j]!;
          const k = ((this.t / 14 + j / EDGE_PUFFS) % 1 + 1) % 1;
          const a = p.thick * seen.fade * Math.min(1, k / 0.2) * (1 - k * 0.6);
          const size = 3.6 + 2.8 * k;
          img.setPosition(seen.x + p.lean * 10 * k + (j - 1) * 3, seen.y - lift(4 + 22 * k))
            .setScale(size / OBJ_ART, (size * UP) / OBJ_ART).setAlpha(a).setDepth(PLUME_DEPTH).setVisible(a > 0.01);
          if (a > 0.01) this.shown++;
        }
      }
    }
  }

  /** Which fires put up smoke, and how much. */
  private read(dark: number) {
    const g = this.g, weather = g.climate.weather, hard = hardSky(g.s.seed, g.day, g.hour, g.sky);
    const keep = new Set<number>();
    for (const st of g.s.structures) {
      if (st.type !== 'campfire' || !st.built) continue;
      const burning = st.fuel > 0;
      const plume = plumeFor(fireLook(st.fuel, st.coals), burning, weather, dark, hard);
      if (plume.thick <= 0) continue;
      keep.add(st.id);
      const at = this.baseOf(st);
      const src = this.sources.find((s) => s.id === st.id);
      if (src) { src.x = at.x; src.y = at.y; src.base = at.base; src.plume = plume; }
      else this.sources.push({ id: st.id, ...at, plume, imgs: this.take(PLUME_PUFFS + EDGE_PUFFS) });
    }
    for (const src of [...this.sources]) {
      if (keep.has(src.id)) continue;
      for (const img of src.imgs) { img.setVisible(false); this.free.push(img); }
      this.sources.splice(this.sources.indexOf(src), 1);
    }
  }

  /** Where the column starts: the fire, or a cabin's chimney when the fire is inside one. */
  private baseOf(st: Structure): { x: number; y: number; base: number } {
    const cover = this.g.coverFor(st);
    if (cover?.type === 'cabin') return { x: cover.x * TS + TS / 2 + 12.3, y: cover.y * TS + TS, base: 38 };
    if (cover?.type === 'aframe' && cover.x === st.x && cover.y === st.y) return { x: st.x * TS + TS / 2, y: st.y * TS + TS, base: 26 }; // out of the peak
    return { x: st.x * TS + TS / 2, y: st.y * TS + TS, base: 9 };
  }

  private take(n: number): Phaser.GameObjects.Image[] {
    const out: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < n; i++) out.push(this.free.pop() ?? this.scene.add.image(0, 0, 'puff').setTint(TINT).setVisible(false));
    return out;
  }

  /** Inside a shelter: nothing to see out here. */
  hide() { for (const s of this.sources) for (const img of s.imgs) img.setVisible(false); }
}
