/** What you see of a camp as it changes: food on the raised cache (#206), and the Blender tools and lashings however late they come (#204). */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { CACHE_BUNDLES } from '../../src/game/camp-stores';
import { Camp } from '../src/camp';
import { gearReady, loadGear, toolsReady } from '../src/gear';
import type { Land } from '../src/land';
import { loadModel, model } from '../src/models';
import type { Textures } from '../src/paint';
import { Person } from '../src/people';
import type { Plants } from '../src/plants';

const camped = (...types: Structure['type'][]) => {
  const g = new Game(newGame('camp', 0, [])); g.s.inv = {};
  g.s.structures = types.map((type, i) => ({ id: 900 + i, type, x: Math.floor(g.s.x) + i * 6, y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 }) as Structure);
  return { g, camp: new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures) };
};
const corners = (o: THREE.Object3D, m: THREE.Material | null) => { let n = 0; o.traverse((c) => { const x = c as THREE.Mesh; if (x.isMesh && x.material === m) n += x.geometry.attributes.position.count; }); return n; };

describe('the camp', () => {
  beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('#206: stands the food you keep on the raised cache, and thins it as it goes', async () => {
    const { g, camp } = camped('cache'), look = (inv: Record<string, number>) => { g.s.inv = inv; camp.refresh(); return camp; };
    // The plain sacks first: nothing has come yet.
    for (const made of [false, true]) {
      if (made) { await loadGear(); expect(gearReady()).toBe(true); }
      const of = () => (made ? camp.mats.gear!.cool : camp.mats.cloth);
      look({ log: 30, water: 5 }); expect(corners(camp.group, of()), 'bare').toBe(0);
      const seen = [50, 2000, 5000, 10000, 30000].map((n) => corners(look({ fish_raw: n / 2, pemmican: n / 2, log: 30 }).group, of()));
      const one = seen[0]; expect(one).toBeGreaterThan(0); expect(seen.map((n) => n / one)).toEqual(CACHE_BUNDLES.slice(1));
      const built = camp.built; look({ fish_raw: 14900, pemmican: 14900, log: 30 }); expect(camp.built, 'a mouthful changes nothing').toBe(built);
      look({ fish_raw: 0 }); expect(corners(camp.group, of()), 'eaten up').toBe(0);
    }
    g.s.structures[0].built = false; look({ pemmican: 9000 }); expect(corners(camp.group, camp.mats.gear!.cool), 'not built yet').toBe(0);
    camp.dispose();
  });

  it('#204: changes to the tools and lashings built in Blender when they come after the run has begun', async () => {
    expect(toolsReady()).toBe(false);
    const { camp } = camped('leanto'), you = new Person('you'), stand = { stride: null, speed: 0 }, chop = (ms: number) => ({ ...stand, work: { pose: 'chop' as const, frameMs: 100, ms, tool: 'axe' } });
    camp.refresh(true); expect(camp.mats.tool).toBeNull(); expect(camp.refresh()).toBe(false);
    const held = () => you.root.children.filter((o) => o.visible && o.type === 'Group'), meshes = (o: THREE.Object3D) => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
    for (let i = 0; i < 20; i++) you.update(1 / 60, i * 16, chop(i * 16));
    const [old] = held(), was = meshes(old)[0], count = you.root.children.length, freed = vi.fn(), at = old.position.clone(); was.geometry.addEventListener('dispose', freed); expect(held()).toHaveLength(1);
    await loadModel('tools'); expect(toolsReady()).toBe(true);
    you.update(1 / 60, 336, chop(336));
    const now = held(); expect(now).toHaveLength(1); expect(now[0]).not.toBe(old); expect(old.parent).toBeNull(); expect(freed).toHaveBeenCalled(); expect(model('tools')!.groups.get('axe')!.attributes.position.count).toBeGreaterThan(0); expect(you.root.children.length).toBe(count);
    expect(meshes(now[0])[0].material).not.toBe(was.material); expect(now[0].position.distanceTo(at)).toBeLessThan(0.3);
    const [same] = held(); you.update(1 / 60, 352, chop(352)); expect(held()[0]).toBe(same); // once is enough
    expect(camp.refresh()).toBe(true); expect(camp.mats.tool).toBeTruthy(); expect(camp.mats.all).toContain(camp.mats.tool); expect(corners(camp.group, camp.mats.tool)).toBeGreaterThan(0);
    you.dispose(); camp.dispose();
  });

  it('a shelter still faces the way it did when you come back to a run, whatever you felled or built by it since', () => {
    const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
    const load = (g: Game, run: string) => new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures, run);
    let turned = 0;
    for (let seed = 0; seed < 8; seed++) {
      const run = `camp${seed}|0`, g = new Game(newGame(`camp${seed}`, 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y), at = (id: number, type: Structure['type'], X: number, Y: number) => ({ id, type, x: X, y: Y, progress: 9999, built: true, fuel: 0, lastCheck: 0 }) as Structure;
      g.s.structures = [at(1, 'cabin', x, y)]; const cabin = g.s.structures[0], was = load(g, run).dirOf(cabin);
      expect(load(g, run).dirOf(cabin)).toEqual(was);
      for (const o of g.world.objects) if (Math.hypot(o.x - x, o.y - y) < 4 && g.amountOf(o) > 0) g.deplete(o, g.amountOf(o));
      g.s.structures.push(at(2, 'rack', Math.round(x + was[0] * 1.2), Math.round(y + was[1] * 1.2)));
      expect(load(g, run).dirOf(cabin), `seed ${seed}`).toEqual(was);
      const fresh = load(g, '').dirOf(cabin); if (fresh[0] !== was[0] || fresh[1] !== was[1]) turned++; // worked out from the ground as it is now
      // Another run on the same map, with something else under that number.
      const other = new Game(newGame(`camp${seed}`, 0, [])); other.s.structures = [at(1, 'aframe', x + 3, y)]; load(other, run).dirOf(other.s.structures[0]); expect(JSON.parse(kept.get(`3d.dirs.${run}`)!)).toEqual([[1, x + 3, y, expect.any(Number)]]);
    }
    expect(turned).toBeGreaterThan(4);
    vi.unstubAllGlobals();
  });
});
