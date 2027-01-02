/**
 * Snow the wind has banked against what you've built (#277): heaped a stride out from the windward wall (it blows from the east) with a hollow
 * scoured close in, round the corners, and in a long tail to the lee. It builds with the snow and wind that has really come, by the run's seed and
 * its days, stays when the storm is over, settles, and goes in the thaw. Looks only, but feet, prints and shade follow it (World3D.floor).
 * Drawn as the ground itself is, a finer sheet of it over the rest, made again only when there's more or less of it to see.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { dayOf, hourOf, snowCover } from '../../src/sim/climate';
import { SHELTER_TYPES } from '../../src/sim/data';
import { Noise } from '../../src/game/art/noise';
import { meltNow } from '../../src/game/winter-look';
import { BODY } from './eye';
import { S, clamp, ease, mix } from './kit';
import { CUTS, type Land } from './land';
import { blank } from './rocks';
import { shelf } from './shelf';
import { airNow, type Air } from './sky';

/** Hours of a blizzard that pack most of a bank, and of still cold, of rain and of the thaw that take most of one away. */
const PACKS = 9, SETTLES = 8 * 24, RAIN = 20, THAW = 9;
/** How much the wind has piled up by any hour of the run, against a thing that has stood since any other. */
export class Blown {
  /** By the hour: how much, had it stood there all along; and how much has settled away, all told. */
  private got = [0]; private lost = [0];
  constructor(private g: Game, private sky: (minute: number) => Pick<Air, 'snow' | 'rain' | 'wind'> = (m) => airNow(g, m)) {}
  private upto(h: number) {
    const g = this.g;
    for (let i = this.got.length; i <= h; i++) {
      const m = i * 60 - 30, day = dayOf(m), lies = ease(0.3, 0.6, snowCover(g.seasonOf(day))); let more = 0, less = 1 / SETTLES;
      // A gale shifts what lies already, too, if not much of it.
      if (lies) { const a = this.sky(m); more = lies * (a.snow * a.wind ** 1.5 / PACKS + 0.0012 * ease(0.5, 0.75, a.wind)); less += a.rain / RAIN + meltNow(g.s.seed, day, hourOf(m), g.sky) / THAW; }
      this.got[i] = this.got[i - 1] * Math.exp(-less) + more; this.lost[i] = this.lost[i - 1] + less;
    }
  }
  /** How high it stands, 0..1, against something put up at minute `from` (0: there all along). */
  high(from: number, now = this.g.s.minute): number {
    const at = (m: number) => { const h = Math.max(0, m / 60), i = Math.floor(h); this.upto(i + 1); return [mix(this.got[i], this.got[i + 1], h - i), mix(this.lost[i], this.lost[i + 1], h - i)]; };
    const [g1, l1] = at(now), [g0, l0] = from > 0 ? at(from) : [0, 0];
    return 1 - Math.exp(-Math.max(0, g1 - g0 * Math.exp(l0 - l1)));
  }
}

/** A bank's shape, in metres: how high it gets to windward, how far out from the wall that is and where it has run out; how high its tail to the lee is and how long; how round the thing is at its corners; and half the width kept clear before its door. `open`: the wind goes through it. */
interface Form { high: number; out: number; to: number; tail: number; trail: number; round: number; door?: number; open?: boolean }
const FORM: Record<string, Form> = {
  cabin: { high: 0.66, out: 1.15, to: 3.6, tail: 0.42, trail: 7, round: 0.4, door: 0.85 }, aframe: { high: 0.5, out: 0.85, to: 3, tail: 0.34, trail: 5, round: 0.5, door: 0.85 },
  leanto: { high: 0.44, out: 0.8, to: 2.7, tail: 0.32, trail: 4, round: 0.5, door: 1.45 }, quinzhee: { high: 0.44, out: 0.75, to: 2.8, tail: 0.32, trail: 4.6, round: 1.75, door: 0.65 }, debris: { high: 0.42, out: 0.75, to: 2.6, tail: 0.28, trail: 4, round: 0.8, door: 0.65 },
  wood: { high: 0.24, out: 0.5, to: 1.7, tail: 0.17, trail: 2.4, round: 0.3 }, rack: { high: 0.13, out: 0.35, to: 1.4, tail: 0.11, trail: 2, round: 0.4, open: true }, cache: { high: 0.19, out: 0.4, to: 1.5, tail: 0.16, trail: 2.4, round: 0.6, open: true },
  cairn: { high: 0.19, out: 0.4, to: 1.3, tail: 0.16, trail: 1.9, round: 0.36 }, hide: { high: 0.13, out: 0.4, to: 1.3, tail: 0.13, trail: 1.8, round: 0.15, open: true },
};
/** The small things' own size: half as long and half as wide as they are (metres), and how they're turned. */
const SMALL: Record<string, [long: number, wide: number, turn: number]> = { wood: [0.95, 0.66, -0.3], rack: [0.6, 0.6, 0], cache: [0.75, 0.75, 0], cairn: [0.36, 0.36, 0], hide: [0.95, 0.15, -0.8] };

