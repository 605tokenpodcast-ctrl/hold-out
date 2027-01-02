/**
 * Stands in for Phaser when the shared interface (../../src/ui/ui.ts) starts a game: it makes the
 * canvas and the WebGL renderer, runs the frame loop, and hands both to the 3D world.
 */
import * as THREE from 'three';
import { view } from '../../src/game/textures';
import { Backlog, STRONG, pace } from './pace';
import { U, plainly } from './kit';
import { Awake } from './awake';
import { bits } from './bits';
import { cardOf, inTurn } from './ahead';
import './tone';

export interface World {
  init(data: unknown): void;
  create(renderer: THREE.WebGLRenderer): void;
  /** The same a bit at a time. */
  raise?(renderer: THREE.WebGLRenderer): Generator<void, void, void>;
  /** Whether it's all there. */
  up?: boolean;
  resize(w: number, h: number): void;
  /** The graphics card lost all it was given and is back: what's drawn only once has to be drawn again. */
  restored(): void;
  frame(ms: number): void;
  /** Whether to let a picture go by, as its shaders are still being made. */
  waits?(): boolean;
  /** Whether shaders are being made on the side: how long pictures take then says nothing of the device. */
  settling?(): boolean;
  making?(): boolean;
  destroy(): void;
}

interface Config { parent: string }

/**
 * Keeps every shader `r` has made till the run is over, called after each frame. three.js throws a shader away with the last thing painted
 * with it, so the next moose to come by, or your next time indoors, stopped the picture while its shaders were made all over again.
 */
export function shaderKeeper(r: THREE.WebGLRenderer): () => void {
  let n = 0, was: unknown = null;
  return () => { const all = r.info.programs!; if (all !== was) { was = all; n = 0; } for (; n < all.length; n++) all[n].usedTimes++; }; // (a card that was lost comes back with a new list)
}

/**
 * three.js knows a shader written by hand by a number, which it forgets with the last material that has that code: the next run's, the same to the letter, would be made all over again.
 * So whatever of them is asked for has a stand-in that's never let go, with nothing of the world in it.
 */
export function holdCode(r: THREE.WebGLRenderer) {
  const held = new Set<string>(), ask = r.compile;
  r.compile = (what, eye, scene = null) => {
    const all = ask.call(r, what, eye, scene);
    what.traverse((o) => {
      const own = o as THREE.Mesh, m = own.material as THREE.ShaderMaterial | undefined; if (!m?.isShaderMaterial) return;
      const code = m.vertexShader + m.fragmentShader; if (held.has(code)) return; held.add(code);
      own.material = Object.assign(Object.create(Object.getPrototypeOf(m) as object) as THREE.ShaderMaterial, m, { uniforms: Object.fromEntries(Object.keys(m.uniforms).map((k) => [k, { value: null }])), _listeners: {} });
      try { ask.call(r, { traverse: (f: (q: THREE.Object3D) => void) => { f(o); }, traverseVisible() { /* no lights of its own */ } } as unknown as THREE.Object3D, eye, scene ?? what as THREE.Scene); } finally { own.material = m; }
    });
    return all;
  };
}
/**
 * How sharp a picture stays where it's seen at a slant, as the ground ahead of you is. Ours ask for four looks along the slant, which a phone can afford; a card that's known to be strong takes
 * sixteen, and the needles and stones keep their edges right out to where they're too small to see. Told to the card as each picture is sent, so no picture has to know what it will be drawn on.
 */
