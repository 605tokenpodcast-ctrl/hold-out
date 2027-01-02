/**
 * The arrows you have (#290): in a quiver strapped to the side of your pack, as many as there are; the ones you made yourself,
 * crooked, ragged and bound with cord; the ones you lost, standing where they fell; and what you hear when one breaks.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Stray } from '../../src/sim/arrows';
import { EYE, dropAt, wander, type Quarry, type Shot } from '../../src/sim/hunting';
import { tool, toolsReady } from './gear';
import { Build, S, dispose, rand } from './kit';

type V = [number, number, number];
/** Most that are drawn: any more are lost to the eye among the rest. */
export const FULL = 12;
/** Each arrow in the quiver, true for one of your own making. The good ones are used first, so your own are what's left. */
export function shaftsIn(arrows: number, rough: number): boolean[] {
  const a = Math.max(0, Math.floor(arrows)), n = Math.min(FULL, a + Math.max(0, Math.floor(rough))), own = Math.min(n, Math.max(0, Math.floor(rough)));
  return Array.from({ length: n }, (_, i) => i >= n - own);
}
/** Where a shaft stands in the mouth of the quiver (-1..1 across it): each keeps its place as the others go. */
export const slot = (i: number): [number, number] => { const a = i * 2.4 + 0.5, r = Math.sqrt((i + 0.35) / FULL); return [Math.cos(a) * r, Math.sin(a) * r]; };

const PEELED = '#a88a5c', BARKY = '#6d5538', CORD = '#cbbd98', GROUSE = ['#6e5f4c', '#8a7a63', '#574a3b'], GOOD = ['#c9482e', '#e2ddce', '#e2ddce'];
/** How far a shaft of your own bows out of true, `t` 0..1 from the nock to the point. */
export const bent = (t: number, seed: number): [number, number] => { const k = 0.0075 + 0.004 * (seed % 1), a = seed * 7; const b = Math.sin(t * Math.PI) * k + Math.sin(t * Math.PI * 2.6 + seed) * 0.0022; return [Math.cos(a) * b, Math.sin(a) * b]; };

