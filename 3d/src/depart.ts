/**
 * Room for the floatplane that set you down to take off again, and for the medics' plane and helicopter to come in to you: clear of
 * you, the bank and the trees, for the plane is eleven metres across and eight long here, and the helicopter's blades near ten. The
 * 2D game's own ways (../../src/game/pickup.ts) are for its little ones: its take-off starts a step from your boots, where this one
 * stood in the trees with its tail through you. Looks only.
 */
import { Tile } from '../../src/sim/world';
import { meetAt, type Ground, type P, type Pickup, type RidePose } from '../../src/game/pickup';
import { clamp, ease } from './kit';

/** The ground, and whether something on a tile stands as high as a wing: a tree, a shelter. */
export interface Site extends Ground { tall(x: number, y: number): boolean }
/** `dir`: the way it sets off (radians, as a `heading`); `turn`: how hard it banks round once it's up (radians a second, right is more); `up`: metres up already, where there's no room to take off and it goes by in front of you instead. */
export interface Depart { start: P; dir: number; turn: number; up: number }
/** Metres: how high its floats must be to clear the trees, half its wings and a bit, and how far its tail and floats reach. */
const TREES = 11, WING = 6.6, LENGTH = 3.6, OVER = 14;
/** Seconds: when its floats leave the water, and when it's a speck. */
const LIFT = 1.9, GONE = 24;
const MOST = 2.3;
/** Metres gone after t seconds: it gathers speed from a walk to 24 m/s. */
const gone = (t: number) => { const a = 2.9, v = 3, full = (24 - v) / a, k = Math.min(t, full); return v * k + a * k * k / 2 + Math.max(0, t - full) * 24; };
/** How high it is (metres). */
const upAt = (f: Depart, t: number) => { const s = Math.max(0, t - LIFT); return f.up ? f.up + t : (s < 2.5 ? 1.3 * s * s : 8.125 + 6.5 * (s - 2.5)); };
const turned = (f: Depart, t: number) => Math.sign(f.turn) * Math.min(MOST, Math.abs(f.turn) * Math.max(0, t - LIFT - 0.5) * ease(0, 1.5, t - LIFT - 0.5));
/** Where it is at each tenth of a second. */
const ways = new WeakMap<Depart, P[]>();
function wayOf(f: Depart): P[] {
  let w = ways.get(f); if (w) return w;
  w = [{ ...f.start }]; let { x, y } = f.start;
  for (let i = 0; i < GONE * 10; i++) { const h = f.dir + turned(f, i / 10 + 0.05), d = f.up ? 1.2 : (gone((i + 1) / 10) - gone(i / 10)) / 2; x += Math.cos(h) * d; y += Math.sin(h) * d; w.push({ x, y }); }
  ways.set(f, w); return w;
}
/** Where it is t seconds after it sets off, `alt` in metres here; null once it's out of sight. */
export function departAt(f: Depart, t: number): (RidePose & { bank: number }) | null {
  if (t >= GONE) return null;
  const w = wayOf(f), k = clamp(t * 10, 0, w.length - 1), i = Math.min(w.length - 2, Math.floor(k)), q = k - i, rate = (turned(f, t + 0.1) - turned(f, Math.max(0, t - 0.1))) / 0.2;
  return { x: w[i].x + (w[i + 1].x - w[i].x) * q, y: w[i].y + (w[i + 1].y - w[i].y) * q, alt: upAt(f, t), heading: f.dir + turned(f, t), bank: clamp(rate, -0.55, 0.55) };
}
const REACH = 16, WIDE = 46, FAR = 9;
/** A take-off worse than this (wings in the trees, mostly) isn't worth seeing. */
const WORST = 7;
/** The ways it can go from where it starts, as far as it's lower than the trees. */
let ALL: { dir: number; turn: number; way: { x: number; y: number; h: number }[] }[] | null = null;
function courses() {
  if (ALL) return ALL; ALL = [];
  for (let k = 0; k < 16; k++) for (const turn of [-0.5, -0.25, 0, 0.25, 0.5]) {
    const f: Depart = { start: { x: 0, y: 0 }, dir: k / 16 * Math.PI * 2, turn, up: 0 }, way = [];
    for (let t = 0; t < 7 && upAt(f, t) <= TREES; t += 0.3) { const p = departAt(f, t)!; way.push({ x: p.x, y: p.y, h: p.alt }); }
    ALL.push({ dir: f.dir, turn, way });
  }
  return ALL;
}
/** How far each place within WIDE tiles of you is from the nearest thing as high as a wing (to 4 tiles, else FAR), and from the nearest that isn't lake (to 2). */
function roomBy(g: Site, you: P) {
  const ox = Math.floor(you.x) - WIDE, oy = Math.floor(you.y) - WIDE, n = WIDE * 2 + 1, tree = new Float32Array(n * n).fill(FAR), land = new Float32Array(n * n).fill(FAR);
  const stamp = (to: Float32Array, i: number, j: number, r: number) => { for (let b = Math.max(0, j - r); b <= Math.min(n - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(n - 1, i + r); a++) { const d = Math.hypot(a - i, b - j), k = b * n + a; if (d < to[k]) to[k] = d; } };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ox + i, y = oy + j, out = x < 0 || y < 0 || x >= g.w || y >= g.h, wet = !out && (g.tile(x, y) === Tile.Water || g.tile(x, y) === Tile.Deep);
    if (!wet) stamp(land, i, j, 2); if (out || g.tall(x, y)) stamp(tree, i, j, 4);
  }
  const at = (m: Float32Array, p: P) => { const i = Math.floor(p.x) - ox, j = Math.floor(p.y) - oy; return i < 0 || j < 0 || i >= n || j >= n ? 0 : m[j * n + i]; };
  return { tree: (p: P) => at(tree, p), land: (p: P) => at(land, p) };
}
/**
 * The best water near you to take off from, and the best way to go: nothing in the way of its wings till it's over the trees, as near
 * to you and as much in front of you (`look`: the way you're looking) as that allows. By water too small for that it has taken off already, and goes by in front of you, over the trees.
 */
