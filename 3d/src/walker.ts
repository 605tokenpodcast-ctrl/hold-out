/**
 * Going about on foot. In your stride, legs and body go round the average of many recorded steps (gait.ts), at whatever speed you go. For
 * everything else (setting off, pulling up, bends, turning about) the moment in the recordings (walks.ts) is found that's most like how your feet
 * and body are now and where you're about to be, and it's played on from there, faster or slower and with longer or shorter steps so that it covers the ground you do.
 * ("Motion matching": Clavet, GDC 2016.) Whichever it is, a foot that's down stays where it came down, over the map, till it's lifted.
 */
import { limpRate } from '../../src/game/body';
import { bodyAt, cadence, footAt, running } from './gait';
import { clamp, mix } from './kit';
import { BODY, FACTS, SOON, walks, type Pose, type Sole } from './walks';

export interface Spot { x: number; z: number; yaw: number }
/** What's asked of it, each frame. */
export interface Going {
  /** Whether you mean to be going, and at what speed you'd be if nothing were in the way, metres a second. */
  on: boolean;
  /** Where you'll be SOON seconds from now, over the map (only asked when it's needed). */
  ahead: () => Spot[];
}
export interface Carry { load: number; pace: number; deep: number; shoes: boolean; limp: number }
/** A foot as it's drawn: over the map (metres), the way it points, how high over the ground there, heel up; how it's moving; and what's left of how it was when something new took it over. */
export interface Foot { x: number; z: number; a: number; y: number; heel: number; held: boolean; since: number; go: number[]; left: number[]; slip: number[]; soon: number; tip: [number, number]; /** How far out it's going, round the other one. */ wide: number }
/** A foot that has come down: the left is 0. `v`: how fast you were going, metres a second. */
export interface Landing { foot: number; x: number; z: number; a: number; v: number; /** Only its toes are on the ground: you're getting down on that knee. */ toes?: boolean }

/** What a difference counts for: a foot's place, height and motion; how you go; where you'll be, and how you'll face; and how fast you'll be going by then. */
const WEIGH = { foot: 5, high: 6, step: 1.1, go: 1.1, at: [3.4, 2.6, 1.9], face: [1, 1.3, 1.5], pace: 1.3 };
/** Your stride is taken up again a little more readily than another recording, but not to stop in; and what's being played has to be beaten by this much. */
const STRIDE = 0.8, STEADY = 0.3, PULLUP = 3, KEEP = 0.7, SEARCH = 0.12, PHASES = 20;
/** The fastest anyone was recorded going round a bend: past this, a moment is looked for as if everything were so much smaller. */
const FASTEST = 4.4;
const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** The body's height, and its sway, under a recording: the recorded people weren't in winter clothes with a pack on. */
const EASE: Partial<Record<keyof Pose, [number, number]>> = { lean: [0.6, 0.012], ppitch: [0.8, 0], nod: [0.4, 0], turn: [0.7, 0], roll: [0.8, 0], eL: [0.72, 0], eR: [0.72, 0], oL: [0.6, 0.06], oR: [0.6, 0.06], iL: [0.5, 0.12], iR: [0.5, 0.12] };

export class Walker {
  /** On your feet and going: false when it's come to rest and people.ts stands you. */
  on = false;
  /** What's being played: your own stride, or a recording from a moment `i`, `mirror`ed or not. */
  private clip = false; private i = 0; private mirror = false;
  /** Where you are in your stride (radians: the left foot lands at a quarter turn), kept up while a recording plays. */
  ph = 0;
  /** Goes up whenever something new takes over, for the body to be eased from the one to the other. */
  turn = 0;
  /** How the body was moving in it just then, a second. */
  readonly flow: Partial<Pose> = {};
  readonly feet: [Foot, Foot] = [blank(), blank()];
  /** What has come down since they were last taken away. */
  landed: Landing[] = [];
  private stretch = 1; private rate = 1; private since = 0; private was: Spot | null = null; private go = { x: 0, z: 0 }; private pose: Partial<Pose> = {}; private meant = false; private facing = 0; private slow = 0;

