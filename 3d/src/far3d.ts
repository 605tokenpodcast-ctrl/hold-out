/**
 * The far country of deep winter, as it's seen in 3D: what the rules' side says is there (../../src/game/far-look.ts), made when you come
 * near it and drawn while it's near. Looks only: nothing here changes a run.
 */
import * as THREE from 'three';
import { ravensOver, runwayPrints, yardSigns } from '../../src/game/far-look';
import type { Print } from '../../src/game/critter-spots';
import { DEEP_SNOW_DAY, YARD_R } from '../../src/sim/balance';
import type { Game } from '../../src/sim/game';
import { hash2 } from '../../src/sim/rng';
import { onRunway, runsWorn, runways } from '../../src/sim/trapline';
import { Tile } from '../../src/sim/world';
import { yardOf, yardOn, type Yard } from '../../src/sim/yard';
import type { Coming } from './ahead';
import type { Animals } from './animals';
import { Creature, beastsReady } from './beasts';
import type { Camp } from './camp';
import type { Patch } from './contact';
import { BODY } from './eye';
import { YARD } from './flora';
import { CUTS, Grooves } from './grooves';
import { Herd } from './herd';
import { S, rand } from './kit';
import type { Land } from './land';
import { isTree, type Plants } from './plants';
import { loadModel } from './models';
import { Ravens } from './ravens3d';
import { Sled, type Puller } from './sled3d';
import type { Tracks } from './tracks';
import { Way, type Post } from './ways';
import { Droppings, Trodden, bedIce, heaps, hoofprints, iceMat, pills, stubMat, stubs, trails, type Pellet } from './yard3d';

/** The season's day from which it's all got ready: no one meets any of it for some days yet. */
const SOON = DEEP_SNOW_DAY - 10;
/** Tiles from any of its ground at which the yard is laid into the land: well past where you'd see it. */
const LAID = 60;
/** Tiles from you to the nearest of a hare's runway within which it's drawn, and how deep it's worn (metres). */
const NEAR = 20, WORN = 0.12;
/** How far a runway strays from its tiles' middles and keeps from a trunk (metres). */
const RUNS = { wander: 0.3, room: 0.16 };
/** Tiles from the yard's middle within which its beds' ice and the bitten twigs are to be made out. */
const CLOSE = 34;
/** How far round itself each thing keeps a trail (metres). */
const ROUND: Record<string, number> = { spruce: 0.18, birch: 0.16, snag: 0.18, rocks: 0.75, deadfall: 0.8, bush: 0.3 };

