/** Prints in the snow and mud: your own trail (kept on this device, filled in by the weather) and the sign animals leave. The rules are the 2D game's (trail.ts, critter-spots.ts). */
import type { Game } from '../../src/sim/game';
import { FOG_CHUNK } from '../../src/sim/state';
import { hash2 } from '../../src/sim/rng';
import { snowCover } from '../../src/sim/climate';
import { FillClock, loadTrail, printAlpha, saveTrail, TRAIL_CAP, type Shelf, type TrailPoint } from '../../src/game/trail';
import { birdSign, birdSignChunk, hareChunk, hareRun, raiderTrail, raidTrail, trackKind, trackTrail, type Print } from '../../src/game/critter-spots';
import type { Marks, PrintKind } from './fx';

/** The shared helpers work in the 2D game's world pixels, 16 to a tile. */
export const PX = 16;
const SEEN = 17 * PX;
/** This game's trails, apart from the 2D game's. */
const shelf: Shelf = {
  getItem: (k) => localStorage.getItem(`3d.${k}`), setItem: (k, v) => localStorage.setItem(`3d.${k}`, v), removeItem: (k) => localStorage.removeItem(`3d.${k}`),
};

export class Tracks {
  private pts: TrailPoint[] = [];
  private clock: FillClock;
  private unsaved = 0;
  private key = '';
  private dirty = 0;
  private sign: { kind: PrintKind; len: number; prints: Print[] }[] = [];
  private signKey = '';

  constructor(private g: Game, private marks: Marks, private run: string, private tree: (x: number, y: number) => boolean) {
    this.clock = new FillClock(g.s.seed, g.sky);
    let pts: TrailPoint[] = [];
    if (run) try { pts = loadTrail(shelf, run); } catch { /* storage blocked */ }
    this.pts = pts.some((p) => p.minute > g.s.minute) ? [] : pts;
  }
  add(x: number, y: number, ang: number, soft: boolean) {
    this.pts.push({ x: x * PX, y: y * PX, ang, minute: this.g.s.minute, soft });
    if (this.pts.length > TRAIL_CAP + 400) this.pts.splice(0, this.pts.length - TRAIL_CAP);
    this.dirty = 1;
    if (++this.unsaved >= 60) this.save();
  }
  save() { this.unsaved = 0; if (this.run) try { saveTrail(shelf, this.run, this.pts); } catch { /* storage full or blocked */ } }

  private t = 0;
  update(dt: number) {
    const s = this.g.s;
    this.t += dt;
    const key = `${Math.round(s.x / 3)},${Math.round(s.y / 3)},${Math.floor(s.minute / 10)}`;
    if (key === this.key && !this.dirty) return;
    if (key === this.key && this.t < 0.12) return;
    this.t = 0; this.key = key; this.dirty = 0;
    this.findSign();
    const M = this.marks, snow = snowCover(this.g.season) > 0.25, px = s.x * PX, py = s.y * PX, near = (p: { x: number; y: number }) => Math.abs(p.x - px) < SEEN && Math.abs(p.y - py) < SEEN;
    M.clear();
    for (let i = this.pts.length - 1; i >= 0; i--) {
      const p = this.pts[i];
      if (!near(p)) continue;
      const a = printAlpha(this.clock, p, s.minute);
      if (a > 0.03) M.add('boot', p.x / PX, p.y / PX, p.ang, 0.36, a, !p.soft);
    }
    for (const q of this.sign) for (const p of q.prints) if (near(p)) M.add(q.kind, p.x / PX, p.y / PX, p.rot - Math.PI / 2, q.len, snow ? 0.75 : 0.45, snow);
    M.done();
  }

  /** Fresh tracks in the chunks round you, a bear's prints after a raid, a raider's round what it found. */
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
    if (raid) this.sign.push({ kind: 'bear', len: 0.34, prints: raidTrail(g.world, raid.x, raid.y, raid.minute) });
    if (rd) this.sign.push({ kind: 'paw', len: rd.kind === 'marten' ? 0.1 : 0.17, prints: raiderTrail(g.world, rd.x, rd.y, hash2(s.seed ^ 0x7a1d, rd.foundDay * 4096 + rd.x * 64 + rd.y), rd.kind, day - rd.foundDay + 1) });
  }
  /** A bear raid in the last day, and the camp it raided (your nearest shelter or fire). */
  private raid(): { x: number; y: number; minute: number } | null {
    const s = this.g.s;
    let minute = -1;
    for (let i = s.log.length - 1; i >= 0 && s.minute - s.log[i].minute <= 1440; i--) if (/^A bear (raided your camp|came through camp)/.test(s.log[i].text)) { minute = s.log[i].minute; break; }
    if (minute < 0) return null;
    let best = null, bd = 40;
    for (const st of s.structures) {
      if (!st.built || !['leanto', 'debris', 'aframe', 'quinzhee', 'cabin', 'campfire'].includes(st.type)) continue;
      const d = Math.hypot(st.x - s.x, st.y - s.y) + (st.type === 'campfire' ? 2 : 0);
      if (d < bd) { bd = d; best = st; }
    }
    return best ? { x: best.x, y: best.y, minute } : null;
  }
}
