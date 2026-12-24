/**
 * The ground, painted texel by texel in chunks around the camera. Shorelines and the edges
 * between grass, sand, rock and bog follow smooth curves through the tile centres (with a little
 * noise) instead of square tiles, and each kind of ground gets its own texture. Pure code, no DOM,
 * so it can run in a worker (ground.worker.ts).
 */
import { Noise, hashXY } from './noise';
import { mossClump, mossShowing, inClump } from './moss';
import { exposureOf, dampOf } from '../../sim/world';
import { iceState, snowCover } from '../../sim/climate';

/** World pixels per tile, as in textures.ts. */
const TS = 16;
/** Ground texels per world pixel. */
export const GROUND_ART = 2;
/** Tiles per side of a ground chunk. */
export const CHUNK = 16;
export const CHUNK_PX = CHUNK * TS * GROUND_ART;

// ---------------------------------------------------------------- How many chunks to keep

/** Chunks kept painted on an ordinary screen; bigger screens keep more (chunkBudget). */
export const MIN_CHUNKS = 24;
/** Never more than this many 1 MiB chunk textures, unless the screen itself shows more (#51). */
const MAX_CHUNKS = 48;
/** World pixels of margin painted round the view, so walking rarely shows the underlay. */
export const MARGIN = CHUNK * TS * 0.5;

/** How many chunks one axis of the wanted area can touch: the view plus a margin each side. */
export function axisChunks(view: number): number { return Math.ceil((view + 2 * MARGIN) / (CHUNK * TS)) + 1; }

/**
 * How many chunks to keep for a camera view this size (world px): everything the view and its
 * margin can touch plus a few, between 24 and 48. A cap smaller than the wanted area would evict
 * and repaint the same chunks every frame (#51). Past 48 only what's on screen is kept.
 */
export function chunkBudget(viewW: number, viewH: number): number {
  const wanted = axisChunks(viewW) * axisChunks(viewH);
  const onScreen = (Math.ceil(viewW / (CHUNK * TS)) + 1) * (Math.ceil(viewH / (CHUNK * TS)) + 1);
  return Math.max(MIN_CHUNKS, Math.min(wanted + 4, Math.max(MAX_CHUNKS, onScreen + 4)));
}


/**
 * How the season paints the ground. autumn: 0..1 green turning gold; dormant: 0..1 gold fading to
 * dead straw once the frosts come. Both only ever rise through a run (#73: meadows used to snap
 * back to summer green on day 13).
 */
export interface GroundLook {
  snow: number; ice: 'open' | 'thin' | 'solid'; autumn: number; dormant: number;
  /** #62: 0..1 skim ice round calm shores on the mornings before freeze-up (looks only). */
  preFreeze: number;
}

/** The ground's look on a season day (Game.season) and hour, in the coarse steps the painter repaints at. */
export function groundLookFor(day: number, hour = 12): GroundLook {
  const q = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 4) / 4;
  return {
    snow: Math.round(snowCover(day) * 10) / 10,
    ice: iceState(day),
    // Owner, Dec 17 (make the scene fit the text): day 1 is already "Late fall", so the grass is
    // gold from the start and frost-killed straw by the first freeze.
    autumn: q(0.5 + day / 8),
    dormant: q((day - 5) / 6),
    // The last three mornings before the lake freezes, skim ice rims the calm shallows; it's
    // gone by afternoon. The sim still treats it as open water.
    preFreeze: iceState(day) === 'open' && day >= 19 && hour < 13 ? q((day - 18) / 4) : 0,
  };
}

// Tile ids (src/sim/world.ts Tile).
const DEEP = 0, WATER = 1, SAND = 2, MEADOW = 3, FOREST = 4, ROCK = 5, BOG = 6, CREEK = 7;
const isWater = (t: number) => t === DEEP || t === WATER || t === CREEK;

/**
 * sd: signed distance to the shore. expo and damp: the sim's own wind exposure and ground damp per
 * tile (#42), so the ground shows what a camp there would feel (#47): scoured snow and wind-burnt
 * grass in the open, dark soil, moss and sedge where it's damp.
 */
export interface GroundField {
  w: number; h: number; tiles: Uint8Array; sd: Float32Array; seed: number; expo: Float32Array; damp: Float32Array;
  /** #94: 1 where a spruce stands; 2 where one stands within a tile (its snow well may reach here). */
  spruce: Uint8Array;
  /** #94: tiles to the nearest rock east of here in this row (1 or 2), 0 if none: snow drifts in its lee. */
  rockEast: Uint8Array;
  /** #90: land height in steps (World.heights), or all 0 for a world without them. */
  heights: Uint8Array;
}

