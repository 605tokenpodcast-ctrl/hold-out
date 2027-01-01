/**
 * What grows low gives way to whatever goes through it: you, an animal, the sled. Grass, herbs and reeds lie over out of its way, a bush's sprays and a spruce's low boughs are pushed aside, and once it has gone by
 * they swing back and quiver. Where a foot came down the grass stays half down for a while, so that you can see which way you came.
 *
 * It's a map of the ground round you (`CELL` a side, `N` of them, going round and round as you walk), which says for each spot which way and how far over what stands there is bent. Only the spots that are bent are
 * worked out, each a small spring; the corners of what grows look themselves up in it (`parted`, in ./wind.ts). What goes through comes from the shade each thing has under it (`footing`), so nothing new has to be told of it.
 */
import * as THREE from 'three';
import type { Patch } from './contact';

/** How much wider than the shade under it a body reaches: knees, elbows, a coat (metres). */
const AURA = 0.18;
const CELL = 0.25, N = 128, HALF = (N * CELL) / 2;
/** The furthest anything is bent over, radians; how high off the ground a thing can be and still touch what grows there (metres); and how far down trodden grass stays, as a share of that, and for how long (seconds till it's a third of it). */
const MOST = 1.15, CLEAR = 0.45, TRODDEN = 0.55, RISES = 40;
/** The springs: how stiff what's being pushed follows, and what's let go swings back (per second squared), and how soon that dies down (share of what would stop it dead). */
const PUSHED = 420, FREE = 88, DAMPED = 0.17;
/** One step of a picture map for each so many radians. */
const STEP = 0.01;

export const BRUSH = { pic: { value: null as THREE.DataTexture | null }, mid: { value: new THREE.Vector2(1e5, 1e5) } };
/** For the corners of what grows: which way it's bent over at a place (metres), and how far (its length, radians). Nothing at all outside the map. */
export const PARTED = `
  uniform sampler2D uParted; uniform vec2 uPartedAt;
  vec2 parted(vec2 p) { vec2 off = abs(p - uPartedAt); float in1 = 1.0 - smoothstep(${(HALF - 3).toFixed(1)}, ${(HALF - 1).toFixed(1)}, max(off.x, off.y)); return in1 <= 0.0 ? vec2(0.0) : in1 * (texture2D(uParted, p / ${(N * CELL).toFixed(1)}).xy * 255.0 - 128.0) * ${STEP.toFixed(3)}; }`;

/** A spot that's bent: where it is (cells), which way and how far, how fast that changes, how far down it's trodden, and where it's pushed to just now. */
interface Spot { i: number; j: number; x: number; z: number; vx: number; vz: number; rx: number; rz: number; tx: number; tz: number; on: boolean }
const wrap = (i: number) => ((i % N) + N) % N;

export class Brush {
  private spots = new Map<number, Spot>();
  private bytes = new Uint8Array(N * N * 2).fill(128);
  readonly pic = new THREE.DataTexture(this.bytes, N, N, THREE.RGFormat);
  constructor() { const t = this.pic; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; BRUSH.pic.value = t; }
  /** How many spots are bent just now. */
  get bent() { return this.spots.size; }
  /** Which way and how far over what stands at a place is (metres, radians). */
  at(x: number, z: number): { x: number; z: number } { const s = this.spots.get(wrap(Math.floor(z / CELL)) * N + wrap(Math.floor(x / CELL))); return s && s.i === Math.floor(x / CELL) && s.j === Math.floor(z / CELL) ? { x: s.x, z: s.z } : { x: 0, z: 0 }; }

