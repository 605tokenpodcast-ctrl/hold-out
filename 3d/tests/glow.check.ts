import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Glow, haloFor } from '../src/glow';
import { STEPS } from '../src/pace';
import { card } from './card';

describe('the halo round a fire (#174)', () => {
  it('is only drawn when there is something for it to do', () => {
    expect(haloFor(0, 0).k).toBe(0); // broad day: bright snow stays as it is, and nothing extra is drawn
    expect(haloFor(1, 0).k).toBeGreaterThan(0.5);
    expect(haloFor(0, 1).k).toBeGreaterThan(0.2); expect(haloFor(0, 1).k).toBeLessThan(haloFor(1, 0).k);
    expect(haloFor(0, 1).from).toBeGreaterThan(haloFor(1, 0).from);
  });
  it('has its shaders before the first night: asked for by day, none is made as it gets dark', () => {
    for (const ahead of [false, true]) {
      const { gl, asked, canvas } = card(true), r = new THREE.WebGLRenderer({ canvas, context: gl }), g = new Glow(), to = new THREE.WebGLRenderTarget(4, 4); r.setRenderTarget(to);
      if (ahead) { g.ask(r); expect(asked.linkProgram).toBe(3); expect(r.getRenderTarget()).toBe(to); } r.setRenderTarget(null);
      const was = asked.linkProgram ?? 0; g.draw(r, 1, 0); expect((asked.linkProgram ?? 0) - was).toBe(ahead ? 0 : 3); g.dispose();
    }
  });
  it('is dropped by the third step down', () => { expect(STEPS.map((s) => s.glow)).toEqual([true, true, true, false, false, false, false]); });
});