/** Signed distance (in tiles) from each tile centre to the shoreline: + on land, - in water. */
export function groundField(tiles: Uint8Array, w: number, h: number, seed: number, spruceAt?: Uint8Array, heights?: Uint8Array): GroundField {
  const BIG = 1e6;
  const dl = new Float32Array(w * h), dw = new Float32Array(w * h); // distance to the nearest land / water tile
  for (let i = 0; i < w * h; i++) { const wet = isWater(tiles[i]); dl[i] = wet ? BIG : 0; dw[i] = wet ? 0 : BIG; }
  const pass = (d: Float32Array) => {
    const D = Math.SQRT2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + D); if (x < w - 1) v = Math.min(v, d[i - w + 1] + D); }
      d[i] = v;
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x; let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + D); if (x > 0) v = Math.min(v, d[i + w - 1] + D); }
      d[i] = v;
    }
  };
  pass(dl); pass(dw);
  const sd = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) sd[i] = isWater(tiles[i]) ? -Math.min(8, dl[i] - 0.5) : Math.min(8, dw[i] - 0.5);
  const at = (x: number, y: number) => tiles[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  const expo = new Float32Array(w * h), damp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (isWater(tiles[i])) continue;
    expo[i] = exposureOf(at, x, y);
    damp[i] = dampOf(at, x, y);
  }
  const spruce = new Uint8Array(w * h), rockEast = new Uint8Array(w * h);
  if (spruceAt) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!spruceAt[y * w + x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && !spruce[ny * w + nx]) spruce[ny * w + nx] = 2;
    }
  }
  if (spruceAt) for (let i = 0; i < w * h; i++) if (spruceAt[i]) spruce[i] = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (tiles[y * w + x] === ROCK || isWater(tiles[y * w + x])) continue;
    if (x + 1 < w && tiles[y * w + x + 1] === ROCK) rockEast[y * w + x] = 1;
    else if (x + 2 < w && tiles[y * w + x + 2] === ROCK) rockEast[y * w + x] = 2;
  }
  return { w, h, tiles, sd, seed, expo, damp, spruce, rockEast, heights: heights ?? new Uint8Array(w * h) };
}

/** #94: the spruce mask the painter needs, from the world's objects (1 where a spruce stands). */
export function spruceMask(objects: readonly { type: string; x: number; y: number }[], w: number, h: number): Uint8Array {
  const m = new Uint8Array(w * h);
  for (const o of objects) if (o.type === 'spruce' && o.x >= 0 && o.y >= 0 && o.x < w && o.y < h) m[o.y * w + o.x] = 1;
  return m;
}

/**
 * #94: how much a spruce's skirt has kept the snow off here (0..1), at (wx, wy) in tiles, with the
 * tile (tx, ty) it falls in. A soft ring round the trunk's foot, a little different under each tree.
 */
export function wellAt(f: GroundField, wx: number, wy: number, tx: number, ty: number): number {
  if (!f.spruce[ty * f.w + tx]) return 0;
  let best = 0;
  for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
    if (x < 0 || y < 0 || x >= f.w || y >= f.h || f.spruce[y * f.w + x] !== 1) continue;
    const dx = wx - (x + 0.5), dy = (wy - (y + 0.78)) * 1.15, d2 = dx * dx + dy * dy;
    if (d2 >= 1) continue; // past the widest skirt (0.98)
    const hh = hashXY(x, y, 0x5e11);
    const r = 0.72 + (hh & 15) / 15 * 0.26;
    const k = 1 - Math.sqrt(d2) / r;
    if (k > best) best = k;
  }
  return best <= 0 ? 0 : Math.min(1, best * 1.6);
}

/**
 * #90: a bank where this tile stands higher than its neighbours, at (wx, wy) in tiles in tile
 * (tx, ty): `face` 0..1 on the steep south face you look at (darker), `lip` 0..1 along its top
 * edge (catching the light), `rim` -1..1 on the east (shaded) and west (lit) edges, `crest` 0..1
 * on the far (north) edge where the ground falls away out of sight. All 0 on flat ground.
 */
export function bankAt(f: GroundField, wx: number, wy: number, tx: number, ty: number, wobble: number): { face: number; lip: number; rim: number; crest: number } {
  const H = f.heights, w = f.w, h0 = H[ty * w + tx];
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= f.h ? h0 : H[y * w + x]);
  let face = 0, lip = 0, rim = 0, crest = 0;
  if (!h0) return { face, lip, rim, crest };
  const lx = wx - tx, ly = wy - ty; // 0..1 within the tile
  const down = h0 - at(tx, ty + 1);
  if (down > 0) {
    // The face takes the bottom of the higher tile, taller for a bigger drop, its edge wandering a little.
    const band = Math.min(0.5, 0.2 + 0.1 * down) + wobble * 0.12;
    const u = (ly - (1 - band)) / band; // 0 at the top of the face, 1 at its foot
    // Where the bank ends beside you, it runs out softly instead of stopping square at the tile's side.
    const endE = at(tx + 1, ty) - at(tx + 1, ty + 1) > 0 ? 1 : Math.min(1, (1 - lx) / 0.35);
    const endW = at(tx - 1, ty) - at(tx - 1, ty + 1) > 0 ? 1 : Math.min(1, lx / 0.35);
    const ends = Math.min(endE, endW);
    if (u > 0) face = Math.min(1, 0.55 + 0.15 * down) * (0.75 + 0.25 * u) * ends;
    else if (u > -0.18) lip = (1 + u / 0.18) * ends;
  }
  if (h0 > at(tx, ty - 1) && ly < 0.14 + wobble * 0.05) crest = 1 - ly / (0.14 + wobble * 0.05);
  if (h0 > at(tx + 1, ty) && lx > 0.86 - wobble * 0.05) rim = -(lx - 0.86) / 0.14;
  else if (h0 > at(tx - 1, ty) && lx < 0.12) rim = (0.12 - lx) / 0.12 * 0.6;
  return { face, lip, rim: Math.max(-1, Math.min(1, rim)), crest: Math.max(0, Math.min(1, crest)) };
}

