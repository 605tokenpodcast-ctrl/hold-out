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
import { Noise } from '../../src/game/art/noise';
import { hash2 } from '../../src/sim/rng';
import { Tile } from '../../src/sim/world';

/** One stone: which, where its middle is (tiles), how big across (metres), how high its foot and its top stand over the water (metres), how it's turned, its colour, and how fast the water runs there. */
export interface Lain { name: Stone; x: number; y: number; wide: number; foot: number; top: number; turn: [number, number, number]; color: string; rush: number }
/** How wide each sort is as it was made, and how high for that (metres). */
const SIZE: Record<string, [number, number]> = { big: [1.65, 0.55], mid: [1, 0.55], small: [0.53, 0.55], cobble: [0.45, 0.5] };
const GREYS = ['#7a756c', '#6b665d', '#847b6e', '#5f5a53', '#766a5a', '#8a8378', '#665f54', '#71665c'];
/** Along a lake they've been washed and bleached. */
const PALES = ['#a69f93', '#8f8a80', '#b5ac9c', '#7f7a72', '#9f9483', '#8a8880', '#a08f80', '#747470'];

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

/** Stones along a map's lakes, the same each time: boulders and cobbles lie in gardens out to where it's waist deep, and among the shingle. Up where you walk they're no bigger than you'd step over. */
export function shoreStones(R: Relief): Lain[] {
  const { w, h, tiles, seed } = R.world, out: Lain[] = [], held = new Map<number, Lain[]>(), lot = new Noise(seed ^ 0x54013), water = (x: number, y: number) => tiles[y * w + x] === Tile.Water;
  const room = (x: number, y: number, r: number) => { const i = Math.floor(x), j = Math.floor(y); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) for (const s of held.get((j + b) * w + i + a) ?? []) if (Math.hypot(s.x - x, s.y - y) * S < (s.wide / 2 + r) * 0.85) return false; return true; };
  for (let pass = 0; pass < 3; pass++) for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    let wet = 0, no = false; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const t = tiles[(y + b) * w + x + a]; if (t === Tile.Water) wet++; no ||= t === Tile.Bog || t === Tile.Creek; } if (!wet || no || wet === 9 && water(x + 2, y) && water(x - 2, y) && water(x, y + 2) && water(x, y - 2)) continue;
    const r = rand(hash2(hash2(seed, 0x5401 + pass), y * w + x));
    for (let i = 0; i < [3, 8, 14][pass]; i++) {
      const X = x + r(), Y = y + r(), k = r(), z = r(), q = rand(hash2(hash2(seed, 0x91 + pass * 40 + i), y * w + x)), up = R.at(X, Y), many = ease(0.42, 0.78, lot.at(X * 0.16 + 5, Y * 0.16)), few = many * 0.7 + 0.3; if (up < -1.1 || up > 0.6 || R.soft(X, Y) > 0.5) continue;
      let name: Stone, wide: number;
      if (!pass) { if (up > -0.16 || k > 0.12 + 0.8 * many) continue; name = `${z > 0.8 ? 'big' : 'mid'}${1 + Math.floor(q() * 3)}` as Stone; wide = mix(0.45, 1.25, z * z); }
      else if (pass < 2) { if (k > few * (up < 0.1 ? 0.85 : 0.3)) continue; name = `${z < 0.3 ? 'small' : 'cobble'}${1 + Math.floor(q() * 3)}` as Stone; wide = mix(0.2, up < -0.05 ? 0.5 : 0.34, z); }
      else { if (k > few * 0.95) continue; name = `cobble${1 + Math.floor(q() * 3)}` as Stone; wide = mix(0.09, 0.2, z); }
      if (!room(X, Y, wide / 2)) continue;
      const [W, H] = SIZE[name.slice(0, -1)], foot = up - wide * 0.1, s: Lain = { name, x: X, y: Y, wide, foot, top: foot + wide / W * H * 0.9, turn: [(q() - 0.5) * 0.4, q() * 6.283, (q() - 0.5) * 0.4], color: PALES[Math.floor(q() * PALES.length)], rush: 0 };
      out.push(s); const c = Math.floor(Y) * w + Math.floor(X), l = held.get(c); if (l) l.push(s); else held.set(c, [s]);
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
const PIECE = 5;
interface Piece { list: Lain[]; mesh: THREE.Mesh | null; x: number; z: number; far: number }
export class Stones {
  readonly group = new THREE.Group();
  private mat: THREE.Material; private made = false; private parts: Piece[] = [];
  /** `level`: how high the water stands at a point in tiles. */
  constructor(tex: Textures, all: Lain[], private level: (x: number, y: number) => number) {
    this.mat = rockMat(tex, 'brook', true, undefined, true); this.made = scanned();
    const by = new Map<string, Piece>();
    for (const s of all) { const i = Math.floor(s.x / PIECE), j = Math.floor(s.y / PIECE), k = `${i},${j}`, p = by.get(k); if (p) p.list.push(s); else by.set(k, { list: [s], mesh: null, x: (i + 0.5) * PIECE * S, z: (j + 0.5) * PIECE * S, far: 0 }); }
    this.parts = [...by.values()]; if (this.parts[0]) this.lay(this.parts[0]); // (so what it's drawn with is there from the start)
  }
  private lay(p: Piece) {
    const lay = p.list.map((s): Lay => [s.name, [s.x * S - p.x, this.level(s.x, s.y) + s.foot, s.y * S - p.z], s.wide / SIZE[s.name.slice(0, -1)][0], s.turn, s.color]);
    const g = heap(lay, p.list.map((s) => (s.wide < 0.22 ? 1 : s.wide < 0.3 ? 0.5 : 0))), at = g.attributes.position, over = new Float32Array(at.count); // how far each corner stands over the water, which wets it
    for (let c = 0; c < at.count; c++) over[c] = at.getY(c) - this.level((at.getX(c) + p.x) / S, (at.getZ(c) + p.z) / S); g.setAttribute('aOver', new THREE.BufferAttribute(over, 1)); g.computeBoundingSphere();
    p.mesh = new THREE.Mesh(g, this.mat); p.mesh.position.set(p.x, 0, p.z); p.mesh.castShadow = p.mesh.receiveShadow = true;
    this.group.add(ranged(p.mesh, () => Math.max(DETAIL.least, p.far > 22 ? 2 : p.far > 8 ? 1 : 0), 2));
  }
  private lift(p: Piece) { p.mesh?.geometry.dispose(); p.mesh?.removeFromParent(); p.mesh = null; }
  /** Each frame: how finely each piece is drawn goes by how far it is from the eye. They're laid as you come near, one at a time, and taken up well behind you. */
  update(eye: THREE.Vector3, far: number) {
    this.group.position.y = -0.17 * heaped(U.snow.value); // deep snow buries the small ones
    if (!this.made && scanned()) { this.made = true; for (const p of this.parts) this.lift(p); } // laid again once the scanned shapes have come
    let next: Piece | null = null; const to = Math.min(far, [90, 70, 32][DETAIL.least]);
    for (const p of this.parts) {
      p.far = Math.hypot(Math.max(0, Math.abs(p.x - eye.x) - PIECE * S / 2), Math.max(0, Math.abs(p.z - eye.z) - PIECE * S / 2));
      if (p.mesh) { p.mesh.visible = p.far < to; p.mesh.castShadow = p.far < 20 && DETAIL.least < 2; if (p.far > 130) this.lift(p); } else if (p.far < to) { if (p.far < 24) this.lay(p); else if (!next || p.far < next.far) next = p; }
    }
    if (next) this.lay(next);
  }
  dispose() { for (const p of this.parts) this.lift(p); this.mat.dispose(); }
}
