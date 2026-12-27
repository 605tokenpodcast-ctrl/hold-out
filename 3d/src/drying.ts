/** Steam off wet clothes as you dry them by the fire (#260): how much, and off where. */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { PUFF, type Puffs } from './fx';
import { clamp, ease, mix } from './kit';
import type { Person } from './people';

/**
 * How hard your clothes steam, 0..1. Only while the rules are drying you by a fire (Game.advance): one burning in reach, and nothing falling on you
 * unless you've a roof over you. Thicker the wetter you are, nothing once you're as good as dry, and more in cold air, where steam shows best.
 */
export function dryingSteam(g: Game): number {
  if (!g.fireNear(3.2) || (!g.shelterHere() && ['rain', 'snow', 'blizzard'].includes(g.climate.weather))) return 0;
  return ease(12, 80, g.s.survivor.wetness) * mix(0.65, 1, ease(48, 10, g.air));
}
/** The colour of steam out of doors: greyer over snow, or white on white hides it; and at night all the light it has is the fire's. */
export function steamTone(dark: number, snow: number): [number, number, number] {
  const t = 0.90 - 0.24 * snow;
  return [mix(t, 0.84, dark), mix(t + 0.03, 0.70, dark), mix(t + 0.07, 0.57, dark)];
}

/** How much to save on it, 0..1, by the pace step and "Graphics: fast". Never all of it: in the cold it's how you see that you're wet (#282). */
export const steamThin = (level: number, fast: boolean) => fast || level > 3 ? 0.55 : level > 1 ? 0.35 : 0;
/** Wisps a second when you're wet through, and the seconds they take to come on or thin away. */
const MOST = 8, SECS = 2.6;
export class Drying {
  /** How thick it is now. */
  k = 0;
  private due = 0; private at = new THREE.Vector3();
  stop() { this.k = this.due = 0; }
  /** `want`: dryingSteam. `thin`: steamThin. Fewer wisps to draw are each larger, thicker and slower to go, so there's as much to see,
   * and they come off the side of you turned to the camera, `eye` (which way it stands from you: x and z are its cos and sin), not half of them behind your back. */
  update(dt: number, want: number, you: Person, puffs: Puffs, color: [number, number, number], thin: number, eye?: number) {
    this.k = want > this.k ? Math.min(want, this.k + dt / SECS) : Math.max(want, this.k - dt / SECS);
    if (this.k < 0.02) { this.k = Math.max(this.k, 0); return; }
    for (this.due += dt * MOST * (0.25 + 0.75 * this.k) * (1 - thin); this.due > 1; this.due--) {
      const near = thin > 0 && eye !== undefined, turn = near ? eye + (Math.random() - 0.5) * 2.6 : Math.random() * Math.PI * 2, p = you.damp(Math.random(), turn, this.at), any = () => (Math.random() - 0.5) * 0.08;
      if (near) { p.x += Math.cos(eye) * 0.05; p.z += Math.sin(eye) * 0.05; }
      puffs.add(p.x, p.y, p.z, any(), 0.2 + Math.random() * 0.16, any(), (1.1 + Math.random() * 0.4) * (1 + 0.4 * thin), 0.08, (0.34 + 0.2 * this.k) * (1 + 0.4 * thin), (0.32 + 0.34 * this.k) * (1 + 0.35 * thin) * (0.75 + 0.25 * Math.random()), color, 0, PUFF.wisp);
    }
  }
}
