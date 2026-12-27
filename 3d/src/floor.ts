/**
 * The floor of a cabin (#275): logs split with an axe and wedges and laid flat side up on packed earth, as somebody would who had an axe and no saw.
 * No two are as wide, their edges follow the wood, some are pieced out of two, and they stop short of the hearth. Laid by the cabin's id, so it's the same each time.
 */
import * as THREE from 'three';
import { type Build, clamp, ease, type Grain, mix, rand, TIMBER } from './kit';

type V = [number, number, number];
/** How high the earth is packed between the poles, and before the hearth, where you tread on it. */
const LOW = -0.024, TROD = -0.004;
/** Out from the middle of the fire to where the poles end. */
const BARE = 0.9;

/** `fire` and `bed`: where they lie, for the way that's trodden to them from the door. */
export function cabinFloor(b: Build, wood: Grain, earth: THREE.Material, id: number, { w, d, fire, bed }: { w: number; d: number; fire: V; bed: V }) {
  const r = rand(id * 13 + 29), [u0, u1] = wood.strip, [k0, k1] = TIMBER.bark;
  /** How trodden a place is, 0..1: from the door in, and on to the fire and to the side of the bed. */
  const ways: [number, number, number, number][] = [[0, d / 2 + 0.1, -0.05, 0.5], [-0.05, 0.5, fire[0] + 0.55, fire[2] + 0.75], [-0.05, 0.5, bed[0] - 0.55, bed[2] + 0.35]], bend = r() * 6;
  const trod = (x: number, z: number) => {
    let near = 9; for (const [ax, az, bx, bz] of ways) { const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)); near = Math.min(near, Math.hypot(x - ax - ex * t, z - az - ez * t)); }
    return 1 - ease(0.08, 0.6, near + 0.05 * Math.sin(z * 4.3 + bend) + 0.04 * Math.sin(x * 7.1 + z * 2.3));
  };
  /** Where the poles leave off for the hearth. */
  const stop = (x: number) => { const e = x - fire[0]; return Math.abs(e) < BARE || x < fire[0] ? fire[2] + Math.sqrt(Math.max(0, BARE * BARE - Math.min(0, e * 0.6) ** 2 - Math.max(0, e) ** 2)) : -9; };

  // Side by side from wall to wall. A log is thicker at its butt, so they're laid butt to tip, and the seam between two follows both of them, wider here than there.
  const n = 17, wide = Array.from({ length: n }, (_, i) => (i % 2 ? 0.62 : 1) + r() * 0.75), all = wide.reduce((s, v) => s + v, 0), left = -w / 2 - 0.07, full = w + 0.14;
  const seams = [0, ...wide].map((_, i) => { let x = left; for (let j = 0; j < i; j++) x += wide[j] / all * full; return { x, q: [r() * 6.283, r() * 6.283, r() * 6.283], sway: 0.01 + r() * 0.016, gap: 0.005 + r() * r() * 0.024, butt: (i % 2 ? 1 : -1) * (0.006 + r() * 0.013) }; });
  const seam = (i: number, z: number) => { const s = seams[i]; return s.x + (i && i < n ? s.butt * z + s.sway * Math.sin(z * (0.9 + s.q[2] * 0.1) + s.q[0]) + 0.008 * Math.sin(z * 4.7 + s.q[1]) : 0); };
  const open = (i: number, z: number) => { const s = seams[i]; return s.gap * (1 + 0.7 * Math.sin(z * 2.1 + s.q[1]) * Math.sin(z * 0.8 + s.q[0])); };
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color(), face = new THREE.Color(), bark = new THREE.Color();
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, k: THREE.Color, dark: number) => { const l = Math.hypot(nx, ny, nz); pos.push(x, y, z); nor.push(nx / l, ny / l, nz / l); uv.push(u, v); col.push(k.r * dark, k.g * dark, k.b * dark); };
  /** The `i`th pole from `z0` (nearer the back wall) to `z1`, its ends chopped where they show. */
  const pole = (i: number, z0: number, z1: number, chop0: boolean, chop1: boolean) => {
    const high = -0.0085 + 0.01 * Math.sqrt(r()), tip = (r() - 0.5) * 0.005, dip = (r() - 0.5) * 0.004, long = z1 - z0, rows = Math.max(2, Math.round((long - (chop0 ? 0.2 : 0) - (chop1 ? 0.2 : 0)) / 0.5)), mid = (seams[i].x + seams[i + 1].x) / 2;
    face.set(['#c9b79c', '#b49a78', '#a8967c', '#c2a683', '#b7a891', '#9d8a70'][Math.floor(r() * 6)]).multiplyScalar(0.8 + r() * 0.3); bark.copy(face).lerp(c.set('#5b4c3b'), 0.62);
    // Most are of the clear side of the picture's wood: with the same three knots in every one it would show that they're all the one board.
    const flip = r() < 0.5 ? -1 : 1, u = r() < 0.2 ? 0.25 + r() * 0.2 : 0.68 + r() * 0.14, v = r() * 9, run = 0.36 + r() * 0.12, lean = (r() - 0.5) * 0.14, twist = r() * 6;
    // Chopped from two sides, so an end runs to a blunt point somewhere off the middle.
    const at: { z: number; end: number; in: number }[] = [], chop = 0.05 + r() * 0.05, blunt = 0.24 + r() * 0.12, off = (r() - 0.5) * 0.7;
    if (chop0) at.push({ z: z0, end: -1, in: blunt }, { z: z0 + chop * 0.55, end: 0, in: 0.07 });
    for (let j = 0; j <= rows; j++) at.push({ z: mix(z0 + (chop0 ? chop * 1.6 : 0), z1 - (chop1 ? chop * 1.6 : 0), clamp((j + (j && j < rows ? (r() - 0.5) * 0.5 : 0)) / rows)), end: 0, in: 0 });
    if (chop1) at.push({ z: z1 - chop * 0.55, end: 0, in: 0.07 }, { z: z1, end: 1, in: blunt });
    const base = pos.length / 3;
    for (const { z, end, in: draw } of at) {
      const a = seam(i, z) + open(i, z), e = seam(i + 1, z) - open(i + 1, z), t = (z - z0) / long, y = end ? LOW - 0.008 : Math.min(0.0018, high + dip * Math.cos(t * 3.1 + twist)), turn = lean + 0.1 * Math.sin(z * 2.7 + twist);
      const in0 = a + (e - a) * draw * (1 + off) + r() * 0.006, in1 = e - (e - a) * draw * (1 - off) - r() * 0.006, U = (x: number) => u0 + (u1 - u0) * clamp(u + flip * (x - mid) / 0.9), foot = LOW - 0.016;
      for (const [x, s] of [[in0, -1], [in1, 1]]) { const dirt = trod(x, z), k = (end ? 0.55 : draw ? 0.8 : 0.94) * (1 - 0.54 * dirt); c.copy(face); c.b *= 1 - 0.16 * dirt; c.g *= 1 - 0.07 * dirt; put(x, Math.min(0.0022, y + (end ? 0 : tip * s)), z, s * 0.15 + turn, 1, end * 1.2, U(x), v + z * run, c, k); }
      // Down its sides, what's left of the round of the log, bark and all.
      for (const [x, s] of [[in0, -1], [in1, 1]]) { const across = mix(k0, k1, 0.1 + 0.7 * ((u * 3 + s * 0.2 + 1) % 1)); put(x, Math.min(0.0022, y + (end ? 0 : tip * s)), z, s, 0.7, 0, across, v + z * 0.7, bark, 0.8); put(x + s * 0.016, foot, z, s, 0.35, 0, across + 0.03, v + z * 0.7, bark, 0.4); }
    }
    for (let j = 0; j < at.length - 1; j++) { const p = base + j * 6, q = p + 6; index.push(p, q, q + 1, p, q + 1, p + 1, p + 3, q + 3, q + 2, p + 3, q + 2, p + 2, p + 4, q + 4, q + 5, p + 4, q + 5, p + 5); }
  };
  for (let i = 0; i < n; i++) {
    const x = (seams[i].x + seams[i + 1].x) / 2, short = Math.max(stop(seams[i].x + 0.03), stop(x), stop(seams[i + 1].x - 0.03)), back = short > -2 ? short + (r() - 0.35) * 0.26 : -d / 2 - 0.15, door = Math.abs(x) < 0.62, front = d / 2 + (door ? 0.05 + r() * 0.1 : 0.12);
    // One in three or so is pieced out of two, never at the same place as the one beside it.
    const cut = short < -2 && r() < 0.55 ? mix(i % 2 ? -1.2 : 0.35, i % 2 ? 0 : 1.35, r()) : null;
    if (cut === null) pole(i, back, front, short > -2, door); else { const slit = 0.008 + r() * 0.03; pole(i, back, cut - slit, false, true); pole(i, cut + slit, front, true, door); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.userData.laid = true;
  b.add(wood, g);

  // The earth: under them all and out under the walls and the sill, with moss come up in it toward the walls, and trodden hard before the hearth.
  const xs = [-w / 2 - 0.2, -2.02, -1.7, -1.35, -1, -0.68, -0.42, -0.1, 0.5, 1.1, 1.7, w / 2 + 0.2], zs = [-d / 2 - 0.25, -1.5, -1, -0.62, -0.38, -0.1, 0.4, 0.9, 1.4, 1.9, d / 2 + 0.25];
  const e = new THREE.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1).rotateX(-Math.PI / 2), p = e.attributes.position, tint = new Float32Array(p.count * 3), moss = new THREE.Color('#5d6a2c'), ash = new THREE.Color('#6d675f');
  for (let i = 0; i < p.count; i++) {
    const x = xs[i % xs.length], z = zs[Math.floor(i / xs.length)], out = Math.hypot(x - fire[0], z - fire[2]), bare = 1 - ease(BARE - 0.3, BARE - 0.04, z < stop(x) - 0.05 ? 0 : z - stop(x) + BARE), green = Math.max(0, r() - 0.35) * (1 - trod(x, z)) * ease(0.2, 1.1, out - BARE + 0.3);
    p.setXYZ(i, x, mix(LOW + (r() - 0.5) * 0.008, TROD + (r() - 0.5) * 0.006, bare), z);
    c.set('#4a3a2a').lerp(moss, green).multiplyScalar(0.62).lerp(bark.set('#66543f').lerp(ash, 0.6 * (1 - ease(0.4, 0.8, out))), bare).toArray(tint, i * 3);
  }
  e.setAttribute('color', new THREE.BufferAttribute(tint, 3)); e.computeVertexNormals(); b.add(earth, e);
}
