/**
 * What's burning, as you see it (#291): dry wood burns bright and steady with thin smoke; green wood burns low, dull and patchy under a great deal of pale
 * smoke, water boils out of the log ends in little jets, and spruce spits sparks. Worked out from how much of the fire is green, by the rules. Looks only.
 */
import type * as THREE from 'three';
import type { Structure } from '../../src/sim/state';
import { greenOf, smokeOf } from '../../src/sim/wood';
import { PUFF, type Puffs } from './fx';
import { type Build, type Grain, ease, mix } from './kit';

/** `tall`, `wide`, `bright`: its flames beside those of a dry fire. `dull`: how eaten away and red they are, and how badly they gutter, 0..1. `smoke`: how thick, `plume`: how wide its column is, and `lift`: how fast that climbs, beside what's usual. `jets`: how hard steam spurts from the log ends, 0..1; `spit`: seconds from one shower of sparks to the next, 0 for none. */
export interface Burn { green: number; tall: number; wide: number; bright: number; dull: number; smoke: number; plume: number; lift: number; jets: number; spit: number }
export function burnOf(f: Structure): Burn {
  const [s, b] = greenOf(f), green = s + b, sulk = s + 0.7 * b, more = smokeOf(f) - 1, sap = s + 0.16 * b;
  return { green, tall: 1.05 - 0.4 * sulk, wide: 1 + 0.12 * sulk, bright: 1 - 0.34 * sulk, dull: sulk, smoke: 0.7 + 0.75 * more, plume: 1 + 0.26 * more, lift: 1 - 0.13 * more, jets: Math.min(1, green * 1.3), spit: sap > 0.03 ? mix(16, 2.6, Math.min(1, sap)) : 0 };
}
/** How many of `n` logs on it look freshly cut, and how many of those are birch. */
export function greenLogsOf(f: Structure, n: number): { spruce: number; birch: number } { const [s, b] = greenOf(f), all = Math.min(n, Math.round((s + b) * n + 0.2)), birch = all ? Math.round(all * b / (s + b)) : 0; return { spruce: all - birch, birch }; }
/** Whether the wood on it looks different now, for the camp's key and the room's. */
export const woodKey = (f: Structure) => { if (f.fuel <= 0) return ''; const { spruce, birch } = greenLogsOf(f, 4); return spruce || birch ? `g${spruce}${birch}` : ''; };
/** Where each log on a fire lies: its foot out by the stones, its head up over the middle. */
export const lie = (i: number): [[number, number, number], [number, number, number]] => { const a = i * 2.2 + 0.4, l = 0.4; return [[Math.cos(a) * l, 0.05, Math.sin(a) * l], [Math.cos(a + 2.9) * l * 0.4, 0.13 + i * 0.045, Math.sin(a + 2.9) * l * 0.4]]; };

/** A green log on a fire, laid as `lie(i)` has it: its foot still in fresh bark, with a pale wet end; the rest is charring. `bark`: what the bark's drawn with, `mat` the rest. `up`: how much higher than `lie` it lies. */
export function freshLog(b: Build, bark: Grain | THREE.Material, mat: THREE.Material, i: number, birch: boolean, r: number, up = 0) {
  const [p, q] = lie(i), at = (t: number): [number, number, number] => [mix(p[0], q[0], t), mix(p[1], q[1], t) + up, mix(p[2], q[2], t)], plain = bark === mat, shade = birch ? (plain ? '#6f6a63' : '#8d877d') : plain ? ['#2a1e17', '#33251c', '#251a14'][i % 3] : ['#6a4f3d', '#745844', '#5d4435'][i % 3];
  b.log(bark, at(-0.13), at(0.4), r * 1.16, shade, r * 1.1, 9).log(mat, at(0.36), at(0.62), r * 1.12, '#0d0a08', r, 9);
  b.log(mat, at(-0.142), at(-0.1), r * 0.98, birch ? '#b99c6c' : '#b08c56', r * 0.98, 9).log(mat, at(-0.146), at(-0.1), r * 0.34, birch ? '#9a7a4b' : '#8a6538', r * 0.34, 7);
  if (birch) for (let k = 0; k < 5; k++) b.log(mat, at(-0.09 + k * 0.1 + 0.03 * Math.sin(k * 5 + i)), at(-0.078 + k * 0.1 + 0.03 * Math.sin(k * 5 + i)), r * 1.165, '#231d19', r * 1.16, 9);
}
/** How much of a stack of logs is green, and how much of that is birch, in quarters. */
export function greenPile(kept: Record<string, number>): [number, number] {
  const s = Math.floor(kept.green_spruce ?? 0), b = Math.floor(kept.green_birch ?? 0), all = Math.floor(kept.log ?? 0) + s + b; return s + b ? [Math.max(1, Math.round(4 * (s + b) / all)), Math.round(4 * b / (s + b))] : [0, 0];
}