/** #94: how deep the snow drifts in the lee (west) of a rock here (0..1), wind from the east. */
export function leeAt(f: GroundField, wx: number, tx: number, ty: number): number {
  const e = f.rockEast[ty * f.w + tx];
  if (!e) return 0;
  const dist = tx + e - wx; // tiles to the rock's west face
  return clamp01(1 - dist / 1.7);
}

type RGB = [number, number, number];
const mixInto = (o: RGB, c: RGB, t: number) => { o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; };
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Tiles from the shore past which its wandering edge can't reach (0.27) nor its wet rim show (0.4). */
const INLAND = 0.68;

const C = {
  shallow: [74, 128, 138] as RGB, deep: [26, 58, 86] as RGB, foam: [214, 230, 232] as RGB,
  sand: [186, 166, 124] as RGB, sandWet: [138, 124, 96] as RGB,
  grassA: [120, 138, 66] as RGB, grassB: [146, 150, 78] as RGB, grassAutumn: [176, 140, 72] as RGB, grassDead: [168, 150, 98] as RGB,
  forestA: [56, 74, 42] as RGB, forestB: [76, 84, 50] as RGB, litter: [104, 80, 50] as RGB, moss: [74, 104, 52] as RGB, forestAutumn: [112, 86, 48] as RGB, litterDead: [96, 78, 54] as RGB,
  bogA: [86, 88, 54] as RGB, bogB: [68, 74, 48] as RGB, pool: [44, 58, 60] as RGB, mud: [70, 58, 40] as RGB,
  rock: [122, 120, 114] as RGB, rockDark: [84, 82, 78] as RGB, lichen: [156, 152, 92] as RGB,
  lichenPale: [178, 182, 160] as RGB, lichenOrange: [200, 124, 54] as RGB, rockMoss: [86, 104, 60] as RGB,
  leafGold: [222, 170, 58] as RGB, leafRust: [176, 88, 38] as RGB, leafBrown: [118, 84, 52] as RGB,
  soilDamp: [64, 60, 40] as RGB, mossDamp: [66, 102, 54] as RGB, sedge: [122, 132, 70] as RGB, sedgeDead: [156, 132, 84] as RGB,
  windburnt: [170, 160, 108] as RGB, scour: [150, 158, 150] as RGB,
  mossClump: [78, 122, 46] as RGB, mossClumpDull: [84, 108, 54] as RGB, mossLit: [150, 186, 84] as RGB, mossEdge: [40, 54, 30] as RGB,
  snow: [236, 242, 248] as RGB, snowShade: [214, 224, 240] as RGB,
  duff: [92, 70, 46] as RGB, duffSnow: [178, 176, 170] as RGB, driftLit: [244, 248, 252] as RGB,
  iceThin: [150, 182, 198] as RGB, iceSolid: [186, 210, 228] as RGB, crack: [92, 120, 140] as RGB,
  iceBlack: [16, 28, 38] as RGB, iceMilky: [196, 206, 212] as RGB, skim: [184, 202, 212] as RGB, crackWhite: [214, 228, 238] as RGB,
};

