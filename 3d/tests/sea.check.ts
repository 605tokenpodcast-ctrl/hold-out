/** The lake's waves: how high the wind raises them, where, and what floats on them; and what presses on the water. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { presses, trim } from '../src/rides';
import { BANDS, SEA_U, SIZES, Sea, knots, ponds, raised, reach, roused, turns } from '../src/sea';
import { WAKE, WIDE, Wake } from '../src/wake';

/** All the ups and downs there are in so much wind, and the slopes (squares, on the average), over every wave as long as the biggest picture or less. */
function whole(u: number) {
  let up = 0, slope = 0; const d = 0.02;
  for (let l = Math.log(2 * Math.PI / SIZES[0]); l < Math.log(2 * Math.PI / BANDS[2][1]); l += d) for (let a = -Math.PI; a < Math.PI; a += 0.05) { const k = Math.exp(l), e = raised(k * Math.cos(a), k * Math.sin(a), u) * k * k * d * 0.05; up += e; slope += e * k * k; }
  return { high: 4 * Math.sqrt(up), slope };
}
/** A lake with its middle at `n/2`, its shores so far in, and the land a metre up. */
const pond = (n: number, from: number, to: number) => { const grid = new Float32Array(n * n).fill(1); for (let j = from; j < to; j++) for (let i = from; i < to; i++) grid[j * n + i] = -3; return { grid, n }; };
const gpu = { extensions: { has: () => true } } as unknown as THREE.WebGLRenderer;
function lake(wind: number) {
  const R = pond(161, 10, 150), s = new Sea(4, reach(R), R as never); s.set(gpu, 0, false, true); s['raise'](wind); return s;
}

describe('waves raised by the wind', () => {
  it('stand as high as waves measured on lakes do with that wind over that much water', () => {
    for (const wind of [0.5, 0.75, 1]) {
      const u = knots(wind), known = 0.0016 * Math.sqrt(9.81 * 6000 / (u * u)) * u * u / 9.81; // (Hasselmann and others 1973)
      expect(whole(u).high / known, `in a wind of ${u.toFixed(1)}`).toBeGreaterThan(0.8); expect(whole(u).high / known).toBeLessThan(1.25);
    }
  });
  it('and slope as the sun\'s glitter on the sea shows they do', () => { // (Cox and Munk 1954: 0.003 + 0.00512 of the wind, all sizes; those too small for the pictures are left to the roughness)
    const u = knots(0.75), all = 0.003 + 0.00512 * u, s = whole(u).slope; expect(s).toBeGreaterThan(all * 0.5); expect(s).toBeLessThan(all);
  });
  it('run with the wind, none of them against it, and a clear day\'s breath hardly stirs them', () => {
    for (const k of [0.5, 2, 20]) { expect(raised(k, 0, 9)).toBe(0); expect(raised(k, k, 9)).toBe(0); expect(raised(-k, 0, 9)).toBeGreaterThan(raised(-k * 0.7, k * 0.7, 9)); }
    const calm = knots(0.14); expect(roused(calm) * whole(calm).high).toBeLessThan(0.03); expect(roused(calm) * whole(calm).high).toBeGreaterThan(0.003);
  });
  it('the longer, the faster, as in deep water', () => { const pace = (long: number) => turns(2 * Math.PI / long) / (2 * Math.PI / long); expect(pace(10)).toBeCloseTo(Math.sqrt(9.81 * 10 / 2 / Math.PI), 2); expect(pace(1)).toBeLessThan(pace(4)); });
  it('are as high as the wind has had room to raise them: none on land, next to none under the shore it comes off, the most at the far one', () => {
    const R = pond(81, 10, 70), f = reach(R), at = (i: number, j = 40) => f[j * 81 + i];
    expect(at(5)).toBe(0); expect(at(75)).toBe(0); expect(at(68)).toBeLessThan(0.25); expect(at(40)).toBeGreaterThan(at(60)); expect(at(11)).toBeGreaterThan(at(40)); for (const v of f) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    const open = { grid: new Float32Array(81 * 81).fill(-3), n: 81 }; expect(reach(open)[40 * 81 + 79], 'the lake goes on past the edge of the map').toBeGreaterThan(0.95);
  });
});

