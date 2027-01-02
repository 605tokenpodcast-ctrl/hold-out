/**
 * The birch, the undergrowth and the loose things of the forest floor as they were built in Blender (../art/blender/flora.py and
 * wild_forms.py): their shapes and what they're drawn with. ./plants.ts says where they stand. Until they've come, or if they can't,
 * it draws its own.
 */
import * as THREE from 'three';
import { GROUND } from './scans';
import { clamp, ease, mix, patch, rand, type Patch } from './kit';
import { BIRCH, SNAG, stirred, type Sway } from './wind';
import { groupShape, model, picture, relief, tiered, type Model, type Picture } from './models';

/** The moose's yard in deep winter (yard3d.ts): its middle and how far it reaches (metres; 0: there's none yet). */
export const YARD = { value: new THREE.Vector3() };
/** For `vmain`: trees standing in it have lost every twig as high as a moose reaches. What hung there draws in to `least` of its length, and the boughs over it are bitten off short. */
export const bitten = (least: number): Pick<Patch, 'uniforms' | 'vpars' | 'vmain'> => ({ uniforms: { uYard: YARD }, vpars: 'uniform vec3 uYard;', vmain: `
          #ifdef USE_INSTANCING
            if (uYard.z > 0.0 && distance(instanceMatrix[3].xz, uYard.xy) < uYard.z) {
              float line = 2.15 + 0.5 * fract(instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.37);
              transformed.xz *= mix(${least.toFixed(2)}, 1.0, smoothstep(line - 0.1, line + 0.55, transformed.y * length(instanceMatrix[1].xyz))); wpp = instanceMatrix * vec4(transformed, 1.0);
            }
          #endif` });

/** Squares on the `flora` picture, left to right and top to bottom. */
export const SQUARE = { leafy: 0, leafy2: 1, thin: 2, bare: 3, bushRed: 8, bushThin: 9, bushBare: 10, grass: 6, sedge: 7, plumes: 12, fescue: 13, bushFar: 15 } as const;
export const floraReady = () => !!model('flora') && !!model('wild');

/**
 * A plant as a shape in three runs of triangles: whole, simpler, and simplest. `squares`: where on the picture its cards look, for those
 * that change with the season (the birch's cards take the first or the second).
 */
export function plant(name: string, squares?: readonly number[], from: Model = 'flora'): THREE.BufferGeometry {
  const g = model(from)!.groups.get(name)!, geo = new THREE.BufferGeometry(), of = (end: string) => g.parts.find((p) => p.name === name + end)?.index[0] ?? [], runs: [number, number][] = [], all: number[] = [];
  for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, k === 'normal' ? new THREE.BufferAttribute(Float32Array.from(a.array, (q) => q / 127), 3) : a.clone());
  if (squares) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), second = u > 1 ? 1 : 0, n = squares[second % squares.length]; uv.setXY(i, (n % 4 + u - second) / 4, (Math.floor(n / 4) + uv.getY(i)) / 4); }
  }
  for (const list of [of(''), of('_low'), of('_shade')]) if (list.length) { runs.push([all.length, list.length]); for (const i of list) all.push(i); }
  geo.computeBoundingBox();
  return tiered(geo, Uint16Array.from(all), runs);
}
/**
 * A tuft whose cards stand level on the ground. Each was built tipped over sideways whole, its picture's foot with it: one corner stood clear of the ground and the other was under it,
 * and the ground cut the picture off in a slanting line as straight as a ruler's, plain to see on snow. Here a card leans row by row, so that its foot lies along the ground, and less far
 * (`LEANS` of it), for the wind lays it over besides. (A card is three rows of two corners, from the foot up.)
 */
export function level(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geo.attributes.position, LEANS = 0.65; let fx = 0, fz = 0;
  for (let i = 0; i < p.count; i += 2) {
    const x = (p.getX(i + 1) - p.getX(i)) / 2, y = (p.getY(i + 1) - p.getY(i)) / 2, z = (p.getZ(i + 1) - p.getZ(i)) / 2, k = Math.hypot(x, y, z) / (Math.hypot(x, z) || 1), mx = p.getX(i) + x, my = p.getY(i) + y, mz = p.getZ(i) + z;
    if (i % 6 === 0) { fx = mx; fz = mz; } const cx = fx + (mx - fx) * LEANS, cz = fz + (mz - fz) * LEANS;
    p.setXYZ(i, cx - x * k, my, cz - z * k); p.setXYZ(i + 1, cx + x * k, my, cz + z * k);
  }
  geo.computeBoundingBox(); return geo;
}
/**
 * Round the foot of a tuft, near you: last year's blades, fanned out on the ground all round it. A tussock is as much dead grass lying as green grass standing, and without it the lowest blades, which bend out and up,
 * ended over the ground in a dark bowl with an edge to it. `square`: whose picture. They lie as the ground does (`RESTS`).
 */
export function skirted(geo: THREE.BufferGeometry, square: number, n = 7): THREE.BufferGeometry {
  geo.computeBoundingBox(); const b = geo.boundingBox!, wide = (b.max.x - b.min.x + b.max.z - b.min.z) / 4, r = rand(90 + square), at = geo.attributes.position.count, [first, ...rest] = geo.userData.runs as [number, number][], old = geo.index!.array;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], skirt: number[] = [], ix: number[] = Array.from(old.slice(first[0], first[0] + first[1]));
  for (let i = 0; i < n; i++) {
    const a = (i + 0.7 * r()) / n * 6.2832, long = wide * (0.50 + 0.62 * r()), c = Math.cos(a), s = Math.sin(a), from = wide * 0.03, flip = r() < 0.5 ? -1 : 1, bend = (r() - 0.5) * 0.5, k = 0.95 + 0.5 * r(), low = 0.05 + 0.06 * r(), high = (square === SQUARE.fescue ? 0.58 : 0.82) + 0.08 * r(), o = at + pos.length / 3;
    for (const v of [0, 0.5, 1]) for (const q of [-1, 1]) {
      const d = from + (long - from) * v, half = long * (0.30 + 0.26 * v), side = q * half + bend * long * v * v; pos.push(c * d - s * side, wide * (0.10 * (1 - v) * (1 - v) + 0.012 + 0.02 * r()), s * d + c * side); nor.push(0, 1, 0); skirt.push(1);
      uv.push((square % 4 + 0.5 + q * (0.24 + 0.16 * v) * flip) / 4, (Math.floor(square / 4) + 0.985 - mix(low, high, v)) / 4); col.push(...Array(3).fill(k * (0.60 + 0.55 * v)));
    }
    for (const q of [0, 2]) ix.push(o + q, o + q + 2, o + q + 1, o + q + 1, o + q + 2, o + q + 3);
  }
  const runs: [number, number][] = [[0, ix.length]]; for (const [a, m] of rest) { runs.push([ix.length, m]); for (let i = a; i < a + m; i++) ix.push(old[i]); }
  const g = new THREE.BufferGeometry(); for (const [name, more, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as const) { const was = geo.attributes[name], all = new Float32Array(was.count * m + more.length); for (let i = 0; i < was.count; i++) for (let c = 0; c < m; c++) all[i * m + c] = was.getComponent(i, c); all.set(more, was.count * m); g.setAttribute(name, new THREE.BufferAttribute(all, m)); }
  const marks = new Float32Array(at + skirt.length); marks.fill(1, at); g.setAttribute('aSkirt', new THREE.BufferAttribute(marks, 1)); g.computeBoundingBox(); geo.dispose(); return tiered(g, Uint16Array.from(ix), runs);
}
/**
 * A birch's crown: each twig of it (../art/blender/flora2.py) ends in a spray of leaves. `squares`: what the two lots of sprays look at, more than half of them the first. `share`: how many of them
 * there are (0..1), gone by whole cards from all through the crown: a birch lets its leaves go a twig at a time.
 */
