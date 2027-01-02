/**
 * Saplings a moose has rubbed bare with its antlers (#263), beside its fresh tracks: a band of pale wood at the height of its head, the bark hanging in
 * strips, the low branches broken. They stand there a while after the tracks have gone, greying over. A sign to read in the woods, and nowhere on a map.
 */
import * as THREE from 'three';
import { FOG_CHUNK, type Game } from '../../src/sim/game';
import { hash2 } from '../../src/sim/rng';
import { trackKind, tracksIn } from '../../src/sim/wildlife';
import { yardTracks } from '../../src/sim/yard';
import { Tile } from '../../src/sim/world';
import { trackTrail } from '../../src/game/critter-spots';
import type { CampMats } from './camp';
import { isTree } from './plants';
import { DETAIL } from './models';
import { Build, S, clamp, ease, mix, rand, type Grain } from './kit';

/** One of them: where (tiles), and `age`: 0 as long as the tracks by it are fresh, and then how many times over they'd have gone (2 days each). */
export interface Rub { x: number; y: number; turn: number; size: number; kind: number; age: number }
/** How many days they show once the tracks have gone; how far off one is drawn (metres), and how many at once. */
export const OLD_DAYS = 8;
const SEEN = 32, MOST = 8, GROUND: number[] = [Tile.Forest, Tile.Meadow, Tile.Bog], AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** The rubbed saplings in a chunk of the map today: the same for as long as they stand, and the same after a reload. */
export function rubsIn(g: Game, chunk: number): Rub[] {
  const seed = g.s.seed, day = g.day, now = Math.floor(day / 2), out: Rub[] = [];
  // None where they winter: by then their antlers are off.
  if (trackKind(g, chunk) !== 'moose' || yardTracks(g, chunk, day) !== null) return out;
  const wide = Math.ceil(g.world.w / FOG_CHUNK), cx = chunk % wide * FOG_CHUNK, cy = Math.floor(chunk / wide) * FOG_CHUNK;
  for (let pair = now; pair >= Math.max(0, now - OLD_DAYS / 2); pair--) {
    const fresh = pair === now && tracksIn(g, chunk, day);
    if (!fresh && !(pair * 2 < day && tracksIn(g, chunk, pair * 2)) && !(pair < now && tracksIn(g, chunk, pair * 2 + 1))) continue;
    // Beside the very trail the tracks were drawn along (tracks.ts).
    const trail = trackTrail(g.world, cx, cy, FOG_CHUNK, hash2(hash2(seed, chunk), pair), 'moose'), u = rand(hash2(hash2(seed ^ 0x2b0b, chunk), pair)), n = 1 + Math.floor(u() * 2.6), own: Rub[] = [];
    if (trail.length < 6) continue;
    for (let i = 0; i < n; i++) for (let t = 0; t < 16; t++) {
      const p = trail[Math.floor(u() * trail.length)], side = (u() < 0.5 ? -1 : 1) * mix(0.45, 1, u()), x = p.x / 16 + Math.cos(p.rot) * side, y = p.y / 16 + Math.sin(p.rot) * side, turn = u() * 6.283, size = mix(0.85, 1.1, u()), kind = Math.floor(u() * 3), i0 = Math.floor(x), j0 = Math.floor(y);
      // Not where anything else grows or lies, whether or not you've had it since, so none of them moves.
      if (!g.inBounds(i0, j0) || !GROUND.includes(g.tileAt(i0, j0)) || g.objIndex.get(g.idx(i0, j0))?.length || own.some((q) => Math.hypot(q.x - x, q.y - y) < 0.9)) continue;
      // In the open between the trees if there's room, where they get their light and you can see them.
      if (t < 11 && AROUND.some(([a, b]) => g.inBounds(i0 + a, j0 + b) && g.objIndex.get(g.idx(i0 + a, j0 + b))?.some((o) => isTree(o.type)))) continue;
      own.push({ x, y, turn, size, kind, age: fresh ? 0 : Math.max(1, now - pair) }); break;
    }
    out.push(...own.filter((r) => !g.s.structures.some((st) => Math.hypot(st.x + 0.5 - r.x, st.y + 0.5 - r.y) < 2.5)));
  }
  return out;
}