describe('what floats on them', () => {
  const std = (s: Sea) => { let v = 0, n = 0; for (let x = 20; x < 80; x += 1.3) for (let z = 40; z < 120; z += 1.7) { v += s.heightAt(x, z) ** 2; n++; } return Math.sqrt(v / n); };
  it('goes up and down by what is under it, more in more wind, and not at all where there are no waves', () => {
    const windy = lake(0.75), calm = lake(0.14); expect(std(windy)).toBeGreaterThan(0.05); expect(std(windy)).toBeLessThan(0.14); expect(std(calm)).toBeLessThan(0.008); expect(windy.heightAt(4, 4), 'on land').toBe(0);
    windy.set(gpu, 5, false, true); expect(windy.on).toBe(false); expect(windy.heightAt(50, 80)).toBe(0); expect(SEA_U.uSeaIs.value.x).toBe(0); windy.dispose(); calm.dispose();
  });
  it('and the waves come by from the east', () => {
    const s = lake(0.75), row = (t: number, shift: number) => { s['clock'] = t; return Array.from({ length: 300 }, (_, i) => s.heightAt(25 + i * 0.25 + shift, 80)); }, was = row(5, 0), like = (d: number) => row(5.4, d).reduce((v, y, i) => v + y * was[i], 0);
    expect(like(-1.2)).toBeGreaterThan(like(1.2)); s.dispose();
  });
  it('none of that under ice, in a hurry, or where the graphics can\'t', () => {
    const R = pond(41, 5, 35), s = new Sea(1, reach(R), R as never), off = { extensions: { has: () => false } } as unknown as THREE.WebGLRenderer;
    s.set(gpu, 0, false, false); expect(s.on).toBe(false); s.set(gpu, 0, true, true); expect(s.on).toBe(false); s.set(gpu, 3, false, true); expect(s.on).toBe(false); s.set(gpu, 2, false, true); expect(s.on).toBe(true); s.dispose();
    const t = new Sea(1, reach(R), R as never); t.set(off, 0, false, true); expect(t.on).toBe(false); t.dispose();
  });
});

describe('what goes through the water', () => {
  it('a boat presses with its hull and churns behind it when it runs; a plane with its two floats, side by side; a helicopter not at all', () => {
    const [b] = presses('boat', 10, 20, 0, 8), [slow] = presses('boat', 10, 20, 0, 0.5), two = presses('plane', 10, 20, Math.PI / 2, 2);
    expect(b.foam).toBeGreaterThan(0.9); expect(slow.foam).toBe(0); const full = (p: { deep: number; long: number; wide: number }) => p.deep * p.long * p.wide; expect(full(b), 'it weighs the same').toBeCloseTo(full(slow)); expect(b.long, 'up on the last of its bottom').toBeLessThan(slow.long * 0.8); expect(b.x).toBeLessThan(10); expect(two).toHaveLength(2); expect(Math.abs(two[0].x - two[1].x)).toBeCloseTo(2.2); expect(two[0].z).toBeCloseTo(two[1].z); expect(presses('heli', 0, 0, 0, 5)).toHaveLength(0);
  });
  it('a boat\'s bow comes up as it climbs its own wave, and down again once it runs', () => { expect(trim(0)).toBe(0); expect(trim(5)).toBeGreaterThan(0.08); expect(trim(15)).toBeLessThan(trim(5)); expect(trim(15)).toBeGreaterThan(0.02); });
  it('the water is followed round what stirs it; a boat comes before a bird, and when all is still it\'s off', () => {
    const w = new Wake(), bird = { x: 50, z: 50, way: 0, long: 0.2, wide: 0.1, deep: 0.05 }, boat = presses('boat', 80, 50, 0, 6);
    expect(w.on).toBe(false); w.press([bird], false, { x: 50, z: 50 }); expect(w.on).toBe(true); expect(WAKE.value.toArray().slice(0, 3)).toEqual([50, 50, WIDE.small]);
    w.press([bird], false, { x: 51, z: 50 }); expect(WAKE.value.x, 'it goes along with the bird').toBe(51); w['clock'] = 9; w.press([bird], false, { x: 52, z: 50 }); expect(w['clock']).toBe(9); w.press([bird], false, { x: 60, z: 50 }); expect(w['clock'], 'and another bird, further off, has it begun again').toBe(0);
    w.press(boat, true, { x: 82, z: 50 }); expect(WAKE.value.z).toBe(WIDE.craft); w.press([bird], false, { x: 50, z: 50 }); expect(WAKE.value.z).toBe(WIDE.craft); expect(WAKE.value.x).toBe(82);
    const to = [0, 1, 2, 3].map(() => new THREE.Vector4()); expect(w.churned(to)).toBe(1); expect(to[0].x).toBeLessThan(80); expect(w.churned(to), 'once each').toBe(0); w.still(); expect(w.on).toBe(false); expect(WAKE.value.w).toBe(0); w.dispose();
  });
});

describe('ponds', () => {
  const n = 200, grid = new Float32Array(n * n).fill(1), wet = (x0: number, y0: number, x1: number, y1: number) => { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) grid[j * n + i] = -1; };
  wet(150, 0, n, n); wet(20, 20, 50, 50); wet(20, 90, 110, 180); // the lake, over the edge of the map; a pond; and a lake of its own, 8,100 corners
  const at = ponds({ grid, n }), of = (x: number, y: number) => at[y * n + x];
  it('are the small waters that end within the map', () => { expect(of(30, 30)).toBe(1); expect(of(180, 100)).toBe(0); expect(of(60, 130)).toBe(0); });
  it('give the land the water it lies nearest to, so no shore is half one and half the other', () => { expect(of(55, 35)).toBe(1); expect(of(18, 35)).toBe(1); expect(of(145, 35)).toBe(0); expect(of(60, 86)).toBe(0); });
});
