/** The clouds: which there are on a day, and how the picture of them is kept up, a strip a frame. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Weather } from '../../src/sim/climate';
import { blended, cloudsFor, CloudSky, grown, SIZES, SKY, type Kind } from '../src/clouds';
import { SHADE } from '../src/sunshade';

const DAYS = Array.from({ length: 60 }, (_, i) => i + 1), GREY = ['overcast', 'rain', 'snow', 'blizzard'] as const;
describe('the clouds of a day', () => {
  it('suit the weather, and are the same all day', () => {
    for (const seed of [5, 77]) for (const d of DAYS) {
      const clear = cloudsFor(seed, d, 'clear'), wind = cloudsFor(seed, d, 'wind'); expect(cloudsFor(seed, d, 'clear')).toEqual(clear);
      expect(clear.cover).toBeLessThan(0.45); expect(wind.cover).toBeGreaterThan(clear.cover); expect(wind.cover).toBeLessThan(0.8); // some blue between them
      for (const w of GREY) { const k = cloudsFor(seed, d, w); expect(k.cover).toBeGreaterThan(0.95); expect(k.even).toBe(1); expect(k.high).toBe(0); } // a ceiling, with nothing to see above it
      for (const w of ['clear', 'wind', ...GREY] as Weather[]) { const k = cloudsFor(seed, d, w); expect(k.base).toBeGreaterThan(600); expect(k.deep).toBeGreaterThan(200); for (const v of Object.values(k)) expect(v).toBeGreaterThanOrEqual(0); }
    }
    const clear = DAYS.map((d) => cloudsFor(5, d, 'clear')); expect(clear.some((k) => k.cover === 0 && k.high > 0.4)).toBe(true); expect(clear.some((k) => k.cover > 0.3)).toBe(true); // one fine day isn't like another
  });
  it('turn from one kind into another by degrees, and the small heaps grow with the warmth of the day', () => {
    const a = cloudsFor(5, 3, 'clear'), b = cloudsFor(5, 4, 'snow'), h = blended(a, b, 0.5);
    expect(blended(a, b, 0)).toEqual(a); for (const k of Object.keys(a) as (keyof Kind)[]) { expect(blended(a, b, 1)[k]).toBeCloseTo(b[k], 9); expect(h[k]).toBeCloseTo((a[k] + b[k]) / 2, 9); }
    expect(grown(14)).toBe(1); expect(grown(2)).toBeCloseTo(0.55); for (let q = 0; q < 24; q += 0.1) expect(Math.abs(grown(q + 0.1) - grown(q))).toBeLessThan(0.03);
    expect(grown(24)).toBeCloseTo(grown(0), 9);
  });
});

/** Stands in for the graphics: notes what is drawn into what, and where; \`sun\`: how much of the sun its shadows let by. */
function fake(sun = 255) {
  let to: THREE.WebGLRenderTarget | null = null; const drawn: { rt: THREE.WebGLRenderTarget; from: number; to: number; shown: boolean }[] = [], made = new Set<THREE.WebGLRenderTarget>(), gone = new Set<THREE.WebGLRenderTarget>();
  const fill = (rt: THREE.WebGLRenderTarget, out: Uint8Array) => { out.fill(rt.width === rt.height ? sun : 90); };
  const r = {
    autoClear: true, getRenderTarget: () => to, setRenderTarget: (rt: THREE.WebGLRenderTarget | null) => { to = rt; },
    render() {
      const rt = to!; expect(gone.has(rt)).toBe(false); if (!made.has(rt)) { made.add(rt); rt.addEventListener('dispose', () => gone.add(rt)); }
      if (rt.texture.type === THREE.HalfFloatType) drawn.push({ rt, from: rt.scissorTest ? rt.scissor.x : 0, to: rt.scissorTest ? rt.scissor.x + rt.scissor.z : rt.width, shown: rt.texture === SKY.cloudA.value || rt.texture === SKY.cloudB.value });
    },
    readRenderTargetPixels: (rt: THREE.WebGLRenderTarget, _x: number, _y: number, _w: number, _h: number, out: Uint8Array) => fill(rt, out), readRenderTargetPixelsAsync: async (rt: THREE.WebGLRenderTarget, _x: number, _y: number, _w: number, _h: number, out: Uint8Array) => fill(rt, out),
  };
  return { r: r as unknown as THREE.WebGLRenderer, drawn, alive: () => made.size - gone.size, keys: () => [...made].filter((rt) => rt.texture.type === THREE.HalfFloatType && !gone.has(rt)).length };
}
const SUN = new THREE.Vector3(0.5, 0.5, 0.2).normalize(), ME = new THREE.Vector3(160, 0, 160), WINDY = cloudsFor(5, 3, 'wind');