  /** The recording and the moment of it being played, for the tests and for looking into it. */
  get playing(): string { return !this.on ? 'standing' : this.clip ? `${this.mirror ? '-' : '+'}${this.i.toFixed(1)}` : 'stride'; }
  get speed() { return Math.hypot(this.go.x, this.go.z); }
  get recorded() { return this.on && this.clip; }
  land(foot: number, x: number, z: number, a: number, v: number, toes = false) { this.landed.push({ foot, x, z, a, v, ...(toes ? { toes } : {}) }); if (this.landed.length > 8) this.landed.shift(); }
  /** Down tools: whatever it is you do next, it isn't walking. */
  stop() { this.on = false; this.clip = false; this.was = null; this.go.x = this.go.z = 0; }

  /**
   * One frame on: `me` is where you are now and face, `speed` how fast you're going. Off it goes from where the `feet` are standing.
   * Gives how the body is to be, or null when you're standing.
   */
  step(dt: number, me: Spot, G: Going, C: Carry, standing: () => { x: number; z: number; a: number; y: number; heel: number }[]): Pose | null {
    if (this.was && Math.hypot(me.x - this.was.x, me.z - this.was.z) > 1.4) this.stop(); // (somewhere else all at once)
    const was = this.was ?? me, vx = (me.x - was.x) / Math.max(dt, 0.001), vz = (me.z - was.z) / Math.max(dt, 0.001), e = 1 - Math.exp(-dt * 30);
    if (dt > 0) { this.go.x += (vx - this.go.x) * e; this.go.z += (vz - this.go.z) * e; }
    this.was = { ...me }; const v = Math.hypot(this.go.x, this.go.z);
    if (!this.on) {
      if (!G.on) return null;
      this.on = true; this.clip = false; this.since = 9; this.ph = 0; this.stretch = this.rate = 1; this.slow = 0;
      standing().forEach((f, k) => { Object.assign(this.feet[k], blank(), f, { held: f.y < 0.02 }); });
    }
    this.since += dt; this.slow = G.on || v > 0.25 ? 0 : this.slow + dt;
    // Something else is asked of you, or it's time to look again.
    const W = walks(), jolt = G.on !== this.meant || Math.abs(turnBetween(this.facing, me.yaw)) > 0.5; this.meant = G.on;
    const over = this.clip && !!W && this.i >= W.end[Math.floor(this.i)] - 0.5;
    if (jolt || (over && !this.slow) || (this.since > SEARCH && !this.slow)) this.look(me, G, C, v, over, jolt);
    // On with it.
    if (this.clip && W) {
      const V = W.going(this.i, this.mirror), vc = Math.hypot(V.x, V.z), r = vc < 0.3 ? (v > 0.5 ? 1.8 : 1) : v / vc, rate = clamp(r > 1 ? r ** 0.8 : r ** 0.4, 0.75, 2.1), k = 1 - Math.exp(-dt * 14);
      this.rate += (rate - this.rate) * k; this.stretch += (clamp(vc < 0.3 ? 1 : r / rate, 0.55, 1.6) - this.stretch) * k;
      this.i = Math.min(W.end[Math.floor(this.i)], this.i + dt * W.fps * this.rate); this.ph += cadence(Math.max(0.5, v), C.load) * Math.PI * dt;
    } else this.ph += this.beat(v, C) * dt;
    this.tread(dt, me, C, v);
    // Come to rest: with both feet down, and nowhere to go.
    if (!G.on && this.slow > 0 && this.feet.every((f) => f.held && f.y < 0.012) && (!this.clip || !W || this.slow > 0.35 || Math.hypot(W.going(this.i, this.mirror).x, W.going(this.i, this.mirror).z) < 0.15)) { this.stop(); return null; }
    return this.give(dt, me, C, v, this.body(v, C));
  }

