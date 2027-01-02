/**
 * The ground and the water: the map's own tiles and land heights (../../src/sim/world.ts) smoothed
 * into hills, shores, creek beds and a lake bed, plus the lake's surface, which skins over, freezes
 * and takes snow with the season.
 */
import * as THREE from 'three';
import { Tile, type World } from '../../src/sim/world';
import { Noise, hashXY } from '../../src/game/art/noise';
import { SWELL } from './art/bedrock';
import { CUT, S, STIRRED, U, patch, clamp, ease, mix, rand, type Patch } from './kit';
import { DETAIL, groupShape, model, modelReady, ranged } from './models';
import type { Textures } from './paint';
import { CRYSTALS } from './scans';
import { banks, dressBanks, faceBrinks, type Out, stream, type Squares, type Unmoved } from './banks';
import { Pits } from './pits';
import { Cushions, type Moss } from './bogs';
import { Stones, creekStones, shoreStones } from './stones';
import { BODY } from './eye';
import { Ledges } from './ledges';
import { troddenShape, type Trodden } from './yard3d';
import { FIRES, FIRE_GROUND } from './firemarks';
import { FLECKS, FLECK_GROUND } from './flecks';
import { HEATH_GROUND, Heath, heathed } from './heath';
import { CARPET, fallen } from './leaves';
import { SEA, SEA_U, SEA_V, Sea, ponds, reach } from './sea';

/** Takes your headlamp's light out of `sunny`. */
const UNLIT = `
        #if NUM_SPOT_LIGHTS > 0
        { IncidentLight lamp; getSpotLightInfo(spotLights[0], geometryPosition, lamp); sunny *= 1.0 - clamp(dot(lamp.color * diffuseColor.rgb, vec3(0.33)) * saturate(dot(geometryNormal, lamp.direction)) * RECIPROCAL_PI / max(dot(reflectedLight.directDiffuse, vec3(0.33)), 1e-5), 0.0, 1.0); }
        #endif
`;
/** How far down the bottom of a bog's pool is under its water, at most (metres): over your ankles. */
export const POOL = 0.15;
const CHUNK = 16, FINELY = 2; // (and its finely cut squares in so many pieces a side)
/** The ground is drawn after what stands on it, so what's hidden costs nothing. */
const GROUND = 5;

/**
 * How much of the sky still water at a spot shows, 0..1, seen from `to`: none where a tree stands in the way. They're the ones that do stand there, by the shade under them
 * (the more of it, the nearer the trunk, and the higher they reach), at four steps out; and the edge of the wood all round.
 */
export const MIRRORED = `float mirrored(vec2 at, vec3 to) {
  vec2 out2 = -normalize(to.xz + 1e-4); float up = to.y / max(0.05, length(to.xz)), much = smoothstep(0.34, 0.16, up + 0.3 * (textureLod(uGrain, (at + out2 * 30.0) * 0.06, 4.0).r - 0.5));
  for (int i = 0; i < 4; i++) { float far = i == 0 ? 3.5 : i == 1 ? 7.0 : i == 2 ? 12.5 : 20.0; vec2 q = at + out2 * far; much = max(much, smoothstep(0.0, 0.14, texture2D(uMarks, q / uSize).a - 0.24 - 0.06 * far * up + 1.2 * (textureLod(uGrain, q * 0.31, 3.5).r - 0.5))); }
  return 1.0 - 0.94 * much; }`;

export const isLake = (t: number) => t === Tile.Water || t === Tile.Deep;

/** The tiles that have one of these within `r` of them, across and aslant. */
function about(of: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const out = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (of[y * w + x]) for (let b = Math.max(0, y - r); b <= Math.min(h - 1, y + r); b++) out.fill(1, b * w + Math.max(0, x - r), b * w + Math.min(w - 1, x + r) + 1); return out;
}

/** Steps to the nearest tile that passes `is`, up to `max` (8-way). */
function distance(w: number, h: number, is: (i: number) => boolean, max: number): Float32Array {
  const d = new Float32Array(w * h).fill(max);
  for (let i = 0; i < d.length; i++) if (is(i)) d[i] = 0;
  const relax = (i: number, x: number, y: number, dx: number, dy: number, c: number) => {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h) d[i] = Math.min(d[i], d[ny * w + nx] + c);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; relax(i, x, y, -1, 0, 1); relax(i, x, y, 0, -1, 1); relax(i, x, y, -1, -1, 1.41); relax(i, x, y, 1, -1, 1.41); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; relax(i, x, y, 1, 0, 1); relax(i, x, y, 0, 1, 1); relax(i, x, y, 1, 1, 1.41); relax(i, x, y, -1, 1, 1.41); }
  return d;
}

/** How open rock swells and steps at a place (metres), as the picture painted on it does (`uBed`, laid on the same way in the ground's shader). */
const swell = (() => {
  const { n, metres, low, high } = SWELL, h = Uint8Array.from(atob(SWELL.at), (c) => c.charCodeAt(0));
  return (x: number, z: number): number => {
    const u = ((0.8 * x - 0.6 * z) / metres % 1 + 2) * n - 0.5, v = ((-0.6 * x - 0.8 * z) / metres % 1 + 2) * n - 0.5, i = Math.floor(u), j = Math.floor(v), at = (a: number, b: number) => h[(j + b) % n * n + (i + a) % n];
    return low + mix(mix(at(0, 0), at(1, 0), u - i), mix(at(0, 1), at(1, 1), u - i), v - j) / 255 * (high - low);
  };
})();

/** Into how many a half-tile square is cut each way where the ground has a shape of its own finer than those; and how far down a creek's bed lies under its water (metres). */
export const CUTS = 8; const BED = 0.5, FALL = 0.45;
/**
 * The ground's small shape: how far up or down from its half-tile squares it goes at each point of a grid `CUTS` times finer, in the squares that have any. Nothing at all along
 * the edge to a square that hasn't, so they meet without a crack. Worked out a piece of the map at a time, as someone first asks.
 */
export class Cuts {
  /** For each square where its numbers start, or -1 for none, or -2 while nobody has asked. */
  private of: Int32Array; private all = new Float32Array(P2 * 1024); private many = 0;
  constructor(readonly w: number, readonly h: number, private make: (i: number, j: number, out: Float32Array) => boolean) { this.of = new Int32Array(w * h).fill(-2); }
  private work(i: number, j: number) {
    const a = Math.floor(i / PATCH), b = Math.floor(j / PATCH);
    const one = new Float32Array(P2);
    for (let y = b * PATCH; y < Math.min(this.h, (b + 1) * PATCH); y++) for (let x = a * PATCH; x < Math.min(this.w, (a + 1) * PATCH); x++) {
      if (!this.make(x, y, one)) { this.of[y * this.w + x] = -1; continue; }
      if ((this.many + 1) * P2 > this.all.length) { const more = new Float32Array(this.all.length * 2); more.set(this.all); this.all = more; }
      this.all.set(one, this.many * P2); this.of[y * this.w + x] = this.many++ * P2;
    }
  }
  /** Whether a square (half tiles) has any. */
  has(i: number, j: number): boolean { if (i < 0 || j < 0 || i >= this.w || j >= this.h) return false; return this.from(i, j) >= 0; }
  private from(i: number, j: number): number { const k = j * this.w + i; if (this.of[k] === -2) this.work(i, j); return this.of[k]; }
  /** Works a square that has any out again. */
  again(i: number, j: number) { if (!this.has(i, j)) return; const from = this.of[j * this.w + i], one = new Float32Array(P2); if (!this.make(i, j, one)) one.fill(0); this.all.set(one, from); }
  /** How far up a point of it is, `p` and `q` of CUTS across its square. */
  point(i: number, j: number, p: number, q: number): number { return this.has(i, j) ? this.all[this.of[j * this.w + i] + q * (CUTS + 1) + p] : 0; }
  /** The same counted over all squares from the map's corner, whichever of them that falls in. */
  fine(a: number, b: number): number { const i = Math.min(this.w - 1, Math.floor(a / CUTS)), j = Math.min(this.h - 1, Math.floor(b / CUTS)); return a < 0 || b < 0 ? 0 : this.point(i, j, a - i * CUTS, b - j * CUTS); }
  at(x: number, y: number): number {
    const fx = x * 2, fy = y * 2, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= this.w || j >= this.h) return 0; const from = this.from(i, j); if (from < 0) return 0;
    const u = (fx - i) * CUTS, v = (fy - j) * CUTS, p = Math.min(CUTS - 1, Math.floor(u)), q = Math.min(CUTS - 1, Math.floor(v)), a = u - p, b = v - q, g = this.all, k = from + q * (CUTS + 1) + p, n = CUTS + 1;
    return a + b <= 1 ? g[k] + (g[k + 1] - g[k]) * a + (g[k + n] - g[k]) * b : g[k + n + 1] + (g[k + n] - g[k + n + 1]) * (1 - a) + (g[k + 1] - g[k + n + 1]) * (1 - b);
  }
  /** How it leans, metres up a metre, east and south, from `over` points to each side. (Steps in rock run at a slant across the points: told from next to it, each comes out fluted.) */
  lean(x: number, y: number, over = 0.5): [number, number] {
    const i = Math.floor(x * 2), j = Math.floor(y * 2), e = over / CUTS; if (!this.has(i, j)) return [0, 0];
    return [(this.at(x + e, y) - this.at(x - e, y)) / (2 * e * S), (this.at(x, y + e) - this.at(x, y - e)) / (2 * e * S)];
  }
}
const PATCH = 32, P2 = (CUTS + 1) ** 2;
/** How much each of four points in a row counts on the smooth line through them, at each of a square's points from the second to the third (Catmull and Rom's curve). */
const THROUGH = Array.from({ length: CUTS + 1 }, (_, k) => { const t = k / CUTS; return [0.5 * t * (2 * t - 1 - t * t), 1 + 0.5 * t * t * (3 * t - 5), 0.5 * t * (1 + 4 * t - 3 * t * t), 0.5 * t * t * (t - 1)]; }).flat();
/** The same of the softer line that only goes by them. */
const PAST = Array.from({ length: CUTS + 1 }, (_, k) => { const t = k / CUTS; return [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (3 * t * (1 + t - t * t) + 1) / 6, t ** 3 / 6]; }).flat();

/** Height of the land in metres, worked out once per map. Kept free of the renderer so tests can check it. */
export class Relief {
  readonly w: number;
  readonly h: number;
  /** Heights on a half-tile grid, (2w + 1) x (2h + 1); and the creek's surface there. */
  readonly grid: Float32Array;
  readonly creek: Float32Array;
  readonly n: number;
  /** Steps to the nearest lake tile, up to 40. */
  readonly toLake: Float32Array;
  private shingle: Noise;
  private bed: Float32Array;
  private bank: Float32Array;
  /** How high the water of a creek stands, tile by tile (for the tiles beside one too), and which tiles are creek. */
  private stream: Float32Array; private brook: Uint8Array; private bump: Noise;
  /** Which way each creek tile's water runs (x, y), and how fast, 0..1. */
  private flow: Float32Array;
  /** Which tiles are rock that's broken into blocks: none near a creek, a lake or the map's edge, which have a shape of their own there; and those blocks. */
  private stone: Uint8Array; private peat: Uint8Array; /** Tiles with any of those within so many of them: asked for at every point. */ private byStone: Uint8Array; private byPeat: Uint8Array; private byBrook: Uint8Array; private ledges: Ledges;
  /** The ground's own small shape, finer than its squares: see `carve`. */
  readonly cuts: Cuts;

