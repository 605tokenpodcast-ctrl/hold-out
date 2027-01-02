/**
 * Low mounds of snow over what's buried in the woods (plants.ts says where). Each is a sheet laid on the ground itself, every corner as high as the
 * ground under it and a little more, going down to nothing at its edge at no angle: a stiff cap set down on uneven ground cuts into it in a hard
 * straight line, which the shade in creases and the light thrown back (frame.ts) then draw over again. Drawn as the ground is. One that somebody has
 * left marks on is heaped up in the ground itself instead (pressed.ts), marks and all: a sheet over them hid them, or cut them off along its edge.
 */
import * as THREE from 'three';
import { S } from './kit';
import type { Relief } from './land';
import { EDGE, RIM, type Bearing } from './snowmap';
import { wellInk } from './wells';

/** Where one lies (tiles), which way it's turned, how far it reaches along and across (metres) and how high it stands. */
export interface Mound { x: number; y: number; turn: number; long: number; wide: number; high: number }

const ROUND = 14, ROWS = [0.2, 0.42, 0.63, 0.82, 1], EACH = 1 + ROUND * ROWS.length, MOST = 600;
/** How many at most are heaped up in the ground at once, and how far beyond its length one reaches. */
const TROD = 48, PAST = 1.22;
/** How high a mound a metre across and a metre high stands at a spot: a little uneven, and level where it ends. (wells.ts has the same for the graphics chip.) */
function high(u: number, v: number): number {
  const a = Math.atan2(u, v), q = Math.hypot(u, v) / reach(a); if (q >= 1) return 0;
  return (1 - q * q) ** 2 * (1 + 0.12 * q * Math.sin(a * 2 + q * 5));
}
const reach = (a: number) => 1 + 0.13 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 3);

/** Those of them that can lie where they're wanted: over the edge of a bank snow lies thin, for the wind takes it, and a hump laid there stood up as a tall pointed cone. */
export const standing = (land: Pick<Relief, 'at'>, list: readonly Mound[]): Mound[] => list.filter((m) => { const d = m.long / S, mid = 2 * land.at(m.x, m.y); return Math.max(mid - land.at(m.x - d, m.y) - land.at(m.x + d, m.y), mid - land.at(m.x, m.y - d) - land.at(m.x, m.y + d)) < 0.3 * m.long; });
/** The corners of some mounds: for each, where it is and which way it faces. */
export function moundsOn(land: Pick<Relief, 'at' | 'slope'>, list: readonly Mound[]): Float32Array {
  const out = new Float32Array(list.length * EACH * 6); let n = 0;
  for (const m of list) {
    const c = Math.cos(m.turn), s = Math.sin(m.turn), e = 0.04;
    const corner = (u: number, v: number, rim: boolean) => {
      const a = u * m.long, b = v * m.wide, x = m.x + (c * a + s * b) / S, y = m.y + (c * b - s * a) / S, [gx, gy] = land.slope(x, y);
      const du = rim ? 0 : (high(u + e, v) - high(u - e, v)) * m.high / (2 * e * m.long), dv = rim ? 0 : (high(u, v + e) - high(u, v - e)) * m.high / (2 * e * m.wide);
      const nx = -gx - (c * du + s * dv), nz = -gy - (c * dv - s * du), l = Math.hypot(nx, 1, nz);
      out.set([x * S, land.at(x, y) + (rim ? -0.006 : 0.004 + high(u, v) * m.high), y * S, nx / l, 1 / l, nz / l], n); n += 6;
    };
    corner(0, 0, false);
    for (const q of ROWS) for (let i = 0; i < ROUND; i++) { const a = i / ROUND * 2 * Math.PI, w = q * reach(a); corner(Math.sin(a) * w, Math.cos(a) * w, q === 1); }
  }
  return out;
}
/** Its triangles, all of them or (further off) every other row and corner. */
function faces(rows: number[], step: number): number[] {
  const out: number[] = [], at = (r: number, i: number) => 1 + r * ROUND + i % ROUND;
  for (let i = 0; i < ROUND; i += step) {
    out.push(0, at(rows[0], i), at(rows[0], i + step));
    for (let j = 1; j < rows.length; j++) { const p = rows[j - 1], q = rows[j]; out.push(at(p, i), at(q, i), at(q, i + step), at(p, i), at(q, i + step), at(p, i + step)); }
  }
  return out;
}
const NEAR = faces([0, 1, 2, 3, 4], 1), FAR = faces([1, 3, 4], 2);

