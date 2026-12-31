/** The air that wavers over a fire (#318): how high and how strongly by what burns, which fires have it, and when the screen is copied for it. Looks only. */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Structure } from '../../src/sim/state';
import { COAL_MIN } from '../../src/sim/balance';
import { Glow } from '../src/glow';
import { Shimmer, heatOf, type Hot } from '../src/shimmer';

const fire = (fuel: number, o: Partial<Structure> = {}) => ({ id: 901, type: 'campfire', x: 0, y: 0, progress: 99, built: true, fuel, lastCheck: 0, ...o }) as Structure;
const dry = fire(500), low = fire(60), last = fire(10), green = fire(500, { wetSpruce: 500 }), coals = fire(0, { coals: COAL_MIN }), dying = fire(0, { coals: 1 }), cold = fire(0);

describe('the hot air over a fire (#318)', () => {
  it('stands highest and wavers most over a fierce dry fire, low over green wood, thin over coals, and not at all over a cold hearth', () => {
    const [a, b, c, g, k, d] = [dry, low, last, green, coals, dying].map((f) => heatOf(f)!);
    for (const [more, less] of [[a, b], [b, c], [a, g], [a, k], [k, d]]) { expect(less.top).toBeLessThan(more.top); expect(less.k).toBeLessThan(more.k); }
    expect(g.top).toBeLessThan(a.top * 0.75); expect(g.k).toBeLessThan(a.k * 0.7); expect(d.k).toBeGreaterThan(0); expect(k.wide).toBeLessThan(a.wide); expect(heatOf(cold)).toBeNull();
    for (const h of [a, b, c, g, k, d]) { expect(h.k).toBeLessThanOrEqual(1); expect(h.top).toBeGreaterThan(h.from); expect(h.wide).toBeLessThan(0.6); expect(h.top).toBeLessThan(2.6); }
  });
});

const eye = (x = 0, z = 5, w = 1280, h = 800) => { const c = new THREE.PerspectiveCamera(56, w / h, 0.12, 1200); c.position.set(x, 1.9, z); c.lookAt(x, 1.2, z - 5); c.updateMatrixWorld(); return c; };
const at = (x: number, z: number, st = dry): Hot => ({ st, at: new THREE.Vector3(x, 0, z) }), SIZE = new THREE.Vector2(1280, 800);
/** Looked at for long enough that it has settled. */
const look = (fires: Hot[], o: { cam?: THREE.PerspectiveCamera; wind?: number; still?: boolean; hidden?: (p: THREE.Vector3) => boolean } = {}) => { const s = new Shimmer(); for (let i = 0; i < 60; i++) s.look(0.1, o.still ? [] : fires, o.cam ?? eye(), SIZE, { wind: o.wind ?? 0, hidden: o.hidden }); return s; };
const shown = (s: Shimmer) => s.air.filter((m) => m.visible), u = (m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) => m.material.uniforms;

describe('which fires have it (#318)', () => {
  it('the nearest two in sight, and none that is behind you, far off, cold or behind a wall', () => {
    expect(shown(look([at(0, 0)])).length).toBe(1); const s = look([at(-1.5, -4), at(1, 0), at(0, 1), at(-1, 0.5)]); expect(shown(s).length).toBe(2); expect(shown(s).map((m) => u(m).at.value.z as number).sort()).toEqual([0.5, 1]);
    for (const none of [at(0, 12), at(0, -30), at(0, 0, cold), at(40, 0)]) { const q = look([none]); expect(shown(q)).toEqual([]); expect(q.box, 'and nothing to copy').toBeNull(); }
    expect(look([at(0, 0)], { hidden: () => true }).box).toBeNull(); expect(look([at(0, 0)], { still: true }).box).toBeNull();
  });
  it('moves what is behind it a few pixels at most, less the further off', () => { let was = 99; for (const z of [3.2, 0, -4, -8]) { const [m] = shown(look([at(0, z)])), px = u(m).push.value as number; expect(px).toBeGreaterThan(0); expect(px).toBeLessThanOrEqual(5); expect(px).toBeLessThan(was); was = px; } });
  it('leans west with the wind', () => { const lean = (wind: number) => (u(shown(look([at(0, 0)], { wind }))[0]).lean.value as THREE.Vector2).x; expect(lean(0)).toBeCloseTo(0, 5); expect(lean(0.5)).toBeLessThan(-0.1); expect(lean(1)).toBeLessThan(lean(0.5)); });
  it('comes up and dies down, and is gone with the last of the coals', () => {
    const s = look([at(0, 0)]), k = () => u(s.air[0]).push.value as number, full = k(), st = { ...dry }, f = at(0, 0, st); for (let i = 0; i < 40; i++) s.look(0.1, [f], eye(), SIZE, { wind: 0 }); expect(k()).toBeCloseTo(full, 3);
    st.fuel = 0; let last2 = k(); for (let i = 0; i < 60 && s.air[0].visible; i++) { s.look(0.1, [f], eye(), SIZE, { wind: 0 }); if (!s.air[0].visible) break; expect(k()).toBeLessThanOrEqual(last2); expect(last2 - k()).toBeLessThan(full * 0.3); last2 = k(); } expect(s.air[0].visible).toBe(false);
  });
  it('asks for no more of the screen than it stands on', () => { const b = look([at(0, 0)]).box!; expect(b.z * b.w).toBeLessThan(SIZE.x * SIZE.y * 0.2); expect(b.z * b.w).toBeGreaterThan(1000); for (const v of [b.x, b.y, b.z, b.w]) expect(Number.isInteger(v)).toBe(true); const near = look([at(0.8, 3.2)]).box!; expect(near.x).toBeGreaterThanOrEqual(0); expect(near.y).toBeGreaterThanOrEqual(0); expect(near.x + near.z).toBeLessThanOrEqual(SIZE.x); expect(near.y + near.w).toBeLessThanOrEqual(SIZE.y); });
});

