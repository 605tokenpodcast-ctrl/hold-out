/** A cabin's chimney as tar builds in it, takes fire, and has burned out (#298). Looks only. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { RUMBLE_MIN, TAR_STAGES } from '../../src/sim/balance';
import { Camp } from '../src/camp';
import { HearthMouth, MOUTH, blackened, chimneySmoke, crust, fallenSoot, flueKey, roarOf, tarStep } from '../src/chimney';
import type { Puffs } from '../src/fx';
import { loadGear } from '../src/gear';
import { rand } from '../src/kit';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';

const cabin = (more: Partial<Structure> = {}) => ({ id: 900, type: 'cabin', x: 0, y: 0, progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more }) as Structure;
const fire = (fuel = 200) => ({ id: 901, type: 'campfire', x: 0, y: 0, progress: 99, built: true, fuel, lastCheck: 0 }) as Structure;
const home = (more: Partial<Structure> = {}) => {
  const g = new Game(newGame('tar', 0, [])), c = cabin({ ...more, x: Math.floor(g.s.x), y: Math.floor(g.s.y) }), f = fire(); f.x = c.x; f.y = c.y; g.s.inv = {}; g.s.structures = [c, f];
  return { g, c, f, camp: new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures) };
};
const none = { add() {} } as unknown as Puffs;
/** Counts what's thrown up: where, and which way it goes. */
const tally = () => { const all: { y: number; vy: number }[] = []; return { all, add(_x: number, y: number, _z: number, _vx: number, vy: number) { all.push({ y, vy }); } }; };
beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadGear(); });
beforeEach(() => { const r = rand(298); vi.spyOn(Math, 'random').mockImplementation(() => r()); });
afterEach(() => { vi.restoreAllMocks(); });