/** All that are known about you, by the piece of the woods they lie in; and how high one stands at a place in tiles (metres), so that what lies flat on the snow further off lies on it. */
export class Heaps {
  private by = new Map<number, { at: Float32Array; list: Mound[] }>(); private on: Map<number, Mound[]> | null = null;
  /** Goes off once there are others. */
  onNew: (() => void) | null = null;
  get(k: number) { return this.by.get(k); }
  put(k: number, land: Pick<Relief, 'at' | 'slope'>, list: readonly Mound[]) {
    const lie = standing(land, list); if (!lie.length && !this.by.has(k)) return;
    if (lie.length) this.by.set(k, { at: moundsOn(land, lie), list: lie }); else this.by.delete(k); this.on = null; this.onNew?.();
  }
  high(x: number, y: number): number {
    if (!this.on) { this.on = new Map(); for (const { list } of this.by.values()) for (const m of list) { const r = m.long * PAST / S; for (let j = Math.floor(m.y - r); j <= m.y + r; j++) for (let i = Math.floor(m.x - r); i <= m.x + r; i++) { const k = j * 4096 + i, had = this.on.get(k); if (had) had.push(m); else this.on.set(k, [m]); } } }
    let h = 0; for (const m of this.on.get(Math.floor(y) * 4096 + Math.floor(x)) ?? []) { const a = (x - m.x) * S, b = (y - m.y) * S, c = Math.cos(m.turn), s = Math.sin(m.turn); h = Math.max(h, high((c * a - s * b) / m.long, (s * a + c * b) / m.wide) * m.high); }
    return h;
  }
}

const name = (m: Mound) => `${m.x},${m.y},${m.turn},${m.high}`;

export class Mounds {
  readonly mesh: THREE.Mesh;
  private count = 0; private drawn = 0;
  /** Draws those that are heaped up in the ground; and who takes them there (pressed.ts). */
  readonly ink = wellInk(TROD); snow: Bearing | null = null;
  /** Goes off once other mounds are drawn than were. */
  onSend: (() => void) | null = null;
  private lies: { m: Mound; from: number; near: boolean }[] = []; private trod = new Set<string>(); private was = '';
  constructor(ground: THREE.Material) {
    const g = new THREE.BufferGeometry(), own = new THREE.InterleavedBuffer(new Float32Array(MOST * EACH * 6), 6).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(own, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(own, 3, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOST * EACH * 3).fill(0.12), 3));
    g.setAttribute('cover', new THREE.BufferAttribute(Float32Array.from({ length: MOST * EACH * 4 }, (_, i) => i % 4 ? 0 : 1.7), 4)); // litter lies under it (over 1.5: snow however steep, as on a boulder, land.ts)
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(MOST * NEAR.length), 1).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, ground); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  clear() { this.count = this.drawn = 0; this.lies.length = 0; }
  /** `list`: those whose corners they are, if any of them may be trodden. */
  add(corners: Float32Array, near: boolean, list: readonly Mound[] = []) {
    const g = this.mesh.geometry, n = Math.min(corners.length / 6 / EACH, MOST - this.count); if (n <= 0) return;
    ((g.attributes.position as THREE.InterleavedBufferAttribute).data.array as Float32Array).set(corners.subarray(0, n * EACH * 6), this.count * EACH * 6);
    for (let k = 0; k < n; k++) this.lies.push({ m: list[k], from: (this.count + k) * EACH, near });
    this.count += n;
  }
  /** Which triangles are drawn: none of a mound's that's heaped up in the ground. */
  private index() {
    const ix = this.mesh.geometry.index!, to = ix.array as Uint16Array; this.drawn = 0;
    for (const { m, from, near } of this.lies) { if (m && this.trod.has(name(m))) continue; const one = near ? NEAR : FAR; for (let i = 0; i < one.length; i++) to[this.drawn + i] = from + one[i]; this.drawn += one.length; }
    ix.clearUpdateRanges(); ix.addUpdateRange(0, this.drawn); ix.needsUpdate = true; this.mesh.geometry.setDrawRange(0, this.drawn); this.mesh.visible = this.drawn > 0;
  }
  /** Finds those near you (metres over the map) that somebody has left marks on, as `marked` tells of a place and how far round it, and has them heaped up in the ground. */
  press(x: number, z: number, marked: (x: number, z: number, r: number) => boolean) {
    if (!this.snow) return; const far = (m: Mound) => Math.hypot(m.x * S - x, m.y * S - z) + m.long * PAST, all = this.snow.on ? this.lies.map((l) => l.m).filter((m) => m && far(m) < EDGE[0] - 0.1 && marked(m.x * S, m.y * S, m.long * PAST)) : [];
    const on = all.length > TROD ? all.sort((a, b) => far(a) - far(b)).slice(0, TROD) : all;
    const now = on.map(name).join(); if (now === this.was) return; this.was = now; this.trod = new Set(on.map(name));
    this.snow.begin(); const { inks, foot, wall } = this.ink;
    on.forEach((m, i) => { this.snow!.rise(m.x * S, m.y * S, m.long * PAST + RIM); foot.setXYZW(i, m.x * S, m.y * S, m.long, -m.high); wall.setXYZW(i, Math.cos(m.turn), Math.sin(m.turn), m.wide, 0); });
    inks.geometry.instanceCount = on.length; foot.needsUpdate = wall.needsUpdate = true; this.index();
  }
  /** Sends what has been added since it was cleared. */
  send() {
    const g = this.mesh.geometry, own = (g.attributes.position as THREE.InterleavedBufferAttribute).data; this.onSend?.(); this.index(); if (!this.count) return;
    own.clearUpdateRanges(); own.addUpdateRange(0, this.count * EACH * 6); own.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); this.ink.inks.geometry.dispose(); this.ink.inks.material.dispose(); }
}
