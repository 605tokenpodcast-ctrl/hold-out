import { expect, it } from 'vitest';
import { generateWorld } from '../../src/sim/world';
import { Land, Relief } from '../src/land';
import type { Textures } from '../src/paint';
import { S } from '../src/kit';
import { Heath } from '../src/heath';

const w = generateWorld(12345), R = new Relief(w), heath = new Heath(w.w, w.h, (x, y) => R.at(Math.min(w.w, Math.max(0, x)), Math.min(w.h, Math.max(0, y))), w.seed);

it('open land is a patchwork: every kind grows somewhere, and none takes it over', () => {
  const sum = { crow: 0, scrub: 0, lichen: 0, wet: 0 }; let n = 0;
  for (let y = 1; y < w.h; y += 2) for (let x = 1; x < w.w; x += 2, n++) { const g = heath.at(x, y); for (const k of Object.keys(sum) as (keyof typeof sum)[]) { expect(g[k]).toBeGreaterThanOrEqual(0); expect(g[k]).toBeLessThanOrEqual(1); sum[k] += g[k]; } }
  for (const [k, v] of Object.entries(sum)) { expect(v / n, k).toBeGreaterThan(0.02); expect(v / n, k).toBeLessThan(0.5); }
});

it('lichen keeps to the dry rises and sedge to the hollows', () => {
  const rise = (x: number, y: number) => { let m = 0; for (let k = 0; k < 8; k++) m += R.at(x + Math.cos(k * 0.785) * 5, y + Math.sin(k * 0.785) * 5) / 8; return R.at(x, y) - m; };
  let up = 0, a = 0, down = 0, b = 0;
  for (let y = 8; y < w.h - 8; y += 2) for (let x = 8; x < w.w - 8; x += 2) { const g = heath.at(x, y), r = rise(x, y); up += g.lichen * r; a += g.lichen; down += g.wet * r; b += g.wet; }
  expect(up / a).toBeGreaterThan(0.1); expect(down / b).toBeLessThan(-0.05);
});

it('the same country every time, and quick to work out', () => {
  const t = performance.now(), again = new Heath(w.w, w.h, (x, y) => R.at(Math.min(w.w, Math.max(0, x)), Math.min(w.h, Math.max(0, y))), w.seed); expect(performance.now() - t).toBeLessThan(1500);
  expect(again.data).toEqual(heath.data);
});

it("the land past the map's edge begins exactly where the map ends, in the same colours, and rises from there without a wall", () => {
  const land = new Land(w, {} as Textures); land.setSeason(6);
  const skirts = (land as unknown as { skirts: { g: import('three').BufferGeometry; rim: number }[] }).skirts, v = new Float32Array(12); expect(skirts.length).toBe(4);
  for (const { g, rim } of skirts) {
    const { position: p, color: c, normal: n } = g.attributes; expect(p.count - rim).toBe(w.w * 2 + 1);
    for (let i = rim; i < p.count; i++) { land.corner(p.getX(i) / S * 2, p.getZ(i) / S * 2, v, 0); expect(p.getY(i)).toBe(v[0]); expect(c.getX(i)).toBeCloseTo(v[8], 5); expect(n.getY(i)).toBeCloseTo(v[2], 5); }
    for (const q of Object.values(g.attributes)) for (const a of q.array) if (!Number.isFinite(a)) throw new Error('not a number');
  }
  for (let y = 0; y <= w.h; y += 3) for (let d = 2; d < 60; d += 2) expect(Math.abs(land.beyond(-d - 2, y) - land.beyond(-d, y))).toBeLessThan(5);
  land.dispose();
});
