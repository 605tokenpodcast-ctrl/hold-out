/** Grass and brush give way to whatever goes through them (../src/brush.ts). */
import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BRUSH, Brush, PARTED } from '../src/brush';
import type { Patch } from '../src/contact';
import { patch, shadeOf } from '../src/kit';
import { BIRCH, SNAG, blown, becalmed } from '../src/wind';

const you = (x: number, z: number, up = 0): Patch[] => [{ x, z, long: 0.62, wide: 0.55, turn: 0, dark: 0.3, up }, { x: x - 0.1, z, long: 0.27, wide: 0.17, turn: 0, dark: 0.6, up }];
const far = (v: { x: number; z: number }) => Math.hypot(v.x, v.z);
/** What the shader gets out of the map at a place, read as it reads it. */
const seen = (x: number, z: number) => { const t = BRUSH.pic.value!, d = t.image.data as Uint8Array, w = t.image.width, at = (v: number) => ((Math.floor(v / 0.25) % w) + w) % w, k = (at(z) * w + at(x)) * 2; return { x: (d[k] - 128) * 0.01, z: (d[k + 1] - 128) * 0.01 }; };

describe('what grows, as something goes through it', () => {
  let b: Brush; const me = { x: 50, z: 40 }; beforeEach(() => { b = new Brush(); });
  const go = (secs: number, through: (t: number) => Patch[], dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) b.update(dt, me, through(t)); };

  it('lies over out of its way, to the side it is on, and no further off than it reaches', () => {
    go(1, () => you(50, 40)); const west = b.at(49.6, 40.1), east = b.at(50.4, 40.1), north = b.at(50.1, 39.6);
    expect(west.x).toBeLessThan(-0.3); expect(east.x).toBeGreaterThan(0.3); expect(north.z).toBeLessThan(-0.3); expect(far(b.at(51, 40))).toBe(0); expect(far(b.at(50, 41.2))).toBe(0);
    for (const s of [west, east, north]) expect(far(s)).toBeLessThan(1.3);
  });
  it('swings back past where it stood, settles within a few seconds, and is let go of', () => {
    go(0.5, () => [{ ...you(50, 40)[0] }]); const was = b.at(50.4, 40.1).x; let least = was; for (let i = 0; i < 60; i++) { b.update(1 / 60, me, []); least = Math.min(least, b.at(50.4, 40.1).x); }
    expect(least, 'it overshoots').toBeLessThan(-0.1); go(4, () => []); const rest = b.at(50.4, 40.1); go(0.5, () => []); expect(Math.abs(b.at(50.4, 40.1).x - rest.x)).toBeLessThan(0.02); expect(far(rest), 'it leans a little where a body came through').toBeLessThan(was * 0.4); go(240, () => [], 0.1); expect(b.bent).toBe(0); expect(far(seen(50.4, 40.1))).toBe(0);
  });
  it('stays half down for a while where a foot came down, as a way through the grass', () => {
    go(3, (t) => you(48 + t * 1.4, 40)); go(4, () => []); const way = b.at(49.9, 40.1); expect(far(way)).toBeGreaterThan(0.25); expect(far(way)).toBeLessThan(0.7); expect(far(b.at(49.9, 40.6))).toBeLessThan(0.05); go(240, () => [], 0.1); expect(b.bent).toBe(0);
  });
  it('takes no notice of what flies over it or is far away', () => { go(1, () => [...you(50, 40, 0.8), ...you(90, 40)]); expect(b.bent).toBe(0); });
  it('is the same at any pace of drawing, and never blows up in a stutter', () => {
    go(0.5, () => you(50, 40)); go(1, () => []); const fine = far(b.at(50.4, 40.4)); b = new Brush(); go(0.5, () => you(50, 40), 0.05); go(1, () => [], 0.05); expect(Math.abs(far(b.at(50.4, 40.4)) - fine)).toBeLessThan(0.12);
    for (let i = 0; i < 50; i++) { b.update(3, me, i % 2 ? you(50, 40) : []); expect(far(b.at(50.4, 40.1))).toBeLessThan(2); }
  });
  it('gives the shader what it worked out, wherever on the map, and lets go of what you have left behind', () => {
    for (const [x, z] of [[50, 40], [3, 2], [317.3, 250.9]]) { b = new Brush(); for (let i = 0; i < 30; i++) b.update(1 / 60, { x, z }, you(x, z)); const a = b.at(x + 0.4, z + 0.1), s = seen(x + 0.4, z + 0.1); expect(far(a)).toBeGreaterThan(0.2); expect(s.x).toBeCloseTo(a.x, 1); expect(s.z).toBeCloseTo(a.z, 1); expect(BRUSH.mid.value.x).toBe(x); }
    const n = b.bent; expect(n).toBeGreaterThan(5); b.update(1 / 60, { x: 200, z: 100 }, []); expect(b.bent).toBe(0); expect((BRUSH.pic.value!.image.data as Uint8Array).every((v) => v === 128)).toBe(true);
  });
});

describe('the code that bends it', () => {
  const made = (sway: Parameters<typeof blown>[0]) => { const m = patch(new THREE.MeshLambertMaterial(), { key: 'b', sway }), sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; m.onBeforeCompile(sh as never, null as never); return { m, ...sh }; };
  it('is in grass and in the low boughs of bushes, and in their shadows; not in dead trunks, nor what grows on a roof', () => {
    const grass = { as: 'low' as const, lean: 0.6 }, g = made(grass); expect(g.uniforms.uParted).toBe(BRUSH.pic); expect(g.uniforms.uPartedAt).toBe(BRUSH.mid); expect(blown(grass)).toContain('parted('); expect(blown(BIRCH)).toContain('parted('); expect(blown(SNAG)).not.toContain('parted('); expect(blown({ ...grass, gives: 0 })).not.toContain('parted(');
    const sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: '' }; shadeOf(g.m)!.onBeforeCompile(sh as never, null as never); expect(sh.uniforms.uParted).toBe(BRUSH.pic); expect(sh.vertexShader).toContain(PARTED);
  });
  it('bends nothing in the pictures taken of single trees', () => { BRUSH.mid.value.set(4, 5); const back = becalmed(); expect(BRUSH.mid.value.x).toBeGreaterThan(1e4); back(); expect(BRUSH.mid.value.x).toBe(4); });
});