  /** How quickly you go round your stride, radians a second. */
  private beat(v: number, C: Carry) { return cadence(Math.max(0.5, v), C.load) * Math.PI * C.pace * (C.limp ? limpRate(Math.floor(this.ph / (Math.PI / 2)) % 4) : 1); }
  private body(v: number, C: Carry): Pose {
    const W = walks();
    if (this.clip && W) {
      const p = W.pose(this.i, this.mirror, this.pose); for (const [k, [by, plus]] of Object.entries(EASE) as [keyof Pose, [number, number]][]) p[k] = p[k] * by + plus;
      p.px *= 0.9; const hang = clamp(0.55 + 0.22 * v); p.eL *= hang; p.eR *= hang; return p; // (going slowly, the arms hang)
    }
    const g = bodyAt(this.ph / (Math.PI * 2) - 0.25, Math.max(0.5, v), C.pace, C.load), { L, R } = g;
    return Object.assign(this.pose, { px: g.px, py: g.py, pz: 0, pyaw: g.pyaw, ppitch: g.ppitch, proll: g.proll, lean: g.lean, twist: g.twist, roll: g.roll, nod: 0, turn: 0, sL: L.s, oL: L.o, eL: L.e, iL: L.i, sR: R.s, oR: R.o, eR: R.e, iR: R.i }) as Pose;
  }
  /** Where a foot would be in your stride at a point of it, from you as you face, going `vx`, `vz` that way. */
  private stride(ph: number, foot: number, v: number, dx: number, dz: number, C: Carry): Sole {
    const p = ((ph / (Math.PI * 2) - 0.25 - foot * 0.5) % 1 + 1) % 1, u = Math.max(0.5, v), run = running(u, C.load), f = footAt(p, u, C.deep, C.pace, C.load), s = foot ? 1 : -1, bad = C.limp && !foot ? 0.7 : 1, side = s * (C.shoes ? mix(0.125, 0.115, run) : mix(0.07, 0.04, run));
    return { x: side - dx * f.z * bad, z: -dz * f.z * bad, y: f.y * bad, heel: f.heel * bad, a: -0.06 * s, down: f.down };
  }
  private wanted(foot: number, me: Spot, C: Carry, v: number): Sole {
    const c = Math.cos(me.yaw), s = Math.sin(me.yaw), W = walks(), n = Math.max(v, 0.3), gx = (this.go.x * c - this.go.z * s) / n, gz = (this.go.x * s + this.go.z * c) / n;
    if (!this.clip || !W) return this.stride(this.ph, foot, v, v < 0.3 ? 0 : gx, v < 0.3 ? -1 : gz, C);
    const p = W.sole(this.i, this.mirror, foot), k = this.stretch, wide = (foot ? 1 : -1) * (C.shoes ? 0.05 : 0);
    // Shorter or longer along the way they go, and no narrower for it.
    const V = W.going(this.i, this.mirror), l = Math.hypot(V.x, V.z), ux = l > 0.3 ? V.x / l : 0, uz = l > 0.3 ? V.z / l : -1, along = p.x * ux + p.z * uz;
    p.heel = Math.max(-0.45, p.heel); p.x += ux * along * (k - 1) + wide; p.z += uz * along * (k - 1); if (!p.down) p.y = p.y * mix(1, 0.75, clamp(C.load)) + C.deep * 0.13 * clamp(p.y / 0.06) + 0.012; return p;
  }

