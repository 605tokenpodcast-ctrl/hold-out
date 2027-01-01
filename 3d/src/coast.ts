/**
 * Your weight. The rules have you at full speed in a fifth of a second and stopped in less, which no body could do: where you're drawn follows the
 * rules' place as something with weight to it would, a little behind as you set off and a little past it as you stop. It's never the rules' business.
 */
import { clamp } from './kit';

export interface Off { x: number; z: number }
/** How quickly it follows, a second, at a stroll and at a run; how far off it may be from more than a step away, metres a second; and how far past where the rules stopped you it may bring you up, metres; and how much faster than they have you going it may go to catch up; and how hard it slows for somewhere it's to stop at, metres a second a second. */
const SLOW = 1.9, HOLD = 3.4, HURRY = 4.2, PAST = 0.9, OVER = 1.1, BRAKE = 13;

export class Coast {
  /** How fast you're drawn going, metres a second over the map, and how fast the rules have you going, their little jumps smoothed out. */
  readonly v = { x: 0, z: 0 }; private readonly w = { x: 0, z: 0 };
  private past = PAST;
  /** How fast that is; and how fast the rules have you going. */
  get rolling() { return Math.hypot(this.v.x, this.v.z); }
  get led() { return Math.hypot(this.w.x, this.w.z); }
  still() { this.v.x = this.v.z = this.w.x = this.w.z = 0; }

