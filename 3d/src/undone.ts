/**
 * Your coat undone (`s.coatOpen`, and the acts that open and close it): the front hangs apart down to its hem with the pale lining turned out at its edges,
 * the collar and its fur fall to the sides, and the wool sweater under it shows. The hip belt and the chest strap stay done up across it.
 * The coat was built shut and has no joint for this, so the figure's shaders cut it open where it lies at rest (figure.ts), which holds in every pose; the sweater is one
 * small patch more on the figure's own shape, folded away to nothing while the coat is shut. Numbers here are metres on the figure as it was made: y up from the soles, z behind you.
 */
import * as THREE from 'three';
import { clamp } from './kit';
import { shares, type Group } from './models';

const ramp = (a: number, b: number, t: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
/**
 * How far open the coat is, 0 shut to 1: as it is between acts (`open`), or as far as the hands have got `ms` into opening or closing it (acts/care.ts: the toggles from the
 * collar down, then the fronts pulled apart; the other way round, the sides across first and the toggles from the bottom up).
 */
export function undone(open: boolean, act: string, ms: number): number {
  const t = ms / 1000;
  if (act === 'coat-open') return 0.6 * ramp(0.2, 0.58, t) + 0.4 * ramp(0.68, 0.84, t);
  if (act === 'coat-close') return 1 - 0.4 * ramp(0.16, 0.3, t) - 0.6 * ramp(0.34, 0.74, t);
  return open ? 1 : 0;
}

/** How far the cut edge hangs from the middle at a height; below where the toggles have been undone to, nowhere. It wanders a little, as cloth does. */
export const GAPE = `uniform float uOpen;
    float gape(float y) {
      float from = mix(1.56, 0.58, min(1.0, uOpen / 0.6)), loose = y > 1.04 ? mix(0.026, 0.066, smoothstep(1.05, 1.36, y)) * mix(1.0, 0.72, smoothstep(1.4, 1.5, y)) : mix(0.026, 0.082, smoothstep(1.03, 0.76, y));
      return (loose + 0.0025 * sin(y * 29.0)) * smoothstep(from, from + 0.13, y) * mix(0.4, 1.0, smoothstep(0.6, 1.0, uOpen));
    }`;
/** Once the joints have moved it: the sweater in one point, where nothing of it shows. (Put there before they do, they pulled that point apart again, and a tongue of it stuck out at your back as you crouched.) */
export const GAPE_AFTER = 'if (uOpen <= 0.0 && aWeave.z > 0.3 && position.y > 0.7 && position.y < 1.6) transformed = vec3(0.0);';
/** The edges stand out from you and turn back a little, and the ends of the rolled hood (the thinner weave) fall in against the neck; and the sweater is there only while there's something to see it through (GAPE_AFTER). */
export const GAPE_VMAIN = `if (uOpen > 0.0 && aWeave.x > 0.3 && position.z < 0.0) { float g = gape(position.y), e = (abs(position.x) - g) / 0.045, k = smoothstep(0.0, 0.03, g) * exp(-e * e); transformed += (aWeave.x < 0.75 ? vec3(sign(position.x) * 0.012, -0.012, 0.045) : vec3(sign(position.x) * 0.008, 0.0, -0.014)) * k; }`;
/** Goes in once the cloth's colour is known, before the wet and the frost. `sweater`: whether the shape has one, or it's to be painted on. */
export const gapeColor = (sweater: boolean) => `{ float fine = 1.0 - smoothstep(0.0028, 0.0058, fwidth(vOP.x) + fwidth(vOP.y)); // (whether a stitch is more than a dot from here: ribs any finer would shimmer in bands)
      if (uOpen > 0.0 && vOP.y > 0.7 && vOP.y < 1.6${sweater ? ' && (vOP.z < 0.0 || vWeave.z > 0.3)' : ' && vOP.z < 0.0'}) {
        const vec3 WOOL = vec3(0.122, 0.105, 0.083), FLEECE = vec3(0.3, 0.25, 0.175);
        float g = gape(vOP.y), e = abs(vOP.x) - g; bool wool = ${sweater ? 'vWeave.z > 0.3' : 'false'};
        ${sweater ? '' : 'if (vWeave.x > 0.3 && e < 0.0 && normalize(vON).z < -0.2) wool = true;'}
        if (wool) {
          // Knitted in ribs, the roll at the neck across them; darker in under the coat's edges.
          float rib = vOP.y > 1.445 ? sin(vOP.y * 900.0) : sin(vOP.x * 620.0 + 1.4 * sin(vOP.y * 420.0)), lit = 0.45 + 0.55 * smoothstep(0.03, -0.03, e);
          diffuseColor.rgb = WOOL * (0.82 + 0.16 * rib * fine) * (0.8 + 0.4 * vnoise(vOP.xy * 55.0)) * lit * mix(0.75, 1.0, smoothstep(0.86, 1.0, vOP.y)); weaveH *= 0.5 * fine;
        } else if (vWeave.x > 0.3 && g > 0.002) {
          ${sweater ? 'if (e < 0.0) discard;' : ''}
          // The lining turned out at the edge, wide at the collar, a hem's width below the belt, with the coat's own shade beside it.
          float w = (vWeave.x < 0.75 ? 0.01 : mix(0.007, 0.03, smoothstep(1.0, 1.42, vOP.y))) * min(1.0, g / 0.03) + 0.003 * (vnoise(vOP.yx * vec2(60.0, 20.0)) - 0.5), curl = vnoise(vOP.xy * 260.0) * 0.6 + vnoise(vOP.yx * 110.0) * 0.4;
          diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(w + 0.012, w, e);
          diffuseColor.rgb = mix(diffuseColor.rgb, FLEECE * (0.45 + 0.85 * curl) * mix(0.6, 1.0, smoothstep(0.0, 0.01, e)), smoothstep(w + 0.0015, w - 0.0015, e));
          if (!gl_FrontFacing) diffuseColor.rgb = FLEECE * (vWeave.x < 0.75 ? 0.3 : 0.4 + 0.4 * curl); // inside the coat, and into the roll of the hood where it's cut
        }
      } }`;
/** The fur round the collar parts with it: what's in the middle goes to the sides and lies down. */
export const RUFF_VMAIN = `if (uOpen > 0.0 && position.y > 1.4 && position.y < 1.64) { float k = uOpen * smoothstep(0.02, -0.09, position.z) * smoothstep(0.14, 0.02, abs(position.x)); transformed += vec3(sign(position.x) * 0.045, -0.02, 0.012) * k; }`;
export const RUFF_COLOR = 'if (uOpen > 0.0 && vOP.z < 0.0 && vOP.y > 1.4 && vOP.y < 1.64 && abs(vOP.x) < uOpen * (0.028 + 0.012 * vnoise(vOP.yx * 150.0))) discard;';

/** Rows up the front, then rows round the neck; and how many corners there are across. */
const BODY = 13, NECK = 4, ROWS = BODY + NECK, COLS = 11, LOW = 0.815, HIGH = 1.435, WIDE = 0.125;
/** Puts the sweater's front on the figure, once: a patch laid 16 mm in from the coat with a rolled neck on it, going with the same joints and pulled by the same shapes as the coat over it. */
export function sweater(g: Group) {
  const coat = g.parts.find((p) => p.name === 'coat'); if (!coat || g.parts.some((p) => p.name === 'sweater')) return;
  const A = g.attributes, P = A.position, tris = coat.index[Math.min(1, coat.index.length - 1)], front: number[] = [], had = g.corners, more = ROWS * COLS, all = had + more;
  for (let i = coat.at; i < coat.at + coat.corners; i++) if (P.getZ(i) < -0.03 && Math.abs(P.getX(i)) < 0.17) front.push(i);
  // How far forward the coat is there: the outermost of it that a line from the front meets.
  const reach = (x: number, y: number) => {
    let z = 9;
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]], ax = P.getX(a), ay = P.getY(a), bx = P.getX(b), by = P.getY(b), cx = P.getX(c), cy = P.getY(c), d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
      z = Math.min(z, u * P.getZ(a) + v * P.getZ(b) + (1 - u - v) * P.getZ(c));
    }
    return z;
  };
  const at: THREE.Vector3[] = [], n = new THREE.Vector3(), p = new THREE.Vector3();
  for (let r = 0; r < BODY; r++) {
    const y = LOW + (HIGH - LOW) * r / (BODY - 1), row = [-0.02, 0, 0.02].map((x) => reach(x, y)).filter((z) => z < 0), mid = row.length ? row.reduce((a, z) => a + z, 0) / row.length : -0.09;
    // Below the belt it hangs in to the trousers.
    const inn = 0.016 + 0.026 * ramp(1, 0.84, y), bend = 2.4 + 3 * ramp(1.34, 1.44, y), wide = WIDE * (1 - 0.2 * ramp(1.36, 1.44, y));
    for (let c = 0; c < COLS; c++) { const x = wide * (c / (COLS - 1) * 2 - 1); at.push(p.set(x, y, mid + inn + bend * x * x).clone()); }
  }
  // The roll: out from the neck at its foot, doubled over at the top.
  for (const [y, out] of [[1.45, 0.082], [1.478, 0.084], [1.508, 0.082], [1.522, 0.07]]) for (let c = 0; c < COLS; c++) { const a = (c / (COLS - 1) * 2 - 1) * 2; at.push(p.set(out * Math.sin(a), y + 0.012 * (1 - Math.cos(a)), 0.03 - out * 1.02 * Math.cos(a)).clone()); }
  const near = at.map((q) => front.map((i) => ({ i, d: (P.getX(i) - q.x) ** 2 + (P.getY(i) - q.y) ** 2 + (P.getZ(i) - q.z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 5).map((o) => ({ i: o.i, w: 1 / (o.d + 1e-5) })));
  const longer = (a: THREE.BufferAttribute, fill: (k: number, out: number[]) => void) => { const z = a.itemSize, b = new (a.array.constructor as Float32ArrayConstructor)(all * z), v: number[] = []; b.set(a.array as Float32Array); for (let k = 0; k < more; k++) { v.length = 0; fill(k, v); for (let q = 0; q < z; q++) b[(had + k) * z + q] = v[q] ?? 0; } const o = new THREE.BufferAttribute(b, z, a.normalized); o.name = a.name; return o; };
  /** The coat's own, evened out over the few corners nearest. */
  const like = (a: THREE.BufferAttribute) => (k: number, out: number[]) => { const w = near[k].reduce((s, o) => s + o.w, 0); for (let q = 0; q < a.itemSize; q++) out.push(near[k].reduce((s, o) => s + a.array[o.i * a.itemSize + q] * o.w, 0) / w); };
  const joints = near.map((list) => { const by = new Map<number, number>(); for (const { i, w } of list) for (let q = 0; q < 4; q++) by.set(A.skinIndex.array[i * 4 + q], (by.get(A.skinIndex.array[i * 4 + q]) ?? 0) + A.skinWeight.array[i * 4 + q] * w); const best = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4), much = shares([0, 1, 2, 3].map((q) => best[q]?.[1] ?? 0)); return much.map((w, q) => [best[q]?.[0] ?? 0, w] as const); });
  const face = (k: number, out: number[]) => { const c = k % COLS, r = Math.floor(k / COLS), a = at[k - (c ? 1 : 0)], b = at[k + (c < COLS - 1 ? 1 : 0)], d = at[k - (r ? COLS : 0)], u = at[k + (r < ROWS - 1 ? COLS : 0)]; n.subVectors(u, d).cross(p.subVectors(b, a)).normalize(); if (n.z > 0) n.negate(); out.push(n.x * 127, n.y * 127, n.z * 127); };
  for (const k of Object.keys(A)) A[k] = longer(A[k], k === 'position' ? (i, out) => out.push(...at[i].toArray()) : k === 'normal' ? face : k === 'skinIndex' ? (i, out) => joints[i].forEach(([j]) => out.push(j)) : k === 'skinWeight' ? (i, out) => joints[i].forEach(([, w]) => out.push(w)) : k === 'aTone' ? (_, out) => out.push(150, 138, 118) : (_, out) => out.push(...A[k].array.slice(coat.at * A[k].itemSize, (coat.at + 1) * A[k].itemSize)));
  if (g.morphs) g.morphs = { position: g.morphs.position.map((m) => longer(m, like(m))), ...(g.morphs.normal ? { normal: g.morphs.normal.map((m) => longer(m, like(m))) } : {}) };
  const ix: number[] = []; for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = had + r * COLS + c, b = a + 1, d = a + COLS, e = d + 1; ix.push(a, d, b, b, d, e); }
  g.parts.push({ name: 'sweater', at: had, corners: more, runs: coat.runs.map(() => ix.length), index: coat.index.map(() => Uint16Array.from(ix)) }); g.corners = all;
}
