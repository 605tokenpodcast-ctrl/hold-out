/**
 * The animals: the ones your camera spots (drawn while the sighting lasts, where critter-spots.ts puts
 * them), the jays and ravens that find your food, the bear's shape at the edge of the firelight, and the
 * wolves on the moose they pulled down.
 * Looks only: it reads the game and never changes it.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { hash2 } from '../../src/sim/rng';
import { Tile } from '../../src/sim/world';
import { SHELTER_TYPES } from '../../src/sim/data';
import { bearDrawn } from '../../src/sim/wildlife';
import { HABITAT, isWet, spotFor, type CritterKind } from '../../src/game/critter-spots';
import { jaySpots, robbers } from '../../src/game/camp-birds';
import { BEAR_CAMP, BEAR_CLOSER, BEAR_DARK, bearHold, bearNight, bearSpot, bearWait, nightOf } from '../../src/game/bear-look';
import { comeDown, gutsAt, gutsKind, perch, poseRaven, settled, type Down } from './guts';
import type { Coming } from './ahead';
import { Creature, beastsIn, beastsReady, seated, type Beast } from './beasts';
import type { Patch } from './contact';
import type { Press } from './wake';
import { S, clamp, dispose, ease, mix } from './kit';

/** Seconds each takes to come into view, and to go. */
const ARRIVE: Record<CritterKind, number> = { moose: 5, fox: 2.6, hare: 1.6, loon: 0.9, otter: 1.8, eagle: 3, owl: 2.2 };
const LEAVE: Record<CritterKind, number> = { moose: 8, fox: 5, hare: 4, loon: 1.4, otter: 1.6, eagle: 4, owl: 2.8 };
/** Tiles each comes in from. */
const RUN: Record<CritterKind, number> = { moose: 4, fox: 5, hare: 3, loon: 0, otter: 1.2, eagle: 26, owl: 9 };
/** How fast each goes off (tiles a second), and how quickly it gets there. */
const BOLT: Partial<Record<CritterKind, { v: number; up: number }>> = { moose: { v: 2.1, up: 0.8 }, fox: { v: 3.7, up: 3.2 }, hare: { v: 3.4, up: 5 } };
/** What each does while it stands about: how long, the turn of its head (from where you are), its nose up and its neck down. */
/** Half the length and width of the shade under each (metres). */
const SPAN: Partial<Record<CritterKind, [number, number]>> = { moose: [1.75, 0.8], fox: [0.55, 0.26], hare: [0.3, 0.2], otter: [0.6, 0.26] };

interface Doing { for: number; yaw: number; nod: number; down: number }
const ABOUT: Partial<Record<CritterKind, Doing[]>> = {
  moose: [{ for: 4.5, yaw: 1, nod: 0, down: 0 }, { for: 6, yaw: 0, nod: 0, down: 0.95 }, { for: 3, yaw: -0.5, nod: 0.25, down: 0 }, { for: 3.5, yaw: 0.2, nod: 0, down: 0.35 }],
  fox: [{ for: 3, yaw: 1, nod: 0, down: 0 }, { for: 2.4, yaw: 0, nod: -0.1, down: 0.9 }, { for: 1.6, yaw: -0.8, nod: 0.2, down: 0 }, { for: 2.2, yaw: 0.4, nod: 0.3, down: 0.1 }],
  hare: [{ for: 3.4, yaw: 0.5, nod: 0.15, down: 0 }, { for: 2.4, yaw: 0, nod: 0, down: 0.7 }, { for: 1.8, yaw: -0.6, nod: 0.3, down: 0 }],
  otter: [{ for: 1.6, yaw: 1, nod: 0.35, down: 0 }, { for: 2.2, yaw: 0.2, nod: 0, down: 0.5 }, { for: 1.4, yaw: -0.8, nod: 0.2, down: 0 }],
};

interface Animal { kind: CritterKind; m: Creature; x: number; y: number; hx: number; hy: number; dx: number; dy: number; phase: 'in' | 'idle' | 'out'; t: number; next: number; look: number; perch: number; yaw: number; head: number; v: number; probe: number; doing: Doing; tilt: number }
interface Wolf { m: Creature; x: number; y: number; yaw: number; dx: number; dy: number; head: number; probe: number; v: number; late: number; next: number; up: boolean; tilt: number }
/** Tiles off: how far you see the wolves from, how near you get before they slip away, and how near is too near for them to come. */
const PACK = { far: 26, shy: 5.5, near: 8 }, STARE = 9, GONE = 7;
/** The log's words when you walk in on them (country.ts). */
const ROSE = 'Three wolves rose from the kill';
interface Bird { m: Creature; x: number; y: number; h: number; tx: number; ty: number; fly: number; yaw: number; hop: number; next: number; gone: boolean; beat: number; /** The way it's turning to as it hops, and how it's pitched and banked in the air. */ to: number; pitch: number; bank: number; /** How far back it means to sit. */ up: number }

