import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { shaderKeeper } from '../src/host';

/** A stand-in for a graphics card, for three.js's own renderer to work on: it takes every call and says that all is well. `asked` counts them. */
function card() {
  const asked: Record<string, number> = {}; let n = 1;
  const says: Record<string, (...a: unknown[]) => unknown> = {
    getContextAttributes: () => ({ alpha: false, antialias: true }), getSupportedExtensions: () => [], isContextLost: () => false, getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getParameter: (p) => (p === 'VERSION' ? 'WebGL 2.0' : p === 'SCISSOR_BOX' || p === 'VIEWPORT' ? [0, 0, 8, 8] : 16), getProgramParameter: (_p, what) => (what === 'LINK_STATUS' ? true : 0), getProgramInfoLog: () => '', getShaderInfoLog: () => '',
  };
  const gl = new Proxy({}, { has: () => true, get: (_t, k) => (typeof k !== 'string' ? undefined : /^[A-Z][A-Z0-9_]*$/.test(k) ? k : (...a: unknown[]) => { asked[k] = (asked[k] ?? 0) + 1; return says[k] ? says[k](...a) : k.startsWith('create') || k === 'getExtension' ? { id: n++ } : null; }) });
  return { gl: gl as unknown as WebGL2RenderingContext, asked, canvas: { width: 8, height: 8, style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement };
}

describe('the shaders', () => {
  it('are made once in a run, however often a thing comes and goes', () => {
    const { gl, asked, canvas } = card(), r = new THREE.WebGLRenderer({ canvas, context: gl }), scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), keep = shaderKeeper(r); eye.position.z = 5;
    const visit = (m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(), m); scene.add(o); r.render(scene, eye); keep(); scene.remove(o); o.geometry.dispose(); m.dispose(); };
    visit(new THREE.MeshBasicMaterial()); const first = asked.linkProgram; expect(first).toBeGreaterThan(0);
    visit(new THREE.MeshLambertMaterial()); const both = asked.linkProgram; expect(both).toBeGreaterThan(first);
    for (let i = 0; i < 3; i++) { visit(new THREE.MeshBasicMaterial()); visit(new THREE.MeshLambertMaterial()); }
    expect(asked.linkProgram).toBe(both); expect(asked.deleteProgram ?? 0).toBe(0); expect(r.info.programs!.length).toBe(both);
  });
});
