/**
 * Your boots and mittens hung from a pole by a fire to dry (#292; ../../src/sim/wear.ts has the rule): up close where it burns fierce they steam hard, and their
 * edges go brown and then black if they're left; hung well back they steam slower and come to no harm.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import * as B from '../../src/sim/balance';
import { Build, clamp, mix, rand, trs } from './kit';
import { PUFF, type Puffs } from './fx';
import { burntOf } from './worn';

/** `back`: moved well back; `toast`: how far the heat has got into the leather, 0 to 3; which of them it has scorched for good. */
export interface Hung { back: boolean; toast: number; boot: boolean; mitt: boolean }
export function hungNow(g: Game, burnt = burntOf(g)): Hung | null {
  const d = g.s.dry; if (!d) return null;
  // The last of the time it's given is when it shows: steam first, then the smell, then the colour.
  const toast = d.back ? 0 : Math.floor(clamp(1 - ((d.till ?? 0) - g.s.minute) / B.SCORCH_GRACE) * 3.99);
  return { back: !!d.back, toast, boot: burnt[0] && !g.s.gear.bootsPatch, mitt: burnt[1] && !g.s.gear.mittsPatch };
}
export const hungKey = (h: Hung | null) => (h ? `${h.back ? 'b' : 'n'}${h.toast}${h.boot ? 'B' : ''}${h.mitt ? 'M' : ''}` : '');
/** How far from the middle of the fire they hang, metres. */
export const hungFar = (h: Hung) => (h.back ? 1.42 : 0.92);
/** How much they steam, 0..1: most when they've just been hung there, sopping, and none once you're dry. */
export function hungSteam(g: Game): number {
  const d = g.s.dry; if (!d) return 0;
  const wet = clamp((g.s.survivor.wetness - 4) / 45);
  return d.back ? 0.32 * wet : Math.max(0.3, wet) * mix(1, 0.4, clamp(1 - ((d.till ?? 0) - g.s.minute) / B.SCORCH_GRACE));
}