  /** Each frame: `me`, the middle of the map (metres); `through`, whatever's on the ground. */
  update(dt: number, me: { x: number; z: number }, through: Iterable<Patch>) {
    BRUSH.mid.value.set(me.x, me.z); dt = Math.min(dt, 0.1);
    for (const p of through) this.push(p, me);
    if (!this.spots.size) return;
    const steps = Math.ceil(dt / 0.017), h = steps ? dt / steps : 0, rise = Math.exp(-dt / RISES), B = this.bytes;
    for (const [k, o] of this.spots) {
      const out = Math.max(Math.abs((o.i + 0.5) * CELL - me.x), Math.abs((o.j + 0.5) * CELL - me.z)) > HALF - CELL;
      o.rx *= rise; o.rz *= rise;
      const K = o.on ? PUSHED : FREE, D = 2 * Math.sqrt(K) * (o.on ? 0.9 : DAMPED), tx = o.on ? o.tx : o.rx, tz = o.on ? o.tz : o.rz;
      for (let n = 0; n < steps; n++) { o.vx += (K * (tx - o.x) - D * o.vx) * h; o.vz += (K * (tz - o.z) - D * o.vz) * h; o.x += o.vx * h; o.z += o.vz * h; }
      const gone = out || (!o.on && Math.abs(o.x) + Math.abs(o.z) + Math.abs(o.rx) + Math.abs(o.rz) < 0.02 && Math.abs(o.vx) + Math.abs(o.vz) < 0.05);
      B[k * 2] = gone ? 128 : byte(o.x); B[k * 2 + 1] = gone ? 128 : byte(o.z); if (gone) this.spots.delete(k); o.on = false; o.tx = o.tz = 0;
    }
    this.pic.needsUpdate = true;
  }

  private push(p: Patch, me: { x: number; z: number }) {
    if ((p.up ?? 0) > CLEAR || Math.abs(p.x - me.x) > HALF || Math.abs(p.z - me.z) > HALF) return;
    const c = Math.cos(p.turn), s = Math.sin(p.turn), r = Math.max(p.long, p.wide) + AURA, foot = Math.max(p.long, p.wide) < 0.35, long = foot ? p.long : p.long + AURA, wide = foot ? Math.max(p.wide, 0.2) : p.wide + AURA;
    for (let j = Math.floor((p.z - r) / CELL); j <= Math.floor((p.z + r) / CELL); j++) for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++) {
      const dx = (i + 0.5) * CELL - p.x, dz = (j + 0.5) * CELL - p.z, along = (dx * s + dz * c) / long, side = (dx * c - dz * s) / wide, q = Math.hypot(along, side); if (q >= 1) continue;
      const k = wrap(j) * N + wrap(i); let o = this.spots.get(k); if (o && (o.i !== i || o.j !== j)) o = undefined;
      if (!o) this.spots.set(k, o = { i, j, x: 0, z: 0, vx: 0, vz: 0, rx: 0, rz: 0, tx: 0, tz: 0, on: false });
      // Out of its way: off to the nearer side of it. What's right under it stays bent the way it was first pushed.
      let wx = (along / long) * s + (side / wide) * c, wz = (along / long) * c - (side / wide) * s; const l = Math.hypot(wx, wz) || 1, had = Math.hypot(o.x, o.z), keep = had > 0.15 ? 1 - ramp(0.15, 0.6, q) : 0;
      wx = (wx / l) * (1 - keep) + (keep && (o.x / had) * keep); wz = (wz / l) * (1 - keep) + (keep && (o.z / had) * keep);
      const over = MOST * ramp(1, 0.5, q); if (over > Math.hypot(o.tx, o.tz)) { o.tx = wx * over; o.tz = wz * over; } o.on = true;
      // It stays down under a foot, and leans where a body came through.
      const stays = MOST * TRODDEN * (foot ? ((p.up ?? 0) < 0.06 ? 1 : 0) : 0.5 * ramp(0.8, 0.5, q)), d = Math.hypot(o.tx, o.tz); if (d && stays > Math.hypot(o.rx, o.rz)) { o.rx = (o.tx / d) * stays; o.rz = (o.tz / d) * stays; }
    }
  }
  /** What's there now is gone: another place, or another day. */
  clear() { this.spots.clear(); this.bytes.fill(128); this.pic.needsUpdate = true; }
  dispose() { this.pic.dispose(); if (BRUSH.pic.value === this.pic) BRUSH.pic.value = null; }
}
const ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const byte = (v: number) => Math.min(255, Math.max(0, Math.round(128 + v / STEP)));
