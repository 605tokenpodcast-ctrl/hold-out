/** Prints in the snow and mud: your own trail (kept on this device, filled in by the weather) and the sign animals leave. The rules are the 2D game's (trail.ts, critter-spots.ts). */
import type { Game } from '../../src/sim/game';
import { FOG_CHUNK } from '../../src/sim/state';
import { hash2 } from '../../src/sim/rng';
import { snowCover } from '../../src/sim/climate';
import { wadedAt } from '../../src/game/far-look';
import { FillClock, PRINT_ALPHA, loadTrail, printAlpha, saveTrail, TRAIL_CAP, type TrailPoint } from '../../src/game/trail';
import { trackKind } from '../../src/sim/wildlife';
import { runsWorn } from '../../src/sim/trapline';
import { SWEPT, packed } from '../../src/sim/winter';
import { isWater } from '../../src/sim/world';
import { birdSign, birdSignChunk, hareChunk, hareRun, raiderTrail, raidTrail, scatSpot, trackTrail, type Print } from '../../src/game/critter-spots';
import { DRAG, Drag, type Scuff } from './drag';
import type { Marks, PrintKind } from './fx';
import { CUTS, type Bed, type Groove, type Grooves } from './grooves';
import { S, clamp, rand } from './kit';
import { gutsAt, gutsKind } from './guts';
import { shelf } from './shelf';
import { furrowAt, furrows, type Sunk } from './wading';

/** The shared helpers work in the 2D game's world pixels, 16 to a tile. */
export const PX = 16;
/** Worn ground: trips onto a tile before it shows, trips more to wear it bare, minutes it keeps after you stop, minutes it takes to grow back, tiles kept. */
const WEAR_START = 3, WEAR_FULL = 10, WEAR_KEEP = 2 * 1440, WEAR_FADE = 4 * 1440, WEAR_CAP = 900;
const SEEN = 17 * PX;
/** The most of your own prints drawn at once, the newest: the rest of the room is the animals'. */
const OWN = 900;
/** Your toboggan's track: metres between the points kept of it, how many, and how far down it goes in snow you've packed and in snow you haven't (metres). */
const SLED = { step: 0.4, cap: 700, packed: 0.022, loose: 0.07 };
/** `dirty`, when all that's new is a bit of that track: it's still under the toboggan, and can go in with your next step. */
const CAN_WAIT = 0.5;
/** And of the pieces of the groove a load of meat leaves (#255). */
const DRAWN = 300;
/** How far each goes down through loose snow, as a share of all there is; and the most a small one ever does (metres). */
const SINKS: Partial<Record<PrintKind, number>> = { boot: 0.75, snowshoe: 0.24, hoof: 0.95, bear: 0.7, paw: 0.5, hare: 0.34, lope: 0.3, bird: 0.1, drag: 0.35 };
/** An animal that has just put a foot down: what it leaves, how long that is (metres), and how much of its weight comes on it beside others that leave the like. */
const FEET: Partial<Record<string, { kind: PrintKind; len: number; k: number }>> = { moose: { kind: 'hoof', len: 0.165, k: 1.05 }, deer: { kind: 'hoof', len: 0.085, k: 0.8 }, bear: { kind: 'bear', len: 0.3, k: 1 }, wolf: { kind: 'paw', len: 0.13, k: 1 }, fox: { kind: 'paw', len: 0.065, k: 0.6 }, otter: { kind: 'paw', len: 0.07, k: 0.7 }, hare: { kind: 'paw', len: 0.055, k: 0.35 } };
/** The most of those kept, of the places where you've stood, and of those where you've knelt. */
const FELL = 420, STOOD = 90, KNELT = 16;
/** Half as wide as you stand, heel to heel, and how near another print of yours has to be for a foot to be in it (metres). */
const STANCE = 0.1, SAME = 0.17;
/** Whether a print is a left foot's: it fell to the left of the one before. */
const isLeft = (was: { x: number; y: number } | undefined, p: { x: number; y: number }, ang: number) => !!was && (p.y - was.y) * Math.cos(ang) < (p.x - was.x) * Math.sin(ang);