export function birchCrown(name: string, squares: readonly number[], share = 1, reach = 1): THREE.BufferGeometry {
  const geo = plant(name, squares), ix = geo.index!.array, n = geo.attributes.position.count; if (share >= 1 && reach === 1) return geo;
  const up = Array.from({ length: n }, (_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; // (a card is what hangs together by its corners)
  for (let i = 0; i < ix.length; i += 3) { up[top(ix[i + 1])] = top(ix[i]); up[top(ix[i + 2])] = top(ix[i]); }
  if (reach !== 1) { // (each spray grows out from where it's joined to its limb, the lowest edge of its picture)
    const P = geo.attributes.position, V = geo.attributes.uv, C = geo.attributes.color, foot = new Map<number, [number, number, number, number, number]>();
    for (let i = 0; i < n; i++) { const t = top(i), v = V.getY(i), f = foot.get(t); if (!f || v > f[4] + 1e-3) foot.set(t, [P.getX(i), P.getY(i), P.getZ(i), 1, v]); else if (v > f[4] - 1e-3) { f[0] += P.getX(i); f[1] += P.getY(i); f[2] += P.getZ(i); f[3]++; } }
    // (But not past the edge of the picture taken of the tree for far off.)
    const grow = new Map<number, number>(); for (let i = 0; i < n; i++) {
      const t = top(i), f = foot.get(t)!, [x, y, z] = [f[0] / f[3], f[1] / f[3], f[2] / f[3]]; let k = grow.get(t) ?? reach * (0.8 + 0.4 * ((t * 0.618034) % 1));
      while (k > 1 && (Math.hypot(x + (P.getX(i) - x) * k, z + (P.getZ(i) - z) * k) > 2.2 || y + (P.getY(i) - y) * k > 8.8)) k -= 0.05; grow.set(t, Math.max(1, k));
    }
    for (let i = 0; i < n; i++) { const t = top(i), f = foot.get(t)!, k = grow.get(t)!; P.setXYZ(i, ...[P.getX(i), P.getY(i), P.getZ(i)].map((v, c) => f[c] / f[3] + (v - f[c] / f[3]) * k) as [number, number, number]); C.setXYZ(i, C.getX(i) * 1.25, C.getY(i) * 1.1, C.getZ(i) * 1.06); }
    geo.computeBoundingBox(); geo.computeBoundingSphere(); if (share >= 1) return geo;
  }
  const list: number[] = [], runs = (geo.userData.runs as [number, number][]).map(([at, m]): [number, number] => { const from = list.length; for (let i = at; i < at + m; i += 3) if ((top(ix[i]) * 0.618034) % 1 < share) list.push(ix[i], ix[i + 1], ix[i + 2]); return [from, list.length - from]; });
  return tiered(geo, Uint16Array.from(list), runs);
}
/**
 * A bush as it is within a few steps of you: every twig-end that is a picture of leaves further off is a twig here, with side twigs, and on them leaves of their own, each folded a little along its rib and turned its own way.
 * `plant`'s cards say where they go and which way, and keep the simpler steps. `each`: leaves to a twig-end; `size`: how long one is (metres).
 * `bare`: once its leaves are down, a few dead ones aside: every twig forks and forks again into fine ends that bend up to the light, where the cards' thick flat ones looked like seaweed.
 */
export function leaved(name: string, square: number, each: number, size: number, steps = true, bare = false): THREE.BufferGeometry {
  const old = plant(name, [square]), [near, ...rest] = old.userData.runs as [number, number][], ix = old.index!.array, P = old.attributes.position, V = old.attributes.uv, C = old.attributes.color, N = old.attributes.normal, r = rand(83);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], to: number[] = [], keep = new Map<number, number>();
  const put = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: readonly number[]) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u, v); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
  const old1 = (i: number) => { let k = keep.get(i); if (k === undefined) keep.set(i, k = put(new THREE.Vector3().fromBufferAttribute(P, i), new THREE.Vector3().fromBufferAttribute(N, i), V.getX(i), V.getY(i), [C.getX(i), C.getY(i), C.getZ(i)])); return k; };
  // A card is what hangs together by its corners: three rows of two, from its foot up.
  const up = Array.from({ length: P.count }, (_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, cards = new Map<number, Set<number>>(), tris = new Map<number, number[]>();
  for (let i = near[0]; i < near[0] + near[1]; i += 3) { up[top(ix[i + 1])] = top(ix[i]); up[top(ix[i + 2])] = top(ix[i]); }
  for (let i = near[0]; i < near[0] + near[1]; i++) { const t = top(ix[i]); if (!cards.has(t)) { cards.set(t, new Set()); tris.set(t, []); } cards.get(t)!.add(ix[i]); tris.get(t)!.push(ix[i]); }
  const big = steps || bare; // (on the plants' own picture; the low ones in leaf wear the `floor` one)
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (i: number) => V3().fromBufferAttribute(P, i), TWIG = big ? [(SQUARE.bushBare % 4 + 0.503) / 4, (Math.floor(SQUARE.bushBare / 4) + 0.955) / 4] : [191 / 512, 202 / 512], WOOD = big ? [1, 1, 1] : [0.73, 1.02, 2.26], GOLD = big ? [0.456, 0.223, 0.032] : [0.684, 0.399, 0.0345], [lu, lv, lw] = [746 / 2048, 1464 / 2048, 12 / 2048];
  // What they've turned, as their picture has it: red, dark red, orange, brown, gold, and some still green; on the picture of one gold leaf they all wear. (Together as light and as orange as the picture is, so a bush doesn't change as you come up to it.)
  const HUES = [[0.30, 0.034, 0.014], [0.30, 0.034, 0.014], [0.20, 0.024, 0.011], [0.20, 0.024, 0.011], [0.36, 0.085, 0.016], [0.36, 0.085, 0.016], [0.235, 0.066, 0.014], [0.21, 0.056, 0.012], [0.32, 0.135, 0.024], [0.16, 0.10, 0.028]].map((c) => c.map((v, i) => v / GOLD[i]));
  const strip = (a: THREE.Vector3, b: THREE.Vector3, w: number, tone: number, n: THREE.Vector3) => { const s = b.clone().sub(a).cross(V3(0.3, 0.2, 1)).normalize().multiplyScalar(w), c = WOOD.map((v) => 0.75 * tone * v), k = put(a.clone().sub(s), n, TWIG[0], TWIG[1], c); put(a.clone().add(s), n, TWIG[0], TWIG[1], c); put(b, n, TWIG[0], TWIG[1], c); to.push(k, k + 1, k + 2); };
  /** A round twig from `a` to `b`, three sides, half as thick at its end, or as thick as `end` (`point`: drawn to a point). */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, w: number, tone: number, point = false, end = w * 0.6) => {
    const d = b.clone().sub(a).normalize(), s = d.clone().cross(V3(0.31, 0.28, 0.91)).normalize(), q = d.clone().cross(s), c = [tone * WOOD[0], tone * 0.93 * WOOD[1], tone * 0.9 * WOOD[2]], k = pos.length / 3;
    for (const [o, l] of point ? [[a, w]] as const : [[a, w], [b, end]] as const) for (let i = 0; i < 3; i++) { const n = s.clone().multiplyScalar(Math.cos(i * 2.094)).addScaledVector(q, Math.sin(i * 2.094)); put(o.clone().addScaledVector(n, l), n, TWIG[0], TWIG[1], c); }
    if (point) { put(b, d, TWIG[0], TWIG[1], c); for (let i = 0; i < 3; i++) to.push(k + i, k + (i + 1) % 3, k + 3); } else for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; to.push(k + i, k + j, k + 3 + i, k + j, k + 3 + j, k + 3 + i); }
  };
  // The cards' stems end half way up, and their pictures did the rest. Here each goes on, out of the ground and from one twig's foot to the next as they follow it up, to the last.
  let stem: THREE.Vector3[] = []; const grown = () => {
    let L = 0; for (let i = 1; i < stem.length; i++) L += stem[i].distanceTo(stem[i - 1]); let l = 0; const w = (at: number) => (0.0014 + 0.0042 * L) * (1 - at / L) + 0.0012;
    for (let i = 1; i < stem.length; i++) { const g = stem[i].distanceTo(stem[i - 1]); rod(stem[i - 1], stem[i], w(l), 0.66 + 0.2 * l / L, false, w(l + g)); l += g; } stem = [];
  };
  for (const [t, set] of cards) {
    const rows = [...set].sort((a, b) => V.getY(b) - V.getY(a)), wide = Math.abs(V.getX(rows[0]) - V.getX(rows[1])) * 4; if (rows.length !== 6) { for (const i of tris.get(t)!) to.push(old1(i)); continue; }
    const mid = [0, 2, 4].map((k) => at(rows[k]).add(at(rows[k + 1])).multiplyScalar(0.5)), long = mid[0].distanceTo(mid[2]), side = at(rows[1]).sub(at(rows[0])).normalize(), ax = mid[2].clone().sub(mid[0]).normalize(), out2 = ax.clone().cross(side).normalize(), n0 = V3().fromBufferAttribute(N, rows[2]).normalize();
    if (wide < 0.5) { grown(); stem = [mid[0]]; continue; } // (a bare stem)
    stem.push(mid[0]);
    const on = (k: number) => (k < 0.5 ? mid[0].clone().lerp(mid[1], k * 2) : mid[1].clone().lerp(mid[2], k * 2 - 1)), tone = [C.getX(rows[4]), C.getY(rows[4]), C.getZ(rows[4])], own = r() * 6.28, main = HUES[Math.floor(r() * HUES.length)];
    if (bare) {
      const ends: [THREE.Vector3, THREE.Vector3][] = [], lit = 0.78 + 0.4 * r(), th = clamp(long / 0.3, 0.7, 1.3); rod(mid[0], mid[1], 0.0030 * th, 0.8 * lit); rod(mid[1], mid[2], 0.0019 * th, 0.95 * lit, true); ends.push([on(0.6), mid[2]]);
      const fork = (o: THREE.Vector3, d: THREE.Vector3, l: number, w: number, deep: number) => {
        const m = o.clone().addScaledVector(d, l * 0.5), up = d.clone().add(V3((r() - 0.5) * 0.3, 0.32, (r() - 0.5) * 0.3)).normalize(), e = m.clone().addScaledVector(up, l * 0.5); if (!deep) return rod(o, e, w, lit, true); rod(o, m, w, lit); rod(m, e, w * 0.62, lit, true); ends.push([m, e]);
        for (let i = 0; i < 3; i++) { const k = 0.25 + 0.24 * i, a = own + i * 2.6 + l * 40, s1 = d.clone().cross(V3(0.31, 0.9, 0.27)).normalize(), s2 = d.clone().cross(s1), f = k < 0.5 ? o.clone().lerp(m, k * 2) : m.clone().lerp(e, k * 2 - 1); fork(f, d.clone().multiplyScalar(0.8).addScaledVector(s1, Math.cos(a) * 0.62).addScaledVector(s2, Math.sin(a) * 0.62).normalize(), l * (0.62 - 0.1 * i) * (0.75 + 0.5 * r()), w * 0.62, 0); }
      };
      for (let i = 0; i < 5; i++) { const k = 0.10 + 0.165 * i, a = own + i * 2.5; fork(on(k), ax.clone().multiplyScalar(0.8).addScaledVector(side, Math.cos(a) * 0.72).addScaledVector(out2, Math.sin(a) * 0.5).normalize(), long * (0.5 - 0.055 * i) * (0.75 + 0.5 * r()), 0.0019 * th, 1); }
      for (let i = 0; i < each; i++) { // (dead leaves that held on: dark brown, curled up)
        const [o, e] = ends[Math.floor(r() * ends.length)], b = o.clone().lerp(e, 0.4 + 0.5 * r()), way = V3(r() - 0.5, -0.5 - 0.5 * r(), r() - 0.5).normalize(), across = way.clone().cross(V3(r() - 0.5, 0.2, r() - 0.5)).normalize(), l = size * (0.7 + 0.6 * r()), face = way.clone().cross(across), v = 0.7 + 0.6 * r(), c = [0.13 * v, 0.16 * v, 0.5 * v], q = (f: number, g: number, h: number) => put(b.clone().addScaledVector(way, l * f).addScaledVector(across, l * 0.36 * g).addScaledVector(face, l * h), face, lu + g * lw, lv + (0.5 - f) * 2 * lw, c), z = q(0, 0, 0), y = q(1, 0, 0.1), a1 = q(0.5, -1, 0.22), a2 = q(0.5, 1, 0.22); to.push(z, a2, y, z, y, a1);
      }
      continue;
    }
    if (big) { rod(mid[0], mid[1], 0.0021, 0.84); rod(mid[1], mid[2], 0.0013, 0.9, true); } else { strip(mid[0], mid[1], 0.0017, 0.9, n0); strip(mid[1], mid[2], 0.0013, 0.9, n0); }
    const arms = 4, tips: [THREE.Vector3, THREE.Vector3][] = [[on(0.55), mid[2]]];
    for (let i = 1; i < arms; i++) { const a = own + i * 2.4, o = on(0.12 + 0.2 * i), d = ax.clone().multiplyScalar(0.75).addScaledVector(side, Math.cos(a) * 0.8).addScaledVector(out2, Math.sin(a) * 0.8).normalize(), e = o.clone().addScaledVector(d, long * (0.5 - 0.07 * i) * (0.8 + 0.4 * r())); strip(o, e, 0.0012, 0.9, n0); tips.push([o, e]); }
    for (let i = 0; i < each; i++) {
      const [o, e] = tips[i % arms], k = (Math.floor(i / arms) + 0.35 + 0.5 * r()) / Math.ceil(each / arms), d = e.clone().sub(o).normalize(), a = own + i * 2.4, s1 = d.clone().cross(V3(0.31, 0.9, 0.27)).normalize(), s2 = d.clone().cross(s1), way = d.clone().multiplyScalar(0.55 + 0.5 * k).addScaledVector(s1, Math.cos(a) * 0.8).addScaledVector(s2, Math.sin(a) * 0.8).normalize();
      const face = V3(0.5 * (r() - 0.5), 1, 0.5 * (r() - 0.5)).addScaledVector(n0, 0.5); face.addScaledVector(way, -face.dot(way)); if (face.lengthSq() < 0.02) face.copy(s1).addScaledVector(way, -s1.dot(way)); face.normalize();
      const across = way.clone().cross(face).normalize(), l = size * (0.72 + 0.5 * r()), w = l * 0.43, b = o.clone().lerp(e, k), lift = w * (0.15 + 0.5 * r()), hue = r() < 0.72 ? main : HUES[Math.floor(r() * HUES.length)], c = tone.map((v, q) => v * hue[q] * (0.8 + 0.4 * r())), n = face.clone().multiplyScalar(0.75).addScaledVector(n0, 0.6).normalize(), nl = n.clone().addScaledVector(across, 0.35).normalize(), nr = n.clone().addScaledVector(across, -0.35).normalize();
      const q = (f: number, g: number, h: number, m: THREE.Vector3) => put(b.clone().addScaledVector(way, l * f).addScaledVector(across, w * g).addScaledVector(face, h), m, lu + g * lw, lv + (0.5 - f) * 2 * lw, c);
      if (!big) { // (there are many of the low ones: two triangles each, folded along the rib, just wide enough for a whole leaf of the `floor` picture, teeth, veins and stalk)
        const on1 = (f: number, g: number, h: number, m: THREE.Vector3, x: number, y: number) => put(b.clone().addScaledVector(way, l * f).addScaledVector(across, l * g).addScaledVector(face, h), m, (128 + x) / 512, y / 512, c);
        const foot = on1(0, 0, 0, n, 67, 127), tip = on1(1.24, 0, -0.12 * l, n, 67, 2), a1 = on1(0.386, -0.515, lift, nl, 15, 88), a2 = on1(0.386, 0.515, lift, nr, 119, 88); to.push(foot, a2, tip, foot, tip, a1); continue;
      }
      const z = q(0.04, 0, 0, n), y = q(1, 0, -0.12 * l, n);
      const l1 = q(0.34, -0.92, lift, nl), l2 = q(0.72, -0.80, lift * 0.8, nl), r2 = q(0.72, 0.80, lift * 0.8, nr), r1 = q(0.34, 0.92, lift, nr);
      to.push(z, r1, r2, z, r2, y, z, y, l2, z, l2, l1);
    }
  }
  grown();
  const runs: [number, number][] = [[0, to.length]]; if (steps) for (const [a, n] of rest) { runs.push([to.length, n]); for (let i = a; i < a + n; i++) to.push(old1(ix[i])); }
  const g = new THREE.BufferGeometry(); for (const [k, b, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(b, m));
  g.computeBoundingBox(); old.dispose(); return tiered(g, pos.length / 3 > 65535 ? Uint32Array.from(to) : Uint16Array.from(to), runs);
}
/** One of the sculpted things: 'snag', 'stump', 'shrooms' or 'moss'. */
export function wild(name: string): THREE.BufferGeometry {
  const g = groupShape(model('wild')!.groups.get(name)!);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  g.deleteAttribute('aTone');
  g.computeBoundingBox();
  return g;
}
/** Mushrooms. Near by they have round caps, a shape of their own (../art/blender/shrooms): it goes in front of the sculpted one's, which leaves that its simpler steps. */
export function mushrooms(): THREE.BufferGeometry {
  const old = wild('shrooms'), round = model('shrooms')?.groups.get('shrooms'); if (!round) return old;
  const n = round.corners, geo = new THREE.BufferGeometry(), [first, ...rest] = old.userData.runs as [number, number][], near = round.parts[0].index[0], ix = new Uint16Array(near.length + old.index!.count - first[1]);
  for (const [k, a] of Object.entries(old.attributes) as [string, THREE.BufferAttribute][]) {
    const q = k === 'color' ? null : round.attributes[k], all = new Float32Array((n + a.count) * a.itemSize).fill(1);
    for (let i = 0; i < n + a.count; i++) for (let c = 0; c < a.itemSize; c++) if (i >= n) all[i * a.itemSize + c] = a.getComponent(i - n, c); else if (q) all[i * a.itemSize + c] = q.getComponent(i, c);
    geo.setAttribute(k, new THREE.BufferAttribute(all, a.itemSize));
  }
  ix.set(near); ix.set(old.index!.array.subarray(first[1]).map((i) => i + n), near.length); geo.computeBoundingBox();
  return tiered(geo, ix, [[0, near.length], ...rest.map(([at, k]): [number, number] => [at - first[1] + near.length, k])]);
}
/** The berries of a bush: round near by; further off the eight-sided ones they were built as. They're drawn as its leaves are, so they come and go with them: each looks at one spot of a berry on the plants' picture. */
export function redBerries(): THREE.BufferGeometry {
  const old = plant('berries'), a = old.attributes.position, n = a.count, lots = n / 6, one = new THREE.SphereGeometry(0.0145, 8, 5), m = one.attributes.position.count, geo = new THREE.BufferGeometry();
  const pos = new Float32Array((n + lots * m) * 3), nor = pos.slice(), col = Float32Array.from(pos, (_, i) => [1.0, 0.34, 0.45][i % 3]), put = (to: Float32Array, i: number, q: { getX(i: number): number; getY(i: number): number; getZ(i: number): number }, k: number, x = 0, y = 0, z = 0) => to.set([q.getX(k) + x, q.getY(k) + y, q.getZ(k) + z], i * 3), ix: number[] = [];
  for (let i = 0; i < n; i++) { put(pos, i, a, i); put(nor, i, old.attributes.normal, i); }
  for (let b = 0; b < lots; b++) { // (the first corner of each is its top and the last its foot)
    const t = b * 6, x = (a.getX(t) + a.getX(t + 5)) / 2, y = (a.getY(t) + a.getY(t + 5)) / 2, z = (a.getZ(t) + a.getZ(t + 5)) / 2, at = n + b * m;
    for (let i = 0; i < m; i++) { put(pos, at + i, one.attributes.position, i, x, y, z); put(nor, at + i, one.attributes.normal, i); }
    for (const i of one.index!.array) ix.push(at + i);
  }
  const near = ix.length; for (const i of old.index!.array) ix.push(i); one.dispose();
  for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]] as const) geo.setAttribute(k, new THREE.BufferAttribute(v, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: pos.length / 3 * 2 }, (_, i) => i % 2 ? 0.6809 : 0.3352), 2)); geo.computeBoundingBox();
  return tiered(geo, Uint16Array.from(ix), [[0, near], [near, ix.length - near]]);
}
/** What's left of a felled birch: white-barked, no thicker than the tree was, and the cut on the sculpted things' picture. The spruce's stump stands in for it if it hasn't come. */
export const birchStump = (): [THREE.BufferGeometry, string][] => model('birchstump') ? [[plant('birchstump_cut', undefined, 'birchstump'), 'dead'], [plant('birchstump_bark', undefined, 'birchstump'), 'stub']] : [[wild('stump'), 'dead']];
/** Which of the eight leaves on the `floor` picture (../art/blender/floor/) lie about, by how common they are: most still gold, some brown. */
const LEAVES = [0, 0, 1, 1, 6, 6, 2, 2, 4, 3, 5, 7];
/** A shape for the `floor` or the `fireweed` picture, in two runs of triangles: near by, and for slow devices and further off. */
function twoWays(pos: number[], normal: number[], uv: number[], color: number[], near: number[], far: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  return tiered(g, Uint16Array.from([...near, ...far]), [[0, near.length], [near.length, far.length]]);
}
/**
 * A handful of fallen birch leaves, each lying by itself where it came down: thickest in the middle and thinning out to a stride from it, an inch
 * over the ground they're turned to. Near by each is folded along its rib, curled at its ends and a little askew, some on their faces; further off
 * the first `few` of them lie flat.
 */
