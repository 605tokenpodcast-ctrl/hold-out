/** What you carry as it's seen and heard (#293), your clothes as they wear (#292), and food frozen hard (#294): which look goes with which state of the game. */
import { Stuffs } from '../src/acts/stuff';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
// The shared sound looks at the page as it's made.
vi.hoisted(() => { const page = globalThis as unknown as Record<string, unknown>; page.window = { innerWidth: 800, innerHeight: 600, addEventListener() {}, setTimeout: () => 1, clearTimeout() {} }; page.document ??= { addEventListener() {} }; page.matchMedia ??= () => ({ matches: false }); });
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import * as B from '../../src/sim/balance';
import { sound } from '../../src/ui/sound';
import { Camp } from '../src/camp';
import { bearing, heapsSeen, lashed, packSize, pileKey, pileOf, shouldered, stackSpot } from '../src/carry';
import { BONE } from '../src/figure';
import { cadence, footAt, running } from '../src/gait';
import { gearReady, loadGear } from '../src/gear';
import { Labour, begins, bites, ends } from '../src/gearsounds';
import { hungFar, hungKey, hungNow, hungSteam } from '../src/hung';
import { S } from '../src/kit';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import { Person, strideRate, type PersonState } from '../src/people';
import type { Plants } from '../src/plants';
import { FROZEN, rime, rimeOf } from '../src/rime';
import { Clothes, burntOf, dressIn, garbOf, garbU } from '../src/worn';

const game = (kit: string[] = []) => { const g = new Game(newGame('carry', 0, kit)); g.s.inv = {}; g.s.heaps = []; g.s.at = null; g.s.structures = []; return g; };
const camp = (g: Game, run = '') => new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures, run);
const built = (g: Game, type: Structure['type'], dx = 0, more: Partial<Structure> = {}) => { const st = { id: 900 + g.s.structures.length, type, x: g.tx + dx, y: g.ty, progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more } as Structure; g.s.structures.push(st); return st; };
type Parts = { parts: Map<string, { look: string; o: THREE.Object3D }> };
const part = (c: Camp, name: string) => [...(c as unknown as Parts).parts].find(([n]) => n.startsWith(name));

beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