/**
 * Prints laid one over the other, the newest asked about first: how plain each still is, 1 where nothing newer lies on it. A foot set down on an old print makes that one
 * over; drawn in full one on the other they'd go darker and darker, and turning about in one place on snowshoes you stood on a bright blue flower.
 */
export class Over {
  private at = new Map<number, { x: number; z: number; ang: number; len: number }[]>();
  /** At (x, z) metres, pointing `ang`, `len` metres long. */
  plain(x: number, z: number, ang: number, len: number): number {
    const cx = Math.floor(x), cz = Math.floor(z), c = Math.cos(ang), s = Math.sin(ang); let n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of this.at.get((cz + j) * 65536 + cx + i) ?? []) {
      const dx = q.x - x, dz = q.z - z, L = (len + q.len) / 2, along = (dx * c + dz * s) / (L * 0.8), across = (dz * c - dx * s) / (L * (0.27 + 0.45 * Math.abs(Math.sin(q.ang - ang)))); if (along * along + across * across < 1) n++;
    }
    const k = cz * 65536 + cx, had = this.at.get(k), p = { x, z, ang, len }; if (had) had.push(p); else this.at.set(k, [p]);
    return 0.4 ** n;
  }
}

/** Where a foot has been set down (tiles), how long its print is and how deep it went (metres), and when (the game's minute). */
interface Foot { x: number; y: number; ang: number; len: number; into: number; left: boolean; minute: number }
/** How much of its depth a print has kept, by how much of it the weather has left: it fills from the bottom. */
const fills = (left: number) => clamp(left) ** 0.8;

/** Your camp: the nearest shelter or fire to you, within 40 tiles. */
export function campBy(g: Game): { x: number; y: number } | null {
  const s = g.s;
  let best = null, bd = 40;
  for (const st of s.structures) {
    if (!st.built || !['leanto', 'debris', 'aframe', 'quinzhee', 'cabin', 'campfire'].includes(st.type)) continue;
    const d = Math.hypot(st.x - s.x, st.y - s.y) + (st.type === 'campfire' ? 2 : 0);
    if (d < bd) { bd = d; best = st; }
  }
  return best;
}


/** Where you stood to dress one: your prints round the heap, by twos, toes to the work. */
export function workedAt(g: Game, t: { x: number; y: number }): Print[] {
  const kind = gutsKind(g), big = kind === 'moose', h = gutsAt(t, kind), r = rand(t.x * 97 + t.y), out: Print[] = [], body = big ? 1.5 : 0.95;
  for (let i = 0; i < (big ? 15 : 11); i++) {
    const a = i * 2.4 + r() * 0.5, far = (big ? 1.05 : 0.68) + r() * 0.45, x = h.x + Math.cos(a) * far / S, y = h.y + Math.sin(a) * far / S; if (Math.hypot(x - t.x - 0.5, y - t.y - 0.5) * S < body) continue;
    const to = a + Math.PI + (r() - 0.5) * 0.7; for (const s of [-1, 1]) { const off = 0.13 + 0.05 * r(), on = (r() - 0.5) * 0.18; out.push({ x: (x + (Math.cos(to) * on - Math.sin(to) * s * off) / S) * PX, y: (y + (Math.sin(to) * on + Math.cos(to) * s * off) / S) * PX, rot: to + s * (0.1 + 0.2 * r()) + Math.PI / 2 }); }
  }
  return out;
}

/** How deep the snow is you're lifting your feet through, 0..1, by how much lies: none where you go `easy` (on snowshoes, or a path you've packed), and none on a crust that bears you. */
export const wade = (snow: number, easy: boolean, crust: boolean) => (snow > 0.3 && !easy && !crust ? Math.min(1, (snow - 0.3) * 1.4) : 0);

