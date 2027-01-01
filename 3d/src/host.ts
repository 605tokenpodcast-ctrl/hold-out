/**
 * Stands in for Phaser when the shared interface (../../src/ui/ui.ts) starts a game: it makes the
 * canvas and the WebGL renderer, runs the frame loop, and hands both to the 3D world.
 */
import * as THREE from 'three';
import { view } from '../../src/game/textures';
import { Backlog, pace } from './pace';
import { U, plainly } from './kit';
import { Awake } from './awake';
import './tone';

export interface World {
  init(data: unknown): void;
  create(renderer: THREE.WebGLRenderer): void;
  resize(w: number, h: number): void;
  /** The graphics card lost all it was given and is back: what's drawn only once has to be drawn again. */
  restored(): void;
  frame(ms: number): void;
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

class Game {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  private world: World | null = null;
  private dead = false;
  private last = 0;
  /** Set by browser checks to step frames by hand. */
  hold = false;
  private gl: WebGL2RenderingContext;
  private backlog: Backlog<WebGLSync>;
  private keepShaders: () => void;

  constructor(cfg: Config) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'view3d';
    document.getElementById(cfg.parent)!.appendChild(this.canvas);
    // Nothing of the page behind may show through: leaves write how much of a pixel they cover, and three.js always asks for a see-through canvas, which left dark specks on every tree.
    const context = this.canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, ...(context && { context }), antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.keepShaders = shaderKeeper(this.renderer);
    const gl = this.renderer.getContext(); U.soft.value = gl.getParameter(gl.SAMPLES) >= 4 ? 1 : 0;
    this.gl = gl as WebGL2RenderingContext;
    this.backlog = new Backlog((m) => this.gl.getSyncParameter(m, this.gl.SYNC_STATUS) !== this.gl.UNSIGNALED, (m) => this.gl.deleteSync(m));
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.plainShadows();
    // A phone may take the graphics card from a game left in the background. three.js sends everything again once it's back, but its shadows are made anew, and what was drawn once and kept is gone.
    this.canvas.addEventListener('webglcontextrestored', () => { this.plainShadows(); this.world?.restored(); });
    this.fit();
    pace.changed = () => this.refit();
    // A phone that's turned may say so before it knows its new size, and nothing more once it does, which would leave the picture squeezed. So the canvas's own place is watched too.
    if (typeof ResizeObserver !== 'undefined') { this.watch = new ResizeObserver(() => { if (window.innerWidth !== this.was[0] || window.innerHeight !== this.was[1]) this.refit(); }); this.watch.observe(this.canvas.parentElement!); }
  }
  private was = [0, 0]; private watch: ResizeObserver | null = null; private awake = new Awake();
  private refit() { this.fit(); this.world?.resize(window.innerWidth, window.innerHeight); }

  private plainShadows() {
    const shade = this.renderer.shadowMap as unknown as { render(...a: unknown[]): void }, cast = shade.render;
    shade.render = (...a) => plainly(() => cast.apply(shade, a));
  }

  readonly scene = {
    add: (_name: string, W: new () => World, _start: boolean, data: unknown) => {
      const w = new W();
      this.world = w;
      w.init(data);
      w.create(this.renderer);
      w.resize(window.innerWidth, window.innerHeight);
      this.last = performance.now();
      // With the graphics gone the world waits: nobody should freeze or walk onto thin ice behind a black screen.
      this.renderer.setAnimationLoop((t) => { if (this.hold || this.gl.isContextLost() || pace.skip(t - this.last) || this.backlog.behind(t)) return; this.step(t); this.mark(t); });
    },
  };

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
    if (this.dead || !this.world) return;
    const ms = Math.max(0, t - this.last);
    this.last = t;
    if (!this.hold) pace.tick(ms);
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
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

export default { Game, AUTO: 0, Scale: { NONE: 0 } };
