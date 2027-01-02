/**
 * What a hand has hold of, and how it closes on it. A tool or anything else held is cut through where each finger goes round it, and each joint of the finger bends till it touches, the knuckle first, as the
 * fingers of a robot's hand are closed; then the thumb is laid against it from the other side, or over the fingers if it's thin. So a hand fits a stout axe handle and a pencil alike. Looks only.
 */
import * as THREE from 'three';
import { KNUCKLE, LENGTH, SHUT, THICK, like, points, type Pose } from './fingers';

/** What's cut through in one plane: lines, each x and y of its two ends. */
export type Cut = number[];
/** Where the planes lie across the hand: one for each finger, and one where the thumb comes round. */
export const LANES = [...KNUCKLE.slice(0, 4).map((k) => k[2]), 0.05];
/** How far the leather gives, and where the skin of the palm is, so far down the hand: it stands up toward the heel. */
const GIVES = 0.0012, PALM = 0.0165; export const skin = (down: number) => PALM - 0.001 + 0.3 * Math.max(0, 0.065 - down);
/** Where what's held runs through the hand: down from the wrist. */
export const RUNS = 0.0765; /** And how much nearer the wrist when it lies as far aslant as it does: by the heel of the hand at one side, and at the foot of the first finger at the other. */ export const ASIDE = 0.016;

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(); let buf = new Float32Array(0);
/** Where to cut, and what to leave out: all that's further than `reach` from the middle of it, or behind the palm (`least`). */
export interface Where { lanes: readonly number[]; reach: number; mid: readonly [number, number]; least: number }
const FIST: Where = { lanes: LANES, reach: 0.055, mid: [0.032, RUNS], least: 0.002 };
/** Cuts through an object: `to` takes the space it's placed in to the hand's. */
export function cuts(o: THREE.Object3D, to: THREE.Matrix4, w: Where = FIST, out: Cut[] = w.lanes.map(() => [])): Cut[] {
  const walk = (q: THREE.Object3D, m: THREE.Matrix4) => {
    if (q !== o && !q.visible) return; q.updateMatrix(); const M = m.clone().multiply(q.matrix), g = (q as THREE.Mesh).isMesh && !(q as THREE.InstancedMesh).isInstancedMesh ? (q as THREE.Mesh).geometry : null;
    if (g?.attributes.position) {
      if (!g.boundingSphere) g.computeBoundingSphere(); _s.copy(g.boundingSphere!).applyMatrix4(M); _v.set(w.mid[0], w.mid[1], 0);
      if (_s.center.distanceTo(_v) < _s.radius + w.reach + 0.05) section(g, M, w, out);
    }
    for (const c of q.children) walk(c, M);
  };
  walk(o, to); return out;
}
function section(g: THREE.BufferGeometry, M: THREE.Matrix4, w: Where, out: Cut[]) {
  const lanes = w.lanes, p = g.attributes.position, ix = g.index, n = Math.min(ix ? ix.count : p.count, g.drawRange.start + g.drawRange.count), e = M.elements; if (buf.length < p.count * 3) buf = new Float32Array(p.count * 3); const q = buf;
  for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); q[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; q[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; q[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
  const low = Math.min(...lanes), high = Math.max(...lanes), a = [0, 0, 0];
  for (let t = g.drawRange.start; t + 2 < n; t += 3) {
    for (let j = 0; j < 3; j++) a[j] = (ix ? ix.getX(t + j) : t + j) * 3; const za = q[a[0] + 2], zb = q[a[1] + 2], zc = q[a[2] + 2]; if (Math.max(za, zb, zc) < low || Math.min(za, zb, zc) > high) continue;
    lanes.forEach((z, l) => {
      const e_: number[] = []; for (let j = 0; j < 3; j++) { const i = a[j], h = a[(j + 1) % 3], u = q[i + 2] - z, v = q[h + 2] - z; if (u < 0 === v < 0) continue; const k = u / (u - v); e_.push(q[i] + (q[h] - q[i]) * k, q[i + 1] + (q[h + 1] - q[i + 1]) * k); }
      if (e_.length === 4 && Math.max(e_[0], e_[2]) > w.least && off(w.mid[0], w.mid[1], e_[0], e_[1], e_[2], e_[3]) < w.reach) out[l].push(...e_);
    });
  }
}
/** How far a place is from a line between two others. */
const off = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, k = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)) : 0; const u = x - ax - k * dx, v = y - ay - k * dy; return Math.sqrt(u * u + v * v); }; // (Math.hypot takes several times as long)
const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
/** How near a length of finger, from `a` to `b`, comes to what was cut. */
function gap(ax: number, ay: number, bx: number, by: number, c: Cut): number {
  let best = 9; for (let i = 0; i < c.length; i += 4) {
    const px = c[i], py = c[i + 1], qx = c[i + 2], qy = c[i + 3], d = Math.min(off(px, py, ax, ay, bx, by), off(qx, qy, ax, ay, bx, by), off(ax, ay, px, py, qx, qy), off(bx, by, px, py, qx, qy)); if (d < best) best = d;
    if (d < 0.03 && cross(ax, ay, bx, by, px, py) * cross(ax, ay, bx, by, qx, qy) < 0 && cross(px, py, qx, qy, ax, ay) * cross(px, py, qx, qy, bx, by) < 0) return 0;
  }
  return best;
}
/** A place's distance to what was cut, below 0 inside it. */
export function depth(x: number, y: number, c: Cut): number {
  let d = 9, l = 0, r = 0, u = 0, w = 0; for (let i = 0; i < c.length; i += 4) {
    const px = c[i], py = c[i + 1], qx = c[i + 2], qy = c[i + 3]; d = Math.min(d, off(x, y, px, py, qx, qy));
    if (py < y !== qy < y) { if (px + (qx - px) * (y - py) / (qy - py) > x) r++; else l++; } if (px < x !== qx < x) { if (py + (qy - py) * (x - px) / (qx - px) > y) u++; else w++; }
  }
  return l && r && u && w ? -d : d;
}
/** A round rod through the fist, for what there's nothing to measure of. */
export const rod = (r: number, slant = 0): Cut[] => LANES.map((z) => { const c: Cut = [], n = 14, x = PALM - 0.001 + r, y = RUNS - ASIDE * slant / 0.47 + z * Math.tan(slant), s = 1 / Math.cos(slant); for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI; c.push(x + r * Math.cos(a), y + r * s * Math.sin(a), x + r * Math.cos(b), y + r * s * Math.sin(b)); } return c; });