/** One thing with snow against it: its form, its middle (metres), which way its length runs, half its length and width, and how much has come. A shelter's door is at the near end of its length. */
interface Heap extends Form { x: number; z: number; ax: number; az: number; long: number; wide: number; full: number }
/** How much of it is let lie before a door, 0..1: nobody lets their doorway fill. */
const doorway = (h: Heap, along: number, over: number) => (h.door ? Math.max(ease(h.door, h.door + 1, Math.abs(over)), ease(3, 4.4, -along - h.long), ease(0.1, 0.5, along + h.long)) : 1);
/** How high it lies at a place by one of them (metres), with all there can be, and never mind its door. `n`, `m`: how uneven it is there, -1..1. */
function heapAt(h: Heap, x: number, z: number, n: number, m: number): number {
  const dx = x - h.x, dz = z - h.z, along = dx * h.ax + dz * h.az, over = dz * h.ax - dx * h.az;
  const L = h.long - h.round, W = h.wide - h.round, p = Math.max(0, Math.abs(along) - L) * Math.sign(along), q = Math.max(0, Math.abs(over) - W) * Math.sign(over), off = Math.hypot(p, q);
  const d = (off || Math.max(Math.abs(along) - L, Math.abs(over) - W)) - h.round; // from its wall
  if (d > Math.max(h.to, h.trail) || d < -0.35 && !h.open) return 0;
  // Which way the wall there faces: 1 into the wind, -1 away from it.
  const face = off > 0.001 ? (p * h.ax - q * h.az) / off : 0, into = ease(-0.45, 0.6, face), out = h.out * (1 + 0.22 * m), foot = h.open ? 0.55 : 0.2;
  const bank = h.high * into * (d < out ? mix(foot, 1, ease(0.1, out, d)) : (1 - ease(out - 0.2, h.to * (1 + 0.12 * m), d)) ** 1.25) * (1 + 0.24 * n);
  // The tail: in still air behind it, narrowing as it goes.
  const west = Math.abs(h.long * h.ax) + Math.abs(h.wide * h.az), side = Math.abs(h.long * h.az) + Math.abs(h.wide * h.ax) - 0.3 * h.round, k = clamp((-dx - west) / h.trail), wide = side * (1.12 - 0.7 * k);
  const tail = h.tail * ease(-0.1 * west, west + 0.3, -dx) * (h.open ? 1 : ease(0.05, 1.3, d)) * (1 - ease(0.1, 1, k)) * (1 - ease(0.35, 1, Math.abs(dz + 0.25 * m * k) / wide)) * (1 + 0.24 * m);
  return Math.hypot(bank, tail) * (h.open ? 1 : ease(-0.35, 0, d));
}

/** What it needs to know of your camp (camp.ts): which way a shelter's body lies, where the fires are, and the woodpile and the hide, and how often it has been built. */
export interface Site { dirOf(st: Game['s']['structures'][number]): [number, number]; fires: { at: { x: number; z: number } }[]; /** And where one has been put out. */ readonly burnt?: { at: { x: number; z: number } }[]; pile(name: 'wood' | 'hide'): { x: number; z: number } | null; built: number }

/** Points to a tile, each way, as where moose have trodden (yard3d.ts), and steps between nothing and all of it. */
const FINE = 8, STEPS = 24;
/** How far under the ground its edge runs out (metres). */
const UNDER = 0.006;
export class Drifts {
  readonly mesh: THREE.Mesh;
  /** Goes up each time it has changed. */
  rev = 0;
  /** When each thing was finished, as far as this device knows: 0 for one it found there. */
  private since = new Map<number, number>();
  private high = new Map<number, number>(); private squares = new Set<number>(); private key = ''; private asked = ''; private blown: Blown; private noise: Noise;
  constructor(private g: Game, private land: Land, private site: Site, private run: string, sky?: ConstructorParameters<typeof Blown>[1]) {
    this.blown = new Blown(g, sky); this.noise = new Noise(g.world.seed ^ 0x277);
    this.mesh = new THREE.Mesh(blank(), land.ground); this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.renderOrder = 4; // before the ground it hides
    let kept: number[][] = []; if (run) try { kept = JSON.parse(shelf.getItem(`drift.${run}`) ?? '[]'); } catch { /* storage blocked or spoilt */ }
    for (const st of this.things()) { const was = kept.find(([id]) => id === st.id)?.[1] ?? 0; this.since.set(st.id, was <= g.s.minute ? was : 0); }
  }
  private things() { return this.g.s.structures.filter((st) => st.built && FORM[st.type]); }

