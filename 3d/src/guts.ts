/**
 * What dressing a deer or a moose leaves (#295): the paunch and the coils of the gut in a heap beside it, in snow that's trodden and bloody, which
 * shrinks and goes grey till it's gone on the third day; and the steam that comes off a warm kill, and off you opening it, in cold air. The ravens
 * come down to it when you've gone off.
 */
import * as THREE from 'three';
import * as B from '../../src/sim/balance';
import type { Game } from '../../src/sim/game';
import { lastBigGame } from '../../src/game/camp-stores';
import type { Creature } from './beasts';
import { Wet, type Raw } from './hides3d';
import { PUFF, type Puffs } from './fx';
import { stain } from './kill';
import { Build, S, clamp, dispose, ease, mix, rand } from './kit';

type V = [number, number, number];
type Big = 'deer' | 'moose';

/** How a kill on this tile lies (kill.ts), and so which way its belly faces: the turn it's laid at. */
export const lieOf = (x: number, y: number) => x * 1.7 + y + 0.4;
/** Where the heap is (tiles): pulled clear of the belly, to the side of where you knelt, on the tile it was dressed on, wherever the rest of it has been dragged since. */
export function gutsAt(t: { x: number; y: number }, kind: Big): { x: number; y: number } {
  const a = lieOf(t.x, t.y) + 0.75, far = (kind === 'moose' ? 1.75 : 1.15) / S; return { x: t.x + 0.5 + Math.cos(a) * far, y: t.y + 0.5 - Math.sin(a) * far };
}
const memo: { last: unknown; kind: Big } = { last: undefined, kind: 'deer' };
/** What it came out of: what lies there, or the last you took. */
export function gutsKind(g: Game): Big {
  const s = g.s, last = s.log[s.log.length - 1]; if (s.carcass) return s.carcass.kind === 'moose' ? 'moose' : 'deer';
  if (last !== memo.last || !last) { memo.last = last; memo.kind = lastBigGame(s.log) ?? 'deer'; } return memo.kind; // (a long log stops getting longer)
}
/** How far gone it is, in half days, 0 to twice B.GUTS_DAYS. */
export const gutsAge = (day: number, hour: number, since: number) => clamp(Math.floor((day - since + (hour - 12) / 24) * 2 + 0.5), 0, B.GUTS_DAYS * 2);

/** How strongly a kill steams, 0..1: by the air (°F), how long it's been down (minutes), and whether it's still whole in its hide, opened, or being opened now. */
export function steamOf(air: number, mins: number, as: 'whole' | 'opened' | 'opening'): number {
  const cold = ease(52, 18, air); if (as === 'opening') return cold * mix(1, 0.6, ease(180, 420, mins)); // it's warm inside for hours
  return cold * (as === 'whole' ? 0.5 * (1 - ease(40, 90, mins)) : 0.8 * (1 - ease(60, 260, mins)));
}

