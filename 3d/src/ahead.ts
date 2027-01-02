/**
 * Shaders made before they're needed. What isn't there yet when a run starts (a campfire, a roof, the inside of a cabin) used to stop the
 * picture when it first showed, while the graphics card made its shaders and took in its pictures: for a second and more at a cabin's door.
 * So a speck of everything camp is made of is asked for early on, one thing at a time, and the card gets it ready while the game goes on, or behind the title screen (warm.ts).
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
/** How many may go now. `slow`: those on their way for longer than SOON, which are really being made; `fresh`: those just sent; `kept`: how many of the last eight were there in no time. A browser doesn't keep all of them, so one that's being made among many kept holds up none of the others. */
export const may = (most: number, slow: number, fresh: number, kept: number) => (kept < 3 ? most - slow - fresh : slow < most ? most * 6 - fresh : 0);
const limits = new WeakMap<object, (most: number, playing: boolean) => void>();
/** Says whether `r`'s picture is being played in: fewer are made at once then. */
export const playedIn = (r: THREE.WebGLRenderer, playing: boolean) => limits.get(r.getContext())?.(room(playing), playing);
const firsts = new WeakMap<object, (all: Iterable<WebGLProgram>) => void>();
/** These are wanted in the picture: of all that wait their turn, they go first. */
export const hurry = (r: THREE.WebGLRenderer, all: Iterable<WebGLProgram>) => firsts.get(r.getContext())?.(all);
/**
 * Hands the graphics card its shaders a few at a time, first come first served while somebody plays, but for one that's wanted on the spot. While a run waits for all of them the longest
 * go first: the ground's alone takes a PC ten seconds and more, and sent near the end it kept all the others' time waiting for it.
 * Those a browser has kept from an earlier visit are there in no time: while some of the last few were, many more go at once.
 * (three.js asks for a shader and goes on. Later it asks whether that's ready, or for something only a finished one can tell.)
 */
