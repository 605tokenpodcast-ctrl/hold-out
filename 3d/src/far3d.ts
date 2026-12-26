/**
 * The far country of deep winter, as it's seen in 3D: what the rules' side says is there (../../src/game/far-look.ts), made when you come
 * near it and drawn while it's near. Looks only: nothing here changes a run.
 */
import * as THREE from 'three';
import { ravensOver, yardSigns } from '../../src/game/far-look';
import type { Print } from '../../src/game/critter-spots';
import { YARD_R } from '../../src/sim/balance';
import type { Game } from '../../src/sim/game';
import { yardOf, yardOn } from '../../src/sim/yard';
import type { Animals } from './animals';
import type { Patch } from './contact';
import { YARD } from './flora';
import { Herd } from './herd';
import { S } from './kit';
import type { Land } from './land';
import { isTree, type Plants } from './plants';
import { Ravens } from './ravens3d';
import type { Tracks } from './tracks';
import type { Post } from './ways';
import { Droppings, Trodden, bedIce, heaps, hoofprints, stubs, type Pellet } from './yard3d';

/** Tiles from any of its ground at which the yard is laid into the land: well past where you'd see it. */
const LAID = 60;
/** How far round itself each thing keeps a trail (metres). */
const ROUND: Record<string, number> = { spruce: 0.18, birch: 0.16, snag: 0.18, rocks: 0.75, deadfall: 0.8, bush: 0.3 };

export class FarCountry {
  readonly group = new THREE.Group();
  private yard: { T: Trodden; prints: Print[]; heaps: Pellet[]; parts: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] } | null = null;
  private droppings: Droppings; private ravens: Ravens; private herd: Herd | null = null; private key = '';

  constructor(private g: Game, private land: Land, private plants: Plants, private tracks: Tracks, private animals: Animals, private floor: (x: number, y: number) => number, crowns: () => Iterable<{ x: number; z: number; h: number }>, fog: THREE.Fog) {
    this.droppings = new Droppings(floor); this.ravens = new Ravens(floor, crowns, fog); this.group.add(this.droppings.mesh, this.ravens.mesh);
  }
  private *posts(): Iterable<Post> { for (const p of this.plants.spots.values()) { const r = ROUND[p.o.type]; if (r) yield { x: p.x, z: p.z, r: r * p.s }; } }
  /** Trodden ground (tiles), for the paths painted on it. */
  *trod(): Iterable<number> { if (this.yard) yield* this.yard.T.yard.trod; }

  /** The ground itself, once it has its colours. True if there's more of it than there was. */
  lay(): boolean {
    const g = this.g, yd = !this.yard && yardOn(g) && yardOf(g); if (!yd) return false;
    let off = Infinity; for (const t of yd.trod) off = Math.min(off, Math.hypot(t % g.world.w - g.s.x, Math.floor(t / g.world.w) - g.s.y)); if (off > LAID) return false;
    const posts = [...this.posts()], T = new Trodden(g.world, yd, yardSigns(g.world, g.s.slot), this.land.relief, posts);
    this.land.tread(T); this.plants.tread(T.yard.trod);
    const trees = [...this.plants.spots.values()].filter((p) => T.signs.bitten.has(p.o.id) && isTree(p.o.type)), parts = [bedIce(T, this.floor), stubs(trees)];
    YARD.value.set((yd.x + 0.5) * S, (yd.y + 0.5) * S, (YARD_R + 2.5) * S); this.group.add(...parts);
    this.herd = new Herd(g, this.animals, this.floor, posts); this.group.add(this.herd.group);
    this.yard = { T, prints: hoofprints(T), heaps: heaps(T), parts };
    return true;
  }
  /** `cam`: what the picture's taken from. `hunting`: you've an animal in front of you, and what you see of any is what you can shoot. */
  update(dt: number, cam: THREE.PerspectiveCamera, hunting: boolean) {
    this.herd?.update(dt, hunting, cam); this.ravens.update(dt, ravensOver(this.g), this.g.day, cam);
    const s = this.g.s, key = `${Math.round(s.x / 2)},${Math.round(s.y / 2)},${!!this.yard}`;
    if (key !== this.key) {
      this.key = key;
      this.tracks.tread(this.yard ? [{ kind: 'hoof', len: 0.3, prints: this.yard.prints }] : []);
      this.droppings.lay(this.yard?.heaps ?? [], s.x * S, s.y * S);
    }
  }
  /** The shade under what moves out there. */
  *footing(): Iterable<Patch> { if (this.herd) yield* this.herd.footing(); }
  dispose() {
    this.droppings.dispose(); this.ravens.dispose(); this.herd?.dispose();
    for (const m of this.yard?.parts ?? []) { m.geometry.dispose(); m.material.dispose(); }
    YARD.value.set(0, 0, 0);
  }
}