describe('tar in the chimney (#298)', () => {
  it('draws worse the more there is: the smoke crawls out, darker and wider, and the stones blacken by its stages', () => {
    const at = (tar: number) => chimneySmoke(cabin({ tar }), fire()), all = [0, ...TAR_STAGES, 100].map(at);
    for (let i = 1; i < all.length; i++) { expect(all[i].lift!).toBeLessThanOrEqual(all[i - 1].lift!); expect(all[i].black!).toBeGreaterThanOrEqual(all[i - 1].black!); expect(all[i].wide).toBeGreaterThanOrEqual(all[i - 1].wide); }
    expect(all[0].black).toBe(0); expect(all[4].lift).toBeLessThan(0.45); expect(all[0].lift).toBe(1);
    expect([0, 34, 35, 54, 55, 71, 72, 100].map((tar) => tarStep(cabin({ tar })))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(blackened(0.2, cabin())).toBe(0.2); expect(blackened(0.2, cabin({ tar: 60 }))).toBeGreaterThan(0.8); expect(blackened(0.9, cabin({ tar: 40 })), 'never cleaner than its fires left it').toBe(0.9); expect(blackened(0, cabin({ scorched: true }))).toBe(1);
  });
  it('mutters, louder till it catches, and then roars; and goes up in flames that smoke leaves black', () => {
    const c = cabin({ rumble: 1000 }); let was = 0; for (let m = 1000 - RUMBLE_MIN; m <= 1000; m += 3) { const k = roarOf(c, m); expect(k).toBeGreaterThan(was); was = k; } expect(was).toBeLessThan(0.8);
    expect(roarOf(cabin({ flue: 1000 }), 1010)).toBe(1); expect(roarOf(cabin({ tar: 90 }), 5)).toBe(0); expect(roarOf(null, 5)).toBe(0);
    const S = chimneySmoke(cabin({ flue: 5 }), null); expect(S.fire).toBe(1); expect(S.black).toBeGreaterThan(0.7); expect(S.thick).toBeGreaterThan(2);
  });
  it('is told apart in the camp by its stage, its fire and its scorched roof, and by nothing in between', () => {
    expect(new Set([cabin(), cabin({ tar: 40 }), cabin({ tar: 60 }), cabin({ tar: 80 }), cabin({ tar: 80, flue: 4 }), cabin({ scorched: true })].map(flueKey)).size).toBe(6); expect(flueKey(cabin({ tar: 36 }))).toBe(flueKey(cabin({ tar: 50 })));
    const { c, f, camp } = home({ tar: 80 }), see = () => { const fresh = camp.refresh(); camp.animate(0.05, 1, none, none); return fresh; }, flames = () => camp.group.children.filter((o) => (o as THREE.Mesh).isMesh && !!((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms?.dull).length;
    see(); expect(flames()).toBe(0); expect(camp.plumes.length).toBe(1); const door = camp.glows(); expect(door.length).toBe(1);
    c.flue = 10; expect(see()).toBe(true); expect(flames()).toBe(3); expect(see()).toBe(false); const [G] = camp.glows(); expect(G.y, 'up at its top').toBeGreaterThan(4.5); expect(G.power).toBeGreaterThan(door[0].power * 5);
    f.fuel = 0; see(); expect(camp.plumes.length, 'its hearth is cold, and still it burns').toBe(1); expect(flames()).toBe(3);
    delete c.flue; delete c.tar; c.scorched = true; expect(see()).toBe(true); expect(flames()).toBe(0); expect(camp.plumes.length).toBe(0); camp.dispose();
  });
  it('lets down soot from the second stage, coughs when the air is all at once worse, and rains fire while it burns', () => {
    const run = (c: Structure, f: Structure | null, doing = { sweep: 0, snow: 0, ash: 0 }, worse = 0) => {
      const m = new HearthMouth(), smoke = tally(), sparks = tally(); let coughs = 0;
      for (let i = 0; i < 400; i++) { if (worse && i === 100) c.stale = (c.stale ?? 0) + worse; m.update(0.05, c, f, [0, 0, 0], smoke as unknown as Puffs, sparks as unknown as Puffs, 0.5, 0.5, 1, doing, () => { coughs++; }); }
      return { soot: smoke.all.filter((q) => q.vy < 0).length, smoke: smoke.all.filter((q) => q.vy > 0).length, sparks: sparks.all.length, coughs };
    };
    expect(run(cabin(), fire())).toEqual({ soot: 0, smoke: 0, sparks: 0, coughs: 0 }); expect(run(cabin({ tar: 40 }), fire())).toMatchObject({ soot: 0, sparks: 0 }); expect(run(cabin({ tar: 40 }), fire()).smoke, 'it hangs in the mouth').toBeGreaterThan(5);
    const two = run(cabin({ tar: 60 }), fire()), three = run(cabin({ tar: 80 }), fire()); expect(two.soot).toBeGreaterThan(10); expect(three.soot).toBeGreaterThan(two.soot);
    expect(run(cabin({ tar: 80 }), fire(), undefined, 0.4).coughs).toBe(1); expect(run(cabin({ tar: 80 }), fire(), undefined, 0.02).coughs, 'the slow way it goes stale').toBe(0); expect(run(cabin({ tar: 80 }), null, undefined, 0.4).coughs).toBe(0);
    expect(run(cabin({ tar: 80, flue: 3 }), null).sparks).toBeGreaterThan(1000); expect(run(cabin({ tar: 90 }), null, { sweep: 1, snow: 0, ash: 0 }).soot, 'swept').toBeGreaterThan(three.soot * 4);
    const D = tally(); new HearthMouth().douse([0, 0, 0], D as unknown as Puffs, 1, 0.5, 0.7); expect(D.all.length).toBeGreaterThan(25); expect(D.all.every((q) => q.vy > 0)).toBe(true);
  });
  it('leaves a crust and fallen soot that stay about the hearth, the same every time', () => {
    for (const q of crust(3, rand(1))) { expect(Math.abs(q.at[0])).toBeLessThan(MOUTH.half + 0.02); expect(q.at[1]).toBeLessThan(MOUTH.high + 0.05); expect(q.size[1]).toBeLessThan(0.1); }
    expect([0, 1, 2, 3].map((n) => crust(n, rand(1)).length > 0)).toEqual([false, false, false, true]); expect([0, 1, 2, 3].map((n) => fallenSoot(n, rand(1)).length > 0)).toEqual([false, false, true, true]);
    expect(crust(3, rand(4))).toEqual(crust(3, rand(4))); for (const q of fallenSoot(3, rand(2))) expect(Math.hypot(q.x, q.z)).toBeLessThan(1.1);
  });
  it('goes on in a room you stand in, with no more lights than before, and all of it gone when you leave', () => {
    const { g, c, f, camp } = home({ tar: 90 }), own = new RoomMats({} as Textures), room = new Room(g, c, camp.mats, {} as Textures, own), lights = () => { const n: string[] = []; room.scene.traverse((o) => { if ((o as THREE.Light).isLight) n.push(o.type); }); return n.sort(); };
    const was = lights(); room.update(0.05); c.flue = g.s.minute; f.wetSpruce = f.fuel; for (let i = 0; i < 30; i++) room.update(0.05); room.douse(1); room.flash = 1; room.update(0.05); expect(lights()).toEqual(was); expect(was).toEqual(['DirectionalLight', 'HemisphereLight', 'PointLight', 'PointLight', 'SpotLight']);
    expect(room.sparks.points.visible).toBe(true); const at = room.fireside(0.9); expect(at.yaw).toBe(0); expect(Math.abs(at.z)).toBeLessThan(2); room.dispose(); own.dispose(); camp.dispose();
  });
});