export function inTurn(gl: WebGL2RenderingContext) {
  if (!gl.getExtension(ASIDE)) return; // made on the spot, as they're asked for
  const DONE = 0x91b1, queue = new Set<WebGLProgram>(), at = new Map<WebGLProgram, number>(), { linkProgram, getProgramParameter, deleteProgram, useProgram } = gl; let most = room(false), waited = true, last: boolean[] = [], timer: ReturnType<typeof setTimeout> | 0 = 0;
  const send = (p: WebGLProgram) => { queue.delete(p); long.delete(p); eager.delete(p); at.set(p, performance.now()); linkProgram.call(gl, p); };
  const on = () => {
    timer = 0; if (gl.isContextLost()) { queue.clear(); at.clear(); return; }
    const t = performance.now(); for (const [p, from] of at) if (getProgramParameter.call(gl, p, DONE)) { at.delete(p); last = [...last.slice(-7), t - from < SOON]; }
    const slow = [...at.values()].filter((from) => t - from > SOON).length; let n = may(most, slow, at.size - slow, last.filter(Boolean).length);
    for (const p of waited && n > 0 && n < queue.size ? [...queue].sort((a, b) => +eager.has(b) - +eager.has(a) || long.get(b)! - long.get(a)!) : queue) { if (n-- <= 0) break; send(p); }
    if (queue.size) timer = setTimeout(on, 4);
  };
  const long = new Map<WebGLProgram, number>(), eager = new Set<WebGLProgram>(), lengthOf = (p: WebGLProgram) => (gl.getAttachedShaders(p) ?? []).reduce<number>((n, s) => n + (gl.getShaderSource(s)?.length ?? 0), 0);
  const first = <A extends unknown[], R>(f: (p: WebGLProgram, ...a: A) => R) => (p: WebGLProgram, ...a: A): R => { if (queue.has(p)) send(p); return f.call(gl, p, ...a); };
  gl.linkProgram = (p) => { long.set(p, lengthOf(p)); queue.add(p); if (timer) return; if (waited) timer = setTimeout(on, 0); else on(); }; // (what's asked for in one breath is looked at together)
  gl.getProgramParameter = (p: WebGLProgram, k: number): unknown => { if (queue.has(p)) { if (k === DONE) return false; send(p); } return getProgramParameter.call(gl, p, k); };
  gl.deleteProgram = (p) => { if (p) { queue.delete(p); at.delete(p); long.delete(p); eager.delete(p); } deleteProgram.call(gl, p); };
  gl.useProgram = (p) => { if (p && queue.has(p)) send(p); useProgram.call(gl, p); };
  gl.getProgramInfoLog = first(gl.getProgramInfoLog); gl.getUniformLocation = first(gl.getUniformLocation); gl.getAttribLocation = first(gl.getAttribLocation);
  gl.getActiveUniform = first(gl.getActiveUniform); gl.getActiveAttrib = first(gl.getActiveAttrib); gl.getUniformBlockIndex = first(gl.getUniformBlockIndex);
  limits.set(gl, (n, playing) => { most = n; waited = !playing; });
  firsts.set(gl, (all) => { const some = [...all].filter((p) => queue.delete(p)), rest = [...queue]; queue.clear(); for (const p of some) eager.add(p); for (const p of [...some, ...rest]) queue.add(p); });
}
/** What's kept out of sight till its shaders are made, or till it has waited long enough. */
export class Veils {
  private all: { of: THREE.Layers; was: number; for: { isReady(): boolean }[]; till: number }[] = [];
  /** (A thing may come up twice, for its material may be there in two kinds: how it was before the first time is how it was.) */
  put(of: THREE.Layers, wants: { isReady(): boolean }[], till: number) { const had = this.all.find((v) => v.of === of); if (had) had.for.push(...wants); else { this.all.push({ of, was: of.mask, for: [...wants], till }); of.mask = 0; } }
  /** Shows what has all it waited for. */
  lift(now: number) { if (this.all.length) this.all = this.all.filter((v) => { if (v.till > now && v.for.some((p) => !p.isReady())) return true; v.of.mask = v.was; return false; }); }
  /** Shows all of it, `but` these. */
  clear(but?: ReadonlySet<THREE.Layers>) { const all = this.all; this.all = all.filter((v) => but?.has(v.of)); for (const v of all) if (!but?.has(v.of)) v.of.mask = v.was; }
}
/** Something to draw once. */
interface Speck { root: THREE.Object3D; dispose(): void }
/** One thing in a speck, and whether the speck can go once it's drawn. */
interface Part { part: THREE.Object3D; of: Speck; last: boolean }
/** A material to make a speck of, or how to make something whose shape matters to its shaders. */
export type Coming = THREE.Material | (() => Speck);
const speckOf = (m: THREE.Material): Speck => { const root = new Build().box(m, [0, 0, 0], [0.02, 0.02, 0.02]).group(); return { root, dispose() { for (const o of root.children) (o as THREE.Mesh).geometry.dispose(); } }; };
/** Everything drawn in it, out of sight till its turn; what hangs on another comes before that one. */
const partsOf = (root: THREE.Object3D) => { const all: THREE.Object3D[] = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite) { all.unshift(o); o.frustumCulled = false; o.layers.disableAll(); } }); return all; };

export class Ahead {
  private done = new Set<Coming>(); private made: Part[] = []; private asked: Part[] = []; private shown: Speck | null = null; private work = this.go();
  private eye!: THREE.Camera; private under!: THREE.Vector3; private still = false;