export interface Around {
  /** Height of the ground, ice or water (metres) at a point in tiles. */
  floor(x: number, y: number): number;
  /** Where a hoof comes down: on the bottom, where water stands in a bog (`Land.pooled`). */
  bed?(x: number, y: number): number;
  /** How much higher than that a body goes near a step in rock (`Land.eased`). */
  eased?(x: number, y: number): number;
  /** A standing tree on a tile, and how tall it is (metres). */
  tree(x: number, y: number): { x: number; z: number; h: number; leans?(h: number): { x: number; z: number } } | null;
  /** A call from where it is (tiles). */
  heard(kind: string, x: number, y: number, level?: number): void;
}

const COVER = new Set(['spruce', 'birch', 'snag', 'bush']);
const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
/** How big the owl is drawn against its model: about 60 cm from its toes to its crown. */
export const OWL_SIZE = 0.94;
/** How far back a jay sits up on its legs (radians): hopping about, and looking round, as they perch. It leans forward to peck. */
export const UPRIGHT = 0.32, ALERT = 0.5;
/** The way a heading over the map (dx east, dy south) faces, as a turn about the up axis. */
export const facing = (dx: number, dy: number) => Math.atan2(-dx, -dy);

export class Animals {
  readonly group = new THREE.Group();
  private list: Animal[] = [];
  private key = '';
  private jays: Bird[] = [];
  private jayKey = '';
  private jayWait = 0;
  private ravens: { m: Creature; r: number; a: number; beat: number; down: Down }[] = [];
  private bear: { m: Creature; t: number; hold: number; from: number; x: number; y: number; flee: boolean; v: number } | null = null;
  private pack: Wolf[] = []; private mood: 'feed' | 'stare' | 'go' = 'feed'; private moodFor = 0; private packDone = ''; private rose: unknown = null;
  private bearWaited = 0; private bearFor = -1; private bearDone = -1;

  private ground = (x: number, z: number) => this.at.floor(x / S, z / S);
  private bed = (x: number, z: number) => (this.at.bed ?? this.at.floor)(x / S, z / S);

  /** How high the lake's waves stand at a place (metres), if it has any. */
  water: ((x: number, z: number) => number) | null = null;
  constructor(private g: Game, private at: Around) {}

  update(dt: number, dark: number, busy: boolean) {
    this.sightings();
    for (const a of [...this.list]) this.move(a, dt);
    this.camp(dt);
    this.shape(dt, dark, busy);
    this.wolves(dt);
  }

  /** The furred ones out there now (beastair.ts). */
  *creatures(): Iterable<Creature> { for (const a of this.list) yield a.m; for (const w of this.pack) yield w.m; if (this.bear) yield this.bear.m; }
  /** What lies in open water, and presses on it (wake.ts) by about what it weighs: a loon 5 kg, an otter 8. A loon going under leaves a ring behind, and so does an otter as it slips in. */
  *swimming(): Iterable<Press> {
    for (const a of this.list) {
      const p = a.m.root.position, c = -Math.sin(a.yaw), s = -Math.cos(a.yaw), way = Math.atan2(s, c);
      if (a.kind === 'loon') yield { x: p.x, z: p.z, way, long: 0.2, wide: 0.11, deep: clamp(1 + p.y / 0.5) * (0.045 + 0.025 * Math.sin(a.t * 2.1)) + (a.phase === 'out' ? 0.12 * Math.exp(-(((a.t / LEAVE.loon - 0.55) / 0.12) ** 2)) : 0) };
      else if (a.kind === 'otter' && a.tilt > 0.05 && !this.g.lakeFrozen()) yield { x: p.x + c * 0.15, z: p.z + s * 0.15, way, long: 0.26, wide: 0.1, deep: 0.05 + (a.phase === 'idle' ? 0.02 * Math.sin(a.t * 3) : 0) };
    }
  }
  /** The shade each one throws straight down (#168). */
  *footing(): Iterable<Patch> {
    for (const a of this.list) { const span = SPAN[a.kind]; if (!span) continue; const [long, wide] = span, p = a.m.root.position; yield { x: p.x, z: p.z, long, wide, turn: a.yaw, dark: 0.55 * a.m.look.show.value, up: p.y - this.at.floor(a.x, a.y) }; }
    for (const w of this.pack) yield { x: w.x * S, z: w.y * S, long: 0.75, wide: 0.34, turn: w.yaw, dark: 0.55 * w.m.look.show.value, up: 0 };
    const b = this.bear;
    if (b) yield { x: b.m.root.position.x, z: b.m.root.position.z, long: 1.35, wide: 0.75, turn: b.m.root.rotation.y, dark: 0.6 * b.m.look.show.value };
  }