/** The heap itself, about its middle on the ground. `k`: 0 fresh, 1 all but gone. `size`: 1 for a deer. */
export function gutHeap(b: Build, mat: Raw, size: number, k: number) {
  const r = rand(295), grey = (c: string, g = '#3b3835') => new THREE.Color(c).lerp(new THREE.Color(g), Math.min(1, k * 1.15)), s = size * (1 - 0.42 * k), flat = 1 - 0.38 * k, wet = clamp(1 - k * 1.7), o = new Wet(b, mat, wet, 0.5);
  // The paunch, taut with what it ate, sagging where it meets the snow; and the lesser stomachs against it.
  const sac = (at: V, half: V, c: string, turn: number, lump: number, seed: number) => {
    const g = new THREE.SphereGeometry(1, 26, 18), p = g.attributes.position, col = new Float32Array(p.count * 3), t = new THREE.Color(), low = new THREE.Color('#2e0f0d').lerp(new THREE.Color('#3b3835'), k);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + lump * (Math.sin(x * 4.1 + seed) * Math.sin(z * 3.3 + seed * 2) + 0.6 * Math.sin(y * 5 + x * 3 + seed)) - 0.09 * Math.exp(-(((x * 0.8 + z * 0.5) / 0.11) ** 2)); // creased across the middle, as a paunch is
      p.setXYZ(i, x * f, (y < 0 ? y * 0.62 : y) * f, z * f);
      t.copy(grey(c)).lerp(low, ease(0.35, -0.3, y + 0.25 * Math.sin(x * 5 + z * 4 + seed)) * 0.85).multiplyScalar(0.86 + 0.3 * (0.5 + 0.5 * Math.sin(x * 6.3 + seed) * Math.cos(z * 7.1 + y * 3))); col.set([t.r, t.g, t.b], i * 3); // bloody where it lies, a skin over it thinner in places
    }
    g.computeVertexNormals(); g.scale(half[0] * s, half[1] * s * flat, half[2] * s).rotateY(turn).translate(at[0] * s, at[1] * s * flat, at[2] * s); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.add(g, 0xffffff);
  };
  sac([0, 0.1, 0], [0.31, 0.175, 0.235], '#55503c', 0.5, 0.085, 1.3); sac([0.25, 0.07, 0.12], [0.145, 0.105, 0.115], '#57432f', -0.4, 0.06, 2.9); sac([-0.2, 0.06, 0.18], [0.12, 0.085, 0.09], '#4a2521', 0.9, 0.08, 4.4);
  // The gut, in loops that slid down off it.
  const loops = (n: number, thick: number, c: string, cx: number, cz: number, wide: number, seed: number) => {
    const q = rand(seed), pts: THREE.Vector3[] = []; for (let i = 0; i <= n; i++) { const a = i * 0.93 + q() * 0.5, d = wide * (0.62 + 0.36 * Math.sin(i * 0.57 + seed) + 0.08 * q()); pts.push(new THREE.Vector3((cx + Math.cos(a) * d) * s, (thick * 0.7 + 0.075 * (1 - d / wide) + (0.5 + 0.5 * Math.sin(i * 1.7 + seed)) * thick * 2.1) * s * flat, (cz + Math.sin(a) * d * 0.8) * s)); }
    const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), g = new THREE.TubeGeometry(path, n * 4, thick * s, 6), p = g.attributes.position, rings = n * 4 + 1;
    for (let j = 0; j < rings; j++) { const at = path.getPointAt(j / (rings - 1)), f = 1 + 0.16 * Math.sin(j * 1.9 + seed) + 0.1 * Math.sin(j * 0.7); for (let i = 0; i < 7; i++) { const m = j * 7 + i; p.setXYZ(m, at.x + (p.getX(m) - at.x) * f, Math.max(0.004, at.y + (p.getY(m) - at.y) * f), at.z + (p.getZ(m) - at.z) * f); } }
    g.computeVertexNormals(); o.add(g, grey(c));
  };
  loops(38, 0.0175, '#7c5047', -0.06, 0.31, 0.21, 11); loops(20, 0.024, '#5a423a', 0.3, 0.25, 0.15, 23); if (k < 0.7) loops(20, 0.016, '#8a5c50', -0.33, 0.1, 0.13, 37);
  // Dark blood set in the hollows, and the lacy fat that held it all.
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = 0.24 + r() * 0.2; sac([Math.cos(a) * d, 0.012, Math.sin(a) * d], [0.05 + r() * 0.05, 0.022, 0.04 + r() * 0.04], i % 2 ? '#3d0c0a' : '#541512', r() * 3, 0.12, i); }
  for (let i = 0; i < 4 && k < 0.6; i++) { const a = 1.1 + i * 0.7 + r() * 0.3, d = 0.2 + r() * 0.08; sac([Math.cos(a) * d, 0.09 + r() * 0.05, Math.sin(a) * d], [0.055, 0.02, 0.04], '#a08d74', r() * 3, 0.2, i + 7); }
}

/** The heap, its snow, and the steam. All of it goes with what's in the run. */
export class Guts {
  readonly group = new THREE.Group();
  private key = ''; private heap: THREE.Object3D | null = null; private snow: THREE.Mesh | null = null;
  private owed = 0; private seen: { x: number; y: number; at: number } | null | undefined; private kind: Big = 'deer';
  constructor(private g: Game, private mat: Raw, private floor: (x: number, y: number) => number) {}
  /** The heap's middle (tiles), or null. */
  get at() { const t = this.g.s.guts; return t ? gutsAt(t, this.kind) : null; }