  /**
   * `all`: what there is by now, soonest needed first. `lamps`: the lights left out of the sums while none is lit; a shader is made for the number of lights, so there are two of everything.
   * `atOnce`: how many things may be in the making together. More than one only where nobody plays (warm.ts), and then without a rest between them.
   */
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private lamps: THREE.Light[], private all: () => Iterable<Coming>, private atOnce = 1) { }
  /** Whether there's anything still to ask for, or to draw. */
  get busy() { return this.asked.length + this.made.length > 0 || [...this.all()].some((m) => !this.done.has(m)); }

  /** Takes these first, for someone else to ask for, by any light: they're drawn with in their turn here. */
  first(some: Coming[]): THREE.Object3D[] {
    const mine: Part[] = []; for (const m of some) { if (this.done.has(m)) continue; this.done.add(m); mine.push(...this.taken(m)); }
    this.asked.push(...mine); return mine.map((p) => p.part);
  }
  /** Just before a picture of the world is drawn, `dt` seconds after the last. `under`: a place that the ground hides. `still`: nothing moves that would show a late picture. */
  step(dt: number, eye: THREE.Camera, under: THREE.Vector3, still: boolean) { this.eye = eye; this.under = under; this.still = still; if (this.r.extensions.has(ASIDE)) this.work.next(dt); }
  /** Just after it: the speck was there for that picture alone, not for the lake's (mirror.ts). */
  out() { this.shown?.root.removeFromParent(); }

  /**
   * A picture is drawn at each `yield`. Asking stops nothing, so it goes on while you walk: who's on the way all the time would meet his first campfire with nothing made, and stand
   * before a still picture for seconds. Drawing with what has come waits till you stand.
   */
  private *go(): Generator<void, never, number> {
    for (let t = EVERY; ; t = this.atOnce > 1 ? 0 : EVERY) {
      do t -= yield; while (t > 0);
      const coming = this.coming(); // (one at a time each is drawn before the next is asked for, if you stand; many at once, when all have come)
      if (coming === 0 && this.still && this.asked.length && (this.atOnce === 1 || !this.more())) { yield* this.draw(this.asked.shift()!); if (this.asked.length) { t = EVERY / 4; continue; } }
      if (coming < this.atOnce && this.more()) { const p = this.made.shift()!; this.ask(p.part); this.asked.push(p); }
    }
  }
  private *draw({ part, of, last }: Part): Generator<void, void, number> {
    this.shown = of; part.layers.enable(0); this.put(of.root); yield;
    while (!this.known()) yield; // (by lamplight all else in sight is drawn so too)
    if (!this.lamps[0].visible) { this.light(true); this.put(of.root); yield; } // lamps that are out add nothing to the picture
    part.layers.disableAll(); this.out(); this.shown = null; if (last) of.dispose();
  }
  /** Whether a part lies ready to be asked for; the next thing is taken to pieces for it. */
  private more(): boolean {
    while (!this.made.length) { const m = this.next(); if (!m) return false; this.made.push(...this.taken(m)); }
    return true;
  }
  private taken(m: Coming): Part[] { const of = typeof m === 'function' ? m() : speckOf(m), all = partsOf(of.root); if (!all.length) of.dispose(); return all.map((part, i) => ({ part, of, last: i === all.length - 1 })); }
  private next(): Coming | null { for (const m of this.all()) if (!this.done.has(m)) { this.done.add(m); return m; } return null; }
  private light(on: boolean) { for (const l of this.lamps) l.visible = on; }
  /** Whether everything in sight can be drawn by lamplight: what's just been built may have its shaders by day alone. */
  known: () => boolean = () => true;
  /** Told of each thing as it's asked for: it has pictures too. */
  gave: (part: THREE.Object3D) => void = () => { };
  private ask(part: THREE.Object3D) { this.gave(part); const lit = this.lamps[0].visible; for (const on of [!lit, lit]) { this.light(on); this.r.compile(part, this.eye, this.scene); } }
  private coming() { return (this.r.info.programs as unknown as { isReady(): boolean }[]).reduce((n, p) => n + +!p.isReady(), 0); }
  private put(root: THREE.Object3D) { root.position.copy(this.under); this.scene.add(root); }
  /** The graphics card was taken away and is back, without the shaders it had. */
  again() { this.done.clear(); }
  dispose() { this.out(); for (const { of } of [...this.asked.splice(0), ...this.made.splice(0)]) of.dispose(); this.shown?.dispose(); this.shown = null; }
}
