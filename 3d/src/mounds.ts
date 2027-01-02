/**
 * Low mounds of snow over what's buried in the woods (plants.ts says where). Each is a sheet laid on the ground itself, every corner as high as the
 * ground under it and a little more, going down to nothing at its edge at no angle: a stiff cap set down on uneven ground cuts into it in a hard
 * straight line, which the shade in creases and the light thrown back (frame.ts) then draw over again. Drawn as the ground is.
 */
import * as THREE from 'three';
import { S } from './kit';
import type { Relief } from './land';

/** Where one lies (tiles), which way it's turned, how far it reaches along and across (metres) and how high it stands. */
export interface Mound { x: number; y: number; turn: number; long: number; wide: number; high: number }

const ROUND = 14, ROWS = [0.2, 0.42, 0.63, 0.82, 1], EACH = 1 + ROUND * ROWS.length, MOST = 600;
/** How high a mound a metre across and a metre high stands at a spot: a little uneven, and level where it ends. */
function high(u: number, v: number): number {
  const a = Math.atan2(u, v), q = Math.hypot(u, v) / reach(a); if (q >= 1) return 0;
  return (1 - q * q) ** 2 * (1 + 0.12 * q * Math.sin(a * 2 + q * 5));
}
const reach = (a: number) => 1 + 0.13 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 3);

/** The corners of some mounds: for each, where it is and which way it faces. */
export function moundsOn(land: Pick<Relief, 'at' | 'slope'>, list: readonly Mound[]): Float32Array {
  // Over the edge of a bank snow lies thin, for the wind takes it: a hump laid there stood up as a tall pointed cone.
  list = list.filter((m) => { const d = m.long / S, mid = 2 * land.at(m.x, m.y); return Math.max(mid - land.at(m.x - d, m.y) - land.at(m.x + d, m.y), mid - land.at(m.x, m.y - d) - land.at(m.x, m.y + d)) < 0.3 * m.long; });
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

export class Mounds {
  readonly mesh: THREE.Mesh;
  private count = 0; private drawn = 0;
  constructor(ground: THREE.Material) {
    const g = new THREE.BufferGeometry(), own = new THREE.InterleavedBuffer(new Float32Array(MOST * EACH * 6), 6).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(own, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(own, 3, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOST * EACH * 3).fill(0.12), 3));
    g.setAttribute('cover', new THREE.BufferAttribute(Float32Array.from({ length: MOST * EACH * 4 }, (_, i) => i % 4 ? 0 : 1.7), 4)); // litter lies under it (over 1.5: snow however steep, as on a boulder, land.ts)
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(MOST * NEAR.length), 1).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, ground); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  clear() { this.count = this.drawn = 0; }
  add(corners: Float32Array, near: boolean) {
    const g = this.mesh.geometry, n = Math.min(corners.length / 6 / EACH, MOST - this.count); if (n <= 0) return;
    ((g.attributes.position as THREE.InterleavedBufferAttribute).data.array as Float32Array).set(corners.subarray(0, n * EACH * 6), this.count * EACH * 6);
    const ix = g.index!.array as Uint16Array, one = near ? NEAR : FAR;
    for (let k = 0; k < n; k++) { const from = (this.count + k) * EACH; for (let i = 0; i < one.length; i++) ix[this.drawn + i] = from + one[i]; this.drawn += one.length; }
    this.count += n;
  }
  /** Sends what has been added since it was cleared. */
  send() {
    const g = this.mesh.geometry, own = (g.attributes.position as THREE.InterleavedBufferAttribute).data, ix = g.index!; this.mesh.visible = this.drawn > 0; if (!this.drawn) return;
    own.clearUpdateRanges(); own.addUpdateRange(0, this.count * EACH * 6); own.needsUpdate = true; ix.clearUpdateRanges(); ix.addUpdateRange(0, this.drawn); ix.needsUpdate = true; g.setDrawRange(0, this.drawn);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
