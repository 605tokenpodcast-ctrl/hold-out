/**
 * Stones in the creeks: what the water couldn't carry off. Broad ones lie in the short falls between pools and break the water there, rounded ones line the foot of the banks, and cobbles
 * lie all over the bed. Each is one of the scanned stones (./scans.ts), set down by the creek's own shape: where it runs fast, where it's shallow, where the bank begins. They're laid
 * together a small piece of the map at a time, so a whole creek is a few shapes to draw. Looks only: you wade through them as the rules have it.
 */
import * as THREE from 'three';
import { S, U, clamp, ease, mix, rand } from './kit';
import type { Relief } from './land';
import { DETAIL, ranged } from './models';
import type { Textures } from './paint';
import { heaped } from './rocks';
import { heap, rockMat, scanned, type Lay, type Stone } from './scans';
import { hash2 } from '../../src/sim/rng';

/** One stone: which, where its middle is (tiles), how big across (metres), how high its foot and its top stand over the water (metres), how it's turned, its colour, and how fast the water runs there. */
export interface Lain { name: Stone; x: number; y: number; wide: number; foot: number; top: number; turn: [number, number, number]; color: string; rush: number }
/** How wide each sort is as it was made, and how high for that (metres). */
const SIZE: Record<string, [number, number]> = { big: [1.65, 0.55], mid: [1, 0.55], small: [0.53, 0.55], cobble: [0.45, 0.5] };
const GREYS = ['#7a756c', '#6b665d', '#847b6e', '#5f5a53', '#766a5a', '#8a8378', '#665f54', '#71665c'];

/** Every stone of a map's creeks, the same each time. */
export function creekStones(R: Relief): Lain[] {
  const { w, h, tiles, seed } = R.world, out: Lain[] = [], way = [0, 0, 0], held = new Map<number, Lain[]>();
  const room = (x: number, y: number, r: number) => { const i = Math.floor(x), j = Math.floor(y); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) for (const s of held.get((j + b) * w + i + a) ?? []) if (Math.hypot(s.x - x, s.y - y) * S < (s.wide / 2 + r) * 0.82) return false; return true; };
  const put = (name: Stone, x: number, y: number, wide: number, sunk: number, r: () => number) => {
    if (!room(x, y, wide / 2)) return; R.flowAt(x, y, way);
    const foot = R.at(x, y) - R.creekAt(x, y) - wide * sunk, [W, H] = SIZE[name.slice(0, -1)], s: Lain = { name, x, y, wide, foot, top: foot + wide / W * H * 0.9, turn: [(r() - 0.5) * 0.35, r() * 6.283, (r() - 0.5) * 0.35], color: GREYS[Math.floor(r() * GREYS.length)], rush: way[2] };
    out.push(s); const k = Math.floor(y) * w + Math.floor(x), l = held.get(k); if (l) l.push(s); else held.set(k, [s]);
  };
  const round = (r: () => number) => `cobble${1 + Math.floor(r() * 3)}` as Stone, broad = (r: () => number) => `mid${1 + Math.floor(r() * 3)}` as Stone;
  // The biggest first, so the small ones lie between them.
  for (let pass = 0; pass < 3; pass++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let near = false; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) near ||= tiles[(y + b) * w + x + a] === 7; if (!near) continue;
    const r = rand(hash2(hash2(seed, 0xc4ee + pass), y * w + x));
    for (let i = 0; i < [5, 9, 14][pass]; i++) {
      const X = x + r(), Y = y + r(), m = R.inBrook(X, Y), k = r(), z = r(), q = rand(hash2(hash2(seed, 0x57 + pass * 40 + i), y * w + x)); if (m < 0.2) continue; R.flowAt(X, Y, way); const rush = way[2];
      if (!pass) { if (m > 0.40 && k < 0.05 + 0.5 * rush) put(broad(q), X, Y, mix(0.38, 0.78, z * z), 0.1, q); else if (m > 0.33 && m < 0.44 && k < 0.2) put(broad(q), X, Y, mix(0.4, 0.95, z * z), 0.16, q); }
      else if (pass < 2) { if (m > 0.32 && m < 0.5 && k < 0.85) put(z < 0.35 ? `small${1 + Math.floor(q() * 3)}` as Stone : round(q), X, Y, mix(0.18, 0.44, z), 0.12, q); else if (k < 0.25 + 0.5 * rush) put(round(q), X, Y, mix(0.2, 0.42, z), 0.14, q); }
      else if (m > 0.33 && k < 0.7) put(round(q), X, Y, mix(0.09, 0.2, z), 0.12, q);
    }
  }
  return out;
}

