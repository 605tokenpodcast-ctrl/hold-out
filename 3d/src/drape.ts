/**
 * Cloth that moves as cloth: what ./pitched.ts pitches and ./skirt.ts hangs from your belt. A cloth is a net of small weights. Each pulls on its neighbours as the threads between them do (next to not at all along
 * the weave, a little across it, and hardly against being bent), hangs by its own weight, is held where it's tied, can't go through what's under it, and is pushed by the air that goes past it: across its
 * face hard, along it a little. Nothing about how it moves is drawn beforehand: that it fills, slaps back, trails behind you and hangs slack again comes out of those.
 *
 * It's the method of Macklin and others, "Small Steps in Physics Simulation" (2019) and "XPBD" (2016): time goes in many small steps, and in each every thread is put right once. That can't blow up, and the
 * same start, wind and steps always give the same cloth. The air's push is that of Wilson and others, "Real-time cloth with wind" as used in films and games since: by how fast the air goes past each bit of it, its own moving
 * counted, which is also what stills it. Metres, kilograms a square metre, seconds.
 */
import { swell, WIND } from './wind';

/** Seconds a small step takes, and the most of them in one picture: a device that's slower than that gets slower cloth, not a slower game. */
export const TICK = 1 / 300, MOST = 20;
const G = 9.81, AIR = 1.25;
/** What a full wind (1 in ./wind.ts) comes to down where you are, metres a second, between gusts and in them alike: `swell` says which. */
export const FULL = 12;

/** What a cloth is like. */
export interface Weave {
  /** What it weighs, kg a square metre; and how much air goes along with it as it's thrown about, the same way counted (a light sheet moves more air than it weighs). */
  heavy: number; air: number;
  /** How much it gives along its threads, across them and against a bend (m/N, for each bit of it): 0 not at all. */
  long: number; slant: number; bend: number;
  /** How fast it loses its swing to its own stiffness, 1/s. */
  drag: number;
}
/** Poly tarp, 170 g a square metre: light, slippery, doesn't stretch. A coat's skirt: heavy wool and its lining. */
export const POLY: Weave = { heavy: 0.17, air: 0.2, long: 0, slant: 6e-4, bend: 0.06, drag: 0.5 };
export const WOOL: Weave = { heavy: 1.1, air: 0.15, long: 1e-6, slant: 2e-4, bend: 2e-3, drag: 2.5 };

/** How the air goes: metres a second. */
export interface Wind { x: number; y: number; z: number }

/**
 * Eddies: besides going along, the air turns over in swirls of every size, which the wind carries past, and those are what make a cloth flutter and not just belly out. Each of these is one size of them: which way it lies
 * (radians a metre), which way it pushes, how hard (for each metre a second of wind), and how quickly it changes of itself. About a third of the wind's own speed in all, as it's measured low down among trees.
 */
const EDDIES = [
  { k: [0.7, 0.3, 0.5], to: [0.55, 0.15, -0.7], much: 0.2, by: 0.5 }, { k: [1.5, -0.6, -1.1], to: [0.5, 0.5, 0.45], much: 0.16, by: 0.9 },
  { k: [2.9, 1.1, 1.6], to: [0.35, 0.6, -0.75], much: 0.12, by: 1.7 }, { k: [4.6, -2.0, -3.3], to: [0.6, 0.55, 0.5], much: 0.085, by: 2.9 },
] as const;
const turned = EDDIES.map((_, i) => i * 2.3);
/** The eddies go on by `dt` seconds in a wind of `v` metres a second (each frame, once). They drift with the wind, which goes west. */
export function drift(dt: number, v: number) { EDDIES.forEach((e, i) => { turned[i] = (turned[i] + dt * (e.k[0] * v * 0.8 + e.by)) % 6283.185307; }); }
/** The wind there is at a place by you (over the map, metres; `t`: U.time), with no eddies in it. */
export function blowsAt(t: number, x: number, z: number, out: Wind): Wind { const v = FULL * WIND.blow.value.y * swell(t, x, z); out.x = -v; out.y = 0; out.z = 0; return out; }

/** The way each bit of a net faces (`n`), across the lines to its neighbours: toward you, if its rows run from left to right as you look at it and the first is on top. */
export function facesOf(p: Float64Array, n: Float64Array, nx: number, ny: number) {
  const W = nx + 1;
  for (let y = 0; y <= ny; y++) {
    const up = (y ? -W : 0) * 3, dn = (y < ny ? W : 0) * 3;
    for (let x = 0; x <= nx; x++) {
      const i = (y * W + x) * 3, l = i - (x ? 3 : 0), r = i + (x < nx ? 3 : 0), u = i + up, d = i + dn, ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2];
      const X = ay * bz - az * by, Y = az * bx - ax * bz, Z = ax * by - ay * bx, s = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1); n[i] = X * s; n[i + 1] = Y * s; n[i + 2] = Z * s;
    }
  }
}