  /**
   * A moment later: the rules have moved you by (dx, dz), and `off` is how far from there you're drawn; it's changed to what it is now. `clear` puts right
   * an `off` that can't be stood at, given what it was. `left`: how far the rules have to go yet till they stop, if that's known, metres; `room`: whether there's any past there.
   */
  step(dt: number, dx: number, dz: number, going: boolean, off: Off, clear: (off: Off, was: Off) => void, left?: number, room = true) {
    if (dt <= 0) return;
    const { v, w } = this, at = { x: off.x - dx, z: off.z - dz }, was = { ...at }, e = 1 - Math.exp(-dt * 40); w.x += (dx / dt - w.x) * e; w.z += (dz / dt - w.z) * e;
    if (going) { follow(dt, at, v, w.x, w.z, left); this.past = room ? brink(left) : 0.12; } else halt(dt, at, v, w, this.past);
    const x = at.x, z = at.z; clear(at, was);
    if (at.x !== x || at.z !== z) { // (what's in the way turns you along it)
      const l = Math.hypot(at.x - x, at.z - z), nx = (at.x - x) / l, nz = (at.z - z) / l, into = v.x * nx + v.z * nz, to = Math.min(0, Math.max(into, ((at.x - was.x) * nx + (at.z - was.z) * nz) / dt));
      if (into < 0) { const t = -v.x * nz + v.z * nx, side = going ? (Math.sign(t) || 1) * Math.sqrt(Math.max(t * t, v.x * v.x + v.z * v.z - to * to)) : t; v.x = nx * to - nz * side; v.z = nz * to + nx * side; }
    }
    off.x = at.x; off.z = at.z;
  }
  /** Where you'll be drawn, from where you are now, `SOON` and so on seconds on, if from now on you go at (gx, gz): the same sums, in coarse steps. */
  ahead(times: readonly number[], off: Off, gx: number, gz: number, going: boolean, left?: number): { x: number; z: number; vx: number; vz: number }[] {
    const at = { ...off }, v = { ...this.v }, h = 0.05; let x = 0, z = 0, t = 0;
    return times.map((T) => {
      for (; t < T - 1e-6; t += h) { const k = 1 - Math.exp(-(t + h) * 12), ax = at.x, az = at.z, wx = this.w.x + (gx - this.w.x) * k, wz = this.w.z + (gz - this.w.z) * k; at.x -= wx * h; at.z -= wz * h; const on = going && (left === undefined || (left -= Math.hypot(wx, wz) * h) > 0); if (on) follow(h, at, v, wx, wz, left); else halt(h, at, v, { x: wx, z: wz }, going ? brink(left) : this.past); x += at.x - ax + wx * h; z += at.z - az + wz * h; }
      return { x, z, vx: v.x, vz: v.z };
    });
  }
}
/** What you can't get through turns you along it: the way you're really going then, which isn't the way you push; or nothing but a shuffle along it, which is standing there. */
export class Along {
  private readonly m = { x: 0, z: 0 }; private readonly d = { x: 0, z: 0 }; private slow = false;
  /** Turned along something, and the way it has you going, metres a second over the map. */
  turned = false;
  get x() { return this.d.x; }
  get z() { return this.d.z; }
  /** Up against it, or as good as: you don't walk, you stand and shift your feet. */
  get held() { return this.turned && this.slow; }
  still() { this.m.x = this.m.z = this.d.x = this.d.z = 0; this.turned = this.slow = false; }
  /** A moment later: you pushed (mx, mz), and came (dx, dz) metres. (Both over the last tenth of a second or so: the rules go in little jumps.) */
  step(dt: number, mx: number, mz: number, dx: number, dz: number) {
    if (dt <= 0) return; const { m, d } = this, k = 1 - Math.exp(-dt * 14), l = Math.hypot(mx, mz) || 1;
    m.x += (mx / l - m.x) * k; m.z += (mz / l - m.z) * k; d.x += (dx / dt - d.x) * k; d.z += (dz / dt - d.z) * k;
    const v = Math.hypot(d.x, d.z), a = Math.abs(Math.atan2(m.x * d.z - m.z * d.x, m.x * d.x + m.z * d.z));
    this.turned = v > 0.03 && a > (this.turned ? 0.2 : 0.35); this.slow = v < (this.slow ? 0.55 : 0.4);
  }
}
/** The way you're drawn facing, brought round to where it should be as a body comes round: slowly at first, without going past, and less sharply when it's right about. */
export class Swing {
  private w = 0;
  still() { this.w = 0; }
  private from(yaw: number, want: number) { const o = -Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)); return { o, rate: 10 - 3.5 * clamp((Math.abs(o) - 0.8) / 1.2) }; }
  to(dt: number, yaw: number, want: number): number { const { o, rate } = this.from(yaw, want), j = this.w + o * rate, q = Math.exp(-rate * dt), n = (o + j * dt) * q; this.w = (this.w - j * rate * dt) * q; return yaw + n - o; }
  /** Where it'll have got to in each of `times`. */
  ahead(times: readonly number[], yaw: number, want: number): number[] { const { o, rate } = this.from(yaw, want), j = this.w + o * rate; return times.map((t) => yaw + (o + j * t) * Math.exp(-rate * t) - o); }
}
/** Drawn along behind (or back to) a place that goes at (wx, wz): a spring that doesn't ring. */
function follow(dt: number, at: Off, v: Off, wx: number, wz: number, left?: number) {
  // (Its place has moved already: so much of it as you'd have gone at that speed isn't behind.)
  const k = Math.min(SLOW + (HOLD - SLOW) * clamp(Math.hypot(wx, wz) / 4), HURRY / Math.max(0.01, Math.hypot(at.x, at.z))), q = Math.exp(-k * dt);
  const had = { ...at }, was = Math.hypot(v.x, v.z); for (const a of ['x', 'z'] as const) { const g = a === 'x' ? wx : wz, o = at[a] + g * dt, r = v[a] - g, j = r + o * k; at[a] = (o + j * dt) * q; v[a] = g + (r - j * k * dt) * q; }
  // No faster than that, or not by much; and slowing in good time for where they'll have you stop.
  const pace = Math.hypot(wx, wz), behind = Math.hypot(at.x, at.z), top = Math.max(0.6, pace * OVER, pace + Math.min(3, (behind - 0.9) * 2), was), most = Math.min(top, left === undefined ? 99 : Math.sqrt(2 * BRAKE * Math.max(0.02, left + behind))) / Math.max(0.01, Math.hypot(v.x, v.z)); if (most < 1) { v.x *= most; v.z *= most; at.x = had.x + v.x * dt; at.z = had.z + v.z * dt; }
}
/** How far past there you may be brought up, with so far to go. */
const brink = (left = PAST) => Math.min(PAST, Math.max(0.12, left));
/** Brought up: slowing evenly, within `most` of where the rules have stopped you. */
function halt(dt: number, at: Off, v: Off, w: Off, most: number) {
  const s = Math.hypot(v.x, v.z); if (s < 0.02) { v.x = v.z = 0; return; }
  const past = ((at.x - w.x * 0.06) * v.x + (at.z - w.z * 0.06) * v.z) / s, room = Math.max(0.02, most * Math.min(1, 0.35 + s / 5) - past), slow = Math.max(2.2, s * s / (2 * room)), n = Math.max(0, s - slow * dt), go = (s + n) / 2 * dt;
  at.x += v.x / s * go; at.z += v.z / s * go; v.x *= n / s; v.z *= n / s;
}