  /** Looks in as the clock moves on; true if it lies differently now. */
  watch(): boolean {
    const g = this.g, s = g.s, ask = `${Math.floor(s.minute / 10)}|${this.site.built}`; if (ask === this.asked) return false;
    this.asked = ask;
    const all = this.things(); let fresh = this.since.size > all.length;
    for (const st of all) if (!this.since.has(st.id)) { this.since.set(st.id, s.minute); fresh = true; }
    if (fresh) { for (const id of this.since.keys()) if (!all.some((st) => st.id === id)) this.since.delete(id); if (this.run) try { shelf.setItem(`drift.${this.run}`, JSON.stringify([...this.since])); } catch { /* storage full or blocked */ } }
    const heaps: Heap[] = [], add = (type: string, x: number, z: number, from: number, dir?: [number, number]) => {
      const full = Math.round(this.blown.high(from) * STEPS) / STEPS; if (!full) return;
      const B = dir && BODY[type], [long, wide, turn] = B ? [(B.far - B.near) / 2, B.half, 0] : SMALL[type], [ax, az] = dir ?? [Math.cos(turn), Math.sin(turn)], mid = B ? (B.near + B.far) / 2 : 0;
      heaps.push({ ...FORM[type], x: x + ax * mid, z: z + az * mid, ax, az, long, wide, full });
    };
    for (const st of all) add(st.type, (st.x + 0.5) * S, (st.y + 0.5) * S, this.since.get(st.id)!, SHELTER_TYPES.includes(st.type) ? this.site.dirOf(st) : undefined);
    for (const name of ['wood', 'hide'] as const) { const p = this.site.pile(name); if (p) add(name, p.x, p.z, 0); }
    // It melts by a fire, and what's left of a kill is kept clear.
    const bare = [...[...this.site.fires, ...this.site.burnt ?? []].map((f) => [f.at.x, f.at.z, 1.5]), ...[s.carcass, s.wolfKill].flatMap((k) => (k ? [[(k.x + 0.5) * S, (k.y + 0.5) * S, 1.6]] : []))];
    const key = JSON.stringify([heaps.map((h) => [h.x, h.z, h.ax, h.high, h.full]), bare]); if (key === this.key) return false;
    const none = !heaps.length && !this.squares.size; this.key = key; if (none) return false;
    this.pile(heaps, bare); this.draw(); this.rev++; return true;
  }