/** The noise tables (built once per painter). */
export class GroundPainter {
  private n1: Noise; private n2: Noise; private n3: Noise; private jit: Noise[];
  constructor(public f: GroundField) {
    this.n1 = new Noise(f.seed ^ 0x1234); this.n2 = new Noise(f.seed ^ 0x5678); this.n3 = new Noise(f.seed ^ 0x9abc);
    this.jit = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Noise(f.seed + 101 * (i + 1)));
  }

  /** Paints chunk (cx, cy) into an RGBA buffer CHUNK_PX × CHUNK_PX. */
  paint(cx: number, cy: number, look: GroundLook, out = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4)): Uint8ClampedArray {
    const { w, h, tiles, sd, expo, damp } = this.f;
    const n1 = this.n1, n2 = this.n2, n3 = this.n3, jit = this.jit;
    const per = TS * GROUND_ART; // texels per tile
    const snow = look.snow, ice = look.ice, autumn = look.autumn, dormant = look.dormant ?? 0, pre = look.preFreeze ?? 0;
    const mossOn = mossShowing(snow);
    const c: RGB = [0, 0, 0];
    const wts = new Float32Array(8);
    let o = 0;
    for (let py = 0; py < CHUNK_PX; py++) {
      // Tile-space coordinates measured from tile centres.
      const ty = cy * CHUNK + (py + 0.5) / per - 0.5;
      const iy = Math.floor(ty), fy = ty - iy;
      const y0 = Math.max(0, Math.min(h - 1, iy)), y1 = Math.max(0, Math.min(h - 1, iy + 1));
      for (let px = 0; px < CHUNK_PX; px++, o += 4) {
        const tx = cx * CHUNK + (px + 0.5) / per - 0.5;
        const ix = Math.floor(tx), fx = tx - ix;
        const x0 = Math.max(0, Math.min(w - 1, ix)), x1 = Math.max(0, Math.min(w - 1, ix + 1));
        const i00 = y0 * w + x0, i10 = y0 * w + x1, i01 = y1 * w + x0, i11 = y1 * w + x1;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        // World position in tiles, for noise.
        const wx = tx + 0.5, wy = ty + 0.5;
        // How far from the shore, which wanders by up to 0.27 of a tile. Well inland nothing asks for more than "far".
        let s = sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11;
        if (s < INLAND) s += (n1.at(wx * 1.6, wy * 1.6) - 0.5) * 0.42 + (n2.at(wx * 5.1, wy * 5.1) - 0.5) * 0.12;
        const ev = expo[i00] * w00 + expo[i10] * w10 + expo[i01] * w01 + expo[i11] * w11;
        const dv = damp[i00] * w00 + damp[i10] * w10 + damp[i01] * w01 + damp[i11] * w11;
        const gx = (px + cx * CHUNK_PX), gy = (py + cy * CHUNK_PX); // global texel
        if (s < 0) {
          // ---- Water (or ice). ----
          const depth = clamp01((-s - 0.2) / 3.5);
          c[0] = C.shallow[0]; c[1] = C.shallow[1]; c[2] = C.shallow[2];
          mixInto(c, C.deep, Math.pow(depth, 0.7));
          if (ice === 'open') {
            // Long, thin wave lines that wander, brighter in some patches than others.
            const wave = Math.sin(wy * 10 + wx * 1.3 + n1.atR(wx * 0.7, wy * 0.7) * 9);
            const dash = n1.at(wx * 0.9, wy * 2.6);
            if (wave > 0.88 && dash > 0.5) { const k = (wave - 0.88) * 8.3 * (dash - 0.5) * 2 * (24 + n2.atR(wx * 1.3, wy * 1.3) * 30); c[0] += k * 0.8; c[1] += k; c[2] += k; }
            const sw = (n3.atR(wx * 0.6, wy * 0.6) - 0.5) * 18; c[0] += sw * 0.5; c[1] += sw * 0.8; c[2] += sw;
            if (s > -0.14) mixInto(c, C.foam, (1 - -s / 0.14) * 0.55);
            if ((hashXY(gx >> 1, gy >> 1, 7) & 4095) < 3 && depth > 0.2) { c[0] += 60; c[1] += 60; c[2] += 60; } // glints
            // #62 Skim ice on the mornings before freeze-up: a ragged rim along calm, sheltered shores.
            if (pre > 0 && s > -0.8) {
              // Widest in calm bays, a narrow rim even on a windward shore.
              const k = pre * clamp01(1 - -s / 0.8) * (0.45 + 0.55 * clamp01((0.95 - ev) * 2.5));
              const ragged = n2.at(wx * 3.2, wy * 3.2) * 0.6 + n1.at(wx * 9, wy * 9) * 0.4;
              if (k > 0 && ragged < k * 1.5) {
                mixInto(c, C.skim, 0.62 + 0.25 * k);
                if (Math.abs(n3.atR(wx * 1.7, wy * 1.7) - 0.5) < 0.012) mixInto(c, C.crackWhite, 0.5);
              }
            }
          } else {
            const cr = Math.min(Math.abs(n2.atR(wx * 0.9, wy * 0.9) - 0.5), Math.abs(n3.atR(wx * 0.45, wy * 0.45) - 0.5) * 1.6);
            if (ice === 'thin') {
              // #62 Thin ice you can read: black and glassy over deep water, milky and opaque in the
              // shallows. Both can still drop you.
              const dw = (tiles[i00] === DEEP ? w00 : 0) + (tiles[i10] === DEEP ? w10 : 0) + (tiles[i01] === DEEP ? w01 : 0) + (tiles[i11] === DEEP ? w11 : 0);
              const dk = dw * dw * (3 - 2 * dw);
              const r0 = c[0], g0 = c[1], b0 = c[2];
              // Milky: cloudy white-grey, a little uneven.
              mixInto(c, C.iceMilky, 0.72 + (n2.atR(wx * 1.3, wy * 1.3) - 0.5) * 0.2);
              const mr = c[0], mg = c[1], mb = c[2];
              // Black: dark and glassy, a faint sheen across it.
              c[0] = r0; c[1] = g0; c[2] = b0;
              mixInto(c, C.iceBlack, 0.72);
              const gloss = n1.atR(wx * 0.5, wy * 0.2); c[0] += (gloss - 0.5) * 14; c[1] += (gloss - 0.5) * 18; c[2] += (gloss - 0.5) * 24;
              c[0] = mr + (c[0] - mr) * dk; c[1] = mg + (c[1] - mg) * dk; c[2] = mb + (c[2] - mb) * dk;
              if (cr < 0.012) mixInto(c, dk > 0.5 ? C.crackWhite : C.crack, dk > 0.5 ? 0.32 : 0.6);
              if (dk > 0.3) {
                // Long white cracks running far across the black ice, and bubbles trapped in it.
                if (Math.abs(n1.atR(wx * 0.22, wy * 0.22) - 0.5) < 0.005) mixInto(c, C.crackWhite, 0.8 * dk);
                if ((hashXY(gx >> 1, gy >> 1, 23) & 1023) < 5) mixInto(c, [150, 176, 194], 0.7 * dk);
              }
            } else {
              mixInto(c, C.iceSolid, 0.88);
              if (cr < 0.01) mixInto(c, C.crack, 0.35);
              // Wind-packed snow on the lake ice.
              // Wind scours the lake: snow lies in streaks, with blue ice between.
              const patch = n2.at(wx * 0.35, wy * 0.35) * 0.7 + n1.at(wx * 1.4, wy * 1.4) * 0.3;
              const k = clamp01((snow * 0.62 - patch * 0.8) * 4);
              if (k > 0) mixInto(c, C.snow, k * 0.85);
              const sheen = n1.atR(wx * 0.3, wy * 0.3); c[0] += (sheen - 0.5) * 16; c[1] += (sheen - 0.5) * 14; c[2] += (sheen - 0.5) * 10;
            }
            if (s > -0.1) mixInto(c, [120, 140, 150], 0.3); // the shore crack
          }
        } else {
          // ---- Land: the kind of ground with the most weight here, nudged by noise. ----
          let best = SAND, bw = -9, second = -9;
          const t0 = tiles[i00];
          if (t0 === tiles[i10] && t0 === tiles[i01] && t0 === tiles[i11] && !isWater(t0)) { best = t0; bw = 1; } // one kind all round: nothing to weigh
          else {
            wts.fill(0);
            let any = false;
            if (!isWater(tiles[i00])) { wts[tiles[i00]] += w00; any = true; }
            if (!isWater(tiles[i10])) { wts[tiles[i10]] += w10; any = true; }
            if (!isWater(tiles[i01])) { wts[tiles[i01]] += w01; any = true; }
            if (!isWater(tiles[i11])) { wts[tiles[i11]] += w11; any = true; }
            if (any) for (let t = 2; t < 7; t++) {
              if (wts[t] <= 0) continue;
              const v = wts[t] + (jit[t].at(wx * 1.9, wy * 1.9) - 0.5) * 0.55;
              if (v > bw) { second = bw; bw = v; best = t; } else if (v > second) second = v;
            }
          }
          const low = n3.atR(wx * 0.35, wy * 0.35); // big soft patches
          const mid = n2.atR(wx * 1.3, wy * 1.3);
          const fine = n1.at(wx * 9, wy * 9);
          switch (best) {
            case MEADOW: {
              c[0] = C.grassA[0]; c[1] = C.grassA[1]; c[2] = C.grassA[2];
              mixInto(c, C.grassB, low);
              if (autumn > 0) mixInto(c, C.grassAutumn, autumn * (0.35 + mid * 0.4));
              if (dormant > 0) mixInto(c, C.grassDead, dormant * (0.5 + mid * 0.3)); // frost-killed straw
              const blade = n2.at(wx * 14, wy * 4.5) - 0.5;
              c[0] += blade * 26; c[1] += blade * 30; c[2] += blade * 14;
              // Tussocks: tufts lit on their upper left, shaded below (landscape upgrade, Dec 17).
              const tus = n3.at(wx * 2.6, wy * 2.6);
              if (tus > 0.64) { const up = n3.at(wx * 2.6 - 0.18, wy * 2.6 - 0.18) - tus; const k = (up < 0 ? 18 : -22) * Math.min(1, (tus - 0.64) * 8); c[0] += k; c[1] += k; c[2] += k * 0.6; }
              const hh = hashXY(gx >> 1, gy >> 1, 3);
              if ((hh & 1023) < 2 && snow < 0.3) { const k = (hh >>> 12) % 3; c[0] = k === 0 ? 236 : k === 1 ? 232 : 168; c[1] = k === 0 ? 232 : k === 1 ? 196 : 132; c[2] = k === 0 ? 220 : k === 1 ? 70 : 196; }
              break;
            }
            case FOREST: {
              c[0] = C.forestA[0]; c[1] = C.forestA[1]; c[2] = C.forestA[2];
              mixInto(c, C.forestB, low);
              if (mid > 0.62) mixInto(c, C.moss, (mid - 0.62) * 2);
              if (autumn > 0) mixInto(c, C.forestAutumn, autumn * 0.3 * mid);
              if (dormant > 0) mixInto(c, C.litterDead, dormant * 0.25 * (0.4 + mid * 0.6)); // fallen, browned litter
              const hh = hashXY(gx, gy, 5) & 255;
              if (hh < 22) mixInto(c, C.litter, 0.55); else if (hh > 246) { c[0] += 14; c[1] += 16; c[2] += 8; }
              const d = (fine - 0.5) * 16; c[0] += d; c[1] += d; c[2] += d * 0.6;
              // Owner, Dec 17 (landscape upgrade, late fall): fallen birch and aspen leaves scattered on
              // the needles, gold and rust, browning as the season goes on.
              if (autumn > 0) {
                const lf = hashXY(gx >> 1, gy >> 1, 41) & 1023;
                if (lf < 30 * autumn * (1 - dormant * 0.55) * (0.5 + mid)) mixInto(c, dormant > 0.6 ? C.leafBrown : lf & 1 ? C.leafGold : C.leafRust, 0.7);
              }
              break;
            }
            case BOG: {
              c[0] = C.bogA[0]; c[1] = C.bogA[1]; c[2] = C.bogA[2];
              mixInto(c, C.bogB, low);
              const pool = n3.at(wx * 0.9, wy * 0.9);
              const sedge = n2.at(wx * 16, wy * 3) - 0.5;
              if (pool > 0.665 && pool < 0.7) {
                // A muddy rim with sedge leaning over the water.
                mixInto(c, C.mud, 0.5 * (1 - Math.abs(pool - 0.6825) / 0.0175));
                c[0] += sedge * 34; c[1] += sedge * 36; c[2] += sedge * 10;
              } else if (pool >= 0.7) {
                // Still, tea-dark water with a soft sky sheen.
                const k = clamp01((pool - 0.7) * 14);
                mixInto(c, C.pool, 0.55 + k * 0.4);
                const sheen = n1.atR(wx * 0.5, wy * 0.5) - 0.5;
                c[0] += sheen * 14; c[1] += sheen * 20; c[2] += sheen * 28;
                if (snow > 0.3 || ice !== 'open') mixInto(c, C.iceThin, 0.55);
              } else { c[0] += sedge * 30; c[1] += sedge * 30; c[2] += sedge * 10; }
              break;
            }
            case ROCK: {
              c[0] = C.rock[0]; c[1] = C.rock[1]; c[2] = C.rock[2];
              const slab = n2.at(wx * 0.8, wy * 0.8);
              const sh = (slab - 0.5) * 40 + (n1.at(wx * 3, wy * 3) - 0.5) * 18; c[0] += sh; c[1] += sh; c[2] += sh;
              if (Math.abs(slab - 0.5) < 0.025 || Math.abs(n3.at(wx * 1.7, wy * 1.7) - 0.5) < 0.012) mixInto(c, C.rockDark, 0.8);
              if ((hashXY(gx >> 1, gy >> 1, 9) & 255) < 6) mixInto(c, C.lichen, 0.7);
              // Landscape upgrade (Dec 17): slabs lit from the upper left, moss in the hollows, and
              // pale lichen rosettes with the odd orange crust, until the snow covers them.
              const slope = n2.at(wx * 0.8 - 0.22, wy * 0.8 - 0.22) - slab;
              c[0] -= slope * 70; c[1] -= slope * 70; c[2] -= slope * 64;
              if (slab < 0.3) mixInto(c, C.rockMoss, (0.3 - slab) * 1.6 * (1 - dormant * 0.5));
              const lp = n1.at(wx * 6.5 + 7.1, wy * 6.5 + 3.3);
              if (lp > 0.78) mixInto(c, C.lichenPale, Math.min(0.45, (lp - 0.78) * 4));
              if ((hashXY(gx >> 2, gy >> 2, 43) & 2047) < 5) mixInto(c, C.lichenOrange, 0.7);
              break;
            }
            default: { // sand
              c[0] = C.sand[0]; c[1] = C.sand[1]; c[2] = C.sand[2];
              const grain = (hashXY(gx, gy, 11) & 31) - 16; c[0] += grain * 0.7; c[1] += grain * 0.65; c[2] += grain * 0.5;
              const rip = n2.at(wx * 2.5 + wy * 0.6, wy * 7) - 0.5; c[0] += rip * 14; c[1] += rip * 12; c[2] += rip * 8;
              if ((hashXY(gx >> 2, gy >> 2, 13) & 511) < 2) mixInto(c, [120, 116, 108], 0.8); // pebbles
            }
          }
          // #94 Under a big spruce's skirt: a bed of brown needles, and (below) thin snow.
          const ltx = ix + (fx >= 0.5 ? 1 : 0), lty = iy + (fy >= 0.5 ? 1 : 0);
          // #115 Clumps of moss on the forest floor and in the bog (they thin out as the snow comes).
          if (mossOn > 0 && (best === FOREST || best === BOG) && ltx >= 0 && lty >= 0 && ltx < w && lty < h) {
            const cl = mossClump(tiles, w, h, this.f.seed, ltx, lty, damp[lty * w + ltx]);
            if (cl && !(best === BOG && n3.at(wx * 0.9, wy * 0.9) > 0.66)) {
              const d = inClump(cl, wx, wy, n2.at(wx * 6, wy * 6));
              if (d < 1) {
                const heart = 1 - d;
                const fleck = (hashXY(gx, gy, 29) & 15) / 15;
                mixInto(c, dormant > 0.5 ? C.mossClumpDull : C.mossClump, mossOn * Math.min(1, heart * 3.5));
                if (fleck > 0.7) mixInto(c, C.mossLit, mossOn * 0.55 * Math.min(1, heart * 2)); // sphagnum tips catch the light
                if (d > 0.78) mixInto(c, C.mossEdge, mossOn * 0.5); // a dark rim where it lifts off the ground
              }
            }
          }
          const inMap = ltx >= 0 && lty >= 0 && ltx < w && lty < h;
          const well = inMap && best !== ROCK ? wellAt(this.f, wx, wy, ltx, lty) : 0;
          const lee = inMap && best !== ROCK ? leeAt(this.f, wx, ltx, lty) : 0;
          if (well > 0) mixInto(c, C.duff, well * (0.32 + 0.16 * fine));
          // #47 Damp ground (not bog or rock, which show it already): dark soil, moss and sedge tufts.
          const soggy = best !== BOG && best !== ROCK && dv > 0.1 ? Math.min(1, dv * 1.6) : 0;
          const tuft = soggy > 0 ? n2.at(wx * 15, wy * 2.6) - 0.5 : 0;
          if (soggy > 0) {
            mixInto(c, C.soilDamp, soggy * (0.22 + 0.18 * low));
            const mossy = n3.at(wx * 2.3, wy * 2.3);
            if (mossy > 0.58) mixInto(c, C.mossDamp, Math.min(1, (mossy - 0.58) * 4) * soggy * 0.75);
            if (tuft > 0.18) mixInto(c, autumn > 0.5 ? C.sedgeDead : C.sedge, Math.min(1, (tuft - 0.18) * 5) * soggy * 0.8);
          }
          // #47 Wind: grass on open ground is pale and combed flat in long streaks.
          const windy = clamp01((ev - 0.5) * 2.2);
          if (windy > 0 && (best === MEADOW || best === SAND)) {
            const comb = n1.at(wx * 0.7, wy * 7.5) - 0.5; // streaks along the wind (east-west)
            mixInto(c, C.windburnt, windy * (0.18 + 0.2 * Math.max(0, comb)));
            c[0] += comb * windy * 18; c[1] += comb * windy * 16; c[2] += comb * windy * 8;
          }
          // Gentle light and shade over big areas, and a soft line where kinds of ground meet.
          const lift = (low - 0.5) * 14; c[0] += lift; c[1] += lift; c[2] += lift;
          if (bw - second < 0.05) { c[0] *= 0.9; c[1] *= 0.9; c[2] *= 0.9; }
          // Wet ground at the water's edge.
          if (s < 0.4 && ice === 'open') mixInto(c, C.sandWet, (1 - s / 0.4) * 0.45);
          // In winter a low snowbank shadow marks where the land ends and the ice begins.
          const bank = ice !== 'open' && s < 0.32 ? (1 - s / 0.32) : 0;
          // Snow lies in drifts first, then covers everything.
          if (snow > 0) {
            // #47 Out in the wind the snow is scoured away in streaks; deep in the timber it lies thick and calm.
            const scour = windy > 0 ? windy * (0.35 + 0.55 * n2.at(wx * 0.45, wy * 4.2)) * clamp01(snow * 1.6) : 0;
            const calm = clamp01((0.3 - ev) * 3) * 0.25;
            let k = clamp01((snow * 1.3 + calm - scour - (0.5 * low + 0.4 * mid + 0.1 * fine)) * 4);
            // #94 Drifts pile up in the lee of rock; a spruce's skirt keeps most of the snow off the ground under it.
            if (lee > 0) k = clamp01(k + lee * 1.4 * clamp01(snow * 1.6));
            if (well > 0) k *= 1 - 0.72 * well;
            if (k < 1 && windy > 0) mixInto(c, C.scour, windy * 0.25 * clamp01(snow * 2)); // frozen, wind-polished ground
            if (k > 0) {
              // Soft drifts: wind ridges plus gentle dips, never square. Calm snow is smoother.
              const drift = Math.sin(wx * 2.1 + wy * 0.9 + n2.atR(wx * 0.5, wy * 0.5) * 6) * 0.5 + 0.5;
              const tint = clamp01(n1.atR(wx * 0.9, wy * 0.9) * 0.45 + drift * 0.35) * (1 - calm * 1.6) * (1 - 0.7 * lee);
              const sr = C.snow[0] + (C.snowShade[0] - C.snow[0]) * tint;
              const sg = C.snow[1] + (C.snowShade[1] - C.snow[1]) * tint;
              const sb = C.snow[2] + (C.snowShade[2] - C.snow[2]) * tint;
              const a = k * (0.55 + 0.45 * clamp01(snow * 2)); // early snow is a thin dusting
              c[0] += (sr - c[0]) * a; c[1] += (sg - c[1]) * a; c[2] += (sb - c[2]) * a;
              // Hard wind ridges (sastrugi) on open snow.
              if (windy > 0 && Math.sin(wy * 17 + n1.atR(wx * 0.35, wy * 0.35) * 9) > 0.9) mixInto(c, [172, 186, 210], windy * a * 0.5);
              if (k > 0.9 && (hashXY(gx, gy, 17) & 8191) < 3) { c[0] = 255; c[1] = 255; c[2] = 255; }
              // The drift's smooth back catches the light; its steep face against the rock is in shade.
              if (lee > 0) mixInto(c, lee > 0.82 ? C.snowShade : C.driftLit, a * (lee > 0.82 ? (lee - 0.82) * 3 : lee * 0.5));
            }
            // Dead sedge pokes up through the snow on damp ground.
            if (soggy > 0 && tuft > 0.24) mixInto(c, C.sedgeDead, Math.min(1, (tuft - 0.24) * 6) * soggy * 0.7);
          }
          if (bank > 0) mixInto(c, [128, 146, 170], bank * 0.35);
          // #90 Banks, ledges and knolls: a darker face where the ground steps down towards you, a
          // bright lip along its top, shaded east edges and lit west ones, a crest line where it falls away.
          if (inMap && this.f.heights[lty * w + ltx]) {
            const b = bankAt(this.f, wx, wy, ltx, lty, (mid - 0.5) * 1.6);
            if (b.face > 0) {
              const k = b.face * (snow > 0.3 ? 0.3 : 0.34);
              c[0] *= 1 - k; c[1] *= 1 - k * 0.94; c[2] *= 1 - k * 0.8; // cool shade
              const grain = (fine - 0.5) * 18 * b.face; c[0] += grain; c[1] += grain; c[2] += grain;
            } else if (b.lip > 0) { const k = b.lip * (snow > 0.3 ? 16 : 22); c[0] += k; c[1] += k; c[2] += k * 0.9; }
            if (b.rim) { const k = b.rim * 16; c[0] += k; c[1] += k; c[2] += k; }
            if (b.crest > 0) mixInto(c, snow > 0.3 ? [196, 208, 228] : [70, 66, 52], b.crest * 0.3);
          }
        }
        out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
      }
    }
    return out;
  }
}