describe('#293: what you carry', () => {
  it('bends you by what the rules weigh, fills the pack with gear and puts logs on your shoulder', () => {
    const g = game(); expect(bearing(g)).toEqual({ load: 0, pack: 0, logs: [] });
    g.s.inv = { robe: 2, hide: 6, meat_dried: 26000 }; const gear = bearing(g); expect(gear.load).toBeGreaterThan(0.1); expect(gear.pack).toBeGreaterThan(0.7); expect(gear.logs).toEqual([]);
    g.s.inv = { log: 2, green_birch: 1 }; const wood = bearing(g); expect(wood.logs).toEqual(['log', 'log', 'green_birch']); expect(wood.pack).toBeLessThan(0.1); expect(wood.load).toBeGreaterThan(0.5);
    g.s.inv = { log: 12 }; expect(bearing(g).logs).toHaveLength(4);
  });
  it('is nothing with your things set down round you, till you take them up', () => {
    const g = game(); g.s.inv = { log: 9, hide: 9, meat_dried: 30000 }; g.s.at = { x: g.tx, y: g.ty };
    expect(bearing(g)).toMatchObject({ load: 0, logs: [] });
    g.s.heft = 'wood'; const wood = bearing(g); expect(wood.logs.length).toBeGreaterThan(2); expect(wood.load).toBeGreaterThan(0.6); expect(wood.load).toBeLessThanOrEqual(1);
    g.s.heft = 'gear'; const gear = bearing(g); expect(gear.logs).toEqual([]); expect(gear.pack).toBeGreaterThan(0.7);
  });
  it('the pack swells with it and never jumps', () => {
    let was = packSize(0); for (let k = 0.02; k <= 1; k += 0.02) { const now = packSize(k); now.forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(was[i]); expect(v - was[i]).toBeLessThan(0.03); }); was = now; }
    expect(packSize(1)[2]).toBeGreaterThan(packSize(0)[2] * 1.5);
  });
  it("under a load the steps are shorter, a planted foot still goes back as fast as you go forward, and nobody else's change", () => {
    for (const load of [0.4, 1, 1.3]) for (const v of [0.8, 1.6, 2.6, 3.5, 5]) {
      const cycle = 2 / cadence(v, load); let down = 0; expect(cycle).toBeLessThan(2 / cadence(v)); expect(strideRate(v, load)).toBeCloseTo(cadence(v, load) * Math.PI);
      for (let p = 0; p < 0.995; p += 0.005) { const a = footAt(p, v, 0, 1, load), b = footAt(p + 0.005, v, 0, 1, load); if (a.down && b.down) { down++; expect(b.z - a.z).toBeCloseTo(v * cycle * 0.005, 6); } expect(Math.abs(b.z - a.z)).toBeLessThan(0.08); expect(a.y).toBeGreaterThanOrEqual(0); }
      expect(down).toBeGreaterThan(30);
    }
    expect(running(2.2, 1)).toBeLessThan(running(2.2)); expect(footAt(0.7, 2)).toEqual(footAt(0.7, 2, 0, 1, 0));
  });
  it('the figure leans into it, its feet staying where they land, and puts down what it had on its shoulder', () => {
    const lean = (bears: PersonState['bears']) => {
      const p = new Person('you'), dt = 1 / 60, bones = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones, chest = new THREE.Vector3(), hips = new THREE.Vector3(), v = 2.4, laden = bears!.load; let ph = 0, most = 0, z = 0; const was = new THREE.Vector3(), toe = new THREE.Vector3(); let planted = false;
      for (let i = 0; i < 200; i++) {
        p.root.position.z = z -= v * dt; p.update(dt, i * 1000 * dt, { stride: ph += strideRate(v, laden) * dt, speed: v, bears, laden }); p.root.updateMatrixWorld(true); if (i < 90) continue;
        const f = footAt(((ph - Math.PI / 2) / (Math.PI * 2) % 1 + 1) % 1, v, 0, 1, laden); bones[BONE.toeL].getWorldPosition(toe); if (f.down && f.heel < 0.05) { if (planted) most = Math.max(most, Math.hypot(toe.x - was.x, toe.z - was.z)); else was.copy(toe); planted = true; } else planted = false;
        for (const b of bones) for (const q of b.quaternion.toArray()) expect(Number.isFinite(q)).toBe(true);
      }
      bones[BONE.neck].getWorldPosition(chest); bones[BONE.pelvis].getWorldPosition(hips); const bent = (hips.z - chest.z) / (chest.y - hips.y), logs = bones[BONE.chest].children.filter((o) => o.type === 'Group').length, tied = bones[BONE.pack].children.filter((o) => o.type === 'Group').length;
      p.update(dt, 0, { stride: null, speed: 0, bears: { load: 0, pack: 0.3, logs: [] }, laden: 0 }); const left = [BONE.chest, BONE.pack].flatMap((n) => bones[n].children.filter((o) => o.type === 'Group')).length; p.dispose();
      return { bent, most, logs, tied, left };
    };
    const light = lean({ load: 0, pack: 0.3, logs: [] }), full = lean({ load: 1, pack: 1, logs: [] }), wood = lean({ load: 0.9, pack: 0.2, logs: ['log', 'log', 'green_birch'] });
    expect(full.bent).toBeGreaterThan(light.bent + 0.1); expect(wood.bent).toBeGreaterThan(light.bent + 0.08);
    for (const w of [light, full, wood]) { expect(w.most).toBeLessThan(0.03); expect(w.left).toBe(0); }
    expect([light.logs, full.logs, wood.logs, light.tied, full.tied]).toEqual([0, 0, 1, 0, 1]);
  });
  it('what is on you is one mesh each, small', () => {
    const m = new THREE.MeshLambertMaterial(), size = (b: { group(): THREE.Group }) => { const g = b.group(); let n = 0; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) n += (o as THREE.Mesh).geometry.index!.count / 3; }); expect(g.children).toHaveLength(1); return n; };
    expect(size(shouldered(new Stuffs(m, null), ['log', 'log', 'green_birch', 'green_spruce']))).toBeLessThan(1500); expect(size(lashed(m))).toBeLessThan(1400);
  });
});

