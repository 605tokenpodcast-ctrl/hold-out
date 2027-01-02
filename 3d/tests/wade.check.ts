/** Standing in a bog's pools and in creeks (../src/wade.ts, Land.pooled): on the bottom, with rings on the water and wet boots, and only where there is water. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Tile, generateWorld } from '../../src/sim/world';
import { S, U } from '../src/kit';
import { Land, POOL, sweep } from '../src/land';
import type { Textures } from '../src/paint';
import { Wade } from '../src/wade';

describe('wading', () => {
  const w = generateWorld(12345); let land: Land, wade: Wade, pools: [number, number][], dry: [number, number];
  beforeAll(() => {
    U.snow.value = 0; land = new Land(w, {} as Textures); land.setSeason(5); const R = land.relief;
    wade = new Wade(land, (x, y) => w.tiles[Math.floor(y) * w.w + Math.floor(x)] === Tile.Creek, { ground: new THREE.Texture() });
    pools = []; for (let y = 4; y < w.h - 4 && pools.length < 80; y += 0.5) for (let x = 4; x < w.w - 4; x += 0.5) if (land.pooled(x, y) > POOL * 0.99) pools.push([x, y]);
    const k = w.tiles.findIndex((t, i) => t === Tile.Forest && i > w.w * 20 && !R.boggy(i % w.w * 2, Math.floor(i / w.w) * 2) && land.pooled(i % w.w + 0.5, Math.floor(i / w.w) + 0.5) === 0); dry = [k % w.w + 0.5, Math.floor(k / w.w) + 0.5];
  }, 40_000);
  it('is over your ankles in the middle of a pool, whose water lies level, and nothing on land, on ice or under snow', () => {
    expect(pools.length).toBeGreaterThan(20); expect(land.pooled(...dry)).toBe(0); let wide = 0, out = 0;
    for (const [x, y] of pools) for (let a = 0; a < 8; a++) { const u = x + Math.cos(a * 0.785) * 0.12, v = y + Math.sin(a * 0.785) * 0.12; if (land.pooled(u, v) < POOL * 0.9 || !land.relief.boggy(Math.floor(u * 2), Math.floor(v * 2))) continue; const r = Math.abs(land.relief.cuts.at(u, v) - land.relief.cuts.at(x, y)); wide++; if (r > 0.02) out++; }
    expect(wide).toBeGreaterThan(100); expect(out / wide).toBeLessThan(0.06);
    land.setIce('thin'); expect(land.pooled(...pools[0])).toBe(0); land.setIce('open'); U.snow.value = 0.6; expect(land.pooled(...pools[0])).toBe(0); U.snow.value = 0; expect(land.pooled(...pools[0])).toBeGreaterThan(0);
  });
  it('leaves rings on the water, which run out and are gone, and none on land', () => {
    expect(wade.step(dry[0] * S, dry[1] * S, 1.4)).toBe(false); expect(wade.rings.every((r) => r.w === 0)).toBe(true);
    const [x, y] = pools[0]; expect(wade.step(x * S, y * S, 1.4)).toBe(true); expect(wade.rings.filter((r) => r.w > 0).length).toBe(1);
    for (let i = 0; i < 12; i++) expect(wade.step(x * S + i * 0.01, y * S, 1.4)).toBe(true); for (let t = 0; t < 3; t += 0.05) wade.update(0.05, null); expect(wade.rings.every((r) => r.w === 0)).toBe(true);
  });
  it('lays its sheet on the water, not without any near, and wets your boots as high as it stood', () => {
    const [x, y] = pools[0]; wade.update(0.05, { x: dry[0] * S, z: dry[1] * S }); expect(wade.boots.y).toBe(0);
    wade.update(0.05, { x: x * S, z: y * S }); expect(wade.mesh.visible).toBe(true); expect(wade.boots.x).toBeCloseTo(POOL, 2); expect(wade.boots.y).toBe(1);
    const P = wade.mesh.geometry.attributes.position, W = wade.mesh.geometry.attributes.aWater; let on = 0;
    for (let k = 0; k < P.count; k++) { if (!W.getX(k)) continue; on++; expect(P.getY(k) - land.relief.at(P.getX(k) / S, P.getZ(k) / S)).toBeCloseTo(0.008, 3); } expect(on).toBeGreaterThan(20);
    for (let t = 0; t < 130; t++) wade.update(1, { x: dry[0] * S, z: dry[1] * S }); expect(wade.boots.y).toBe(0); expect(wade.boots.x).toBe(0);
    land.setIce('solid'); wade.update(0.05, { x: x * S, z: y * S }); expect(wade.mesh.visible).toBe(false); expect(wade.step(x * S, y * S, 1)).toBe(false); land.setIce('open');
  });
});

describe("a shore's snow", () => {
  it('runs out level on the ice, with no step at either end, and leaves the land as it was without any', () => {
    for (const [x, z] of [[3, 8], [41, 17.5], [90.2, 66]]) {
      let was = -1; for (let y = -0.4; y <= 0.5; y += 0.01) { const v = sweep(y, x, z, 0.22); expect(sweep(y, x, z, 0)).toBe(y); if (y > 0.31) expect(v).toBe(y); if (y >= -0.13) { expect(v).toBeGreaterThanOrEqual(Math.max(0, was)); expect(v).toBeGreaterThanOrEqual(y - 1e-9); expect(v - Math.max(was, 0)).toBeLessThan(0.0125); } was = y >= -0.14 ? Math.max(0, v) : -1; }
    }
  });
});
