/**
 * The tarps of your camp in the wind, each one a cloth (./drape.ts): tied along its ridge and weighted at its foot, or thrown over a roof and tied at the corners. Between the poles of a lean-to it bellies in when the
 * wind is on its back and fills like a sail when it's in its mouth; over boughs the lee side is drawn off and slaps down again; lashed down (rules: `lash`) the cords hold it, and only what's between them works. Snow lying on
 * it weighs it down till it hardly stirs. It's the wind of ./wind.ts, so a tarp cracks as the gust you hear comes over it (./tarps.ts has the sound).
 *
 * `hangs` in ./camp.ts says how each is tied; this keeps the cloths of those near you going and writes where they are into the shapes that are drawn.
 */
import * as THREE from 'three';
import { Cloth, POLY, blowsAt, type Wind } from './drape';

/** A pole it lies on or a cord that's hauled over it (`over`), straight, as seen from above: across and along, in the shape's metres. */
export interface Bar { from: readonly [number, number]; to: readonly [number, number]; over: boolean }
/** How a tarp is made fast, for each corner of its shape (`nx` + 1 to a row): `tied` or not; how far (metres) it may go in from where it was hung, toward what's under it, and how far out, away from it. */
export interface Tied { nx: number; ny: number; tied: Uint8Array; inn: Float32Array; out: Float32Array; /** Something's under all of it: a roof. */ backed: boolean; /** What lies on it, kg a square metre. */ load: number; bars: readonly Bar[] }
/** What a shape carries of it: whose corners they are, from which on. */
export interface Hangs extends Tied { at: number }

/** Beyond this (metres) a tarp hangs as it is; and nearer than that it's gone on with again. */
const FAR = 34, NEAR = 30;
/** How much longer its threads are than the way it was hung: nobody gets one drum tight. */
const SLACK = 1.004;
/** How far a cord lets it lift, and how far it beds down on a pole (metres). */
const CORD = 0.02, POLE = 0.003;
/** A pole is round and as thick as a wrist: besides its top it's met this far to either side of that, which is so much lower. */
const FLANK = 0.024, LOWER = 0.008;