describe('#293: what you set down', () => {
  it('is a heap by what is in it, out where nothing of yours stands; by a fire only the bags, and by a shelter or a cache none', () => {
    const g = game(); g.s.heaps = [{ x: g.tx + 20, y: g.ty, inv: { log: 5, stick: 6, fish_dried: 6000, hide: 2 } }, { x: g.tx + 40, y: g.ty, inv: { cordage: 3 } }];
    expect(heapsSeen(g)).toEqual([{ x: g.tx + 20, y: g.ty, pile: { logs: 3, sticks: 1, bundles: 1, bags: 2, meat: 0, stiff: false, robbed: false } }]);
    built(g, 'campfire', 21); expect(heapsSeen(g)[0].pile).toMatchObject({ logs: 0, sticks: 0, bags: 2 });
    built(g, 'cache', 22); expect(heapsSeen(g)).toEqual([]);
  });
  it("what lies round you is there too, but for what you've taken up", () => {
    const g = game(); g.s.inv = { log: 5, meat_dried: 9000, robe: 1 }; g.s.at = { x: g.tx, y: g.ty, kept: true };
    expect(heapsSeen(g)[0].pile).toMatchObject({ logs: 3, bags: 2, bundles: 1 });
    g.s.heft = 'wood'; expect(heapsSeen(g)[0].pile).toMatchObject({ logs: 0, bags: 2 });
    g.s.heft = 'gear'; expect(heapsSeen(g)[0].pile).toMatchObject({ logs: 3, bags: 0, bundles: 0 });
  });
  it('always shows something, whatever is in it, and shows a raid', () => { const g = game(); expect(pileOf(g, { stone: 3 }).bundles).toBe(1); expect(pileKey(pileOf(g, { log: 1 }, true))).not.toBe(pileKey(pileOf(g, { log: 1 }))); });
  it('is stacked a step off from your boots, on clear ground', () => {
    const [x, z] = stackSpot({ x: 0, z: 0 }, () => true); expect(Math.hypot(x, z)).toBeGreaterThan(1); expect(Math.hypot(x, z)).toBeLessThan(1.8);
    const [a] = stackSpot({ x: 0, z: 0 }, (q) => q > 0.5); expect(a).toBeGreaterThan(0.5);
    expect(stackSpot({ x: 40, z: 40 }, () => true)).toEqual([0, 0]);
  });
  it('comes, changes and goes with the camp, and lies where it was left when you come back', async () => {
    await loadGear(); expect(gearReady()).toBe(true);
    const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const g = game(); g.s.inv = { log: 3, meat_raw: 6000, hide: 2 }; g.s.at = { x: g.tx, y: g.ty, kept: true }; const c = camp(g, 'r1'); c.refresh(true);
    const [, one] = part(c, 'heap')!, at = one.o.position.clone(), look = one.look; expect(one.o.children.length).toBeLessThanOrEqual(4); expect(Math.hypot(at.x - g.s.x * S, at.z - g.s.y * S)).toBeGreaterThan(0.8);
    expect(c.refresh()).toBe(false); g.s.frost = 1; expect(c.refresh(), 'frozen, the sacks are rimed').toBe(true); g.s.inv.log = 0; expect(c.refresh()).toBe(true); expect(part(c, 'heap')![1].look).not.toBe(look);
    g.s.x += 1.4; const again = camp(g, 'r1'); again.refresh(true); expect(part(again, 'heap')![1].o.position.distanceTo(at)).toBeLessThan(1e-6);
    let freed = 0; part(c, 'heap')![1].o.traverse((o) => (o as THREE.Mesh).geometry?.addEventListener('dispose', () => freed++)); g.s.at = null; g.s.inv = {}; c.refresh(); expect(part(c, 'heap')).toBeUndefined(); expect(freed).toBeGreaterThan(0); vi.unstubAllGlobals(); vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } });
  });
});

describe('#292: coat, boots and mittens', () => {
  it('show how worn they are, what they are mended with, and what the fire has done to them', () => {
    const g = game(); expect(garbOf(g)).toEqual({ worn: [0, 0, 0], mend: [0, 0, 0], burnt: [false, false], off: false });
    g.s.gear.coat = 40; g.s.gear.boots = 0; g.s.gear.mitts = 88; g.s.gear.mittsPatch = 2; const k = garbOf(g);
    expect(k.worn[0]).toBeCloseTo(0.5); expect(k.worn[1]).toBe(1); expect(k.worn[2], 'mended is not new').toBeGreaterThan(0.1); expect(k.mend).toEqual([0, 0, 2]);
  });
  it('remember a scorching from the journal, till that one is patched', () => {
    const g = game(), c = new Clothes(); expect(c.of(g).burnt).toEqual([false, false]);
    g.event('scorched a boot drying it'); expect(c.of(g).burnt).toEqual([true, false]);
    g.s.dayFlags.events = []; g.s.journal.push({ day: 3, text: 'Caught two fish. Scorched a mitten drying it, scorched a boot drying it.' }); expect(burntOf(g)).toEqual([true, true]);
    const u = garbU(); dressIn(u, garbOf(g), 0); expect(u.uBurnt.value.toArray()).toEqual([1, 1]);
    g.s.gear.bootsPatch = 1; dressIn(u, garbOf(g), 1); expect(u.uBurnt.value.toArray()).toEqual([0, 1]); expect(u.uTuck.value).toBe(1);
  });
  it('hang by the fire while they dry: closer and darker as the time runs out, or well back and safe', () => {
    const g = game(); built(g, 'campfire', 0, { fuel: 300, fierce: 9e9 }); g.s.survivor.wetness = 80; expect(hungNow(g)).toBeNull(); expect(hungSteam(g)).toBe(0);
    g.s.dry = { till: g.s.minute + B.SCORCH_GRACE }; const near = hungNow(g)!, steam = hungSteam(g); expect(near.toast).toBe(0); expect(steam).toBeGreaterThan(0.8);
    const c = camp(g); c.refresh(true); expect(part(c, 'hung')).toBeTruthy(); const keys = new Set([hungKey(near)]);
    for (let i = 0; i < B.SCORCH_GRACE; i++) { g.s.minute++; keys.add(hungKey(hungNow(g))); } expect(hungNow(g)!.toast).toBe(3); expect(keys.size).toBe(4); expect(hungSteam(g)).toBeLessThan(steam); expect(c.refresh(), 'it goes brown before your eyes').toBe(true);
    const at = part(c, 'hung')![1].o.position.clone(); g.s.dry = { back: true }; expect(hungFar(hungNow(g)!)).toBeGreaterThan(hungFar(near)); expect(hungSteam(g)).toBeLessThan(steam / 2); c.refresh(); expect(part(c, 'hung')![1].o.position.distanceTo(at)).toBeGreaterThan(0.3);
    g.s.dry = null; c.refresh(); expect(part(c, 'hung')).toBeUndefined();
  });
});