  constructor(readonly world: World) {
    const { w, h, tiles } = world;
    this.w = w; this.h = h;
    let a = Float32Array.from({ length: w * h }, (_, i) => (isLake(tiles[i]) ? 0 : world.heights?.[i] ?? 1));
    for (let pass = 0; pass < 3; pass++) a = blur(a, w, h, 2);
    const toLake = this.toLake = distance(w, h, (i) => isLake(tiles[i]), 40), toLand = distance(w, h, (i) => !isLake(tiles[i]), 12);
    const noise = new Noise(world.seed ^ 0x3d); this.shingle = new Noise(world.seed ^ 0x91);
    this.bed = new Float32Array(w * h); this.bank = new Float32Array(w * h);
    const rocky = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, t = tiles[i];
      if (isLake(t)) { this.bed[i] = this.bank[i] = -along(DROPS, toLand[i]) - 0.42 * clamp(toLand[i] - 4, 0, 5); continue; }
      const inland = ease(1.2, 7, toLake[i]);
      const roll = (noise.at(x / 5, y / 5) - 0.5) * 1.5 * inland;
      let v = along(RISES, toLake[i]) + a[i] * 2.3 * inland + roll;
      if (t === Tile.Rock) { v += 0.75 + noise.at(x / 3.6 + 9, y / 3.6) * 0.9; rocky[i] = 1; }
      if (t === Tile.Bog) v -= 0.12;
      this.bank[i] = Math.max(Math.min(0.25, along(RISES, toLake[i]) * 0.8), v);
      this.bed[i] = this.bank[i];
    }
    this.brook = Uint8Array.from(tiles, (t) => +(t === Tile.Creek)); this.bump = noise; this.flow = new Float32Array(w * h * 3); this.stream = this.runs();
    for (let i = 0; i < w * h; i++) if (this.brook[i]) { this.bank[i] = this.stream[i] + 0.38; this.bed[i] = this.stream[i] - BED; }
    const n = this.n = w * 2 + 1, m = h * 2 + 1;
    this.grid = new Float32Array(n * m); this.creek = new Float32Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const x = i / 2, y = j / 2, k = j * n + i;
      const bump = (noise.at(x * 0.9 + 31, y * 0.9) - 0.5) * 0.28;
      const v = this.sample(this.bed, x, y), rock = this.sample(rocky, x, y);
      this.grid[k] = v + bump * (v < 0 ? 0.3 : mix(0.25, 1, ease(0.2, 0.6, v))) * (1 - 0.7 * rock) + (rock && swell(x * S, y * S) * 1.25 * rock);
      this.creek[k] = this.sample(this.stream, x, y);
    }
    const rooted = new Set(world.objects.filter((o) => /spruce|birch|snag|stump/.test(o.type)).map((o) => o.y * w + o.x)); // (a tree stands where there's some soil)
    this.stone = new Uint8Array(w * h); for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
      const i = y * w + x; let ok = rocky[i] > 0 && toLake[i] >= 6 && !rooted.has(i); for (let b = -4; ok && b < 5; b++) for (let a = -4; ok && a < 5; a++) ok = !this.brook[clamp(y + b, 0, h - 1) * w + clamp(x + a, 0, w - 1)]; this.stone[i] = +ok;
    }
    // (none near a creek, a lake or broken rock: those squares are cut by other rules)
    this.peat = new Uint8Array(w * h); const firm = (i: number) => isLake(tiles[i]) || this.brook[i] > 0 || this.stone[i] > 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; let ok = tiles[i] === Tile.Bog; for (let b = -4; ok && b < 5; b++) for (let a = -4; ok && a < 5; a++) ok = !firm(clamp(y + b, 0, h - 1) * w + clamp(x + a, 0, w - 1)); this.peat[i] = +ok; }
    this.cushions = new Cushions(w, h, world.seed | 0, noise); this.byStone = about(this.stone, w, h, 2); this.byPeat = about(this.peat, w, h, 1); this.byBrook = about(this.brook, w, h, 1);
    this.ledges = new Ledges({ height: (x, y) => this.on(this.grid, x, y), slope: (x, y) => this.slope(x, y) }, noise, world.seed | 0);
    this.pits = new Pits(w, world.objects, (x, y) => { const i = y * w + x; return x > 1 && y > 1 && x < w - 2 && y < h - 2 && toLake[i] > 2 && !this.byBrook[i] && !this.byStone[i] && !this.byPeat[i]; }, (x, y) => this.on(this.grid, x, y), noise);
    this.cuts = new Cuts(w * 2, h * 2, (i, j, out) => this.carve(i, j, out));
    for (const o of world.objects) if (o.type === 'rocks' && this.stony(o.x * 2, o.y * 2)) { const q = hashXY(o.x, o.y, o.id), x = o.x + 0.5 + ((q & 15) / 15 - 0.5) * 0.54, y = o.y + 0.5 + (((q >>> 4) & 15) / 15 - 0.5) * 0.54; this.lies.set(o.y * w + o.x, [x, y, this.ledges.at(x, y)]); } // (where plants.ts puts it)
  }
  /** Where trees were pulled up by the roots (pits.ts). */
  readonly pits: Pits;
  private still: Float32Array | null = null;
  /** Corner by corner, whether the water nearest to it is a pond (1) or the lake (0): see sea.ts. */
  get ponds(): Float32Array { return this.still ??= ponds(this); }
  /** The same at a place in tiles. */
  pond(x: number, y: number): number { return this.on(this.ponds, x, y); }
  /** The same for its edge: most of a pond's is soft, but here and there a stretch is stony all the same. */
  soft(x: number, y: number): number { const p = this.pond(x, y); return p && p * ease(0.68, 0.60, this.shingle.at(x * 0.085 + 210, y * 0.085 + 77)); }
  /** How much of a pond's soft edge the ground is at a spot (0..1): peat in the water and by it, and wet moss a stride or two back from that. */
  mire(x: number, y: number): number { const d = this.sample(this.toLake, x, y); return d > 3 ? 0 : this.soft(x, y) * ease(2.3, 1.1, d + (this.shingle.at(x * 0.45 + 31, y * 0.45 + 12) - 0.5) * 1.1); }
  /**
   * How light shingle is at a spot, `up` metres over the water (1 as its picture has it). Waves sort it: each storm leaves a bar of coarse stones, dark with the gaps between them, at the height
   * it reached, with fine pale gravel washed in behind, and stones lie together in patches. One even tone of it was a smooth white bank from ten metres on.
   */
  sorted(x: number, y: number, up: number): number {
    const N = this.shingle, wind = (N.at(x * 0.9 + 60, y * 0.9 + 5) - 0.5) * 0.30, bar = N.at((up + wind) * 9 + 300, x * 0.25 + y * 0.25), patch = N.at(x * 2.1 + 17, y * 2.1 + 90), bit = N.at(x * 6.3 + 41, y * 6.3);
    return mix(0.52, 1.0, ease(0.30, 0.70, bar * 0.5 + patch * 0.28 + bit * 0.22));
  }
  /** How much of a shingle beach the ground is at a spot (0..1): along lakes, but for bogs and ponds, where no wave is high enough to wash one clean, as far up as the waves of a fall storm reach. */
  beach(x: number, y: number): number {
    const { w, h, tiles } = this.world, D = this.toLake, t = tiles[clamp(Math.floor(y), 0, h - 1) * w + clamp(Math.floor(x), 0, w - 1)];
    const u = clamp(x - 0.5, 0, w - 1.001), v = clamp(y - 0.5, 0, h - 1.001), i = Math.floor(u), j = Math.floor(v), k = j * w + i, a = u - i, b = v - j;
    if (D[k] > 2 || t === Tile.Bog || t === Tile.Rock) return 0;
    const d = mix(mix(D[k], D[k + 1], a), mix(D[k + w], D[k + w + 1], a), b);
    return ease(1.5, 0.95, d + (this.shingle.at(x * 0.45 + 31, y * 0.45 + 12) - 0.5) * 1.1) * (1 - this.soft(x, y));
  }
  /** Tile-centre values, blended between centres, at a point in tiles. */
  private sample(a: ArrayLike<number>, x: number, y: number): number {
    const fx = clamp(x - 0.5, 0, this.w - 1.001), fy = clamp(y - 0.5, 0, this.h - 1.001);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0, w = this.w;
    return mix(mix(a[y0 * w + x0], a[y0 * w + x0 + 1], u), mix(a[(y0 + 1) * w + x0], a[(y0 + 1) * w + x0 + 1], u), v);
  }
  /** The ground's height at a point in tiles (the lake bed under water). */
  at(x: number, y: number): number { return this.on(this.grid, x, y) + this.cuts.at(x, y); }
  private on(g: Float32Array, x: number, y: number): number {
    const fx = clamp(x * 2, 0, this.n - 1.001), fy = clamp(y * 2, 0, this.h * 2 - 0.001);
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, n = this.n, k = j * n + i;
    // The same two triangles the mesh draws, so feet stay on the ground.
    return u + v <= 1 ? g[k] + (g[k + 1] - g[k]) * u + (g[k + n] - g[k]) * v
      : g[k + n + 1] + (g[k + n] - g[k + n + 1]) * (1 - u) + (g[k + 1] - g[k + n + 1]) * (1 - v);
  }
  /** How it leans there as it's lit (its corners' own directions, carried across): metres up a metre, east and south. */
  lean(x: number, y: number): [number, number] { const [ax, ay] = this.slope(x, y), [cx, cy] = this.cuts.lean(x, y, this.stony(Math.floor(x * 2), Math.floor(y * 2)) ? 1.3 : 0.5); return [ax + cx, ay + cy]; }
  /** How its squares lean, without what's cut finer into them. */
  slope(x: number, y: number): [number, number] {
    const fx = clamp(x * 2, 1, this.n - 2.001), fy = clamp(y * 2, 1, this.h * 2 - 1.001), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, g = this.grid, n = this.n, k = j * n + i, low = u + v <= 1;
    const [a, p, q] = low ? [1 - u - v, u, v] : [u + v - 1, 1 - v, 1 - u], o = low ? k : k + n + 1, up = (d: number) => (a * (g[o + d] - g[o - d]) + p * (g[k + 1 + d] - g[k + 1 - d]) + q * (g[k + n + d] - g[k + n - d])) / S;
    return [up(1), up(n)];
  }
  /**
   * How high each creek's water stands. Water runs downhill and lies level from bank to bank, so it's worked out from each creek's far end to where it comes out: never higher than it
   * was further up, nor than the lower of its banks. Where the land swells up in its way it has cut itself deeper, and the banks have slumped to meet it.
   */
  private runs(): Float32Array {
    const { w, h, brook, bank } = this, n = w * h, at = new Float32Array(n), far = new Int32Array(n).fill(-1), near = (i: number, f: (k: number) => void) => { const x = i % w, y = (i - x) / w; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if ((a || b) && x + a >= 0 && y + b >= 0 && x + a < w && y + b < h) f((y + b) * w + x + a); };
    const want = (i: number) => { let v = bank[i]; near(i, (k) => { if (!brook[k] && !isLake(this.world.tiles[k])) v = Math.min(v, bank[k] + 0.12); }); return Math.max(0.03, v - 0.38); };
    for (let s = 0; s < n; s++) {
      if (!brook[s] || far[s] >= 0) continue;
      // One creek: where it comes out into a lake, or else its lowest place; then each of its tiles by how far that is from there.
      const all = [s], mouths: number[] = []; far[s] = 0; for (let k = 0; k < all.length; k++) near(all[k], (q) => { if (brook[q] && far[q] < 0) { far[q] = 0; all.push(q); } });
      for (const i of all) { let out = false; near(i, (q) => { out ||= isLake(this.world.tiles[q]); }); if (out) mouths.push(i); at[i] = want(i); far[i] = -1; }
      if (!mouths.length) mouths.push(all.reduce((a, b) => (at[b] < at[a] ? b : a)));
      const order = [...mouths]; for (const i of order) far[i] = 0; for (let k = 0; k < order.length; k++) near(order[k], (q) => { if (brook[q] && far[q] < 0) { far[q] = far[order[k]] + 1; order.push(q); } });
      for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; let v = at[i]; near(i, (q) => { if (brook[q] && far[q] > far[i]) v = Math.min(v, at[q]); }); at[i] = Math.max(v, at[i] - 1.3); }
      for (let pass = 0; pass < 3; pass++) { const was = order.map((i) => { let v = at[i] * 2, c = 2; near(i, (q) => { if (brook[q]) { v += at[q]; c++; } }); return v / c; }); order.forEach((i, k) => { at[i] = was[k]; }); }
      // It doesn't fall evenly: it stands nearly level in pools, and drops from each to the next over a short run of stones.
      for (const i of order) { const q = at[i] / FALL, k = Math.floor(q); at[i] = Math.max(0.03, FALL * (k + 0.12 * (q - k) + 0.88 * ease(0.6, 1, q - k))); }
    }
    // Which way it runs there: to where it's nearer its end, and faster the steeper it goes.
    for (let i = 0; i < n; i++) {
      if (far[i] < 0) continue; let x = 0, y = 0, most = 0; const ix = i % w, iy = (i - ix) / w;
      near(i, (q) => { const dx = q % w - ix, dy = (q - q % w) / w - iy, l = Math.hypot(dx, dy); if (brook[q]) { const k = far[i] - far[q]; x += k * dx / l; y += k * dy / l; most = Math.max(most, Math.abs(at[i] - at[q]) / (l * S)); } else if (!far[i] && isLake(this.world.tiles[q])) { x += dx / l; y += dy / l; } });
      const l = Math.hypot(x, y) || 1; this.flow.set([x / l, y / l, ease(0.03, 0.17, most)], i * 3);
    }
    // Beside it: the same water, so it meets its banks level; and the banks themselves, two tiles out.
    for (let ring = 1; ring <= 2; ring++) {
      const put: [number, number][] = [];
      for (let i = 0; i < n; i++) { if (far[i] >= 0) continue; let v = 0, c = 0; near(i, (q) => { if (far[q] >= 0) { v += at[q]; c++; } }); if (c) put.push([i, v / c]); }
      for (const [i, v] of put) { at[i] = isLake(this.world.tiles[i]) ? -0.12 : v; far[i] = 0; const t = this.world.tiles[i], cap = v + 0.38 + (ring === 1 ? 0.45 : 1.3); if (!isLake(t) && bank[i] > cap) this.bed[i] = bank[i] = cap + (bank[i] - cap) * (t === Tile.Rock ? (ring === 1 ? 0.4 : 0.6) : ring === 1 ? 0.25 : 0.55); }
    }
    for (let i = 0; i < n; i++) if (far[i] < 0) at[i] = bank[i] - 0.38;
    return at;
  }
  /** What's cut finer into the half-tile square whose corner is (i, j), if anything: into `out`, metres up at each of its points. */
  private carve(i: number, j: number, out: Float32Array): boolean {
    const near = this.byBrook[(j >> 1) * this.w + (i >> 1)] > 0; const shore = this.lap(i, j, out); if (!near) return shore || this.split(i, j, out) || this.heave(i, j, out) || this.dig(i, j, out); if (!shore) out.fill(0);
    const N = this.bump, way = [0, 0, 0]; let most = shore ? 1 : 0;
    for (let q = 0, k = 0; q <= CUTS; q++) for (let p = 0; p <= CUTS; p++, k++) {
      const x = (i + p / CUTS) / 2, y = (j + q / CUTS) / 2, m = this.inBrook(x, y); if (m < 0.02) continue;
      const rag = (N.at(x * 1.9 + 3, y * 1.9 + 40) - 0.5) * 0.19 + (N.at(x * 4.3 + 70, y * 4.3) - 0.5) * 0.11, c = m + rag * ease(0.06, 0.25, m), water = this.on(this.creek, x, y), land = this.sample(this.bank, x, y) + (N.at(x * 0.9 + 31, y * 0.9) - 0.5) * 0.28;
      // Turf and roots hold a bank's lip up; under it the earth has come away steeply, down to a bed of stones with a deeper run down its middle.
      const lip = ease(0.25, 0.40, c), run = ease(0.42, 0.62, c), bed = water - 0.10 - (BED - 0.02) * run * (this.flowAt(x, y, way), 1 - 0.6 * way[2]) + (N.at(x * 2.4 + 11, y * 2.4 + 5) - 0.5) * 0.22 * run + (N.at(x * 6.5, y * 6.5 + 9) - 0.5) * 0.07;
      const over = Math.max(land - water, 0.16 * ease(-0.1, 0.25, land)), top = water + mix(over, Math.min(over, 0.32 + 0.3 * Math.tanh((over - 0.32) * 0.8) + 0.2 * Math.max(0, over - 1)), ease(0.0, 0.3, c)), v = mix(top, bed, lip * 0.5 + 0.5 * ease(0.31, 0.47, c));
      const up = v - this.on(this.grid, x, y); out[k] = out[k] * ease(0.14, 0.02, m) + up * ease(0.02, 0.14, m) * (up > 0 ? ease(0, 0.3, land) : 1); // (and no bar across where it comes out into a lake)
      most = Math.max(most, Math.abs(out[k]));
    }
    return most > 0.002;
  }
  /** Whether a square (half tiles) is a bog's, cushions of moss and all (bogs.ts): those are drawn with every other point, which is as fine as they're shaped. */
  boggy(i: number, j: number): boolean { return this.mossy(i, j) && this.cuts.has(i, j); }
  private mossy(i: number, j: number): boolean { return this.byPeat[(j >> 1) * this.w + (i >> 1)] > 0; }
  /** How much of a bog a place is, 0..1: with no edge where its tiles have them. */
  bog(x: number, y: number): number { return ease(0.40, 0.85, this.sample(this.peat, x, y) + (this.bump.at(x * 0.8 + 17, y * 0.8 + 29) - 0.5) * 0.25); }
  private cushions: Cushions; private moss: Moss = { up: 0, on: 0, which: 0, wet: 0 };
  /** What grows there, if it's one; where you've built it has been trodden level, and no water stands there. */
  mossAt(x: number, y: number): Moss { const [a, b] = this.slope(x, y), m = this.cushions.at(x, y, ease(0.20, 0.10, Math.hypot(a, b)), this.moss), k = this.built.length ? this.rough(x, y) : 1; m.up *= k; m.on *= k; m.wet *= k; return m; }
  private heave(i: number, j: number, out: Float32Array): boolean {
    if (!this.mossy(i, j)) return false; let most = 0; const n = CUTS + 1;
    for (let q = 0; q <= CUTS; q += 2) for (let p = 0; p <= CUTS; p += 2) { const x = (i + p / CUTS) / 2, y = (j + q / CUTS) / 2, m = this.bog(x, y), v = m && m * this.mossAt(x, y).up; out[q * n + p] = v; most = Math.max(most, m); }
    for (let q = 0; q <= CUTS; q++) for (let p = 0; p <= CUTS; p++) if (p & 1 || q & 1) { const k = q * n + p; out[k] = q & 1 ? p & 1 ? (out[k - n + 1] + out[k + n - 1]) / 2 : (out[k - n] + out[k + n]) / 2 : (out[k - 1] + out[k + 1]) / 2; } // (where its triangles go)
    return most > 0;
  }
  private dig(i: number, j: number, out: Float32Array): boolean {
    if (!this.pits.in(i, j)) return false; let most = 0;
    for (let q = 0, k = 0; q <= CUTS; q++) for (let p = 0; p <= CUTS; p++, k++) { const x = (i + p / CUTS) / 2, y = (j + q / CUTS) / 2; out[k] = this.pits.at(x, y).up * (this.built.length ? this.rough(x, y) : 1); most = Math.max(most, Math.abs(out[k])); }
    return most > 0.002;
  }
  /** Whether a square (half tiles) has broken rock in it or close by. */
  stony(i: number, j: number): boolean { return i >= 0 && j >= 0 && i < this.w * 2 && j < this.h * 2 && this.byStone[(j >> 1) * this.w + (i >> 1)] > 0; }
  /** Where something has been built on it: you chose a level spot, so it's level there. Says which squares that changed. */
  private built: { x: number; y: number; r: number }[] = [];
  /** Where boulders lie on it, each on one block's top: across a step they sank into it, and the snow over them came out in shreds. */
  private lies = new Map<number, [number, number, number]>();
  private block(x: number, y: number): number {
    let up = this.ledges.at(x, y); const tx = Math.floor(x), ty = Math.floor(y);
    for (let j = ty - 1; j < ty + 2; j++) for (let i = tx - 1; i < tx + 2; i++) { const b = this.lies.get(j * this.w + i); if (b) up = mix(b[2], up, ease(0.5, 0.95, Math.hypot(x - b[0], y - b[1]))); } return up;
  }
  private rough(x: number, y: number): number { let m = 1; for (const b of this.built) { const d = Math.hypot(x - b.x, y - b.y); if (d < b.r + 0.6) m *= ease(b.r, b.r + 0.6, d); } return m; }
  level(list: { x: number; y: number; r: number }[]): [number, number][] {
    const same = (a: typeof list, b: typeof list) => a.filter((p) => !b.some((q) => q.x === p.x && q.y === p.y && q.r === p.r)), on = list.filter((p) => { const i = Math.floor(p.x * 2), j = Math.floor(p.y * 2); return this.stony(i, j) || this.mossy(i, j) || this.pits.in(i, j); }), news = [...same(on, this.built), ...same(this.built, on)], out = new Map<number, [number, number]>(); this.built = on;
    for (const p of news) { const R = p.r + 0.6; for (let j = Math.floor((p.y - R) * 2); j <= (p.y + R) * 2; j++) for (let i = Math.floor((p.x - R) * 2); i <= (p.x + R) * 2; i++) if (this.cuts.has(i, j) && (this.stony(i, j) || this.mossy(i, j) || this.pits.in(i, j))) out.set(j * this.n + i, [i, j]); }
    for (const [i, j] of out.values()) this.cuts.again(i, j); return [...out.values()];
  }
  /** Bare rock, broken into blocks (ledges.ts). */
  private split(i: number, j: number, out: Float32Array): boolean {
    if (!this.stony(i, j)) return false; let most = 0;
    for (let q = 0, k = 0; q <= CUTS; q++) for (let p = 0; p <= CUTS; p++, k++) { const x = (i + p / CUTS) / 2, y = (j + q / CUTS) / 2, v = this.rock(x, y); out[k] = v; most = Math.max(most, Math.abs(v)); }
    return most > 0.002;
  }
  /** How far up or down it is at a place for being that. */
  rock(x: number, y: number): number { const m = ease(0.42, 0.72, this.sample(this.stone, x, y)) * this.rough(x, y); return m && m * this.block(x, y); }
  /** Whether a square (half tiles) is that and nothing else. */
  broken(i: number, j: number): boolean { return this.stony(i, j) && this.cuts.has(i, j) && !this.byBrook[(j >> 1) * this.w + (i >> 1)] && Math.abs(this.cuts.point(i, j, 3, 5) - this.rock((i + 3 / CUTS) / 2, (j + 5 / CUTS) / 2)) < 1e-5; }
  /** Where a point of it goes, so its steps are drawn straight: `Ledges.toBrink`. */
  toBrink(x: number, y: number, cell: number, out: [number, number, number, number]): boolean { return this.sample(this.stone, x, y) > 0.45 && this.ledges.toBrink(x, y, cell, out); }
  /** How high the land is without what's cut finer into it. */
  plain(x: number, y: number): number { return this.on(this.grid, x, y); }
  private round = new Float64Array(16); private folds = new Float64Array(4);
  /** How much of a slope, or the lip of one, the land is at a corner of its squares: 0 on the level, where a square a metre across will do. */
  private banky(i: number, j: number): number { const { grid: g, n } = this, k = clamp(j, 1, this.h * 2 - 1) * n + clamp(i, 1, n - 2); return ease(0.28, 0.43, Math.hypot(g[k + 1] - g[k - 1], g[k + n] - g[k - n]) / 2); }
  /** A lake's edge: its squares are a metre across, so its line would run straight and turn at corners, and the bank fall to it from one hard fold. Here the same land goes smoothly from corner to corner, with small bays in it, and over the lip of a bank in a round shoulder that wanders in and out. */
  private lap(i: number, j: number, out: Float32Array): boolean {
    const { w, h, grid: g, n, toLake: D } = this, m = h * 2 + 1, k = j * n + i, tx = i >> 1, ty = j >> 1, lo = Math.min(g[k], g[k + 1], g[k + n], g[k + n + 1]), hi = Math.max(g[k], g[k + 1], g[k + n], g[k + n + 1]); if (lo > 1.3 || hi < -0.5) return false;
    const F = this.folds; F[0] = this.banky(i, j); F[1] = this.banky(i + 1, j); F[2] = this.banky(i, j + 1); F[3] = this.banky(i + 1, j + 1); if (lo > 0.2 && !(F[0] + F[1] + F[2] + F[3])) return false;
    let near = false; for (let b = -3; b < 4; b++) for (let a = -3; a < 4; a++) near ||= tx + a >= 0 && ty + b >= 0 && tx + a < w && ty + b < h && D[(ty + b) * w + tx + a] === 0; if (!near) return false;
    const N = this.bump, P = this.round; let most = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) P[b * 4 + a] = g[clamp(j + b - 1, 0, m - 1) * n + clamp(i + a - 1, 0, n - 1)];
    for (let q = 0, o = 0; q <= CUTS; q++) { const v = q / CUTS, y = (j + v) / 2; for (let p = 0; p <= CUTS; p++, o++) {
      // At the water all of it; further up only what falls to it.
      const u = p / CUTS, x = (i + u) / 2, flat = this.on(g, x, y), from = this.sample(D, x, y), fold = (F[0] * (1 - u) + F[1] * u) * (1 - v) + (F[2] * (1 - u) + F[3] * u) * v, by = ease(-0.5, -0.25, flat) * Math.max(ease(0.20, 0.02, flat) * ease(1.9, 1.2, from), fold * ease(1.1, 0.8, flat) * ease(2.2, 1.5, from)); if (by <= 0) { out[o] = 0; continue; }
      // Through the corners in the water, and above it only by them, which rolls a lip over.
      const dry = ease(0.05, 0.35, flat), U = p * 4, V = q * 4; let round = 0; for (let b = 0; b < 4; b++) round += mix(THROUGH[V + b], PAST[V + b], dry) * (mix(THROUGH[U], PAST[U], dry) * P[b * 4] + mix(THROUGH[U + 1], PAST[U + 1], dry) * P[b * 4 + 1] + mix(THROUGH[U + 2], PAST[U + 2], dry) * P[b * 4 + 2] + mix(THROUGH[U + 3], PAST[U + 3], dry) * P[b * 4 + 3]);
      out[o] = by * (round - flat + (N.at(x * 1.7 + 9, y * 1.7 + 77) - 0.5) * (0.10 + 0.12 * dry) + (N.at(x * 5.1 + 23, y * 5.1) - 0.5) * (0.035 + 0.05 * dry)); most = Math.max(most, Math.abs(out[o]));
    } }
    return most > 0.002;
  }
  /** How far into a creek a place is, 0..1: smooth, with no corners where its tiles have them. About 0.38 is where the water begins. */
  inBrook(x: number, y: number): number {
    const u = x - 0.5, v = y - 0.5, i = Math.round(u), j = Math.round(v), a = u - i, b = v - j, W = [0.5 * (0.5 - a) ** 2, 0.75 - a * a, 0.5 * (0.5 + a) ** 2], H = [0.5 * (0.5 - b) ** 2, 0.75 - b * b, 0.5 * (0.5 + b) ** 2]; let s = 0;
    for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) { const X = i + p - 1, Y = j + q - 1; if (X >= 0 && Y >= 0 && X < this.w && Y < this.h && this.brook[Y * this.w + X]) s += W[p] * H[q]; }
    return s;
  }
  /** How much a creek's current is felt at a place, 0..1: in it, and a step or two out into the lake or pond where it ends. */
  current(x: number, y: number): number {
    const i = Math.floor(x), j = Math.floor(y); let d = 9; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) if (i + a >= 0 && j + b >= 0 && i + a < this.w && j + b < this.h && this.brook[(j + b) * this.w + i + a]) d = Math.min(d, Math.hypot(i + a + 0.5 - x, j + b + 0.5 - y));
    return ease(1.7, 1.0, d);
  }
  /** Which way a creek's water goes at a point in tiles, into `out`: x, y, and how fast (0..1). */
  flowAt(x: number, y: number, out: number[]) {
    const { w, h, brook, flow } = this, i = Math.round(x - 0.5), j = Math.round(y - 0.5); let a = 0, b = 0, c = 0, all = 0;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const X = i + p, Y = j + q; if (X < 0 || Y < 0 || X >= w || Y >= h || !brook[Y * w + X]) continue; const k = Math.max(0, 1.5 - Math.hypot(x - 0.5 - X, y - 0.5 - Y)) ** 2 + 1e-4, o = (Y * w + X) * 3; a += flow[o] * k; b += flow[o + 1] * k; c += flow[o + 2] * k; all += k; }
    const l = Math.max(0.3 * all, Math.hypot(a, b)) || 1; out[0] = a / l; out[1] = b / l; out[2] = all ? c / all : 0;
  }
  /** How high a creek's water (or the ice on it) is at a point in tiles: it runs downhill, so this leans too. */
  creekAt(x: number, y: number): number { return this.on(this.creek, x, y); }
}

function blur(a: Float32Array, w: number, h: number, r: number): Float32Array<ArrayBuffer> {
  const run = (src: Float32Array, dx: number, dy: number) => {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[clamp(y + dy * k, 0, h - 1) * w + clamp(x + dx * k, 0, w - 1)];
      out[y * w + x] = s / (r * 2 + 1);
    }
    return out;
  };
  return run(run(a, 1, 0), 0, 1);
}

/** Snow on a shore runs out on the frozen lake in one sweep and has no edge there: near the ice's level ground and ice round into each other (how high it stands then, metres). */
export const sweep = (y: number, x: number, z: number, bank: number): number => { const k = bank * (1 + 0.4 * Math.sin(x * 2.1 + 1.7 * Math.sin(z * 1.3))); return k <= 0 || Math.abs(y) >= k ? y : (y + k) ** 2 / (4 * k); };
export const SWEEP = {
  pars: 'uniform float uBank;', main: '{ float k = uBank * (1.0 + 0.4 * sin(wpp.x * 2.1 + 1.7 * sin(wpp.z * 1.3))), q = wpp.y + k; if (k > 0.0 && abs(wpp.y) < k) { wpp.y = q * q / (4.0 * k); wnn.xz *= q / (2.0 * k); } }',
};
/** How far off a slab of broken ice is lost to sight (it has shrunk to nothing by then), metres. */
const SLABS = 66;
/** How far off a pressure ridge is still marked, metres. */
const RIDGE = 5;
/**
 * #161: where the lake ice has shifted and pushed up pressure ridges: a few long jagged lines across it, the same
 * every time for a seed. `near`: metres to the nearest one, up to RIDGE, on the relief's half-tile grid. `lines`: each straight piece, in tiles.
 */
