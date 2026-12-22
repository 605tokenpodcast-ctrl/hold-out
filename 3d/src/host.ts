/**
 * Stands in for Phaser when the shared interface (../../src/ui/ui.ts) starts a game: it makes the
 * canvas and the WebGL renderer, runs the frame loop, and hands both to the 3D world.
 */
import * as THREE from 'three';
import { view } from '../../src/game/textures';
import { pace } from './pace';
import { U, plainly } from './kit';

export interface World {
  init(data: unknown): void;
  create(renderer: THREE.WebGLRenderer): void;
  resize(w: number, h: number): void;
  frame(ms: number): void;
  destroy(): void;
}

interface Config { parent: string }

class Game {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  private world: World | null = null;
  private dead = false;
  private last = 0;
  /** Set by browser checks to step frames by hand. */
  hold = false;

  constructor(cfg: Config) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'view3d';
    document.getElementById(cfg.parent)!.appendChild(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const gl = this.renderer.getContext(); U.soft.value = gl.getParameter(gl.SAMPLES) >= 4 ? 1 : 0;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const shade = this.renderer.shadowMap as unknown as { render(...a: unknown[]): void }, cast = shade.render;
    shade.render = (...a) => plainly(() => cast.apply(shade, a));
    this.fit();
    pace.changed = () => { this.fit(); this.world?.resize(window.innerWidth, window.innerHeight); };
  }

  readonly scene = {
    add: (_name: string, W: new () => World, _start: boolean, data: unknown) => {
      const w = new W();
      this.world = w;
      w.init(data);
      w.create(this.renderer);
      w.resize(window.innerWidth, window.innerHeight);
      this.last = performance.now();
      this.renderer.setAnimationLoop((t) => { if (!this.hold && !pace.skip(t - this.last)) this.step(t); });
    },
  };

  /** Phaser's names, called by the shared interface when the window or the sharpness changes. */
  readonly scale = {
    setZoom: (_z: number) => { /* the renderer keeps the pixel ratio itself */ },
    resize: (_w: number, _h: number) => { this.fit(); this.world?.resize(window.innerWidth, window.innerHeight); },
  };

  private fit() {
    this.renderer.setPixelRatio(pace.ratio(view.dpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  step(t: number) {
    if (this.dead || !this.world) return;
    const ms = Math.max(0, t - this.last);
    this.last = t;
    if (!this.hold) pace.tick(ms);
    this.world.frame(ms);
  }

  destroy(_removeCanvas?: boolean) {
    if (this.dead) return;
    this.dead = true;
    pace.changed = null;
    this.renderer.setAnimationLoop(null);
    this.world?.destroy();
    this.world = null;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

export default { Game, AUTO: 0, Scale: { NONE: 0 } };