/** The feathers behind the nock (at the origin, the point ahead at -z): three trimmed vanes, or three split ones as they came off the bird. */
function vanes(b: Build, mat: THREE.Material, rough: boolean, seed: number, at: THREE.Matrix4, big = 1) {
  const r = rand(Math.floor(seed * 977) + 5);
  for (let i = 0; i < 3; i++) {
    const p: THREE.Vector2[] = [];
    if (rough) {
      // The barbs have parted in places, and lie at odds with each other.
      p.push(new THREE.Vector2(0.003, -0.018)); const n = 7, tall = 0.0125 + 0.004 * r();
      for (let k = 0; k <= n; k++) { const z = -0.012 - k * 0.0145 - r() * 0.004, h = tall * (0.75 + 0.35 * r()) * (1 - 0.55 * (k / n) ** 2); p.push(new THREE.Vector2(0.003 + h, z)); if (k < n && r() < 0.45) p.push(new THREE.Vector2(0.003 + h * (0.35 + 0.3 * r()), z - 0.006)); }
      p.push(new THREE.Vector2(0.003, -0.128));
    } else p.push(new THREE.Vector2(0.003, -0.02), new THREE.Vector2(0.016, -0.026), new THREE.Vector2(0.013, -0.062), new THREE.Vector2(0.003, -0.095));
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q.x * big, q.y))), { depth: 0.0008 * big, bevelEnabled: false }).rotateX(Math.PI / 2);
    b.add(mat, g, rough ? GROUSE[i] : GOOD[i], at.clone().multiply(new THREE.Matrix4().makeRotationZ(i * 2.094 + Math.PI / 2 + (rough ? (r() - 0.5) * 0.5 : 0))));
  }
}
/** One of your own arrows, its nock at the origin and its point ahead (-z): a peeled shoot with a bend in it, split feathers and a point, all bound on with cord. */
export function roughArrow(mat: THREE.Material, seed = 0.3, len = 0.74): Build {
  const b = new Build(), n = 7, at = (t: number): V => { const [x, y] = bent(t, seed); return [x, y, -t * len]; }, r = rand(Math.floor(seed * 1000) + 3);
  for (let i = 0; i < n; i++) b.log(mat, at(i / n), at((i + 1) / n), 0.0047 - 0.0008 * i / n, i % 3 === 1 ? '#97794d' : PEELED, 0.0047 - 0.0008 * (i + 1) / n, 7);
  // Knots where the twigs were, and a strip of bark the knife missed.
  for (let i = 0; i < 4; i++) { const p = at(0.24 + i * 0.17 + r() * 0.06), a = r() * 6.3; b.ball(mat, [p[0] + Math.cos(a) * 0.0035, p[1] + Math.sin(a) * 0.0035, p[2]], [0.003, 0.003, 0.005], BARKY, [0, 0, 0], 6); }
  b.log(mat, [0.0022, 0.002, -0.3], [0.0062, 0.0042, -0.43], 0.0032, BARKY, 0.0028, 5);
  b.log(mat, [0, 0, 0.004], [0, 0, -0.012], 0.0056, CORD, 0.005, 6);
  vanes(b, mat, true, seed, new THREE.Matrix4());
  for (const z of [0.016, 0.127]) b.log(mat, [0, 0, -z + 0.005], [0, 0, -z - 0.006], 0.0062, CORD, 0.0058, 7);
  // A chipped or salvaged point, let into the split end and tied there.
  const [x, y, z] = at(1); b.add(mat, new THREE.ConeGeometry(0.0135, 0.055, 5).rotateX(-Math.PI / 2).scale(1, 0.34, 1), '#4d4f50', new THREE.Matrix4().makeTranslation(x, y, z - 0.02));
  for (const d of [0.012, 0.022, 0.03]) b.log(mat, at(1 - (d - 0.004) / len), at(1 - (d + 0.004) / len), 0.0068, d === 0.022 ? '#a8996f' : CORD, 0.0064, 7);
  return b;
}
/** A made one, for the same places: straight, with trimmed vanes. */
export function goodArrow(mat: THREE.Material, len = 0.74): Build {
  const b = new Build().log(mat, [0, 0, 0], [0, 0, -len], 0.0036, '#8a7350', 0.0036, 7).add(mat, new THREE.ConeGeometry(0.011, 0.045, 4).rotateX(-Math.PI / 2).scale(1, 0.35, 1), '#9aa1a6', new THREE.Matrix4().makeTranslation(0, 0, -len - 0.018)).log(mat, [0, 0, 0.004], [0, 0, -0.012], 0.0048, '#d8d2c2', 0.0042, 6);
  vanes(b, mat, false, 0, new THREE.Matrix4()); return b;
}

/** The way a shot goes: how far to the right of where you faced and how high it is (metres), `d` metres out, by the same sums as the rules' `flight`. */
export function track(q: Quarry, shot: Shot): (d: number) => [number, number] {
  const [, pull, ax, ay] = shot, [wu, wy] = wander(q); return (d) => [(ax / 10000 + wu) * d, EYE + (ay / 10000 + wy) * d + dropAt(q.weapon, pull, d, q.rough)];
}
/** Wobble in flight: how far it's turned out of its line (radians: across, up) after `t` seconds. Only the look of it: where it goes is the rules'. */
export function wobble(t: number, rough: boolean): [number, number] {
  const k = rough ? 0.03 + 0.1 * Math.exp(-t * 2.6) : 0.028 * Math.exp(-t * 7), f = rough ? 41 : 75;
  return [k * Math.sin(t * f), k * 0.7 * Math.cos(t * f * 0.83 + 0.6)];
}