export function fallenLeaves(n = 22, few = 11): THREE.BufferGeometry {
  const r = rand(15), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], near: number[] = [], far: number[] = [];
  for (let i = 0; i < n; i++) {
    const k = LEAVES[Math.floor(r() * LEAVES.length)], half = 0.037 + 0.017 * r(), a = r() * 6.2832, d = 0.72 * r() ** 0.7, turn = r() * 6.2832, over = r() < 0.4 ? -1 : 1, at = i * 9;
    const fold = half * (0.18 + 0.5 * r()), curl = half * (0.05 + 0.55 * r() * r()), twist = half * 0.5 * (r() - 0.5), lx = 0.34 * (r() - 0.5), lz = 0.34 * (r() - 0.5), c = 0.8 + 0.3 * r(), cs = Math.cos(turn), sn = Math.sin(turn);
    const up = (u: number, v: number) => over * (fold * Math.abs(u) + curl * v * v) + twist * u * v + half * (lx * u + lz * v);
    let low = 1; for (let j = -1; j < 2; j++) for (let q = -1; q < 2; q++) low = Math.min(low, up(q, j));
    for (let j = -1; j < 2; j++) for (let q = -1; q < 2; q++) {
      // Each a hair higher than the last, so that where two overlap one is on top.
      const x = q * half, z = j * half; pos.push(d * Math.cos(a) + x * cs - z * sn, 0.027 + 0.0011 * i + up(q, j) - low, d * Math.sin(a) + x * sn + z * cs);
      // The slope of it there, eased, so the light finds the fold without a leaf going black.
      const gx = (over * fold * q + twist * j) / half + lx, gz = (over * 2 * curl * j + twist * q) / half + lz, nx = -(gx * cs - gz * sn) * 0.6, nz = -(gx * sn + gz * cs) * 0.6, l = Math.hypot(nx, 1, nz);
      nor.push(nx / l, 1 / l, nz / l); uv.push((k % 4 + 0.5 + q * 0.5 * over) / 4, (Math.floor(k / 4) + 0.5 + j * 0.5) / 4); col.push(c, c, c);
    }
    for (const [p, q] of [[0, 1], [1, 2], [3, 4], [4, 5]]) near.push(at + p, at + p + 3, at + q, at + q, at + p + 3, at + q + 3);
    if (i < few) far.push(at, at + 6, at + 2, at + 2, at + 6, at + 8);
  }
  return twoWays(pos, nor, uv, col, near, far);
}
/** A patch of lingonberry: sprigs standing every which way, thick in the middle and thinning out, each a card that leans over more toward its tip; further off, a third of them. */
export function lingonberry(n = 48): THREE.BufferGeometry {
  const r = rand(22), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], near: number[] = [], far: number[] = [];
  for (let i = 0; i < n; i++) {
    // Which of the four sprigs (the first and last carry berries), how far out, how high, which way it faces and which way it leans.
    const k = [0, 1, 2, 1, 3, 2][i % 6], a = i * 2.4 + r(), d = 0.31 * Math.sqrt((i + 0.3) / n) * (0.75 + 0.5 * r()), high = (0.15 + 0.075 * r()) * (1 - 0.35 * d / 0.35), half = high * 0.25, turn = r() * 6.2832, at = i * 6;
    const out = 0.25 + 0.5 * r(), way = a + (r() - 0.5) * 1.6, lx = Math.cos(way) * out, lz = Math.sin(way) * out, bend = 0.25 + 0.4 * r(), c = 0.52 + 0.26 * r(), flip = r() < 0.5 ? -1 : 1;
    const nx = Math.cos(a) * 0.35 + lx * 0.3, nz = Math.sin(a) * 0.35 + lz * 0.3, l = Math.hypot(nx, 1, nz);
    for (let j = 0; j < 3; j++) for (const q of [-1, 1]) {
      const v = j / 2, go = high * v * (0.6 + bend * v), e = c * (0.55 + 0.45 * Math.min(1, v * 1.6)); // dark down among the stalks
      pos.push(d * Math.cos(a) + lx * go + q * half * Math.cos(turn), high * v * (1 - 0.22 * bend * v) + 0.008, d * Math.sin(a) + lz * go + q * half * Math.sin(turn));
      nor.push(nx / l, 1 / l, nz / l); uv.push((k + 0.5 + q * 0.5 * flip) / 4, 1 - v / 2); col.push(e * 0.72, e, e * 0.72);
    }
    for (const p of [0, 2]) near.push(at + p, at + p + 1, at + p + 2, at + p + 1, at + p + 3, at + p + 2);
    if (i % 3 === 0) far.push(at, at + 1, at + 4, at + 1, at + 5, at + 4);
  }
  return twoWays(pos, nor, uv, col, near, far);
}