  /** Where a foot's wanted over the map, `later` seconds on. */
  private aim(foot: number, me: Spot, C: Carry, v: number, later = 0): Sole {
    const i = this.i, ph = this.ph, W = walks(); if (later) { if (this.clip && W) this.i = Math.min(W.end[Math.floor(i)], i + later * W.fps * this.rate); else this.ph += this.beat(v, C) * later; }
    const w = this.wanted(foot, me, C, v), c = Math.cos(me.yaw), s = Math.sin(me.yaw), x = w.x, z = w.z; this.i = i; this.ph = ph;
    w.x = me.x + this.go.x * later + x * c + z * s; w.z = me.z + this.go.z * later + z * c - x * s; w.a += me.yaw; return w;
  }
  /** How long it is till a foot's down again. */
  private till(foot: number, me: Spot, C: Carry, v: number) { let t = 0.04; while (t < 0.5 && !this.aim(foot, me, C, v, t).down) t += 0.04; return t; }
  /** A foot goes on from how it is, and how it's moving, into what's wanted of it. */
  private lift(f: Foot, k: number, me: Spot, C: Carry, v: number) {
    const a = this.aim(k, me, C, v), b = this.aim(k, me, C, v, 0.02), g = f.go, K = f.held ? 0.5 : 1; f.wide = 0; f.held = false; // (off the ground it's away at once)
    f.soon = this.till(k, me, C, v);
    f.left = [f.x - a.x, f.z - a.z, turnBetween(a.a, f.a), f.y - a.y, f.heel - a.heel]; f.slip = [(g[0] - (b.x - a.x) / 0.02) * K, (g[1] - (b.z - a.z) / 0.02) * K, g[2], g[3] - (b.y - a.y) / 0.02, g[4] - (b.heel - a.heel) / 0.02].map((u, n) => clamp(u, n < 2 ? -9 : -5, n < 2 ? 9 : 5));
  }
  /** Each foot: held where it came down while it bears you, and in the air on its way from where it left to where it's wanted. */
  private tread(dt: number, me: Spot, C: Carry, v: number) {
    const F = this.feet, out = (f: Foot, k: number) => (k ? 1 : -1) * ((f.x - me.x) * Math.cos(me.yaw) - (f.z - me.z) * Math.sin(me.yaw)); // (how far out to its own side)
    F.forEach((f, k) => {
      const w = this.aim(k, me, C, v), was = [f.x, f.z, f.a, f.y, f.heel]; if (this.slow > 0.35) { w.down = true; w.y = 0; w.heel = 0; }
      const told = () => { if (dt > 0) f.go = [(f.x - was[0]) / dt, (f.z - was[1]) / dt, turnBetween(was[2], f.a) / dt, (f.y - was[3]) / dt, (f.heel - was[4]) / dt]; }; f.since += dt;
      if (f.held) {
        // Let go when it's lifted; or when you've gone further from it than a leg is long.
        const far = Math.hypot(f.x - w.x, f.z - w.z), other = F[1 - k];
        if (!w.down || (far > 0.1 && (this.low[0] > 0.09 || this.short(f, k, me, 0) > 0.07)) || ((far > 0.34 || !this.clip && out(f, k) > 0.21) && other.held && other.since > 0.06)) { this.lift(f, k, me, C, v); f.since = 0; }
        else { f.left[4] *= Math.exp(-dt * 25); 
          // Left further behind than it was in the recording, its heel comes up the more.
          let tip = 0; const behind = (f.x - me.x) * Math.sin(me.yaw) + (f.z - me.z) * Math.cos(me.yaw), h = w.heel + f.left[4]; if (behind > 0.2) while (h + tip < 0.9 && this.short(f, k, me, 0.03, 0.9, h + tip) > 0) tip += 0.05;
          f.tip = spring(dt, f.tip, tip, 30); f.heel = h + f.tip[0]; f.y *= Math.exp(-dt * 30); const wrung = turnBetween(f.a, w.a); f.a += Math.sign(wrung) * Math.max(0, Math.abs(wrung) - 0.9) * (1 - Math.exp(-dt * 20)); told(); return; }
      }
      // What's left of how it was is gone by the time it's to come down.
      f.soon = Math.max(0, f.soon - dt); const L = f.left, U = f.slip, r = clamp(w.down ? 24 : 5 / Math.max(0.05, f.soon + dt), 12, clamp(4.5 / Math.hypot(L[0], L[1]), 13, 24)), e = Math.exp(-r * dt); for (let n = 0; n < 5; n++) { const j = U[n] + r * L[n]; L[n] = (L[n] + j * dt) * e; U[n] = (U[n] - j * r * dt) * e; }
      const off = Math.hypot(L[0], L[1]), hop = smooth(f.since / 0.1) * Math.min(0.07, off * 0.35); // (called a long way across, it's lifted, not dragged)
      f.x = w.x + L[0]; f.z = w.z + L[1]; f.a = w.a + L[2]; const at = k ? 1 : -1, by = f.wide += (at * Math.min(Math.abs(keepOff(f.x, f.z, f.a, F[1 - k], me.yaw, at)), Math.max(0, 0.34 - out(f, k))) - f.wide) * (1 - Math.exp(-dt * WIDE)); f.x += by * Math.cos(me.yaw); f.z -= by * Math.sin(me.yaw); f.y = Math.max(hop, w.y + L[3]); f.heel = w.heel + L[4]; told();
      if (w.down && f.y < 0.06 && off < 0.2 && f.since > 0.08) { f.held = true; f.since = 0; f.tip = [0, 0]; f.left[4] = f.heel - w.heel; this.land(k, f.x, f.z, f.a, v); }
    });
  }
  /** How much lower the hips must be than `high` for a leg to come to its foot from where you'll be `later` seconds on. */
  private short(f: Foot, k: number, me: Spot, later: number, high = 0.92, heel = f.heel): number {
    const h = Math.max(0, heel), c = Math.cos(h), s = Math.sin(h), on = BALL[1] - BALL[1] * c + BALL[0] * s, side = k ? 0.09 : -0.09;
    const x = f.x - Math.sin(f.a) * on - me.x - this.go.x * later - side * Math.cos(me.yaw), z = f.z - Math.cos(f.a) * on - me.z - this.go.z * later + side * Math.sin(me.yaw), y = f.y + ANKLE - BALL[0] + BALL[0] * c + BALL[1] * s;
    const d = x * x + z * z; return high - y - HIP - Math.sqrt(Math.max(0.05, (LEG * 0.998) ** 2 - d)) - 0.03 * smooth((Math.sqrt(d) / LEG - 0.35) / 0.3);
  }
  /** The hips give in good time for a leg that would come up short, and come up again after it. */
  private give(dt: number, me: Spot, C: Carry, v: number, p: Pose) {
    let need = 0; this.feet.forEach((f, k) => {
      if (f.held) for (let t = 0; t < 0.11; t += 0.05) { const w = this.aim(k, me, C, v, t); if (t && !w.down) break; need = Math.max(need, this.short(f, k, me, t, p.py, Math.max(f.heel, w.heel + f.tip[0]))); }
    });
    this.low = spring(dt, this.low, Math.min(0.25, need), 22); p.py -= this.low[0]; return p;
  }
  private low: [number, number] = [0, 0];

