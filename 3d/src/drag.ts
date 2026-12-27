/**
 * The groove a load of meat leaves in the snow on its way home from a deer or moose you've killed (#255). Looks only: it's laid along the
 * way you walk once you've packed a load, fades as your footprints do, and is kept on this device with your trail.
 */
import type { Game } from '../../src/sim/game';
import { Tile } from '../../src/sim/world';
import { snowCover } from '../../src/sim/climate';
import { hasToboggan } from '../../src/sim/toboggan';
import { S } from './kit';
import { shelf } from './shelf';

/** How long one piece of the groove is drawn (metres): its ends fade out, and each lies half over the one before, so they add up to one. It's two thirds as broad as it's long, moose or deer. */
export const DRAG = { deer: 1.12, moose: 1.44 } as const;
/** One piece: its middle (tiles), which way it runs, when it was laid, and whether that was over a crust, which hardly gives. */
export interface Scuff { x: number; y: number; ang: number; minute: number; crust: boolean; big: boolean }
/** A load on its way: since when, how far it has come and how far it may (tiles), and the nearest it has been to camp. */
interface Load { big: boolean; since: number; gone: number; most: number; near: number }

/** The load is home within this many tiles of your camp; or once you've been this near and have turned away again. */
const HOME = 1.3, NEAR = 4;
/** You've put it down after this many minutes; the most pieces kept, the newest. */
const HOURS = 360, CAP = 800;

export class Drag {
  list: Scuff[] = [];
  private load: Load | null = null;
  /** The last few metres you've walked with it, `at` tiles along the way, and where along it the next piece goes. */
  private way: { x: number; y: number; at: number }[] = []; private next = 0;

  constructor(private g: Game, private run: string) {
    if (run) try {
      const got = JSON.parse(shelf.getItem(`drag.${run}`) ?? 'null') as { list: number[][]; load: Load | null; way: Drag['way']; next: number } | null, now = g.s.minute;
      if (!got || got.list.some((p) => !(p[3] <= now)) || got.load && !(got.load.since <= now)) return;
      this.list = got.list.map(([x, y, ang, minute, how]) => ({ x: x / 100, y: y / 100, ang: ang / 100, minute, crust: !!(how & 1), big: !!(how & 2) })); this.load = got.load; this.way = got.way; this.next = got.next;
    } catch { /* storage blocked or spoilt */ }
  }
  /** You've a load with you, and the trail is being laid. */
  get on() { return !!this.load; }

  /** What's lying out as you start a job, for `after`. */
  before() { const c = this.g.s.carcass; return c ? { c, kcal: c.kcal, x: c.x, y: c.y } : null; }
  /** That job's done: you've a load to take home if it was packing meat, or dressing a kill (#295), whose first load is on your back. */
  after(job: string, was: ReturnType<Drag['before']>) {
    const now = this.g.s.carcass, c = (job === 'haul' || job === 'dress') && was && (now?.kcal ?? 0) < was.kcal ? was.c : null;
    if (c) this.start(c.kind, c.x, c.y);
    if (job === 'drag' && was && now === was.c) this.hauled(was, now);
  }
  /** The whole carcass was dragged clear of where it was dressed (#295): one broad groove from there to where it lies. */
  private hauled(from: { x: number; y: number }, c: { x: number; y: number; kind: string }) {
    const big = c.kind === 'moose', long = (big ? DRAG.moose : DRAG.deer) / S, dx = c.x - from.x, dy = c.y - from.y, far = Math.hypot(dx, dy), ang = Math.atan2(dy, dx); if (!far) return;
    for (let t = long * 0.6; t < far - long * 0.2; t += long / 2) { const w = 0.05 * Math.sin(t * 2.7 + from.x), x = from.x + 0.5 + (dx * t - dy * w) / far, y = from.y + 0.5 + (dy * t + dx * w) / far; if (this.snowy(x, y)) this.list.push({ x, y, ang, minute: this.g.s.minute, crust: this.g.crust(), big }); }
    if (this.list.length > CAP) this.list.splice(0, this.list.length - CAP);
  }
  /** You've packed a load of meat from the kill on this tile, and set off with it. */
  start(kind: string, x: number, y: number) {
    if (hasToboggan(this.g)) return; // it rides on that (sled3d.ts)
    const far = this.home(); this.load = { big: kind === 'moose', since: this.g.s.minute, gone: 0, most: far === null ? 40 : Math.max(20, far * 1.7 + 8), near: far ?? 1e9 };
    this.way = [{ x: x + 0.5, y: y + 0.5, at: 0 }]; this.next = 0.1;
  }
  /** How far off your camp is, in tiles (null: you've none). */
  private home(): number | null { const a = this.g.haulAnchor(), s = this.g.s; return a && Math.hypot(a.x + 0.5 - s.x, a.y + 0.5 - s.y); }
  private snowy(x: number, y: number) { const g = this.g, i = Math.floor(x), j = Math.floor(y), cover = snowCover(g.season); return cover >= 0.25 && g.inBounds(i, j) && !([Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(i, j)) && cover < 0.4); }