/** How much of a flame there is this moment, 0..1, on a fire this `dull`: green wood's comes and goes, one tongue and then another; dry wood's stays. */
export const gutter = (dull: number, i: number, t: number) => 1 - dull * 0.7 * (1 - ease(0.2, 0.75, 0.5 + 0.5 * Math.sin(t * 1.9 + i * 2.6 + 1.3 * Math.sin(t * 0.83 + i)) * (0.7 + 0.3 * Math.sin(t * 5.3 + i * 4))));

const any = () => Math.random();
interface State { jets: number; smoke: number; wait: number; at: number }
/** The steam, the smoke close to and the spitting of the fires you're near. One of these for the camp, and one for a room. */
export class Sap {
  private of = new WeakMap<Structure, State>();
  /** One fire, `dt` seconds on. `at`: its middle; `turn`: how far its logs are turned; `size`: beside a camp fire's. `steam`: the colour of steam there. `few`: how much of it all to draw, 0..1. `spat`: a shower of sparks has just gone off, this strong (0..1). */
  update(dt: number, f: Structure, B: Burn, at: THREE.Vector3, turn: number, size: number, puffs: Puffs, sparks: Puffs, steam: [number, number, number], few: number, spat: (k: number) => void) {
    let q = this.of.get(f); if (!q) this.of.set(f, q = { jets: 0, smoke: 0, wait: B.spit * (0.3 + any() * 0.7), at: any() * 40 });
    if (f.fuel <= 0 || B.green < 0.04) { q.wait = 0; return; }
    q.at += dt; const c = Math.cos(turn), s = Math.sin(turn), out = (x: number, z: number): [number, number] => [x * c + z * s, z * c - x * s];
    // Two or three ends at once, each by fits and starts, straight out along the log.
    for (let i = 0; i < 4; i++) {
      const blow = B.jets * ease(0.15, 0.7, Math.sin(q.at * (0.9 + i * 0.23) + i * 2.1) + 0.35 * Math.sin(q.at * 7 + i * 5)); if (any() >= dt * 34 * blow * few) continue;
      const [foot, head] = lie(i + 1), dx = foot[0] - head[0], dz = foot[2] - head[2], l = Math.hypot(dx, dz) || 1, [ux, uz] = out(dx / l, dz / l), [x, z] = out(foot[0] * 1.06, foot[2] * 1.06), v = (0.75 + any() * 0.5) * size;
      puffs.add(at.x + x * size, at.y + 0.09 * size, at.z + z * size, ux * v + (any() - 0.5) * 0.1, 0.16 + any() * 0.14, uz * v + (any() - 0.5) * 0.1, 0.55 + any() * 0.35, 0.035, 0.26 * size, 0.7, steam, -0.5, PUFF.wisp);
    }
    // Smoke that rolls off the wood low down, before it has any heat to carry it.
    for (q.smoke += dt * 7 * B.green * few; q.smoke > 1; q.smoke--) { const a = any() * 6.283, r = 0.2 * size * any(); puffs.add(at.x + Math.cos(a) * r, at.y + 0.3 * size, at.z + Math.sin(a) * r, (any() - 0.5) * 0.25, 0.62 + any() * 0.3, (any() - 0.5) * 0.25, 1.9, 0.3 * size, 1.15 * size, 0.42, [steam[0] * 0.9, steam[1] * 0.9, steam[2] * 0.9], 0, PUFF.smoke); }
    if (!B.spit) { q.wait = 0; return; }
    if (q.wait <= 0) q.wait = B.spit * (0.35 + any() * 1.3);
    if ((q.wait -= dt) > 0) return;
    const k = 0.45 + 0.55 * any(); spit(sparks, at, size, k); spat(k); q.wait = any() < 0.3 ? 0.12 + any() * 0.25 : B.spit * (0.35 + any() * 1.3); // often two close together
  }
}
/** A pocket of pitch goes off: sparks thrown out one way in a spray, low and fast, and down again. */
function spit(p: Puffs, at: THREE.Vector3, size: number, k: number) {
  const way = any() * 6.283, x = at.x + Math.cos(way) * 0.16 * size, z = at.z + Math.sin(way) * 0.16 * size, n = Math.round(9 + 17 * k);
  for (let i = 0; i < n; i++) { const a = way + (any() - 0.5) * 1.5, v = (1 + any() * 2.4) * (0.6 + 0.4 * k) * size; p.add(x, at.y + 0.2 * size, z, Math.cos(a) * v, 1.1 + any() * 2.1, Math.sin(a) * v, 0.45 + any() * 0.75, 0.034, 0.014, 1, [1, 0.62 + any() * 0.2, 0.24], 5.2); }
}