  /** Finds what to do next: the most like what you're about, of your own stride at every point of it and everything recorded. */
  private look(me: Spot, G: Going, C: Carry, v: number, must: boolean, jolt: boolean) {
    this.since = 0; this.facing = me.yaw;
    const W = walks(), c = Math.cos(me.yaw), s = Math.sin(me.yaw), to = G.ahead(), q = QUERY, F = this.feet, local = (x: number, z: number): [number, number] => [x * c - z * s, x * s + z * c];
    const end = to[to.length - 1], mid = to[0], fast = Math.max(v, Math.hypot(end.x - mid.x, end.z - mid.z) / (SOON[SOON.length - 1] - SOON[0])), small = Math.min(1, FASTEST / Math.max(0.1, fast * 0.9));
    // (Feet fly by at twice your own speed: how much that counts for goes by it.)
    const fly = small / (1 + 0.35 * fast);
    F.forEach((f, k) => { const [x, z] = local(f.x - me.x, f.z - me.z), u = f.held ? [0, 0] : local(f.go[0], f.go[1]); q.set([x * small, z * small, f.y, u[0] * fly, u[1] * fly], k * 5); });
    const [gx, gz] = local(this.go.x, this.go.z); q[10] = gx * small; q[11] = gz * small;
    to.forEach((p, k) => { const [x, z] = local(p.x - me.x, p.z - me.z); q[12 + k * 4] = x * small; q[13 + k * 4] = z * small; q[14 + k * 4] = turnBetween(me.yaw, p.yaw); });
    const near = to[to.length - 2]; q[FACTS - 1] = Math.hypot(end.x - near.x, end.z - near.z) / (SOON[SOON.length - 1] - SOON[SOON.length - 2]) * small;
    // Your stride: straight on at the speed you'll be going, from each point of it.
    let best = Infinity, ph = 0, clip = -1; const T = TRY, u = Math.max(0.5, fast), sc = 0.02, now = this.clip ? -1 : this.ph, dir = v > 0.3 ? [gx / v, gz / v] : [0, -1];
    const steady = Math.abs(fast - v) < 0.12 * v + 0.1 && Math.abs(q[22]) < 0.12 && Math.hypot(dir[0], dir[1] + 1) < 0.2, lean = !G.on ? PULLUP : steady ? STEADY : STRIDE;
    if (fast > 0.35) for (let n = now < 0 ? 0 : -1; n < (now < 0 || jolt ? PHASES : 0); n++) { // (once you're in your stride you keep to it)
      const at = n < 0 ? now : n / PHASES * Math.PI * 2, rate = cadence(u, C.load) * Math.PI * C.pace;
      for (let k = 0; k < 2; k++) { const a = this.stride(at, k, u, dir[0], dir[1], C), b = this.stride(at + rate * sc, k, u, dir[0], dir[1], C); T[k * 5] = a.x * small; T[k * 5 + 1] = a.z * small; T[k * 5 + 2] = a.y; T[k * 5 + 3] = a.down ? 0 : ((b.x - a.x) / sc + dir[0] * u) * fly; T[k * 5 + 4] = a.down ? 0 : ((b.z - a.z) / sc + dir[1] * u) * fly; }
      T[10] = dir[0] * u * small; T[11] = dir[1] * u * small; SOON.forEach((t, k) => { T[12 + k * 4] = dir[0] * u * t * small; T[13 + k * 4] = dir[1] * u * t * small; T[14 + k * 4] = 0; }); T[FACTS - 1] = u * small;
      const d = apart(q, T, 0, 1, best) * lean * (n < 0 ? KEEP : now < 0 ? 1 : 2); if (d < best) { best = d; ph = at; clip = -1; }
    }
    if (W && !C.limp) {
      const at = Math.floor(this.i) + (this.mirror ? W.n : 0);
      if (this.clip && !must) { const d = apart(q, W.facts, at * FACTS, fly / small, best) * KEEP; if (d < best) { best = d; clip = at; } }
      for (let j = 0, n = W.n * 2; j < n; j++) {
        const i = j % W.n; if (W.end[i] - i < (G.on ? 20 : 8)) continue; // (what it has to tell of what comes next is soon over)
        const d = apart(q, W.facts, j * FACTS, fly / small, best); if (d < best) { best = d; clip = j; }
      }
      if (clip >= 0) {
        const i = clip % W.n, m = clip >= W.n; if (this.clip && m === this.mirror && Math.abs(i - this.i) < 4 && W.end[i] === W.end[Math.floor(this.i)] && !must) return; // it's what's being played
        this.take(() => { this.clip = true; this.i = i; this.mirror = m; this.rate = 1; this.stretch = clamp(1 / small, 0.6, 1.6); }, me, C, v); return;
      }
    }
    if (this.clip) this.take(() => { this.clip = false; this.ph = ph; }, me, C, v); else if (best < Infinity && Math.abs(turnBetween(ph, this.ph)) > 0.9) this.take(() => { this.ph = ph; }, me, C, v);
  }
  /** Something new takes over. The feet in the air go on from where they are. */
  private take(change: () => void, me: Spot, C: Carry, v: number) {
    change(); this.turn++; this.feet.forEach((f, k) => { if (f.held) f.left[4] = f.heel - f.tip[0] - this.aim(k, me, C, v).heel; else this.lift(f, k, me, C, v); });
    // And how the new one's moving, for the body to go from the one to the other.
    const W = walks(), i = this.i, ph = this.ph, a = { ...this.body(v, C) }; if (this.clip && W) this.i = Math.min(W.end[i], i + 0.03 * W.fps * this.rate); else this.ph += this.beat(v, C) * 0.03;
    const b = this.body(v, C); for (const k of BODY) this.flow[k] = (b[k] - a[k]) / 0.03; this.i = i; this.ph = ph;
  }
}
/**
 * How far out a foot on its way has to keep (metres, along your right) so that neither it nor its leg goes through the other: a boot's width
 * beside any part of that one, and less the further ahead of it or behind it goes. `side`: 1 for the right foot.
 */