export function pressureRidges(R: Relief): { near: Float32Array; lines: [number, number, number, number][] } {
  const { n, h, w } = R, out = new Float32Array(R.grid.length).fill(RIDGE), r = rand(R.world.seed ^ 0x161), lake: number[] = [], lines: [number, number, number, number][] = [];
  const wet = (x: number, y: number) => x > 0 && y > 0 && x < w && y < h && R.at(x, y) < -0.45;
  for (let y = 2; y < h; y += 3) for (let x = 2; x < w; x += 3) if (R.at(x, y) < -1.6) lake.push(x, y);
  const many = clamp(Math.round(lake.length / 2 / 55), 2, 14), c = S / 2; // c: metres a grid step
  for (let k = 0; k < many && lake.length; k++) {
    const i = Math.floor(r() * lake.length / 2) * 2, turn = r() * Math.PI;
    for (const way of [0, Math.PI]) {
      let x = lake[i], y = lake[i + 1], a = turn + way;
      for (let s = 0; s < 14; s++) {
        const step = 1 + r() * 2.2, b = a + (r() - 0.5) * 1.1, nx = x + Math.cos(b) * step, ny = y + Math.sin(b) * step;
        a += (r() - 0.5) * 0.35;
        if (!wet(nx, ny)) break;
        const dx = nx - x, dy = ny - y, l = dx * dx + dy * dy;
        for (let gy = Math.max(0, Math.floor((Math.min(y, ny) - 3) * 2)); gy <= Math.min(h * 2, (Math.max(y, ny) + 3) * 2); gy++) for (let gx = Math.max(0, Math.floor((Math.min(x, nx) - 3) * 2)); gx <= Math.min(n - 1, (Math.max(x, nx) + 3) * 2); gx++) {
          const px = gx / 2 - x, py = gy / 2 - y, t = clamp((px * dx + py * dy) / l), q = gy * n + gx;
          out[q] = Math.min(out[q], Math.hypot(px - dx * t, py - dy * t) * 2 * c);
        }
        lines.push([x, y, nx, ny]); x = nx; y = ny;
      }
    }
  }
  return { near: out, lines };
}

/**
 * How high a lake's shore is so many tiles up from the water, and how deep its bed so many out (metres). Waves lay gravel at 5 to 15 degrees: where it fell half a metre in the last
 * step to the water, as steep as loose stones lie at all, every pebble painted on it was drawn out into a streak. The line the water comes to is the same: as far from the one as from the other.
 */
const RISES = [0, 0.18, 0.42, 0.78], DROPS = [0, 0.28, 0.72, 1.32, 1.98], along = (l: number[], t: number) => { const k = clamp(t, 0, l.length - 1), i = Math.min(l.length - 2, Math.floor(k)); return mix(l[i], l[i + 1], k - i); };

const COL = {
  sand: '#87837b', rock: '#7d7a74', bog: '#5a5230', forest: '#5d5136', creek: '#6b6452', bed: '#5c5a45', deep: '#1d2f33',
  meadow: ['#7c6a42', '#7d6b48', '#827560'],
};
/** Which of the four painted covers a tile wears: litter, turf, stone, gravel. */
const COVER: Record<number, 0 | 1 | 2 | 3> = { [Tile.Forest]: 0, [Tile.Meadow]: 1, [Tile.Bog]: 1, [Tile.Rock]: 2, [Tile.Sand]: 3, [Tile.Water]: 3, [Tile.Deep]: 3, [Tile.Creek]: 3 };

/** Snow snaking low over the surface before the wind (it blows from the east), in long ribbons that part and join. */
const BLOW = `
  float blown(vec2 p) {
    float s = texture2D(uDrift, vec2(p.x * 0.011 + uTime * 0.066, p.y * 0.052)).r, f = texture2D(uDrift, vec2(p.x * 0.047 + uTime * 0.33, p.y * 0.21 + s * 0.6)).r;
    return uBlow * smoothstep(0.42, 0.72, s) * smoothstep(0.2, 0.7, f);
  }`;

