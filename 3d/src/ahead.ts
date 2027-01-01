/**
 * Shaders made before they're needed. What isn't there yet when a run starts (a campfire, a roof, the inside of a cabin) used to stop the
 * picture when it first showed, while the graphics card made its shaders and took in its pictures: for a second and more at a cabin's door.
 * So a speck of everything camp is made of is asked for early on, one thing at a time, and the card gets it ready while the game goes on.
 * Once it's ready the speck is drawn, deep under the ground, because a driver finishes a shader only at its first use.
 * Only where the browser says it makes shaders on the side: nearly all on Windows, Macs and iPhones. Most on Android don't, nor Firefox, nor
 * a computer without a graphics card; there, asking early would stop the picture just the same, for things that may never come.
 */
import * as THREE from 'three';
import { Build } from './kit';

/** Seconds from one thing to the next: far enough apart that a slow device keeps its pace (pace.ts) while they're made. */
export const EVERY = 1;
export const ASIDE = 'KHR_parallel_shader_compile';
/** What the graphics card is called, where the browser tells. */
export const cardOf = (r: THREE.WebGLRenderer) => (r.extensions.has('WEBGL_debug_renderer_info') ? String(r.getContext().getParameter(0x9246)) : ''); // UNMASKED_RENDERER_WEBGL
/** How many shaders may be in the making at once. A computer gives them every core it has: the game would get none, nor the browser, which draws the page with shaders of its own. */
export const room = (playing: boolean, cores = navigator.hardwareConcurrency || 4) => (playing ? Math.max(1, Math.min(4, Math.round(cores / 3))) : Math.max(2, cores - 2));
/** Made within so many ms, one was kept from before. */
const SOON = 90;
const TRY = typeof localStorage === 'undefined' ? '' : localStorage.getItem('holdout3d.try') ?? '';
export const mark = (n: string) => { const w = window as unknown as { __m?: [string, number][] }; (w.__m ??= []).push([n, Math.round(performance.now())]); };
export { TRY };
/** How many may go now. `slow`: those on their way for longer than SOON, which are really being made; `fresh`: those just sent; `kept`: how many of the last eight were there in no time. A browser doesn't keep all of them, so one that's being made among many kept holds up none of the others. */
export const may = (most: number, slow: number, fresh: number, kept: number) => (kept < 3 ? most - slow - fresh : slow < most ? most * 6 - fresh : 0);
const limits = new WeakMap<object, (most: number) => void>();
/** Says whether `r`'s picture is being played in: fewer are made at once then. */
export const playedIn = (r: THREE.WebGLRenderer, playing: boolean) => limits.get(r.getContext())?.(room(playing));
/**
 * Hands the graphics card its shaders a few at a time, first come first served, but for one that's wanted on the spot.
 * Those a browser has kept from an earlier visit are there in no time: while some of the last few were, many more go at once.
 * (three.js asks for a shader and goes on. Later it asks whether that's ready, or for something only a finished one can tell.)
 */
export function inTurn(gl: WebGL2RenderingContext) {
  if (!gl.getExtension(ASIDE)) return; // made on the spot, as they're asked for
  const DONE = 0x91b1, queue = new Set<WebGLProgram>(), at = new Map<WebGLProgram, number>(), { linkProgram, getProgramParameter, deleteProgram, useProgram } = gl; let most = room(false), last: boolean[] = [], timer: ReturnType<typeof setTimeout> | 0 = 0;
  const send = (p: WebGLProgram) => { queue.delete(p); at.set(p, performance.now()); linkProgram.call(gl, p); };
  const on = () => {
    timer = 0; if (gl.isContextLost()) { queue.clear(); at.clear(); return; }
    const t = performance.now(); for (const [p, from] of at) if (getProgramParameter.call(gl, p, DONE)) { at.delete(p); last = [...last.slice(-7), t - from < SOON]; }
    const slow = [...at.values()].filter((from) => t - from > SOON).length; let n = TRY === 'e' || TRY === 'd' ? 999 : TRY === 'a' ? (slow === 0 && last.slice(-3).filter(Boolean).length === 3 ? most * 6 : most) - at.size : may(most, slow, at.size - slow, last.filter(Boolean).length);
    for (const p of queue) { if (n-- <= 0) break; send(p); }
    if (queue.size) timer = setTimeout(on, 4);
  };
  const first = <A extends unknown[], R>(f: (p: WebGLProgram, ...a: A) => R) => (p: WebGLProgram, ...a: A): R => { if (queue.has(p)) send(p); return f.call(gl, p, ...a); };
  gl.linkProgram = (p) => { queue.add(p); if (!timer) on(); };
  gl.getProgramParameter = (p: WebGLProgram, k: number): unknown => { if (queue.has(p)) { if (k === DONE) return false; send(p); } return getProgramParameter.call(gl, p, k); };
  gl.deleteProgram = (p) => { if (p) { queue.delete(p); at.delete(p); } deleteProgram.call(gl, p); };
  gl.useProgram = (p) => { if (p && queue.has(p)) send(p); useProgram.call(gl, p); };
  gl.getProgramInfoLog = first(gl.getProgramInfoLog); gl.getUniformLocation = first(gl.getUniformLocation); gl.getAttribLocation = first(gl.getAttribLocation);
  gl.getActiveUniform = first(gl.getActiveUniform); gl.getActiveAttrib = first(gl.getActiveAttrib); gl.getUniformBlockIndex = first(gl.getUniformBlockIndex);
  limits.set(gl, (n) => { most = n; });
}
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
  step(dt: number, eye: THREE.Camera, under: THREE.Vector3, still: boolean) { this.eye = eye; this.under = under; this.still = still; if (this.r.extensions.has(ASIDE)) this.work.next(dt); }
  /** Just after it: the speck was there for that picture alone, not for the lake's (mirror.ts). */
  out() { this.speck?.root.removeFromParent(); }

  /** A picture is drawn at each `yield`. */
  private *go(): Generator<void, never, number> {
    for (;;) {
      yield* this.rest();
      for (let m = this.next(); m; m = this.next()) {
        const { root } = this.speck = typeof m === 'function' ? m() : speckOf(m);
        for (const part of partsOf(root)) {
          this.ask(part); do yield* this.rest(); while (!this.ready());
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
  private ready() { return (this.r.info.programs as unknown as { isReady(): boolean }[]).every((p) => p.isReady()); }
  private put(root: THREE.Object3D) { root.position.copy(this.under); this.scene.add(root); }
  /** The graphics card was taken away and is back, without the shaders it had. */
  again() { this.done.clear(); }
  dispose() { this.out(); this.speck?.dispose(); this.speck = null; }
}