  private cell(i: number, j: number) { return j * (this.g.world.w * FINE + 1) + i; }
  /** What each would come to with all there can be, worked out once: points of the quarter-metre grid, and how high. */
  private whole = new Map<string, [number, number][]>();
  private spread(h: Heap, bare: number[][]): [number, number][] {
    const name = `${h.x}|${h.z}|${h.ax}|${h.az}|${h.high}|${bare}`, had = this.whole.get(name); if (had) return had;
    const { w, h: H } = this.g.world, N = this.noise, R = this.land.relief, cell = S / FINE, out: [number, number][] = [], size = Math.hypot(h.long, h.wide), r = size + h.to * 1.15;
    for (let j = Math.max(1, Math.ceil((h.z - r) / cell)); j <= Math.min(H * FINE - 1, (h.z + r) / cell); j++) for (let i = Math.max(1, Math.ceil((h.x - Math.max(r, size + h.trail)) / cell)); i <= Math.min(w * FINE - 1, (h.x + r) / cell); i++) {
      const x = i * cell, z = j * cell; let v = heapAt(h, x, z, N.at(x * 0.55, z * 0.55) * 2 - 1, N.at(x * 0.3 + 40, z * 0.3) * 2 - 1); if (v < 0.012) continue;
      for (const [bx, bz, br] of bare) v *= ease(br, br + 1, Math.hypot(x - bx, z - bz));
      v *= ease(0.28, 0.55, R.at(i / FINE, j / FINE)); if (v >= 0.012 && !this.land.finer(i / FINE, j / FINE)) out.push([this.cell(i, j), v]); // none over the water, or in the moose's yard
    }
    if (this.whole.size > 40) this.whole.clear(); this.whole.set(name, out); return out;
  }
  /** How high it lies, by the quarter metre. */
  private pile(heaps: Heap[], bare: number[][]) {
    const { high, squares } = this, wide = this.g.world.w, row = wide * FINE + 1, cell = S / FINE, q = FINE / 2, doors = heaps.filter((h) => h.door); high.clear(); squares.clear();
    for (const h of heaps) for (const [k, v] of this.spread(h, bare)) { const was = high.get(k); high.set(k, was ? Math.hypot(was, v * h.full) : v * h.full); }
    for (const [k, v] of high) {
      const i = k % row, j = Math.floor(k / row); let u = Math.min(v, 0.9);
      // None lies in a shelter or before its door, whoever's drift it is; and it all runs out level.
      for (const h of doors) { const dx = i * cell - h.x, dz = j * cell - h.z, along = dx * h.ax + dz * h.az, over = dz * h.ax - dx * h.az; u *= Math.abs(along) < h.long - 0.35 && Math.abs(over) < h.wide - 0.35 ? 0 : doorway(h, along, over); }
      u = u * u / (u + 0.03); if (u <= 0.004) { high.delete(k); continue; }
      high.set(k, u); for (const b of [0, 1]) for (const a of [0, 1]) squares.add(Math.floor((j - b) / q) * wide * 2 + Math.floor((i - a) / q));
    }
  }
  /** Whether any lies on the half-tile square of the ground a point (tiles) is in, so it's drawn finer there. */
  finer = (x: number, y: number) => this.squares.has(Math.floor(y * 2) * this.g.world.w * 2 + Math.floor(x * 2));
  /** How high it lies at a point in tiles (metres), by the same triangles it's drawn with. */
  at(x: number, y: number): number {
    if (!this.squares.size || !this.finer(x, y)) return 0;
    const fx = x * FINE, fy = y * FINE, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, h = (a: number, b: number) => this.high.get(this.cell(i + a, j + b)) ?? 0;
    return u + v <= 1 ? h(0, 0) + (h(1, 0) - h(0, 0)) * u + (h(0, 1) - h(0, 0)) * v : h(1, 1) + (h(0, 1) - h(1, 1)) * (1 - u) + (h(1, 0) - h(1, 1)) * (1 - v);
  }

  private worn = new Map<number, number[]>();
  private wears(i: number, j: number) { const k = j * (this.g.world.w * FINE + 1) + i; let v = this.worn.get(k); if (!v) this.worn.set(k, v = this.land.wears(i / 2, j / 2)); return v; }
  /** A point of it, as `Land.corner` tells the ground's own: how high, which way it faces, its covers and its colour (and a nought). */
  private point(k: number, out: number[] | Float32Array, o: number) {
    const { land: { relief: R }, high } = this, row = this.g.world.w * FINE + 1, q = FINE / 2, e = 2 * S / FINE, H = (k: number) => high.get(k) ?? 0, i = k % row, j = Math.floor(k / row), x = i / FINE, y = j / FINE, h = H(k), [lx, ly] = R.lean(x, y), nx = -lx - (H(k + 1) - H(k - 1)) / e, nz = -ly - (H(k + row) - H(k - row)) / e, l = Math.hypot(nx, 1, nz);
    // The ground's own covers there, carried across its own triangles. They come to 4, and 1 more where it's all drift, which is how the ground's shader knows (land.ts).
    const a = Math.floor(i / q), b = Math.floor(j / q), u = i / q - a, v = j / q - b, low = u + v <= 1, A = this.wears(low ? a : a + 1, low ? b : b + 1), B = this.wears(low ? a + 1 : a, low ? b : b + 1), C = this.wears(low ? a : a + 1, low ? b + 1 : b), s = low ? u : 1 - u, t = low ? v : 1 - v, has = A.map((c, n) => c + (B[n] - c) * s + (C[n] - c) * t), sum = has[0] + has[1] + has[2] + has[3] || 1, all = (4 + ease(0, 0.07, h)) / sum;
    out[o] = R.at(x, y) + h; out[o + 1] = nx / l; out[o + 2] = 1 / l; out[o + 3] = nz / l; for (let n = 0; n < 4; n++) out[o + 4 + n] = has[n] * all; for (let n = 0; n < 3; n++) out[o + 8 + n] = has[4 + n]; out[o + 11] = 0;
  }