describe('the copy of the screen (#318)', () => {
  /** A stand-in for the graphics: what was copied, and what was drawn to the screen after. */
  const card = () => { const r = { made: [] as number[][], initTexture(t: THREE.Texture<{ width: number; height: number }>) { this.made.push([t.image.width, t.image.height]); }, copies: [] as { w: number; h: number; tex: THREE.Texture }[], drawn: [] as THREE.Object3D[], target: null as unknown, autoClear: true, getDrawingBufferSize: (v: THREE.Vector2) => v.copy(SIZE), copyFramebufferToTexture(t: THREE.FramebufferTexture) { this.copies.push({ w: t.image.width, h: t.image.height, tex: t }); }, setRenderTarget(t: unknown) { this.target = t; }, render(s: THREE.Scene) { if (!this.target) this.drawn.push(s); } }; return r; };
  const draw = (r: ReturnType<typeof card>, g: Glow, dark: number, s?: Shimmer) => g.draw(r as unknown as THREE.WebGLRenderer, dark, 0, s && { it: s, cam: eye() });
  it('is made once for the halo and the shimmer both, by day only where the shimmer is, and never with neither', () => {
    const g = new Glow(), r = card(), on = look([at(0, 0)]), off = look([]);
    draw(r, g, 0, off); draw(r, g, 0); expect(r.copies).toEqual([]); expect(r.drawn).toEqual([]);
    draw(r, g, 0, on); expect(r.copies.length).toBe(1); expect(r.copies[0].w).toBe(on.box!.z); expect(r.copies[0].h).toBe(on.box!.w); expect(r.drawn).toEqual([on.scene]);
    draw(r, g, 1, on); expect(r.copies.length).toBe(2); expect([r.copies[1].w, r.copies[1].h]).toEqual([1280, 800]); expect(r.copies[1].tex).toBe(r.copies[0].tex); expect(r.drawn.length, 'the halo last, over the wavering air').toBe(3); expect(r.drawn[1]).toBe(on.scene);
    draw(r, g, 1, off); expect(r.copies.length).toBe(3); expect(r.drawn.length).toBe(4); expect(r.made).toEqual([[1280, 800]]);
    g.again(); draw(r, g, 0, on); expect(r.made, 'made anew, and whole, once the graphics are back').toEqual([[1280, 800], [1280, 800]]); expect(r.copies[3].tex).not.toBe(r.copies[0].tex); g.dispose();
  });
  it('is let go of when it has not been wanted for a while', () => { const g = new Glow(), r = card(), gone = vi.fn(); draw(r, g, 0, look([at(0, 0)])); r.copies[0].tex.addEventListener('dispose', gone); for (let i = 0; i < 100; i++) draw(r, g, 0, look([])); expect(gone).not.toHaveBeenCalled(); const none = look([]); for (let i = 0; i < 1000; i++) draw(r, g, 0, none); expect(gone).toHaveBeenCalledTimes(1); });
});
