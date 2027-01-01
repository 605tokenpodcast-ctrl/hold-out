/**
 * Makes a shape finer as it's loaded, so that a round thing has a round outline close to and the download is none the bigger: an edge of its nearest triangles that ought to curve (or that has to bend, as a coat's skirt does)
 * is parted in the middle, and the new corner goes where a curve square to both ends' directions would pass (a PN triangle's edge: Vlachos and others, 2001). Everything a corner has is carried over to it.
 * The coarser lists of triangles, for farther off and for slower devices, stay as they are.
 */
import * as THREE from 'three';

/** How far off a straight edge may be from where it ought to run (metres), how long it may be where the shape must bend (`bends`), and how far its middle may go for its length. */
const OFF = 0.0013, LONG = 0.022, MOST = 0.14;
export interface Finer { /** What's left as it is: straps, soles, a buckle. */ leave?: (i: number) => boolean; /** Whether a place is on a part that bends by itself. */ bends?: (i: number) => boolean; /** Puts right what can't be had by going halfway between two corners, for the corner at `i`, made from `a` and `b`. */ mend?: (geo: THREE.BufferGeometry, i: number, a: number, b: number) => void; rounds?: number }

export function finer(geo: THREE.BufferGeometry, o: Finer = {}): THREE.BufferGeometry {
  const runs = geo.userData.runs as [number, number][]; let I = Array.from((geo.index!.array as Uint16Array).subarray(runs[0][0], runs[0][0] + runs[0][1]));
  const was = geo.attributes.position.count, P = Array.from(geo.attributes.position.array), N: number[] = []; { const n = geo.attributes.normal; for (let i = 0; i < was; i++) { const v = new THREE.Vector3().fromBufferAttribute(n, i).normalize(); N.push(v.x, v.y, v.z); } }
  /** Each new corner's two parents, and one number for every place, however many corners are there (a seam in the picture, a fold's two sides). */
  const from: number[] = [], spots = new Map<string, number>(), spot: number[] = [], put = (i: number) => { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; let s = spots.get(k); if (s === undefined) spots.set(k, s = spots.size); return s; };
  for (let i = 0; i < was; i++) spot.push(put(i));
  const bends: boolean[] = [], left: boolean[] = []; for (let i = 0; i < was; i++) { bends.push(!!o.bends?.(i)); left.push(!!o.leave?.(i)); }
  for (let round = 0; round < (o.rounds ?? 2); round++) {
    // How far the middle of every edge is from its curve: the same for all the corners that share its two places, or it would gape there.
    const edges = new Map<number, { d: [number, number, number]; n: number; cut: boolean; long: number }>(), big = spots.size + 1, name = (a: number, b: number) => { const s = spot[a], t = spot[b]; return s < t ? s * big + t : t * big + s; };
    for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = I[t + k] * 3, b = I[t + (k + 1) % 3] * 3; if (spot[a / 3] === spot[b / 3]) continue; const id = name(a / 3, b / 3); let e = edges.get(id); if (!e) edges.set(id, e = { d: [0, 0, 0], n: 0, cut: false, long: 0 });
      const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], p = x * N[a] + y * N[a + 1] + z * N[a + 2], q = -(x * N[b] + y * N[b + 1] + z * N[b + 2]); for (let j = 0; j < 3; j++) e.d[j] -= (p * N[a + j] + q * N[b + j]) / 8; e.n++;
      e.long = Math.hypot(x, y, z); if (left[a / 3]) e.long = 0; if (bends[a / 3] && bends[b / 3] && e.long > LONG) e.cut = true;
    }
    for (const e of edges.values()) { const l = Math.hypot(...e.d), k = Math.min(1, MOST * e.long / (l / e.n || 1)) / e.n; for (let j = 0; j < 3; j++) e.d[j] *= k; if (l * k > OFF) e.cut = true; }
    const mids = new Map<string, number>(), next: number[] = [], half = (a: number, b: number): number => {
      if (spot[a] === spot[b]) return -1; const e = edges.get(name(a, b))!; if (!e.cut) return -1;
      const k = a < b ? `${a},${b}` : `${b},${a}`; let m = mids.get(k); if (m !== undefined) return m;
      m = P.length / 3; mids.set(k, m); from.push(a, b); for (let j = 0; j < 3; j++) P.push((P[a * 3 + j] + P[b * 3 + j]) / 2 + e.d[j]);
      const x = N[a * 3] + N[b * 3], y = N[a * 3 + 1] + N[b * 3 + 1], z = N[a * 3 + 2] + N[b * 3 + 2], l = Math.hypot(x, y, z); if (l > 1e-6) N.push(x / l, y / l, z / l); else N.push(N[a * 3], N[a * 3 + 1], N[a * 3 + 2]);
      bends.push(bends[a] && bends[b]); left.push(false); return m;
    };
    for (let t = 0; t < I.length; t += 3) {
      const c = [I[t], I[t + 1], I[t + 2]], m = [half(c[0], c[1]), half(c[1], c[2]), half(c[2], c[0])], n = m.filter((v) => v >= 0).length;
      if (!n) next.push(...c);
      else if (n === 3) next.push(c[0], m[0], m[2], m[0], c[1], m[1], m[2], m[1], c[2], m[0], m[1], m[2]);
      else if (n === 1) { const k = m.findIndex((v) => v >= 0), [a, b, d] = [c[k], c[(k + 1) % 3], c[(k + 2) % 3]]; next.push(a, m[k], d, m[k], b, d); }
      else {
        // Two parted: the corner between them comes off, and what's left is cut across its shorter way.
        const k = m.findIndex((v) => v < 0), a = c[k], b = c[(k + 1) % 3], d = c[(k + 2) % 3], p = m[(k + 1) % 3], q = m[(k + 2) % 3], far = (i: number, j: number) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
        next.push(p, d, q); if (far(a, p) < far(b, q)) next.push(a, b, p, a, p, q); else next.push(a, b, q, b, p, q);
      }
    }
    for (let i = spot.length; i < P.length / 3; i++) spot.push(put(i));
    if (next.length === I.length) break; I = next;
  }
  const all = P.length / 3; if (all === was) return geo;
  const grown = (t: THREE.BufferAttribute) => { const s = t.itemSize, a = new (t.array.constructor as new (n: number) => THREE.TypedArray)(all * s); a.set(t.array); const g = new THREE.BufferAttribute(a, s, t.normalized); g.name = t.name; return g; };
  const mean = (t: THREE.BufferAttribute) => { const g = grown(t), a = g.array, s = g.itemSize, whole = !(a instanceof Float32Array); for (let i = was, q = 0; i < all; i++, q += 2) for (let k = 0; k < s; k++) { const v = (a[from[q] * s + k] + a[from[q + 1] * s + k]) / 2; a[i * s + k] = whole ? Math.round(v) : v; } return g; };
  for (const [n, t] of Object.entries(geo.attributes) as [string, THREE.BufferAttribute][]) if (n !== 'skinIndex' && n !== 'skinWeight' && n !== 'position' && n !== 'normal') geo.setAttribute(n, mean(t));
  for (const k of ['position', 'normal'] as const) if (geo.morphAttributes[k]) geo.morphAttributes[k] = geo.morphAttributes[k]!.map((t) => mean(t as THREE.BufferAttribute));
  const pos = grown(geo.attributes.position as THREE.BufferAttribute), nor = grown(geo.attributes.normal as THREE.BufferAttribute); for (let i = was * 3; i < all * 3; i++) pos.array[i] = P[i]; for (let i = was; i < all; i++) nor.setXYZ(i, N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); geo.setAttribute('position', pos); geo.setAttribute('normal', nor);
  const J = geo.attributes.skinIndex as THREE.BufferAttribute | undefined, W = geo.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (J && W) {
    // The four joints that count most of the two ends' eight.
    const j = grown(J), w = grown(W), full = W.normalized ? 255 : 1;
    for (let i = was, q = 0; i < all; i++, q += 2) {
      const by = new Map<number, number>(); for (const c of [from[q], from[q + 1]]) for (let k = 0; k < 4; k++) { const v = w.array[c * 4 + k]; if (v) by.set(j.array[c * 4 + k], (by.get(j.array[c * 4 + k]) ?? 0) + v); }
      const top = [...by].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0); let left = full;
      top.forEach(([b, v], k) => { j.array[i * 4 + k] = b; if (k) { const u = full === 255 ? Math.round(v / sum * 255) : v / sum; w.array[i * 4 + k] = u; left -= u; } }); w.array[i * 4] = left;
    }
    geo.setAttribute('skinIndex', j); geo.setAttribute('skinWeight', w);
  }
  if (o.mend) for (let i = was, q = 0; i < all; i++, q += 2) o.mend(geo, i, from[q], from[q + 1]);
  // Its nearest list goes last; the others stay where they are.
  const old = geo.index!.array as Uint16Array, rest = old.subarray(runs[0][0] + runs[0][1]), ix = all > 65535 ? new Uint32Array(rest.length + I.length) : new Uint16Array(rest.length + I.length); ix.set(rest); ix.set(I, rest.length);
  geo.setIndex(new THREE.BufferAttribute(ix, 1)); geo.userData.runs = [[rest.length, I.length], ...runs.slice(1).map(([a, n]) => [a - runs[0][0] - runs[0][1], n] as [number, number])]; geo.setDrawRange(...(geo.userData.runs as [number, number][])[0]);
  return geo;
}