/** One flat colour per tile: the blurry stand-in shown under a chunk until it's painted. */
export function underlay(tiles: Uint8Array, w: number, h: number, look: GroundLook): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const c: RGB = [0, 0, 0];
  for (let i = 0; i < w * h; i++) {
    const t = tiles[i];
    const base = t === DEEP ? C.deep : t === WATER || t === CREEK ? C.shallow : t === SAND ? C.sand : t === MEADOW ? C.grassA
      : t === FOREST ? C.forestA : t === ROCK ? C.rock : C.bogA;
    c[0] = base[0]; c[1] = base[1]; c[2] = base[2];
    if (isWater(t)) {
      if (look.ice === 'thin') mixInto(c, t === DEEP ? C.iceBlack : C.iceMilky, t === DEEP ? 0.68 : 0.72);
      else if (look.ice === 'solid') { mixInto(c, C.iceSolid, 0.88); mixInto(c, C.snow, look.snow * 0.4); }
    } else {
      if (look.autumn > 0 && (t === MEADOW || t === FOREST)) mixInto(c, C.grassAutumn, look.autumn * 0.25);
      if (look.dormant > 0 && t === MEADOW) mixInto(c, C.grassDead, look.dormant * 0.55);
      if (look.snow > 0) mixInto(c, C.snow, clamp01(look.snow * 1.1) * 0.85);
    }
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
  }
  return out;
}
