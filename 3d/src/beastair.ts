/**
 * What the animals leave in the air: their breath in the cold, from the nose wherever the head is and as fast as they're winded, and the
 * loose snow their feet throw up once they trot or run. Looks only. They have puffs of their own, so that a pack making off never takes
 * yours, or the camp's.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { snowCover } from '../../src/sim/climate';
import { SWEPT, deepAt, packed } from '../../src/sim/winter';
import { breathGap, breathLook } from '../../src/game/cold-look';
import type { Beast, Creature } from './beasts';
import { PUFF, type Puffs } from './fx';
import { apart, clamp } from './kit';

/** Puffs there can be at once; how far off it's still worth it (metres, through your eyes on a hunt), and from how many of the nearest. */
export const POOL = 160;
const FAR = 25, MOST = 4;
/** How big a breath each blows beside yours, and how much snow it moves. Those not here do neither. */
const BULK: Partial<Record<Beast, number>> = { moose: 1.35, bear: 1.2, deer: 0.85, wolf: 0.7, fox: 0.42, otter: 0.3, hare: 0.24 };

/** The air (°F); how much the pace allows (airMuch); how deep loose snow lies at a place in metres (0..1, looseAt); and how light a white thing in the air is there. */
export interface Weather { temp: number; much: number; snow: (x: number, z: number) => number; light: (at: THREE.Vector3) => [number, number, number] }
/** Half of it on slow devices, and none on the slowest. */
export const airMuch = (level: number, fast: boolean) => (fast || level > 4 ? 0 : level > 2 ? 0.5 : 1);
/** How deep loose snow lies there (tiles), 0..1: none on ice, water and swept rock, next to none on a crust or where you've trodden it. */
export function looseAt(g: Game, x: number, y: number): number {
  const tx = Math.floor(x), ty = Math.floor(y); if (!g.inBounds(tx, ty) || SWEPT.has(g.tileAt(tx, ty))) return 0;
  return snowCover(g.season) * (g.crust() || packed(g, tx, ty) ? 0.12 : deepAt(g, tx, ty) ? 1 : 0.65);
}

const any = () => Math.random() - 0.5, some = (n: number) => Math.floor(n + Math.random());

export class BeastAir {
  private near: Creature[] = []; private at = new THREE.Vector3(); private way = new THREE.Vector3();
  constructor(private puffs: Puffs) {}

  /** After they've all been moved on. */
  update(dt: number, all: Iterable<Creature>, w: Weather) {
    if (w.much <= 0) return;
    const near = this.near; near.length = 0;
    for (const m of all) if (BULK[m.kind] && m.root.visible && m.look.show.value > 0.05 && apart(m.root.position) < FAR) near.push(m);
    if (near.length > MOST) { near.sort((a, b) => apart(a.root.position) - apart(b.root.position)); near.length = MOST; }
    for (const m of near) { this.breath(m, dt, w); this.kick(m, w, w.much / Math.sqrt(near.length)); } // (a pack throws up more than one does, but not so many times more)
    near.length = 0;
  }

  private breath(m: Creature, dt: number, w: Weather) {
    const n = m.alive && breathGap(w.temp, 'rest') !== null ? some((15 + 11 * m.winded) * m.out * w.much * dt) : 0; if (!n) return;
    const b = breathLook(w.temp), k = BULK[m.kind]!, hard = m.winded, p = m.nose(this.at, this.way), d = this.way, v = (0.45 + 0.9 * hard) * m.out * Math.sqrt(k), c = w.light(p);
    const yaw = m.root.rotation.y, gone = m.going * Math.min(dt, 0.1); // (all it breathed out since the last frame, along the way it came)
    for (let i = 0; i < n; i++) { const on = Math.random() * 0.14 * k, back = Math.random() * gone; this.puffs.add(p.x + d.x * on + Math.sin(yaw) * back, p.y + d.y * on, p.z + d.z * on + Math.cos(yaw) * back, d.x * v + any() * 0.16, d.y * v * 0.4 + 0.07 + any() * 0.14, d.z * v + any() * 0.16, b.life * (0.8 + Math.random() * 0.4) * (0.55 + 0.45 * k) * (1 + 0.2 * hard), 0.03 + 0.03 * k, (0.2 + b.size * 0.032) * k * (1 + 0.25 * hard), Math.min(1, b.alpha * 1.05) / (1 + 0.05 * m.going) * m.look.show.value, c, 0, PUFF.wisp); }
  }

  /** Lumps that fly on ahead of the foot and drop, and in deep snow a little powder that hangs where it went down. */
  private kick(m: Creature, w: Weather, share: number) {
    const v = m.going, slow = Math.max(1, m.trot * 0.9); if (v < slow || !m.fell.length) return;
    const F = m.fell, k = BULK[m.kind]!, hard = clamp(0.5 + 0.5 * (v - slow) / 4), yaw = m.root.rotation.y, fx = -Math.sin(yaw), fz = -Math.cos(yaw), show = m.look.show.value;
    for (let i = 0; i < F.length; i += 3) {
      const x = F[i], y = F[i + 1], z = F[i + 2], deep = w.snow(x, z); if (deep < 0.05) continue;
      const c = w.light(this.at.set(x, y, z)), much = hard * share * (0.55 + 0.65 * k), wide = 0.12 + 0.12 * k;
      for (let n = some((1.5 + 6 * deep) * much); n > 0; n--) {
        const on = v * (0.12 + 0.2 * Math.random()), side = any() * (0.8 + 0.8 * hard);
        this.puffs.add(x + any() * wide, y + 0.03 + Math.random() * 0.1 * deep, z + any() * wide, fx * on - fz * side, 0.5 + Math.random() * (0.6 + 1.3 * hard * deep) * Math.sqrt(k), fz * on + fx * side, 0.45 + Math.random() * 0.3, (0.018 + Math.random() * 0.025) * (0.7 + 0.5 * k), (0.05 + 0.06 * Math.random()) * (0.7 + 0.5 * k), 0.75 * show, c, 5);
      }
      for (let n = some(2.6 * deep * much); n > 0; n--) this.puffs.add(x + any() * wide, y + 0.05, z + any() * wide, fx * v * 0.16 + any() * 0.5, (0.35 + 0.75 * Math.random() * hard) * Math.sqrt(k), fz * v * 0.16 + any() * 0.5, 0.8 + Math.random() * 0.7, 0.1 + 0.12 * k, 0.35 + 0.65 * k, 0.62 * Math.sqrt(deep) * show, c, 0.7, PUFF.wisp);
    }
    F.length = 0;
  }
}