/** A net of weights. Three numbers for each: where it is, how fast it goes, and the air about it. */
export class Cloth {
  readonly p: Float64Array; readonly v: Float64Array; readonly air: Float64Array;
  /** Where each was a small step ago; and, for what's tied, where it's to be by the end of this picture (`to`), from where it was at the start of it (`from`). */
  readonly was: Float64Array; readonly to: Float64Array; private from: Float64Array;
  /** One over what each weighs, its air counted (kg): 0 for what's tied. And how much of its weight pulls it down. */
  readonly w: Float64Array; readonly falls: Float64Array;
  /** How much cloth each stands for, square metres. */
  readonly area: Float64Array;
  /** Which are tied. */
  readonly held: Uint8Array;
  /** The way each faces, as it lies now. */
  readonly n: Float64Array;
  private a: Int32Array; private b: Int32Array; private rest: Float64Array; private soft: Float64Array; private spare = 0;
  /** Asked after the threads are put right: keeps it off what it lies on. */
  hits: ((h: number) => void) | null = null;
  /** Pushes of its own (metres a second squared), before each small step. */
  pulls: ((h: number) => void) | null = null;
  /** How hard the air pushes across it, and along it; `backed`: what's behind it lets no air through, so it's pressed down where the wind comes onto it and drawn off where it goes over. */
  across = 1.25; along = 0.06; backed = false;
  readonly count: number;