/** Squares on the `heath` picture (../art/blender/heath.py), four across and two down: what's low and close, from above and from the side, and a fern's frond. */
export const LOW = { lichen: 0, lichenSide: 1, red: 2, redSide: 3, moss: 4, crowSide: 5, crow: 6, frond: 7 } as const;
/**
 * Something that grows as a low cushion or mat: its picture from above laid over `heads` round heads of it grown together, with dark creases between and an edge that runs out and in; and its picture from the side on `sides` cards round
 * the rim and through the middle, so it ends in itself and not in a line. A metre across and `high` tall. `side`: which square shows it from the side, and how much of that square's height it fills. Those lean well over, every way, for it's a plant that lies down. Further off, a plain dome and nine cards.
 * `shells`: how many more times the near dome is laid over itself, each a little higher, for the shader to cut down to the shoots that reach that far (`MOSSY`).
 */
export function cushion(top: number, side: readonly [number, number], high: number, heads: number, sides = 9, tall = 1.5, shells = 0): THREE.BufferGeometry {
  const r = rand(61 + top), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], lift: number[] = [], near: number[] = [], far: number[] = [], lump = [r() * 6.28, r() * 6.28, r() * 6.28];
  const grown = Array.from({ length: heads }, (_, i) => { const a = i * 2.4 + r() * 0.8, d = 0.40 * Math.sqrt((i + 0.2) / heads); return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: (0.62 + 0.3 * r()) / Math.sqrt(heads), h: (1 - 1.1 * d) * (0.75 + 0.35 * r()) }; });
  const edge = (a: number) => 0.80 + 0.11 * Math.sin(2 * a + lump[0]) + 0.10 * Math.sin(3 * a + lump[1]) + 0.07 * Math.sin(5 * a + lump[2]);
  const head = (x: number, z: number) => { let h = 0; for (const g of grown) h = Math.max(h, g.h * Math.sqrt(Math.max(0, 1 - ((x - g.x) ** 2 + (z - g.z) ** 2) / (g.r * g.r)))); return h; };
  const up = (x: number, z: number) => { const h = head(x, z), d = Math.hypot(x, z) * 2 / edge(Math.atan2(z, x)); return high * (0.68 * h + 0.32) * (1 - ease(0.30, 1, d)) ** 0.8; }; // (it runs out flat, and its last shoots lie a little over the ground: under it they'd be cut off in a line)
  const dome = (to: number[], rings: readonly number[], n: number, plain: boolean, over = 0) => {
    const at = pos.length / 3, put = (a: number, d: number) => {
      const o = edge(a) * d / 2, x = Math.cos(a) * o, z = Math.sin(a) * o, e = plain ? 0.12 : 0.022, h = up(x, z), nx = (up(x - e, z) - up(x + e, z)) / (2 * e) * 0.8, nz = (up(x, z - e) - up(x, z + e)) / (2 * e) * 0.8, l = Math.hypot(nx, 1, nz), k = plain ? 0.92 - 0.2 * d * d : 0.56 + 0.58 * Math.min(1, h / (high * 0.85));
      pos.push(x, h + 0.035, z); lift[pos.length / 3 - 1] = plain ? -1 : over; nor.push(nx / l, 1 / l, nz / l); uv.push((top % 4 + 0.5 + Math.cos(a) * d * 0.495) / 4, (Math.floor(top / 4) + 0.5 + Math.sin(a) * d * 0.495) / 2); col.push(k, k, k);
    };
    put(0, 0); rings.forEach((d, q) => { for (let i = 0; i < n; i++) put((i + (q % 2) / 2) / n * 6.2832, d); });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; to.push(at, at + 1 + j, at + 1 + i); for (let k = 1; k < rings.length; k++) { const a = at + 1 + (k - 1) * n, b = a + n; if (k % 2) to.push(a + i, a + j, b + i, a + j, b + j, b + i); else to.push(a + i, a + j, b + j, a + i, b + j, b + i); } }
  };
  const card = (to: number[], a: number, d: number, turn: number, h: number) => {
    const at = pos.length / 3, half = h / side[1] * 0.5 * 0.36, mid = (r() - 0.5) * 0.6, down = 0.55 + 0.75 * r(), rise = h * Math.cos(down), lean = h * Math.sin(down) * (d > 0.2 || r() < 0.5 ? 1 : -1), sway = h * (r() - 0.5) * 0.9, c = 0.8 + 0.3 * r(), foot = Math.max(0, up(Math.cos(a) * d, Math.sin(a) * d) - h * (sides > 30 ? 0.15 : 0.3)) - 0.01, flip = r() < 0.5 ? -1 : 1;
    for (const v of [0, 1]) for (const q of [-1, 1]) {
      pos.push(Math.cos(a) * (d + lean * v) + Math.cos(turn) * (q * half + sway * v), foot + rise * v, Math.sin(a) * (d + lean * v) + Math.sin(turn) * (q * half + sway * v));
      const nx = Math.cos(a) * d * 0.8, nz = Math.sin(a) * d * 0.8, l = Math.hypot(nx, 1, nz); nor.push(nx / l, 1 / l, nz / l);
      uv.push((side[0] % 4 + 0.5 + mid + q * 0.18 * flip) / 4, (Math.floor(side[0] / 4) + 0.985 - v * side[1]) / 2); const k = c * (v ? 1 : 0.62); col.push(k, k, k);
    }
    to.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  };
  for (let i = 0; i <= shells; i++) dome(near, heads > 6 ? [0.2, 0.38, 0.56, 0.72, 0.87, 1] : [0.35, 0.7, 1], heads > 6 ? 15 : 11, false, i && i / shells);
  for (let i = 0; i < sides; i++) { const a = i * 2.4 + r() * 0.5, d = 0.45 * edge(a) * Math.sqrt((i + 0.6) / sides); card(near, a, d, a + 1.5708 + (r() - 0.5) * 2.6, high * tall * (0.5 + 0.7 * r())); }
  dome(far, [0.6, 1], 7, true); for (let i = 0; i < 9 && sides; i++) card(far, i * 2.4, 0.16 + 0.03 * i, i * 2.4 + 1.5708 + (r() - 0.5) * 1.6, high * tall);
  const g = twoWays(pos, nor, uv, col, near, far); g.setAttribute('aLift', new THREE.Float32BufferAttribute(Float32Array.from({ length: pos.length / 3 }, (_, i) => lift[i] ?? 0), 1));
  return g;
}
/** A fern: fronds in a ring that go up like the sides of a vase and arch over, each folded a little along its rib, the oldest already lying low round it. A metre and a half across; further off, fewer and plainer.
 * `fine`: for the few you stand among: each frond's side shoots are strips of their own (the picture has two of them, large, beside the frond), turned a little this way and that and hanging at their tips.
 */