/** How much the stones stir the water at a point (metres), 0..1: piled up before one that stands out of it, and a white tail behind. */
export function stirred(near: Lain[], x: number, z: number, way: number[]): number {
  let most = 0;
  for (const s of near) {
    if (s.top < -0.05 || s.foot > -0.02) continue; const dx = x - s.x * S, dz = z - s.y * S, r = s.wide / 2; if (Math.abs(dx) + Math.abs(dz) > r * 8) continue; const along = dx * way[0] + dz * way[1], across = Math.abs(dx * way[1] - dz * way[0]);
    const tail = 1.2 + 4.5 * s.rush, k = along < 0 ? ease(-r - 0.16, -r * 0.5, along) : ease(r * tail, r * 0.6, along), wide = r * (1.05 - 0.25 * clamp(along / (r * tail))); most = Math.max(most, k * ease(wide + 0.1, wide - 0.1, across) * ease(0.05, 0.6, s.rush + 0.08) * ease(-0.05, 0.04, s.top));
  }
  return most;
}

/** Tiles to a side of the pieces they're laid together in. */
const PIECE = 8;
export class Stones {
  readonly group = new THREE.Group();
  private mat: THREE.Material | null = null; private made = false; private parts: { mesh: THREE.Mesh; x: number; z: number; far: number }[] = [];
  constructor(private R: Relief, private tex: Textures, private all: Lain[]) { this.build(); }
  /** They're laid out of the scanned shapes, so again once those have come. */
  private build() {
    for (const p of this.parts) { p.mesh.geometry.dispose(); p.mesh.removeFromParent(); }
    this.parts = []; this.made = scanned(); this.mat ??= rockMat(this.tex, 'brook', true, undefined, true);
    const by = new Map<string, Lain[]>(); for (const s of this.all) { const k = `${Math.floor(s.x / PIECE)},${Math.floor(s.y / PIECE)}`, l = by.get(k); if (l) l.push(s); else by.set(k, [s]); }
    for (const [k, list] of by) {
      const [i, j] = k.split(',').map(Number), X = (i + 0.5) * PIECE * S, Z = (j + 0.5) * PIECE * S;
      const lay = list.map((s): Lay => [s.name, [s.x * S - X, this.R.creekAt(s.x, s.y) + s.foot, s.y * S - Z], s.wide / SIZE[s.name.slice(0, -1)][0], s.turn, s.color]);
      const g = heap(lay, list.map((s) => s.wide < 0.3)), p = g.attributes.position, over = new Float32Array(p.count); // how far each corner stands over the water, which wets it
      for (let c = 0; c < p.count; c++) over[c] = p.getY(c) - this.R.creekAt((p.getX(c) + X) / S, (p.getZ(c) + Z) / S); g.setAttribute('aOver', new THREE.BufferAttribute(over, 1)); g.computeBoundingSphere();
      const part = { mesh: new THREE.Mesh(g, this.mat), x: X, z: Z, far: 0 }; part.mesh.position.set(X, 0, Z); part.mesh.castShadow = part.mesh.receiveShadow = true;
      this.parts.push(part); this.group.add(ranged(part.mesh, () => Math.max(DETAIL.least, part.far > 42 ? 2 : part.far > 20 ? 1 : 0), 2));
    }
  }
  /** Each frame: how finely each piece is drawn goes by how far it is from the eye. */
  update(eye: THREE.Vector3, far: number) {
    this.group.position.y = -0.17 * heaped(U.snow.value); // deep snow buries the small ones
    if (!this.made && scanned()) this.build();
    for (const p of this.parts) { p.far = Math.max(0, Math.hypot(p.x - eye.x, p.z - eye.z) - PIECE * S * 0.6); p.mesh.visible = p.far < Math.min(far, 90); }
  }
  dispose() { for (const p of this.parts) p.mesh.geometry.dispose(); this.mat?.dispose(); }
}