  /** Where in the sheet each half-tile square of it is, and what was there before someone else drew it (`hole`). */
  private runs = new Map<number, [number, number]>(); private drawn: Uint32Array | null = null;
  private draw() {
    const { high } = this, row = this.g.world.w * FINE + 1, made = new Map<number, number>(), pos: number[] = [], nor: number[] = [], col: number[] = [], cov: number[] = [], ix: number[] = [], H = (k: number) => high.get(k) ?? 0, q = FINE / 2, D: number[] = []; this.worn.clear();
    const corner = (k: number) => {
      const was = made.get(k); if (was !== undefined) return was; this.point(k, D, 0);
      pos.push(k % row / FINE * S, D[0] - (H(k) ? 0 : UNDER), Math.floor(k / row) / FINE * S); nor.push(D[1], D[2], D[3]); cov.push(D[4], D[5], D[6], D[7]); col.push(D[8], D[9], D[10]);
      made.set(k, pos.length / 3 - 1); return pos.length / 3 - 1;
    };
    const cells = new Map<number, number[]>(), seen = new Set<number>(); for (const n of high.keys()) for (const k of [n, n - 1, n - row, n - row - 1]) if (!seen.has(k)) { seen.add(k); const s = Math.floor(Math.floor(k / row) / q) * this.g.world.w * 2 + Math.floor(k % row / q), all = cells.get(s); if (all) all.push(k); else cells.set(s, [k]); }
    this.runs.clear(); for (const [s, all] of cells) {
      const from = ix.length; for (const k of all) { const a = H(k), b = H(k + 1), c = H(k + row), d = H(k + row + 1); if (a || b || c) ix.push(corner(k), corner(k + row), corner(k + 1)); if (b || c || d) ix.push(corner(k + 1), corner(k + row), corner(k + row + 1)); }
      this.runs.set(s, [from, ix.length]);
    }
    const g = new THREE.BufferGeometry(); for (const [name, v, n] of [['position', pos, 3], ['normal', nor, 3], ['cover', cov, 4], ['color', col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, n));
    this.drawn = new Uint32Array(ix); g.setIndex(new THREE.BufferAttribute(this.drawn.slice(), 1)); g.computeBoundingSphere(); this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.visible = ix.length > 0;
  }

  // For the snow that's really pushed down (pressed.ts), which goes into drifts too: it draws such squares itself, in finer pieces.
  /** Whether a half-tile square of the ground has any on it, and isn't cut finely for something else. */
  has = (s: number) => { const W = this.g.world.w * 2; return this.squares.has(s) && !this.land.relief.cuts.has(s % W, Math.floor(s / W)); };
  /** Each point of such a square, `CUTS` across and row by row, on the very triangles it's drawn with. */
  points(s: number, out: Float32Array) {
    const W = this.g.world.w * 2, q = FINE / 2, n = q + 1, i0 = s % W * q, j0 = Math.floor(s / W) * q, own = new Float32Array(n * n * 12); this.worn.clear();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.point(this.cell(i0 + i, j0 + j), own, (j * n + i) * 12);
    for (let b = 0; b <= CUTS; b++) for (let a = 0; a <= CUTS; a++) {
      const x = a * q / CUTS, y = b * q / CUTS, i = Math.min(q - 1, Math.floor(x)), j = Math.min(q - 1, Math.floor(y)), u = x - i, v = y - j, w = u + v <= 1 ? [1 - u - v, u, v, 0] : [0, 1 - v, 1 - u, u + v - 1], k = (j * n + i) * 12, o = (b * (CUTS + 1) + a) * 12;
      for (let t = 0; t < 12; t++) out[o + t] = own[k + t] * w[0] + own[k + 12 + t] * w[1] + own[k + n * 12 + t] * w[2] + own[k + n * 12 + 12 + t] * w[3];
    }
  }
  /** Leaves out one of its squares, which someone else draws, or puts it back. */
  hole(s: number, open: boolean) {
    const at = this.runs.get(s), ix = this.mesh.geometry.index; if (!at || !ix || !this.drawn) return; const [a, b] = at, all = ix.array as Uint32Array;
    if (open) all.fill(0, a, b); else all.set(this.drawn.subarray(a, b), a); ix.addUpdateRange(a, b - a); ix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); }
}
