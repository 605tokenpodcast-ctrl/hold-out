/** The pot by the fire (#160): blacker low down the more it has been over one, and what steams. */
import * as THREE from 'three';
import type { GameState } from '../../src/sim/state';
import type { Weather } from '../../src/sim/climate';
import { meltHiss } from '../../src/ui/sound-mix';
import { tool } from './gear';
import { clamp } from './kit';
import { scan } from './scans';

/** The jobs that blacken the pot. */
const HOT = new Set(['boil', 'cook', 'tea', 'tea-c', 'broth']);
/** And those with something steaming or spitting on the fire: off the pot, or off what's held over it in a pan or on a stick. */
const STEAMS: Record<string, 'pot' | 'pan'> = { boil: 'pot', tea: 'pot', 'tea-c': 'pot', broth: 'pot', render: 'pot', cook: 'pan', fry: 'pan', bannock: 'pan' };
export const steamOff = (id: string): 'pot' | 'pan' | false => STEAMS[id] ?? false;
export const steams = (id: string) => steamOff(id) !== false;

/** How often this run's pot has been over a fire, counted from the run's own record of what you did, so it's the same after a reload. */
export class PotUse {
  private of: unknown = null; private at = 0; private n = 0;
  count(s: GameState): number {
    const list = s.inputs;
    if (!list) return Math.floor(s.minute / 1440); // a run from before records were kept: about once a day
    if (list !== this.of || list.length < this.at) { this.of = list; this.at = this.n = 0; }
    for (; this.at < list.length; this.at++) { const i = list[this.at]; if (i[0] === 'a' && HOT.has(i[1])) this.n++; }
    return this.n;
  }
}
/** How sooty that leaves it, 0..1 in eighths. */
export const sootOf = (uses: number) => Math.round(8 * (1 - Math.exp(-uses / 24))) / 8;

/** Soot is browner than it's black, or it would shine like steel (STEEL in kit.ts); and what the heat leaves above it, straw and then bare steel; and the smoke dulls all of it, its lid too. */
const SOOT = [0.11, 0.08, 0.06], STRAW = [1, 0.84, 0.64], DULL = [0.4, 0.35, 0.31];
/** The pot with soot up from its foot, streaked, and thinning out to clean metal below the rim. `made`: the steel one (gear.ts), to be drawn with the tools' material; else the scanned one. */
export function sootyPot(soot: number, made = false): THREE.BufferGeometry {
  const g = made ? tool('pot') : scan('pot'), p = g.getAttribute('position'), was = g.getAttribute('color'), col = new Float32Array(p.count * 3);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, h = max.y - min.y;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), top = 0.3 + 0.42 * soot + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7), k = clamp((top - (p.getY(i) - min.y) / h) / 0.3);
    const dark = Math.min(1, soot * 1.35) * k * k * (3 - 2 * k), hot = Math.min(1, soot * 3) * Math.min(1, k * 3);
    if (made) for (let c = 0; c < 3; c++) col[i * 3 + c] = was.getComponent(i, c) * (1 + (STRAW[c] - 1) * hot * (1 - dark)) * (1 - dark + SOOT[c] * dark) * (1 + (DULL[c] - 1) * soot);
    else col.fill(1 - 0.9 * dark, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** How hard a burning fire out in the open steams, 0..1: with the hiss of snow melting into it, or rain and snow falling on it. */
export function fireSteam(weather: Weather, snow: number, air: number): number {
  return Math.max(meltHiss(snow, air) * 0.7, weather === 'blizzard' ? 0.9 : weather === 'snow' ? 0.6 : weather === 'rain' ? 0.7 : 0);
}
