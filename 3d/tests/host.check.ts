import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import host, { shaderKeeper, takeEasel, type World } from '../src/host';
import { WHOLE } from '../src/kit';
import { card } from './card';
import { pace } from '../src/pace';

afterEach(() => { if (typeof document !== 'undefined') takeEasel(); /* (or the next would be given this one's) */ vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the shaders', () => {
  it('are made once in a run, however often a thing comes and goes', () => {
    const { gl, asked, canvas, lose } = card(), r = new THREE.WebGLRenderer({ canvas, context: gl }), scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), keep = shaderKeeper(r); eye.position.z = 5;
    const visit = (m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(), m); scene.add(o); r.render(scene, eye); keep(); scene.remove(o); o.geometry.dispose(); m.dispose(); };
    visit(new THREE.MeshBasicMaterial()); const first = asked.linkProgram; expect(first).toBeGreaterThan(0);
    visit(new THREE.MeshLambertMaterial()); const both = asked.linkProgram; expect(both).toBeGreaterThan(first);
    for (let i = 0; i < 3; i++) { visit(new THREE.MeshBasicMaterial()); visit(new THREE.MeshLambertMaterial()); }
    expect(asked.linkProgram).toBe(both); expect(asked.deleteProgram ?? 0).toBe(0); expect(r.info.programs!.length).toBe(both);
    // A phone may take the card away while the game is in the background: after that each is made once more, and once only.
    vi.spyOn(console, 'log').mockImplementation(() => {}); lose(); for (let i = 0; i < 3; i++) { visit(new THREE.MeshBasicMaterial()); visit(new THREE.MeshLambertMaterial()); }
    expect(asked.linkProgram).toBe(2 * both);
  });
});

describe('from one run to the next', () => {
  const page = () => { const cards: ReturnType<typeof card>[] = []; vi.stubGlobal('document', { createElement: () => { const c = card(); cards.push(c); return c.canvas; }, getElementById: () => ({ appendChild() {} }) }); vi.stubGlobal('window', { innerWidth: 8, innerHeight: 8, devicePixelRatio: 1 }); return cards; };
  /** A world with a shader written by hand and one of the engine's own, which it asks for and lets go of as it ends. */
  class Little implements World {
    scene = new THREE.Scene(); eye = new THREE.PerspectiveCamera(); r!: THREE.WebGLRenderer; drawn = 0; wait = false; busy = false;
    things = [new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, vertexShader: 'uniform float k; void main() { gl_Position = vec4(k); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }))];
    init() {} resize() {} restored() {}
    create(r: THREE.WebGLRenderer) { this.r = r; this.scene.add(...this.things); this.eye.position.z = 5; r.compile(this.scene, this.eye); }
    frame() { this.drawn++; this.r.render(this.scene, this.eye); }
    waits() { return this.wait; } settling() { return this.busy; }
    destroy() { for (const t of this.things) { t.geometry.dispose(); t.material.dispose(); } }
  }
  const run = () => { const game = new host.Game({ parent: 'game' }); game.scene.add('world', Little as unknown as new () => World, true, {}); return { game, world: (game as unknown as { world: Little }).world }; };
  it('the canvas is kept with its shaders, so a second run has none to wait for; what the card still holds of the first is nothing', () => {
    const cards = page(), a = run(); a.game.step(16); const links = cards[0].asked.linkProgram; expect(links).toBeGreaterThanOrEqual(2); a.game.destroy();
    const b = run(); b.game.step(16); expect(cards).toHaveLength(1); expect(b.game.canvas).toBe(a.game.canvas); expect(cards[0].asked.linkProgram).toBe(links); expect(cards[0].asked.deleteProgram ?? 0).toBe(0); b.game.destroy();
    expect(b.game.renderer.info.memory.geometries).toBe(0);
  });
  it('a canvas whose graphics card was taken away meanwhile isn\'t', () => {
    const cards = page(), a = run(); a.game.destroy(); const n = cards.length; vi.spyOn(a.game.renderer, 'getContext').mockReturnValue({ isContextLost: () => true } as WebGL2RenderingContext);
    const b = run(); expect(b.game.canvas).not.toBe(a.game.canvas); expect(cards.length).toBe(n + 1); b.game.destroy();
  });
  it('shaders being made on the side count against no device', () => {
    page(); const { game, world } = run(), tick = vi.spyOn(pace, 'tick'); world.busy = true; game.step(50); expect(tick).not.toHaveBeenCalled(); world.busy = false; game.step(66); expect(tick).toHaveBeenCalledTimes(1); game.destroy();
  });
});

describe('a graphics card that was taken away and has come back', () => {
  it('has the world draw again what it draws only once, and leaves the shadows of the leaves as they were', () => {
    const { canvas, lose } = card(); vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('document', { createElement: () => canvas, getElementById: () => ({ appendChild() {} }) }); vi.stubGlobal('window', { innerWidth: 8, innerHeight: 8, devicePixelRatio: 1 });
    const again = vi.fn(), game = new host.Game({ parent: 'game' });
    game.scene.add('world', class { init() {} create() {} resize() {} frame() {} destroy() {} restored() { again(); } } as new () => World, true, {});
    // three.js cuts holes in the shadow of whatever thins out: see WHOLE (kit.ts).
    const leaf = new THREE.MeshLambertMaterial({ alphaToCoverage: true }); WHOLE.add(leaf);
    const thinned = () => { let is: boolean | null = null; const s = game.renderer.shadowMap; s.enabled = true; (s.render as (...a: unknown[]) => void)({ get length() { is = leaf.alphaToCoverage; return 0; } }); return is; };
    expect(thinned()).toBe(false); expect(again).not.toHaveBeenCalled();
    lose(); expect(thinned()).toBe(false); expect(again).toHaveBeenCalledTimes(1);
    WHOLE.delete(leaf); game.destroy();
  });
});