export function keepOff(x: number, z: number, a: number, other: { x: number; z: number; a: number }, yaw: number, side: number): number {
  const c = Math.cos(yaw), s = Math.sin(yaw), ma = Math.sin(a), mc = Math.cos(a), oa = Math.sin(other.a), oc = Math.cos(other.a); let over = 0;
  for (const p of BOOT) for (const q of BOOT) { const dx = x - ma * p - other.x + oa * q, dz = z - mc * p - other.z + oc * q; over = Math.max(over, CLEAR - Math.max(0, Math.abs(dx * s + dz * c) - 0.05) * 1.2 - side * (dx * c - dz * s)); }
  return side * (over > 0.03 ? over - 0.015 : over * over / 0.06);
}
/** A boot from the ankle forward: its heel, its middle, its ball and its tip; and how far apart two go (metres). */
const BOOT = [-0.05, 0.045, 0.135, 0.21], CLEAR = 0.12, WIDE = 70;
const blank = (): Foot => ({ x: 0, z: 0, a: 0, y: 0, heel: 0, held: true, since: 9, go: [0, 0, 0, 0, 0], left: [0, 0, 0, 0, 0], slip: [0, 0, 0, 0, 0], soon: 0, tip: [0, 0], wide: 0 });
const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
const spring = (dt: number, [x, v]: [number, number], to: number, r: number): [number, number] => { const o = x - to, j = v + r * o, e = Math.exp(-r * dt); return [to + (o + j * dt) * e, (v - j * r * dt) * e]; };
/** From the ankle to the ball of the foot, how high the ankle stands, and from where the legs hang up to the hips' middle (figure.json). */
const LEG = 0.826, BALL = [0.07, 0.135], ANKLE = 0.1, HIP = 0.025;
const QUERY = new Float32Array(FACTS), TRY = new Float32Array(FACTS);
const W2 = (() => { const w = new Float32Array(FACTS); for (const k of [0, 5]) w.set([WEIGH.foot, WEIGH.foot, WEIGH.high, WEIGH.step, WEIGH.step], k); w[10] = w[11] = WEIGH.go; SOON.forEach((_, k) => w.set([WEIGH.at[k], WEIGH.at[k], WEIGH.face[k], 0], 12 + k * 4)); w[FACTS - 1] = WEIGH.pace; return w.map((x) => x * x); })();
/** How unlike two sets of facts are (`fly`: what's to be made of how the second's feet move); given up once it's past `most`. */
function apart(q: Float32Array, a: Float32Array, at: number, fly: number, most: number): number {
  let d = 0; for (let k = 10; k < FACTS; k++) { const x = q[k] - a[at + k]; d += x * x * W2[k]; }
  if (d >= most) return d;
  for (let k = 0; k < 10; k++) { const x = q[k] - a[at + k] * (k % 5 > 2 ? fly : 1); d += x * x * W2[k]; }
  return d;
}
