/**
 * Weight, joints and ground, for what falls: a felled tree (./felled.ts) and a shot animal (./downed.ts). Solid pieces with their own weight and
 * spin, held together at joints that bend only as far as they can, over ground that slopes.
 *
 * It's the method of Müller, Macklin and others, "Detailed Rigid Body Simulation with Extended Position Based Dynamics" (2020): time goes in
 * very small steps; in each the pieces move freely, are put back where joints and ground let them be, and get the speed that comes to.
 * That can't blow up, whatever the weights, and the same start always gives the same fall. Metres, kilograms, seconds, radians.
 */
import * as THREE from 'three';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
export const G = 9.81;
/** Seconds a small step takes. */
export const TICK = 1 / 960;

/** A solid piece. `x`: its middle, by weight; `q`: how it's turned. */
export class Body {
  readonly x = V(); readonly q = Q(); readonly v = V(); readonly w = V(); readonly x0 = V(); readonly q0 = Q();
  /** What pushes and twists it from outside, this step (N, N m). */
  readonly push = V(); readonly twist = V();
  readonly im: number; readonly ii = new THREE.Matrix3();
  /** `inertia`: about its middle, in its own frame (kg m²). */
  constructor(readonly mass: number, readonly inertia: THREE.Matrix3) { this.im = 1 / mass; this.ii.copy(inertia).invert(); }
  /** A place on it, over the world. */
  at(own: V3, out: V3) { return out.copy(own).applyQuaternion(this.q).add(this.x); }
  /** How fast a place on it (over the world) goes. */
  speedAt(p: V3, out: V3) { _s.subVectors(p, this.x); return out.crossVectors(this.w, _s).add(this.v); }
  /** Pushes it (N) at a place over the world, till the step's end. */
  force(f: V3, p: V3) { this.push.add(f); this.twist.add(_s.subVectors(p, this.x).cross(f)); }
  /** Its weight's worth of being turned: `n` in, what a twist along that gives out. */
  spin(n: V3, out: V3) { _qi.copy(this.q).conjugate(); return out.copy(n).applyQuaternion(_qi).applyMatrix3(this.ii).applyQuaternion(this.q); }
  turn(by: V3) { const q = this.q, x = by.x * 0.5, y = by.y * 0.5, z = by.z * 0.5, { x: a, y: b, z: c, w: d } = q; q.set(a + x * d + y * c - z * b, b + y * d + z * a - x * c, c + z * d + x * b - y * a, d - x * a - y * b - z * c).normalize(); }
  get energy() { _qi.copy(this.q).conjugate(); _a.copy(this.w).applyQuaternion(_qi); _b.copy(_a).applyMatrix3(this.inertia); return 0.5 * this.mass * this.v.lengthSq() + 0.5 * _a.dot(_b); }
}
/** Weighs a cloud of points that weigh `mass` together: the middle of it, and how hard it is to spin. `least`: how thick it is at least (metres), so that a thin thing doesn't spin like a needle. */
export function weigh(points: ArrayLike<number>, mass: number, least = 0.03): { mid: V3; inertia: THREE.Matrix3 } {
  const n = points.length / 3, mid = V(); for (let i = 0; i < n; i++) mid.add(_a.set(points[i * 3], points[i * 3 + 1], points[i * 3 + 2])); mid.divideScalar(n);
  let xx = least * least, yy = xx, zz = xx, xy = 0, xz = 0, yz = 0;
  // (The points lie on its skin, and what's within weighs too: a ball's skin is two thirds harder to spin than the ball.)
  for (let i = 0; i < n; i++) { const x = points[i * 3] - mid.x, y = points[i * 3 + 1] - mid.y, z = points[i * 3 + 2] - mid.z, k = 0.6 / n; xx += x * x * k; yy += y * y * k; zz += z * z * k; xy += x * y * k; xz += x * z * k; yz += y * z * k; }
  return { mid, inertia: new THREE.Matrix3().set(yy + zz, -xy, -xz, -xy, xx + zz, -yz, -xz, -yz, xx + yy).multiplyScalar(mass) };
}

const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _n = V(), _s = V(), _t = V(), _wa = V(), _wb = V(), _ra = V(), _rb = V(), _qi = Q(), _qr = Q(), _ax = [V(), V(), V()];
/** A turn as one vector: which way about, and how far. */
export function bend(q: THREE.Quaternion, out: V3): V3 { const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z); return out.set(q.x, q.y, q.z).multiplyScalar(l < 1e-9 ? 2 * s : s * 2 * Math.atan2(l, Math.abs(q.w)) / l); }