describe('the picture of the sky', () => {
  it('keeps up when the clock runs at work or asleep, where a picture is otherwise long in the making', () => {
    const takes = (minutes: number) => { const { r, drawn } = fake(), s = new CloudSky(); let t = 600; for (let i = 0; i < 2000; i++) s.update(r, 1 / 60, WINDY, 1, SUN, ME, 160, t += minutes, 4); return drawn.filter((d) => d.to === d.rt.width).length; };
    expect(takes(0.5)).toBeGreaterThan(takes(0.02) * 1.8);
  });
  it('is drawn a strip a frame, all of it, and never where it shows', () => {
    const { r, drawn, keys } = fake(), s = new CloudSky(); let t = 600, begun = 0, full = 0; const go = (n: number, level: number) => { for (let i = 0; i < n; i++) s.update(r, 1 / 60, WINDY, 1, SUN, ME, 160, t += 0.02, level); };
    go(1, 0); expect(drawn.map((d) => [d.from, d.to])).toEqual([[0, drawn[0].rt.width]]); expect(SKY.cloudT.value).toBe(0); drawn.length = 0; // something to see from the first
    let was = SKY.cloudT.value, shown = SKY.cloudB.value;
    for (const level of [0, 0, 0, 2, 2, 6, 6, 1]) for (let i = 0; i < (level > 1 ? 420 : 90); i++) {
      go(1, level); const d = drawn.pop()!; expect(drawn.length).toBe(0); expect(d.shown).toBe(false); // one strip, out of sight
      if (d.from === 0) begun = 0; expect(d.from).toBe(begun); begun = d.to; if (d.to === d.rt.width) full++;
      // The older picture fades away by small steps, whatever the pace does, and only when it's gone is another put up.
      const now = SKY.cloudT.value; if (SKY.cloudB.value !== shown) { expect(SKY.cloudA.value === shown || was === 0).toBe(true); expect(was).toBeGreaterThan(0.97); expect(now).toBe(0); } else expect(now - was).toBeLessThan(0.02);
      was = SKY.cloudB.value === SKY.cloudA.value ? 1 : now; shown = SKY.cloudB.value; expect(keys()).toBeLessThanOrEqual(4);
    }
    expect(full).toBeGreaterThan(6); s.dispose();
  });
  it('is let go of half done when the device steps down, and begun over again small', () => {
    const { r, drawn, keys } = fake(), s = new CloudSky(); let t = 600; const go = (n: number, level: number) => { for (let i = 0; i < n; i++) s.update(r, 1 / 60, WINDY, 1, SUN, ME, 160, t += 0.02, level); };
    go(1 + 72 + 40, 0); const big = drawn.at(-1)!.rt, was = SKY.cloudT.value; expect(big.width).toBe(SIZES[0][0]); expect(was).toBeGreaterThan(0.4);
    go(1, 4); const d = drawn.at(-1)!; expect(d.rt.width).toBe(SIZES[4][0]); expect(d.from).toBe(0); expect(d.to).toBeLessThan(20); // straight away the small strips, and not the rest of the big ones
    expect(SKY.cloudT.value).toBeGreaterThanOrEqual(was); expect(SKY.cloudT.value - was).toBeLessThan(0.02); // what's in the sky doesn't jump back
    go(SIZES[4][2] - 2, 4); expect(SKY.cloudT.value).toBeGreaterThan(0.97); go(1, 4); expect(SKY.cloudT.value).toBe(0); expect(SKY.cloudB.value).toBe(d.rt.texture); expect(keys()).toBeLessThanOrEqual(4);
    const begun = drawn.length; go(5, 4); go(1, 3); expect(drawn.at(-1)!.from).toBeGreaterThan(0); expect(drawn.length).toBe(begun + 6); s.dispose(); // (one of the same size is finished)
  });
  it('costs the lighter steps little each frame: less than half a strip of the first step', () => {
    const dots = SIZES.map(([w, h, n, k]) => w * h / n * k); for (let i = 2; i < dots.length; i++) expect(dots[i]).toBeLessThan(dots[i - 1]); expect(dots[2]).toBeLessThan(dots[0] / 6);
  });
  it('drifts with the wind: what is shown is moved on by as far as they have blown since, and so are their shadows', () => {
    const { r } = fake(), s = new CloudSky(), go = (wind: number) => { s.update(r, 0.1, WINDY, wind, SUN, ME, 160, t += 0.1, 1); }; let t = 600; go(1); const a = SKY.cloudGo.value.clone(); for (let i = 0; i < 10; i++) go(1);
    const b = SKY.cloudGo.value.clone(), hard = a.x - b.x; expect(hard).toBeGreaterThan(20); expect(hard).toBeLessThan(60); // some 75 mph, a windy day a kilometre up
    for (let i = 0; i < 10; i++) go(0); const calm = b.x - SKY.cloudGo.value.x; expect(calm).toBeGreaterThan(3); expect(calm).toBeLessThan(hard / 3); expect(Math.abs(SHADE.go.value.x)).toBeLessThan(0.1); s.dispose();
  });
  it('is drawn anew at once when the clock jumps or the graphics come back, not when work makes time go fast', () => {
    const { r, drawn } = fake(), s = new CloudSky(), whole = () => { const n = drawn.filter((d) => d.from === 0 && d.to === d.rt.width).length; drawn.length = 0; return n; };
    const at = (m: number) => s.update(r, 1 / 60, WINDY, 1, SUN, ME, 160, m, 1); at(600); expect(whole()).toBe(1);
    for (let i = 1; i < 40; i++) at(600 + i * 12); expect(whole()).toBe(0);
    at(2400); expect(whole()).toBe(1); at(300); expect(whole()).toBe(1); s.again(); at(300.1); expect(whole()).toBe(1); at(300.2); expect(whole()).toBe(0); s.dispose();
  });
  it('tells how much of the sun gets to you', () => {
    for (const [light, open] of [[255, 1], [51, 0.2], [0, 0]]) { const s = new CloudSky(); s.update(fake(light).r, 1 / 60, WINDY, 1, SUN, ME, 160, 600, 1); expect(s.open).toBeCloseTo(open, 5); expect(s.dapple).toBeCloseTo(1 - open, 5); s.dispose(); }
  });
  it('leaves nothing behind when the run is over', () => {
    const { r, alive } = fake(), s = new CloudSky(); for (let i = 0; i < 200; i++) s.update(r, 1 / 60, WINDY, 1, SUN, ME, 160, 600 + i / 50, i < 100 ? 0 : 3);
    expect(alive()).toBeGreaterThan(3); s.dispose(); expect(alive()).toBe(0); for (const u of [SKY.cloudA, SKY.cloudB, SKY.cloudTone, SKY.cirrus, SHADE.pic]) expect(u.value).toBeNull();
  });
});