export function ferns(n = 13, few = 7, fine = false): THREE.BufferGeometry {
  const r = rand(71), own = rand(72), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], near: number[] = [], far: number[] = [], U0 = LOW.frond % 4, V0 = Math.floor(LOW.frond / 4);
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), put = (p: THREE.Vector3, m: THREE.Vector3, u: number, v: number, k: number, old: number) => { const l = m.length(); pos.push(p.x, Math.max(0.012, p.y), p.z); nor.push(m.x / l, m.y / l, m.z / l); uv.push((U0 + u) / 4, (V0 + 0.995 - v) / 2); col.push(k, k * (1 - 0.2 * old), k * (1 - 0.1 * old)); return pos.length / 3 - 1; };
  /** A frond shoot by shoot, along the same line as the one that's a single strip. */
  const shoots = (to: number[], a: number, long: number, up: number, over: number, side: number, tone: number, old: number) => {
    const c = Math.cos(a), s = Math.sin(a), N = 44, line: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = []; let x = 0.03, y = -0.02, tilt = up, lay = 0;
    for (let j = 0; j <= N; j++) { const v = j / N; line.push([V3(c * x - s * lay, y, s * x + c * lay), V3(Math.cos(tilt) * c, Math.sin(tilt), Math.cos(tilt) * s), V3(-Math.sin(tilt) * c, Math.cos(tilt), -Math.sin(tilt) * s)]); x += Math.cos(tilt) * long / N; y += Math.sin(tilt) * long / N; lay += side * long / N * v; tilt -= 0.84 * over / N * (0.5 + v); }
    const across = V3(-s, 0, c), face = V3(Math.cos(a) * 0.25, 0.97, Math.sin(a) * 0.25);
    for (let j = 0; j < 4; j++) { const [p, , n] = line[j * 11], [q] = line[j * 11 + 11], w = 0.0042 * (1 - j * 0.24), w2 = 0.0042 * (1 - (j + 1) * 0.24), k = tone * (0.45 + 0.1 * j), i = put(p.clone().addScaledVector(across, -w), n, 0.5, 0.06, k, old); put(p.clone().addScaledVector(across, w), n, 0.5, 0.06, k, old); put(q.clone().addScaledVector(across, -w2), n, 0.5, 0.06, k, old); put(q.clone().addScaledVector(across, w2), n, 0.5, 0.06, k, old); to.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    for (let j = 0; j < 20; j++) for (const e of [-1, 1]) {
      const t = 0.155 + 0.80 * (j + 0.25 * (e + 1)) / 20, [p, d, n] = line[Math.round(t * N)], l = long * 0.25 * Math.min(1, Math.max(0.04, (1.02 - t) / 0.72)) ** 0.8 * Math.min(1, (t + 0.10) / 0.35) ** 0.6 * (0.88 + 0.2 * own()), half = l * 0.118 * (1 + 0.25 * t), worn = own() < 0.16 + 0.5 * old, mid = worn ? 0.885 : 0.115, flip = own() < 0.5 ? -1 : 1;
      const way = across.clone().multiplyScalar(e).addScaledVector(d, 0.34 + 0.45 * t).addScaledVector(n, 0.16 + 0.3 * (own() - 0.5)).normalize(), flat = way.clone().cross(n).normalize(), turn = (own() - 0.5) * 0.9 + (worn ? (own() - 0.5) * 1.2 : 0), wide = flat.clone().multiplyScalar(Math.cos(turn)).addScaledVector(n, Math.sin(turn)), sag = l * (0.16 + 0.22 * own() + (worn ? 0.3 * own() : 0)), m = face.clone().multiplyScalar(0.7).addScaledVector(n, 0.5).addScaledVector(way, 0.25), k = tone * (0.78 + 0.4 * own()) * (0.62 + 0.38 * Math.min(1, t * 2));
      const i = pos.length / 3; for (const f of [0, 0.5, 1]) { const o = p.clone().addScaledVector(way, l * f); o.y -= sag * f * f; for (const q of [-1, 1]) put(o.clone().addScaledVector(wide, half * q), m, mid + 0.112 * q * flip, 0.02 + 0.965 * f, k * (0.8 + 0.2 * f), old); }
      for (const q of [0, 2]) to.push(i + q, i + q + 1, i + q + 2, i + q + 1, i + q + 3, i + q + 2);
    }
  };
  const frond = (to: number[], a: number, long: number, up: number, over: number, rows: number, tone: number, old: number) => {
    const at = pos.length / 3, c = Math.cos(a), s = Math.sin(a), side = (r() - 0.5) * 0.5; if (fine && to === near) return shoots(to, a, long, up, over, side, tone, old); let x = 0.03, y = -0.02, tilt = up, lay = 0;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, half = long * 0.235, cx = c * x - s * lay, cz = s * x + c * lay, nx = -Math.sin(tilt) * c, ny = Math.cos(tilt), nz = -Math.sin(tilt) * s;
      for (const q of [-1, 0, 1]) {
        const lift = Math.abs(q) * half * 0.22; pos.push(cx - s * q * half * 0.97 + nx * lift, Math.max(0.015 + 0.01 * v, y + ny * lift), cz + c * q * half * 0.97 + nz * lift);
        const mx = nx * 0.6 + s * q * 0.35, my = Math.abs(ny) * 0.6 + 0.7, mz = nz * 0.6 - c * q * 0.35, l = Math.hypot(mx, my, mz); nor.push(mx / l, my / l, mz / l);
        uv.push((LOW.frond % 4 + 0.5 + q * 0.235) / 4, (Math.floor(LOW.frond / 4) + 0.99 - v * 0.985) / 2); const k = tone * (0.5 + 0.5 * Math.min(1, v * 2)); col.push(k, k * (1 - 0.2 * old), k * (1 - 0.1 * old));
      }
      const step = long / rows; x += Math.cos(tilt) * step; y += Math.sin(tilt) * step; lay += side * step * v; tilt -= over / rows * (0.5 + v);
    }
    for (let j = 0; j < rows; j++) for (const q of [0, 1]) { const a0 = at + j * 3 + q; to.push(a0, a0 + 1, a0 + 3, a0 + 1, a0 + 4, a0 + 3); }
  };
  const ring = (to: number[], m: number, rows: number) => { for (let i = 0; i < m; i++) { const old = i % 4 === 3, a = i / m * 6.2832 + (r() - 0.5) * 0.45; frond(to, a, (old ? 0.6 : 0.68) + 0.34 * r(), old ? 0.5 : 1.08 + 0.3 * r(), old ? 0.8 : 1.35 + 0.9 * r(), rows, old ? 0.62 : 0.86 + 0.3 * r(), old ? 1 : r() * 0.5); } };
  ring(near, n, 6); ring(far, few, 3); return twoWays(pos, nor, uv, col, near, far);
}

/**
 * A whole patch of something low (`squares` of the plants' picture, in turn), for open ground too far off to make out one tuft from the next: `n` flat cards over `wide` metres, each about `high` tall. It takes the place of the single
 * tufts and bushes where those leave off, so a meadow goes on being one. `lean`: how far over to any side its cards may hang (brush is twigs every way, not one round bush).
 */
export function drift(squares: readonly number[], n: number, wide: number, high: number, full = 1, lean = 0.3): THREE.BufferGeometry {
  const r = rand(51 + squares[0] * 7 + n), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), d = wide / 2 * Math.sqrt((i + 0.3) / n), h = high * (0.7 + 0.6 * r()), half = h * (0.5 + 0.12 * r()) / full, turn = i * 1.05 + r() * 0.7, k = squares[i % squares.length], flip = r() < 0.5 ? -1 : 1, lx = (r() - (lean > 0.5 ? 0.5 : 0.3)) * lean * h, lz = (r() - 0.5) * lean * h, c = 0.82 + 0.34 * r();
    for (const v of [0, 1]) for (const q of [-1, 1]) {
      pos.push(Math.cos(a) * d + q * half * Math.cos(turn) + lx * v, h * v - 0.03, Math.sin(a) * d + q * half * Math.sin(turn) + lz * v);
      nor.push(0, 1, 0); uv.push((k % 4 + 0.5 + q * 0.48 * flip) / 4, (Math.floor(k / 4) + 0.985 - v * 0.96 * full) / 4); col.push(...Array(3).fill(c * (v ? 1 : 0.6)));
    }
    ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  }
  const g = new THREE.BufferGeometry(); for (const [name, a, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, m));
  g.setIndex(ix); return g;
}

/**
 * The low grass between the clumps: blades a hand high, standing by themselves. `n` cards over a stride and a half, each wearing only the upper part of a tuft's picture, where its blades part,
 * and hanging over to a side of its own.
 */
export function sward(n: number): THREE.BufferGeometry {
  const r = rand(77), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], KINDS = [[SQUARE.fescue, 0.30, 0.62], [SQUARE.sedge, 0.42, 0.90], [SQUARE.grass, 0.40, 0.88]];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), d = 0.75 * Math.sqrt((i + 0.4) / n), h = 0.23 + 0.17 * r(), half = h * (0.8 + 0.4 * r()), turn = r() * 3.14, [k, low, high] = KINDS[i % 3], flip = r() < 0.5 ? -1 : 1, over = (r() - 0.5) * 1.3 * h, c = 0.8 + 0.4 * r();
    for (const v of [0, 1]) for (const q of [-1, 1]) {
      pos.push(Math.cos(a) * d + q * half * Math.cos(turn) - Math.sin(turn) * over * v, h * v - 0.015, Math.sin(a) * d + q * half * Math.sin(turn) + Math.cos(turn) * over * v);
      nor.push(0, 1, 0); uv.push((k % 4 + 0.5 + q * 0.44 * flip) / 4, (Math.floor(k / 4) + 0.985 - mix(low, high, v)) / 4); col.push(...Array(3).fill(c * (v ? 1.1 : 0.8)));
    }
    ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  }
  const g = new THREE.BufferGeometry(); for (const [name, b, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(b, m));
  g.setIndex(ix); return g;
}

/** A bush as its picture is taken: the same one, its far side and its foot in the shade of the rest, or from far off it's a ball of one colour. */
export function posed(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.clone(), p = g.attributes.position = geo.attributes.position.clone(), was = g.attributes.color, c = new Float32Array(p.count * 3); g.computeBoundingBox(); const b = g.boundingBox!;
  for (let i = 0; i < p.count; i++) { const k = (0.6 + 0.8 * ((p.getZ(i) - b.min.z) / (b.max.z - b.min.z)) ** 1.5) * (0.68 + 0.5 * (p.getY(i) - b.min.y) / (b.max.y - b.min.y)); c[i * 3] = was.getX(i) * k; c[i * 3 + 1] = was.getY(i) * k; c[i * 3 + 2] = was.getZ(i) * k; }
  // (and its outline runs out in a few uneven arms, as it does against what's behind it when you stand nearer)
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), k = 0.80 + 0.16 * Math.sin(a * 2.6 + 0.4) + 0.14 * Math.sin(a * 7.7 + 2.2) + 0.09 * Math.sin(a * 19); p.setXY(i, x * k * 1.15, y * k * 0.98); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.userData = geo.userData; return g;
}