export function departure(g: Site, you: P, look: P): Depart {
  const { tree, land } = roomBy(g, you);
  const facing = Math.atan2(look.y, look.x), from: { s: P; here: number }[] = [];
  for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) {
    const s = { x: Math.floor(you.x) + i + 0.5, y: Math.floor(you.y) + j + 0.5 }, d = Math.hypot(s.x - you.x, s.y - you.y); if (d < 4.6 || d > REACH) continue;
    const off = Math.abs(((Math.atan2(s.y - you.y, s.x - you.x) - facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (land(s) * 2 <= LENGTH || tree(s) * 2 <= WING) continue;
    from.push({ s, here: Math.abs(d - 7) * 0.25 + Math.max(0, off - 0.35) * 2.5 });
  }
  from.sort((a, b) => a.here - b.here);
  let best: Depart | null = null, least = WORST;
  for (const { s, here } of from) {
    if (here >= least) break;
    for (const c of courses()) {
      let bad = here + (c.turn ? 0 : 0.6);
      for (const p of c.way) {
        if (bad >= least) break;
        const q = { x: s.x + p.x, y: s.y + p.y };
        bad += Math.max(0, WING / 2 - tree(q)) * 2; if (p.h < 0.5) bad += Math.max(0, LENGTH / 2 - land(q)) * 6;
        bad += Math.max(0, 3.6 - Math.hypot(q.x - you.x, q.y - you.y)) * 3; // not through you
      }
      if (bad < least) { least = bad; best = { start: s, dir: c.dir, turn: c.turn, up: 0 }; }
    }
  }
  return best ?? { start: { x: you.x + look.x * 18 + look.y * 12, y: you.y + look.y * 18 - look.x * 12 }, dir: facing + 1, turn: 0.03, up: OVER };
}

/** The medics' plane: tiles it rolls after it's down, tiles over the ground it comes down from `HIGH` metres in, and how near it stops to you at best. */
const ROLL = 7, GLIDE = 26, HIGH = 19, BY = 5;
/** Metres from the middle of the helicopter to where its blades end, and a bit. */
const BLADES = 5.6;
/** How bad a place to land may be, for want of room, before the next craft is sent for. */
const TIGHT = 4;
/**
 * The same ride to you (../../src/game/pickup.ts) with room for one of its real size: the plane down the ice where its wings clear
 * the shore, or the helicopter if nowhere near you would take it, and that on the nearest ground wide enough for its blades.
 * `floor`: how high the ground is (metres). `portrait`: on a screen held upright they come down above or below you, in sight.
 */
export function roomFor(g: Site, p: Pickup, floor: (x: number, y: number) => number, iced: boolean, portrait = false): Pickup {
  if (p.ride === 'boat') return p;
  const { you } = p, { tree, land } = roomBy(g, you), cx = Math.floor(you.x), cy = Math.floor(you.y), aside = (s: P) => portrait ? Math.max(0, Math.abs(s.x - you.x) - 2.5) : 0;
  let best: Pickup | null = null, least = p.ride === 'plane' ? TIGHT : 0;
  if (p.ride === 'plane') for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
    const s = { x: cx + i + 0.5, y: cy + j + 0.5 }, d = Math.hypot(s.x - you.x, s.y - you.y), here = Math.abs(d - BY) * 0.6 + aside(s) * 0.5;
    if (d < 4.2 || d > 9 || here >= least || land(s) < 1.5) continue;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); let bad = here;
      for (let t = 0; t <= ROLL + GLIDE && bad < least; t += 0.8) {
        const h = Math.max(0, t - ROLL) / GLIDE * HIGH; if (h > TREES) break;
        const at = { x: s.x - c * t, y: s.y - q * t }; bad += Math.max(0, WING / 2 - tree(at)) * 2 + Math.max(0, 3.6 - Math.hypot(at.x - you.x, at.y - you.y)) * 3; if (h < 0.5) bad += Math.max(0, 1.5 - land(at)) * 6;
      }
      if (bad < least) { least = bad; const touch = { x: s.x - c * ROLL, y: s.y - q * ROLL }; best = { ...p, from: { x: touch.x - c * GLIDE, y: touch.y - q * GLIDE }, touch, stop: s, meet: meetAt(you, s) }; }
    }
  }
  if (best) return best;
  least = Infinity;
  for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) {
    const s = { x: cx + i + 0.5, y: cy + j + 0.5 }, d = Math.hypot(s.x - you.x, s.y - you.y); if (d < 3.6 || d > 10 || s.x < 1 || s.y < 1 || s.x > g.w - 1 || s.y > g.h - 1) continue;
    let bad = Math.abs(d - 4.8) * 0.6 + aside(s) + Math.max(0, BLADES / 2 - tree(s)) * 12, lo = Infinity, hi = -Infinity; if (bad >= least) continue;
    for (const [a, b] of [[0, 0], [-0.6, -0.8], [0.6, -0.8], [-0.6, 0.8], [0.6, 0.8]]) { const t = g.tile(Math.floor(s.x + a), Math.floor(s.y + b)), h = floor(s.x + a, s.y + b); if (t === Tile.Creek || !iced && (t === Tile.Water || t === Tile.Deep)) bad += 20; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    bad += Math.max(0, hi - lo - 0.1) * 4; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (bad < least && g.blocked(Math.floor(s.x) + a, Math.floor(s.y) + b)) bad += a || b ? 1 : 4; // a rock or a log under its skids
    if (bad < least) { least = bad; best = { ...p, ride: 'heli', from: { x: s.x + 11, y: s.y - 9 }, touch: s, stop: s, meet: meetAt(you, s) }; }
  }
  return best ?? p;
}
