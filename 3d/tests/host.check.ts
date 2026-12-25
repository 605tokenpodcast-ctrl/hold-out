import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import host, { shaderKeeper, type World } from '../src/host';
import { WHOLE } from '../src/kit';
import { card } from './card';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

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