describe('#294: frozen food', () => {
  it('rimes over as it freezes and loses it as it thaws, evenly', () => {
    const g = game(); expect(rimeOf(g)).toBe(0); g.s.frost = B.FROZEN_FROM; expect(rimeOf(g)).toBeGreaterThan(0.6); g.s.frost = 1; expect(rimeOf(g)).toBe(1);
    FROZEN.uFrozen.value = 0; rime(g, 0.1); expect(FROZEN.uFrozen.value).toBeLessThan(0.3); for (let i = 0; i < 100; i++) rime(g, 0.1); expect(FROZEN.uFrozen.value).toBe(1);
    g.s.frost = 0; for (let i = 0; i < 100; i++) rime(g, 0.1); expect(FROZEN.uFrozen.value).toBe(0);
  });
  it('knocks like a stone going in the pot, or set down with your load, and only then', () => {
    const g = game(['pot']); g.s.inv = { meat_raw: 4000 }; expect(begins('cook', g)).toEqual({}); g.s.frost = 1; expect(begins('cook', g)).toEqual({ clunk: 'pot' }); expect(begins('tea', g)).toEqual({}); expect(begins('tuck', g)).toEqual({ clunk: 'dry' });
    expect(ends('setdown', g, undefined)).toEqual({ down: true, wood: false, clunk: true }); expect(ends('unshoulder', g, 'wood')).toEqual({ down: true, wood: true }); expect(ends('shoulder-wood', g, undefined)).toEqual({ up: true, wood: true }); expect(ends('cook', g, undefined)).toBeNull();
    g.s.inv = { fat: 4000 }; expect(begins('cook', g)).toEqual({});
  });
  it('is cut with a knock and a saw when the kill has frozen through', () => {
    const g = game(['knife']); g.s.carcass = { x: g.tx, y: g.ty, kind: 'deer', kcal: 40000, at: g.s.minute - 900 } as Game['s']['carcass'];
    vi.spyOn(g, 'air', 'get').mockReturnValue(0); expect(begins('haul', g)).toEqual({ cut: true }); expect(begins('fill', g)).toEqual({});
    vi.spyOn(g, 'air', 'get').mockReturnValue(30); expect(begins('haul', g)).toEqual({}); vi.restoreAllMocks();
  });
  it('knows the lines the rules say when you gnaw at it, or a tooth goes', () => {
    const g = game(), said: string[] = []; g.onLog = (e) => void said.push(e.text); g.s.frost = 1; g.s.toothMin = 0;
    return import('../../src/sim/frozen').then(({ gnawed }) => { vi.spyOn(g.rng, 'chance').mockReturnValueOnce(false).mockReturnValueOnce(true); gnawed(g); gnawed(g); expect(said.map(bites)).toEqual(['gnaw', 'tooth']); expect(bites('You eat your fill.')).toBeNull(); });
  });
});

describe('#293: your breath under it', () => {
  const s = sound as unknown as Record<string, unknown>; let breaths = 0;
  beforeEach(() => { breaths = 0; s.enabled = true; s.ctx = { state: 'running', currentTime: 0 }; s.breath = () => { breaths++; }; });
  it('comes on as you walk laden, dies away when you stop, and is silent muted or going light', () => {
    const L = new Labour(), go = (secs: number, load: number, moving: boolean) => { breaths = 0; for (let i = 0; i < secs * 30; i++) L.update(1 / 30, load, moving); return breaths; };
    expect(go(10, 0.1, true)).toBe(0); expect(go(12, 1, true)).toBeGreaterThan(4); go(20, 1, false); expect(L.k).toBeLessThan(0.05); expect(go(10, 1, false)).toBe(0);
    s.enabled = false; expect(go(12, 1, true)).toBe(0); s.enabled = true; s.ctx = null;
  });
});