/** Moves two pieces (either may be the world: null) along `n` by `c` (metres) at the arms `ra`, `rb`, each by its share; `soft` (m/N) lets it give, and `most` is how much push (N s²) there may be. Gives back the push there was. */
function shove(a: Body | null, b: Body | null, ra: V3, rb: V3, n: V3, c: number, soft: number, most = Infinity): number {
  let w = soft; if (a) { _wa.crossVectors(ra, n); w += a.im + _wa.dot(a.spin(_wa, _c)); } if (b) { _wb.crossVectors(rb, n); w += b.im + _wb.dot(b.spin(_wb, _d)); }
  if (w <= 0) return 0;
  const l = Math.max(-most, Math.min(most, c / w));
  if (a) { a.x.addScaledVector(n, l * a.im); a.turn(_c.multiplyScalar(l)); } if (b) { b.x.addScaledVector(n, -l * b.im); b.turn(_d.multiplyScalar(-l)); }
  return l;
}
/** Turns two pieces about `n` by `c` (radians) against each other. */
function wring(a: Body | null, b: Body | null, n: V3, c: number, soft: number, most = Infinity) {
  let w = soft; if (a) w += n.dot(a.spin(n, _c)); if (b) w += n.dot(b.spin(n, _d)); if (w <= 0) return 0;
  const l = Math.max(-most, Math.min(most, c / w)); if (a) a.turn(_c.multiplyScalar(l)); if (b) b.turn(_d.multiplyScalar(-l)); return l;
}

/** Holds `b` to `a` (or to the world) at a place on each. How `b` is turned against `a` is told by `bend`, about the joint's own three ways, which are `a`'s. */
export class Joint {
  broken = false;
  /** How far it bends about each of its ways: least and most. */
  lo = V().setScalar(-Infinity); hi = V().setScalar(Infinity);
  /** Where it's drawn to, how hard (N m per radian; 0: not), and with what strength at most (N m). */
  aim = V(); hold = 0; most = Infinity;
  /** How fast it loses its swing (1/s), and how much its ends give (radians per N m): come up against one, it doesn't spring back. */
  drag = 0; stop = 0; private hit = false;
  /** Its bend now. */
  readonly now = V();
  constructor(readonly a: Body | null, readonly b: Body, readonly pa: V3, readonly pb: V3) { }
  bent() { const { a, b } = this; _qr.copy(b.q); if (a) _qr.premultiply(_qi.copy(a.q).conjugate()); return bend(_qr, this.now); }
  solve(h: number) {
    if (this.broken) return;
    const { a, b } = this, ways = _ax, now = this.bent(); this.hit = false;
    if (this.hold > 0 || this.lo.x > -Infinity) {
      ways[0].set(1, 0, 0); ways[1].set(0, 1, 0); ways[2].set(0, 0, 1); if (a) for (const w of ways) w.applyQuaternion(a.q);
      for (let i = 0; i < 3; i++) {
        const t = now.getComponent(i), lo = this.lo.getComponent(i), hi = this.hi.getComponent(i), over = t < lo ? t - lo : t > hi ? t - hi : 0;
        if (over) { wring(a, b, ways[i], over, this.stop / (h * h)); this.hit = true; } else if (this.hold > 0) wring(a, b, ways[i], t - this.aim.getComponent(i), 1 / (this.hold * h * h), this.most * h * h);
      }
    }
    if (a) _ra.copy(this.pa).applyQuaternion(a.q); else _ra.copy(this.pa); _rb.copy(this.pb).applyQuaternion(b.q);
    _n.copy(_rb).add(b.x).sub(_ra); if (a) _n.sub(a.x); const c = _n.length(); if (c > 1e-9) shove(a, b, _ra, _rb, _n.divideScalar(c), c, 0);
  }
  calm(h: number) {
    const drag = this.drag + (this.hit ? 90 : 0); if (this.broken || drag <= 0) return; const { a, b } = this; _n.copy(b.w); if (a) _n.sub(a.w); const c = _n.length(); if (c < 1e-6) return; _n.divideScalar(c);
    let w = _n.dot(b.spin(_n, _d)); if (a) w += _n.dot(a.spin(_n, _c)); const l = c * Math.min(1, drag * h) / w; if (a) a.w.addScaledVector(_c, l); b.w.addScaledVector(_d, -l);
  }
}

/** A place on a piece that the ground stops. `soft`: how it gives (m/N); `grip`: how hard it is to drag along. */
export interface Touch { b: Body; own: V3; soft: number; grip: number; /** How deep it was at the last step, and how hard (N) it bore. */ load: number; ground: number; up: V3; near: boolean }
/** Two rods that can't go through each other: from one place to another on each of two pieces, and how thick they are together. */
export interface Pair { a: Body; b: Body; a0: V3; a1: V3; b0: V3; b1: V3; r: number }
/** A trunk that stands there. */
export interface Post { x: number; z: number; r: number }

export class Physics {
  readonly bodies: Body[] = []; readonly joints: Joint[] = []; readonly touches: Touch[] = []; readonly pairs: Pair[] = []; posts: Post[] = [];
  private spare = 0; time = 0;
  /** Asked before each small step: pushes of its own (air, boughs). */
  extra: ((h: number) => void) | null = null;
  /** `floor`: how high the ground is (metres over the map's own zero). `tickLong`: a small step (s). */
  constructor(private floor: (x: number, z: number) => number, readonly tickLong = TICK) { }
  body(mass: number, inertia: THREE.Matrix3) { const b = new Body(mass, inertia); this.bodies.push(b); return b; }
  touch(b: Body, own: V3, soft = 0, grip = 0.7) { const t: Touch = { b, own, soft, grip, load: 0, ground: 0, up: V().set(0, 1, 0), near: true }; this.touches.push(t); return t; }

