/**
 * The moose to be seen in their winter yard (../../src/game/far-look.ts says how many there are, where and what they're about). They stand
 * and chew, pull at twigs, lie in their beds; they change places on foot, go off into the timber when they've heard you, and come out of it
 * again. Only to look at: they can't be tapped, and they aren't there while you hunt, when what you see is what you can shoot.
 */
import * as THREE from 'three';
import { mooseAbout, type Stander } from '../../src/game/far-look';
import type { Game } from '../../src/sim/game';
import { facing, type Animals } from './animals';
import { Creature, beastsReady } from './beasts';
import type { Patch } from './contact';
import { S, clamp } from './kit';
import type { Post } from './ways';

/** Tiles from you within which one that has turned up walks in instead of being there already, and how far back it comes from. */
const SEEN = 24, BACK = 9;
/** Tiles a second they amble at, and trot off at when they've heard you; and how far off they thin away among the trees. */
const AMBLE = 0.62, TROT = 1.9, LOST = 26;
interface Moose { m: Creature; to: Stander | null; x: number; y: number; yaw: number; v: number; head: number; probe: number; tilt: number; lain: number; for: number; doing: { yaw: number; nod: number; down: number }; /** It's taking a step or two where it stands. */ step: number; gone: number }
/** The way the camera looks, and how far to the side of that (as a cosine) a moose may still be in the picture. */
const LOOK = new THREE.Vector3(), WIDE = 0.35;
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Herd {
  readonly group = new THREE.Group();
  private all: Moose[] = []; private key = ''; private asked = 0; private ray = new THREE.Vector3();

  constructor(private g: Game, private animals: Animals, private floor: (x: number, y: number) => number, private posts: Post[],
    /** Brush moving as one of them shifts about, or makes off (tiles). */ private heard?: (x: number, y: number, off: boolean) => void) {}

  /** `hunting`: you've an animal in front of you, and none but that may be there. */
  update(dt: number, hunting: boolean, cam: THREE.Camera) {
    if (hunting) { this.scatter(); return; }
    // They're looked up a few times a second; it takes some adding up, and they don't hurry.
    this.asked -= dt; if (this.asked <= 0) { this.asked = 0.3; this.gather(); }
    for (const a of [...this.all]) this.move(a, dt, cam);
  }
  *footing(): Iterable<Patch> { for (const a of this.all) yield { x: a.x * S + Math.sin(a.yaw) * 0.2, z: a.y * S + Math.cos(a.yaw) * 0.2, long: 1.6, wide: 0.75 + 0.15 * a.lain, turn: a.yaw, dark: (0.55 + 0.15 * a.lain) * a.m.look.show.value }; }
  *creatures(): Iterable<Creature> { for (const a of this.all) yield a.m; }
  /** Where they are and what they're at, for a check. */
  about() { return this.all.map((a) => ({ x: a.x, y: a.y, pose: a.to?.pose ?? null, lain: a.lain, show: a.m.look.show.value })); }

  private gather() {
    const now = mooseAbout(this.g), key = now.map((p) => `${p.x},${p.y},${p.pose},${p.a}`).join('|');
    if (key === this.key || (now.length && !beastsReady('moose'))) return;
    this.key = key;
    // Whoever is nearest goes to each new place; whoever's left over goes off, and whoever's missing comes in.
    const free = this.all.filter((a) => a.to || Math.hypot(a.x - this.g.s.x, a.y - this.g.s.y) < LOST - 6), s = this.g.s;
    const had = new Set(this.all.filter((a) => a.to)); for (const a of this.all) a.to = null;
    for (const p of now) {
      const a = free.sort((q, r) => Math.hypot(q.x - p.x, q.y - p.y) - Math.hypot(r.x - p.x, r.y - p.y)).shift(), to = { ...p, a: this.roomy(p) };
      if (a) { a.to = to; a.gone = 0; continue; }
      const off = Math.hypot(p.x - s.x, p.y - s.y) || 1, far = off > SEEN, dx = (p.x - s.x) / off, dy = (p.y - s.y) / off, way = this.animals.clearest(p.x, p.y, dx, dy, BACK, [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]), back = far ? 0 : BACK;
      const m = new Creature('moose', true), x = p.x + Math.cos(way) * back, y = p.y + Math.sin(way) * back; m.look.show.value = 0; m.ground = (X, Z) => this.floor(X / S, Z / S); this.group.add(m.root);
      this.all.push({ m, to, x, y, yaw: far ? facing(Math.cos(to.a), Math.sin(to.a)) : facing(-Math.cos(way), -Math.sin(way)), v: 0, head: way + Math.PI, probe: 0, tilt: 0, lain: far && p.pose === 'lie' ? 1 : 0, for: 0, doing: { yaw: 0, nod: 0, down: 0 }, step: 0, gone: 0 });
    }
    for (const a of had) if (!a.to) this.heard?.(a.x, a.y, true);
  }
  /** The way it stands there (radians over the map), as near as may be to the one it's given, with no trunk through its shoulders or in its face. One lying down lies along its bed, one way or the other. */
  private roomy(p: Stander): number {
    let best = p.a, least = Infinity; const near = this.posts.filter((q) => Math.hypot(q.x - p.x * S, q.z - p.y * S) < 3.2);
    for (const turn of p.pose === 'lie' ? [0, Math.PI] : [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, Math.PI]) {
      const a = p.a + turn, c = Math.cos(a), s = Math.sin(a); let cost = Math.abs(turn) * 0.05;
      for (const q of near) { const dx = q.x - p.x * S, dz = q.z - p.y * S, along = dx * c + dz * s, off = Math.hypot(along - clamp(along, -1.1, 2.1), dz * c - dx * s); cost += clamp((0.62 + q.r - off) / 0.62) * 2; }
      if (cost < least) { least = cost; best = a; }
    }
    return best;
  }

  private move(a: Moose, dt: number, cam: THREE.Camera) {
    const s = this.g.s, m = a.m, show = m.look.show, x0 = a.x, y0 = a.y, me = Math.hypot(a.x - s.x, a.y - s.y) || 1, far = a.to ? Math.hypot(a.to.x - a.x, a.to.y - a.y) : 99, walks = far > (a.v > 0.05 || a.step ? 0.1 : 0.5); if (!walks) a.step = 0;
    const lying = !!a.to && a.to.pose === 'lie' && !walks;
    a.lain = clamp(a.lain + (lying && a.v < 0.05 ? dt / 3.2 : -dt / 1.6)); const up = a.lain <= 0;
    let way = a.yaw, pace = 0;
    if (up && walks) {
      a.probe -= dt;
      if (a.probe <= 0) {
        a.probe = 0.25; const hx = a.to ? (a.to.x - a.x) / far : (a.x - s.x) / me * 0.4 - Math.sin(a.yaw) * 0.6, hy = a.to ? (a.to.y - a.y) / far : (a.y - s.y) / me * 0.4 - Math.cos(a.yaw) * 0.6;
        a.head = this.animals.clearest(a.x, a.y, hx, hy, a.to ? Math.min(far, 2.4) : 3.2, [0, 0.3, -0.3, 0.6, -0.6, 1, -1]);
      }
      way = facing(Math.cos(a.head), Math.sin(a.head)); pace = a.to ? Math.min(AMBLE, 0.12 + far * 0.6) : TROT;
    } else if (up && a.to) way = facing(Math.cos(a.to.a), Math.sin(a.to.a));
    const off = turnTo(a.yaw, way); a.yaw += clamp(off, -1, 1) * Math.min(1, dt * (walks ? 2.4 : 0.9)) * (a.lain > 0.02 ? 0 : 1);
    a.v += (pace * (Math.abs(off) > 1 ? 0.25 : 1) - a.v) * Math.min(1, dt * (a.to ? 1.6 : 1)); if (!pace && a.v < 0.02) a.v = 0;
    a.x -= Math.sin(a.yaw) * a.v * dt; a.y -= Math.cos(a.yaw) * a.v * dt;
    // What it does where it stands: chews, looks about and at you, and pulls at the twigs over its head or what's left in the snow.
    a.for -= dt;
    if (a.for <= 0) {
      const at = clamp(turnTo(a.yaw, facing(s.x - a.x, s.y - a.y)), -1.4, 1.4), r = Math.random(), p = a.to?.pose; a.for = 3 + Math.random() * 6;
      a.doing = p === 'feed' ? (r < 0.4 ? { yaw: (Math.random() - 0.5) * 1.1, nod: 0.42, down: 0 } : r < 0.75 ? { yaw: 0, nod: 0, down: 0.9 } : { yaw: at, nod: 0.05, down: 0 }) : p === 'lie' ? (r < 0.3 ? { yaw: at * 0.8, nod: 0.05, down: 0 } : { yaw: (Math.random() - 0.5) * 0.8, nod: -0.08, down: 0.12 }) : r < 0.45 ? { yaw: at, nod: 0.05, down: 0 } : { yaw: (Math.random() - 0.5) * 1.2, nod: 0, down: r < 0.6 ? 0.35 : 0 };
      if (p && p !== 'lie' && Math.random() < 0.2) this.heard?.(a.x, a.y, false);
      if (p === 'feed' && r > 0.6 && a.to && !walks) { const k = 0.28 * (Math.random() < 0.5 ? 1 : -0.6); a.to.x += Math.cos(a.to.a) * k; a.to.y += Math.sin(a.to.a) * k; a.step = 1; }
    }
    const w = m.want, D = a.doing, still = a.v < 0.1; w.yaw = still ? D.yaw : 0; w.nod = still ? D.nod : 0; w.down = still ? D.down : 0; w.sway = still ? Math.sin(a.for * 0.6) * 0.25 : 0;
    // It thins away only when it's well off among the trees.
    if (!a.to) a.gone += dt; const go = !a.to && (me > LOST || a.gone > 16); show.value = clamp(show.value + (go ? -dt * 0.8 : dt * 1.2));
    if (go && show.value <= 0) { m.dispose(); this.all.splice(this.all.indexOf(a), 1); return; }
    const l = 0.32, sy = Math.sin(a.yaw) * l, cy = Math.cos(a.yaw) * l, front = this.floor(a.x - sy, a.y - cy), back = this.floor(a.x + sy, a.y + cy), here = this.floor(a.x, a.y);
    a.tilt += (clamp(Math.atan2(front - back, l * 2 * S), -0.45, 0.45) - a.tilt) * Math.min(1, dt * 6);
    m.root.position.set(a.x * S, Math.min(here, (front + back) / 2) * (1 - a.lain) + here * a.lain - 0.02, a.y * S); m.root.rotation.set(a.tilt, a.yaw, 0, 'YXZ');
    // Out of the picture it's not drawn, unless its shadow could fall into it.
    const to = this.ray.copy(m.root.position).sub(cam.position), d = to.length(); m.root.visible = d < 14 || to.dot(cam.getWorldDirection(LOOK)) > d * WIDE;
    if (m.root.visible || a.v) { m.update(dt, Math.hypot(a.x - x0, a.y - y0) * S); m.bed(a.lain * a.lain * (3 - 2 * a.lain)); }
  }
  private scatter() { for (const a of this.all.splice(0)) a.m.dispose(); this.key = ''; }
  dispose() { this.scatter(); }
}