const LEATHER = ['#4e3423', '#6a4a30', '#2a1f18'] as const;
/** Leather going brown and then black from `from` (the side turned to the fire is -z), `k` 0..1 of the way. */
function toasted(g: THREE.BufferGeometry, color: string, k: number, seed: number, from: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const any = rand(seed), p = g.attributes.position, col = new Float32Array(p.count * 3), base = new THREE.Color(color), brown = new THREE.Color('#1d110a'), black = new THREE.Color('#070605'), ash = new THREE.Color('#5a544c'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const t = clamp(from(p.getX(i), p.getY(i), p.getZ(i)) * 0.8 + k * 1.5 - 1 + (any() - 0.5) * 0.25) * (k > 0 ? 1 : 0); c.copy(base).multiplyScalar(0.86 + 0.24 * any()).lerp(brown, clamp(t * 2)).lerp(black, clamp(t * 2 - 0.8)); if (t > 0.9 && any() < 0.12) c.lerp(ash, 0.6); col.set([c.r, c.g, c.b], i * 3); }
  return g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
/** The outline of a sole, toe at -z, `long` metres and `wide` at the ball of it. */
function sole(long: number, wide: number, thick: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), w = wide / 2, l = long / 2; s.moveTo(0, l); s.bezierCurveTo(w * 1.15, l, w * 1.05, l * 0.2, w, l * -0.05 + 0.02); s.bezierCurveTo(w * 0.72, -l * 0.3, w * 1.05, -l, 0, -l); s.bezierCurveTo(-w * 1.05, -l, -w * 0.72, -l * 0.3, -w, l * -0.05 + 0.02); s.bezierCurveTo(-w * 1.05, l * 0.2, -w * 1.15, l, 0, l);
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 7 }).rotateX(-Math.PI / 2);
}
/** A pole on two forked stakes, a boot hung from each end of it by its laces with its toe to the fire (-z), and the mittens between. `mat`: painted corner by corner, and no snow on it. */
export function hungClothes(b: Build, mat: THREE.Material, h: Hung) {
  b.home = true; // the cutaway leaves it whole
  const TOP = 0.7, wood = (a: [number, number, number], c: [number, number, number], r: number, r2: number) => b.log(mat, a, c, r, '#5d4c3a', r2, 7);
  for (const s of [-1, 1]) { wood([s * 0.415, -0.45, 0.045], [s * 0.36, TOP + 0.05, 0], 0.015, 0.011); wood([s * 0.363, TOP - 0.05, 0], [s * 0.352, TOP + 0.05, s * 0.045], 0.009, 0.006); }
  wood([-0.45, TOP, 0.005], [0.45, TOP + 0.012, 0], 0.0115, 0.009);
  for (const s of [-1, 1]) {
    const x = s * 0.235, hurt = h.boot && s > 0, k = Math.max(h.toast / 3 * 0.75, hurt ? 1 : 0), at = trs([x, TOP - 0.4, 0.035], [-0.1 - s * 0.03, s * 0.2 + 0.1, s * 0.05]);
    // The leg of it, gaping, and gathered at the ankle; the foot; and its sole with the heel to it.
    const leg = new THREE.CylinderGeometry(0.068, 0.054, 0.21, 14, 5, true).translate(0, 0.205, 0.012), p = leg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); p.setZ(i, z - 0.012 * Math.sin((y - 0.1) / 0.21 * 3.1) + (y < 0.13 && z > 0 ? 0.012 : 0)); } leg.computeVertexNormals();
    b.add(mat, toasted(leg, LEATHER[0], k * 0.7, 5 + s, (_x, y, z) => 0.5 * clamp(-z / 0.06) + 0.6 * clamp(0.6 - y / 0.3)), 0xffffff, at);
    b.add(mat, new THREE.CylinderGeometry(0.061, 0.05, 0.2, 12, 1, true).scale(-1, 1, 1).translate(0, 0.21, 0.012), '#1d1611', at); // dark inside
    const foot = new THREE.SphereGeometry(1, 18, 12), q = foot.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), z = q.getZ(i), high = 0.05 + 0.045 * clamp(z + 0.45); q.setXYZ(i, q.getX(i) * (z < 0 ? 0.05 : 0.043) * (hurt && z < 0 ? 0.92 : 1), y < 0 ? y * 0.035 : y * high, z * 0.142); } // the toe low, the instep up to the leg
    foot.computeVertexNormals();
    b.add(mat, toasted(foot.translate(0, 0.055, -0.058), LEATHER[0], k, 9 + s, (_x, _y, z) => clamp((-z - 0.02) / 0.15)), 0xffffff, at);
    const curl = hurt ? 0.17 : 0, under = trs([0, 0, 0.08]).multiply(trs([0, 0, 0], [-curl, 0, 0])).multiply(trs([0, 0, -0.08])); // a scorched one's has begun to come away at the toe
    b.add(mat, toasted(sole(0.292, 0.104, 0.017).translate(0, 0.012, -0.058), LEATHER[2], k, 13 + s, (_x, _y, z) => clamp((-z - 0.05) / 0.14)), 0xffffff, at.clone().multiply(under));
    b.add(mat, new THREE.BoxGeometry(0.074, 0.022, 0.07).translate(0, 0.002, 0.045), LEATHER[2], at);
    b.add(mat, new THREE.TorusGeometry(0.066, 0.01, 5, 14).rotateX(Math.PI / 2).translate(0, 0.31, 0.012), '#8d8370', at); // wool at its mouth
    for (let i = 0; i < 4; i++) b.add(mat, new THREE.BoxGeometry(0.045, 0.005, 0.006), '#b49a6c', at.clone().multiply(trs([0, 0.135 + i * 0.034, -0.056 + (i ? 0 : -0.006)], [0.1, 0, i % 2 ? 0.3 : -0.3])));
    for (const e of [-1, 1]) b.log(mat, [x + e * 0.02, TOP - 0.1, -0.01], [x + e * 0.006, TOP + 0.008, 0], 0.003, '#b49a6c', 0.003, 4);
  }
  for (const s of [-1, 1]) {
    const hurt = h.mitt && s > 0, k = Math.max(h.toast / 3 * 0.75, hurt ? 1 : 0), at = trs([s * 0.072, TOP - 0.085, 0.004], [-0.08, s * 0.5, Math.PI + s * 0.07]);
    const hand = new THREE.SphereGeometry(1, 14, 10), p = hand.attributes.position, tight = hurt ? 0.82 : 1; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.047 * tight, p.getY(i) * 0.08 * tight + 0.1, p.getZ(i) * 0.027 + (p.getY(i) > 0.3 ? 0.012 : 0)); hand.computeVertexNormals();
    b.add(mat, toasted(hand, LEATHER[1], k, 21 + s, (_x, y, z) => 0.45 * clamp(-z / 0.03) + 0.6 * clamp((y - 0.07) / 0.1)), 0xffffff, at);
    b.add(mat, toasted(new THREE.SphereGeometry(1, 9, 7).scale(0.017, 0.045, 0.019).rotateZ(s * 0.5).translate(-s * 0.049, 0.075, 0.004), LEATHER[1], k, 27 + s, (_x, y) => clamp((y - 0.07) / 0.05)), 0xffffff, at);
    b.add(mat, toasted(new THREE.CylinderGeometry(0.034, 0.048, 0.1, 12, 2, true).translate(0, -0.012, 0), LEATHER[1], k * 0.5, 33 + s, () => 0.2), 0xffffff, at);
  }
}
/** Steam off them, up and away from the fire's heat. `at`: where they stand and which way they face; `k`: hungSteam; `due`: what was left over last time, and given back. */
export function hungWisps(puffs: Puffs, at: { x: number; y: number; z: number; turn: number }, k: number, due: number, dt: number, thin: number, color: [number, number, number]): number {
  if (k <= 0.02) return 0;
  for (due += dt * 20 * k * (1 - thin * 0.6); due > 1; due--) {
    const x = (Math.random() - 0.5) * 0.62, y = 0.36 + Math.random() * 0.3, c = Math.cos(at.turn), s = Math.sin(at.turn), any = () => (Math.random() - 0.5) * 0.07;
    puffs.add(at.x + x * c, at.y + y, at.z - x * s, any(), 0.3 + Math.random() * 0.22, any(), 1.3 + Math.random() * 0.6, 0.06, 0.34 + 0.22 * k, (0.38 + 0.34 * k) * (1 + 0.3 * thin), color, 0, PUFF.wisp);
  }
  return due;
}
