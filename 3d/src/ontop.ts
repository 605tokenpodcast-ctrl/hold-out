/**
 * Snow lying on what stands about a camp: a ridge along each pole, as far as it's level enough, broken where it has slid off; on a stack of wood, along each piece that the sky sees.
 * How deep it is goes by how much lies on the ground. Shapes only: the camp (./camp.ts) says what has any, and its snow is the ground's own.
 */
import * as THREE from 'three';
import { clamp, type V } from './kit';

/** A pole: from where to where, how thick at the one end and the other (half of it, metres), and where along it there's none (0 to 1, and how far to either side): what hangs there was put up since. */
export interface Pole { a: V; b: V; r: number; r2?: number; bare?: readonly number[] }
/** How deep it lies on a broad thing, by how much there is on the ground (0 to 1), in steps, so that what stands in it is only made again at each. */
export const lies = (cover: number) => (cover > 0.97 ? 3 : cover > 0.7 ? 2 : cover > 0.4 ? 1 : 0);
export const DEEP = [0, 0.055, 0.11, 0.16] as const;

const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sway = (x: number, k: number) => 0.5 * Math.sin(x * 3.1 + k) + 0.3 * Math.sin(x * 7.7 + k * 2.3) + 0.2 * Math.sin(x * 17.3 - k * 1.7);
/** Its colour: paler than the shade it has at its edge (`low`: 0 on top, 1 there), times the ground's white, which the mesh is given. */
const shade = (low: number): V => [0.72 * (1 - 0.3 * low), 0.77 * (1 - 0.26 * low), 0.85 * (1 - 0.2 * low)];
/** How steep a pole may lie before none stays (its rise over its length). */
const STEEP = [0.35, 0.6] as const;

/** All the ridges on these poles in one shape; null where there are none. */
export function ridges(poles: readonly Pole[], deep: number, seed: number): THREE.BufferGeometry | null {
  const pos: number[] = [], col: number[] = [], ix: number[] = []; if (!deep) return null;
  poles.forEach(({ a, b, r, r2 = r, bare = [] }, n) => {
    const d = b.map((v, i) => v - a[i]) as V, long = Math.hypot(...d), flat = Math.hypot(d[0], d[2]), lean = 1 - ease(STEEP[0], STEEP[1], Math.abs(d[1]) / long); if (lean < 0.05 || long < 0.1) return;
    const k = seed * 1.7 + n * 2.9, sx = -d[2] / flat, sz = d[0] / flat, N = Math.max(4, Math.round(long / 0.075)), from = pos.length / 3; // (sx, sz: level, across it)
    for (let i = 0; i <= N; i++) {
      // Close at the ends, where it rounds off.
      const t = 0.5 - 0.5 * Math.cos(Math.PI * i / N) * (0.25 + 0.75 * Math.abs(Math.cos(Math.PI * i / N)) ** 0.4), s = t * long, R = r + (r2 - r) * t, full = Math.min(deep, 1.5 * R + 0.014), w = sway(s * 1.6, k), gone = ease(0.3, 0.62, sway(s * 0.95, k + 4)) * (deep > 0.1 ? 0.85 : 1);
      let much = lean * (1 - gone) * Math.sqrt(clamp(Math.min(s, long - s) / (full * 0.9))); for (const q of bare) much *= ease(0.045, 0.1, Math.abs(q - t) * long);
      // Up it goes on the wood from either side, a little out over it, and round. Where there's none all of it is inside the wood.
      const h = full * (0.86 + 0.3 * w) * much, off = 0.12 * full * Math.sin(s * 9 + k), wide = R * 0.9 + 0.18 * h, low = R * 0.42, top = R * 0.55 + (R * 0.45 + h) * Math.min(1, much * 3);
      const across: [number, number, number][] = [[-R * 0.8 * (much > 0.02 ? 1 : 0.5), low - 0.1 * h, 1], [-wide * (0.3 + 0.7 * Math.min(1, much * 2.5)), low + 0.42 * (top - low), 0.55], [-wide * 0.62, low + 0.86 * (top - low), 0.1], [off * 0.4, top, 0]];
      for (const [x, y, e] of [...across, ...across.slice(0, 3).reverse().map(([x, y, e]): [number, number, number] => [-x, y, e])]) { pos.push(a[0] + d[0] * t + sx * x, a[1] + d[1] * t + y, a[2] + d[2] * t + sz * x); col.push(...shade(e)); }
      if (i) for (let j = 0; j < 6; j++) { const q = from + i * 7 + j, p = q - 7; ix.push(p, p + 1, q, q, p + 1, q + 1); }
    }
  });
  return ix.length ? made(pos, col, ix) : null;
}
function made(pos: number[], col: number[], ix: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/** How high a shape's top is over a place (`x`, `z`); -Infinity where it isn't. */
function topAt(g: THREE.BufferGeometry, x: number, z: number): number {
  const p = g.attributes.position, I = g.index, n = I ? I.count : p.count; let top = -Infinity;
  for (let t = 0; t < n; t += 3) {
    const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2, ax = p.getX(a) - x, bx = p.getX(b) - x, cx = p.getX(c) - x; if (ax > 0 && bx > 0 && cx > 0 || ax < 0 && bx < 0 && cx < 0) continue;
    const az = p.getZ(a) - z, bz = p.getZ(b) - z, cz = p.getZ(c) - z, area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(area) < 1e-9) continue;
    const u = (bx * cz - cx * bz) / area, v = (cx * az - ax * cz) / area; if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) top = Math.max(top, p.getY(a) * u + p.getY(b) * v + p.getY(c) * (1 - u - v));
  }
  return top;
}
/** Of a stack of wood that runs along z, what the sky sees of each piece: as poles, for snow to lie along. None right down on the ground, where the ground's own lies. */
export function openTops(stack: readonly THREE.BufferGeometry[]): Pole[] {
  const out: Pole[] = [], STEP = 0.02, boxes = stack.map((g) => { g.computeBoundingBox(); return g.boundingBox!; }); if (!stack.length) return out;
  const x0 = Math.min(...boxes.map((b) => b.min.x)), x1 = Math.max(...boxes.map((b) => b.max.x)); let on = -1, from = x0;
  const end = (to: number) => {
    if (on < 0 || to - from < 0.055) return; const b = boxes[on], x = (from + to) / 2, R = (to - from) / 1.8, [y, w] = [b.min.z + 0.12, b.max.z - 0.12].map((z) => topAt(stack[on], x, z)); if (Math.min(y, w) < 0.07) return;
    const rise = (w - y) / (b.max.z - b.min.z - 0.24); out.push({ a: [x, y - R - 0.12 * rise, b.min.z + 0.012], b: [x, w - R + 0.12 * rise, b.max.z - 0.012], r: R });
  };
  for (let x = x0 + STEP / 2; x < x1 + STEP; x += STEP) {
    let best = -1, high = -Infinity; stack.forEach((g, i) => { if (x < boxes[i].min.x || x > boxes[i].max.x || boxes[i].max.y < high) return; const y = topAt(g, x, (boxes[i].min.z + boxes[i].max.z) / 2); if (y > high) { high = y; best = i; } });
    if (best !== on) { end(x - STEP / 2); on = best; from = x - STEP / 2; }
  }
  return out;
}
