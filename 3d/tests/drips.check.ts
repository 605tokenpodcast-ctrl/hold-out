/** #207: meltwater dripping from the boughs and the shelter's lip in a thaw. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import { SHELTER_TYPES } from '../../src/sim/data';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import { Drips, boughTips, dripGap, type Hang } from '../src/drips';
import { loadGear, loadRaised } from '../src/gear';
import type { Land } from '../src/land';
import { loadModel, model } from '../src/models';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';

describe('a thaw', () => {
  beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('drips only while it is above freezing with snow about, faster the warmer it is, and never like rain', () => {
    expect(dripGap(40, 0)).toBeNull(); expect(dripGap(33, 1)).toBeNull(); expect(dripGap(10, 1)).toBeNull();
    const cool = dripGap(34, 0.5)!, mild = dripGap(41, 0.5)!, warm = dripGap(60, 0.5)!;
    expect(mild).toBeLessThan(cool); expect(warm).toBeLessThanOrEqual(mild); expect(warm).toBeGreaterThan(0.5); expect(cool).toBeLessThan(2);
  });

  it('lets a drop go from where it hung, speeds it up, lands it on the ground, and stops when the thaw does', () => {
    const down: number[][] = [], drips = new Drips(() => 0.2, (...p) => down.push(p)), from = (): Hang => ({ x: 1, y: 2, z: 3 });
    const step = (secs: number, gap: number | null, pick: () => Hang | null = from) => { const seen: number[] = []; for (let i = 0; i < secs * 60; i++) { drips.update(1 / 60, gap, pick); seen.push(drips.drops.length); } return Math.max(...seen); };
    expect(step(10, null)).toBe(0); expect(drips.points.visible).toBe(false);
    expect(step(10, 0.65, () => null), 'nothing near to drip').toBe(0);
    const most = step(60, 0.65);
    expect(down.length).toBeGreaterThan(50); expect(down.length).toBeLessThan(140); expect(most).toBeLessThanOrEqual(5);
    expect(down[0]).toEqual([1, 0.2, 3]);
    step(3, null); const n = down.length; expect(drips.drops).toHaveLength(0); expect(drips.points.visible).toBe(false);
    step(20, null); expect(down.length).toBe(n);
    step(10, 0.65, () => ({ x: 0, y: 0.3, z: 0 })); expect(down.length, 'no room to fall').toBe(n);
    drips.dispose();
  });

  it('hangs from the tips of a spruce\'s low boughs', async () => {
    for (const kind of ['spruce', 'spruce2', 'spruce4'] as const) { // (the old one has none so low)
      await loadModel(kind);
      const pos = model(kind)!.groups.get('boughs')!.attributes.position, tips = boughTips(pos as THREE.BufferAttribute);
      expect(tips.length, kind).toBeGreaterThan(12);
      for (const t of tips) { expect(t.y).toBeGreaterThanOrEqual(0.9); expect(t.y).toBeLessThanOrEqual(2.1); expect(Math.hypot(t.x, t.z)).toBeGreaterThan(0.4); }
    }
  });

  it('hangs from the lip of every kind of shelter, once it is finished, with nothing under it', async () => {
    await loadGear(); await Promise.all([loadRaised(), loadModel('spruce'), loadModel('flora')]); // (as they're drawn once all has come)
    for (const type of SHELTER_TYPES) {
      const g = new Game(newGame('camp', 0, [])); g.s.inv = {};
      const st = { id: 900, type, x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure; g.s.structures = [st];
      const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures);
      camp.refresh(true);
      expect(camp.lips, type).toHaveLength(1);
      camp.group.updateMatrixWorld(true);
      const solid: THREE.Mesh[] = []; camp.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { for (const x of [m.material].flat()) (x as THREE.Material).side = THREE.DoubleSide; solid.push(m); } });
      const ray = new THREE.Raycaster(); let clear = 0;
      for (const p of camp.lips[0].at) {
        ray.near = 0; ray.far = 0.35; let near = false;
        for (const d of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) { ray.set(p, new THREE.Vector3(...d)); near ||= ray.intersectObjects(solid, false).length > 0; }
        expect(near, `${type}: a bit of roof by ${p.toArray().map((v) => v.toFixed(2))}`).toBe(true);
        ray.set(p, new THREE.Vector3(0, -1, 0)); ray.near = 0.12; ray.far = Math.max(0.13, p.y - 0.35); if (!ray.intersectObjects(solid, false).length) clear++;
      }
      expect(clear / camp.lips[0].at.length, `${type}: falls clear`).toBeGreaterThan(0.7);
      st.built = false; camp.refresh(true); expect(camp.lips, type).toHaveLength(0);
      camp.dispose();
    }
  });
});