  /** Goes on by `dt` seconds, in whole small steps. */
  step(dt: number) {
    this.spare += Math.min(dt, 0.1);
    const h = this.tickLong; if (this.spare < h) return;
    // The lie of the ground under each place that's near it, once a picture.
    for (const t of this.touches) {
      const p = t.b.at(t.own, _a), e = 0.12, y = this.floor(p.x, p.z), reach = 0.1 + this.spare * (t.b.v.length() + t.b.w.length() * t.own.length() + 1); t.near = p.y - y < reach + 0.3;
      if (t.near) { t.up.set(this.floor(p.x - e, p.z) - this.floor(p.x + e, p.z), 2 * e, this.floor(p.x, p.z - e) - this.floor(p.x, p.z + e)).normalize(); t.ground = t.up.dot(_b.set(p.x, y, p.z)); }
    }
    for (; this.spare >= h; this.spare -= h) this.tick(h);
  }
  private tick(h: number) {
    this.time += h; this.extra?.(h);
    for (const b of this.bodies) {
      b.x0.copy(b.x); b.q0.copy(b.q); b.v.addScaledVector(b.push, h * b.im); b.v.y -= G * h; b.w.addScaledVector(b.spin(b.twist, _a), h); b.push.set(0, 0, 0); b.twist.set(0, 0, 0);
      b.x.addScaledVector(b.v, h); b.turn(_a.copy(b.w).multiplyScalar(h));
    }
    for (const j of this.joints) j.solve(h);
    for (const p of this.pairs) this.apart(p);
    if (this.posts.length) for (const t of this.touches) this.round(t);
    for (const t of this.touches) if (t.near) this.rest(t, h); else t.load = 0;
    for (const b of this.bodies) {
      b.v.subVectors(b.x, b.x0).divideScalar(h); _qr.copy(b.q0).conjugate().premultiply(b.q); const s = _qr.w < 0 ? -2 / h : 2 / h; b.w.set(_qr.x * s, _qr.y * s, _qr.z * s);
    }
    for (const j of this.joints) j.calm(h);
    for (const t of this.touches) if (t.load > 0) this.dull(t);
  }
  /** What came out of the ground doesn't fly up from it: earth and flesh don't bounce. */
  private dull(t: Touch) {
    const b = t.b; _rb.copy(t.own).applyQuaternion(b.q); const up = _a.crossVectors(b.w, _rb).add(b.v).dot(t.up); if (up <= 0) return;
    _wb.crossVectors(_rb, t.up); const l = up / (b.im + _wb.dot(b.spin(_wb, _d))); b.v.addScaledVector(t.up, -l * b.im); b.w.addScaledVector(_d, -l);
  }
  /** What has gone into the ground comes out of it, and what lies on it drags. */
  private rest(t: Touch, h: number) {
    const b = t.b, p = b.at(t.own, _e), deep = t.ground - t.up.dot(p); t.load = 0; if (deep <= 0) return;
    _rb.subVectors(p, b.x); _n.copy(t.up); const l = shove(b, null, _rb, _rb, _n, deep, t.soft / (h * h)); t.load = l / (h * h);
    // Along the ground it stays where it was, as far as the weight on it can hold it there.
    b.at(t.own, _e); _t.copy(t.own).applyQuaternion(b.q0).add(b.x0); _t.sub(_e); _t.addScaledVector(t.up, -_t.dot(t.up)); const c = _t.length(); if (c < 1e-8) return;
    _rb.subVectors(_e, b.x); shove(b, null, _rb, _rb, _n.copy(_t).divideScalar(c), c, 0, t.grip * l);
  }
  /** A standing trunk turns it aside. */
  private round(t: Touch) {
    const p = t.b.at(t.own, _e);
    for (const o of this.posts) { const x = p.x - o.x, z = p.z - o.z, d = Math.hypot(x, z); if (d < o.r && d > 1e-6) { _rb.subVectors(p, t.b.x); shove(t.b, null, _rb, _rb, _n.set(x / d, 0, z / d), o.r - d, 0); } }
  }
  private apart(p: Pair) {
    const a0 = p.a.at(p.a0, _a), d1 = p.a.at(p.a1, _b).sub(a0), b0 = p.b.at(p.b0, _t), d2 = p.b.at(p.b1, _s2).sub(b0), r = _r2.subVectors(a0, b0);
    // Where the two rods are nearest each other.
    const a = d1.lengthSq(), e = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b; let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0.5, t = (b * s + f) / e; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    a0.addScaledVector(d1, s); b0.addScaledVector(d2, t); _n.subVectors(a0, b0); const d = _n.length(); if (d >= p.r || d < 1e-6) return;
    _ra.subVectors(a0, p.a.x); _rb.subVectors(b0, p.b.x); shove(p.a, p.b, _ra, _rb, _n.divideScalar(d), p.r - d, 0);
  }
  /** How much it all moves (J), for telling when it has come to rest. */
  get energy() { let e = 0; for (const b of this.bodies) e += b.energy; return e; }
}
const _s2 = V(), _r2 = V();