export class FarCountry {
  readonly group = new THREE.Group();
  private yard: { T: Trodden; prints: Print[]; heaps: Pellet[]; parts: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] } | null = null; private ice = iceMat(); private bitten = stubMat(); private awake = false;
  private droppings: Droppings; private ravens: Ravens; private herd: Herd | null = null; private key = '';
  /** The hares' runways as they lie, each worked out when you first come near it. */
  private runs = new Map<number, { way: Way; prints: Print[]; heaps: Pellet[] }>(); private runsOn = false; readonly worn: Grooves; private sled: Sled;

  constructor(private g: Game, private land: Land, private plants: Plants, private tracks: Tracks, private animals: Animals, camp: Camp, private floor: (x: number, y: number) => number, crowns: () => Iterable<{ x: number; z: number; h: number }>, fog: THREE.Fog,
    private heard?: (x: number, y: number, off: boolean) => void) {
    this.droppings = new Droppings(floor); this.ravens = new Ravens(floor, crowns, fog); this.worn = new Grooves(floor, 700);
    this.sled = new Sled(g, {
      floor, posts: (x, z) => this.postsBy(x, z), solids: () => camp.solids, mats: () => camp.mats, slid: (x, z) => tracks.slid(x, z),
      dry: (x, z) => ![Tile.Deep, Tile.Water, Tile.Creek].includes(g.tileAt(Math.floor(x / S), Math.floor(z / S))),
      shelter: (x, y) => { const st = g.s.structures.find((o) => o.x === x && o.y === y && BODY[o.type]), [dx, dz] = st ? camp.dirOf(st) : [0, 0]; return st ? { dx, dz, ...BODY[st.type] } : null; },
    });
    camp.runway = (x, y) => this.over(x, y);
    this.wake();
  }
  /** The hares' runways are laid again: snow's pushed down for real now, or no longer. */
  relay() { this.key = ''; }
  /** For the browser checks: what's shown, and where the yard is. */
  about() { return { yard: yardOf(this.g), moose: this.herd?.about() ?? [], sled: this.sled.about() }; }
  /** What's sliding along behind you, for its sound. */
  get drags() { return this.sled.drags; }
  /** Your toboggan's in your hands, and so not where it stood. */
  set sledAway(on: boolean) { this.sled.away = on; }
  /** Out of season there's none of it in the world at all. */
  private wake() { if (this.awake || this.g.season < SOON) return; this.awake = true; void loadModel('sled'); this.group.add(this.droppings.mesh, this.ravens.mesh, this.worn.mesh, this.sled.group); }
  private ahead: Coming[] | null = null; private cow: Creature | null = null;
  /** One is kept all the while: their shaders are thrown out with the last of them. */
  private moose = () => ({ root: (this.cow ??= new Creature('moose', true)).root, dispose() {} });
  /** What to make ready before it's first seen (ahead.ts). */
  coming(): Coming[] {
    if (!this.awake) return [];
    const like = (m: THREE.Mesh) => () => { const o = m.clone(); o.visible = true; return { root: new THREE.Group().add(o), dispose() {} }; };
    this.ahead ??= [...[this.worn, this.droppings, this.ravens].map((o) => like(o.mesh)), this.sled.wood().mat, this.ice, like(stubs([{ x: 0, y: 0, z: 0, s: 1, r: 0 }], this.bitten))];
    const sled = this.sled.built(); return [...this.ahead, ...(sled ? [sled] : []), ...(beastsReady('moose') ? [this.moose] : [])];
  }
  private *posts(): Iterable<Post> { for (const p of this.plants.spots.values()) { const r = ROUND[p.o.type]; if (r) yield { x: p.x, z: p.z, r: r * p.s }; } }
  /** Those on the tiles round a place (metres). */
  private postsBy(x: number, z: number): Post[] {
    const g = this.g, out: Post[] = [], tx = Math.floor(x / S), ty = Math.floor(z / S);
    for (let y = ty - 1; y <= ty + 1; y++) for (let X = tx - 1; X <= tx + 1; X++) if (g.inBounds(X, y)) for (const o of g.objIndex.get(g.idx(X, y)) ?? []) { const r = ROUND[o.type], p = r && this.plants.spots.get(o.id); if (r && p) out.push({ x: p.x, z: p.z, r: r * p.s }); }
    return out;
  }
  /** Trodden ground (tiles), for the paths painted on it. */
  *trod(): Iterable<number> { if (this.yard) yield* this.yard.T.yard.trod; }

  /** The ground itself, once it has its colours: a part of the work each time it's asked, so you don't feel it as you walk, or all of it if you begin there. True when there's more of it than there was. */
  lay(): boolean {
    const g = this.g, first = !this.asked, yd = !this.yard && yardOn(g) && yardOf(g); this.asked = true; if (!yd) return false;
    if (!this.laying) {
      let off = Infinity; for (const t of yd.trod) off = Math.min(off, Math.hypot(t % g.world.w - g.s.x, Math.floor(t / g.world.w) - g.s.y)); if (off > LAID) return false;
      this.laying = this.parts(yd);
    }
    while (!this.laying.next().done) if (!first) return false;
    this.laying = null; return true;
  }
  private asked = false; private laying: Generator<void> | null = null;
  private *parts(yd: Yard): Generator<void> {
    const g = this.g, posts = [...this.posts()], ways = trails(g.world, yd, posts); yield;
    const T = new Trodden(g.world, yd, yardSigns(g.world, g.s.slot), this.land.relief, posts, ways); yield;
    const prints = hoofprints(T), dung = heaps(T); yield;
    this.land.tread(T); this.clear(T.yard.trod);
    const trees = [...this.plants.spots.values()].filter((p) => T.signs.bitten.has(p.o.id) && isTree(p.o.type)), parts = [bedIce(T, this.floor, this.ice), stubs(trees, this.bitten)];
    YARD.value.set((yd.x + 0.5) * S, (yd.y + 0.5) * S, (YARD_R + 2.5) * S); this.group.add(...parts);
    this.herd = new Herd(g, this.animals, this.floor, posts, this.heard); this.group.add(this.herd.group);
    this.yard = { T, prints, heaps: dung, parts };
  }
  /** Ground they've trodden: nothing small stands on it, and no snow lies heaped. */
  private bare = new Set<number>(); private clear(more: Iterable<number>) { for (const t of more) this.bare.add(t); this.plants.tread(this.bare); }
  /** The hares' runways near you. */
  private near() {
    const g = this.g, s = g.s; if (!this.runsOn) return [];
    return runways(g.world, s.slot).lines.map((line, i) => ({ i, off: Math.min(...line.map((p) => Math.hypot(p.x + 0.5 - s.x, p.y + 0.5 - s.y))) })).filter((q) => q.off < NEAR).sort((a, b) => a.off - b.off).map((q) => this.run(q.i));
  }
  /** One of them, as it lies. */
  private run(i: number) {
    const w = this.g.world, line = runways(w, this.g.s.slot).lines[i], had = this.runs.get(i); if (had) return had;
    const seed = hash2(w.seed ^ 0x4a4e, i), about = line.flatMap((p) => this.postsBy((p.x + 0.5) * S, (p.y + 0.5) * S)), way = new Way(line, [...new Map(about.map((p) => [`${p.x},${p.z}`, p])).values()], RUNS, seed), run = { way, prints: runwayPrints(line).map((p) => way.carry(p, 0.2)), heaps: pills(way, seed) };
    this.runs.set(i, run); return run;
  }
  /** Where one goes over a tile, for a snare to stand across it. */
  private over(x: number, y: number) {
    if (!onRunway(this.g, x, y)) return null;
    const { way } = this.run(runways(this.g.world, this.g.s.slot).lines.findIndex((l) => l.some((p) => p.x === x && p.y === y))), X = (x + 0.5) * S, Z = (y + 0.5) * S; let best = 0, d = Infinity;
    way.at.forEach((p, i) => { const q = Math.hypot(p.x - X, p.z - Z); if (q < d) { d = q; best = i; } }); const { dx, dz } = way.way(best);
    return { ...way.at[best], turn: Math.atan2(dx, dz) };
  }
  /** `cam`: what the picture's taken from. `me`: you, on the end of a line. `hunting`: you've an animal in front of you, and what you see of any is what you can shoot. */
  update(dt: number, cam: THREE.PerspectiveCamera, me: Puller, hunting: boolean) {
    this.wake(); this.herd?.update(dt, hunting, cam); this.ravens.update(dt, ravensOver(this.g), this.g.day, cam); this.sled.update(dt, me, cam);
    if (!this.runsOn && runsWorn(this.g)) { this.runsOn = true; this.clear(runways(this.g.world, this.g.s.slot).on); }
    const s = this.g.s, key = `${Math.round(s.x / 2)},${Math.round(s.y / 2)},${!!this.yard},${this.runsOn}`;
    if (key !== this.key) {
      this.key = key;
      const runs = this.near();
      if (this.yard) for (const m of this.yard.parts) m.visible = Math.hypot(YARD.value.x / S - s.x, YARD.value.y / S - s.y) < CLOSE;
      this.tracks.tread([...(this.yard ? [{ kind: 'hoof' as const, len: 0.3, prints: this.yard.prints }] : []), ...runs.map((r) => ({ kind: 'hare' as const, len: 0.3, prints: r.prints }))]);
      this.droppings.lay([...(this.yard?.heaps ?? []), ...runs.flatMap((r) => r.heaps)], s.x * S, s.y * S);
      this.worn.lay(runs.map((r) => ({ ...CUTS.hare, at: r.way.at.map((p, i, all) => ({ ...p, deep: WORN * Math.min(1, i / 5, (all.length - 1 - i) / 5) })) })));
    }
  }
  /** The shade under what moves out there. */
  *creatures(): Iterable<Creature> { if (this.herd) yield* this.herd.creatures(); }
  *footing(): Iterable<Patch> { if (this.herd) yield* this.herd.footing(); yield* this.sled.footing(); }
  dispose() {
    this.droppings.dispose(); this.ravens.dispose(); this.herd?.dispose(); this.worn.dispose(); this.sled.dispose();
    for (const m of this.yard?.parts ?? []) m.geometry.dispose();
    this.ice.dispose(); this.bitten.dispose(); this.cow?.dispose();
    YARD.value.set(0, 0, 0);
  }
}