type V = [number, number, number];
/** One sapling, on its foot. `age`: Rub.age. The older, the greyer its wood, the fewer strips still hang, and the further the bark has closed over (#283). */
export function rubbed(M: Pick<CampMats, 'bark' | 'wood'>, kind: number, age: number): THREE.Group {
  // `home`: one that comes between you and the eye stays whole, as your shelters do. Thin as they are they hide nothing, and with their tops cut out the feet stood there alone.
  const b = new Build(); b.home = true; const u = rand(77 + kind * 13), old = age > 0, lit = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k), BARK = '#67605a', ROLL = '#7a6f68', TWIG = '#544c48', gone = clamp((age - 1) / (OLD_DAYS / 2 - 1), 0, 1), BARE = old ? lit('#cdbb9c', 1.6).lerp(lit('#989083', 1.05), gone) : lit('#f6d3a0', 1.9), INNER = old ? lit('#8f7e6a', 1.05).lerp(lit('#6f665d', 0.9), gone) : lit('#d39a62', 1.5), HUNG = [7, 5, 4, 2, 0][Math.min(age, 4)], any = (k: number) => (u() - 0.5) * k;
  const fine = !DETAIL.least;
  /** A branch from `p` the way of `d`, `l` long and `w` thick: it bends up to the light from joint to joint, and at each another goes off it, thinner, on the other side; `deep` times over. */
  const v = rand(311 + kind * 7), some = (k: number) => (v() - 0.5) * k;
  const limb = (p: V, d: V, l: number, w: number, deep: number, up = 0.16) => {
    const n = deep > 1 ? 4 : 2; let a = p, way = new THREE.Vector3(...d).normalize(), side = v() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      way.add(new THREE.Vector3(some(0.34), up + some(0.2), some(0.34))).normalize(); const g = l / n * mix(0.8, 1.2, v()), q: V = [a[0] + way.x * g, a[1] + way.y * g, a[2] + way.z * g], f = (i: number) => w * mix(1, 0.3, i / n);
      b.log(M.bark, a, q, f(k), TWIG, k === n - 1 ? f(n) * 0.5 : f(k + 1), deep > 1 ? 4 : 3);
      if (deep && k < n - 1) { side = -side; const out = way.clone().cross(new THREE.Vector3(0.2, 1, 0.1)).normalize().multiplyScalar(side * 0.85).add(new THREE.Vector3(0, some(0.7) + 0.15, 0)).addScaledVector(way, 0.75); limb(q, [out.x, out.y, out.z], l * mix(0.5, 0.3, k / n) * mix(0.75, 1.2, v()), f(k + 1) * 0.68, deep - 1, up); }
      a = q;
    }
  };
  /** How far the bark has grown back over it, from the ends and round from two sides; and the old skin of the bark lies flat where it hung. */
  const shut = [0, 0.3, 0.6, 0.8, 1][Math.min(age, 4)];
  const stem = (x0: number, z0: number, tall: number, lean: V, lo: number, hi: number, snap: number) => {
    /** Where the stem runs, `t` metres up it, and how thick it is there. */
    const at = (t: number): V => { const k = t / tall; return [x0 + lean[0] * k * k + 0.02 * Math.sin(t * 3.1 + kind) + 0.009 * Math.sin(t * 8.3 + kind * 2), t * (1 - 0.04 * k), z0 + lean[2] * k * k + 0.02 * Math.sin(t * 2.3 + 2) + 0.009 * Math.sin(t * 7.1 + 1)]; }, thick = (t: number) => mix(0.029, 0.007, Math.pow(t / tall, 0.85));
    const on = (t: number, a: number, out = 1): V => { const p = at(t), r = thick(t) * out; return [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r]; };
    const top = Math.min(snap, tall), up = (from: number, n: number) => Array.from({ length: n }, (_, i) => mix(from, top, (i + 1) / n)), cuts = lo < hi ? [0, lo * 0.5, lo, (lo * 2 + hi) / 3, (lo + hi * 2) / 3, hi, ...up(hi, snap < tall ? 1 : fine ? 8 : 4)] : [0, ...up(0, fine ? 10 : 6)];
    // (It goes on down into the ground: on a slope, or once the snow has settled, its foot showed.)
    cuts.slice(1).forEach((t, i) => { const s = cuts[i], bare = s >= lo - 0.001 && t <= hi + 0.001, k = bare ? 0.88 : 1; b.log(bare ? M.wood : M.bark, s ? at(s) : [x0, -0.42, z0], at(t), thick(s) * k, bare ? BARE : BARK, thick(t) * k, 7); });
    if (lo < hi) {
      // Bark left in tongues at both ends of the band, and torn strips of it hanging from the upper one.
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + any(0.4), foot = i % 2 === 0, from = foot ? lo : hi, to = from + (foot ? 1 : -1) * mix(0.06, 0.26, u()); b.log(M.bark, on(from - (foot ? 0.04 : -0.04), a, 0.86), on(to, a, 0.8), 0.011, BARK, 0.002, 4); }
      // The healing edge: rolls of new bark, up both sides and in from the ends.
      const rolls = [0, 0, 1, 3, 4][Math.min(age, 4)];
      for (const side of [0, Math.PI]) for (let i = 0; i < rolls; i++) {
        const from = i - (rolls - 1) / 2, a = kind * 1.9 + side + from * 0.4, edge = Math.abs(from) === (rolls - 1) / 2, r = 0.0085, end = edge ? 0.02 : 0.05, cut = [0, 1, 2, 3].map((k) => mix(lo - end, hi + end, k / 3)), way = (k: number) => a + 0.12 * Math.sin(k * 2.1 + kind + side);
        for (let k = 0; k < 3; k++) b.log(M.bark, on(cut[k], way(k), 0.84), on(cut[k + 1], way(k + 1), 0.84), r, edge ? ROLL : BARK, r, 5);
      }
      if (shut) for (const [from, way] of [[lo, 1], [hi, -1]]) { const to = from + way * (hi - lo) * 0.2 * shut; b.log(M.bark, at(from - way * 0.03), at(to), thick(from) * 1.02, BARK, thick(to) * 0.93, 7); }
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * 6.283 + any(0.6), from = hi - u() * 0.12 - (i > 4 ? 0.3 : 0), long = mix(0.12, old ? 0.24 : 0.4, u()), o = mix(0.03, 0.085, u()); let p = on(from, a), w = mix(0.005, 0.009, u());
        if (i < HUNG) for (let k = 1; k <= 3; k++) { const c = at(from), q: V = [c[0] + Math.cos(a + k * 0.12) * (0.028 + o * Math.sin(k * 0.9)), from - long * k * k / 9 - 0.01, c[2] + Math.sin(a + k * 0.12) * (0.028 + o * Math.sin(k * 0.9))]; b.log(k % 2 ? M.bark : M.wood, p, q, w, k % 2 ? BARK : INNER, w *= 0.8, 4); p = q; }
      }
      // Its low branches, broken off short and pale at the break, and one hanging by its bark.
      for (let i = 0; i < 4; i++) {
        const t = mix(lo - 0.2, hi + 0.25, (i + u() * 0.7) / 4), a = i * 2.3 + kind, l = mix(0.07, 0.2, u()), p = on(t, a, 0.7), q: V = [p[0] + Math.cos(a) * l, p[1] + l * 0.45, p[2] + Math.sin(a) * l], e: V = [q[0] + Math.cos(a) * 0.035, q[1] + 0.025, q[2] + Math.sin(a) * 0.035];
        b.log(M.bark, p, q, 0.008, TWIG, 0.0065, 5).log(M.wood, q, e, 0.0065, BARE, 0.001, 4);
        if (i === 2 && fine) limb([q[0], q[1] - 0.008, q[2]], [Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35], 0.5, 0.006, 2, -0.1);
        else if (i === 2) { const d: V = [q[0] + Math.cos(a) * 0.1, q[1] - 0.34, q[2] + Math.sin(a) * 0.1 + 0.05]; b.log(M.bark, [q[0], q[1] - 0.01, q[2]], d, 0.006, TWIG, 0.003, 4); for (let k = 0; k < 3; k++) b.log(M.bark, [mix(q[0], d[0], 0.4 + k * 0.2), mix(q[1], d[1], 0.4 + k * 0.2), mix(q[2], d[2], 0.4 + k * 0.2)], [d[0] + any(0.24), d[1] - 0.06 - k * 0.04, d[2] + any(0.24)], 0.0035, TWIG, 0.0015, 3); }
      }
    }
    return { at, thick };
  };
  /** Bare twigs up the top of a stem, from `lo` metres up it. */
  const crown = (s: { at: (t: number) => V; thick: (t: number) => number }, lo: number, hi: number, n: number, long: number) => { for (let i = 0; i < n; i++) {
    const t = mix(lo, hi, i / n), a = i * 2.4 + kind, l = long * mix(1, 0.45, i / n) * mix(0.8, 1.2, u()), p = s.at(t); if (fine) { limb(p, [Math.cos(a), 0.75, Math.sin(a)], l * 1.05, mix(0.007, 0.004, i / n), 2); continue; }
    const q: V = [p[0] + Math.cos(a) * l * 0.6, p[1] + l * 0.75, p[2] + Math.sin(a) * l * 0.6];
    b.log(M.bark, p, q, 0.006, TWIG, 0.0025, 4);
    for (const k of [0.45, 0.75]) b.log(M.bark, [mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k)], [q[0] + any(0.3), q[1] - 0.03 + u() * 0.1, q[2] + any(0.3)], 0.0032, TWIG, 0.0014, 3);
  } };
  if (kind === 1) {
    // Snapped at the top of the rub: the crown hangs beside it, held by a strip.
    const s = stem(0, 0, 2.7, [0.16, 0, 0.08], 0.6, 1.45, 1.62), p = s.at(1.62), d: V = [p[0] + 0.42, 0.62, p[2] + 0.16];
    for (let i = 0; i < 4; i++) b.log(M.wood, p, [p[0] + any(0.03), p[1] + mix(0.05, 0.13, u()), p[2] + any(0.03)], 0.007, BARE, 0.001, 4);
    b.log(M.bark, [p[0] + 0.02, p[1] - 0.01, p[2]], d, 0.014, BARK, 0.006, 6);
    for (let i = 0; i < 9; i++) { const k = 0.25 + i * 0.08, q: V = [mix(p[0], d[0], k), mix(p[1], d[1], k), mix(p[2], d[2], k)]; if (fine) limb(q, [0.5 + any(1.3), -0.5 - u(), any(1.7)], 0.34 * mix(1.1, 0.6, i / 9), 0.005, 1, -0.05); else b.log(M.bark, q, [q[0] + 0.12 + any(0.36), Math.max(0.03, q[1] - 0.12 - u() * 0.24), q[2] + any(0.46)], 0.005, TWIG, 0.0016, 4); }
  } else {
    crown(stem(0, 0, kind ? 2.6 : 2.9, [0.2, 0, -0.12], 0.55, kind ? 1.35 : 1.5, 9), 1.62, kind ? 2.5 : 2.8, 9, 0.5);
    if (kind) crown(stem(0.13, 0.09, 2, [0.24, 0, 0.26], 1, 0, 9), 1.1, 1.95, 6, 0.34); // two from one root, and only one of them rubbed
  }
  if (!old) for (let i = 0; i < 6; i++) { const a = u() * 6.283, d = mix(0.1, 0.4, u()), t = u() * 6.283, l = mix(0.03, 0.08, u()); b.log(i % 2 ? M.wood : M.bark, [Math.cos(a) * d - Math.cos(t) * l, 0.012, Math.sin(a) * d - Math.sin(t) * l], [Math.cos(a) * d + Math.cos(t) * l, 0.016, Math.sin(a) * d + Math.sin(t) * l], 0.006, i % 2 ? INNER : BARK, 0.003, 4); }
  return b.group();
}