/** As far as each joint goes, from the length before it (the knuckle: from the hand), and as far back. */
const MOST = [88, 108, 72].map((a) => a * Math.PI / 180), BACK = -12 * Math.PI / 180, STEP = 6 * Math.PI / 180;
/** The palm, for a fingertip to come down on. */
const HEEL: Cut = [PALM, 0.02, PALM, 0.07];
/** How far a finger bends to close on what was cut in its plane. */
function curl(i: number, c: Cut, most = 9): number[] {
  const r = THICK[i] - GIVES, out: number[] = []; let x = KNUCKLE[i][0], y = KNUCKLE[i][1], was = 0;
  for (let j = 0; j < 3; j++) {
    // (The middle length stops, too, where the last one would run into it even held out straight.)
    const l = LENGTH[i][j], thin = r * (1 - 0.06 * j), free = (b: number) => { const X = x + Math.sin(b) * l, Y = y + Math.cos(b) * l, m = j === 1 ? LENGTH[i][2] : 0; return gap(x, y, X + Math.sin(b) * m, Y + Math.cos(b) * m, c) > thin && (!j || gap(x + (X - x) * 0.5, y + (Y - y) * 0.5, X, Y, HEEL) > thin * 0.8); };
    let b = was + (j ? 0.03 : BACK); const end = Math.min(was + MOST[j], j ? 99 : most); while (b < end && free(b + STEP)) b += STEP; let s = STEP / 2; for (let n = 0; n < 5; n++, s /= 2) if (b + s <= end && free(b + s)) b += s;
    b = Math.min(b, end); out.push(b); x += Math.sin(b) * l; y += Math.cos(b) * l; was = b;
  }
  return out;
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3();
/** Lays the thumb against what's held, or over the first two fingers. */
function laid(p: Pose, c: Cut[]) {
  // The first two fingers, as they've closed: places along them, and how thick they are.
  const beads: [number, number, number, number][] = []; for (const i of [0, 1]) { _p.set(...KNUCKLE[i]); for (let j = 0; j < 3; j++) { points(p, i, j, _d); for (let k = 1; k <= 3; k++) { _q.copy(_p).addScaledVector(_d, LENGTH[i][j] * k / 3); if (j || k > 1) beads.push([_q.x, _q.y, _q.z, THICK[i]]); } _p.copy(_q); } }
  const lane = (z: number) => { let b = 0, d = 9; LANES.forEach((l, i) => { const e = Math.abs(l - z); if (e < d && c[i].length) { d = e; b = i; } }); return d < 0.03 ? c[b] : null; };
  const near = (x: number, y: number, z: number) => { const L = lane(z); let d = L ? depth(x, y, L) : 9; for (const b of beads) { const u = x - b[0], v = y - b[1], w = z - b[2]; d = Math.min(d, Math.sqrt(u * u + v * v + w * w) - b[3]); } return d; };
  // Two turns for each of its three lengths, from where it is round nothing much.
  const at = [0, 0, 0, 0, 0, 0], dirs = SHUT.thumb, U = dirs.map((d) => new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1)).normalize()), V = dirs.map((d, i) => new THREE.Vector3().crossVectors(U[i], d).normalize()), R = THICK[4] - GIVES, D = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const cost = (a: number[]) => {
    let e = 0; _p.set(...KNUCKLE[4]); for (let j = 0; j < 3; j++) {
      const d = D[j].copy(dirs[j]).addScaledVector(U[j], Math.tan(a[j * 2])).addScaledVector(V[j], Math.tan(a[j * 2 + 1])).normalize(); e += 0.35 * (a[j * 2] ** 2 + a[j * 2 + 1] ** 2); if (j) { const b = a[j * 2] - a[j * 2 - 2], s = a[j * 2 + 1] - a[j * 2 - 1]; e += 0.5 * (b * b + 2 * s * s); }
      for (let k = 1; k <= 3; k++) { const l = LENGTH[4][j] * k / 3, x = _p.x + d.x * l, y = _p.y + d.y * l, z = _p.z + d.z * l, thin = R * (1 - 0.1 * (j + k / 3) / 3), g = near(x, y, z) - thin; if (g < 0 && (j || k > 1)) e += (g / 0.003) ** 2; if (j === 2 && k > 1 && g > 0) e += (g / 0.012) ** 2; if (x < 0.018 && y > 0.04) e += ((0.018 - x) / 0.004) ** 2; }
      _p.addScaledVector(d, LENGTH[4][j]);
    }
    return e;
  };
  let best = cost(at); for (let s = 0.3; s > 0.02; s *= 0.5) for (let n = 0; n < 3; n++) { let moved = false; for (let k = 0; k < 6; k++) for (const w of [s, -s]) { const was = at[k]; at[k] = Math.max(-0.9, Math.min(0.9, was + w)); const v = cost(at); if (v < best - 1e-6) { best = v; moved = true; } else at[k] = was; } if (!moved) break; }
  cost(at); p.thumb.forEach((d, j) => d.copy(D[j]));
}
/** A hand closed on what was cut, or null if there's nothing there that a hand goes round. */
export function closed(c: Cut[]): Pose | null {
  const some = c.slice(0, 4).filter((q) => q.length); if (!some.length) return null;
  const p = like(SHUT), bent = [0, 1, 2, 3].map((i) => (c[i].length ? curl(i, c[i]) : null));
  // No finger leaves the ones beside it far behind: they hang together at the knuckles.
  for (const i of [1, 2, 3, 2, 1, 0]) { const b = bent[i]; if (!b) continue; const most = Math.min(...[i - 1, i + 1].map((k) => bent[k]?.[0] ?? 9)) + 0.2; if (b[0] > most + 0.02) bent[i] = curl(i, c[i], most); }
  const good = bent.filter((b) => b && b[0] > -0.15 && b[1] > 0.5); if (!good.length || good.length < bent.filter((b) => b).length / 2) return null;
  // A finger with nothing in its way, or that something's in the way of, goes as the one next to it does, curled a little more.
  for (let i = 0; i < 4; i++) { let b = bent[i]; if (!b || !good.includes(b)) { const n = [i - 1, i + 1, i - 2, i + 2, i - 3, i + 3].find((k) => bent[k] && good.includes(bent[k]))!; b = bent[n]!.map((v, j) => v + 0.05 * (j + 1)); } p.bent[i] = b; }
  laid(p, c); return p;
}
/** Where a thin thing lies that's held between the finger and the thumb (out from the palm, and down the hand), and how far the finger's joints bend for one another on their way to it. */
export const TIPS: readonly [number, number] = [0.056, 0.079]; const TOWARD = [0.46, 1.02, 1.36];
/** A hand with something thin between the tips of its first finger and its thumb, the middle finger behind it and the others tucked away. */
export function pinched(c: Cut[]): Pose {
  const p = like(SHUT), hold = c[0].length ? c[0] : rod(0.002).map((q) => q.map((v, k) => v + (k % 2 ? TIPS[1] - RUNS : TIPS[0] - PALM - 0.001)))[0], way = (t: number) => TOWARD.map((w) => w * t), tip = (i: number, t: number) => { const b = way(t), r = THICK[i] - GIVES; let x = KNUCKLE[i][0], y = KNUCKLE[i][1], d = 9; b.forEach((a, j) => { const X = x + Math.sin(a) * LENGTH[i][j], Y = y + Math.cos(a) * LENGTH[i][j]; d = Math.min(d, gap(x, y, X, Y, hold) - r * (1 - 0.06 * j)); x = X; y = Y; }); return d; };
  for (const i of [0, 1]) { let t = 0.5; while (t < 2.2 && tip(i, t + 0.03) > 0) t += 0.03; p.bent[i] = way(t); } p.bent[1] = p.bent[1].map((b, j) => Math.max(b, p.bent[0][j])); for (const i of [2, 3]) p.bent[i] = [1.05 + 0.08 * (i - 2), 2.55, 3.45]; p.lean = [0.01, 0.05, 0, -0.01];
  laid(p, [hold, c[1].length ? c[1] : hold, [], [], c[4].length ? c[4] : hold]); return p;
}
/** The middle of what was cut, the parts of it that hang together nearest to `at`: and those parts. */
export function middle(c: Cut, at: readonly [number, number]): { x: number; y: number; size: number; thin: number; parts: Cut } | null {
  if (!c.length) return null; const key = (x: number, y: number) => `${Math.round(x * 2e4)},${Math.round(y * 2e4)}`, up = new Map<string, string>(), root = (k: string): string => { let r = k; while (up.get(r) !== r) r = up.get(r)!; up.set(k, r); return r; };
  for (let i = 0; i < c.length; i += 4) { const a = key(c[i], c[i + 1]), b = key(c[i + 2], c[i + 3]); for (const k of [a, b]) if (!up.has(k)) up.set(k, k); up.set(root(a), root(b)); }
  const whole = new Map<string, Cut>(); for (let i = 0; i < c.length; i += 4) { const r = root(key(c[i], c[i + 1])); let w = whole.get(r); if (!w) whole.set(r, w = []); w.push(c[i], c[i + 1], c[i + 2], c[i + 3]); }
  const box = (w: Cut) => { let a = 9, b = -9, l = 9, h = -9; for (let i = 0; i < w.length; i += 2) { a = Math.min(a, w[i]); b = Math.max(b, w[i]); l = Math.min(l, w[i + 1]); h = Math.max(h, w[i + 1]); } return { x: (a + b) / 2, y: (l + h) / 2, w: b - a, h: h - l }; };
  const all = [...whole.values()].map((w) => ({ w, b: box(w) })).filter((q) => Math.max(q.b.w, q.b.h) > 0.006).sort((a, b) => Math.hypot(a.b.x - at[0], a.b.y - at[1]) - Math.hypot(b.b.x - at[0], b.b.y - at[1])); if (!all.length) return null;
  const b = all[0].b, parts = all.filter((q) => Math.abs(q.b.x - b.x) < 0.012 && Math.abs(q.b.y - b.y) < 0.018).flatMap((q) => q.w), m = box(parts); return { x: m.x, y: m.y, size: Math.max(m.w, m.h), thin: Math.min(m.w, m.h), parts };
}