/** Fireweed gone to seed: single stalks in a loose group (the `fireweed` picture has four, side by side; ../art/blender/fireweed/), each two cards crossed that lean out and over a little; further off, the first `few` of them on flat cards. */
export function fireweed(n = 7, few = 4): THREE.BufferGeometry {
  const r = rand(24), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], near: number[] = [], far: number[] = [];
  for (let i = 0; i < n; i++) {
    // Which stalk, how far out, how high, which way it faces and which way it leans.
    const k = (i * 3 + 1) % 4, a = i * 2.4 + r(), d = 0.4 * Math.sqrt((i + 0.2) / n) * (0.7 + 0.6 * r()), high = 0.86 + 0.34 * r(), half = high / 8, turn = r() * 6.2832, way = a + (r() - 0.5) * 2, out = 0.05 + 0.16 * r(), c = 0.82 + 0.3 * r(), l = Math.hypot(0.25, 1);
    for (let x = 0; x < 2; x++) {
      const t = turn + x * 1.45, at = (i * 2 + x) * 6;
      for (let j = 0; j < 3; j++) for (const q of [-1, 1]) {
        const v = j / 2, go = high * out * v * v, e = c * (0.6 + 0.4 * Math.min(1, v * 2));
        pos.push(d * Math.cos(a) + Math.cos(way) * go + q * half * Math.cos(t), high * v - 0.02, d * Math.sin(a) + Math.sin(way) * go + q * half * Math.sin(t));
        nor.push(Math.cos(a) * 0.25 / l, 1 / l, Math.sin(a) * 0.25 / l); uv.push((k + 0.5 + q * 0.5) / 4, 1 - v); col.push(e, e, e);
      }
      for (const p of [0, 2]) near.push(at + p, at + p + 1, at + p + 2, at + p + 1, at + p + 3, at + p + 2);
      if (i < few) far.push(at, at + 1, at + 4, at + 1, at + 5, at + 4);
    }
  }
  return twoWays(pos, nor, uv, col, near, far);
}

/** Snow caught in twigs, stalks and leaves: more on what faces the sky, in clumps. */
const DUSTED = (most: number) => `if (uSnow > 0.25 || uRime > 0.0) {
  float clump = smoothstep(0.3, 0.7, vnoise(vWP.xz * 5.0 + vWP.y * 6.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.05), max(smoothstep(0.3, 0.8, uSnow) * (0.25 + 0.75 * clump) * ${most.toFixed(2)} * (1.0 - 0.75 * uShed), uRime * 0.6));
}`;
/** The same on twigs and leaves with room between them: crumbs and clumps of it on what's level, and the rest as dark as it was. A little white over all of them made grey paper of them. `more`: how much readier it is to lie. */
const CRUMBS = (more: string) => `float crumbed = 0.0;
if (uSnow > 0.15 || uRime > 0.0) {
  float level = abs(normalize(cross(dFdx(vWP), dFdy(vWP))).y), off = distance(vWP, uEye), crumb = vnoise(vec2(vWP.x * 23.0 + vWP.y * 13.0, vWP.z * 21.0 - vWP.y * 17.0)), fine = off < 8.0 ? vnoise(vec2(vWP.z * 61.0 + vWP.y * 30.0, vWP.x * 57.0)) : 0.5, soft = 0.03 + 0.008 * min(off, 20.0);
  crumbed = smoothstep(-soft, soft, 0.34 * level + 0.36 * vnoise(vWP.xz * 5.0 + vWP.y * 6.0) + 0.24 * crumb + 0.14 * fine + 0.16 * (${more}) - 1.15 + 0.53 * smoothstep(0.15, 0.7, uSnow)) * (1.0 - 0.75 * uShed);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.94) * (0.86 + 0.2 * crumb), max(crumbed, uRime * 0.6 * smoothstep(0.3, 0.8, 0.5 * crumb + 0.3 * fine + 0.6 * min(1.0, dot(diffuseColor.rgb, vec3(1.3))))));
}`;
/** What lies flat on the ground is under the first snow as soon as the ground is: whole patches of it, with leaves and tips still showing through between. */
const COVERED = `if (uSnow > 0.1 || uRime > 0.0) {
  float n = vnoise(vWP.xz * 7.0) * 0.5 + vnoise(vWP.xz * 29.0) * 0.5, c = smoothstep(n - 0.1, n + 0.1, 1.3 * smoothstep(0.12, 0.34, uSnow) - 0.1);
  float soft = clamp(fwidth(stands) * 1.2, 0.06, 0.45);   // (no harder an edge than a pixel can hold, or it glitters as you walk)
  if (stands > 0.0) c *= 1.0 - smoothstep(0.56 - soft, 0.56 + soft, 0.35 * stands + 0.36 - 0.5 * smoothstep(0.22, 0.6, uSnow) + 1.2 * (n - 0.5)); // (it lies in patches, moss free between them, and only at their edges do single shoots come up through it)
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.89, 0.945) * (stands > 0.0 ? 0.55 + 0.6 * min(stands, 0.5) : 1.0), max(c, uRime * 0.45));
}`;
/**
 * Moss from where you stand over it. Its own square of the picture is a metre of it, far too coarse for that: so its shoots come from the photograph trees wear, laid over it at their own size, and the square says only where it's green and where gold.
 * And it's deep: the dome lies there again and again (`cushion`), each a few millimetres higher (`aLift`), and of each only the shoots that stand that tall are left, so you look down between them, and the rim is single shoots. (`aLift` below 0: the one dome further off, and on slow devices, which is the square as it is.)
 */