export class Tracks {
  private pts: TrailPoint[] = [];
  private clock: FillClock;
  private unsaved = 0;
  private key = '';
  private dirty = 0;
  /** `dark`/`mud`: a mark of its own colour (scat stays dark brown on snow), not a print pressed into the ground. */
  private sign: { kind: PrintKind; len: number; prints: Print[]; dark?: number; mud?: boolean }[] = [];
  private signKey = '';
  /** What moose and hares have trodden in deep winter's snow, near you (far3d.ts), and that it has changed. */
  private trod: { kind: PrintKind; len: number; prints: Print[] }[] = [];
  tread(trod: Tracks['trod']) { this.trod = trod; this.dirty = 1; }
  /** The snow they're in has shifted: they're laid again. */
  shifted() { this.dirty = 1; }

  /** When each step was made (seconds of play), of those made since you sat down to it, and how far along your trail each is (metres). */
  private born = new WeakMap<TrailPoint, number>(); private far = new WeakMap<TrailPoint, number>(); private now = 0;
  /** Where your toboggan has gone: metres over the map, how far along its track, and the game's minute. */
  private sled: { x: number; z: number; far: number; minute: number }[] = [];

  /** The trail your meat leaves on its way home from a kill (#255). */
  readonly drag: Drag;

  /** `grooves`: draws what you've ploughed through deep snow, and your toboggan's track. */
  constructor(private g: Game, private marks: Marks, private run: string, private tree: (x: number, y: number) => boolean, private grooves?: Grooves) {
    this.clock = new FillClock(g.s.seed, g.sky); this.drag = new Drag(g, run);
    let pts: TrailPoint[] = [];
    if (run) try { pts = loadTrail(shelf, run); } catch { /* storage blocked */ }
    this.pts = pts.some((p) => p.minute > g.s.minute) ? [] : pts;
    if (run) try {
      const got = JSON.parse(shelf.getItem(`wear.${run}`) ?? '[]') as [number, number, number][];
      if (!got.some((e) => e[2] > g.s.minute)) for (const [i, n, last] of got) this.wear.set(i, { n, last });
      const slid = JSON.parse(shelf.getItem(`sled.${run}`) ?? '[]') as number[][];
      if (!slid.some((e) => e[3] > g.s.minute)) { this.sled = slid.map(([x, z, far, minute]) => ({ x, z, far, minute })); for (const p of this.sled) this.smooth(p); }
    } catch { /* storage blocked or spoilt */ }
    this.pts.forEach((p, i) => this.walked(p, this.pts[i - 1]));
  }
  private walked(p: TrailPoint, was: TrailPoint | undefined) { this.far.set(p, was ? this.far.get(was)! + Math.min(9, Math.hypot(p.x - was.x, p.y - was.y) / PX * S) : 0); }
  /** Your toboggan's middle has come to a place (metres), drawn along. */
  slid(x: number, z: number) {
    const L = this.sled, was = L[L.length - 1], d = was ? Math.hypot(x - was.x, z - was.z) : Infinity; if (d < SLED.step) return;
    L.push({ x, z, far: was ? was.far + Math.min(d, 9) : 0, minute: this.g.s.minute }); if (L.length > SLED.cap) L.shift();
    this.smooth(L[L.length - 1]); this.dirty ||= CAN_WAIT;
  }
  /** When your toboggan last went over each quarter metre of the map or so. */
  private over = new Map<number, number>();
  private cell(x: number, z: number) { return Math.floor(z * 4) * 65536 + Math.floor(x * 4); }
  private smooth(p: { x: number; z: number; minute: number }) {
    if (this.over.size > SLED.cap * 40) { this.over.clear(); for (const q of this.sled) this.smooth(q); }
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) this.over.set(this.cell(p.x + i * 0.2, p.z + j * 0.2), p.minute);
  }

  // ---------- #141: ground worn by your own feet ----------
  /** Tiles you've walked onto, how often, and when last (game minutes). Kept on this device, like the trail. */
  private wear = new Map<number, { n: number; last: number }>();
  /** Goes up when any worn tile looks different, so the ground is painted again only then. */
  wearRev = 0;
  /** You stepped on to a tile. */
  stepOn(x: number, y: number) {
    const g = this.g, i = g.idx(x, y), w = this.wear.get(i) ?? { n: 0, last: g.s.minute }, was = this.worn(w, g.s.minute);
    w.n = Math.min(WEAR_START + WEAR_FULL + 2, w.n * this.fresh(w, g.s.minute) + 1); w.last = g.s.minute;
    this.wear.set(i, w);
    if (Math.round(was * 4) !== Math.round(this.worn(w, g.s.minute) * 4)) this.wearRev++;
    if (this.wear.size > WEAR_CAP) {
      const old = [...this.wear.entries()].sort((a, b) => a[1].last - b[1].last).slice(0, this.wear.size - WEAR_CAP);
      for (const [k] of old) this.wear.delete(k);
    }
  }
  /** How worn a tile looks now, 0..1: it takes a good few trips to show, and grows back over days of not being walked. */
  private worn(w: { n: number; last: number }, minute: number) { return Math.min(1, Math.max(0, (w.n - WEAR_START) / WEAR_FULL)) * this.fresh(w, minute); }
  private fresh(w: { last: number }, minute: number) { return 1 - Math.min(1, Math.max(0, (minute - w.last - WEAR_KEEP) / WEAR_FADE)); }
  /** How worn one tile looks (index into the map). */
  wornAt(i: number) { const w = this.wear.get(i); return w ? this.worn(w, this.g.s.minute) : 0; }
  /** Every worn tile, for painting the ground. */
  eachWorn(put: (x: number, y: number, v: number) => void) {
    const g = this.g, m = g.s.minute;
    for (const [i, w] of this.wear) { const v = this.worn(w, m); if (v > 0.04) put(i % g.world.w, Math.floor(i / g.world.w), v); }
  }

  /** How loaded down you were as you left a step (#293), of those made since you sat down to it. */
  private laden = new WeakMap<TrailPoint, number>();
  add(x: number, y: number, ang: number, soft: boolean, shoe = false, crust = false, load = 0) {
    this.pts.push({ x: x * PX, y: y * PX, ang, minute: this.g.s.minute, soft, ...(shoe ? { shoe } : {}), ...(crust ? { crust } : {}) });
    const p = this.pts[this.pts.length - 1]; this.walked(p, this.pts[this.pts.length - 2]); this.born.set(p, this.now); if (load > 0.05) this.laden.set(p, Math.min(1.1, load));
    if (this.pts.length > TRAIL_CAP + 400) this.pts.splice(0, this.pts.length - TRAIL_CAP);
    this.dirty = 1;
    if (++this.unsaved >= 60) this.save();
  }
  /** How plain a piece of the groove still is: it fills as a footprint does. */
  private plain = (p: Scuff) => printAlpha(this.clock, { ...p, soft: false }, this.g.s.minute);
  save() {
    this.unsaved = 0; this.drag.keep((p) => this.plain(p) > 0.03); this.drag.save();
    if (!this.run) return;
    try { saveTrail(shelf, this.run, this.pts); } catch { /* storage full or blocked */ }
    try { shelf.setItem(`wear.${this.run}`, JSON.stringify([...this.wear].map(([i, w]) => [i, Math.round(w.n * 10) / 10, w.last]))); } catch { /* storage full or blocked */ }
    try {
      if (!this.sled.length) shelf.removeItem(`sled.${this.run}`); // or one from another go at this place would be back after a reload
      else shelf.setItem(`sled.${this.run}`, JSON.stringify(this.sled.map((p) => [...[p.x, p.z, p.far].map((v) => Math.round(v * 100) / 100), p.minute])));
    } catch { /* storage full or blocked */ }
  }

  /** How deep the loose snow is at a place in tiles (metres), where it's drawn pushed down (pressed.ts); null where it isn't. */
  loose: ((x: number, y: number) => number) | null = null;
  /** How deep each of your prints went (metres), as the snow was then. */
  private went = new WeakMap<TrailPoint, number>();
  /** Where animals have put their feet since you sat down to it, and where you've stood. */
  private fell: (Foot & { kind: PrintKind })[] = []; private stood: Foot[] = [];
  /** How far down you stand there (metres). */
  under(x: number, y: number, shoe: boolean) { return this.loose ? this.loose(x, y) * SINKS[shoe ? 'snowshoe' : 'boot']! : 0; }
  /** An animal's foot has come down at a place (tiles) as it goes the way `ang`. How far in it goes (metres). */
  trodBy(beast: string, x: number, y: number, ang: number) {
    const F = FEET[beast], into = this.beastIn(beast, x, y); if (!F || into < 0.004) return;
    this.fell.push({ kind: F.kind, x, y, ang, len: F.len, into, left: false, minute: this.g.s.minute }); if (this.fell.length > FELL) this.fell.splice(0, 40); this.dirty ||= CAN_WAIT / 2;
  }
  beastIn(beast: string, x: number, y: number) { const F = FEET[beast]; return F && this.loose ? this.loose(x, y) * SINKS[F.kind]! * F.k : 0; }
  /** You stand at a place (tiles), facing the way `ang`: each foot that isn't in a print already makes one, so deep (metres). */
  stand(x: number, y: number, ang: number, into: number, shoe: boolean) {
    if (!this.loose || into < 0.01) return;
    for (const side of [-1, 1]) {
      const wide = side * (shoe ? 0.15 : STANCE) / S, X = x - Math.sin(ang) * wide, Y = y + Math.cos(ang) * wide, by = (px: number, py: number) => Math.hypot(px - X, py - Y) * S < SAME; let had = this.stood.some((p) => by(p.x, p.y));
      for (let i = this.pts.length - 1; !had && i >= Math.max(0, this.pts.length - 30); i--) had = by(this.pts[i].x / PX, this.pts[i].y / PX);
      if (had) continue;
      this.stood.push({ x: X, y: Y, ang, len: shoe ? 0.84 : 0.36, into, left: side < 0, minute: this.g.s.minute }); if (this.stood.length > STOOD) this.stood.shift(); this.dirty = 1;
    }
  }

  /** Where you've knelt: a trough for each shin that lay in the snow, no deeper than that gives. */
  private knelt: { at: Bed[]; minute: number }[] = [];
  /** A shin lies there, from the knee to the toes, so far down at each place (metres). */
  kneel(shin: { x: number; z: number; deep: number }[]) {
    if (!this.loose) return; const loose = this.loose(shin[1].x / S, shin[1].z / S) * 0.9, at = shin.map((p) => ({ ...p, deep: clamp(p.deep, 0, loose), born: this.now })), by = (a: Bed, b: Bed) => Math.hypot(a.x - b.x, a.z - b.z) < 0.09; if (Math.max(...at.map((p) => p.deep)) < 0.015) return;
    const had = this.knelt.find((k) => by(k.at[1], at[1]) && by(k.at[3], at[3]));
    if (had) { if (at.every((p, i) => p.deep < had.at[i].deep + 0.008)) return; at.forEach((p, i) => { const q = had.at[i]; q.deep = Math.max(q.deep, p.deep); }); this.dirty ||= CAN_WAIT / 2; return; }
    this.knelt.push({ at, minute: this.g.s.minute }); if (this.knelt.length > KNELT) this.knelt.shift(); this.dirty = 1;
  }
  private *knees(): Iterable<Groove> {
    for (const k of this.knelt) { const left = printAlpha(this.clock, { x: 0, y: 0, ang: 0, minute: k.minute, soft: false }, this.g.s.minute) / PRINT_ALPHA.snow; if (left > 0.05) yield { ...CUTS.knee, at: k.at.map((p) => ({ ...p, deep: p.deep * fills(left), left })) }; }
  }

  /** Seconds of play since you sat down to it. */
  get played() { return this.now; }
  private t = 0;
  update(dt: number) {
    const s = this.g.s;
    this.t += dt; this.now += dt; this.grooves?.tick(this.now); if (this.drag.step()) this.dirty = 1;
    const key = `${Math.round(s.x / 3)},${Math.round(s.y / 3)},${Math.floor(s.minute / 10)}`;
    if (key === this.key && !this.dirty) return;
    if (key === this.key && this.t < (this.dirty >= 1 ? 0.12 : this.dirty >= CAN_WAIT ? 0.6 : 0.2)) return;
    this.t = 0; this.key = key; this.dirty = 0;
    this.findSign();
    const M = this.marks, snow = snowCover(this.g.season) > 0.25, px = s.x * PX, py = s.y * PX, near = (p: { x: number; y: number }) => Math.abs(p.x - px) < SEEN && Math.abs(p.y - py) < SEEN;
    M.clear(); const g = this.g, hard = (x: number, y: number) => g.inBounds(Math.floor(x), Math.floor(y)) && isWater(g.tileAt(Math.floor(x), Math.floor(y))); // the wind packs what lies on the ice: a step hardly marks it
    const slid = this.slide(), steps: Sunk[] = [];
    for (let L = this.drag.list, i = L.length - 1, n = 0; i >= 0 && n < DRAWN; i--) {
      const p = L[i], a = Math.abs(p.x - s.x) < SEEN / PX && Math.abs(p.y - s.y) < SEEN / PX ? this.plain(p) : 0;
      if (a > 0.03) { M.add('drag', p.x, p.y, p.ang, p.big ? DRAG.moose : DRAG.deer, a, true, i % 2 === 1, this.loose ? Math.min(0.1, 0.02 + this.loose(p.x, p.y) * SINKS.drag!) * fills(a / PRINT_ALPHA.snow) : 0, 1 - a / PRINT_ALPHA.snow); n++; }
    }
    const over = new Over(); let at = this.stood.length - 1; const stood = (since: number) => { // (where you've stood, in with your steps as they came)
      for (; at >= 0 && this.stood[at].minute >= since; at--) {
        const p = this.stood[at]; if (!snow || !near({ x: p.x * PX, y: p.y * PX })) continue; const a = printAlpha(this.clock, { ...p, soft: false }, s.minute), left = a / PRINT_ALPHA.snow;
        if (a > 0.03) M.add(p.len > 0.5 ? 'snowshoe' : 'boot', p.x, p.y, p.ang, p.len, a * (hard(p.x, p.y) ? 0.45 : 1) * over.plain(p.x * S, p.y * S, p.ang, p.len), true, p.left, p.into * fills(left), 1 - left);
      }
    };
    for (let i = this.pts.length - 1, n = 0; i >= 0 && n < OWN; i--) {
      const p = this.pts[i]; stood(p.minute);
      if (!near(p)) continue;
      const a = printAlpha(this.clock, p, s.minute), deep = wadedAt(this.g, p);
      if (a <= 0.03) continue;
      steps.push({ p, deep, left: a / PRINT_ALPHA.snow, far: this.far.get(p)!, born: this.born.get(p) ?? -9, i });
      // Wading in boots you plough a furrow, with no print to be seen in it; and the toboggan smooths over what it's drawn across.
      const under = this.laden.get(p) ?? 0; // a load treads each one deeper, and its edges break
      if (deep < 1) {
        const left = steps[steps.length - 1].left, smoothed = slid.over(p) ? 0.3 : 1, len = (p.shoe ? 0.84 : 0.36) * (1 + 0.08 * under); let into = this.went.get(p); if (into === undefined) this.went.set(p, into = p.soft ? 0 : p.crust ? 0.012 : deep ? 0.03 : this.under(p.x / PX, p.y / PX, !!p.shoe));
        M.add(p.shoe ? 'snowshoe' : 'boot', p.x / PX, p.y / PX, p.ang, len, (p.shoe ? a * 0.85 : a) * smoothed * (1 + 0.6 * under) * (hard(p.x / PX, p.y / PX) ? 0.45 : 1) * over.plain(p.x / PX * S, p.y / PX * S, p.ang, len), !p.soft, isLeft(this.pts[i - 1], p, p.ang), into && (into * smoothed * (1 + 0.15 * under) * fills(left) + (deep && furrowAt(deep, left))), 1 - left);
      }
      n++;
    }
    stood(-Infinity);
    if (snow) for (const p of this.fell) if (near({ x: p.x * PX, y: p.y * PX })) { const a = printAlpha(this.clock, { ...p, soft: false }, s.minute), left = a / PRINT_ALPHA.snow; if (a > 0.03) M.add(p.kind, p.x, p.y, p.ang, p.len, a, true, p.left, p.into * fills(left), 1 - left); }
    this.grooves?.lay([...furrows(steps, { x: s.x * S, z: s.y * S }), ...slid.track, ...(snow ? this.knees() : [])]);
    for (const q of [...this.trod, ...this.sign] as Tracks['sign']) for (let i = 0; i < q.prints.length; i++) { const p = q.prints[i], ang = p.rot - Math.PI / 2; if (near(p)) M.add(q.kind, p.x / PX, p.y / PX, ang, q.len, q.dark ?? (snow ? 0.75 : 0.45), snow && !q.mud, isLeft(q.prints[i - 1], p, ang), snow && !q.mud && this.loose ? this.loose(p.x / PX, p.y / PX) * (SINKS[q.kind] ?? 0) * 0.85 : 0, 0.25); }
    M.done();
  }

  /** Your toboggan's track near you, and which prints it has gone over since. */
  private slide() {
    const g = this.g, s = g.s, R = SEEN / PX * S, crust = g.crust(), track: Groove[] = []; let run: Bed[] = [], tile = -1, hard = false;
    const end = () => { if (run.length > 1) { run[0].deep = run[run.length - 1].deep = 0.002; track.push({ ...CUTS.sled, at: run }); } run = []; };
    if (snowCover(g.season) > 0.25) for (const p of this.sled) {
      if (Math.abs(p.x - s.x * S) > R || Math.abs(p.z - s.y * S) > R) { end(); continue; }
      const left = clamp(1 - this.clock.fill(p.minute, s.minute, false)), was = run[run.length - 1];
      if (left <= 0.02) { end(); continue; }
      if (was && Math.hypot(was.x - p.x, was.z - p.z) > 1.6) end();
      const x = Math.floor(p.x / S), y = Math.floor(p.z / S), at = g.idx(x, y); if (at !== tile) { tile = at; hard = crust || !g.inBounds(x, y) || SWEPT.has(g.tileAt(x, y)) || packed(g, x, y); }
      run.push({ x: p.x, z: p.z, deep: (hard ? SLED.packed : SLED.loose) * (0.4 + 0.6 * left), left: clamp(left * 1.5), far: p.far });
    }
    end();
    return { track, over: (p: TrailPoint) => (this.over.get(this.cell(p.x / PX * S, p.y / PX * S)) ?? -1) >= p.minute };
  }

  /** Fresh tracks in the chunks round you, a bear's or wolves' prints after a raid, a raider's round what it found. */
  private findSign() {
    const g = this.g, s = g.s, day = g.day, cx0 = Math.floor(s.x / FOG_CHUNK), cy0 = Math.floor(s.y / FOG_CHUNK), snow = snowCover(g.season) > 0.25, raid = this.raid(), rd = s.raider;
    const key = `${cx0},${cy0},${day},${raid?.minute ?? ''},${snow},${rd ? `${rd.kind}${rd.foundDay}${rd.x},${rd.y}` : ''},${s.guts ? `${s.guts.x},${s.guts.y}` : ''}`;
    if (key === this.signKey) return;
    this.signKey = key; this.sign = [];
    const R = 4, cw = Math.ceil(g.world.w / FOG_CHUNK), ch = Math.ceil(g.world.h / FOG_CHUNK), pair = Math.floor(day / 2);
    for (let cy = Math.max(0, cy0 - R); cy <= Math.min(ch - 1, cy0 + R); cy++) for (let cx = Math.max(0, cx0 - R); cx <= Math.min(cw - 1, cx0 + R); cx++) {
      const chunk = cy * cw + cx, x = cx * FOG_CHUNK, y = cy * FOG_CHUNK;
      if (g.tracksIn(chunk)) { const k = trackKind(g, chunk); this.sign.push({ kind: 'hoof', len: k === 'moose' ? 0.3 : 0.17, prints: trackTrail(g.world, x, y, FOG_CHUNK, hash2(hash2(s.seed, chunk), pair), k) }); }
      if (!snow) continue;
      if (!runsWorn(g) && hareChunk(g.world, s.seed, chunk, x, y, FOG_CHUNK)) this.sign.push({ kind: 'hare', len: 0.34, prints: hareRun(g.world, x, y, FOG_CHUNK, hash2(s.seed ^ 0x4a3e, chunk)) });
      if (g.season >= 26 && birdSignChunk(s.seed, chunk)) this.sign.push({ kind: 'bird', len: 0.13, prints: birdSign(g.world, x, y, FOG_CHUNK, hash2(s.seed ^ 0xb12d, chunk), (a, b) => !this.tree(a, b)).filter((p) => !p.roost) });
    }
    if (s.guts && snow) this.sign.push({ kind: 'boot', len: 0.36, prints: workedAt(g, s.guts) });
    if (raid) this.sign.push({ kind: raid.wolves ? 'paw' : 'bear', len: raid.wolves ? 0.17 : 0.34, prints: raidTrail(g.world, raid.x, raid.y, raid.minute) });
    if (rd) {
      const salt = hash2(s.seed ^ 0x7a1d, rd.foundDay * 4096 + rd.x * 64 + rd.y);
      this.sign.push({ kind: rd.kind === 'marten' ? 'lope' : 'paw', len: rd.kind === 'marten' ? 0.1 : 0.17, prints: raiderTrail(g.world, rd.x, rd.y, salt, rd.kind, day - rd.foundDay + 1) });
      // #143: and its scat a step or two from what it found, on the same spot as in the 2D game.
      const sc = scatSpot(g.world, rd.x, rd.y, salt);
      if (sc) this.sign.push({ kind: 'scat', len: rd.kind === 'marten' ? 0.13 : 0.2, prints: [{ ...sc, rot: (salt % 628) / 100 }], dark: 0.95, mud: true });
    }
  }
  /** A raid by a bear (or, in a wild challenge, wolves) in the last day, and the camp it raided (your nearest shelter or fire). */
  private raid(): { x: number; y: number; minute: number; wolves: boolean } | null {
    const s = this.g.s;
    let minute = -1, wolves = false;
    for (let i = s.log.length - 1; i >= 0 && s.minute - s.log[i].minute <= 1440; i--) {
      wolves = /^Wolves came right into camp/.test(s.log[i].text);
      if (wolves || /^A bear (raided your camp|came through camp)/.test(s.log[i].text)) { minute = s.log[i].minute; break; }
    }
    if (minute < 0) return null;
    const camp = campBy(this.g);
    return camp && { x: camp.x, y: camp.y, minute, wolves };
  }
}
