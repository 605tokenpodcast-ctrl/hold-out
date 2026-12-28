/** What's put up about camp and set in the ice, as built in Blender (stores.bin, fishing.bin): plain at first, then those, standing on any ground. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { lodgeOf } from '../../src/sim/country';
import { Camp } from '../src/camp';
import { laidReady, loadRaised, lodged, lodgeReady, onIce, raised, raisedReady, type OnIce, type Raised } from '../src/gear';
import { S, isHomely } from '../src/kit';
import type { Land } from '../src/land';
import { loadModel } from '../src/models';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';

type Slope = (x: number, y: number) => number;
const FLAT: Slope = () => 0;
const over = (g: Game, slope = FLAT, tex = {}) => new Camp(g, { relief: { at: slope }, floor: slope } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, tex as Textures);
const game = () => { const g = new Game(newGame('camp', 0, [])); g.s.inv = {}; g.s.structures = []; return g; };
const put = (g: Game, id: number, type: Structure['type'], dx: number, more = {}) => ({ id, type, x: Math.floor(g.s.x) + dx, y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more }) as Structure;
const parts = (camp: Camp) => (camp as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts;
/** How many corners a part of the camp has in one material. */
const count = (camp: Camp, part: string, m: THREE.Material) => { let n = 0; parts(camp).get(part)!.o.traverse((c) => { const x = c as THREE.Mesh; if (x.isMesh && x.material === m) n += x.geometry.attributes.position.count; }); return n; };
const ice = (...names: OnIce[]) => names.reduce((n, name) => n + onIce(name).attributes.position.count, 0), up = (...names: Raised[]) => names.reduce((n, name) => n + raised(name).attributes.position.count, 0);