const MOSSY: Partial<Patch> = {
  vpars: 'attribute float aLift; varying float vLift; uniform vec3 uEye;', vmain: `vLift = aLift;
      #ifdef USE_INSTANCING
        if (aLift > 0.0) { float off = distance((instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, uEye); transformed += normal * 0.019 * aLift / length(instanceMatrix[1].xyz); transformed *= 1.0 - step(6.5, off); }
      #endif`,
  pars: 'varying float vLift; uniform sampler2D uMossy;',
  color: `float stands = 0.0;
if (vLift >= 0.0 && vMapUv.x < 0.25 && vMapUv.y > 0.5) {
  vec2 q = vWP.xz * 1.8, qx = dFdx(q), qy = dFdy(q);
  float far = smoothstep(5.0, 11.5, distance(vWP, uEye)), rim = 1.0 - smoothstep(0.35, 0.95, textureLod(map, vMapUv, 3.5).a);
  // The photograph is laid in patches a hand or two across, each another piece of it and turned another way, and where two meet it's the shoots that decide whose a spot is: so it never comes round again, and there's no line to see.
  vec2 k = vec2(q.x - 0.577 * q.y, 1.155 * q.y) * 2.6, k0 = floor(k), f = k - k0; f += 0.34 * (vec2(vnoise(q * 31.0), vnoise(q.yx * 29.0 + 7.0)) - 0.5); vec2 mine = k0 + (f.x + f.y < 1.0 ? (f.x < 0.333 && f.y < 0.333 ? vec2(0.0) : f.x > f.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) : (f.x > 0.667 && f.y > 0.667 ? vec2(1.0) : f.x > f.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)));
  float way = 6.2832 * fract(sin(dot(mine, vec2(12.99, 78.23))) * 437.5), cw = cos(way), sw = sin(way); mat2 to = mat2(cw, sw, -sw, cw); vec2 off = fract(sin(vec2(dot(mine, vec2(27.17, 61.3)), dot(mine, vec2(41.9, 11.7)))) * 311.7); qx = to * qx; qy = to * qy;
  // Each layer is a slab and not a sheet: you look on down through it to the next (dip: how far your eye goes sideways on its way), or from the side the shoots are slices with gaps between, which draw out sideways.
  vec3 ray = normalize(vWP - uEye); vec2 dip = vLift > 0.0 ? ray.xz * (0.0063 * 1.8 / max(0.3, -dot(ray, normalize(vWN)))) : vec2(0.0);
  vec4 shoots; float high, pale, top = -9.0, lies = vLift;
  for (int i = 0; i < 2; i++) {
    float down = float(i) / 2.0; vec4 c = textureGrad(uMossy, to * (q + dip * down) + off, qx, qy); // (how high they stand is in its alpha: paint.ts)
    c.rgb /= vec3(0.183, 0.192, 0.112); float l = dot(c.rgb, vec3(0.3, 0.6, 0.1)), h = 0.75 * c.a + 0.14 * l, over = h - (0.25 + 0.42 * (vLift - 0.333 * down) + 0.4 * rim);
    if (i == 0 || (top < 0.0 && over > top)) { shoots = c; high = h; pale = l; top = over; lies = vLift - 0.333 * down; }
    if (vLift <= 0.0) break;
  }
  diffuseColor.rgb = mix(vColor.rgb * mix(vec3(0.041, 0.050, 0.0075), vec3(0.074, 0.058, 0.0115), vnoise(vWP.xz * 3.1 + 5.0)) * shoots.rgb * (0.12 + 0.62 * min(pale, 2.2)) * (0.45 + 0.75 * shoots.a) * (0.4 + 0.6 * lies), diffuseColor.rgb, far);
  diffuseColor.a = mix(diffuseColor.a + (high - 0.5) * 1.1, diffuseColor.a, far);
  if (vLift > 0.0) diffuseColor.a = min(diffuseColor.a, 0.4 + top);   // (by its alpha and not thrown away outright: so its edge is smoothed, and it glitters less as you walk)
  stands = high * (1.0 - far);
} else if (vLift >= 0.0 && vMapUv.x > 0.5 && vMapUv.x < 0.75 && vMapUv.y < 0.5) {
  // Bearberry: the middle of its own square, where it's leaf on leaf, there and back again at twice the size it was photographed for; and of what lies higher only some of the leaves, each whole, for each is of one colour.
  vec2 q = vWP.xz * 2.1 + vec2(0.31, 0.17) * vLift * 7.0, t = abs(fract(q) - 0.5) * 2.0 - 0.5;
  float far = smoothstep(5.0, 11.5, distance(vWP, uEye)), rim = 1.0 - smoothstep(0.35, 0.95, textureLod(map, vMapUv, 3.5).a);
  vec3 leaf = textureGrad(map, vec2(0.625, 0.25) + t * vec2(0.09, 0.18), dFdx(q) * vec2(0.18, 0.36), dFdy(q) * vec2(0.18, 0.36)).rgb; float pale = dot(leaf, vec3(0.5, 0.45, 0.05)) * 9.0;
  diffuseColor.rgb = mix(vColor.rgb * leaf * (0.45 + 0.35 * vLift), diffuseColor.rgb, far);
  if (vLift > 0.0 && (vLift > 0.5 && vLift < 0.8 ? 1.9 * leaf.g / max(leaf.r, 0.01) : pale) < 0.5 + 0.5 * vLift + rim) discard; // (the middle ones are those still green or brown)
  stands = min(0.35 + 0.22 * pale, 0.75) * (1.0 - far);
}
` };
/** Grass standing out of the snow keeps its straw colour: a collar of snow at its foot, and a little caught in it. */
/** How deep a tuft of grass stands in the snow (m), for the shader and for where it's put. */
const SINKS = { bare: 0.02, snow: 0.16 };
export const grassSinks = (snow: number) => SINKS.bare + SINKS.snow * snow;
const COLLARED: Partial<Patch> = {
  haze: 'smoothstep(0.08, 0.35, uSnow)', // (against snow single blades show, far thinner than a pixel; over its own kind and the ground a tuft is a tuft)
  vpars: 'varying float vUp;', vmain: `vUp = transformed.y;
          #ifdef USE_INSTANCING
            vUp *= length(instanceMatrix[1].xyz);
          #endif`, pars: 'varying float vUp;',
  // Out of snow each blade comes at a height of its own, the outer ones further up, where the snow lies banked against them: it's cut off where it's under (`SINKS`), and level that was a ruled line.
  // In among the blades it's dim: a tuft is darkest at its foot, where least of the sky gets in, and none of it is as white as its picture's palest blades.
  color: `{
    float foot = smoothstep(-0.04, 0.34, vUp - 0.10 * vnoise(vec2(vMapUv.x * 60.0, 3.0))), pale = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    diffuseColor.rgb *= mix((0.42 + 0.58 * foot) * (1.0 - 0.34 * smoothstep(0.30, 0.75, pale)), 1.0, smoothstep(0.1, 0.5, uSnow));
  }
if (uSnow > 0.02) {
  float off = abs(fract(vMapUv.x * 4.0) - 0.5) * 2.0;
  if (vUp < ${SINKS.bare} + ${SINKS.snow} * uSnow + smoothstep(0.02, 0.45, uSnow) * ((0.05 + 0.25 * off * sqrt(off)) * vnoise(vec2(vMapUv.x * 90.0, vMapUv.y * 9.0)) + 0.09 * vnoise(vWP.xz * 11.0))) discard;
}
if (uSnow > 0.08 || uRime > 0.0) {
  float clump = vnoise(vec2((vWP.x + vWP.z) * 17.0, vWP.y * 11.0)), lies = smoothstep(0.3, 0.8, uSnow);
  // (the light off the snow all round fills it, and by then it's bleached: pale straw, no longer gold)
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * vec3(1.45, 1.36, 1.5), dot(diffuseColor.rgb, vec3(0.5, 0.45, 0.05)) * vec3(2.05, 1.72, 1.22), 0.7), smoothstep(0.15, 0.65, uSnow));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.05), max(max(0.8 * smoothstep(0.15, 0.6, uSnow) * smoothstep(0.05, 0.0, vUp - (${SINKS.bare} + ${SINKS.snow} * uSnow) - 0.07 * clump - 0.09 * smoothstep(0.02, 0.45, uSnow) * vnoise(vWP.xz * 11.0)), lies * 0.3 * smoothstep(0.7, 0.85, clump)), uRime * 0.5));
}`,
};
/** Bulrushes stand up into the weather: by the first snow they're dead and brown, and winter breaks them off one by one, each at a height of its own. Snow stays in clumps on the upper stalks and the heads, whose dark brown still shows between (#198), and lies banked round their feet. */
export const REED_SNOW: Pick<Patch, 'vpars' | 'vmain' | 'pars' | 'color'> = {
  vpars: 'varying float vUp;', vmain: 'vUp = transformed.y;', pars: 'varying float vUp;',
  color: `if (vColor.b < 0.985 * vColor.r) {
  float own = vColor.b / max(vColor.r, 0.004), y = 3.0 - vMapUv.y * 4.0;
  if (y < 0.5) diffuseColor.rgb *= vec3(1.45, 1.52, 1.95) * (0.8 + 0.4 * fract(own * 53.0)); // (the straps near by: each shoot as light as it is, straw to nearly white)
  else {
    // The heads: brown velvet, and where they've burst, down in two shells round it (see reeds() in ../art/blender/flora2.py), thick in wisps that hang and thin between.
    float shell = y < 0.64 ? 0.0 : y < 0.755 ? 1.0 : 2.0; vec2 q = vec2((vMapUv.x * 4.0 - 3.478) / 0.019, shell < 0.5 ? (y - 0.56) / 0.06 : (y - 0.565 - 0.1 * shell) / 0.08);
    vec2 w = vec2(q.x * 6.0 + q.y * 1.5 + own * 91.0, q.y * 5.0 + shell * 7.0); float wisp = 0.62 * vnoise(w) + 0.38 * vnoise(w * vec2(3.7, 2.3) + 11.0);
    diffuseColor.a = shell < 0.5 ? 1.0 : 0.5 + (wisp - (shell < 1.5 ? 0.36 : 0.54) - 0.30 * pow(abs(q.y * 2.0 - 1.0), 3.0)) * 5.0;
    diffuseColor.rgb = shell < 0.5 ? vec3(0.098, 0.046, 0.022) * (0.75 + 0.5 * wisp) : mix(vec3(0.13, 0.082, 0.048), vec3(0.36, 0.292, 0.205), smoothstep(0.34, 0.78, wisp)) * (0.62 + 0.19 * shell);
  }
}
if (uSnow > 0.1 || uRime > 0.0) {
  // (which shoot a strap is of, by its blue: see reeds() in ../art/blender/flora2.py; on the flat pictures further off, one upright strip of them or another)
  float own = vColor.b / max(vColor.r, 0.004), worn = smoothstep(0.1, 0.7, uSnow), stalk = own > 0.985 ? vnoise(vec2(vMapUv.x * 74.0, 2.0)) : 0.25 + 0.5 * fract(own * 37.0), other = own > 0.985 ? vnoise(vec2(vMapUv.x * 61.0 + 40.0, 7.0)) : 0.2 + 0.6 * fract(own * 83.0);
  if (vUp + 0.16 * vnoise(vWP.xz * 90.0 + own * 40.0) > mix(3.2 + step(own, 0.52) * 9.0, 0.40 + 1.75 * smoothstep(0.25, 0.75, stalk) + step(own, 0.52) * 9.0, worn) || other < (own > 0.985 ? 0.34 : own < 0.52 ? 0.5 : 0.26) * worn) discard;
  float clump = smoothstep(0.35, 0.65, vnoise(vec2((vWP.x + vWP.z) * 19.0, vWP.y * 8.0))), high = smoothstep(0.4, 1.5, vUp), brown = high * smoothstep(0.3, 0.14, dot(diffuseColor.rgb, vec3(0.33)));
  diffuseColor.rgb = mix(diffuseColor.rgb, (diffuseColor.rgb * 0.45 + dot(diffuseColor.rgb, vec3(0.5, 0.45, 0.05)) * vec3(0.50, 0.37, 0.24)) * (0.7 + 0.6 * other), worn);
  float lies = max(smoothstep(0.3, 0.8, uSnow) * max((0.05 + 0.45 * high) * clump, 0.7 * smoothstep(0.20, 0.06, vUp - 0.10 * stalk)), uRime * (0.25 + 0.35 * high) * (0.4 + 0.6 * clump));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.91), lies * (1.0 - 0.85 * brown * (1.0 - 0.75 * clump)));
}`,
};
/** What they're drawn with. `spray` is for things you see over and through (birches, bushes), so it clears a wide way to you; `under` for what grows round your feet. */
/** Wood long dead and bare: silver, with fine grain and drying cracks running up it that its picture is too small to hold. */
const WEATHERED: Partial<Patch> = { color: `if (uSheen > 0.5 && distance(vWP, uEye) < 22.0) {
  float round_ = atan(vWN.x, vWN.z) * 1.9, grain = vnoise(vec2(round_ * 31.0, vWP.y * 2.6)) * 0.6 + vnoise(vec2(round_ * 74.0 + 9.0, vWP.y * 5.0)) * 0.4, split = smoothstep(0.70, 0.86, vnoise(vec2(round_ * 15.0 + 3.0, vWP.y * 0.9)));
  diffuseColor.rgb *= (0.70 + 0.56 * grain) * (1.0 - 0.55 * split * (1.0 - smoothstep(0.3, 0.7, uSnow) * smoothstep(0.3, 0.7, normalize(vWN).y)));
}` };
/** Which squares of the picture are bare twigs (1), and which have lost most of their leaves (a half). Snow slides off those, and they stay brown against it. */
const BARE = '(vMapUv.y < 0.25 ? (vMapUv.x > 0.75 ? 1.0 : vMapUv.x > 0.5 ? 0.5 : 0.0) : vMapUv.y > 0.5 && vMapUv.y < 0.75 ? (vMapUv.x > 0.75 || vMapUv.x < 0.25 ? 0.0 : vMapUv.x > 0.5 ? 1.0 : 0.5) : 0.0)';
/** Birches don't turn together: one stand is still half green while the next has gone to amber, and a crown isn't one colour through. */
const TURNING: Partial<Patch> = { color: `{
  float turned = vnoise(vWP.xz * 0.16 + 7.0) * 0.75 + (uSheen > 0.5 ? vnoise(vWP.xz * 0.9 + vWP.y * 0.7) : 0.5) * 0.25;
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.62, 0.86, 0.95), vec3(1.06, 0.98, 0.72), smoothstep(0.25, 0.75, turned)), smoothstep(1.6, 2.6, diffuseColor.r / (diffuseColor.b + 0.01)) * step(${BARE}, 0.75)); // (leaves, not bare twigs)
}
// Leaves flash as they turn over: they're paler underneath.
diffuseColor.rgb *= 1.0 + 0.3 * gTurn;
${CRUMBS(`0.3 - 2.6 * ${BARE}`)}` };
/** Grass and sedge, herbs and low brush, and bulrushes. */
export const GRASS: Sway = { as: 'low', lean: 0.62 }, HERBS: Sway = { as: 'low', lean: 0.32 }, REEDS: Sway = { as: 'low', lean: 0.26, gives: 0.7 };
const leaf = (p: { key: string; sway?: Sway; through: number; wide?: boolean; cut?: boolean; fade?: [number, number]; near?: [number, number]; snow: number; relief?: boolean; map?: Picture; more?: Partial<Patch> }) => patch(
  new THREE.MeshLambertMaterial({ vertexColors: true, map: picture(p.map ?? 'flora'), ...(p.relief ? relief('flora_n') : {}), alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true }),
  { key: `flora-${p.key}`, sway: p.sway, soft: true, wide: p.wide, cut: p.cut, through: p.through, fade: p.fade, near: p.near, color: DUSTED(p.snow), ...p.more });