  private sightings() {
    const s = this.g.s, sg = s.sighting, live = sg && s.minute < sg.until && sg.kind !== 'aurora' ? sg : null, key = live ? `${live.kind}@${live.until}` : '';
    if (key === this.key) return;
    if (live && !beastsReady(live.kind as CritterKind)) return;
    this.key = key;
    for (const a of this.list) if (a.phase !== 'out') { a.phase = 'out'; a.t = 0; }
    if (!live) return;
    const g = this.g, kind = live.kind as CritterKind, built = new Set(s.structures.map((st) => g.idx(st.x, st.y)));
    const spot = spotFor(g.world, kind, s.x, s.y, hash2(g.world.seed, live.until), {
      blocked: (x, y) => built.has(g.idx(x, y)), hasTree: (x, y) => !!this.at.tree(x, y),
      cover: (x, y) => g.inBounds(x, y) && (g.objIndex.get(g.idx(x, y)) ?? []).some((o) => COVER.has(o.type) && g.amountOf(o) > 0),
    });
    if (!spot) return;
    this.at.heard(kind, spot.x + 0.5, spot.y + 0.5);
    let hx = spot.x + 0.5, hy = spot.y + 0.5, perch = 0;
    if (kind === 'owl') { const t = this.at.tree(spot.x, spot.y)!; hx = t.x / S; hy = t.z / S; perch = t.h * 0.93; }
    // A moose needs more room than a tile gives it: a step further off.
    let dx = hx - s.x, dy = hy - s.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    if (kind === 'moose' && this.g.inBounds(Math.floor(hx + dx * 1.5), Math.floor(hy + dy * 1.5)) && !isWet(g.world, Math.floor(hx + dx * 1.5), Math.floor(hy + dy * 1.5))) { hx += dx * 1.5; hy += dy * 1.5; }
    const m = new Creature(kind, kind === 'moose');
    if (BOLT[kind]) { const way = this.clearest(hx, hy, dx, dy, RUN[kind], [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4]); dx = Math.cos(way); dy = Math.sin(way); }
    if (kind === 'otter') { // it faces the nearest water, and slides into it when it goes
      let best = 1e9;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const l = Math.hypot(x, y); if (l && l < best && isWet(g.world, spot.x + x, spot.y + y)) { best = l; dx = x / l; dy = y / l; } }
    }
    this.group.add(m.root); if (HABITAT[kind] === 'land') m.ground = kind === 'moose' ? this.bed : this.ground;
    this.list.push({ kind, m, x: hx, y: hy, hx, hy, dx, dy, phase: 'in', t: 0, next: 2, look: 0, perch, yaw: facing(-dx, -dy), head: 0, v: 0, probe: 0, doing: { for: 0, yaw: 0, nod: 0, down: 0 }, tilt: 0 });
    if (HABITAT[kind] !== 'water') m.look.show.value = 0;
  }

  /** The heading (radians, over the map) nearest the one wanted with the fewest trees, stones, camp and water along it. */
  clearest(x: number, y: number, dx: number, dy: number, far: number, turns: number[]): number {
    const g = this.g, base = Math.atan2(dy, dx);
    let best = base, least = Infinity;
    for (const turn of turns) {
      const a = base + turn; let cost = Math.abs(turn) * 0.45;
      for (let d = 0.6; d <= far; d += 0.45) for (const w of [-0.3, 0.3]) {
        const tx = Math.floor(x + Math.cos(a) * d - Math.sin(a) * w), ty = Math.floor(y + Math.sin(a) * d + Math.cos(a) * w), near = d < 2 ? 2 : 1;
        if (!g.inBounds(tx, ty) || isWet(g.world, tx, ty)) cost += 3 * near;
        else if (this.at.tree(tx, ty)) cost += near;
        else if (g.s.structures.some((st) => st.x === tx && st.y === ty)) cost += 4;
        else if (g.objIndex.get(g.idx(tx, ty))?.some((o) => o.type === 'rocks' || o.type === 'deadfall')) cost += 0.4 * near;
      }
      if (cost < least) { least = cost; best = a; }
    }
    return best;
  }

  private move(a: Animal, dt: number) {
    a.t += dt;
    const s = this.g.s, m = a.m, p = clamp(a.t / (a.phase === 'in' ? ARRIVE[a.kind] : a.phase === 'out' ? LEAVE[a.kind] : 1e9)), hab = HABITAT[a.kind], run = RUN[a.kind], idle = a.phase === 'idle';
    const lookYaw = facing(s.x - a.x, s.y - a.y), x0 = a.x, y0 = a.y;
    a.next -= dt;
    if (a.next <= 0) {
      a.look = a.look ? 0 : (Math.random() - 0.5) * 1.6; a.next = a.look ? 1.2 + Math.random() : 2.5 + Math.random() * 3;
      const list = ABOUT[a.kind];
      if (list) { const rest = list.filter((d) => d !== a.doing); a.doing = a.t < 0.2 && idle ? list[0] : rest[Math.floor(Math.random() * rest.length)]; a.next = a.doing.for * (0.7 + Math.random() * 0.7); }
    }
    let y = 0, went = 0, gx = 0, gz = 0;
    // It thins into view and out of it, instead of popping.
    const show = m.look.show; show.value = a.phase === 'out' ? Math.min(show.value, clamp((1 - p) * 7)) : Math.min(1, show.value + dt * 2.2);
    if (hab === 'land') {
      if (a.phase === 'in') { const e = Math.pow(1 - p, 1.7); a.x = a.hx + a.dx * run * e; a.y = a.hy + a.dy * run * e; a.yaw = facing(-a.dx, -a.dy); }
      else if (a.phase === 'out') {
        // Off and away from you, round whatever stands in its path.
        const B = BOLT[a.kind]!;
        a.probe -= dt;
        if (a.probe <= 0) { a.probe = 0.25; const l = Math.hypot(a.x - s.x, a.y - s.y) || 1, k = a.v < 0.3 ? 0.5 : 0.2; a.head = this.clearest(a.x, a.y, a.dx * (1 - k) + (a.x - s.x) / l * k, a.dy * (1 - k) + (a.y - s.y) / l * k, 3.2, [0, 0.3, -0.3, 0.6, -0.6, 1, -1]); }
        const way = facing(Math.cos(a.head), Math.sin(a.head)), off = Math.abs(Math.atan2(Math.sin(way - a.yaw), Math.cos(way - a.yaw)));
        a.yaw = turnTo(a.yaw, way, Math.min(1, dt * (a.kind === 'moose' ? 2.4 : 5)));
        a.v += (B.v * (off > 1 ? 0.25 : 1) - a.v) * Math.min(1, dt * B.up); a.x -= Math.sin(a.yaw) * a.v * dt; a.y -= Math.cos(a.yaw) * a.v * dt;
        a.dx = -Math.sin(a.yaw); a.dy = -Math.cos(a.yaw);
      } else a.yaw = turnTo(a.yaw, lookYaw + (a.kind === 'moose' ? 0.9 : 0.6), Math.min(1, dt * 0.35));
      went = Math.hypot(a.x - x0, a.y - y0) * S;
      const on = (u: number, v: number) => (a.kind === 'moose' && this.at.bed ? this.at.bed(u, v) : this.at.floor(u, v)) + (this.at.eased?.(u, v) ?? 0); y = on(a.x, a.y);
      // It stands along the slope it's on.
      const l = a.kind === 'moose' ? 0.32 : 0.12, sy = Math.sin(a.yaw) * l, cy = Math.cos(a.yaw) * l, front = on(a.x - sy, a.y - cy), back = on(a.x + sy, a.y + cy);
      y = Math.min(y, (front + back) / 2) - 0.02; a.tilt += (clamp(Math.atan2(front - back, l * 2 * S), -0.45, 0.45) - a.tilt) * Math.min(1, dt * 6); m.root.rotation.x = a.tilt;
      const D = a.doing, w = m.want; w.yaw = idle ? clamp(turnTo(0, lookYaw - a.yaw, 1) * Math.max(0, D.yaw) + Math.min(0, D.yaw), -1.5, 1.5) : 0; w.nod = idle ? D.nod : 0; w.down = idle ? D.down : 0; w.sway = idle ? Math.sin(a.t * 0.6) * 0.3 : 0;
    } else if (a.kind === 'loon') {
      const up = a.phase === 'in' ? ease(0, 1, p) : a.phase === 'out' ? 1 - ease(0.35, 1, p) : 1;
      a.x = a.hx + Math.sin(a.t / 3.4) * 0.6; y = -0.05 + 0.012 * Math.sin(a.t * 2.1) - (1 - up) * 0.6; a.yaw = facing(Math.cos(a.t / 3.4), 0.3); show.value = 1;
      m.root.rotation.x = a.phase === 'out' ? -ease(0, 0.8, p) * 1.1 : Math.sin(a.t * 1.7) * 0.03; m.root.rotation.z = Math.sin(a.t * 1.3) * 0.04; m.want.yaw = a.look; m.want.nod = a.phase === 'out' ? -0.8 : a.look > 0.4 ? -0.25 : 0;
    } else if (a.kind === 'otter') {
      const e = a.phase === 'out' ? p : a.phase === 'in' ? 1 - p : 0;
      a.x = a.hx + a.dx * run * e; a.y = a.hy + a.dy * run * e; went = Math.hypot(a.x - x0, a.y - y0) * S;
      // On the bank and on the ice it stands; in open water it floats, with its back just out. It goes under the water, but off over the ice.
      const fx = Math.floor(a.x), fy = Math.floor(a.y), iced = this.g.lakeFrozen(), afloat = !iced && this.g.inBounds(fx, fy) && isWet(this.g.world, fx, fy) && this.at.floor(a.x, a.y) < 0.1; if (!iced) show.value = 1;
      a.tilt += ((afloat ? 0.14 : 0) - a.tilt) * Math.min(1, dt * 5); y = Math.max(this.at.floor(a.x, a.y), -0.05) - a.tilt - (iced ? 0 : e * e * 0.35);
      a.yaw = turnTo(a.yaw, a.phase === 'in' ? facing(-a.dx, -a.dy) : a.phase === 'out' ? facing(a.dx, a.dy) : lookYaw + 0.8, a.phase === 'in' ? 1 : Math.min(1, dt * (a.phase === 'out' ? 7 : 1.2)));
      const D = a.doing, w = m.want; m.afloat = a.tilt / 0.14; w.yaw = idle ? clamp(turnTo(0, lookYaw - a.yaw, 1) * Math.max(0, D.yaw) + Math.min(0, D.yaw), -1.3, 1.3) : 0; w.nod = idle ? D.nod : 0; w.down = idle ? D.down : 0;
    } else if (a.kind === 'eagle') {
      const r = 5, a0 = Math.atan2(-a.dx, a.dy);
      let nx: number, ny: number;
      if (a.phase === 'in') { const e = ease(0, 1, p), sx = a.hx + a.dx * run, sy = a.hy + a.dy * run; nx = mix(sx, a.hx + a.dy * r, e); ny = mix(sy, a.hy - a.dx * r, e); }
      else if (a.phase === 'out') { nx = a.x + a.dx * dt * 9; ny = a.y + a.dy * dt * 9; }
      else { const g = a0 + a.t * 0.42; nx = a.hx + Math.cos(g) * r; ny = a.hy + Math.sin(g) * r; }
      if (Math.hypot(nx - a.x, ny - a.y) > 1e-4) a.yaw = turnTo(a.yaw, facing(nx - a.x, ny - a.y), Math.min(1, dt * 5));
      a.x = nx; a.y = ny; y = 15 + Math.sin(a.t * 0.5); show.value = 1;
      // Mostly it soars, wings a little raised; now and then a few slow beats.
      const flap = idle ? ease(0.72, 0.8, Math.sin(a.t * 0.7)) : 1;
      m.fly(a.t * 8.5, flap, true, 0.1 + Math.sin(a.t * 1.1) * 0.03);
      m.root.rotation.z += ((idle ? -0.32 : 0) - m.root.rotation.z) * Math.min(1, dt * 2); m.root.scale.setScalar(1.35); m.want.yaw = a.look * 0.5; m.want.nod = -0.25;
    } else { // owl
      const fly = a.phase === 'in' ? 1 - ease(0, 1, p) : a.phase === 'out' ? p * p : 0, off = ease(0.0, 0.12, fly);
      a.x = a.hx + a.dx * run * fly; a.y = a.hy + a.dy * run * fly; y = this.at.floor(a.hx, a.hy) + a.perch + Math.sin(fly * 3) * 2.5; show.value = 1;
      a.yaw = turnTo(a.yaw, fly > 0.004 ? facing(a.phase === 'in' ? -a.dx : a.dx, a.phase === 'in' ? -a.dy : a.dy) : lookYaw, Math.min(1, dt * 6));
      m.fly(a.t * 7.5, 1, fly > 0.004, 0.12, 1.15 * off); m.tuck(off);
      m.root.rotation.x = -1.2 * off; m.want.yaw = a.look * 1.5; m.want.nod = off * 1.0; m.want.sway = a.look; m.root.scale.setScalar(OWL_SIZE);
      const go = fly < 1 && this.at.tree(Math.floor(a.hx), Math.floor(a.hy))?.leans?.(a.perch); if (go) { gx = go.x * (1 - fly); gz = go.z * (1 - fly); } // it rides on the treetop as the wind rocks it
    }
    if (this.water && (a.kind === 'loon' || a.kind === 'otter' && m.afloat > 0.3)) y += this.water(a.x * S, a.y * S); // it rides the waves
    m.root.position.set(a.x * S + gx, y, a.y * S + gz);
    m.root.rotation.y = a.yaw; m.root.rotation.order = 'YXZ';
    m.update(dt, went);
    if (a.phase === 'in' && p >= 1) { a.phase = 'idle'; a.t = 0; a.next = 0; }
    if (a.phase === 'out' && p >= 1) { m.dispose(); this.list.splice(this.list.indexOf(a), 1); }
  }

  /** One of each kind that's in, kept all the while: their shaders go with the last that uses them. */
  private likes = new Map<Beast, Coming>(); private kept: Creature[] = [];
  /** What to make ready before it's first seen (ahead.ts): a jay that flew in stopped a PC's picture for a second and a half, and two ravens for five. */
  coming(): Coming[] {
    return beastsIn().map((k) => { let c = this.likes.get(k); if (!c) this.likes.set(k, c = () => { const m = new Creature(k, k === 'moose'); this.kept.push(m); return { root: m.root, dispose() {} }; }); return c; });
  }
  /** Grey jays hop round camp when food lies about, and a pair of ravens circles a kill. */
  private camp(dt: number) {
    const g = this.g, s = g.s;
    this.jayWait -= dt;
    if (this.jayWait <= 0 && beastsReady('jay')) {
      this.jayWait = 2;
      const r = robbers(g), slot = Math.floor(s.minute / 30), key = `${r.jays}|${slot}|${r.camp?.x},${r.camp?.y}`;
      if (key !== this.jayKey) {
        this.jayKey = key;
        const spots = r.camp && r.jays ? jaySpots(r.camp, r.jays, slot, s.seed, (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(x, y)) && !g.objIndex.get(g.idx(x, y))?.length && !s.structures.some((st) => st.x === x && st.y === y), s.structures.find((st) => st.type === 'rack' && st.built)) : [];
        spots.forEach((p, i) => {
          let b = this.jays[i];
          if (!b) { b = { m: new Creature('jay'), x: p.x + 6, y: p.y - 5, h: 7, tx: p.x, ty: p.y, fly: 1, yaw: 0, hop: 0, next: 1, gone: false, beat: Math.random() * 6, to: 0, pitch: 0, up: UPRIGHT, bank: 0 }; this.jays.push(b); this.group.add(b.m.root); }
          b.tx = p.x; b.ty = p.y; b.fly = 1; b.gone = false;
        });
        for (let i = spots.length; i < this.jays.length; i++) { const b = this.jays[i]; b.gone = true; b.tx = b.x + 9; b.ty = b.y - 7; b.fly = 1; }
      }
      const want = r.ravens ? (s.guts || (s.carcass && !s.carcass.whole) ? 3 : 2) : 0;
      while (this.ravens.length > want) this.ravens.pop()!.m.dispose();
      while (this.ravens.length < want && beastsReady('raven')) { const m = new Creature('raven'); this.group.add(m.root); this.ravens.push({ m, r: 3.2 + this.ravens.length * 1.3, a: this.ravens.length * 2.4, beat: this.ravens.length * 2, down: settled(this.ravens.length) }); }
    }
    for (const b of [...this.jays]) {
      // They go up when you come close.
      if (!b.gone && b.fly <= 0 && Math.hypot(s.x - b.x, s.y - b.y) < 1.1) { b.fly = 1; b.tx = b.x + (b.x - s.x) * 2.2; b.ty = b.y + (b.y - s.y) * 2.2; }
      if (b.fly > 0) {
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy), v = Math.min(d, dt * 4.2);
        if (d > 0.01) { b.x += dx / d * v; b.y += dy / d * v; const off = turnTo(0, facing(dx, dy) - b.yaw, 1); b.yaw += off * Math.min(1, dt * 9); b.bank += (clamp(off * 0.9, -0.7, 0.7) - b.bank) * Math.min(1, dt * 7); }
        const ground = b.gone ? 9 : 0, h = Math.min(b.gone ? 9 : 2.2, ground + d * 0.5);
        b.h += (h - b.h) * Math.min(1, dt * 3);
        // A few quick beats and then a glide, as jays go; and just before it lands it rears back and beats hard.
        const flare = b.gone ? 0 : clamp(1 - d / 0.7), beats = Math.max(flare, b.gone ? 1 : ease(-0.35, 0.1, Math.sin(b.beat * 0.16)));
        b.pitch += ((b.gone ? 0.35 : mix(-0.2, 0.75, flare)) - b.pitch) * Math.min(1, dt * 9); b.beat += dt * 30; b.m.fly(b.beat, 1.25 * beats, true, 0.1 + 0.08 * (1 - beats)); b.m.tuck(clamp(b.h / 0.4) * (1 - flare), b.pitch); b.m.want.nod = -b.pitch * 0.8; b.m.want.yaw = 0; b.to = b.yaw;
        if (d < 0.05 && b.h < 0.12) { b.fly = 0; b.h = 0; b.m.fly(0, 0, false); b.up = ALERT; b.m.want.nod = -b.up; }
        if (b.gone && d < 0.3) { b.m.dispose(); this.jays.splice(this.jays.indexOf(b), 1); continue; }
      } else {
        b.next -= dt; b.hop = Math.max(0, b.hop - dt * 5); const back = Math.atan2(this.at.floor(b.x + Math.sin(b.yaw) * 0.07, b.y + Math.cos(b.yaw) * 0.07) - this.at.floor(b.x, b.y), 0.07 * S); /* facing downhill it leans further forward, to keep its tail out of the snow */ b.pitch += (b.up - clamp(back, 0, b.up) - b.pitch) * Math.min(1, dt * 9); b.m.tuck(0, b.pitch); b.bank += (0 - b.bank) * Math.min(1, dt * 14);
        if (b.hop > 0) { b.yaw = turnTo(b.yaw, b.to, Math.min(1, dt * 16)); b.x -= Math.sin(b.yaw) * dt * 0.3; b.y -= Math.cos(b.yaw) * dt * 0.3; }
        if (b.next <= 0) { b.next = 0.6 + Math.random() * 2; b.hop = Math.random() < 0.6 ? 1 : 0; if (b.hop) b.to = Math.hypot(b.x - b.tx, b.y - b.ty) > 0.2 ? facing(b.tx - b.x, b.ty - b.y) : b.yaw + (Math.random() - 0.5) * 2; else b.to = b.yaw; b.up = b.hop ? UPRIGHT : Math.random() < 0.55 ? ALERT : 0.05; b.m.want.nod = b.up < 0.1 ? -0.9 : -b.up; b.m.want.yaw = (Math.random() - 0.5) * 1.6; b.m.want.sway = (Math.random() - 0.5) * 1.4; }
      }
      b.m.update(dt, 0);
      const [high, on] = seated(b.pitch).map((d) => d * (b.fly > 0 ? 1 - clamp(b.h / 0.4) : 1)); b.m.root.position.set(b.x * S - Math.sin(b.yaw) * on, this.at.floor(b.x, b.y) + b.h + Math.sin(b.hop * Math.PI) * 0.06 + high, b.y * S - Math.cos(b.yaw) * on); b.m.root.rotation.set(b.pitch, b.yaw, b.bank, 'YXZ');
    }
    const over = s.carcass ?? s.guts ?? s.wolfKill;
    // Round and round over it, and down to what's been opened once you've gone off (#295).
    const open = s.guts ?? (s.carcass && !s.carcass.whole ? s.carcass : null), at = s.guts ? gutsAt(s.guts, gutsKind(g)) : over ? { x: over.x + 0.5, y: over.y + 0.5 } : null, away = at ? Math.hypot(at.x - s.x, at.y - s.y) : 0, wide = (s.guts ? (gutsKind(g) === 'moose' ? 1.02 : 0.66) : 0.95) / S;
    for (const r of this.ravens) if (over && at) {
      if (open) comeDown(r.down, dt, away, Math.random); else r.down.low = Math.max(0, r.down.low - dt * 0.42);
      r.a += dt * 0.5; r.beat += dt * 11; const p = perch(r.down, r.a, r.r, 0, wide);
      poseRaven(r.m, r.down, at, r.a, r.r, wide, this.at.floor(at.x + p.dx * r.down.low, at.y + p.dy * r.down.low), dt, r.beat, facing);
    }
  }

  /** The bear, a dark bulk and two points of eyeshine past the firelight, on the nights the 2D game shows it. */
  private shape(dt: number, dark: number, busy: boolean) {
    const g = this.g, s = g.s;
    if (this.bear) {
      const b = this.bear;
      b.t += dt;
      const x0 = b.x, y0 = b.y;
      if (Math.hypot(b.x - s.x, b.y - s.y) < b.from - BEAR_CLOSER * 2) b.flee = true;
      if ((b.flee || b.t > b.hold) && b.t < b.hold + 90) { b.t = Math.max(b.t, b.hold); const R = b.m.root.rotation, way = facing(b.x - s.x, b.y - s.y), off = Math.abs(turnTo(0, way - R.y, 1)); R.y = turnTo(R.y, way, Math.min(1, dt * 3)); b.v += ((b.flee ? 2.6 : 0.9) * (off > 1 ? 0.3 : 1) - b.v) * Math.min(1, dt * 2.2); b.x -= Math.sin(R.y) * b.v * dt; b.y -= Math.cos(R.y) * b.v * dt; } // it swings round and goes the way it faces
      const off = b.t >= b.hold; b.m.want.down = off ? 0 : 0.25 + 0.2 * Math.sin(b.t * 0.7); b.m.want.yaw = off ? 0 : Math.sin(b.t * 0.55) * 0.35; b.m.want.sway = off ? 0 : Math.sin(b.t * 0.9) * 0.5;
      b.m.root.position.set(b.x * S, this.at.floor(b.x, b.y), b.y * S);
      const end = b.hold + (b.flee ? 5 : 7); b.m.look.show.value = clamp(Math.min(b.t * 1.5, (end - b.t) * 1.5)); b.m.look.shine.value = off ? 0 : 1.6;
      b.m.update(dt, Math.hypot(b.x - x0, b.y - y0) * S);
      if (b.t > end) { b.m.dispose(); this.bear = null; }
      return;
    }
    const night = nightOf(g.day, g.hour);
    if (dark < BEAR_DARK || busy || this.bearDone === night || s.exit || !bearDrawn(g) || !beastsReady('bear')) return;
    const camp = s.structures.filter((st) => st.built && (st.type === 'campfire' || SHELTER_TYPES.includes(st.type)) && Math.hypot(st.x + 0.5 - s.x, st.y + 0.5 - s.y) < BEAR_CAMP);
    if (!camp.length || !bearNight(s.seed, night)) return;
    if (this.bearFor !== night) { this.bearFor = night; this.bearWaited = 0; }
    this.bearWaited += dt;
    if (this.bearWaited < bearWait(s.seed, night)) return;
    this.bearDone = night;
    const f = camp.find((st) => st.type === 'campfire' && st.fuel > 0) ?? camp[0];
    const spot = bearSpot(g.world, f.x + 0.5, f.y + 0.5, 5.5, s.x, s.y, s.seed, night, { hasTree: (x, y) => !!this.at.tree(x, y), blocked: (x, y) => s.structures.some((st) => st.x === x && st.y === y) });
    if (!spot) return;
    const m = new Creature('bear'), x = spot.x + 0.5, y = spot.y + 0.5; m.ground = this.bed;
    m.look.show.value = 0; m.root.rotation.y = facing(s.x - x, s.y - y); this.group.add(m.root);
    this.bear = { m, t: 0, hold: 2 + bearHold(s.seed, night), from: Math.hypot(x - s.x, y - s.y), x, y, flee: false, v: 0 };
    this.at.heard('huff', x, y, 0.8);
  }

  /**
   * The wolves on the moose they pulled down: they feed till you come near and then slip off, once a day. When the rules have you
   * walk in on them, they stand and stare, as the log says, before they go.
   */
  private wolves(dt: number) {
    const g = this.g, s = g.s, k = s.wolfKill;
    if (!k && !this.pack.length) return;
    const last = s.log.slice(-4).find((e) => e.text.startsWith(ROSE)), rose = !!k && !!last && last !== this.rose && s.minute - last.minute < 90, off = k ? Math.hypot(k.x + 0.5 - s.x, k.y + 0.5 - s.y) : 0, key = k ? `${k.day}:${g.day}` : '';
    if (rose && !s.exit && beastsReady('wolf')) { this.rose = last; this.gather(k!); this.mood = 'stare'; this.moodFor = 0; this.packDone = key; for (const w of this.pack) w.m.look.show.value = 1; }
    else if (!this.pack.length) {
      if (this.packDone === key || off > PACK.far || s.exit || !beastsReady('wolf')) return;
      this.packDone = key;
      if (off < PACK.near) return; // you're there already: they stay away
      this.gather(k!); this.mood = 'feed'; this.moodFor = 0;
    }
    if (this.mood === 'feed' && off > PACK.far + 4) { this.scatter(); this.packDone = ''; return; }
    this.moodFor += dt;
    if (this.mood !== 'go' && (!k || (this.mood === 'feed' ? off < PACK.shy : this.moodFor > STARE))) { this.mood = 'go'; this.moodFor = 0; }
    for (const w of this.pack) {
      const look = facing(s.x - w.x, s.y - w.y), want = w.m.want, show = w.m.look.show, x0 = w.x, y0 = w.y;
      if (this.mood === 'go' && this.moodFor > w.late) {
        w.probe -= dt;
        if (w.probe <= 0) { w.probe = 0.25; const l = Math.hypot(w.x - s.x, w.y - s.y) || 1, c = w.v < 0.3 ? 0.6 : 0.2; w.head = this.clearest(w.x, w.y, w.dx * (1 - c) + (w.x - s.x) / l * c, w.dy * (1 - c) + (w.y - s.y) / l * c, 3.2, [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5]); }
        const way = facing(Math.cos(w.head), Math.sin(w.head)), turn = Math.abs(turnTo(0, way - w.yaw, 1));
        w.yaw = turnTo(w.yaw, way, Math.min(1, dt * 4)); w.v += (2.9 * (turn > 1 ? 0.25 : 1) - w.v) * Math.min(1, dt * 1.6);
        w.dx = -Math.sin(w.yaw); w.dy = -Math.cos(w.yaw); w.x += w.dx * w.v * dt; w.y += w.dy * w.v * dt;
        want.down = 0; want.yaw = 0; want.nod = 0; want.sway = 0; show.value = Math.min(show.value, clamp((GONE + w.late - this.moodFor) * 0.7));
      } else {
        // Heads down at the meat, each looking up in its own time; or all of them up, and on you.
        w.next -= dt; if (w.next <= 0) { w.up = !w.up; w.next = w.up ? 1 + Math.random() * 1.6 : 3 + Math.random() * 4; }
        const up = w.up || this.mood !== 'feed', to = turnTo(0, look - w.yaw, 1);
        want.down = up ? (this.mood === 'feed' ? 0 : 0.12) : 1; want.yaw = up ? clamp(to, -1.4, 1.4) : 0; want.nod = 0; want.sway = up ? 0 : Math.sin(this.moodFor * 2.3 + w.late * 9) * 0.4;
        if (this.mood !== 'feed' && Math.abs(to) > 0.9) w.yaw = turnTo(w.yaw, look, Math.min(1, dt * 1.5));
        show.value = Math.min(1, show.value + dt * 1.5);
      }
      const l = 0.17, sy = Math.sin(w.yaw) * l, cy = Math.cos(w.yaw) * l, front = this.at.floor(w.x - sy, w.y - cy), back = this.at.floor(w.x + sy, w.y + cy);
      w.tilt += (clamp(Math.atan2(front - back, l * 2 * S), -0.45, 0.45) - w.tilt) * Math.min(1, dt * 6);
      w.m.root.position.set(w.x * S, Math.min(this.at.floor(w.x, w.y), (front + back) / 2) - 0.01, w.y * S); w.m.root.rotation.set(w.tilt, w.yaw, 0, 'YXZ');
      w.m.update(dt, Math.hypot(w.x - x0, w.y - y0) * S);
    }
    if (this.mood === 'go' && this.moodFor > GONE + 1) this.scatter();
  }
  /** Puts three of them round the moose, as it lies (camp.ts): at its back, between its legs and at its rump, where there's room. */
  private gather(k: { x: number; y: number }) {
    this.scatter();
    const g = this.g, turn = k.x * 1.7 + k.y + 0.4, along = [-Math.sin(turn), -Math.cos(turn)], back = [-Math.cos(turn), Math.sin(turn)];
    for (const [a, b, i] of [[0.35, 1.6, 0], [-0.1, -1.35, 1], [-1.95, -0.25, 2]]) {
      const x = k.x + 0.5 + (along[0] * a + back[0] * b) / S, y = k.y + 0.5 + (along[1] * a + back[1] * b) / S, tx = Math.floor(x), ty = Math.floor(y), dx = i === 2 ? along[0] : -back[0] * Math.sign(b), dy = i === 2 ? along[1] : -back[1] * Math.sign(b);
      if (!g.inBounds(tx, ty) || isWet(g.world, tx, ty) || Math.hypot(x - g.s.x, y - g.s.y) < 0.8) continue;
      const t = this.at.tree(tx, ty); if (t && Math.hypot(t.x - x * S, t.z - y * S) < 0.7) continue;
      const m = new Creature('wolf'); m.ground = this.ground; m.look.show.value = 0; this.group.add(m.root);
      this.pack.push({ m, x, y, yaw: facing(dx, dy), dx, dy, head: 0, probe: 0, v: 0, late: i * 0.35, next: 1 + i * 1.7, up: false, tilt: 0 });
    }
  }
  private scatter() { for (const w of this.pack.splice(0)) w.m.dispose(); }
  /** Where the wolves are and what they're about, for a check. */
  wolfPack() { return { mood: this.mood, at: this.pack.map((w) => ({ x: w.x, y: w.y, show: w.m.look.show.value })) }; }
  dispose() { for (const m of this.kept) m.dispose(); for (const a of this.list) a.m.dispose(); for (const b of this.jays) b.m.dispose(); for (const r of this.ravens) r.m.dispose(); this.bear?.m.dispose(); for (const w of this.pack) w.m.dispose(); }
}