/** How worn the ground is at a spot by the ring trodden round your shelter (`uRing`), 0..1: a path a stride wide that wanders a little, ragged at the edges (`rag`: how far it wanders here, and how much narrower it is). */
const RING = 'float ringAt(vec2 at, vec2 rag) { return uRing.w * smoothstep(0.42, 0.12, abs(distance(at, uRing.xy) - uRing.z + rag.x) + rag.y); }';
export class Land {
  readonly group = new THREE.Group();
  readonly relief: Relief;
  ground!: THREE.MeshLambertMaterial;
  /** What it's made with: snow pushed down by feet is the same ground, and a little more (pressed.ts). */
  spec!: Patch;
  private chunks: THREE.Mesh[] = [];
  /** The same chunk with a sixteenth of the triangles, for ground deep in the haze. */
  private coarse: THREE.BufferGeometry[] = []; private fine: THREE.BufferGeometry[] = [];
  private marks: THREE.DataTexture;
  private seasonNow = -1;
  /** What grows where, out to the far hills. */
  heath!: Heath; private lean!: THREE.Texture; private late = { value: 0 };
  private patches: Noise;
  water!: THREE.Mesh;
  creeks: THREE.Group | null = null; private flowing: THREE.Material | null = null;
  /** The stones in them. */
  stones: Stones | null = null; shore: Stones | null = null;
  /** Slabs of ice stood on edge along the pressure ridges, there while the ice is solid: blocks till the broken plates come (../art/blender/lakeice), then three of those in turn. */
  private slabs: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>[] = []; private stood: THREE.Matrix4[] = []; private stoodBy: THREE.Vector3 | null = null;
  /** How deep in the trees' shade each tile is, 0..255. */
  readonly shade: Uint8Array;
  readonly wu = {
    uRipple: { value: null as THREE.Texture | null },
    uFrost: { value: null as THREE.Texture | null }, uDrift: { value: null as THREE.Texture | null },
    /** Rain falling, 0..1; and how far skim ice reaches out from the shore before the lake freezes over, 0..1. */
    uRain: { value: 0 }, uSkim: { value: 0 },
    /** #175: snow blowing low over the ice and open ground, 0..1. */
    uBlow: { value: 0 },
    /** How thick snow is falling, 0..1: what has just come down lies soft over the wind's ripples and over whatever dropped from the trees. */
    uFresh: { value: 0 },
    /** 1 for the small things close by, 0 to leave them out on slower devices. */
    uFine: { value: 1 },
    uDepth: { value: null as THREE.Texture | null },
    uSize: { value: new THREE.Vector2() },
    /** 0 open water, 1 thin ice, 2 solid ice. */
    uIce: { value: 0 },
    uSky: { value: new THREE.Color('#9fb6c8') },
    uZen: { value: new THREE.Color('#4a78a8') },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(0, 0, 0) },
    /** #140: how much a moon is lighting the water tonight, 0..1 (none by day, at new moon or under cloud). */
    uMoonK: { value: 0 },
    uMarks: { value: null as THREE.Texture | null },
    /** The ring trodden round the shelter near you, as far out as its cover reaches: its middle (x, z) and how far out it runs, in metres, and how worn it is (0: none). */
    uRing: { value: new THREE.Vector4() },
    uCreek: { value: 0 },
    /** The picture of the far shore in the water, how much it's used, and the screen's size in pixels. */
    uMirror: { value: null as THREE.Texture | null },
    uMirrorK: { value: 0 },
    /** The same painted, where there's no time for that (shore.ts), and which way it lies. */
    uShore: { value: null as THREE.Texture | null }, uAt: { value: new THREE.Vector3() },
    uRes: { value: new THREE.Vector2(1, 1) },
    ...SEA_U,
  };
  /** The waves on it, where there's time for real ones. */
  sea!: Sea; private flat!: THREE.BufferGeometry;

  /** The ring trodden round the shelter near you (`uRing`): World3D says where and how worn. */
  get ring(): THREE.Vector4 { return this.wu.uRing.value; }

  /** How far up the shore, and out over the ice, the winter's snow lies in one sweep from the one to the other (metres of height): none till both bear it. */
  readonly bank = { value: 0 };

  /** `bit`: only begun, for whoever goes through `rise()` and then `cuts()`, with a pause where they stop: all at once it's seconds (World3D.ts). */
  constructor(private world: World, private tex: Textures, bit = false) {
    const { w, h } = world; this.patches = new Noise(world.seed ^ 0x77);
    const R = this.relief = new Relief(world);
    this.shade = new Uint8Array(w * h);
    this.marks = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h);
    this.marks.magFilter = this.marks.minFilter = THREE.LinearFilter;
    this.marks.needsUpdate = true;
    if (!bit) { for (const _ of this.rise()); for (const _ of this.cuts()); }
  }
  /** Puts it together, stopping for breath: all but what's cut finer. */
  *rise(): Generator<void, void, void> {
    const { world, tex, relief: R } = this, { w, h } = world;
    yield; for (let b = 0; b < R.h * 2; b += PATCH) for (let a = 0; a < R.w * 2; a += PATCH) { R.cuts.has(a, b); yield; } // (they'd be worked out as they're asked for, a whole row of them at a time)
    this.heath = new Heath(w, h, (x, y) => x >= 0 && y >= 0 && x <= w && y <= h ? R.at(x, y) : this.beyond(x, y), world.seed, true); yield* this.heath.grow(); yield; this.lean = heathed(tex.lean, this.heath, tex.strewn && { carpet: tex.strewn, lie: fallen(256, this.heath.x0, this.heath.wide, this.heath.high, world.objects.filter((o) => o.type === 'birch')) });
    this.ground = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), this.spec = {
      key: 'ground',
      uniforms: { uGrain: { value: tex.ground }, uLitter: { value: tex.litter }, uMoss: { value: tex.moss }, uTurf: { value: tex.turf }, uLean: { value: this.lean }, uHeath: { value: new THREE.Vector4(this.heath.x0 * S, this.heath.x0 * S, this.heath.wide * S, this.heath.high * S) }, uLate: this.late, uBank: this.bank, uStone: { value: tex.stone }, uBed: { value: tex.bedrock }, uGravel: { value: tex.gravel }, uDrift: { value: tex.snow }, uBlow: this.wu.uBlow, uFresh: this.wu.uFresh, uMarks: { value: this.marks }, uRing: this.wu.uRing, uMelt: FIRES.melt, uAsh: FIRES.ash, uFireNight: FIRES.night, uFleck: FLECKS, uSize: { value: new THREE.Vector2(w * S, h * S) } },
      vpars: `attribute vec4 cover; varying vec4 vCover; uniform vec3 uEye; uniform float uCut; ${SWEEP.pars}`, vmain: `vCover = cover; float lain = dot(cover, vec4(1.0));
          if (uBank > 0.0 && abs(lain - 2.7) > 0.8) { ${SWEEP.main} transformed = wpp.xyz; transformedNormal = normalMatrix * wnn; vNormal = normalize(transformedNormal); }
          // Snow heaped on a boulder or a log (rocks.ts) goes where the camera looks through that: straight away from the eye, behind all else, so no side of it is left standing.
          if (uCut > 0.5 && abs(lain - 2.7) < 0.8) { vec3 at = wpp.xyz, ab = uMe - uEye; float t = clamp(dot(at - uEye, ab) / dot(ab, ab), 0.0, 1.0); float k = max(1.0 - smoothstep(${CUT.wood.eye[0].toFixed(2)}, ${CUT.wood.eye[1].toFixed(2)}, distance(at, uEye)), t < 0.985 ? 1.0 - smoothstep(${CUT.wood.path[0].toFixed(2)}, ${CUT.wood.path[1].toFixed(2)}, distance(at, uEye + ab * t)) : 0.0); wpp.xyz += (at - uEye) * k * k * (1.0 + 300.0 * k); transformed = wpp.xyz; }`,
      pars: `uniform sampler2D uGrain, uLitter, uMoss, uTurf, uStone, uBed, uGravel, uDrift, uMarks; uniform sampler2DArray uLean; uniform vec2 uSize; uniform float uBlow, uFresh; uniform vec4 uRing, uHeath; uniform float uLate, uBank; varying vec4 vCover; float gH; float gShade; float gWet, gLeafy; float gCover; float gPool = 0.0; float gIced = 0.0; float gMelt = 0.0; float gBare = 1.0; float gCalm = 1.0; float gOpen = 1.0; vec2 gDrift = vec2(0.0); vec2 gLie = vec2(0.0); vec2 gSlab = vec2(0.0); ${BLOW} ${CRYSTALS} ${RING} ${FIRE_GROUND} ${FLECK_GROUND} ${HEATH_GROUND} ${MIRRORED}
        vec2 gDx, gDy; float gBluff = 0.0; // (where which side it's painted from changes, how fast the picture goes by can't be told from the dot next to it)
        vec4 cov(sampler2D t, vec2 p, float w, float size) { return w > 0.01 ? gBluff > 0.0 ? textureGrad(t, p, gDx * size, gDy * size) : texture2D(t, p) : vec4(0.4, 0.4, 0.4, 0.0); }`,
      color: `{
        float dist = distance(vWP, uEye), far = smoothstep(25.0, 80.0, dist);
        float g1 = texture2D(uGrain, vWP.xz * 0.19).r, g2 = texture2D(uGrain, vWP.zx * 0.047 + 0.3).r;
        vec3 n = normalize(vWN);
        float sum = dot(vCover, vec4(1.0)), bog = step(8.5, sum), brook = clamp(sum - 6.0 - 3.0 * bog, 0.0, 1.0), heap = sum > 5.5 ? 0.0 : clamp(sum - 4.0, 0.0, 1.0), sunk = sum < 1.5 ? clamp((sum - 1.0) * 2.5, 0.0, 1.0) : 0.0, steep = sum > 5.5 ? 0.0 : sum > 1.5 && sum < 3.5 ? max(sum - 2.0, 0.0) : smoothstep(0.88, 0.7, n.y) * smoothstep(0.1, 0.0, sunk) * (1.0 - heap); // snow heaped on boulders stays snow however steep it is: it says how steep the ground under it is (rocks.ts); and where moose have trodden it down (yard3d.ts) the sides of that are snow; and so is what the wind has banked up (#277, drifts.ts), all of it
        // Four covers, the one standing higher at each spot winning, so leaves lie on grass and pebbles poke through sand.
        vec2 p = vWP.xz;
        // A slope is too steep to be painted from above: its stones would be drawn out down it like grass. It's painted from the nearest of sixteen ways to the one it faces (way: how that lies on the ground, for the light on each stone), with a ragged edge where two meet.
        mat2 way = mat2(1.0);
        if (n.y < 0.85 && (sum > 5.5 || vCover.w > 0.05 * sum && dist < 45.0)) {
          vec3 f = normalize(n + (vec3(vnoise(vWP.xz * 4.0), vnoise(vWP.xz * 5.0 + 7.0), vnoise(vWP.zx * 4.0 + 3.0)) - 0.5) * 0.16);
          if (f.y < 0.80) {
            float turn = floor(atan(f.z, f.x) * 1.27324 + 0.5), a = turn * 0.785398, e = f.y > 0.56 ? 0.766 : 0.30; vec3 U = vec3(-sin(a), 0.0, cos(a)), V = vec3(-e * cos(a), sqrt(1.0 - e * e), -e * sin(a)), ax = dFdx(vWP), ay = dFdy(vWP);
            gBluff = 1.0; p = vec2(dot(vWP, U), dot(vWP, V)) + turn * 0.37; gDx = vec2(dot(ax, U), dot(ax, V)); gDy = vec2(dot(ay, U), dot(ay, V)); way = mat2(U.xz, V.xz);
          } else { gBluff = 1.0; gDx = dFdx(vWP.xz); gDy = dFdy(vWP.xz); }
        } else if (sum > 5.5) { gBluff = 1.0; gDx = dFdx(vWP.xz); gDy = dFdy(vWP.xz); }
        p *= 0.52; vec2 turned = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
        vec4 w = vCover / sum; w.z = max(w.z, steep); w.xyw *= 1.0 - steep;
        // The highest waves of the year leave a line of needles and twigs along the shore.
        if (uSheen > 0.5 && w.w > 0.2) { float line = vWP.y - 0.27 - (g2 - 0.5) * 0.20, left = smoothstep(0.045, 0.01, abs(line)) * smoothstep(0.40, 0.55, g1 + (g2 - 0.5) * 0.4) * 0.62 * w.w; w.x += left; w.w -= left; }
        // The woods wear needles and litter, thickest under the trees, and between them a carpet of moss.
        vec4 mk = texture2D(uMarks, vWP.xz / uSize); { vec2 past = abs(vWP.xz / uSize - 0.5); if (max(past.x, past.y) > 0.5) mk = vec4(0.0, 0.0, 0.0, 0.3); }
        // Round your shelter, as far out as its cover reaches, you've trodden a ring: worn like the camp's own ground, and packed like a path once snow lies.
        vec2 rag = vec2((g2 - 0.5) * 0.3, (g1 - 0.5) * 0.34); float ring = uRing.w > 0.0 ? ringAt(vWP.xz, rag) * (1.0 - heap) : 0.0; mk.rgb *= 1.0 - heap;
        mk.b = max(mk.b, ring * 0.85);
        // Grass grows in tufts: between them are last year's leaves, needles and moss, in their shade.
        if (w.y > 0.05 && uSnow < 0.9 && dist < 45.0) {
          float gap = smoothstep(0.0, 0.07, (0.5 - g1) * 1.1 + (0.5 - texture2D(uGrain, vWP.xz * 0.43 + 0.6).r) * 0.65 + (g2 - 0.5) * 0.35) * (1.0 - smoothstep(20.0, 45.0, dist)) * (1.0 - steep) * w.y;
          w.x += gap * 0.9; w.y -= gap * 0.9; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.070, 0.052, 0.026), gap * 0.9);
        }
        float mossy = w.x > 0.01 ? smoothstep(0.44, 0.60, g2 * 0.8 + (0.5 - abs(mk.a - 0.45)) * 0.34 + (g1 - 0.5) * 0.25 - mk.b * 0.5 - 0.045) * (1.0 - steep) : 0.0; mossy = max(mossy, bog * smoothstep(8.6, 9.0, sum) * smoothstep(9.30, 9.12, sum)); float thick = mossy;
        bool plain = dist > (uSheen > 0.5 ? 70.0 : 22.0) && gBluff < 0.5; // from there on a picture is all one colour, and the growth on it (heath.ts) is what you see
        vec3 sx3 = dFdx(vWP), sy3 = dFdy(vWP);
        vec2 onMoss = turned * 1.45, onTurf = turned * 1.55; vec4 a = mossy > 0.99 ? vec4(0.0) : plain ? vec4(0.419, 0.405, 0.376, 0.339) : cov(uLitter, p, w.x, 0.52);
        if (mossy > 0.01) { // it stands a few centimetres up from the litter, which lies in its shade along the edge
          vec4 mo = plain ? vec4(0.439, 0.448, 0.345, 0.433) : texture2D(uMoss, onMoss); float over = clamp((mossy * 2.0 - 1.0 + (mo.a - a.a) * 0.9) * 3.0 + 0.5, 0.0, 1.0); a.rgb *= 1.0 - 0.22 * mossy;
          a = mossy > 0.99 ? mo : mix(a, mo, over); mossy *= over; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.112, 0.102, 0.036), mossy * w.x * (1.0 - bog));
        }
        // Reindeer lichen, pale as old bone, and mats of bearberry gone scarlet lie among the moss wherever the trees let light in.
        float bone = 0.0; // (in cushions a foot or so across, on the moss: painted by the grain's own edges it came out as mint-white slivers)
        if (w.x > 0.01 && mk.a < 0.75 && bog < 0.5) {
          float here = w.x * (1.0 - steep) * (1.0 - mk.b) * smoothstep(0.75, 0.35, mk.a), red = here * smoothstep(0.44, 0.34, g1 + (g2 - 0.5) * 0.5);
          bone = here * min(1.0, mossy * 1.3) * smoothstep(0.60, 0.78, vnoise(vWP.xz * 2.3 + 5.0) * 0.75 + vnoise(vWP.xz * 7.1) * 0.25 + (g1 - 0.5) * 0.5);
          diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.20, 0.185, 0.095), 0.7 * bone), vec3(0.17, 0.052, 0.026), 0.6 * red);
        }
        vec4 b = plain && w.y > 0.01 ? vec4(0.470, 0.460, 0.369, 0.395) : cov(uTurf, onTurf, w.y, 0.806), c = vec4(0.4, 0.4, 0.4, 0.0), d; vec2 shore = p * 1.5;
        // Close by, the shore's stones have height: the eye's line is followed down to the first of them it meets, so they hide one another and stand clear of the fine gravel.
        if (uSheen > 0.5 && w.w > 0.15 && dist < 11.0 && gBluff < 0.5) {
          vec3 look = normalize(uEye - vWP); vec2 run = -look.xz / max(look.y, 0.28) * 0.030 * smoothstep(11.0, 7.0, dist), gx = sx3.xz * 0.78, gy = sy3.xz * 0.78; float deep = 0.0, was = 0.0, over = 0.0;
          for (int i = 0; i < 7; i++) { float h = 1.0 - textureGrad(uGravel, shore + run * deep, gx, gy).a; if (h <= deep) { float q = (deep - h) / max(deep - h + over, 1e-4); deep = mix(deep, was, q); break; } over = h - deep; was = deep; deep += 0.15; }
          shore += run * deep; d = textureGrad(uGravel, shore, gx, gy);
          float sunk = textureGrad(uGravel, shore + uSunD.xz / max(uSunD.y, 0.35) * 0.010, gx, gy).a - d.a; // and a stone beside you, toward the sun, keeps it off
          d.rgb *= 1.0 - 0.45 * smoothstep(0.06, 0.35, sunk) * smoothstep(11.0, 7.0, dist);
        } else d = cov(uGravel, shore, w.w, 0.78);
        // Open rock. Its slabs, joints and ledges, and the growth between them, are from an air photo of glacier-worn granite (what's in it: art/bake.py), its crust of lichen from close to.
        if (w.z > 0.01) {
          // Ground too steep to hold its soil is the same rock, with the same slabs and joints: left one flat grey, it lay over a hilltop as a smooth pale band.
          vec3 bd = texture2D(uBed, turned * 0.0874).rgb; float tone = dot(bd, vec3(0.299, 0.587, 0.114));
          vec2 sl = vec2(0.0); float grow = smoothstep(0.42, 0.34, tone + (g1 - 0.5) * 0.08) * smoothstep(0.72, 0.84, n.y);
          if (grow < 0.98) {
            // Too steep to be painted from above, it's painted from the side it faces.
            bool up = n.y > 0.72, east = abs(n.x) > abs(n.z); vec2 by = east ? vWP.zy : vWP.xy, at = up ? turned * 0.641 : by * 0.333;
            c.rgb = uSheen > 0.5 || dist < 20.0 ? texture2D(uStone, at).rgb : vec3(0.51, 0.502, 0.478); float grit = c.g; // which from afar is all one colour, so slow devices don't look it up
            float crust = g1 * 0.5 + g2 * 0.35 + grit * 0.4; // black crust over most of it, clean in patches, and lichen the colour of rust
            c.rgb *= mix(vec3(0.65, 0.70, 0.77), vec3(0.97, 1.0, 1.05), smoothstep(0.52, 0.78, crust)) * mix(vec3(1.0), vec3(1.30, 0.94, 0.52), smoothstep(0.56, 0.68, (1.0 - g1) * 0.7 + grit * 0.5) * 0.6);
            c = vec4(c.rgb * max(tone, up ? 0.38 : 0.46) * 1.42, 0.3 + 0.3 * grit); // nothing grows in the hollows of a steep face to hide how dark they'd be
            // Its grain and the lichen's crust stand up from it, close by, and at your feet it shows what it's made of: on a steep face as on a flat one.
            if (uSheen > 0.5 && dist < 12.0) {
              sl = (vec2(texture2D(uStone, at + vec2(0.0016, 0.0)).g, texture2D(uStone, at + vec2(0.0, 0.0016)).g) - grit) * 0.9 * (1.0 - smoothstep(5.0, 12.0, dist));
              if (!up) { vec2 down = n.xz / max(length(n.xz), 0.001), along = east ? vec2(0.0, 1.0) : vec2(1.0, 0.0); sl = mat2(0.8, 0.6, -0.6, 0.8) * (along * sl.x - down * sl.y); } // across the face, and up it (turned as the rest is, to be turned back below)
              c.rgb *= crystals(up ? vWP.xz : by, dist);
            }
          }
          if (grow > 0.02) {
            // Moss in some hollows, needles and heath in others.
            float heath = smoothstep(0.46, 0.60, g2 * 0.75 + g1 * 0.35); vec4 mo = heath > 0.5 ? texture2D(uLitter, p) : texture2D(uMoss, onMoss);
            c = mix(c, vec4(mo.rgb, mo.a * 0.6), grow); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.083, 0.026), vec3(0.118, 0.078, 0.042), heath), grow * w.z);
          }
          sl = sl * (1.0 - grow) + (bd.br - tone) * vec2(3.88, 4.9); gSlab = vec2(0.8 * sl.x + 0.6 * sl.y, 0.8 * sl.y - 0.6 * sl.x) * w.z;
        }
        vec4 hh = w * 1.6 + vec4(a.a, b.a, c.a, d.a) * 0.55 * step(0.01, w); float top = max(max(hh.x, hh.y), max(hh.z, hh.w)) - 0.22;
        w = max(hh - top, 0.0); w /= w.x + w.y + w.z + w.w;
        vec3 t = a.rgb * w.x + b.rgb * w.y + c.rgb * w.z + d.rgb * w.w;
        t = mix(t, vec3(min(0.62, dot(t, vec3(0.3, 0.59, 0.11)) * 0.8 + 0.08)), 0.6 * bone);
        gH = a.a * w.x + b.a * w.y * 0.8 + c.a * w.z * 1.5 + d.a * w.w; float lumps = gH + (0.3 - 0.6 * a.a) * w.x + (0.24 - 0.48 * b.a) * w.y; // fine relief comes out two dots square: less of it where it's this fine
        // Close by, the light goes by the lumps and locks of needles, moss and grass, and the same ground seen larger over itself breaks up its repeats.
        if (uSheen > 0.5 && dist < 40.0 && w.x + w.y > 0.01) {
          const mat2 back = mat2(0.8, -0.6, 0.6, 0.8); vec2 lie = vec2(0.0); vec3 wide = vec3(1.0); lumps = c.a * w.z * 1.5 + d.a * w.w + 0.38 * (w.x + w.y);
          if (w.x > 0.01) {
            lie += ((thick < 0.99 ? texture(uLean, vec3(p, 0.0)).rg - 0.502 : vec2(0.0)) * (1.0 - thick) + (thick > 0.01 ? back * (texture(uLean, vec3(onMoss, 1.0)).rg - 0.502) : vec2(0.0)) * thick) * w.x;
            wide += (texture2D(uLitter, turned.yx * 0.31).rgb * vec3(2.38, 2.5, 2.66) - 1.0) * w.x; lumps += 0.6 * thick * w.x;
          }
          if (w.y > 0.01) { lie += back * (texture(uLean, vec3(onTurf, 2.0)).rg - 0.502) * w.y; wide += (texture2D(uTurf, p.yx * 0.37 + 0.2).rgb * vec3(2.13, 2.17, 2.7) - 1.0) * w.y; }
          gLie = lie * (1.2 - 0.35 * w.y) * (1.0 - smoothstep(14.0, 40.0, dist)); t *= mix(vec3(1.0), wide, 0.35);
        }
        if (uSheen > 0.5 && dist < 40.0 && w.w > 0.01) gLie += way * ((gBluff > 0.0 ? textureGrad(uLean, vec3(shore, 3.0), gDx * 0.78, gDy * 0.78).rg : textureGrad(uLean, vec3(shore, 3.0), sx3.xz * 0.78, sy3.xz * 0.78).rg) - 0.502) * w.w * 1.7 * (1.0 - smoothstep(14.0, 40.0, dist)), lumps -= d.a * w.w * (1.0 - smoothstep(14.0, 40.0, dist)); // and by each stone of the shore
        // What the open land is covered with (heath.ts): under your feet it only tints the ground's own pictures, and from a few strides off it's what you see.
        float open = (w.y + w.x * smoothstep(0.85, 0.5, mk.a)) * (1.0 - mk.b) * (1.0 - 0.75 * bog); vec2 tuft = vec2(0.5, 0.0); float off = smoothstep(7.0, 20.0, dist) * open;
        if (open > 0.02 && uSnow < 0.75) {
          vec2 q = (vWP.xz - uHeath.xy) / uHeath.zw; vec4 he = vec4(texture(uLean, vec3(q, 4.0)).rg, texture(uLean, vec3(q, 5.0)).rg);
          float g3 = plain && uSheen < 0.5 ? 0.0 : texture2D(uGrain, vWP.zx * 0.67 + 0.1).r - 0.5, a1 = g1 - 0.5, a2 = g2 - 0.5;
          he = smoothstep(0.40, 0.60, he + vec4(a1 * 1.9 + g3 * 1.2, g3 * 1.2 - a1 * 1.6 + a2 * 1.2, a2 * 1.6 + a1 * 1.2 + g3 * 1.6, a1 * 0.9 - a2 * 1.2));
          if (off > 0.01) tuft = mix(tuft, tuftsAt(dist), off);
          float leaf = tuft.g, k = mix(0.22, 0.93, smoothstep(5.0, 18.0, dist)) * open; vec3 hue = diffuseColor.rgb;
          hue = mix(hue, mix(vec3(0.20, 0.175, 0.045), vec3(0.19, 0.125, 0.045), uLate), he.w * k);
          hue = mix(hue, mix(vec3(0.060, 0.072, 0.026), vec3(0.085, 0.062, 0.030), smoothstep(0.1, -0.2, g3)), he.x * k);
          hue = mix(hue, vec3(0.245, 0.235, 0.135), he.z * k * 0.7);
          hue = mix(hue, mix(vec3(0.125, 0.065, 0.022), vec3(0.07, 0.075, 0.03), step(0.0, g3)), he.z * k * off * leaf * 0.75);
          hue = mix(hue, mix(mix(vec3(0.20, 0.036, 0.008), vec3(0.23, 0.108, 0.016), smoothstep(-0.14, 0.12, g3 * 1.5 + a1)), vec3(0.115, 0.070, 0.045), uLate), he.y * k * mix(0.55, 1.0, leaf));
          float much = max(max(he.x, he.y), max(he.z, he.w)) * k; t = mix(t, vec3(dot(t, vec3(0.3, 0.59, 0.11))), 0.75 * much); diffuseColor.rgb = hue;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.146, 0.152, 0.158), steep * 0.85);
        // The covers are painted round mid grey; broad patches of light and dark keep them from looking tiled.
        vec3 even = vec3(dot(t, vec3(0.33))); diffuseColor.rgb *= mix(even, t, 0.85) * mix(even, t, 0.2 + 1.5 * w.w) * mix(vec3(5.2), vec3(5.35, 5.0, 5.9), (w.x + w.y) * (1.0 - off)) * (0.55 + g2 * 0.95);
        diffuseColor.rgb *= max(0.12, 1.0 + 2.6 * (tuft.r - 0.5) * off); if (off > 0.01) gLie += (texture(uLean, vec3(vWP.xz * 0.13, 1.0)).rg - 0.502) * off * 1.2;
        // Under the birches and round them lie their leaves, over each other: the last to fall yellow yet, those under them brown, and whole ones left out where there are fewer.
        float tips = gH;
        if (dist < 90.0 && uSnow < 0.9) {
          float lie = texture(uLean, vec3((vWP.xz - uHeath.xy) / uHeath.zw, 8.0)).r * mix(0.72, 1.1, uLate) + (g1 - 0.5) * 0.85 + (g2 - 0.5) * 1.5 - 0.1 - 0.45 * w.w - 0.62 * w.y, soft = 0.04 + 0.4 * smoothstep(8.0, 45.0, dist);
          if (lie > 0.02 - soft && steep < 0.9) {
            vec2 lf = texture(uLean, vec3(turned * ${(1 / 0.52 / CARPET).toFixed(4)}, 7.0)).rg; float on = smoothstep(-soft, soft, min(lie, 0.94) - lf.g) * smoothstep(0.0, 0.1, lie) * (1.0 - steep) * (1.0 - 0.7 * mk.b) * smoothstep(0.02, 0.10, vWP.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.46, 0.25, 0.035), vec3(0.15, 0.078, 0.034), smoothstep(0.02, 0.42, lf.g + 0.35 * uLate + (g1 - 0.5) * 0.3 - (g2 - 0.5) * 0.5)) * lf.r * 2.0, on); gLie *= 1.0 - 0.6 * on; tips = mix(tips, 0.95 - 0.9 * lf.g, on);
          }
        }
        // Wet at the water's edge, and dark under it.
        float wet = max(1.0 - smoothstep(0.02, 0.10, vWP.y + (g1 - 0.5) * 0.05), brook); // (brook: in and along a creek's water, banks.ts)
        diffuseColor.rgb *= 1.0 - 0.56 * wet;
        // #171: how far up the small waves have just wetted it, for its shine.
        gWet = smoothstep(0.065 + 0.018 * sin(uTime * 0.6 + vWP.x * 0.35 + vWP.z * 0.28) + 0.03 * (g1 - 0.5), 0.012, vWP.y) * smoothstep(-0.10, 0.0, vWP.y);
        gWet = max(gWet, (1.0 - 0.7 * bog) * smoothstep(0.1, 0.5, brook) * smoothstep(0.95, 0.75, brook)); diffuseColor.rgb *= 1.0 - 0.42 * gWet;
        float pool = bog * smoothstep(0.40, 0.56, brook + (0.35 - gH) * 0.35 + (g1 - 0.5) * 0.2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.006, 0.005, 0.0035), 0.97 * pool); gLie *= 1.0 - pool; // (a bog's water: black, and still)
        gShade = mk.a * smoothstep(0.0, 0.1, vWP.y);
        float cover = 0.0; vec3 snow = vec3(0.0);
        // Snow settles in the hollows first, last on steep and under-the-trees ground.
        if (uSnow >= 0.02) {
        vec4 fr = texture2D(uDrift, vWP.xz * 0.075); // the wind's long drifts, how they slope, and the ripples on them
        float lie = smoothstep(0.62, 0.3, (1.0 - fr.r) * 0.55 + g1 * 0.45 - (n.y - 0.9) * 1.2);
        cover = smoothstep(0.02, 0.3, uSnow * 1.35 - (1.0 - lie) * 0.35 - gH * 0.18 * (1.0 - far) - gShade * 0.12 - 0.05); // (Where a step's edge runs at a slant to the ground's own squares it's fluted like a curtain: what has lodged on it and slumped over it hides that, in clots a hand to a foot wide.)
        float clot = w.z > 0.05 || steep > 0.05 ? (textureLod(uGrain, vWP.xz * 0.83 + 0.37, 4.5).r - 0.5) * 1.3 + (textureLod(uGrain, vWP.zx * 1.3 + vWP.y * 0.9, 3.5).r - 0.5) * 0.3 * (1.0 - far) : 0.0;
        float bare = max(steep * 0.75, abs(sum - 3.5) < 2.0 ? 0.0 : w.z * smoothstep(0.88, 0.62, n.y + (g1 - 0.5) * 0.3 + clot));
        cover *= 1.0 - mix(bare, smoothstep(0.44 - 0.2 * far, 0.66 + 0.008 * dist, bare + (0.43 - c.a) * 0.22 + (textureLod(uGrain, vWP.xz * 0.37 + vWP.y * 0.21, 4.0).r - 0.5) * 2.4 + (g1 - 0.5) * (0.5 + 1.6 * far)), w.z); // (a rock face holds only what lodges on its small steps: here some and there none, never a thin white all over)
        cover *= smoothstep(-0.05, 0.03, vWP.y + uBank) * (1.0 - smoothstep(0.55, 0.9, brook) * smoothstep(0.6, 0.35, uSnow));
        cover *= 1.0 - mk.b * 0.55 * (1.0 - smoothstep(0.7, 1.0, uSnow) * 0.6); cover = max(cover, heap * smoothstep(0.02, 0.2, uSnow));
        float blown0 = 1.0 - 0.7 * uFresh; snow = vec3(0.92, 0.94, 0.975) * (0.90 + 0.10 * g2 + blown0 * (0.12 * (fr.a - 0.5) + 0.12 * (fr.r - 0.5)) + 0.04 * uFresh);
        // The light falls on one side of the drifts and ripples and not the other: at their own size, again smaller and lying another way, and finest by
        // your feet. Under the trees there are fewer ripples, but clods have dropped from the boughs.
        gDrift = fr.gb * (1.0 - 0.3 * gShade); vec3 face = cross(dFdx(vWP), dFdy(vWP)); float hang = sum > 1.5 && sum < 3.5 ? smoothstep(0.80, 0.92, n.y) * smoothstep(0.32, 0.62, abs(face.y) / max(length(face), 1e-9)) : 0.12 + 0.88 * smoothstep(0.58, 0.80, n.y); // (down the side of a cap or a bank they'd be drawn out in streaks: what lies so steep has slumped smooth)
        if (uSheen > 0.5 && dist < 45.0) {
          const mat2 turn = mat2(0.80, 0.60, -0.60, 0.80);
          vec4 f2 = texture2D(uDrift, turn * vWP.xz * 0.31);
          gDrift += f2.gb * turn * (0.7 + 1.5 * gShade) * (1.0 - smoothstep(18.0, 45.0, dist)); snow *= mix(1.0, 0.94 + 0.12 * f2.a * hang + 0.06 * (1.0 - hang), blown0);
          if (dist < 12.0) gDrift += texture2D(uDrift, vWP.zx * 1.07 + 0.37).bg * 0.6 * (1.0 - smoothstep(5.0, 12.0, dist));
          if (gShade > 0.2 && dist < 14.0) { // small and soft, several together: anything bigger or crisper would be taken for a print
            vec2 at = vWP.xz * 8.3 + (f2.a - 0.5) * 1.6, c = floor(at), k = vec2(c.x * 0.7317 + c.y * 0.1391, c.y * 0.6173 - c.x * 0.2171); float a = h21(k), b = h21(k + 19.7);
            at = fract(at) - 0.5 - (vec2(a, b) - 0.5) * 0.5; float r = length(at), e = r / (0.10 + 0.2 * fract(a * 37.0)), lump = step(b, 0.9 * (gShade - 0.15) * smoothstep(0.5, 0.66, g1)) * (1.0 - smoothstep(6.0, 14.0, dist)) * smoothstep(1.3, 0.5, e);
            gDrift -= at / max(r, 0.001) * lump * min(1.0, e) * 0.5; snow *= 1.0 + 0.05 * lump;
          }
        }
        gDrift *= smoothstep(0.3, 0.8, uSnow) * (1.0 - smoothstep(40.0, 70.0, dist)) * hang * (1.0 - 0.4 * uFresh) * (uBank > 0.0 ? 0.22 + 0.78 * smoothstep(0.0, 0.22, vWP.y) : 1.0);
        // Needles and bark dropped on it under the trees.
        // (The ground's own leaves, as big as they are there, showed through as soft dark smudges. Crumbs are small and sharp, and gone in a tint a few strides off.)
        if (gShade > 0.02 && vCover.x > 0.01 && far < 1.0) {
          float fine = uSheen > 0.5 ? 1.0 - smoothstep(6.0, 13.0, dist) : 0.0, bit = 0.06; if (fine > 0.0) bit = mix(bit, smoothstep(0.70, 0.78, texture2D(uLitter, mat2(0.80, 0.60, -0.60, 0.80) * vWP.xz * 1.9).a) * smoothstep(0.35, 0.7, g1), fine);
          snow = mix(snow, vec3(0.16, 0.13, 0.09), gShade * 0.7 * bit * (1.0 - far) * (1.0 - 0.85 * uFresh));
        }
        // #172: a packed path is trodden down into it, with soft uneven edges for the light to catch.
        float lean = (g2 - 0.5) * 0.35, packed = mk.r, trod = smoothstep(0.25, 0.62, packed + lean);
        if (packed > 0.01 && dist < 30.0) {
          vec2 by = vec2(texture2D(uMarks, (vWP.xz + vec2(0.25, 0.0)) / uSize).r, texture2D(uMarks, (vWP.xz + vec2(0.0, 0.25)) / uSize).r);
          by *= 1.0 - heap; gDrift = mix(gDrift, vec2(0.0), 0.6 * trod) - (smoothstep(0.25, 0.62, by + lean) - trod) * 0.75 * (1.0 - smoothstep(7.0, 26.0, dist));
        }
        // Round your shelter you've walked to and fro, as far out as its cover reaches: snow kicked about and trodden into pocks, more here and less there, and no edge to it anywhere. (Cut in like a path it was a ditch drawn with compasses.)
        if (uRing.w > 0.0 && dist < 30.0) {
          float tread = uRing.w * (1.0 - heap) * (1.0 - trod) * smoothstep(0.95, 0.1, abs(distance(vWP.xz, uRing.xy) - uRing.z + (g1 - 0.5) * 1.1)) * smoothstep(0.30, 0.62, texture2D(uGrain, vWP.zx * 0.31 + 0.7).r + (g1 - 0.5) * 0.4);
          if (tread > 0.01) { gDrift = mix(gDrift, (texture2D(uDrift, vWP.zx * 0.83 + 0.21).bg * 1.3 + (dist < 14.0 ? texture2D(uDrift, vWP.xz * 2.7).gb * 0.9 : vec2(0.0))) * (1.0 - smoothstep(14.0, 30.0, dist)), 0.8 * tread); snow *= 1.0 - 0.05 * tread; }
        }
        // Trodden down by moose: broken up small, less of the sky gets into it, and it's soiled.
        if (sunk > 0.01) {
          if (dist < 30.0) gDrift += (texture2D(uDrift, vWP.zx * 0.83 + 0.21).bg * 1.5 + (dist < 14.0 ? texture2D(uDrift, vWP.xz * 2.7).gb * 1.1 : vec2(0.0))) * sunk * (1.0 - smoothstep(12.0, 30.0, dist));
          snow *= mix(vec3(1.0), mix(vec3(0.66, 0.69, 0.75), vec3(0.60, 0.55, 0.46), smoothstep(0.42, 0.68, g2 * 0.6 + g1 * 0.4) * 0.75), smoothstep(0.1, 0.9, sunk));
        }
        // #261: what a campfire has melted: bare wet ground by its stones, then grey slush, out to a ragged edge the snow slopes down to.
        if (dist < 45.0) {
          float chunk = texture2D(uDrift, vWP.xz * 0.9).r - 0.5; vec3 ml = meltAt(vWP.xz, (g1 - 0.5) * 0.7 + chunk * 0.3);
          if (ml.x > 0.0) {
            // The snow ends in a melted lip, not in a blur: a narrow wall with soft hollows in it and a few crumbs seen from close by, dulled where it's gone to wet ice, and a dark foot under it. (Any rougher, and by firelight it looks like teeth.)
            float bite = chunk * 0.09 + (texture2D(uDrift, vWP.zx * 2.3).r - 0.5) * 0.10 * (1.0 - smoothstep(2.0, 6.0, dist)) + (g1 - 0.5) * 0.12, e = ml.x + bite, soft = 0.06 + 0.012 * dist;
            float bare = smoothstep(0.5 - soft, 0.5 + soft, e), slush = smoothstep(0.0, 0.5, ml.x + bite * 0.6), wall = smoothstep(0.10, 0.46, e);
            snow = mix(snow, mix(vec3(0.50, 0.53, 0.56), vec3(0.20, 0.195, 0.185), wall) * (0.8 + 0.4 * g1), 0.85 * slush) * (1.0 - 0.5 * smoothstep(0.02, 0.5, ml.x) * smoothstep(0.60, 0.74, texture2D(uDrift, vWP.xz * 4.1).r)); gDrift = gDrift * (1.0 - 0.6 * slush) + ml.yz * (0.1 + 0.4 * wall);
            gMelt = slush * cover * (1.0 + 0.3 * bare * smoothstep(0.75, 0.5, e)); cover *= 1.0 - bare;
          }
        }
        if (dist < 24.0 && cover < 0.99) { float soft = 0.10 + 0.018 * dist, thin = smoothstep(0.5 - soft, 0.5 + soft, cover + (0.6 - tips) * 3.8 * cover * (1.0 - cover)); cover = mix(thin, cover, smoothstep(10.0, 24.0, dist)); snow *= 0.86 + 0.14 * cover; } // where it's thin, leaves and stones come up through it one by one: it's never thin paint over them
        cover *= gBare; gDrift *= cover * gCalm; snow *= 1.0 - 0.17 * max(trod - sunk, 0.0);
        // Deep winter's thaw: heavy grey snow, water standing dark in its low places, and pocked under the trees. Then it all freezes: a smooth crust in broad plates, a skin of ice on it.
        if (uThaw + uGlaze > 0.0) {
          float low = smoothstep(0.54, 0.32, fr.r * 0.5 + g1 * 0.32 + g2 * 0.18), skin = 0.35 + 0.65 * smoothstep(0.36, 0.58, g2 * 0.55 + (1.0 - fr.r) * 0.45);
          snow *= 1.0 - uThaw * (0.16 + 0.10 * gShade + 0.10 * (g1 - 0.5)); snow = mix(snow, vec3(0.40, 0.47, 0.53), uThaw * low * 0.72);
          if (gShade > 0.1 && dist < 14.0) { // where drops have come down, each somewhere in its own cell, few cells with any
            vec2 at = vWP.xz * 3.7 + (vec2(g1, g2) - 0.5) * 2.4, c = floor(at); float a = h21(c), b2 = h21(c + 7.3), r = length(fract(at) - 0.5 - (vec2(fract(a * 17.3), b2) - 0.5) * 0.8) / (0.05 + 0.11 * fract(b2 * 11.7));
            snow *= 1.0 - 0.26 * step(0.62, a) * smoothstep(1.0, 0.3, r) * max(uThaw, uGlaze * 0.6) * smoothstep(0.1, 0.5, gShade) * (1.0 - smoothstep(6.0, 14.0, dist));
          }
          snow = mix(snow, snow * vec3(0.93, 0.97, 1.0), uGlaze * skin);
          gIced = cover * max(uThaw * (0.2 + 0.8 * low), uGlaze * skin * (1.0 - 0.75 * trod) * (1.0 - 0.45 * gShade));
          gDrift *= 1.0 - 0.45 * max(uGlaze, uThaw);
        }
        if (uBlow > 0.0) snow = mix(snow * (1.0 - 0.08 * uBlow), vec3(1.04, 1.08, 1.14), blown(vWP.xz) * 0.6 * (1.0 - gShade));
        }
        // #141: trodden ground (round camp, and the routes you walk most) is flattened to bare earth where no snow lies.
        float bald = smoothstep(0.3, 0.75, mk.b + 0.3 * (g1 - 0.5)) * (1.0 - wet);
        if (bald > 0.01) {
          vec3 soil = vec3(0.15, 0.105, 0.065) * (0.8 + 0.35 * g2); float bits = uSheen > 0.5 ? 1.0 - smoothstep(12.0, 30.0, dist) : 0.0;
          // Close by it's dark earth with needles and bark crumbled into it, and here and there small stones trodden in to their tops.
          if (bits > 0.0 && cover < 0.95) {
            vec2 cq = p * 1.9 + 0.37, pq = p * 1.35 + 0.11; vec4 cr = texture2D(uLitter, cq), pb = texture2D(uGravel, pq); float stone = smoothstep(0.50, 0.60, pb.a) * smoothstep(0.42, 0.56, g1) * bits;
            vec3 k = cr.rgb * 2.45; soil = mix(soil, soil * vec3(0.66, 0.64, 0.66) * k * k * (0.75 + 0.7 * g1), bits); soil = mix(soil, pb.rgb * vec3(0.27, 0.245, 0.215), 0.9 * stone);
            gLie = mix(gLie, ((texture(uLean, vec3(cq, 0.0)).rg - 0.502) * 1.3 * (1.0 - stone) + (texture(uLean, vec3(pq, 3.0)).rg - 0.502) * 1.5 * stone) * bits, bald);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, soil, bald * mix(0.8, 0.92, bits));
        }
        if (gMelt > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.050, 0.041, 0.033) * (0.6 + 0.8 * g1), 0.7 * gMelt) * (1.0 - (0.3 + 0.36 * uFireNight) * gMelt); // wet, and darker by night, when so close to the fire its light would bleach it
        diffuseColor.rgb = mix(diffuseColor.rgb, snow, cover);
        // #264: ash the wind has carried off a cold fire, over the snow or the ground beside it.
        float ash = dist < 30.0 ? smearAt(vWP.xz, uGrain) : 0.0;
        if (ash > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.167, 0.162), ash * mix(0.4, 0.92, cover)); gDrift *= 1.0 - 0.4 * ash; }
        // #289: and what has come down from a cabin's chimney, on the snow.
        if (uFleck[0].z + uFleck[1].z > 0.0 && cover > 0.02 && dist < 60.0) { vec2 fl = flecksAt(vWP.xz, dist, uGrain) * cover; diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.44, 0.432, 0.424), fl.y), vec3(0.075, 0.07, 0.068), 0.85 * fl.x); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.75, 0.8), uRime * (0.35 - 0.25 * w.z) * (1.0 - cover) * (1.0 - gMelt));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.84, 0.84), gShade * (1.0 - 0.35 * cover));
        // #170: rain darkens the open ground and stands in its low spots.
        diffuseColor.rgb *= 1.0 - 0.4 * uRained * (1.0 - cover) * (1.0 - wet);
        gWet = max(gWet, uRained * (0.25 + 0.6 * smoothstep(0.55, 0.3, g2)) * smoothstep(-0.05, 0.05, vWP.y));
        gCover = cover * (1.0 - 0.6 * ash); gLeafy = w.x; gWet = max(gWet, 0.35 * gMelt) * (1.0 - cover) * (0.12 + 0.33 * (w.z + w.w) + 0.45 * w.x * (1.0 - mossy)); gPool = pool * (1.0 - cover); gWet *= 1.0 - gPool; // rock, stones and fallen leaves shine, grass and moss hardly
        gH = mix(lumps, 0.75, cover); gLie = gLie * (1.0 - cover) + gDrift + gSlab * (1.0 - 0.7 * cover);
      }`,
      // The covers' relief is in their pictures (gLie). (Never from how gH differs from dot to dot: that comes two dots square, as dark specks along every leaf.)
      bump: `normal = normalize(mix(normal - (viewMatrix * vec4(gLie.x, 0.0, gLie.y, 0.0)).xyz, viewMatrix[1].xyz, gPool));`,
      // The sky is brightest round the sun, so even in the shade a hollow or a drift in the snow has a light side and a dark one.
      // (What's down in a hole has no side of its own, but it's no lighter for that than the slope it's in.)
      glow: `if (gCover > 0.02) outgoingLight *= 1.0 + 0.75 * gCover * mix(min(dot(normalize(vWN).xz, uSunD.xz), 0.0), dot((vec4(normal, 0.0) * viewMatrix).xz, uSunD.xz), gOpen);
      if (gWet > 0.01 || gPool > 0.01 || gCover > 0.4 || gIced > 0.01) {
        vec3 to = uEye - vWP; float d = length(to); to /= d; vec3 halfway = normalize(to + uSunD);
        float sunny = smoothstep(0.0, 0.06, dot(reflectedLight.directDiffuse, vec3(0.33))); // none in the shade
        // Nor in your headlamp's light, which is no sun: lit up like one, snow a stride in front of you burned out to a blank white disc.
        ${UNLIT}
        outgoingLight *= 1.0 + gCover * min(sunny, smoothstep(0.0, 0.2, dot(reflectedLight.directDiffuse, vec3(0.33)))) * (0.45 + 0.5 * pow(max(0.0, -dot(to.xz, uSunD.xz)), 3.0)); // snow in the sun is the brightest thing there is, most of all looking toward it
        // #171: wet stones and sand shine: the sky at a slant, and the sun.
        if (gWet > 0.01) {
          // (Fallen leaves lie every way, so from no side are they one mirror; and under trees it's the crowns that are mirrored, not the sky: bare wet litter shone at a slant as white as snow.)
          vec3 n = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float slant = 1.0 - max(0.0, dot(n, to)); slant = mix(slant, min(slant, 0.72), gLeafy);
          outgoingLight += gWet * (mix(uSkyC, vec3(dot(uSkyC, vec3(0.33))), 0.5) * vOverhead * vOverhead * (0.006 + (0.2 + 0.35 * uRained) * pow(slant, 4.0)) * (0.3 + 1.4 * gH) + uSunC * sunny * 0.8 * pow(max(0.0, dot(n, halfway)), 48.0));
        }
        // A bog's pool holds the trees round it upside down, and over them the sky.
        if (gPool > 0.01) {
          float f = 1.0 - to.y; f *= f * f * f * f;
          outgoingLight += gPool * ((0.02 + 0.9 * f) * uSkyC * mix(vec3(0.10, 0.11, 0.065), vec3(1.0), mirrored(vWP.xz, to)) + uSunC * sunny * pow(max(0.0, halfway.y), 900.0));
        }
        // Ice on the snow: the sky at a slant, and a broad road of light toward the sun or the moon.
        if (gIced > 0.01) {
          vec3 n = normalize((vec4(normal, 0.0) * viewMatrix).xyz + vec3(0.0, 0.6, 0.0)); float f = 1.0 - max(0.0, dot(n, to)), hit = max(0.0, dot(n, halfway)); f *= f; f *= f;
          outgoingLight = mix(outgoingLight, outgoingLight * 0.86, gIced) + gIced * (uSkyC * (0.03 + 0.75 * f) + uSunC * sunny * (0.75 * pow(hit, 36.0) + 1.5 * pow(hit, 260.0)));
        }
        // #172: crystals in the snow, each lying its own way: one flashes when it happens to throw the sun or moon at you.
        if (gCover > 0.4 && d < 20.0) {
          vec2 p = vWP.xz * 52.0, c = floor(p), q = vec2(c.x * 0.7317 + c.y * 0.1391, c.y * 0.6173 - c.x * 0.2171); float a = h21(q), b = h21(q + 71.3);
          vec3 face = normalize(vec3((a - 0.5) * 1.7, 1.0, (b - 0.5) * 1.7));
          float flash = smoothstep(0.9965, 0.9995, dot(face, halfway)) * smoothstep(0.5, 0.15, length(fract(p) - 0.3 - 0.4 * vec2(fract(a * 57.0), fract(b * 91.0))));
          outgoingLight += uSunC * (flash * sunny * gCover * 2.6 * smoothstep(20.0, 5.0, d));
        }
      }`,
    });
    this.wu.uRipple.value = tex.ripple; this.wu.uFrost.value = tex.ice; this.wu.uDrift.value = tex.snow;
    this.wu.uMarks.value = this.marks;
    this.wu.uSize.value.set(w * S, h * S);
    // The lake's depth, for its colour and its edge; how far it is to a pressure ridge in the ice; how big the wind's waves come there; and whether it's the lake at all or a pond.
    yield; const n = R.n, m = h * 2 + 1, n2 = n * 2 - 1, m2 = m * 2 - 1, dep = new Uint8Array(n2 * m2 * 4), ridges = pressureRidges(R), push = ridges.near, grown = reach(R), still = R.ponds;
    for (let j = 0, i = 0; j < m2; j++) for (let k = 0; k < n2; k++, i++) { // (twice as fine as the land's corners, as its edge is)
      const a = (j >> 1) * n + (k >> 1), x = k & 1, y = (j & 1) * n, two = (f: Float32Array) => (f[a] + f[a + x] + f[a + y] + f[a + x + y]) / 4;
      dep[i * 4] = clamp(-R.at(k / 4, j / 4) / 4 * 255 + 32, 0, 255); dep[i * 4 + 1] = two(push) / RIDGE * 255; dep[i * 4 + 2] = two(grown) * 255; dep[i * 4 + 3] = two(still) * 255;
    }
    const dt = new THREE.DataTexture(dep, n2, m2, THREE.RGBAFormat);
    dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.unpackAlignment = 1; dt.needsUpdate = true;
    this.wu.uDepth.value = dt;

    const mat = this.waterMaterial(0);
    // A few quads a side, so its fog and light don't stretch over one giant triangle.
    this.water = new THREE.Mesh(this.flat = new THREE.PlaneGeometry(w * S + 400, h * S + 400, 24, 24).rotateX(-Math.PI / 2), mat);
    this.water.position.set(w * S / 2, 0, h * S / 2);
    this.water.receiveShadow = true; this.water.renderOrder = -1; // (before the creeks that run out over it)
    yield; this.group.add(this.water); this.sea = new Sea(world.seed, grown, R);
    yield* this.buildCreeks(tex);
    yield; this.buildRidges(ridges.lines); this.buildGround();
    yield; this.buildSkirt();
  }
  /** The chunks whose finely cut squares have still to be made. Till they are, nothing's there to see of those. */
  private due: number[] = [];
  private awayFrom(c: number, x: number, y: number) { const { cx, cy } = this.chunks[c].userData as { cx: number; cy: number }; return Math.hypot(Math.max(cx - x, 0, x - cx - CHUNK), Math.max(cy - y, 0, y - cy - CHUNK)); }
  /** Makes them, the nearest to a tile first and only those within `reach` tiles of it, a chunk at a time. */
  *cuts(x = 0, y = 0, reach = Infinity): Generator<void, void, void> {
    const off = (c: number) => this.awayFrom(c, x, y);
    this.due.sort((a, b) => off(a) - off(b)); while (this.due.length && off(this.due[0]) <= reach) { this.cutUp(this.due.shift()!); yield; }
  }
  /** Whether it's all there. */
  get whole() { return !this.due.length; }

  /** The lake's water, or a creek's: one shader for both (`uCreek` says which), as it's the longest there is but the ground's and a run's start waits for each. The lake has none of a creek's corners, and doesn't ask for them. */
  private waterMaterial(creek: number) {
    return patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x000000, transparent: true, ...STIRRED }), {
      key: 'water', uniforms: { ...this.wu, uSkyWind: U.wind, uCreek: { value: creek } }, vpars: `${SEA_V.pars} attribute vec4 aRun; attribute float aStir; varying vec4 vRun; varying float vStir;`, vmain: `${SEA_V.main} if (uCreek > 0.5) { vRun = aRun; vStir = aStir; } else { vRun = vec4(3.0, 0.0, 0.0, 0.0); vStir = 0.0; }`,
      // (`vRun`: what a creek's water has at each corner (banks.ts): how deep it is, which way it runs, and how fast)
      pars: `varying vec4 vRun; varying float vStir; uniform sampler2D uRipple, uDepth, uMarks, uFrost, uDrift; uniform vec2 uSize; uniform float uIce, uCreek, uSkyWind, uMirrorK, uMoonK, uRain, uSkim, uFine, uBlow; uniform vec3 uSky, uZen, uSunDir, uSunCol; uniform sampler2D uMirror, uShore; uniform vec2 uRes; uniform vec3 uAt; uniform vec4 uRing;
        // How much of a crack is here: its picture is a soft ridge, highest along the middle, cut as sharp as the screen shows. "fine": how much of the picture goes by in a dot.
        float cutAt(float ridge, float fine) { float soft = clamp(fine * 30.0, 0.005, 0.4); return smoothstep(0.90 - soft, 0.90 + soft, ridge) * mix(1.0, 0.45, smoothstep(0.05, 0.4, soft)); }
        vec3 wN; float wFres, wOpen, wBlur = 0.0, wIced = 0.0; vec3 wGlint; vec2 wTilt = vec2(0.0); float wNet = 0.0, wPond = 0.0, wSnow = 0.0; ${BLOW} ${RING} ${SEA.pars}
        // Rings where raindrops land: one drop at a time in each cell, each somewhere new.
        vec2 rings(vec2 p, float t) { vec2 c = floor(p); float h = h21(c), k = t + h, n = floor(k); k -= n;
          vec2 d = fract(p) - 0.5 - (vec2(h21(c + n * 7.1), h21(c - n * 3.7)) - 0.5) * 0.5; float r = length(d), w = (r - k * 0.42) * 26.0;
          return d / max(r, 0.02) * sin(w) * exp(-w * w * 0.12) * (1.0 - k); }`,
      color: `{
        vec2 uv = vWP.xz / uSize;
        vec4 lies = texture2D(uDepth, uv); float depth = uCreek > 0.5 ? vRun.x : (lies.r * 255.0 - 32.0) / 255.0 * 4.0, pond = uCreek > 0.5 ? 0.0 : lies.a, away = distance(vWP, uEye); wPond = pond;
        if (uCreek > 0.5 && depth < -0.02) discard;
        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) depth = 3.0;
        float ice = step(0.5, uIce);
        vec3 view = normalize(uEye - vWP);
        wOpen = 1.0 - ice;
        if (ice < 0.5) {
          vec2 flow = uCreek > 0.5 ? vec2(-0.06, -0.22) : vec2(0.05 + 0.05 * uSkyWind, 0.006);
          // Three sizes of wave, each lying a little across the last, all running before the wind (it blows from the east).
          const mat2 A = mat2(0.94, 0.342, -0.342, 0.94), B = mat2(0.87, -0.5, 0.5, 0.87);
          // Gusts cross the lake in ruffled lanes, with slicks between them that hold the far shore like a glass.
          float gust = uCreek > 0.5 ? 0.5 : smoothstep(0.25, 0.75, texture2D(uDrift, vWP.xz * vec2(0.0045, 0.008) + vec2(uTime * (0.002 + 0.01 * uSkyWind), 0.0)).r);
          vec2 p1 = vWP.xz * vec2(0.127, 0.113), p2 = A * vWP.xz * 0.031, k = vec2(0.9, 1.1), pace = vec2(1.0, 0.45); bool waves = uSeaIs.x > 0.5 && uCreek < 0.5, plain = uCreek < 0.5 && !waves && uFine < 0.05;
          if (plain) {
            // On the slowest devices two sizes only, which leaves smooth patches with hard edges in what the lake mirrors: the smallest the eye can make out from here, each going over into one four times as long where it's the other that shows.
            float o = log2(max(away * 120.0 / uRes.y, 1.0)) + 1.5 * uSkyWind; vec2 g = vec2(1.0, 0.707) * exp2(-floor(o * 0.5 + vec2(0.5, 0.0)));
            k.x = abs(1.0 - mod(o, 2.0)); k.y = 1.0 - k.x; k *= 1.7 / length(k); p1 = vWP.xz * 0.8 * g.x * g.x; p2 = A * vWP.xz * 0.8 * g.y * g.y; pace = 3.1 * g;
          }
          vec3 t2 = texture2D(uRipple, p2 + uTime * flow * pace.y).rgb, t1 = texture2D(uRipple, p1 + uTime * flow * pace.x).rgb;
          vec2 r = (t1.rg - 0.5) * k.x + (t2.rg - 0.5) * A * k.y; float froth = t1.b, cap, rough, slow = plain ? gust : t2.b;
          ${SEA.main}
          float still = depth, rim = 1.0; if (waves) { depth += max(vWP.y, -0.5 * max(depth, 0.0)); rough = 1.0; cap = 0.0; }
          else if (uCreek > 0.5) {
            // A creek's ripples run down it: each patch of them is carried along a little way and fades as the next comes in behind it. Fast and shallow they stand up and break.
            float rush = max(vRun.w * 0.8, vStir), shoal = smoothstep(0.22, 0.05, depth), go = 0.35 + 1.1 * rush, wob = t1.b * 0.35; r = vec2(0.0); froth = 0.0;
            for (int i = 0; i < 2; i++) {
              float t = fract(uTime * 0.7 + wob + 0.5 * float(i)), k2 = 1.0 - abs(2.0 * t - 1.0); vec2 q = vWP.xz - vRun.yz * (t - 0.5) * go + float(i) * 3.71;
              vec3 f1 = texture2D(uRipple, q * 0.43).rgb, f2 = texture2D(uRipple, B * q * 1.35).rgb; r += k2 * ((f1.rg - 0.5) + (f2.rg - 0.5) * B * 0.8); froth += k2 * (f1.b * 0.5 + f2.b * 0.5);
            }
            rough = (0.13 + 0.08 * uSkyWind + 0.28 * rush + 0.06 * shoal) / (1.0 + away * 0.035); r *= rough; wBlur = 0.05 * rush + 0.002 * away;
            cap = smoothstep(0.66 - 0.14 * rush, 0.86 - 0.16 * rush, froth * 0.75 + 0.25 * texture2D(uDrift, vWP.xz * 0.23).r) * smoothstep(0.28, 0.9, vRun.w * 0.47 + 0.08 * shoal + vStir) * smoothstep(0.0, 0.05, depth) * 0.85;
          }
          else {
            if (plain) cap = 0.245 + dot(vec2(t1.b, t2.b) * 0.65 + vec2(t1.r, t2.r) * 0.73 - 0.69, k);
            else {
              // On quick ones: ripples of that size over the longer waves, so the lake never goes flat; and narrower lanes in the wide ones.
              float o = log2(max(away, 6.0) / 6.0), f = 0.8 * exp2(-floor(o)), next = smoothstep(0.5, 0.95, fract(o)); vec2 p = B * vWP.xz, px = B * dFdx(vWP.xz), py = B * dFdy(vWP.xz);
              vec3 t3 = textureGrad(uRipple, p * f + uTime * flow * 3.5 * sqrt(f), px * f, py * f).rgb;
              if (next > 0.0) t3 = mix(t3, textureGrad(uRipple, p * f * 0.5 + uTime * flow * 3.5 * sqrt(f * 0.5), px * f * 0.5, py * f * 0.5).rgb, next);
              r = r * 0.45 + (t3.rg - 0.5) * B * 1.35; froth = froth * 0.45 + t3.b * 0.55; cap = t2.b * 0.5 + t1.b * 0.3 + (t1.r - 0.5) * 0.35 + (t3.b - 0.5) * 0.5 + 0.1;
              gust = clamp(gust * 0.6 + 0.9 * smoothstep(0.3, 0.8, texture2D(uDrift, vWP.xz * vec2(0.017, 0.041) + vec2(uTime * 0.006, 0.2)).r) - 0.1, 0.0, 1.0);
            }
            rough = (0.006 + 0.2 * uSkyWind * sqrt(uSkyWind)) * mix(0.12 + 1.75 * gust, 0.65 + 0.7 * gust, uSkyWind); rough *= 1.0 - 0.55 * pond; r *= (2.6 - 0.2 * uSkyWind) * rough; wBlur = rough * (0.3 + 0.35 * uSkyWind + 0.6 * smoothstep(8.0, 110.0, away));
          }
          // Where it ends, stones and grit stand up out of it: without them its edge is ruled along the beach with a straight line.
          if (uCreek < 0.5 && depth < 0.25 && away < 45.0) { depth -= (0.06 * vnoise(vWP.xz * 6.0) + 0.045 * vnoise(vWP.zx * 15.0)) * smoothstep(0.25, 0.02, depth) * smoothstep(45.0, 25.0, away); rim = smoothstep(0.0, 0.015, depth); }
          // Over the shallows each ripple bends the sun into bright threads that wander on the stones.
          if (uFine > 0.5 && depth < 1.0 && away < 26.0) {
            vec2 q = vWP.xz * (uCreek > 0.5 ? 1.9 : 0.9) + r * 0.25; float n1 = texture2D(uRipple, A * q + uTime * vec2(0.037, 0.023)).b, n2 = texture2D(uRipple, B * q * 0.83 - uTime * vec2(0.031, -0.034)).b;
            wNet = pow(1.0 - min(1.0, abs(n1 + n2 - 1.0) * 2.6), 3.0) * smoothstep(0.02, 0.25, depth) * smoothstep(1.0, 0.4, depth) * (1.0 - away / 26.0) * (uCreek > 0.5 ? 0.07 * (1.0 - vRun.w) : 1.0 - 0.75 * pond); // (a pond has hardly a ripple to gather the sun, and is too brown to let it far down)
          }
          if (uRain > 0.02) {
            // Rain beats the small waves down and roughens what's left, so it shines less and shows less.
            r *= 1.0 - 0.45 * uRain; wBlur += 0.05 * uRain;
            if (away < 26.0) r += (rings(vWP.xz * 1.7, uTime * 1.3) + (uFine > 0.5 ? rings(vWP.zx * 2.6 + 5.3, uTime * 1.7) : vec2(0.0))) * 0.32 * uRain * (1.0 - away / 26.0);
          }
          wN = normalize(vec3(r.x, 1.0, r.y));
          // Waves too small to see still turn some of the surface toward you, so rough water shines less at a slant than smooth.
          wFres = 0.02 + 0.98 * pow(1.0 - max(0.0, dot(view, wN)), 5.0 * exp(-2.69 * wBlur)) / (1.0 + 22.7 * wBlur * sqrt(wBlur));
          // The lakes there are fed by glaciers, whose rock, ground as fine as flour, hangs in the water: clear over the stones by the shore, then turquoise, then deep teal.
          vec3 water = mix(vec3(0.090, 0.110, 0.080), vec3(0.040, 0.135, 0.130), smoothstep(0.05, 0.9, depth));
          water = mix(water, vec3(0.017, 0.105, 0.118), smoothstep(0.7, 2.6, depth));
          if (pond > 0.0) water = mix(water, mix(vec3(0.080, 0.066, 0.030), vec3(0.014, 0.017, 0.011), smoothstep(0.05, 1.1, depth)), pond); // no glacier feeds a pond: the woods and bogs round it steep it dark as tea, and it lies still enough to hold the trees
          water *= 0.62 + 0.38 * smoothstep(0.02, 0.45, uSunCol.g); // it's the sun going down into it that makes it glow: under cloud it's duller
          #ifdef TONE_MAPPING
            water *= mix(vec3(1.0), vec3(0.97, 0.39, 0.32), min(floor(mod(toneMappingExposure, 1024.0) / 16.0) / 32.0, 1.0)); // by night, and by a fire's light, next to none of that shows
          #endif
          // How much of the bed it hides goes by how far you look through it: at a slant half as far again as straight down.
          float a = 1.0 - exp(-(1.25 + 0.9 * pond) * max(depth, 0.0) / sqrt(0.435 + 0.565 * view.y * view.y));
          if (uCreek < 0.5) {
            // Small waves run up the shore: a broken line of foam, and another on its way in behind it.
            float run = uTime * (0.5 + 0.35 * uSkyWind) + vWP.x * 0.35 + vWP.z * 0.28 + slow * 5.0, lap = 0.035 + 0.03 * sin(run);
            float foam = smoothstep(0.03, 0.0, abs(depth - lap)) * smoothstep(0.42, 0.68, froth) * (0.1 + 0.9 * uSkyWind) * (away < 30.0 ? smoothstep(0.25, 0.7, vnoise(vWP.xz * 38.0) * 0.6 + vnoise(vWP.zx * 13.0) * 0.5) : 0.6);
            foam += smoothstep(0.05, 0.0, abs(depth - 0.34 + 0.13 * fract(run * 0.16))) * smoothstep(0.52, 0.72, froth) * (0.05 + uSkyWind);
            // Whitecaps, out where a hard wind has room to raise them: a few, along the crests of the big waves, trailing froth.
            if (waves) foam = max(foam, white);
            else if (uSkyWind > 0.35) foam += smoothstep(0.74, 0.85, cap + (gust - 0.5) * 0.12) * smoothstep(0.35, 0.8, uSkyWind) * smoothstep(0.9, 2.2, depth) * 0.75;
            foam = clamp(foam * (1.0 - 0.85 * pond), 0.0, 1.0);
            water = mix(water, vec3(0.62, 0.66, 0.67), max(foam * 0.6, white * 0.9)); a = max(a, max(foam * 0.75, white * 0.92)); wFres *= 1.0 - foam * 0.7;
            // Skim ice, thin as a pane, creeping out from the shore in the cold days before the freeze.
            if (uSkim > 0.0) {
              float edge = uSkim * 0.75 * (0.6 + 0.7 * slow), skim = smoothstep(edge, edge - 0.05, still);
              vec4 f = texture2D(uFrost, vWP.xz * 0.14);
              water = mix(water, vec3(0.20, 0.25, 0.28) + (cutAt(f.r, max(length(dFdx(vWP.xz)), length(dFdy(vWP.xz))) * 0.14) * 0.45 + f.g * 0.3) * 0.5, skim * 0.75); a = max(a, skim * 0.72);
              wN = normalize(mix(wN, vec3(0.0, 1.0, 0.0), skim));
            }
            a *= rim; wFres *= rim;
          } else {
            // Clear, but brown as weak tea with what the bogs give it; white where it breaks; and it thins out to nothing over the gravel of its edge.
            float edge = smoothstep(-0.02, 0.05, depth); a = (1.0 - 0.8 * exp(-0.9 * max(depth, 0.0) / sqrt(0.435 + 0.565 * view.y * view.y))) * edge;
            water = mix(vec3(0.030, 0.024, 0.011), vec3(0.014, 0.012, 0.006), smoothstep(0.05, 0.8, depth)) * (0.62 + 0.38 * smoothstep(0.02, 0.45, uSunCol.g));
            water = mix(water, vec3(0.55, 0.58, 0.58), cap); a = max(a, cap * 0.85); wFres *= edge * (1.0 - 0.7 * cap);
          }
          diffuseColor.rgb = water; diffuseColor.a = a;
        } else {
          // Fractures and bubbles close by, long pressure cracks and the wind's drifts across the whole lake.
          vec4 f = texture2D(uFrost, vWP.xz * 0.12), g = texture2D(uFrost, vWP.zx * vec2(0.019, 0.023) + 0.31), s = texture2D(uDrift, vWP.xz * 0.071), b = texture2D(uDrift, vWP.xz * vec2(0.021, 0.034) + 0.17);
          vec2 dx = dFdx(vWP.xz), dy = dFdy(vWP.xz); float near = 1.0 / (1.0 + away * 0.04), fw = max(length(dx), length(dy));
          // Thick ice lies between long drifts of packed snow, less of it bare as winter goes on. Where they lie there's no need to look into it.
          float drift = uIce < 1.5 ? 0.0 : smoothstep(0.0, 0.13, b.r * 0.85 + s.r * 0.15 + (s.a - 0.5) * 0.12 - mix(0.52, 0.27, smoothstep(0.6, 1.0, uSnow)) + smoothstep(1.2, 0.2, depth) * 0.3);
          float line = 0.0, sheet = 0.0, bub = 0.0; if (uCreek > 0.5) { depth = max(0.0, depth * 2.0 + (s.r - 0.5) * 0.25); drift = uIce < 1.5 ? 0.0 : max(drift, smoothstep(0.16, 0.02, vRun.x + (s.a - 0.5) * 0.12)); } // white along its edges, where there's air under it; and there the snow of the bank comes down over it
          if (drift < 0.99) {
            // No crack is as wide all along: it runs from a white gash to a hair and is lost, and where it's wide its edges are broken.
            float much = smoothstep(0.22, 0.72, vnoise(vWP.xz * 0.55) * 0.65 + vnoise(vWP.zx * 1.7 + 9.0) * 0.35); f.r -= 0.026 * (1.0 - much) + (vnoise(vWP.xz * 14.0) - 0.5) * 0.007 * near;
            line = max(cutAt(f.r, fw * 0.12) * (0.3 + 0.5 * near) * (0.3 + 0.9 * much), cutAt(g.r, fw * 0.021) * 0.55 * smoothstep(7.0, 22.0, away)); bub = f.g * near;
            // Under each crack its broken face goes down into the ice, a pale sheet you see from the side; and the bubbles lie at depths of their own. (Slower devices look once, not five times.)
            if (away < 16.0) {
              vec2 slope = -view.xz / sqrt(max(1.77 - dot(view.xz, view.xz), 0.2)); float fade = 1.0 - smoothstep(9.0, 16.0, away), deep = 0.0;
              if (line > 0.02) line *= mix(1.0, 0.35 + 0.65 * vnoise(vWP.xz * 31.0) * (0.5 + vnoise(vWP.zx * 5.0)), near);
              if (uFine > 1.5) {
                dx *= 0.12; dy *= 0.12;
                for (int i = 1; i < 6; i++) {
                  float d = float(i) * 0.017; vec2 at = vWP.xz + slope * d; vec4 t = textureGrad(uFrost, at * 0.12, dx, dy); at *= 19.0;
                  if (t.r > 0.84) sheet += smoothstep(0.84, 0.915, t.r) * (1.0 - float(i) * 0.18) * (0.15 + 1.1 * vnoise(at) * vnoise(at.yx * 0.27 + 3.0));
                  if (i == 2) deep = t.g * 0.5;
                  if (i == 5) deep = max(deep, textureGrad(uFrost, (vWP.zx + slope.yx * 0.2) * 0.12 + 0.43, dx, dy).g * 0.32);
                }
                if (sheet > 0.0) sheet *= (0.35 + 1.1 * much) * (0.55 + 0.45 * vnoise(vWP.xz * 23.0));
              } else { vec4 t = textureGrad(uFrost, (vWP.xz + slope * 0.034) * 0.12, dx * 0.12, dy * 0.12); sheet = smoothstep(0.84, 0.915, t.r) * 0.6; deep = t.g * 0.5; }
              sheet *= fade; bub = max(bub, deep * fade);
            }
          }
          wN = normalize(vec3((s.a - 0.5) * 0.05, 1.0, (b.a - 0.5) * 0.05) * vec3(near, 1.0, near));
          wFres = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(view, wN)), 5.0);
          if (uIce < 1.5) {
            // New ice: black glass, the bed showing through where it's shallow.
            vec3 c = mix(vec3(0.085, 0.10, 0.095), vec3(0.008, 0.016, 0.023), smoothstep(0.1, 1.2, depth));
            c += line * vec3(0.52, 0.58, 0.60) + sheet * vec3(0.028, 0.050, 0.058) + bub * vec3(0.20, 0.24, 0.26);
            c = mix(c, vec3(0.55, 0.62, 0.68), smoothstep(0.26, 0.05, depth) * (0.35 + 0.65 * s.a) * 0.6);
            diffuseColor.rgb = c; diffuseColor.a = mix(0.72, 0.97, smoothstep(0.1, 1.0, depth));
            wFres *= 0.85 * (1.0 - line * 0.5);
          } else {
            // Thick ice: blue-grey and scoured by the wind.
            vec2 dp = vWP.xz * vec2(0.021, 0.034) + 0.17; float h = b.r;
            vec3 c = mix(vec3(0.16, 0.25, 0.31), vec3(0.34, 0.45, 0.52), s.r) + line * vec3(0.38, 0.40, 0.41) + sheet * vec3(0.07, 0.10, 0.11) + bub * 0.17;
            vec3 snow = vec3(0.90, 0.93, 0.975) * (0.90 + 0.11 * s.a); // (as white as what lies on the land)
            c = mix(c, snow, drift);
            // #161: the drifts stand up in long low ridges, so the light falls on one side of them and not the other.
            if (away < 24.0 + 46.0 * uFine) wTilt = (vec2(texture2D(uDrift, dp + vec2(0.0063, 0.0)).r, texture2D(uDrift, dp + vec2(0.0, 0.0102)).r) - h) * drift * 2.6;
            // Grain on the packed snow, close by.
            if (away < 14.0 && drift > 0.01) wTilt += (texture2D(uDrift, vWP.zx * 0.83 + 0.21).bg * 1.1 + texture2D(uDrift, vWP.xz * 2.7).gb * 0.8) * drift * (1.0 - smoothstep(6.0, 14.0, away));
            // Where the ice has shifted and pushed up broken slabs (buildRidges), snow banks up against them and a dark seam runs between.
            float off = texture2D(uDepth, uv).g * ${RIDGE}.0;
            if (off < 2.6) {
              vec2 out2 = vec2(texture2D(uDepth, uv + vec2(0.6 / uSize.x, 0.0)).g, texture2D(uDepth, uv + vec2(0.0, 0.6 / uSize.y)).g) * ${RIDGE}.0 - off;
              float d = off + (s.a - 0.5) * 0.5, bank = smoothstep(2.6, 0.4, d);
              wTilt -= out2 * bank * 0.55;
              c = mix(c, snow, bank * 0.9); drift = max(drift, bank);
              c *= 1.0 - 0.6 * smoothstep(0.34, 0.12, d);
            }
            vec4 mk = texture2D(uMarks, uv);
            if (uRing.w > 0.0) mk.r = max(mk.r, 0.45 * ringAt(vWP.xz, vec2((b.a - 0.5) * 0.3, (s.a - 0.5) * 0.34))); // the ring trodden round your shelter runs out over the snow on the ice
            c = mix(c, vec3(0.13, 0.165, 0.15) * (0.85 + 0.4 * s.r), mk.g * 0.9); // #101: water lying under the snow soaks it dark and shines
            c *= 1.0 - 0.22 * mk.r;
            if (uThaw + uGlaze > 0.0) { // the thaw's water lying grey on the ice and in the snow over it; then a glaze on it all
              float pool = smoothstep(0.62, 0.34, h * 0.6 + b.a * 0.4); c = mix(c * (1.0 - 0.13 * uThaw), vec3(0.24, 0.31, 0.35), uThaw * pool * 0.7);
              wIced = max(uThaw * (0.15 + 0.8 * pool), uGlaze * (0.4 + 0.6 * s.a) * (1.0 - 0.6 * mk.r)); wTilt *= 1.0 - 0.6 * max(uThaw, uGlaze);
            }
            if (uBlow > 0.0) { float b2 = blown(vWP.xz); c = mix(c * (1.0 - 0.14 * uBlow), vec3(1.06, 1.10, 1.16), b2 * 0.85); wTilt *= 1.0 - b2; }
            diffuseColor.rgb = c; diffuseColor.a = 1.0; wSnow = drift * (1.0 - mk.g) * (1.0 - wIced);
            wTilt *= (1.0 - mk.g * 0.8) * mix(1.0, 0.22 + 0.78 * smoothstep(0.32, 1.1, depth), smoothstep(0.35, 0.8, uSnow)); // (what has blown against the shore lies smooth, and the land's runs out into it without an edge: see sweep)
            wFres *= mix(0.6 * (1.0 - drift), 0.9, max(mk.g, wIced * 0.55));
          }
        }
        if (uCreek > 0.5) { float out2 = smoothstep(0.003, 0.027, vWP.y); diffuseColor.a *= out2; wFres *= out2; } // where it runs out over a lake it thins to nothing (banks.ts)
      }`,
      bump: 'if (uIce > 1.5) normal = normalize((viewMatrix * vec4(-wTilt.x, 1.0, -wTilt.y, 0.0)).xyz);',
      glow: `{
        vec3 view = normalize(uEye - vWP), h = normalize(view + uSunDir);
        // Shade hardly shows on water you see into: it's lit through and through.
        if (wOpen > 0.5) outgoingLight = reflectedLight.indirectDiffuse * 1.5 + reflectedLight.directDiffuse * 0.4;
        if (wSnow > 0.01) { float sunny = smoothstep(0.0, 0.2, dot(reflectedLight.directDiffuse, vec3(0.33)));
          ${UNLIT}
          outgoingLight *= (1.0 + 0.35 * wSnow * clamp(dot(-wTilt, uSunD.xz), -1.0, 1.0)) * (1.0 + wSnow * sunny * (0.45 + 0.5 * pow(max(0.0, -dot(view.xz, uSunD.xz)), 3.0))); } // snow in the sun, as on land
        if (wNet > 0.0) outgoingLight += uSunCol * vec3(0.20, 0.18, 0.13) * wNet * min(1.0, dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb * uSunCol, vec3(0.33)), 0.002)); // where the sun gets to
        // What a creek shows of the sky between its banks, and thick ice of all of it; the lake's own is laid on last.
        float all = max(1.0 - (1.0 - clamp(wFres, 0.0, 1.0)) * (1.0 - diffuseColor.a), 0.01); // what it mirrors lies over what you see through it, and is no weaker where the water's clear
        if (uCreek > 0.5 || uIce > 1.5) { float up = max(reflect(-view, wN).y, 0.0); vec2 top = wOpen > 0.5 ? mix(vec2(0.05, 0.17), vec2(0.34, 0.78), clamp(0.55 * (texture2D(uMarks, (vWP.xz + vec2(6.0, 2.0)) / uSize).a + texture2D(uMarks, (vWP.xz + vec2(-2.0, 6.0)) / uSize).a + texture2D(uMarks, (vWP.xz - vec2(6.0, 2.0)) / uSize).a + texture2D(uMarks, (vWP.xz + vec2(2.0, -6.0)) / uSize).a), 0.0, 1.0)) : vec2(0.05, 0.17); // (in the woods there's little sky over it)
          // What stands on the far bank shows in it upside down: crowns and the gaps between them, where the way back from the water meets them.
          if (wOpen > 0.5) { vec3 b = reflect(-view, wN); vec2 hit = vWP.xz + b.xz / max(length(b.xz), 0.05) * 7.0; float crowns = vnoise(hit * 0.55) * 0.6 + vnoise(hit * 1.7 + 7.0) * 0.4; top += (crowns - 0.42) * vec2(0.42, 0.34) * smoothstep(0.05, 0.16, top.x) + 0.05; top.x = max(top.x, 0.03); top.y = max(top.y, top.x + 0.06); }
          outgoingLight = mix(outgoingLight, mix(uSky * mix(vec3(0.088, 0.074, 0.040), vec3(0.026, 0.030, 0.017), clamp(top.x * 4.0 - 0.2, 0.0, 1.0)), mix(uSky, uZen, smoothstep(0.05, 0.6, up)) * (0.85 - clamp((top.x - 0.05) * 2.0, 0.0, 0.5)), max(smoothstep(top.x, top.y, up), 1.0 - wOpen)), clamp(wFres, 0.0, 1.0) / all); }
        float tight = mix(180.0, 1.0 / (0.0024 + 1.6 * wBlur * wBlur), wOpen); wGlint = uSunCol * pow(max(0.0, dot(wN, h)), tight) * mix(0.8 * clamp(wFres * 3.0, 0.0, 1.0), 0.0053 * tight, wOpen);
        outgoingLight += uCreek > 0.5 ? wGlint / max(all, 0.3) : wGlint;
        // #140: on a moonlit night the open water keeps a faint broad sheen toward the moon, so the shore edge reads. (A pond lies too still for that: it's dark, and holds the moon itself.)
        if (uMoonK > 0.01) outgoingLight += vec3(0.26, 0.33, 0.46) * uMoonK * (0.22 * clamp(wFres, 0.0, 1.0) + 0.55 * (1.0 - 0.9 * wPond) * pow(max(0.0, dot(wN, h)), 10.0)) * (uIce > 0.5 ? 0.45 * (1.0 - wSnow) : 1.0);
        diffuseColor.a = uCreek > 0.5 ? all : max(diffuseColor.a, wFres);
      }`,
      // The sky and the far shore, broken up by the ripples: each shows what stands higher up, or to one side, by twice its own slope.
      last: `if (uIce < 1.5 && uCreek < 0.5) {
        vec3 v = normalize(uEye - vWP), back = reflect(-v, wN), m = vec3(0.0);
        if (uMirrorK < 1.0) m = texture2D(uShore, vec2(sqrt(min(abs(back.y) + wBlur * 0.35, 1.0)) * 0.97917 + 0.01042, 0.5 + dot(back.xz, vec2(-uAt.y, uAt.x)) / max(dot(back.xz, uAt.xy), 0.001) * uAt.z)).rgb;
        if (uMirrorK > 0.0) {
          vec2 q = gl_FragCoord.xy / uRes, on = normalize(-v.xz); q.x = 1.0 - q.x; q += vec2(dot(back.xz, vec2(on.y, -on.x)) * uRes.y / uRes.x, v.y - abs(back.y)) * 0.94;
          // Those too small to see draw it all out into streaks.
          float soft = min(log2(1.0 + 150.0 * wBlur), 3.5);
          vec3 n = textureLod(uMirror, clamp(q - vec2(0.0, wBlur * (uFine > 1.5 ? 0.15 : 0.5)), 0.002, 0.998), soft).rgb;
          if (uFine > 1.5) n = n * 0.62 + textureLod(uMirror, clamp(q - vec2(0.0, wBlur * 1.2), 0.002, 0.998), soft + 0.6).rgb * 0.38;
          m = mix(m, n, uMirrorK);
        }
        gl_FragColor.rgb = mix(gl_FragColor.rgb, m * 0.94 + min(wGlint, vec3(1.0)) * 0.6 * smoothstep(0.22, 0.5, max(m.r, m.g)), clamp(wFres, 0.0, 1.0)); // no sun comes off the water where the far trees stand before it
      }`,
    });
  }

  /** Each frame, before the lake's drawn: its waves go on (sea.ts), on a net of corners laid out round the eye; or it's the plain flat sheet, at the slower steps of the pace and under ice. `near`: whether it's close enough to matter. */
  surf(r: THREE.WebGLRenderer, dt: number, eye: THREE.Vector3, wind: number, level: number, fast: boolean, near: boolean) {
    const s = this.sea; s.skim = this.wu.uSkim.value; this.bank.value = this.wu.uIce.value > 1.5 ? 0.22 * ease(0.35, 0.8, U.snow.value) : 0; s.set(r, level, fast, this.wu.uIce.value < 1);
    if (s.net ? this.water.geometry !== s.net : this.water.geometry !== this.flat) { this.water.geometry = s.net ?? this.flat; this.water.frustumCulled = !s.net; }
    if (!s.net) { this.water.position.set(this.world.w * S / 2, 0, this.world.h * S / 2); return; }
    this.water.position.set(eye.x, 0, eye.z); if (near || s.raw) s.update(r, dt, U.time.value, wind);
  }

  /** The creeks' running water, a hand below their banks. */
  private *buildCreeks(tex: Textures): Generator<void, void, void> {
    yield; this.shore = new Stones(tex, shoreStones(this.relief), () => 0); this.group.add(this.shore.group);
    yield; const lain = creekStones(this.relief); yield; const g = stream(this.relief, lain); if (!g) return; yield;
    this.stones = new Stones(tex, lain, (x, y) => this.relief.creekAt(x, y)); this.group.add(this.stones.group);
    const mat = this.flowing = this.waterMaterial(1); if (this.wu.uIce.value > 1.5) mat.blendAlpha = 1; this.creeks = new THREE.Group(); this.group.add(this.creeks);
    for (const part of g.userData.parts as THREE.BufferGeometry[]) { const m: THREE.Mesh = ranged(new THREE.Mesh(part, mat), () => this.near(m, 10, 30)); m.receiveShadow = true; this.creeks.add(m); }
  }
  private eye = new THREE.Vector3();
  /** How finely a piece of the ground or the creeks is drawn, by how far its nearest side is from the eye: all of it nearer than `a` metres, a quarter of that nearer than `b`. */
  private near(m: THREE.Mesh, a: number, b: number): number {
    const { min, max } = m.geometry.boundingBox!, e = this.eye, d = Math.hypot(Math.max(min.x - e.x, 0, e.x - max.x), Math.max(min.y - e.y, 0, e.y - max.y), Math.max(min.z - e.z, 0, e.z - max.z));
    return Math.max(DETAIL.least, d > b ? 2 : d > a ? 1 : 0);
  }

  private buildRidges(lines: [number, number, number, number][]) {
    const r = rand(this.world.seed ^ 0x1ce), at = this.stood, q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const [x0, y0, x1, y1] of lines) {
      const len = Math.hypot(x1 - x0, y1 - y0) * S, along = Math.atan2(x1 - x0, y1 - y0), big = r() < 0.3 ? 0.35 : 0.6 + r() * 0.5;
      for (let d = r() * 0.4; d < len; d += 0.18 + r() * 0.5 / big) {
        const t = d / len, k = big * (0.45 + r() * r()), off = (r() - 0.5) * 0.5;
        q.setFromEuler(e.set((r() - 0.5) * 0.9, along + (r() - 0.5) * 1.1, (r() < 0.5 ? 1 : -1) * (0.45 + r() * 0.75), 'YXZ'));
        at.push(new THREE.Matrix4().compose(new THREE.Vector3(mix(x0, x1, t) * S + Math.cos(along) * off, 0.02, mix(y0, y1, t) * S - Math.sin(along) * off), q, new THREE.Vector3(k * (0.5 + r() * 0.5), 0.06 + 0.09 * r(), k * (0.5 + r() * 0.5))));
      }
    }
    // A slab with its corners knocked off square.
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 1, 2).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setX(i, x * (1 - 0.55 * Math.abs(z)) + z * 0.2); p.setZ(i, z * (1 - 0.25 * Math.abs(x)) - x * 0.1 * z); }
    g.computeVertexNormals();
    const blue = new THREE.Color('#8ba6b2'); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(p.array, (_, i) => [blue.r, blue.g, blue.b][i % 3]), 3));
    this.setSlabs([g], patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'slab', snow: true, hold: 0.9, rim: 0.5, fade: [46, SLABS] }));
  }
  private setSlabs(shapes: THREE.BufferGeometry[], mat: THREE.Material) {
    for (const m of this.slabs) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.slabs = shapes.map((g) => { const m = new THREE.InstancedMesh(g, mat, Math.max(1, Math.ceil(this.stood.length / shapes.length))); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; this.group.add(m); return m; });
    this.stoodBy = null;
  }
  /** Every frame: draws the slabs that stand round you, and no others. Their shapes are sent for as the first ice comes. */
  nearIce() {
    if (this.wu.uIce.value < 1) return;
    if (this.slabs.length === 1 && modelReady('iceslabs') && model('iceslabs')) this.setSlabs(['slab0', 'slab1', 'slab2'].map((n) => groupShape(model('iceslabs')!.groups.get(n)!)), this.slabs[0].material);
    const me = U.me.value; if (this.wu.uIce.value < 2 || this.stoodBy && Math.hypot(me.x - this.stoodBy.x, me.z - this.stoodBy.z) < 4) return;
    this.stoodBy = (this.stoodBy ?? new THREE.Vector3()).copy(me);
    for (const m of this.slabs) m.count = 0;
    this.stood.forEach((at, i) => { const m = this.slabs[i % this.slabs.length], e = at.elements; if (Math.hypot(e[12] - me.x, e[14] - me.z) < SLABS + 4) m.setMatrixAt(m.count++, at); });
    for (const m of this.slabs) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }

  private buildGround() {
    const R = this.relief, n = R.n, { w, h } = this.world;
    for (let cy = 0; cy < h; cy += CHUNK) for (let cx = 0; cx < w; cx += CHUNK) {
      const m = CHUNK * 2 + 1, pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3), idx: number[] = [];
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const gi = cx * 2 + i, gj = cy * 2 + j, k = (j * m + i) * 3;
        pos[k] = gi / 2 * S; pos[k + 1] = R.grid[gj * n + gi]; pos[k + 2] = gj / 2 * S;
        const l = R.grid[gj * n + Math.max(0, gi - 1)], r = R.grid[gj * n + Math.min(n - 1, gi + 1)];
        const u = R.grid[Math.max(0, gj - 1) * n + gi], d = R.grid[Math.min(h * 2, gj + 1) * n + gi];
        const nx = l - r, nz = u - d, ny = S, len = Math.hypot(nx, ny, nz);
        nor[k] = nx / len; nor[k + 1] = ny / len; nor[k + 2] = nz / len;
        if (i < m - 1 && j < m - 1) { const a = j * m + i; if (R.cuts.has(gi, gj)) idx.push(0, 0, 0, 0, 0, 0); else idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); } // (those cut finer are drawn by themselves)
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m * m * 3), 3));
      g.setAttribute('cover', new THREE.BufferAttribute(new Float32Array(m * m * 4), 4));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, this.ground);
      mesh.receiveShadow = true; mesh.renderOrder = GROUND;
      mesh.userData = { cx, cy };
      const far = new THREE.BufferGeometry(), fx: number[] = [], q = 4;
      for (const [k, a] of Object.entries(g.attributes)) far.setAttribute(k, a);
      for (let j = 0; j < m - 1; j += q) for (let i = 0; i < m - 1; i += q) { const a = j * m + i; fx.push(a, a + m * q, a + q, a + q, a + m * q, a + m * q + q); }
      far.setIndex(fx); this.fine.push(g); this.coarse.push(far); this.cut.push([]);
      this.due.push(this.chunks.length); this.chunks.push(mesh); this.group.add(mesh);
    }
  }

  /** The squares of a chunk that are cut finer (banks.ts), drawn while the chunk itself is drawn in full. */
  private cut: THREE.Mesh[][] = [];
  private cutUp(c: number) {
    const { cx, cy } = this.chunks[c].userData as { cx: number; cy: number }; for (const m of this.cut[c]) { m.geometry.dispose(); m.removeFromParent(); } this.cut[c] = [];
    const Q = CHUNK * 2 / FINELY; for (let k = 0; k < FINELY ** 2; k++) { // a quarter of the chunk at a time, each as fine as it's near
      const g = banks(this.relief, cx * 2 + k % FINELY * Q, cy * 2 + Math.floor(k / FINELY) * Q, Q, this.trodden?.squares); if (!g) continue; g.computeBoundingBox();
      const m: THREE.Mesh = ranged(new THREE.Mesh(g, this.ground), () => this.near(m, 6, 18)); m.receiveShadow = true; m.renderOrder = GROUND; this.group.add(m); this.cut[c].push(m);
      if (this.seasonNow >= 0) this.dress(g);
    }
    for (const [s, had] of [...this.holes]) if (had && Math.floor(Math.floor(s / (this.world.w * 2)) / (CHUNK * 2)) * Math.ceil(this.world.w / CHUNK) + Math.floor(s % (this.world.w * 2) / (CHUNK * 2)) === c) { this.holes.delete(s); this.hole(s, true); this.wornRev++; } // (whoever draws one of them has to ask again)
  }
  /** The piece a finely cut square is drawn in, and where in it that is. */
  private cutOf(s: number): { g: THREE.BufferGeometry; runs: [number, number][] } | null {
    const m = CHUNK * 2, wide = this.world.w * 2, i = s % wide, j = Math.floor(s / wide); if (!this.relief.cuts.has(i, j)) return null;
    for (const { geometry: g } of this.cut[Math.floor(j / m) * Math.ceil(this.world.w / CHUNK) + Math.floor(i / m)] ?? []) { const q = g.userData.squares as Squares, n = q.nth.get(s); if (n !== undefined) return { g, runs: q.runs.map((r) => [r[n], r[n + 1]]) }; } return null;
  }
  /** Puts the corners of such a square that were moved to the brink of a step back to where the ground is cut, while somebody else draws it by those points; or to the brink again. */
  private unmove({ g, runs }: { g: THREE.BufferGeometry; runs: [number, number][] }, open: boolean, was?: Uint32Array[]) {
    const all = g.userData.brinks as Unmoved | undefined; if (!all?.size) return; const out = (g.userData.out ??= new Map()) as Out, { position: p, normal: n } = g.attributes as Record<string, THREE.BufferAttribute>, of = new Set<number>(); let any = false;
    runs.forEach(([a, b], k) => { for (const v of was ? was[k] : (g.index!.array as Uint32Array).subarray(a, b)) if (all.has(v)) of.add(v); });
    for (const v of of) {
      let o = out.get(v); if (open) { if (o) { o.n++; continue; } o = { n: 1, was: [p.getX(v), p.getY(v), p.getZ(v), n.getX(v), n.getY(v), n.getZ(v)] }; out.set(v, o); const [x, y, h, ...d] = all.get(v)!; p.setXYZ(v, x * S, h, y * S); n.setXYZ(v, ...d); }
      else { if (!o || --o.n) continue; out.delete(v); const [x, h, z, a, b, c] = o.was; p.setXYZ(v, x, h, z); n.setXYZ(v, a, b, c); }
      any = true; p.addUpdateRange(v * 3, 3); n.addUpdateRange(v * 3, 3);
    }
    if (any) p.needsUpdate = n.needsUpdate = true;
  }
  /** What `corner` tells, for each point of a finely cut square, row by row. False if it's no such square. */
  points(s: number, out: Float32Array): boolean {
    const at = this.cutOf(s); if (!at) return false; const { position: p, normal: n, cover: v, color: c } = at.g.attributes, N = CUTS, ix = this.holes.get(s)?.[0] ?? (at.g.index!.array as Uint32Array).subarray(...at.runs[0]);
    if (ix.length < N * N * 6) return this.between(at.g, ix, out);
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const t = (Math.min(b, N - 1) * N + Math.min(a, N - 1)) * 6, k = ix[t + (b === N ? (a === N ? (ix[t + 2] === ix[t + 4] ? 2 : 5) : 1) : a === N ? (ix[t + 2] === ix[t + 4] ? 5 : 2) : 0)] /* (a square may be halved either way) */, o = (b * (N + 1) + a) * 12; out[o] = p.getY(k); for (let q = 0; q < 3; q++) { out[o + 1 + q] = n.array[k * 3 + q]; out[o + 8 + q] = c.array[k * 3 + q]; } for (let q = 0; q < 4; q++) out[o + 4 + q] = v.array[k * 4 + q]; out[o + 11] = 0; } return true;
  }
  /** The same of a square drawn with every other point: those between lie on its triangles. */
  private between(g: THREE.BufferGeometry, ix: Uint32Array, out: Float32Array): boolean {
    const { position: p, normal: n, cover: v, color: c } = g.attributes, N = CUTS, E = N / 2;
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) {
      const i = Math.min(E - 1, a >> 1), j = Math.min(E - 1, b >> 1), q = (j * E + i) * 6, x = a / 2 - i, y = b / 2 - j, k = [ix[q], ix[q + 2], ix[q + 1], ix[q + 5]], w = x + y <= 1 ? [1 - x - y, x, y, 0] : [0, 1 - y, 1 - x, x + y - 1], o = (b * (N + 1) + a) * 12;
      out.fill(0, o, o + 12); for (let t = 0; t < 4; t++) if (w[t]) { out[o] += p.getY(k[t]) * w[t]; for (let z = 0; z < 3; z++) { out[o + 1 + z] += n.array[k[t] * 3 + z] * w[t]; out[o + 8 + z] += c.array[k[t] * 3 + z] * w[t]; } for (let z = 0; z < 4; z++) out[o + 4 + z] += v.array[k[t] * 4 + z] * w[t]; }
    }
    return true;
  }
  /** Squares somebody else draws now; of those cut finely, the corners they'd have here. */
  private holes = new Map<number, Uint32Array[] | null>();
  /** Keeps broken rock level under what stands on it: see `Relief.level`. */
  level(standing: readonly { x: number; y: number; type: string }[]) {
    const m = CHUNK * 2, across = Math.ceil(this.world.w / CHUNK), at = this.relief.level(standing.map((s) => ({ x: s.x + 0.5, y: s.y + 0.5, r: s.type in BODY ? BODY[s.type].far / S : 0.8 })));
    for (const c of new Set(at.map(([i, j]) => Math.floor(j / m) * across + Math.floor(i / m)))) this.cutUp(c);
  }
  private dress(g: THREE.BufferGeometry) { faceBrinks(g, this.seasonNow > 1); dressBanks(g, this.relief, (i, j, out, o) => this.corner(i, j, out, o), this.patches, this.seasonNow > 1 ? 0.6 : 0.25); } // (late in the year bare rock is wet, and dark beside the snow)

  /**
   * Land past the edge of the map, so the world doesn't stop at a cliff: the rim carried outward and up into hills, with crags along their tops. A piece a side, so what's behind you
   * isn't drawn. Its first row is the map's own last one, corner for corner, and the first few go over from what that wears to what the hills do (hem).
   */
  private buildSkirt() {
    const { w, h } = this.world, lie = new Noise(this.world.seed ^ 0x51), c = new THREE.Color(COL.forest), m = new THREE.Color(COL.meadow[1]), rings = [2, 5, 9, 14, 19, 25, 31, 37, 43, 49, 55, 61], q = rings.length;
    for (const [ax, ay, bx, by] of [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]]) {
      const n = Math.abs(bx - ax + by - ay) / 2, pos: number[] = [], idx: number[] = [], col: number[] = [], cover: number[] = [], own: number[] = [], rim = (n + 1) * q;
      for (let i = 0; i <= n; i++) rings.forEach((d, j) => {
        const ex = ax + (bx - ax) * i / n, ey = ay + (by - ay) * i / n, dx = ex - w / 2, dy = ey - h / 2, k = 1 + d / Math.max(Math.abs(dx), Math.abs(dy)), x = w / 2 + dx * k, y = h / 2 + dy * k;
        pos.push(x * S, this.beyond(x, y), y * S); const trees = ease(0.3, 0.55, lie.at(x * 0.11 + 40, y * 0.11)) * ease(61, 40, d); // (where plants.ts stands its trees)
        cover.push(trees, 1 - trees, 0, 0); col.push(mix(m.r, c.r, trees), mix(m.g, c.g, trees), mix(m.b, c.b, trees)); own.push(ex * 2, ey * 2, ease(14, 0, d));
        if (i < n && j < q - 1) { const a = i * q + j; idx.push(a, a + q, a + 1, a + q, a + q + 1, a + 1); }
      });
      for (let i = 0; i <= n * 4; i++) { // the map's own corners, four to each square of this
        const x = ax + (bx - ax) * i / n / 4, y = ay + (by - ay) * i / n / 4, a = Math.min(n, Math.floor((i + 2) / 4)) * q, r = rim + i; pos.push(x * S, this.relief.grid[y * 2 * this.relief.n + x * 2], y * S); cover.push(0, 1, 0, 0); col.push(m.r, m.g, m.b); own.push(x * 2, y * 2, 1);
        if (i < n * 4) { idx.push(r, r + 1, a); if (i % 4 === 1) idx.push(r + 1, a + q, a); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('cover', new THREE.Float32BufferAttribute(cover, 4));
      g.setIndex(idx); g.computeVertexNormals();
      const skirt = new THREE.Mesh(g, this.ground); skirt.renderOrder = GROUND; this.group.add(skirt); this.skirts.push({ g, own, col, cover, rim });
    }
  }
  private skirts: { g: THREE.BufferGeometry; own: number[]; col: number[]; cover: number[]; rim: number }[] = [];
  /** What the map's last row wears this season, carried over its edge. */
  private hem() {
    const v = new Float32Array(12);
    for (const { g, own, col, cover, rim } of this.skirts) {
      const { color: a, cover: b, normal: n } = g.attributes;
      for (let i = 0; i < a.count; i++) {
        const t = own[i * 3 + 2]; if (!t) continue; this.corner(own[i * 3], own[i * 3 + 1], v, 0); const sum = v[4] + v[5] + v[6] + v[7];
        for (let k = 0; k < 3; k++) a.array[i * 3 + k] = mix(col[i * 3 + k], v[8 + k], t); for (let k = 0; k < 4; k++) b.array[i * 4 + k] = mix(cover[i * 4 + k], v[4 + k] / sum, t);
        if (i >= rim) n.setXYZ(i, v[1], v[2], v[3]);
      }
      a.needsUpdate = b.needsUpdate = n.needsUpdate = true;
    }
  }

  /** Ground whose every point lies further than `far` metres from here is drawn coarsely: it's all but one colour there. */
  detail(x: number, y: number, z: number, far: number) {
    this.eye.set(x, y, z); const size = CHUNK * S;
    this.chunks.forEach((c, i) => {
      const { cx, cy } = c.userData as { cx: number; cy: number }, dx = Math.max(cx * S - x, 0, x - cx * S - size), dz = Math.max(cy * S - z, 0, z - cy * S - size);
      const away = Math.hypot(dx, dz), off = away > far, cut = this.cut[i]; c.geometry = off ? this.coarse[i] : this.fine[i]; for (const m of cut) m.visible = !off;
    });
  }

  /** Height of the land past the edge of the map (as buildSkirt lays it), at a point in tiles. */
  beyond(x: number, y: number): number {
    const { w, h } = this.world, dx = x - w / 2, dy = y - h / 2, k = Math.max(1, Math.abs(dx) / (w / 2), Math.abs(dy) / (h / 2));
    const ex = w / 2 + dx / k, ey = h / 2 + dy / k, l = Math.max(Math.abs(ex - w / 2), Math.abs(ey - h / 2));
    const d = (k - 1) * l, n = this.patches, ridge = 1 - Math.abs(2 * n.at(x * 0.043 + 71, y * 0.043) - 1), knob = n.at(x * 0.12 + 17, y * 0.12 + 5) - 0.5;
    return Math.max(0.6, this.relief.at(ex, ey)) + d * 0.16 * (0.25 + 1.9 * ease(0.25, 0.8, n.at(x * 0.021 + 3, y * 0.021 + 9))) + ease(4, 34, d) * (7 * (ridge - 0.5) + 5 * knob) + ease(2, 14, d) * 1.5 * (n.at(x * 0.31, y * 0.31 + 40) - 0.5);
  }

  /** What the ground wears at its corner nearest a point in tiles: its four covers, then its colour. For what's drawn as the ground is, but lies on it. */
  wears(x: number, y: number): number[] {
    const { w, h } = this.world, m = CHUNK * 2 + 1, i = clamp(Math.round(x * 2), 0, w * 2), j = clamp(Math.round(y * 2), 0, h * 2), cx = Math.min(Math.floor(i / 2 / CHUNK), Math.ceil(w / CHUNK) - 1), cy = Math.min(Math.floor(j / 2 / CHUNK), Math.ceil(h / CHUNK) - 1);
    const { cover, color } = this.fine[cy * Math.ceil(w / CHUNK) + cx].attributes, k = (j - cy * CHUNK * 2) * m + i - cx * CHUNK * 2;
    return [...cover.array.slice(k * 4, k * 4 + 4), ...color.array.slice(k * 3, k * 3 + 3)];
  }
  /** A meadow isn't one colour: green where it stays damp, bleached where it's dry, brown where it has rotted down. How much of each at a point in tiles (its grass asks too). */
  tone(x: number, y: number): { green: number; pale: number; brown: number } {
    const n = this.patches, at = (k: number, seed: number) => n.at(x * k + seed, y * k + seed * 0.7);
    return { green: ease(0.48, 0.70, at(0.33, 300)), pale: ease(0.50, 0.74, at(0.55, 410)), brown: ease(0.52, 0.76, at(0.47, 520)) };
  }

  /** Goes up when what it wears has changed. */
  wornRev = 0;
  private spot(i: number, j: number): [THREE.BufferGeometry, number] {
    const { w, h } = this.world, m = CHUNK * 2 + 1, cx = Math.min(Math.floor(i / 2 / CHUNK), Math.ceil(w / CHUNK) - 1), cy = Math.min(Math.floor(j / 2 / CHUNK), Math.ceil(h / CHUNK) - 1);
    return [this.fine[cy * Math.ceil(w / CHUNK) + cx], (j - cy * CHUNK * 2) * m + i - cx * CHUNK * 2];
  }
  /** One corner of its squares, by the half tile, into `out`: its height, which way it faces, its covers and its colour (and a nought). */
  corner(i: number, j: number, out: Float32Array, o: number) {
    const [g, k] = this.spot(i, j), { position: p, normal: n, cover: v, color: c } = g.attributes;
    out[o] = p.getY(k); for (let q = 0; q < 3; q++) { out[o + 1 + q] = n.array[k * 3 + q]; out[o + 8 + q] = c.array[k * 3 + q]; } for (let q = 0; q < 4; q++) out[o + 4 + q] = v.array[k * 4 + q]; out[o + 11] = 0;
  }
  /** Leaves out one of its squares, which someone else draws (pressed.ts), or puts it back. */
  hole(s: number, open: boolean) {
    const cut = this.cutOf(s), had = this.holes.get(s); if (open && !cut) this.holes.set(s, null); if (!open) this.holes.delete(s);
    if (cut) {
      if (open !== !!had) this.unmove(cut, open, had ?? undefined);
      const ix = cut.g.index!, all = ix.array as Uint32Array; if (open && !had) this.holes.set(s, cut.runs.map(([a, b]) => all.slice(a, b)));
      cut.runs.forEach(([a, b], k) => { if (open) all.fill(0, a, b); else if (had) all.set(had[k], a); ix.addUpdateRange(a, b - a); }); ix.needsUpdate = true; return;
    }
    if (this.relief.cuts.has(s % (this.world.w * 2), Math.floor(s / (this.world.w * 2)))) return;
    const m = CHUNK * 2, wide = this.world.w * 2, i = s % wide, j = Math.floor(s / wide), at = this.fine[Math.floor(j / m) * Math.ceil(this.world.w / CHUNK) + Math.floor(i / m)].index!, q = (j % m * m + i % m) * 6, a = j % m * (m + 1) + i % m;
    [a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2].forEach((v, k) => at.setX(q + k, open ? 0 : v)); at.addUpdateRange(q, 6); at.needsUpdate = true;
  }

  /** The land's colours for the season: meadows go green, gold, straw. Cheap to call; it works only on a change. */
  setSeason(day: number) { for (const _ of this.turn(day)); }
  /** The same a piece of the ground at a time, the nearest to a tile first: all at once it's a stop of a second and more on a slow processor. */
  *turn(day: number, x = 0, y = 0): Generator<void, void, void> {
    const s = day < 4 ? 0 : day < 12 ? 1 : 2;
    if (s === this.seasonNow) return;
    this.seasonNow = s; this.wornRev++; this.late.value = s / 2;
    const { w, h, tiles } = this.world, R = this.relief;
    const c = (v: string) => new THREE.Color(v);
    const by: Record<number, THREE.Color> = {
      [Tile.Deep]: c(COL.deep), [Tile.Water]: c(COL.bed), [Tile.Sand]: c(COL.sand), [Tile.Meadow]: c(COL.meadow[s]),
      [Tile.Forest]: c(COL.forest), [Tile.Rock]: c(COL.rock), [Tile.Bog]: c(COL.bog), [Tile.Creek]: c(COL.creek),
    };
    const noise = this.patches, m = CHUNK * 2 + 1, litter = c('#66492e'), fresh = 0.55 - 0.2 * s;
    // Needles and moss gather round a boulder, so one on bare rock lies in a patch of them.
    const lee = new Map<number, number>();
    for (const o of this.world.objects) if (o.type === 'rocks') for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (o.y * 2 + 1 + j) * R.n + o.x * 2 + 1 + i; lee.set(k, Math.max(lee.get(k) ?? 0, ease(1.8, 0.5, Math.hypot(i, j)))); }
    // Spruces drop needles all year, as far out as their boughs reach: brown ones a hand deep, where little else grows.
    const under = new Map<number, number>();
    for (const o of this.world.objects) if (o.type === 'spruce') for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const k = (o.y * 2 + 1 + j) * R.n + o.x * 2 + 1 + i, v = ease(3.1, 0.9, Math.hypot(i, j)); if (v) under.set(k, 1 - (1 - (under.get(k) ?? 0)) * (1 - v)); }
    const near = this.chunks.map((_, c) => c).sort((a, b) => this.awayFrom(a, x, y) - this.awayFrom(b, x, y));
    for (const n of near) {
      yield; const ch = this.chunks[n], { cx, cy } = ch.userData as { cx: number; cy: number }, a = ch.geometry.attributes.color as THREE.BufferAttribute, p = a.array as Float32Array, cv = ch.geometry.attributes.cover as THREE.BufferAttribute, q = cv.array as Float32Array;
      q.fill(0);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        // Nudge the point a little, so colours meet along a ragged line instead of the tile grid.
        const x = cx + i / 2, y = cy + j / 2, jx = x + (noise.at(x * 1.3, y * 1.3 + 50) - 0.5) * 1.6, jy = y + (noise.at(x * 1.3 + 90, y * 1.3) - 0.5) * 1.6;
        let r = 0, g = 0, b = 0;
        for (const [ox, oy] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
          const t = tiles[clamp(Math.floor(jy + oy), 0, h - 1) * w + clamp(Math.floor(jx + ox), 0, w - 1)], k = by[t];
          q[(j * m + i) * 4 + COVER[t]] += 0.25;
          r += k.r / 4; g += k.g / 4; b += k.b / 4;
        }
        // Lakes have worn a beach of pale shingle all along their shores, wider here and narrower there.
        const beach = R.beach(x, y);
        if (beach) { const o = (j * m + i) * 4, k = by[Tile.Sand], v = (q[o] + q[o + 1]) * beach; q[o] *= 1 - beach; q[o + 1] *= 1 - beach; q[o + 3] += v; r = mix(r, k.r, v); g = mix(g, k.g, v); b = mix(b, k.b, v); }
        if (beach && !R.cuts.has(cx * 2 + i, cy * 2 + j)) { const f = mix(1, R.sorted(x, y, R.grid[(cy * 2 + j) * R.n + cx * 2 + i]), beach * q[(j * m + i) * 4 + 3]); r *= f; g *= f; b *= f; } // (in squares cut finer, `dressBanks`)
        const mire = R.mire(x, y); // (what lies on it finer than this: `dressBanks`)
        if (mire) { const o = (j * m + i) * 4, k = by[Tile.Bog], v = 1 - q[o + 2]; q[o] = mix(q[o], 0.3 * v, mire); q[o + 1] = mix(q[o + 1], 0.7 * v, mire); q[o + 3] *= 1 - mire; r = mix(r, k.r, mire * v); g = mix(g, k.g, mire * v); b = mix(b, k.b, mire * v); }
        const o = (j * m + i) * 4, z = q[o + 2] * (lee.get((cy * 2 + j) * R.n + cx * 2 + i) ?? 0), duff = by[Tile.Forest];
        if (z) { q[o] += z; q[o + 2] -= z; r = mix(r, duff.r, z); g = mix(g, duff.g, z); b = mix(b, duff.b, z); }
        const fell = (under.get((cy * 2 + j) * R.n + cx * 2 + i) ?? 0) * (1 - q[o + 2]) * ease(0, 0.35, R.at(x, y));
        if (fell) { q[o] = mix(q[o], 1 - q[o + 2], fell); q[o + 1] *= 1 - fell; q[o + 3] *= 1 - fell; r = mix(r, duff.r * 0.86, fell); g = mix(g, duff.g * 0.78, fell); b = mix(b, duff.b * 0.72, fell); }
        const open = q[(j * m + i) * 4 + 1];
        if (open > 0) { const { green, pale, brown } = this.tone(x, y), k = green * fresh * 0.75 * open, l = brown * 0.6 * open, u = 1 + pale * 0.35 * open; r *= u * (1 - 0.42 * k) * (1 - 0.34 * l); g *= u * (1 - 0.16 * k) * (1 - 0.46 * l); b *= u * (1 + 0.1 * pale * open) * (1 - 0.40 * k) * (1 - 0.55 * l); }
        const v = noise.at(x * 0.35 + 7, y * 0.35), f = 0.75 + v * 0.5, l = ease(0.52, 0.75, noise.at(x * 0.6 + 200, y * 0.6)) * (R.at(x, y) > 0.4 ? 0.45 : 0);
        const k = (j * m + i) * 3;
        p[k] = mix(r * f, litter.r, l); p[k + 1] = mix(g * f, litter.g, l); p[k + 2] = mix(b * f, litter.b, l);
      }
      a.needsUpdate = true; cv.needsUpdate = true;
    }
    for (const n of near) for (const m of [...this.cut[n]]) { yield; if (m.parent) this.dress(m.geometry); }
    yield; this.hem(); this.wornRev++;
  }

  /** Paths you've packed (r), slush under the snow (g) and trodden camp ground (b), 0..1 per tile. */
  setMarks(fill: (put: (x: number, y: number, c: 0 | 1 | 2, v: number) => void) => void) {
    const d = this.marks.image.data as Uint8Array, w = this.world.w, h = this.world.h;
    for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = this.shade[i]; }
    fill((x, y, c, v) => { if (x >= 0 && y >= 0 && x < w && y < h) { const i = (y * w + x) * 4 + c; d[i] = Math.max(d[i], v * 255); } });
    this.marks.needsUpdate = true;
  }

  /** The moose's yard and its trails, once they've been laid into the ground. */
  private trodden: Trodden | null = null;
  /** Whether it has been. */
  get finerRev() { return !!this.trodden; }
  /** Lays them in: the squares they lie in are drawn finer, by themselves. */
  tread(T: Trodden) {
    this.trodden = T;
    const m = CHUNK * 2, wide = this.world.w * 2, across = Math.ceil(this.world.w / CHUNK);
    for (const s of T.squares) {
      const i = s % wide, j = Math.floor(s / wide), at = this.fine[Math.floor(j / m) * across + Math.floor(i / m)].index!, k = (j % m * m + i % m) * 6;
      for (let q = 0; q < 6; q++) at.setX(k + q, 0);
      at.clearUpdateRanges(); at.addUpdateRange(0, at.count); at.needsUpdate = true;
    }
    for (const c of new Set([...T.squares].filter((s) => this.relief.cuts.has(s % wide, Math.floor(s / wide))).map((s) => Math.floor(Math.floor(s / wide) / m) * across + Math.floor(s % wide / m)))) this.cutUp(c);
    const mesh = new THREE.Mesh(troddenShape(T, this), this.ground); mesh.receiveShadow = true; mesh.renderOrder = GROUND;
    this.group.add(mesh);
  }
  /** Whether the ground at a point (tiles) is some of that. */
  finer = (x: number, y: number) => !!this.trodden?.squares.has(Math.floor(y * 2) * this.world.w * 2 + Math.floor(x * 2));

  setIce(state: 'open' | 'thin' | 'solid') { this.wu.uIce.value = state === 'open' ? 0 : state === 'thin' ? 1 : 2; for (const m of [this.water.material as THREE.Material, this.flowing]) if (m) m.blendAlpha = state === 'solid' ? 1 : STIRRED.blendAlpha; this.stoodBy = null; if (state !== 'solid') for (const m of this.slabs) m.visible = false; }

  /** Where feet go at a point (tiles): the ground, or the ice once the lake has frozen. */
  floor(x: number, y: number, frozen: boolean): number {
    const v = this.relief.at(x, y) - (this.trodden?.at(x, y) ?? 0);
    if (!frozen) return v;
    const t = this.world.tiles[clamp(Math.floor(y), 0, this.world.h - 1) * this.world.w + clamp(Math.floor(x), 0, this.world.w - 1)];
    return t === Tile.Creek ? Math.max(v, this.relief.creekAt(x, y)) : Math.max(sweep(v, x * S, y * S, this.bank.value), 0.01);
  }

  /** How deep open water stands there over a bog's own bottom, or a torn-up root's (tiles; metres), for feet and hooves: what's drawn is its surface. None once it's iced, or snowed over. */
  pooled(x: number, y: number): number {
    if (this.wu.uIce.value > 0 || U.snow.value > 0.45) return 0; const R = this.relief, i = Math.floor(x * 2), j = Math.floor(y * 2);
    return POOL * ease(0.46, 0.80, R.boggy(i, j) ? R.mossAt(x, y).wet * R.bog(x, y) : R.pits.in(i, j) ? R.pits.at(x, y).wet : 0);
  }

  /** How much higher (or lower) a body goes there than the ground right under it, metres: over a step in rock you rise as you come to it, and don't jump at its edge. */
  eased(x: number, y: number): number {
    const R = this.relief, i = Math.floor(x * 2), j = Math.floor(y * 2); if (!R.stony(i, j) && !R.boggy(i, j) && !R.pits.in(i, j)) return 0; const here = R.cuts.at(x, y); let sum = here;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = k & 1 ? 0.2 : 0.1; sum += R.cuts.at(x + Math.cos(a) * r, y + Math.sin(a) * r); } return sum / 17 - here;
  }

  dispose() { // (it may be only half there)
    this.lean?.dispose(); this.stones?.dispose(); this.shore?.dispose();
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    for (const g of [...this.fine, ...this.coarse]) g.dispose();
    this.slabs[0]?.material.dispose(); for (const m of this.slabs) m.dispose();
    this.marks.dispose(); this.wu.uDepth.value?.dispose(); this.ground?.dispose();
    this.sea?.dispose(); this.flat?.dispose();
    for (const m of [this.water?.material as THREE.Material, this.flowing]) m?.dispose();
  }
}