  /** You may have walked on a little. Whether there's more of the trail to see. */
  step(): boolean {
    const L = this.load, s = this.g.s; if (!L) return false;
    const last = this.way[this.way.length - 1], d = Math.hypot(s.x - last.x, s.y - last.y);
    if (d < 0.1) return false;
    if (s.minute - L.since > HOURS) { this.load = null; return false; }
    // A long step isn't one: you've been put down somewhere else, and it goes on from there. (The first is from the kill to where you stand.)
    if (d > 2.6 || (this.way.length > 1 && d > 1)) { this.way = [{ x: s.x, y: s.y, at: last.at }]; this.next = last.at + 0.1; return false; }
    L.gone += d; this.way.push({ x: s.x, y: s.y, at: last.at + d });
    const long = (L.big ? DRAG.moose : DRAG.deer) / S, laid = this.lay(long, last.at + d - long / 2 - 0.2), far = this.home();
    if (far !== null) L.near = Math.min(L.near, far);
    if (L.gone > L.most || far !== null && (far < HOME || L.near < NEAR && far > L.near + 1.2)) this.load = null;
    return laid;
  }
  /** Lays the pieces whose middles come before `to` along the way. */
  private lay(long: number, to: number): boolean {
    const W = this.way, big = this.load!.big; let laid = false;
    const at = (t: number) => { let i = 1; while (i < W.length - 1 && W[i].at < t) i++; const a = W[i - 1], b = W[i], k = Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at || 1))); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; };
    for (; this.next <= to; this.next += long / 2) {
      const p = at(this.next), a = at(this.next - long / 3), b = at(this.next + long / 3); if (!this.snowy(p.x, p.y)) continue;
      const ang = Math.atan2(b.y - a.y, b.x - a.x), now = this.g.s.minute;
      // Down a groove that's there already it runs in that, and leaves it fresh.
      this.list = this.list.filter((o) => o.minute >= this.load!.since || Math.hypot(o.x - p.x, o.y - p.y) > long * 0.42 || Math.abs(Math.sin(o.ang - ang)) > 0.5);
      this.list.push({ ...p, ang, minute: now, crust: this.g.crust(), big }); laid = true;
    }
    while (W.length > 2 && W[1].at < this.next - long) W.shift();
    if (this.list.length > CAP) this.list.splice(0, this.list.length - CAP);
    return laid;
  }
  save() {
    if (!this.run) return;
    try {
      if (!this.list.length && !this.load) shelf.removeItem(`drag.${this.run}`); // or the last one would be back after a reload
      else shelf.setItem(`drag.${this.run}`, JSON.stringify({ list: this.list.map((p) => [Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.ang * 100), p.minute, (p.crust ? 1 : 0) + (p.big ? 2 : 0)]), load: this.load, way: this.way, next: this.next }));
    } catch { /* storage full or blocked */ }
  }
  /** Lets go of what the weather has filled in. */
  keep(shows: (p: Scuff) => boolean) { this.list = this.list.filter(shows); }
}