  /** `rev`: changes when the ground or what the wind has laid on it does. */
  update(rev: string) {
    const g = this.g, t = g.s.guts; if (t && !this.key) this.kind = gutsKind(g);
    if (this.seen === undefined) this.seen = null; // there when the run was opened: not fresh
    else if (t && (this.seen?.x !== t.x || this.seen.y !== t.y) && this.key === '') { this.seen = { x: t.x, y: t.y, at: g.s.minute }; this.kind = gutsKind(g); }
    const age = t ? gutsAge(g.day, g.hour, t.day) : 0, key = t ? `${t.x},${t.y},${this.kind},${age},${rev}` : '';
    if (key === this.key) return;
    this.key = key; this.clear(); if (!t) { this.seen = null; return; }
    const big = this.kind === 'moose' ? 1.62 : 1, k = age / (B.GUTS_DAYS * 2), p = gutsAt(t, this.kind), y = this.floor(p.x, p.y), b = new Build(); gutHeap(b, this.mat, big, k);
    this.heap = b.group(true, true); this.heap.position.set(p.x * S, y - 0.02, p.y * S); this.heap.rotation.y = lieOf(t.x, t.y) + 0.6;
    this.snow = stain(p.x * S, p.y * S, (big > 1 ? 2.0 : 1.4), 0.7 + t.x, (t.x * 7 + t.y * 3) % 40, this.floor, { trod: 1, old: k });
    this.group.add(this.heap, this.snow);
  }
  /** `doing`: the job in hand, `near`: how far off to bother (metres), `col`: the steam's colour, `thin`: how much to save on it. */
  steam(dt: number, puffs: Puffs, doing: string | null, col: [number, number, number], thin: number) {
    const g = this.g, s = g.s, c = s.carcass, m = s.minute; if (s.exit) return;
    const put = (x: number, y: number, wide: number, high: number, k: number) => {
      if (k < 0.03 || Math.hypot(x - s.x, y - s.y) * S > 30) return;
      for (this.owed += dt * (2 + 6 * k) * (1 - thin); this.owed > 1; this.owed--) {
        const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * wide, px = x * S + Math.cos(a) * d, pz = y * S + Math.sin(a) * d;
        puffs.add(px, this.floor(px / S, pz / S) + high * (0.5 + Math.random() * 0.5), pz, (Math.random() - 0.5) * 0.12, 0.2 + 0.24 * Math.random() + 0.12 * k, (Math.random() - 0.5) * 0.12, 2.2 + Math.random() * 1.6, 0.13, 0.5 + 0.45 * k, 0.3 + 0.4 * k, col, -0.02, PUFF.wisp);
      }
    };
    if (c) { const big = c.kind === 'moose', opening = doing === 'dress' || doing === 'skin' || doing === 'haul', k = steamOf(g.air, m - (c.at ?? -1e9), opening ? 'opening' : c.whole ? 'whole' : 'opened'), a = lieOf(c.x, c.y), off = (big ? 0.35 : 0.2) / S; put(c.x + 0.5 + Math.cos(a) * off, c.y + 0.5 - Math.sin(a) * off, big ? 0.7 : 0.42, big ? 0.6 : 0.34, k * (big ? 1 : 0.8)); }
    const h = this.at; if (h && this.seen) put(h.x, h.y, this.kind === 'moose' ? 0.4 : 0.25, this.kind === 'moose' ? 0.45 : 0.28, steamOf(g.air, m - this.seen.at + 20, 'opened'));
  }
  private clear() { if (this.heap) dispose(this.heap); if (this.snow) { this.snow.removeFromParent(); this.snow.geometry.dispose(); (this.snow.material as THREE.Material).dispose(); } this.heap = this.snow = null; }
  dispose() { this.clear(); this.group.removeFromParent(); }
}

// ---------- The ravens at it ----------