export function sharpen(r: THREE.WebGLRenderer, strong = STRONG.test(cardOf(r))) {
  if (!strong || !r.extensions.has('EXT_texture_filter_anisotropic')) return;
  const gl = r.getContext() as WebGL2RenderingContext, most = r.capabilities.getMaxAnisotropy(), tell = gl.texParameterf, SLANT = 0x84fe;
  gl.texParameterf = (kind, what, v) => tell.call(gl, kind, what, what === SLANT && v >= 4 ? most : v);
}
/** The canvas, what draws on it, and what keeps its shaders. */
export interface Easel { canvas: HTMLCanvasElement; renderer: THREE.WebGLRenderer; keep: () => void }
function easel(): Easel {
  const canvas = document.createElement('canvas'); canvas.id = 'view3d';
  // Nothing of the page behind may show through: leaves write how much of a pixel they cover, and three.js always asks for a see-through canvas, which left dark specks on every tree.
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  const renderer = new THREE.WebGLRenderer({ canvas, ...(context && { context }), antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.type = THREE.PCFShadowMap;
  const plainShadows = () => { const shade = renderer.shadowMap as unknown as { render(...a: unknown[]): void }, cast = shade.render; shade.render = (...a) => plainly(() => cast.apply(shade, a)); };
  // A shader may look at so many pictures in each of its two halves, and three counts both against what one may: it warned of every draw where the ground's corners ask how far the crowns shade them (canopy.ts).
  const allPictures = () => { renderer.capabilities.maxTextures = renderer.getContext().getParameter(0x8b4d) as number; }; // MAX_COMBINED_TEXTURE_IMAGE_UNITS
  const anew = () => { plainShadows(); allPictures(); }; anew(); canvas.addEventListener('webglcontextrestored', anew); // (its shadows and what it knows of the card are made anew then)
  renderer.debug.checkShaderErrors = navigator.webdriver; // (asked of each shader at its first use, it's half a dozen waits for an answer: our checks in a browser ask, players' browsers don't)
  sharpen(renderer); holdCode(renderer); inTurn(renderer.getContext() as WebGL2RenderingContext);
  return { canvas, renderer, keep: shaderKeeper(renderer) };
}
/**
 * Shaders belong to the canvas they were made on, and they're most of the wait for a run. So the canvas is kept from one run to the next, and the title
 * screen has one that's getting its shaders ready already (./warm.ts): `lend` has it back from there, whatever it was at.
 */
let spare: Easel | null = null, lent: (() => Easel | null) | null = null;
export const lend = (back: (() => Easel | null) | null) => { lent = back; };
export function takeEasel(): Easel {
  const had = lent?.() ?? spare; lent = spare = null;
  if (had && !had.renderer.getContext().isContextLost()) return had;
  had?.renderer.dispose(); return easel();
}
/** Puts it away till it's wanted, as small as it goes. */
export function putBack(e: Easel) { if (spare && spare !== e) { spare.renderer.dispose(); spare.renderer.forceContextLoss(); } spare = e; e.renderer.setAnimationLoop(null); e.renderer.setPixelRatio(1); e.renderer.setSize(1, 1); e.canvas.remove(); }

class Game {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  private easel = takeEasel();
  private world: World | null = null;
  private dead = false;
  private last = 0;
  /** Set by browser checks to step frames by hand. */
  hold = false;
  private gl: WebGL2RenderingContext;
  private backlog: Backlog<WebGLSync>;
  private keepShaders: () => void;

  constructor(cfg: Config) {
    ({ canvas: this.canvas, renderer: this.renderer, keep: this.keepShaders } = this.easel); this.canvas.style.opacity = '';
    document.getElementById(cfg.parent)!.appendChild(this.canvas);
    const gl = this.renderer.getContext(); U.soft.value = gl.getParameter(gl.SAMPLES) >= 4 ? 1 : 0;
    this.gl = gl as WebGL2RenderingContext;
    this.backlog = new Backlog((m) => this.gl.getSyncParameter(m, this.gl.SYNC_STATUS) !== this.gl.UNSIGNALED, (m) => this.gl.deleteSync(m));
    // A phone may take the graphics card from a game left in the background. three.js sends everything again once it's back, but what was drawn once and kept is gone.
    this.canvas.addEventListener('webglcontextrestored', this.back);
    this.fit();
    pace.begins(); pace.changed = () => this.refit();
    // A phone that's turned may say so before it knows its new size, and nothing more once it does, which would leave the picture squeezed. So the canvas's own place is watched too.
    if (typeof ResizeObserver !== 'undefined') { this.watch = new ResizeObserver(() => { if (window.innerWidth !== this.was[0] || window.innerHeight !== this.was[1]) this.refit(); }); this.watch.observe(this.canvas.parentElement!); }
  }
  private was = [0, 0]; private watch: ResizeObserver | null = null; private awake = new Awake();
  private refit() { this.fit(); if (this.world?.up !== false) this.world?.resize(window.innerWidth, window.innerHeight); }

  private back = () => { if (this.world?.up !== false) this.world?.restored(); };

  readonly scene = {
    add: (_name: string, W: new () => World, _start: boolean, data: unknown) => {
      const w = new W();
      this.world = w;
      w.init(data);
      if (w.raise) bits(w.raise(this.renderer), 12, () => !this.dead, () => { if (!this.dead) this.begin(w); }); else { w.create(this.renderer); this.begin(w); }
    },
  };
  private begin(w: World) {
      w.resize(window.innerWidth, window.innerHeight);
      this.last = performance.now();
      // With the graphics gone the world waits: nobody should freeze or walk onto thin ice behind a black screen.
      this.renderer.setAnimationLoop((t) => { if (this.hold || this.gl.isContextLost()) return; if (w.waits?.()) { this.last = t; this.keepShaders(); return; } if (pace.skip(t - this.last) || this.backlog.behind(t)) return; this.step(t); this.mark(t); });
  }

  /** Phaser's names, called by the shared interface when the window or the sharpness changes. */
  readonly scale = {
    setZoom: (_z: number) => { /* the renderer keeps the pixel ratio itself */ },
    resize: (_w: number, _h: number) => this.refit(),
  };

  private fit() {
    this.was = [window.innerWidth, window.innerHeight]; this.renderer.setPixelRatio(pace.ratio(view.dpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  /** Marks the end of a frame, to see when the graphics chip gets there. */
  private mark(t: number) {
    if (this.dead) return;
    const m = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (m) this.backlog.add(t, m);
  }

  step(t: number) {
    if (this.dead || !this.world || this.world.up === false) return;
    const ms = Math.max(0, t - this.last);
    this.last = t;
    if (!this.hold && !this.world.settling?.()) pace.tick(ms, this.world.making?.());
    this.world.frame(ms); this.keepShaders();
  }

  destroy(_removeCanvas?: boolean) {
    if (this.dead) return;
    this.dead = true;
    pace.changed = null; this.watch?.disconnect(); this.awake.stop();
    this.renderer.setAnimationLoop(null);
    this.backlog.clear();
    this.world?.destroy();
    this.world = null;
    this.canvas.removeEventListener('webglcontextrestored', this.back);
    putBack(this.easel);
  }
}

export default { Game, AUTO: 0, Scale: { NONE: 0 } };