  /** `at`: where its weights lie when nothing pulls at it, `nx` + 1 to a row and `ny` + 1 rows, three numbers each. `tied`: which are held. `slack`: how much longer its threads are than that. */
  constructor(at: ArrayLike<number>, readonly nx: number, readonly ny: number, readonly weave: Weave, tied: (i: number) => boolean, slack = 1) {
    const n = this.count = (nx + 1) * (ny + 1), three = () => new Float64Array(n * 3); this.p = Float64Array.from(at); this.v = three(); this.air = three(); this.was = this.p.slice(); this.to = this.p.slice(); this.from = this.p.slice(); this.n = three();
    this.w = new Float64Array(n); this.falls = new Float64Array(n); this.area = new Float64Array(n);
    const P = this.p, W = nx + 1, far = (i: number, j: number) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]), cross = (i: number, j: number, k: number) => {
      const [ax, ay, az, bx, by, bz] = [P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2], P[k * 3] - P[i * 3], P[k * 3 + 1] - P[i * 3 + 1], P[k * 3 + 2] - P[i * 3 + 2]]; return Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
    };
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * W + x, s = (cross(i, i + 1, i + W) + cross(i + W + 1, i + W, i + 1)) / 4; for (const k of [i, i + 1, i + W, i + W + 1]) this.area[k] += s; }
    const A: number[] = [], B: number[] = [], R: number[] = [], C: number[] = [], join = (i: number, j: number, soft: number, k = 1) => { if (tied(i) && tied(j)) return; A.push(i); B.push(j); R.push(far(i, j) * k); C.push(soft / (TICK * TICK)); };
    // Bends first and threads last, so that what gives least is what's right at the end of each step.
    for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { const i = y * W + x; if (x + 2 <= nx) join(i, i + 2, weave.bend); if (y + 2 <= ny) join(i, i + 2 * W, weave.bend); }
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * W + x; join(i, i + W + 1, weave.slant, slack); join(i + 1, i + W, weave.slant, slack); }
    for (let q = 0; q < 2; q++) for (let y = 0; y <= ny; y++) for (let x = q; x < nx; x += 2) join(y * W + x, y * W + x + 1, weave.long, slack);
    for (let y = 0; y < ny; y++) for (let x = 0; x <= nx; x++) join(y * W + x, y * W + x + W, weave.long, slack);
    this.a = Int32Array.from(A); this.b = Int32Array.from(B); this.rest = Float64Array.from(R); this.soft = Float64Array.from(C);
    this.held = Uint8Array.from({ length: n }, (_, i) => (tied(i) ? 1 : 0)); this.weigh(0); this.faces();
  }
  /** `more`: what lies on it or has soaked into it, kg a square metre. */
  weigh(more: number) { const { heavy, air } = this.weave, all = heavy + more + air; for (let i = 0; i < this.count; i++) { this.w[i] = this.held[i] ? 0 : 1 / (this.area[i] * all); this.falls[i] = (heavy + more) / all; } }
  /** Puts it all somewhere, at rest. */
  lay(at: ArrayLike<number>) { this.p.set(at); this.was.set(at); this.to.set(at); this.from.set(at); this.v.fill(0); this.spare = 0; this.faces(); }

  /** The way each bit faces. */
  faces() { facesOf(this.p, this.n, this.nx, this.ny); }
  /** Stirs the air about it: the wind at it, `W`, and the eddies as they lie there. `at`: where its own nought is over the map, turned `c`, `s` (cos and sin), for a cloth that's kept in its own metres. */
  stir(W: Wind, at: { x: number; y: number; z: number } = ZERO, c = 1, s = 0) {
    const { p, air } = this, v = Math.hypot(W.x, W.y, W.z), wx = W.x * c - W.z * s, wz = W.x * s + W.z * c;
    for (let i = 0; i < air.length; i += 3) {
      const x = at.x + p[i] * c + p[i + 2] * s, y = at.y + p[i + 1], z = at.z + p[i + 2] * c - p[i] * s; let ex = 0, ey = 0, ez = 0;
      for (let k = 0; k < EDDIES.length; k++) { const e = EDDIES[k], q = Math.sin(e.k[0] * x + e.k[1] * y + e.k[2] * z + turned[k]) * e.much * v; ex += e.to[0] * q; ey += e.to[1] * q; ez += e.to[2] * q; }
      air[i] = wx + ex * c - ez * s; air[i + 1] = W.y + ey; air[i + 2] = wz + ex * s + ez * c;
    }
  }

  /** How many small steps `dt` seconds more will take. */
  due(dt: number) { return Math.min(MOST, Math.floor((this.spare + dt) / TICK)); }
  /** Goes on by `dt` seconds. What's tied goes to where `to` has it, evenly over that time. Says whether any of that was done. */
  step(dt: number): boolean {
    const n = this.due(dt); this.spare = (this.spare + dt) % TICK; if (!n) return false;
    const { to, from, p } = this, held = this.held; for (let i = 0; i < this.count; i++) if (held[i]) for (let k = i * 3; k < i * 3 + 3; k++) from[k] = p[k];
    for (let q = 1; q <= n; q++) {
      const k = q / n; for (let i = 0; i < this.count; i++) if (held[i]) for (let j = i * 3; j < i * 3 + 3; j++) { this.was[j] = p[j]; p[j] = from[j] + (to[j] - from[j]) * k; }
      this.tick(TICK);
    }
    return true;
  }
  private tick(h: number) {
    const { p, v, was, w, n, air, area, falls, a, b, rest, soft, across, along, backed } = this, calm = Math.max(0, 1 - this.weave.drag * h); this.faces(); this.pulls?.(h);
    for (let i = 0, k = 0; i < this.count; i++, k += 3) {
      const wi = w[i]; if (!wi) continue;
      // How the air goes past it; across its face, and along it.
      const rx = air[k] - v[k], ry = air[k + 1] - v[k + 1], rz = air[k + 2] - v[k + 2], nx = n[k], ny = n[k + 1], nz = n[k + 2], on = rx * nx + ry * ny + rz * nz, fast = Math.sqrt(rx * rx + ry * ry + rz * rz), q = 0.5 * AIR * area[i] * wi * h;
      let push = across * on * fast; if (backed && on > 0) push = across * 0.55 * fast * fast * Math.min(1, 0.25 + on / (fast + 1e-6)); // (`n` looks out: drawn off it)
      const f = Math.min(q * Math.abs(push), 0.5 * Math.abs(on) + (backed ? 0.2 : 0)) * Math.sign(push), g = Math.min(0.5, q * along * fast), tx = rx - on * nx, ty = ry - on * ny, tz = rz - on * nz;
      v[k] = (v[k] + f * nx + g * tx) * calm; v[k + 1] = (v[k + 1] + f * ny + g * ty - G * falls[i] * h) * calm; v[k + 2] = (v[k + 2] + f * nz + g * tz) * calm;
      was[k] = p[k]; was[k + 1] = p[k + 1]; was[k + 2] = p[k + 2]; p[k] += v[k] * h; p[k + 1] += v[k + 1] * h; p[k + 2] += v[k + 2] * h;
    }
    for (let c = 0; c < a.length; c++) {
      const i = a[c], j = b[c], wi = w[i], wj = w[j], I = i * 3, J = j * 3, dx = p[I] - p[J], dy = p[I + 1] - p[J + 1], dz = p[I + 2] - p[J + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-9) continue;
      const l = (rest[c] - d) / ((wi + wj + soft[c]) * d), x = dx * l, y = dy * l, z = dz * l; p[I] += x * wi; p[I + 1] += y * wi; p[I + 2] += z * wi; p[J] -= x * wj; p[J + 1] -= y * wj; p[J + 2] -= z * wj;
    }
    this.hits?.(h);
    const u = 1 / h; for (let k = 0; k < p.length; k++) v[k] = (p[k] - was[k]) * u;
  }
  /** Whether it's all still where a cloth could be. */
  get sound() { for (let i = 0; i < this.p.length; i += 7) if (!(Math.abs(this.p[i]) < 1e5)) return false; return true; }
}
const ZERO = { x: 0, y: 0, z: 0 };
