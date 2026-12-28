/** What flies off as a tool bites: wood from a trunk, splinters of ice, a scatter of earth, needles and snow from a bough. */
import * as THREE from 'three';
import type { Act } from './acts';
import type { Puffs } from './fx';

type Kind = NonNullable<Act['flies']>;
const LOOK: Record<Kind, { n: number; up: number; out: number; size: number; grow: number; life: number; fall: number; of: [number, number, number][] }> = {
  wood: { n: 8, up: 1.5, out: 1.7, size: 0.05, grow: 0.035, life: 0.75, fall: 9, of: [[0.78, 0.6, 0.38], [0.66, 0.48, 0.3], [0.42, 0.31, 0.22]] },
  ice: { n: 9, up: 1.7, out: 1.5, size: 0.055, grow: 0.03, life: 0.65, fall: 9, of: [[0.8, 0.89, 0.95], [0.68, 0.8, 0.88]] },
  dirt: { n: 7, up: 0.9, out: 0.8, size: 0.045, grow: 0.05, life: 0.5, fall: 7, of: [[0.24, 0.18, 0.12], [0.33, 0.26, 0.17]] },
  needles: { n: 6, up: 0.4, out: 0.6, size: 0.03, grow: 0.03, life: 1, fall: 2.4, of: [[0.24, 0.3, 0.17], [0.85, 0.88, 0.92]] },
};
const any = () => Math.random() - 0.5;
/** Out of `at` (the world), back towards (x, z), where you stand; `k`: how hard it was hit; `light`: how light it is, 0..1. */
export function chips(puffs: Puffs, kind: Kind, at: THREE.Vector3, x: number, z: number, k = 1, light = 1) {
  const L = LOOK[kind], l = Math.hypot(x - at.x, z - at.z) || 1, bx = (x - at.x) / l, bz = (z - at.z) / l;
  for (let i = 0; i < Math.round(L.n * (0.5 + 0.5 * k)); i++) {
    const c = L.of[i % L.of.length], out = L.out * k * Math.random();
    puffs.add(at.x + any() * 0.06, at.y + any() * 0.05, at.z + any() * 0.06, bx * out + any() * L.out, L.up * k * (0.4 + Math.random()), bz * out + any() * L.out, L.life * (0.7 + 0.6 * Math.random()), L.size * (0.6 + 0.8 * Math.random()), L.grow, 1, [c[0] * light, c[1] * light, c[2] * light], L.fall);
  }
}