export class Rubs {
  readonly group = new THREE.Group();
  private made = new Map<string, THREE.Group>(); private near: { r: Rub; o: THREE.Object3D }[] = []; private key = '';
  /** `floor`: how high the ground is (tiles in, metres out). */
  constructor(private g: Game, private mats: { bark: Grain; wood: Grain }, private floor: (x: number, y: number) => number) {}
  update() {
    const g = this.g, s = g.s, wide = Math.ceil(g.world.w / FOG_CHUNK), high = Math.ceil(g.world.h / FOG_CHUNK), cx = Math.floor(s.x / FOG_CHUNK), cy = Math.floor(s.y / FOG_CHUNK), key = `${cx},${cy},${g.day},${s.structures.length}`;
    if (key !== this.key) {
      this.key = key; this.group.clear(); this.near = [];
      for (let y = Math.max(0, cy - 2); y <= Math.min(high - 1, cy + 2); y++) for (let x = Math.max(0, cx - 2); x <= Math.min(wide - 1, cx + 2); x++) for (const r of rubsIn(g, y * wide + x)) {
        const look = `${r.kind},${r.age}`, o = (this.made.get(look) ?? this.made.set(look, rubbed(this.mats, r.kind, r.age)).get(look)!).clone();
        o.position.set(r.x * S, this.floor(r.x, r.y) - 0.05, r.y * S); o.rotation.y = r.turn; this.group.add(o); this.near.push({ r, o });
      }
    }
    const far = (q: { r: Rub }) => Math.hypot(q.r.x - s.x, q.r.y - s.y) * S;
    if (this.near.length > 1) this.near.sort((a, b) => far(a) - far(b));
    this.near.forEach((q, i) => { const k = i < MOST ? ease(SEEN, SEEN - 5, far(q)) : 0; q.o.visible = k > 0.02; q.o.scale.setScalar(q.r.size * k); });
  }
  dispose() { for (const o of this.made.values()) for (const m of o.children as THREE.Mesh[]) m.geometry.dispose(); }
}
