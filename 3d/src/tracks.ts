/** Prints in the snow and mud: your own trail (kept on this device, filled in by the weather) and the sign animals leave. The rules are the 2D game's (trail.ts, critter-spots.ts). */
import type { Game } from '../../src/sim/game';
import { FOG_CHUNK } from '../../src/sim/state';
import { hash2 } from '../../src/sim/rng';
import { snowCover } from '../../src/sim/climate';
import { FillClock, loadTrail, printAlpha, saveTrail, TRAIL_CAP, type TrailPoint } from '../../src/game/trail';
import { birdSign, birdSignChunk, hareChunk, hareRun, raiderTrail, raidTrail, scatSpot, trackKind, trackTrail, type Print } from '../../src/game/critter-spots';
import { DRAG, Drag, type Scuff } from './drag';
import type { Marks, PrintKind } from './fx';
import { shelf } from './shelf';

/** The shared helpers work in the 2D game's world pixels, 16 to a tile. */
export const PX = 16;
/** Worn ground: trips onto a tile before it shows, trips more to wear it bare, minutes it keeps after you stop, minutes it takes to grow back, tiles kept. */
const WEAR_START = 3, WEAR_FULL = 10, WEAR_KEEP = 2 * 1440, WEAR_FADE = 4 * 1440, WEAR_CAP = 900;
const SEEN = 17 * PX;
/** The most of your own prints drawn at once, the newest: the rest of the room is the animals'. */
const OWN = 900;
/** And of the pieces of the groove a load of meat leaves (#255). */
const DRAWN = 300;
/** Whether a print is a left foot's: it fell to the left of the one before. */
const isLeft = (was: { x: number; y: number } | undefined, p: { x: number; y: number }, ang: number) => !!was && (p.y - was.y) * Math.cos(ang) < (p.x - was.x) * Math.sin(ang);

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
  /** The trail your meat leaves on its way home from a kill (#255). */
  readonly drag: Drag;

  constructor(private g: Game, private marks: Marks, private run: string, private tree: (x: number, y: number) => boolean) {
    this.clock = new FillClock(g.s.seed, g.sky); this.drag = new Drag(g, run);
    let pts: TrailPoint[] = [];
    if (run) try { pts = loadTrail(shelf, run); } catch { /* storage blocked */ }
    this.pts = pts.some((p) => p.minute > g.s.minute) ? [] : pts;
    if (run) try {
      const got = JSON.parse(shelf.getItem(`wear.${run}`) ?? '[]') as [number, number, number][];
      if (!got.some((e) => e[2] > g.s.minute)) for (const [i, n, last] of got) this.wear.set(i, { n, last });
    } catch { /* storage blocked or spoilt */ }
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

  add(x: number, y: number, ang: number, soft: boolean, shoe = false, crust = false) {
    this.pts.push({ x: x * PX, y: y * PX, ang, minute: this.g.s.minute, soft, ...(shoe ? { shoe } : {}), ...(crust ? { crust } : {}) });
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
  }

  private t = 0;
  update(dt: number) {
    const s = this.g.s;
    this.t += dt; if (this.drag.step()) this.dirty = 1;
    const key = `${Math.round(s.x / 3)},${Math.round(s.y / 3)},${Math.floor(s.minute / 10)}`;
    if (key === this.key && !this.dirty) return;
    if (key === this.key && this.t < 0.12) return;
    this.t = 0; this.key = key; this.dirty = 0;
    this.findSign();
    const M = this.marks, snow = snowCover(this.g.season) > 0.25, px = s.x * PX, py = s.y * PX, near = (p: { x: number; y: number }) => Math.abs(p.x - px) < SEEN && Math.abs(p.y - py) < SEEN;
    M.clear();
    for (let L = this.drag.list, i = L.length - 1, n = 0; i >= 0 && n < DRAWN; i--) {
      const p = L[i], a = Math.abs(p.x - s.x) < SEEN / PX && Math.abs(p.y - s.y) < SEEN / PX ? this.plain(p) : 0;
      if (a > 0.03) { M.add('drag', p.x, p.y, p.ang, p.big ? DRAG.moose : DRAG.deer, a, true, i % 2 === 1); n++; }
    }
    for (let i = this.pts.length - 1, n = 0; i >= 0 && n < OWN; i--) {
      const p = this.pts[i];
      if (!near(p)) continue;
      const a = printAlpha(this.clock, p, s.minute);
      if (a > 0.03) { M.add(p.shoe ? 'snowshoe' : 'boot', p.x / PX, p.y / PX, p.ang, p.shoe ? 0.84 : 0.36, p.shoe ? a * 0.85 : a, !p.soft, isLeft(this.pts[i - 1], p, p.ang)); n++; }
    }
    for (const q of this.sign) for (let i = 0; i < q.prints.length; i++) { const p = q.prints[i], ang = p.rot - Math.PI / 2; if (near(p)) M.add(q.kind, p.x / PX, p.y / PX, ang, q.len, q.dark ?? (snow ? 0.75 : 0.45), snow && !q.mud, isLeft(q.prints[i - 1], p, ang)); }
    M.done();
  }

  /** Fresh tracks in the chunks round you, a bear's or wolves' prints after a raid, a raider's round what it found. */
  private findSign() {
    const g = this.g, s = g.s, day = g.day, cx0 = Math.floor(s.x / FOG_CHUNK), cy0 = Math.floor(s.y / FOG_CHUNK), snow = snowCover(g.season) > 0.25, raid = this.raid(), rd = s.raider;
    const key = `${cx0},${cy0},${day},${raid?.minute ?? ''},${snow},${rd ? `${rd.kind}${rd.foundDay}${rd.x},${rd.y}` : ''}`;
    if (key === this.signKey) return;
    this.signKey = key; this.sign = [];
    const R = 4, cw = Math.ceil(g.world.w / FOG_CHUNK), ch = Math.ceil(g.world.h / FOG_CHUNK), pair = Math.floor(day / 2);
    for (let cy = Math.max(0, cy0 - R); cy <= Math.min(ch - 1, cy0 + R); cy++) for (let cx = Math.max(0, cx0 - R); cx <= Math.min(cw - 1, cx0 + R); cx++) {
      const chunk = cy * cw + cx, x = cx * FOG_CHUNK, y = cy * FOG_CHUNK;
      if (g.tracksIn(chunk)) { const k = trackKind(s.seed, chunk); this.sign.push({ kind: 'hoof', len: k === 'moose' ? 0.3 : 0.17, prints: trackTrail(g.world, x, y, FOG_CHUNK, hash2(hash2(s.seed, chunk), pair), k) }); }
      if (!snow) continue;
      if (hareChunk(g.world, s.seed, chunk, x, y, FOG_CHUNK)) this.sign.push({ kind: 'hare', len: 0.34, prints: hareRun(g.world, x, y, FOG_CHUNK, hash2(s.seed ^ 0x4a3e, chunk)) });
      if (g.season >= 26 && birdSignChunk(s.seed, chunk)) this.sign.push({ kind: 'bird', len: 0.13, prints: birdSign(g.world, x, y, FOG_CHUNK, hash2(s.seed ^ 0xb12d, chunk), (a, b) => !this.tree(a, b)).filter((p) => !p.roost) });
    }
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