/** One of them. Kept in its shelter's own metres, as its shape is. */
export class Pitched {
  readonly cloth: Cloth; private rest: Float64Array; private face: Float64Array; private near = true; private step: number; private px: number; private py: number; private made: Float32Array[];
  /** `every`: how many corners of the shape to one weight of the cloth, each way; what's between is drawn as it was hung, moved by as much as they are, in a curve. */
  constructor(readonly mesh: THREE.Mesh, readonly how: Hangs, every: 1 | 2) {
    const P = mesh.geometry.attributes.position, { nx, ny, at } = how; this.made = ['position', 'normal'].map((a) => mesh.geometry.attributes[a].array.slice(at * 3, (at + (nx + 1) * (ny + 1)) * 3) as Float32Array); const k = this.step = nx % 2 || ny % 2 ? 1 : every; this.px = nx / k; this.py = ny / k;
    const own: number[] = [], who: number[] = []; for (let y = 0; y <= this.py; y++) for (let x = 0; x <= this.px; x++) { const i = y * k * (nx + 1) + x * k; who.push(i); own.push(P.getX(at + i), P.getY(at + i), P.getZ(at + i)); }
    const C = this.cloth = new Cloth(own, this.px, this.py, POLY, (i) => !!how.tied[who[i]], SLACK); this.rest = C.p.slice(); this.face = C.n.slice(); C.backed = how.backed; C.weigh(how.load);
    // Where it crosses a pole or a cord: between which two of its weights, and how far from the one to the other. A pole seldom lies just under a weight, and would stick out through the cloth between two.
    const xz = (i: number, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) => (own[i * 3] - ax) * (bz - az) - (own[i * 3 + 2] - az) * (bx - ax), on: number[] = []; for (const { from: [ax, az], to: [bx, bz], over } of how.bars) for (const side of over ? [0] : [0, -FLANK, FLANK]) for (let y = 0; y <= this.py; y++) for (let x = 0; x <= this.px; x++) {
      const l = side / Math.hypot(bx - ax, bz - az), sx = (bz - az) * l, sz = (ax - bx) * l, from = [ax + sx, az + sz] as const, to = [bx + sx, bz + sz] as const, i = y * (this.px + 1) + x, a = xz(i, from, to); for (const j of [x < this.px ? i + 1 : -1, y < this.py ? i + this.px + 1 : -1]) { const b = j < 0 ? a : xz(j, from, to); if ((a <= 0) !== (b <= 0) && !(how.tied[who[i]] && how.tied[who[j]])) on.push(i * 3, j * 3, a / (a - b), over ? CORD : -POLE - (side && LOWER)); }
    }
    const { rest, face } = this, inn = Float64Array.from(who, (i) => how.inn[i]), out = Float64Array.from(who, (i) => how.out[i]), { p, was } = C;
    // What it lies on, and the cords over it: it doesn't go past where they'd stop it, and drags along them as it's pressed on.
    C.hits = () => { for (let i = 0, q = 0; i < C.count; i++, q += 3) {
      const nx = face[q], ny = face[q + 1], nz = face[q + 2], d = (p[q] - rest[q]) * nx + (p[q + 1] - rest[q + 1]) * ny + (p[q + 2] - rest[q + 2]) * nz, by = d < -inn[i] ? -inn[i] - d : d > out[i] ? out[i] - d : 0; if (!by) continue;
      p[q] += nx * by; p[q + 1] += ny * by; p[q + 2] += nz * by; const gx = (p[q] - was[q]), gy = p[q + 1] - was[q + 1], gz = p[q + 2] - was[q + 2], g = gx * nx + gy * ny + gz * nz, k = 0.25; p[q] -= (gx - nx * g) * k; p[q + 1] -= (gy - ny * g) * k; p[q + 2] -= (gz - nz * g) * k;
    }
      for (let c = 0; c < on.length; c += 4) {
        const a = on[c], b = on[c + 1], t = on[c + 2], s = 1 - t, stop = on[c + 3], wa = C.held[a / 3] ? 0 : s, wb = C.held[b / 3] ? 0 : t, nx = face[a] * s + face[b] * t, ny = face[a + 1] * s + face[b + 1] * t, nz = face[a + 2] * s + face[b + 2] * t, l = nx * nx + ny * ny + nz * nz;
        const d = ((p[a] - rest[a]) * s + (p[b] - rest[b]) * t) * nx + ((p[a + 1] - rest[a + 1]) * s + (p[b + 1] - rest[b + 1]) * t) * ny + ((p[a + 2] - rest[a + 2]) * s + (p[b + 2] - rest[b + 2]) * t) * nz, by = (stop > 0 ? Math.min(0, stop - d) : Math.max(0, stop - d)) / (l * (wa * s + wb * t || 1)); if (!by) continue;
        p[a] += nx * by * wa; p[a + 1] += ny * by * wa; p[a + 2] += nz * by * wa; p[b] += nx * by * wb; p[b + 1] += ny * by * wb; p[b + 2] += nz * by * wb;
      }
    };
    for (const a of ['position', 'normal']) (mesh.geometry.attributes[a] as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.computeBoundingSphere(); mesh.geometry.boundingSphere!.radius += 0.6;
  }
  /** Each frame: `t` is U.time, `me` where you are (metres). */
  update(dt: number, t: number, me: { x: number; z: number }) {
    const o = this.mesh.parent!, { x, z } = o.position, off = Math.hypot(x - me.x, z - me.z); this.near = off < (this.near ? FAR : NEAR); if (!this.near) return;
    const C = this.cloth; blowsAt(t, x, z, _w); C.stir(_w, o.position, Math.cos(o.rotation.y), Math.sin(o.rotation.y));
    if (!C.step(dt)) return; if (!C.sound) C.lay(this.rest);
    C.faces(); this.draw();
  }
  /** Puts the cloth's weights into the shape. What's between two of them goes as far as they've gone, on a smooth curve through the four nearest each way: so its folds stay, and it still clears what it was hung over. */
  draw() {
    const { cloth: C, step: k, px, py, how: { nx, ny, at } } = this, G = this.mesh.geometry.attributes, P = G.position as THREE.BufferAttribute, N = G.normal as THREE.BufferAttribute, W = px + 1, row = nx + 1;
    for (const [A, from, rest, made] of [[P, C.p, this.rest, this.made[0]], [N, C.n, this.face, this.made[1]]] as const) {
      const to = A.array as Float32Array, o = at * 3;
      for (let y = 0; y <= py; y++) for (let x = 0; x <= px; x++) for (let q = 0; q < 3; q++) { const i = (y * W + x) * 3 + q; to[o + (y * k * row + x * k) * 3 + q] = k === 2 ? from[i] - rest[i] : from[i]; }
      if (k === 2) {
        const mid = (a: number, b: number, c: number, d: number, i: number) => { for (let q = 0; q < 3; q++) to[i + q] = -0.0625 * (to[a + q] + to[d + q]) + 0.5625 * (to[b + q] + to[c + q]); };
        for (let y = 0; y <= ny; y += 2) for (let x = 1; x < nx; x += 2) { const i = o + (y * row + x) * 3; mid(x > 1 ? i - 9 : i - 3, i - 3, i + 3, x < nx - 1 ? i + 9 : i + 3, i); }
        for (let y = 1; y < ny; y += 2) for (let x = 0; x <= nx; x++) { const i = o + (y * row + x) * 3, r = row * 3; mid(y > 1 ? i - 3 * r : i - r, i - r, i + r, y < ny - 1 ? i + 3 * r : i + r, i); }
        for (let i = 0; i < made.length; i++) to[o + i] += made[i];
      }
      A.needsUpdate = true;
    }
  }
}
const _w: Wind = { x: 0, y: 0, z: 0 };

/** All the tarps there are. */
export class Tarps {
  private all = new Map<THREE.Object3D, Pitched[]>();
  /** What was built (`o`) may have some. `every`: see `Pitched`. */
  hang(o: THREE.Object3D, every: 1 | 2) { const has: Pitched[] = []; o.traverse((m) => { for (const h of ((m as THREE.Mesh).geometry?.userData.hangs ?? []) as Hangs[]) has.push(new Pitched(m as THREE.Mesh, h, every)); }); if (has.length) this.all.set(o, has); }
  drop(o: THREE.Object3D) { this.all.delete(o); }
  update(dt: number, t: number, me: { x: number; z: number }) { for (const [o, list] of this.all) if (o.visible) for (const q of list) q.update(dt, t, me); }
  get list(): Pitched[] { return [...this.all.values()].flat(); }
}