const LEATHER = '#41342a', TRIM = '#251b14', LONG = 0.5;
/**
 * The quiver, its foot at the origin and its mouth up: stitched leather with a strap, and the ends of the shafts that are in it. `big` makes the
 * feathers a little fuller than they are, to tell at a few paces.
 */
export function quiverShape(b: Build, mat: THREE.Material, shafts: boolean[], big = 1.25, made: THREE.Material | null = null): Build {
  if (made && toolsReady()) b.add(made, tool('quiver'));
  else {
    const ring = (y: number, w: number, c: string) => ({ y, w, d: w * 0.78, c });
    b.skin(mat, [ring(0, 0.03, TRIM), ring(0.012, 0.043, TRIM), ring(0.05, 0.045, LEATHER), ring(0.26, 0.05, '#4a3b2e'), ring(LONG - 0.05, 0.055, LEATHER), ring(LONG - 0.045, 0.0585, TRIM), ring(LONG, 0.06, TRIM), ring(LONG - 0.002, 0.05, '#20160e'), ring(LONG - 0.07, 0.044, '#120c08')], { sides: 16, steps: 3, paint: (c, a, t) => { c.multiplyScalar(0.94 + 0.12 * Math.sin(a * 2 + t * 5) + 0.07 * Math.sin(a * 7 + t * 23) - 0.3 * Math.exp(-(((a - 1.6) / 0.09) ** 2))); } }); // scuffed, and darker along its seam
    b.ball(mat, [0, LONG - 0.07, 0], [0.045, 0.012, 0.035], '#120c08', [0, 0, 0], 8);
    for (const y of [0.13, 0.37]) b.add(mat, new THREE.TorusGeometry(1, 0.09, 5, 16).rotateX(Math.PI / 2).scale(0.052 + y * 0.012, 0.12, 0.041 + y * 0.01), TRIM, new THREE.Matrix4().makeTranslation(0, y, 0));
  }
  shafts.forEach((rough, i) => {
    const [x, z] = slot(i), r = rand(i * 31 + 7), foot = new THREE.Vector3(x * 0.026, LONG - 0.1, z * 0.02), top = 0.215 + 0.03 * r() - (rough ? 0.012 : 0), nock = new THREE.Vector3(x * 0.058 + (r() - 0.5) * 0.01, LONG + top, z * 0.046 + (r() - 0.5) * 0.01);
    b.log(mat, foot.toArray() as V, nock.toArray() as V, rough ? 0.0052 : 0.0042, rough ? PEELED : '#8a7350', rough ? 0.005 : 0.0042, 6);
    const down = foot.clone().sub(nock).normalize(), at = new THREE.Matrix4().compose(nock, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), down).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), i * 1.3)), new THREE.Vector3(1, 1, 1));
    vanes(b, mat, rough, i * 0.37 + 0.1, at, big);
    const cap = nock.clone().addScaledVector(down, -0.006); b.log(mat, nock.toArray() as V, cap.toArray() as V, 0.0058, rough ? CORD : i % 3 ? '#e2ddce' : '#c9482e', 0.005, 6);
    if (rough) { const c = nock.clone().addScaledVector(down, 0.126), d = nock.clone().addScaledVector(down, 0.137); b.log(mat, c.toArray() as V, d.toArray() as V, 0.0068, CORD, 0.0064, 6); }
  });
  return b;
}
/** What the quiver holds just now, for telling when it has to be made again; empty if you've no bow to use it with. */
export const quiverKey = (g: Game) => (g.has('bow') ? `${g.s.gear.arrows ?? 0}|${g.s.gear.rough ?? 0}` : '');
export const quiverNow = (g: Game) => shaftsIn(g.s.gear.arrows ?? 0, g.s.gear.rough ?? 0);