/** One of the ravens over a kill: how far down it is (0 circling, 1 on the ground), whether it means to be, and its place there. */
export interface Down { low: number; want: boolean; wait: number; spot: number; hop: number; yaw: number; peck: number }
export const settled = (i: number): Down => ({ low: 0, want: false, wait: 3 + i * 5, spot: i * 2.3, hop: 0, yaw: i, peck: 0 });
/** Tiles: they come down once you're this far off, and go up when you're this near. */
export const SHY = { land: 7, up: 4.4 } as const;
/** Steps one on its way down or up. True while it's on the ground. */
export function comeDown(d: Down, dt: number, away: number, roll: () => number): boolean {
  d.wait -= dt;
  if (away < SHY.up) { d.want = false; d.wait = Math.max(d.wait, 3 + roll() * 4); }
  else if (d.wait <= 0) { if (!d.want && away > SHY.land) { d.want = true; d.spot += 0.8 + roll() * 2; d.wait = 16 + roll() * 26; } else { d.want = false; d.wait = 7 + roll() * 10; } }
  d.low = clamp(d.low + dt * (d.want ? 0.2 : -0.42));
  if (d.low < 1) { d.hop = 0; return false; }
  d.peck -= dt; d.hop = Math.max(0, d.hop - dt * 4.5);
  if (d.peck <= 0) { d.peck = 0.35 + roll() * 1.2; if (roll() < 0.18) { d.hop = 1; d.spot += (roll() - 0.5) * 0.9; } }
  return true;
}
/** Where it is, about a heap at (x, y): `a`, `r` its place on the circle it flies. Tiles, and metres over the ground. */
export function perch(d: Down, a: number, r: number, high: number, wide: number): { dx: number; dy: number; h: number } {
  const e = d.low * d.low * (3 - 2 * d.low), t = a * (1 - e) + d.spot * e; return { dx: Math.cos(t) * mix(r, wide, e), dy: Math.sin(t) * mix(r, wide, e), h: high * (1 - e) + Math.sin(d.hop * Math.PI) * 0.1 };
}
/** How high a raven stands: its own middle is that of a bird on the wing, for it was made to be seen up there. */
const LEGS = 0.155;
/** What it's made without: its legs, and its wings laid along its back, for while it's down. One will do for them all. */
export function ravenLegs(mat: Raw): THREE.Object3D {
  const b = new Build(), o = new Wet(b, mat, 0.25, 0.5), m = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
  for (const u of [-1, 1]) {
    o.add(new THREE.SphereGeometry(1, 10, 8).scale(0.021, 0.05, 0.19), '#0b0a0a', m(u * 0.054, 0.018, 0.085, 0.09, u * -0.13, u * 0.25)); o.add(new THREE.ConeGeometry(0.028, 0.2, 6).scale(0.4, 1, 1), '#080808', m(u * 0.026, 0.0, 0.27, Math.PI / 2 + 0.05, 0, u * 0.1));
    o.add(new THREE.CylinderGeometry(0.02, 0.007, 0.06, 6), '#0a0909', m(u * 0.032, -0.075, 0.01)); o.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.07, 5), '#131110', m(u * 0.034, -0.12, 0.004));
    for (const a of [-0.45, 0, 0.45, Math.PI]) o.add(new THREE.CylinderGeometry(0.002, 0.005, 0.05, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.025), '#131110', m(u * 0.034, -LEGS + 0.004, 0.004, 0, a));
  }
  return b.group(true, true);
}
/** Puts it there: wings beating hard as it comes in, folded once it's down, its bill in the meat. */
export function poseRaven(m: Creature, d: Down, at: { x: number; y: number }, a: number, r: number, wide: number, ground: number, dt: number, beat: number, face: (dx: number, dy: number) => number, legs?: THREE.Object3D) {
  const p = perch(d, a, r, 9 + r, wide), R = m.root, x0 = R.position.x, z0 = R.position.z, x = (at.x + p.dx) * S, z = (at.y + p.dy) * S, down = d.low >= 1, dx = x - x0, dz = z - z0;
  const want = down ? face(-p.dx, -p.dy) + Math.sin(d.spot * 5.3) * 0.55 : dx * dx + dz * dz > 1e-7 ? face(dx, dz) : R.rotation.y, off = Math.atan2(Math.sin(want - R.rotation.y), Math.cos(want - R.rotation.y));
  const eats = down && d.peck > 0.35 && d.hop <= 0, big = mix(1.3, 1.08, d.low), tip = down ? (eats ? -0.3 : 0.3) : d.low > 0.8 ? 0.45 : 0; if (legs) legs.visible = down;
  R.position.set(x, ground + p.h + LEGS * big * d.low, z); R.rotation.order = 'YXZ'; R.rotation.set(R.rotation.x + (tip - R.rotation.x) * Math.min(1, dt * 9), R.rotation.y + off * Math.min(1, dt * 6), down ? 0 : -0.2 * (1 - d.low)); R.scale.setScalar(big);
  if (down) { m.fly(0, 0, false); m.want.nod = eats ? -0.8 : -0.1; m.want.yaw = d.peck < 0.2 ? Math.sin(d.spot * 9) * 0.8 : 0; } else { m.want.nod = 0; m.want.yaw = 0; m.fly(beat, d.low > 0 ? 1.1 : ease(-0.1, 0.25, Math.sin(a * 3)), true, 0.08); }
  m.update(dt, 0);
}