describe("what's put up about camp", () => {
  beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('is there plain until the models are in, and then as they are', async () => {
    const g = game(), camp = over(g), M = camp.mats, LOST = { result: 'lost' };
    g.s.structures = [put(g, 1, 'rack', 0), put(g, 2, 'cache', 6), put(g, 3, 'cairn', 12), put(g, 4, 'snare', 18, { baited: true }), put(g, 5, 'snare', 21, LOST), put(g, 6, 'snare', 24, { cord: true }), put(g, 7, 'snare', 27, { cord: true, ...LOST, baited: true })];
    camp.refresh(); expect(raisedReady()).toBe(false); expect(M.raised).toBeNull(); for (const st of g.s.structures) expect(parts(camp).get(`st${st.id}`), st.type).toBeTruthy();
    const plain = count(camp, 'st3', M.rock);
    await vi.waitFor(() => expect(raisedReady(), 'sent for as the camp is made').toBe(true)); expect(camp.refresh()).toBe(true); expect(camp.refresh(), 'and only once').toBe(false);
    const set = M.raised!.set; expect(M.all, 'made ahead of being seen').toContain(set); expect(isHomely(set), 'cord goes with its post where the camera sees through things').toBe(true);
    expect(count(camp, 'st1', M.bark.mat)).toBe(up('rack')); expect(count(camp, 'st1', set)).toBe(up('rackcord'));
    expect(count(camp, 'st2', M.bark.mat)).toBe(up('cachelow', 'cachetop')); expect(count(camp, 'st2', set)).toBe(up('cachelowcord', 'cachetopcord'));
    expect(count(camp, 'st3', M.rock)).toBeGreaterThan(plain);
    for (const [id, wire, cord] of [[4, up('wire', 'bait'), 0], [5, up('wirelost'), 0], [6, 0, up('noose')], [7, 0, up('nooselost')]]) {
      expect(count(camp, `st${id}`, M.bark.mat)).toBe(up('snare')); expect(count(camp, `st${id}`, M.plain), `snare ${id}`).toBe(wire); expect(count(camp, `st${id}`, set), `snare ${id}`).toBe(up('snarecord') + cord);
    }
    camp.dispose();
  });

  it("the beavers' lodge is as built there once it's in, and goes under the snow as winter comes", async () => {
    const g = game(), camp = over(g), M = camp.mats; expect(lodgeOf(g), 'one near this drop').toBeTruthy(); await vi.waitFor(() => expect(lodgeReady()).toBe(true));
    camp.refresh(); expect(count(camp, 'lodge', M.duff)).toBe(lodged('lodgeheap').attributes.position.count); expect(count(camp, 'lodge', M.bark.mat)).toBeGreaterThan(420 * 20); expect(count(camp, 'lodge', M.snow)).toBe(0);
    g.s.minute = 60 * 1440; expect(camp.refresh()).toBe(true); expect(count(camp, 'lodge', M.snow)).toBeGreaterThan(200); expect(camp.refresh()).toBe(false);
    camp.dispose();
  });

  it("has a lean-to's bed and logs under its tarp, not through it, and its faces out", async () => {
    await Promise.all([loadRaised(), loadModel('spruce'), loadModel('flora')]); expect(laidReady()).toBe(true);
    const g = game(), camp = over(g, FLAT, { thatch: new THREE.Texture(), eaves: new THREE.Texture() }), M = camp.mats, v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ray = new THREE.Raycaster(); g.s.structures = [put(g, 1, 'leanto', 0)]; camp.refresh(true); camp.group.updateMatrixWorld(true);
    const o = parts(camp).get('st1')!.o; let tarp: THREE.Mesh | null = null, seen = 0, through = 0; o.traverse((c) => { if ((c as THREE.Mesh).material === M.tarp) tarp = c as THREE.Mesh; }); expect(tarp).toBeTruthy();
    const n = tarp!.geometry.attributes.normal; let out = 0; for (let i = 0; i < n.count; i++) if (n.getY(i) > 0) out++; expect(out / n.count).toBeGreaterThan(0.98);
    o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh || ![M.thatch, M.laid?.boughs].includes(m.material as THREE.Material)) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); seen++; v.y -= 5; ray.set(v, up); ray.far = 5; if (ray.intersectObject(tarp!).length) through++; } });
    expect(seen).toBeGreaterThan(200); expect(through).toBe(0); camp.dispose();
  });

  it("stands with every post in the ground and the cairn's stones on it, on the steepest slopes too, and as it was above", () => {
    const feet: Record<string, [number, number][]> = { cache: [-0.715, 0.715].flatMap((x) => [-0.605, 0.605].map((z): [number, number] => [x, z])), rack: [-0.75, 0.75].flatMap((x) => [-0.42, 0.42].map((z): [number, number] => [x, z])) };
    const tops = (slope: Slope) => {
      const g = game(), camp = over(g, slope), v = new THREE.Vector3(); g.s.structures = [put(g, 1, 'cache', 0), put(g, 2, 'rack', 6), put(g, 3, 'cairn', 12), put(g, 4, 'cairn', 15), put(g, 5, 'cairn', 18)]; camp.refresh(true); camp.group.updateMatrixWorld(true);
      const above = g.s.structures.map((st) => {
        const o = parts(camp).get(`st${st.id}`)!.o, all: [number, number, number, number][] = [];
        o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh || m.material === camp.mats.snow) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); all.push([p.getX(i), p.getY(i), p.getZ(i), v.y - slope(v.x / S, v.z / S)]); } });
        // The ground under a post is looked up at its foot, which is where it has to reach.
        for (const [x, z] of feet[st.type] ?? []) { const at = all.filter((q) => Math.hypot(q[0] - x, q[2] - z) < 0.3); expect(at.length, st.type).toBeGreaterThan(0); expect(Math.min(...at.map((q) => q[3])), `${st.type}, the post at ${x}, ${z}`).toBeLessThan(-0.05); }
        if (st.type === 'cairn') for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, side = all.filter((q) => q[0] * Math.cos(a) + q[2] * Math.sin(a) > 0.3); expect(Math.min(...side.map((q) => q[3])), `the cairn's foot, ${k * 45} degrees round`).toBeLessThan(0.03); }
        return Math.max(...all.map((q) => q[1]));
      });
      camp.dispose(); return above;
    };
    const flat = tops(FLAT); tops((x, y) => 0.31 * x - 0.24 * y); expect(tops((x, y) => 0.9 * x + 0.8 * y)).toEqual(flat);
  });

  it('sets its lines and nets in the ice as built there: one hole to a tip-up, and a net under the ice stays under it', () => {
    const g = game(), camp = over(g), M = camp.mats, now = (g.s.minute = 40 * 1440), at = (dx: number) => g.idx(Math.floor(g.s.x) + dx, Math.floor(g.s.y));
    g.s.iceHoles = [at(0), at(3), at(6)]; g.s.iceUsed = { [at(0)]: now, [at(3)]: 0, [at(6)]: now };
    g.s.structures = [put(g, 1, 'tipup', 0, { biteAt: null }), put(g, 2, 'gillnet', 6, { foul: 3 })]; expect(g.lakeFrozen()).toBe(true); camp.refresh();
    const { set, water } = M.ice!, open = `hole${at(6)}`, skinned = `hole${at(3)}`, under = `hole${at(0)}`; expect(M.all).toContain(water);
    expect([...parts(camp).keys()].filter((k) => k.startsWith('hole')), 'one hole to each').toEqual([under, skinned, open]); expect(parts(camp).has('ice1')).toBe(false);
    expect(count(camp, 'st1', set)).toBe(ice('sticks', 'set')); expect(count(camp, under, set)).toBe(ice('rim')); expect(count(camp, under, water)).toBe(ice('water')); // (by itself, so that it stays when the sticks are taken up)
    expect(count(camp, skinned, water), 'skinned over').toBe(0); expect(count(camp, skinned, set)).toBe(ice('rim', 'skin'));
    // The hole you chop right above a net is a third one, between those it was set through.
    expect(count(camp, 'st2', set)).toBe(ice('netice')); expect(count(camp, 'ice2', set)).toBe(ice('rim', 'rim')); expect(count(camp, open, water)).toBe(ice('water'));
    g.s.structures[0].biteAt = now - 1; camp.refresh(); expect(count(camp, 'st1', set)).toBe(ice('sticks', 'up'));
    // In open water, with weed on it.
    g.s.minute = 3 * 1440; g.s.iceHoles = []; g.s.structures = [put(g, 2, 'gillnet', 6, { foul: 2 })]; camp.refresh(); expect(count(camp, 'st2', set)).toBe(ice('net', 'weed1', 'weed2'));
    camp.dispose();
  });
});
