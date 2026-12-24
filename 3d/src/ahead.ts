/**
 * Shaders made before they're needed. What isn't there yet when a run starts (a campfire, a roof, the inside of a cabin) used to stop the
 * picture when it first showed, while the graphics card made its shaders and took in its pictures: for a second and more at a cabin's door.
 * So a speck of everything camp is made of is asked for early on, one thing at a time, and the card gets it ready while the game goes on.
 * A little later the speck is drawn once, deep under the ground, because a driver finishes a shader only at its first use.
 */
import * as THREE from 'three';
import { Build } from './kit';

/** Seconds from one thing to the next: far enough apart that a slow device keeps its pace (pace.ts) while they're made. */
export const EVERY = 1;
/** Something to draw once. */
interface Speck { root: THREE.Object3D; dispose(): void }
/** A material to make a speck of, or how to make something whose shape matters to its shaders. */
export type Coming = THREE.Material | (() => Speck);
const speckOf = (m: THREE.Material): Speck => { const root = new Build().box(m, [0, 0, 0], [0.02, 0.02, 0.02]).group(); return { root, dispose() { for (const o of root.children) (o as THREE.Mesh).geometry.dispose(); } }; };
/** Everything drawn in it, out of sight till its turn; what hangs on another comes before that one. */
const partsOf = (root: THREE.Object3D) => { const all: THREE.Object3D[] = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { all.unshift(o); o.frustumCulled = false; o.layers.disableAll(); } }); return all; };

export class Ahead {
  private done = new Set<Coming>(); private speck: Speck | null = null; private work = this.go();
  private eye!: THREE.Camera; private under!: THREE.Vector3; private still = false;

  /** `all`: what there is by now, soonest needed first. `lamps`: the lights left out of the sums while none is lit; a shader is made for the number of lights, so there are two of everything. */
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private lamps: THREE.Light[], private all: () => Iterable<Coming>) { }

  /** Just before a picture of the world is drawn, `dt` seconds after the last. `under`: a place that the ground hides. `still`: nothing moves that would show a late picture. */
  step(dt: number, eye: THREE.Camera, under: THREE.Vector3, still: boolean) { this.eye = eye; this.under = under; this.still = still; this.work.next(dt); }
  /** Just after it: the speck was there for that picture alone, not for the lake's (mirror.ts). */
  out() { this.speck?.root.removeFromParent(); }

  /** A picture is drawn at each `yield`. */
  private *go(): Generator<void, never, number> {
    for (;;) {
      yield* this.rest();
      for (let m = this.next(); m; m = this.next()) {
        const { root } = this.speck = typeof m === 'function' ? m() : speckOf(m);
        for (const part of partsOf(root)) {
          this.ask(part); yield* this.rest();
          part.layers.enable(0); this.put(root); yield;
          if (!this.lamps[0].visible) { this.light(true); this.put(root); yield; } // lamps that are out add nothing to the picture
          part.layers.disableAll();
        }
        this.dispose();
      }
    }
  }
  private *rest(): Generator<void, void, number> { for (let t = EVERY; t > 0 || !this.still; t -= yield); }
  private next(): Coming | null { for (const m of this.all()) if (!this.done.has(m)) { this.done.add(m); return m; } return null; }
  private light(on: boolean) { for (const l of this.lamps) l.visible = on; }
  private ask(part: THREE.Object3D) { const lit = this.lamps[0].visible; for (const on of [!lit, lit]) { this.light(on); this.r.compile(part, this.eye, this.scene); } }
  private put(root: THREE.Object3D) { root.position.copy(this.under); this.scene.add(root); }
  /** The graphics card was taken away and is back, without the shaders it had. */
  again() { this.done.clear(); }
  dispose() { this.out(); this.speck?.dispose(); this.speck = null; }
}