/** Where a stray fell (tiles) and the way it flew: out from where you shot, on open ground near enough for the rules to have you look there. Always the same for the same arrow. */
export function strayAt(a: Pick<Stray, 'x' | 'y'>, i: number, open: (x: number, y: number) => boolean): { x: number; y: number; way: number } {
  const r = rand(a.x * 733 + a.y * 131 + i * 17 + 1), x0 = a.x + 0.5, y0 = a.y + 0.5; let best = { x: x0 + 0.7, y: y0, way: 0 };
  for (let k = 0; k < 14; k++) {
    const way = r() * Math.PI * 2, far = 1.5 + r() * 1.1, x = x0 + Math.cos(way) * far, y = y0 + Math.sin(way) * far;
    if (open(Math.floor(x), Math.floor(y))) { best = { x, y, way }; break; }
  }
  return best;
}
/** How it lies: how steeply (radians from level), and how much of its length is out of the ground. */
export const strayLies = (under: boolean, snow: boolean) => (under ? { steep: 0.42, out: 0.27 } : snow ? { steep: 0.5, out: 0.52 } : { steep: 0.36, out: 0.8 });

/** Where each of the ones you know of is: the same for as long as it lies there. */
export function strayPlaces(g: Game): { a: Stray; i: number; x: number; y: number; way: number }[] {
  const seen = new Map<string, number>(), free = (x: number, y: number) => g.inBounds(x, y) && g.canWalk(x, y) && !(g.objIndex.get(g.idx(x, y)) ?? []).some((o) => g.amountOf(o) > 0);
  return (g.s.strays ?? []).map((a) => { const k = `${a.x},${a.y}`, i = seen.get(k) ?? 0; seen.set(k, i + 1); return { a, i, ...strayAt(a, i, free) }; });
}

/** The arrows you know are out there, each standing where it fell till you've found it or given it up. */
export class Strays {
  readonly group = new THREE.Group();
  private key = ''; private t = 0;
  private lies: { o: THREE.Object3D; x: number; y: number; out: number; steep: number }[] = [];
  constructor(private mat: THREE.Material, private floor: (x: number, y: number) => number) {}
  update(dt: number, g: Game, snow: number) {
    const s = g.s, key = `${(s.strays ?? []).map((a) => `${a.x},${a.y}${a.rough ? 'r' : ''}${a.under ? 'u' : ''}`).join('|')};${snow > 0.3}`;
    this.t -= dt;
    if (key !== this.key) {
      this.key = key; this.clear(); this.t = 0;
      for (const { a, i, ...at } of strayPlaces(g)) {
        const lie = strayLies(!!a.under, snow > 0.3);
        const o = (a.rough ? roughArrow(this.mat, (a.x * 0.37 + i * 0.21) % 1) : goodArrow(this.mat)).group(true, true); o.rotation.order = 'YXZ';
        o.rotation.set(-lie.steep, -at.way - Math.PI / 2, i * 1.1); this.group.add(o); this.lies.push({ o, x: at.x, y: at.y, ...lie });
      }
    }
    // Snow drifts and settles under it: now and then its height is looked up again.
    if (this.t > 0) return;
    this.t = 3;
    for (const l of this.lies) l.o.position.set(l.x * S, this.floor(l.x, l.y) + 0.74 * l.out * Math.sin(l.steep), l.y * S);
  }
  private clear() { for (const l of this.lies) { l.o.removeFromParent(); dispose(l.o); } this.lies = []; }
  dispose() { this.clear(); this.group.removeFromParent(); }
}

export type Broke = 'rock' | 'wood';
/** What became of the arrow, going by what the log says of it: broken on stone or frozen ground, or split on wood. One found snapped in the kill made no sound you heard. */
export function brokeOn(lines: { text: string }[]): Broke | null {
  for (const { text: t } of lines) { if (/crack on the rock|in two pieces/.test(t)) return 'rock'; if (/split (along its length|on the root)/.test(t)) return 'wood'; }
  return null;
}
/** The log's lines since `last` was its newest. */
export function since<T>(log: T[], last: T | undefined): T[] { const i = last === undefined ? -1 : log.lastIndexOf(last); return i < 0 && last !== undefined ? log.slice(-6) : log.slice(i + 1); }