/** How high the ground is at a place in metres, on the same two triangles to a square that it's drawn with (`uGround`: scans.ts). */
export const LAY = `float lay(vec2 p) { ivec2 q = ivec2(floor(p)); vec2 b = p - vec2(q); bool far = b.x + b.y > 1.0; if (far) b = 1.0 - b.yx; float g = texelFetch(uGround, far ? q + 1 : q, 0).r; return g + (texelFetch(uGround, q + ivec2(1, 0), 0).r - g) * b.x + (texelFetch(uGround, q + ivec2(0, 1), 0).r - g) * b.y; }`;
/**
 * Snow lies up against the foot of what stands in it, in tongues, higher where its face is hollow (`high`: how far that stands out there, 0 to 1), up to `most` metres. It needs `vLow`, metres over the ground, and a `gFoot`.
 * It's lit as the ground is (LIT, once `normal` is known), or a white rim showed there, checkered by the finest noise and with a dark line under it.
 */
export const LAPS = (high: string, most = 0.2) => `vec2 up = vec2(vWP.x - vWP.z, vWP.x + vWP.z) * 0.7; float tongue = vnoise(up * 7.0 + 3.0) * 0.6 + vnoise(up * 19.0 + 11.0) * 0.4;
    gFoot = smoothstep(0.035, -0.02, vLow - 0.01 - ${most.toFixed(2)} * tongue * tongue + (${high} - 0.5) * 0.14) * smoothstep(0.3, 0.75, uSnow); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.76, 0.84), gFoot);`;
export const LIT = 'normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.85 * gFoot));';
/** A tuft's foot, and the dead blades round it (`skirted`), lie as the ground lies there, and not level over a slope. Where the ground is cut finer than its one-metre squares (a creek's banks) they stay as they stand. */
const RESTS: Partial<Patch> = { ...COLLARED, uniforms: { uGround: GROUND }, vpars: `${COLLARED.vpars} attribute float aSkirt; varying float vSkirt; uniform highp sampler2D uGround; ${LAY}`, pars: `${COLLARED.pars} varying float vSkirt;`, vmain: `vSkirt = aSkirt; ${COLLARED.vmain}
      #ifdef USE_INSTANCING
        { vec3 stands = instanceMatrix[3].xyz; float tall = length(instanceMatrix[1].xyz), was = lay(stands.xz), low = max(aSkirt, 1.0 - smoothstep(0.0, 0.45, transformed.y));
          if (low > 0.0 && abs(stands.y - was) < 0.3) transformed.y += low * clamp(lay((instanceMatrix * vec4(transformed, 1.0)).xz) - was, -0.3, 0.3) / tall;
          transformed.y += aSkirt * clamp(was - stands.y + 0.012, 0.0, 0.3) / tall;
          transformed = mix(transformed, vec3(0.0), aSkirt * max(smoothstep(0.03, 0.12, uSnow), smoothstep(13.0, 17.0, distance(stands.xz, uMe.xz)))); wpp = instanceMatrix * vec4(transformed, 1.0); }
      #endif`, color: COLLARED.color!.replace('float foot =', 'float foot = vSkirt > 0.5 ? 0.8 :') };
/** Between which distances (m) the patches on open ground (`drift`) shrink to nothing: by how much the device can do (plants.ts). */
export const REACH = { value: new THREE.Vector4(46, 60, 19, 27) };
/** And where the brush beyond them comes up, as they go (plants.ts `makeBeyond`). */
export const AFTER = { value: new THREE.Vector4(1e5, 2e5, 46, 60) };
/** Patches of growth seen from some way off (`drift`), between these distances. One shader, told how far. */
const drifts = (uReach: { value: THREE.Vector4 }) => leaf({ key: 'drift', sway: GRASS, through: 0.9, snow: 0.7, more: { ...COLLARED, uniforms: { uReach }, vpars: `${COLLARED.vpars} uniform vec4 uReach;`, vmain: `${COLLARED.vmain}
      #ifdef USE_INSTANCING
        { float off = distance(instanceMatrix[3].xz, uMe.xz); transformed *= smoothstep(uReach.z, uReach.w, off) * (1.0 - smoothstep(uReach.x, uReach.y, off)); }
      #endif` } });
const UNDER = { key: 'under', sway: HERBS, through: 0.8, fade: [20, 29] as [number, number], near: [1.3, 2.6] as [number, number], snow: 0.4 };
/**
 * Snow lies in crumbs on them (`CRUMBS`). And a fern doesn't stand through the winter (`uLimp`): the first real snow presses its fronds flat, and lies on them.
 */
const CRUMBED = (limp: number, twigs = 0, dies = 0): Partial<Patch> => ({
  haze: `uTwigs * step(0.75, ${BARE})`, uniforms: { uLimp: { value: limp }, uTwigs: { value: twigs }, uDies: { value: dies } }, // (`twigs`: bare ones on this picture are thinner than a dot a few steps off, so they're drawn by how much of it they cover)
  vpars: 'uniform float uLimp;', vmain: `if (uLimp > 0.0) {
      transformed.y *= 1.0 - uLimp * (0.62 * smoothstep(0.15, 0.4, uSnow) + 0.26 * smoothstep(0.4, 0.8, uSnow));
      #ifdef USE_INSTANCING
        wpp = instanceMatrix * vec4(transformed, 1.0);
      #endif
    }`, pars: 'uniform float uLimp, uTwigs, uDies;', color: `if (uDies < 0.0) { // (low brush and lingon: what's wood of it is brown, whatever its leaves have turned; and under snow those dull)
  if (distance(vMapUv, vec2(${(191 / 512).toFixed(5)}, ${(202 / 512).toFixed(5)})) < 0.001) diffuseColor.rgb = vec3(0.105, 0.062, 0.040);
  else diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.36)) * vec3(1.45, 0.85, 0.50), -uDies * smoothstep(0.04, 0.4, uSnow));
}
if (uDies > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.36)) * vec3(1.35, 1.0, 0.70), uDies * smoothstep(0.25, 0.6, uSnow)); // (the first frosts and snow take what green and red it had: a dead brown stalk stands through the winter)
${CRUMBS('uLimp')}
if (uLimp > 0.0) diffuseColor.a *= 1.0 - uLimp * crumbed;   // (what lies over it is the ground's own snow: not a white frond)` });
/** What lies on the ground, or close to it. */
const LYING = { key: 'lying', through: 0, fade: [20, 29] as [number, number], snow: 1, more: { color: `${DUSTED(1)} diffuseColor.rgb *= 1.0 - 0.4 * uRained;` } }; // (rain darkens them as it does the ground they lie on)
/** Dead grass and bracken raked up over a debris hut (./camp.ts): the same picture, lying still; or its loose leaves, on theirs. */
export const rakedMat = (map: Picture = 'flora') => leaf({ key: 'raked', map, through: 0.35, cut: true, snow: 0, more: { color: `if (uSnow > 0.25 || uRime > 0.0) { // (a little snow holds on what lies nearly level, in crumbs: the rest of it is lumps with a shape of their own, camp.ts; frost whitens the edges and the heads of it, and never a whole armful alike)
  vec3 lies = abs(vWN); lies *= lies; lies /= lies.x + lies.y + lies.z; // (crumbs as seen square on, from the side it faces: on two slanting sums of where it is, they drew out into streaks down a wall)
  float clump = vnoise(vWP.xz * 5.0 + vWP.y * 6.0), crumb = dot(vec3(vnoise(vWP.zy * 39.0), vnoise(vWP.xz * 37.0), vnoise(vWP.xy * 41.0)), lies), l = dot(diffuseColor.rgb, vec3(1.3));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.96, 1.02), max((0.5 + 0.4 * smoothstep(0.75, 1.0, uSnow)) * smoothstep(0.3, 0.8, uSnow) * (1.0 - 0.75 * uShed) * smoothstep(0.74 - 0.18 * smoothstep(0.75, 1.0, uSnow), 1.0, 0.6 * normalize(vWN).y + 0.32 * clump + 0.26 * crumb + 0.12 * min(l, 1.0)), uRime * 0.55 * smoothstep(0.35, 0.95, 0.5 * crumb + 0.3 * clump + 0.5 * min(l, 1.0))));
}` } });
/** Grass growing on a cabin's turf roof (./camp.ts): the meadow's own, bending from where it stands up there (its two rows of the picture have their feet at 0.5 and at 1). */
export const roofGrass = () => leaf({ key: 'roof', through: 0.9, cut: true, sway: { ...GRASS, gives: 0, high: '((uv.y > 0.55 ? 1.0 : 0.5) - uv.y) * 1.5' }, snow: 0.7 });
/** `moss`: the photograph of it (photos.ts). */
export function floraMats(moss: THREE.Texture | null = null): Record<'spray' | 'reed' | 'under' | 'lingon' | 'fireweed' | 'frond' | 'low' | 'turf' | 'drift' | 'brush' | 'lying' | 'wild' | 'dead' | 'loose', THREE.Material> {
  const solid = (key: string, fade?: [number, number], more?: Partial<Patch>) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('wild'), ...relief('wild_n') }), { key, snow: true, cut: !fade, fade, shine: { wet: 0.85 }, ...more });
  return {
    spray: leaf({ key: 'spray', sway: BIRCH, through: 1.1, wide: true, cut: true, snow: 0.6, relief: true, more: { through: `(1.1 - 1.0 * ${BARE})`, tree: 1.2, full: 0, haze: `step(0.75, ${BARE})`, ...TURNING, ...bitten(0.5), stir: stirred.leaves(0.0023) } }), reed: leaf({ key: 'reed', sway: REEDS, through: 0.6, near: [1.4, 2.8], snow: 0, more: REED_SNOW }),
    under: leaf({ ...UNDER, more: CRUMBED(0, 1) }), lingon: leaf({ ...UNDER, map: 'floor', more: CRUMBED(0, 0, -0.4) }), fireweed: leaf({ ...UNDER, map: 'fireweed', more: CRUMBED(0, 0, 0.8) }), frond: leaf({ ...UNDER, map: 'heath', more: CRUMBED(1) }), low: leaf({ ...UNDER, near: undefined, key: 'low', map: 'heath', more: { ...MOSSY, color: MOSSY.color + COVERED, uniforms: { uMossy: { value: moss } } } }), turf: leaf({ key: 'turf', sway: GRASS, through: 0.9, fade: [20, 29], near: [1.3, 2.6], snow: 0.7, more: RESTS }),
    drift: drifts(REACH), brush: drifts(AFTER), lying: leaf({ ...LYING, map: 'floor' }),
    wild: solid('wild'), dead: solid('dead', undefined, { ...WEATHERED, sway: SNAG, tree: 0.7 }), loose: solid('loose', [18, 28]),
  };
}
