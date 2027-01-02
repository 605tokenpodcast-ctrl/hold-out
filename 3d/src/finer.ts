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
  const runs = geo.userData.runs as [number, number][]; let I: ArrayLike<number> = (geo.index!.array as Uint16Array).subarray(runs[0][0], runs[0][0] + runs[0][1]);
  const was = geo.attributes.position.count, room = was + I.length, P = new Float64Array(room * 3), N = new Float64Array(room * 3); let all = was; P.set(geo.attributes.position.array);
  { const n = geo.attributes.normal; for (let i = 0; i < was; i++) { const x = n.getX(i), y = n.getY(i), z = n.getZ(i), l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; } }
  /** Each new corner's two parents, and one number for every place, however many corners are there (a seam in the picture, a fold's two sides). */
  const from: number[] = [], spots = new Map<number, number>(), spot: number[] = [], put = (i: number) => { const k = ((Math.round(P[i * 3] * 2e4) + 65536) * 131072 + Math.round(P[i * 3 + 1] * 2e4) + 65536) * 131072 + Math.round(P[i * 3 + 2] * 2e4) + 65536; let s = spots.get(k); if (s === undefined) spots.set(k, s = spots.size); return s; };
  for (let i = 0; i < was; i++) spot.push(put(i));
  const bends: boolean[] = [], left: boolean[] = []; for (let i = 0; i < was; i++) { bends.push(!!o.bends?.(i)); left.push(!!o.leave?.(i)); }
  /** Triangles that are as they'll stay: an edge that was let be once always is, so a round looks only at what the last one made. */
  const done: number[] = []; let old = 0;
  for (let round = 0; round < (o.rounds ?? 2); round++) {
    // How far the middle of every edge is from its curve: the same for all the corners that share its two places, or it would gape there.
    const most = I.length, full = 1 << 32 - Math.clz32(most), ends = new Int32Array(full * 2), which = new Int32Array(full); let count = 0;
    const D = new Float64Array(most * 3), many = new Uint16Array(most), cut = new Uint8Array(most), long = new Float64Array(most), edge = new Int32Array(most);
    for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
      const i = I[t + k], h = I[t + (k + 1) % 3], a = i * 3, b = h * 3; if (spot[i] === spot[h] || round && i < old && h < old) { edge[t + k] = -1; continue; } const s = Math.min(spot[i], spot[h]), u = Math.max(spot[i], spot[h]); let c = (Math.imul(s, 73856093) ^ Math.imul(u, 19349663)) & full - 1;
      while (which[c] && (ends[c * 2] !== s || ends[c * 2 + 1] !== u)) c = c + 1 & full - 1; if (!which[c]) { which[c] = ++count; ends[c * 2] = s; ends[c * 2 + 1] = u; } const e = edge[t + k] = which[c] - 1;
      const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], p = x * N[a] + y * N[a + 1] + z * N[a + 2], q = -(x * N[b] + y * N[b + 1] + z * N[b + 2]); for (let j = 0; j < 3; j++) D[e * 3 + j] -= (p * N[a + j] + q * N[b + j]) / 8; many[e]++;
      long[e] = left[i] ? 0 : Math.hypot(x, y, z); if (long[e] > LONG && bends[i] && bends[h]) cut[e] = 1;
    }
    for (let e = 0; e < count; e++) { const l = Math.hypot(D[e * 3], D[e * 3 + 1], D[e * 3 + 2]), k = Math.min(1, MOST * long[e] / (l / many[e] || 1)) / many[e]; for (let j = 0; j < 3; j++) D[e * 3 + j] *= k; if (l * k > OFF) cut[e] = 1; }
    const mids = new Map<number, number>(), next: number[] = [], half = (a: number, b: number, e: number): number => {
      if (e < 0 || !cut[e]) return -1; const k = a < b ? a * 1048576 + b : b * 1048576 + a; let m = mids.get(k); if (m !== undefined) return m;
      m = all++; mids.set(k, m); from.push(a, b); for (let j = 0; j < 3; j++) P[m * 3 + j] = (P[a * 3 + j] + P[b * 3 + j]) / 2 + D[e * 3 + j];
      const x = N[a * 3] + N[b * 3], y = N[a * 3 + 1] + N[b * 3 + 1], z = N[a * 3 + 2] + N[b * 3 + 2], l = Math.hypot(x, y, z); if (l > 1e-6) { N[m * 3] = x / l; N[m * 3 + 1] = y / l; N[m * 3 + 2] = z / l; } else for (let j = 0; j < 3; j++) N[m * 3 + j] = N[a * 3 + j];
      bends.push(bends[a] && bends[b]); left.push(false); return m;
    };
    for (let t = 0; t < I.length; t += 3) {
      const c = [I[t], I[t + 1], I[t + 2]], m = [half(c[0], c[1], edge[t]), half(c[1], c[2], edge[t + 1]), half(c[2], c[0], edge[t + 2])], n = m.filter((v) => v >= 0).length;
      if (!n) done.push(c[0], c[1], c[2]);
      else if (n === 3) next.push(c[0], m[0], m[2], m[0], c[1], m[1], m[2], m[1], c[2], m[0], m[1], m[2]);
      else if (n === 1) { const k = m.findIndex((v) => v >= 0), [a, b, d] = [c[k], c[(k + 1) % 3], c[(k + 2) % 3]]; next.push(a, m[k], d, m[k], b, d); }
      else {
        // Two parted: the corner between them comes off, and what's left is cut across its shorter way.
        const k = m.findIndex((v) => v < 0), a = c[k], b = c[(k + 1) % 3], d = c[(k + 2) % 3], p = m[(k + 1) % 3], q = m[(k + 2) % 3], far = (i: number, j: number) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
        next.push(p, d, q); if (far(a, p) < far(b, q)) next.push(a, b, p, a, p, q); else next.push(a, b, q, b, p, q);
      }
    }
    old = spot.length; for (let i = old; i < all; i++) spot.push(put(i));
    I = next; if (!next.length) break;
  }
  for (let i = 0; i < I.length; i++) done.push(I[i]); I = done;
  if (all === was) return geo;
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
  const had = geo.index!.array as Uint16Array, rest = had.subarray(runs[0][0] + runs[0][1]), ix = all > 65535 ? new Uint32Array(rest.length + I.length) : new Uint16Array(rest.length + I.length); ix.set(rest); ix.set(I, rest.length);
  geo.setIndex(new THREE.BufferAttribute(ix, 1)); geo.userData.runs = [[rest.length, I.length], ...runs.slice(1).map(([a, n]) => [a - runs[0][0] - runs[0][1], n] as [number, number])]; geo.setDrawRange(...(geo.userData.runs as [number, number][])[0]);
  return geo;
}
