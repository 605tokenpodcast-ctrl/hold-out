/** #262: snow drops off the spruce boughs in clumps, in wind and in the thaw. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Clumps, clumpGap, clumpTips } from '../src/clumps';
import type { Hang } from '../src/drips';
import { loadModel, model } from '../src/models';

describe('snow on the boughs', () => {
  beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('comes down only while there is some, in wind or as it slides off in the thaw', () => {
    // snow lying, how much the boughs have shed, wind in the trees, how fast they are shedding
    expect(clumpGap(1, 0, 0.1, 0)).toBeNull(); expect(clumpGap(0.2, 0, 1, 0), 'too little snow').toBeNull(); expect(clumpGap(1, 1, 1, 1), 'bare boughs').toBeNull();
    const windy = clumpGap(1, 0, 0.6, 0)!, gale = clumpGap(1, 0, 1.1, 0)!, thaw = clumpGap(1, 0.4, 0.1, 1)!;
    expect(gale).toBeLessThan(windy); expect(gale, 'never a shower').toBeGreaterThan(2.5); expect(windy).toBeLessThan(30); expect(thaw).toBeGreaterThan(3); expect(thaw).toBeLessThan(20);
    expect(clumpGap(1, 0.9, 0.6, 0)!, 'less and less of it left').toBeGreaterThan(windy);
  });

  it('lets a clump go from its bough, tumbling, and bursts into powder where it lands, a few at most at once', () => {
    const dust: { x: number; y: number; z: number; big: number }[] = [], c = new Clumps(() => 0.2, (x, y, z, big) => dust.push({ x, y, z, big })), from = (): Hang => ({ x: 1, y: 2.4, z: 3 });
    const run = (secs: number, gap: number | null, pick: () => Hang | null = from) => { let most = 0; const ys: number[] = [], turns: number[] = []; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
      for (let i = 0; i < secs * 60; i++) { c.update(1 / 60, gap, pick); most = Math.max(most, c.mesh.count); if (c.mesh.count) { c.mesh.getMatrixAt(0, m); m.decompose(p, q, s); ys.push(p.y); turns.push(q.x); expect(p.y).toBeGreaterThan(0.1); expect(s.x).toBeGreaterThan(0.02); expect(s.x).toBeLessThan(0.2); } } return { most, ys, turns }; };
    expect(run(10, null).most).toBe(0); expect(c.mesh.visible).toBe(false); expect(run(10, 3, () => null).most, 'no spruce near').toBe(0); expect(dust).toHaveLength(0);
    const seen = run(120, 3); expect(seen.most).toBeGreaterThan(0); expect(seen.most).toBeLessThanOrEqual(5); expect(Math.max(...seen.ys)).toBeLessThanOrEqual(2.5); expect(new Set(seen.turns.map((v) => v.toFixed(1))).size, 'it turns over').toBeGreaterThan(3);
    const down = dust.filter((d) => Math.abs(d.y - 0.2) < 0.01), high = dust.filter((d) => d.y > 0.5); expect(down.length).toBeGreaterThan(20); expect(high.length, 'off the bough, and off lower ones').toBeGreaterThan(20);
    for (const d of down) expect(Math.hypot(d.x - 1, d.z - 3)).toBeLessThan(1.2);
    run(4, null); const n = dust.length; expect(c.mesh.count).toBe(0); expect(c.mesh.visible).toBe(false); run(20, null); expect(dust).toHaveLength(n);
    expect(c.mesh.geometry.attributes.position.count * 5, 'next to nothing to draw').toBeLessThan(1000); c.dispose();
  });

  it('starts from the boughs of a spruce, low ones and high ones', async () => {
    for (const kind of ['spruce', 'spruce2', 'spruce3', 'spruce4'] as const) {
      await loadModel(kind);
      const tips = clumpTips(model(kind)!.groups.get('boughs')!.attributes.position as THREE.BufferAttribute);
      expect(tips.length, kind).toBeGreaterThan(20); for (const t of tips) expect(Math.hypot(t.x, t.z)).toBeGreaterThan(0.3);
      for (const [a, b] of [[1.3, 2.2], [2.2, 3.4], [3.4, 5.5]]) expect(tips.filter((t) => t.y >= a && t.y < b).length, `${kind}: ${a} to ${b} m up`).toBeGreaterThan(5);
    }
  });
});
