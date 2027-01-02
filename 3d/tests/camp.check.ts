/** What you see of a camp as it changes: food on the raised cache (#206), and the Blender tools and lashings however late they come (#204). */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { SHELTER_TYPES } from '../../src/sim/data';
import { Tile } from '../../src/sim/world';
import { BODY } from '../src/eye';
import { CACHE_BUNDLES } from '../../src/game/camp-stores';
import { begin } from '../src/acts';
import { ACTS } from '../src/acts/index';
import { loadActs } from '../src/acts/late';
import { Camp, fireLay, inHearth, ringOf } from '../src/camp';
import { gearReady, loadGear, loadRaised, toolsReady } from '../src/gear';
import { hangKey, hangs, poleFor } from '../src/hides3d';
import { S, isHomely, rand } from '../src/kit';
import type { Land } from '../src/land';
import { loadModel, model } from '../src/models';
import type { Textures } from '../src/paint';
import { Person } from '../src/people';
import type { Puffs } from '../src/fx';
import type { Plants } from '../src/plants';

await loadActs();

/** A camp on flat, bare ground. */
const over = (g: Game, run = '') => new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures, run);
const camped = (...types: Structure['type'][]) => {
  const g = new Game(newGame('camp', 0, [])); g.s.inv = {};
  g.s.structures = types.map((type, i) => ({ id: 900 + i, type, x: Math.floor(g.s.x) + i * 6, y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 }) as Structure);
  return { g, camp: over(g) };
};
const corners = (o: THREE.Object3D, m: THREE.Material | null) => { let n = 0; o.traverse((c) => { const x = c as THREE.Mesh; if (x.isMesh && x.material === m) n += x.geometry.attributes.position.count; }); return n; };

describe('the camp', () => {
  beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('#206: stands the food you keep on the raised cache, and thins it as it goes', async () => {
    const { g, camp } = camped('cache'), look = (inv: Record<string, number>) => { g.s.inv = inv; camp.refresh(); return camp; };
    // The plain sacks first: nothing has come yet.
    for (const made of [false, true]) {
      if (made) { await loadGear(); await loadRaised(); expect(gearReady()).toBe(true); }
      const of = () => (made ? camp.mats.gear!.food : camp.mats.cloth);
      look({ log: 30, water: 5 }); expect(corners(camp.group, of()), 'bare').toBe(0);
      const seen = [50, 2000, 5000, 10000, 30000].map((n) => corners(look({ fish_raw: n / 2, pemmican: n / 2, log: 30 }).group, of()));
      const one = seen[0]; expect(one).toBeGreaterThan(0); expect(seen.map((n) => Math.round(n / one * 50) / 50), 'a sack for each (one has a corner or two more than another)').toEqual(CACHE_BUNDLES.slice(1));
      const built = camp.built; look({ fish_raw: 14900, pemmican: 14900, log: 30 }); expect(camp.built, 'a mouthful changes nothing').toBe(built);
      look({ fish_raw: 0 }); expect(corners(camp.group, of()), 'eaten up').toBe(0);
    }
    g.s.structures[0].built = false; look({ pemmican: 9000 }); expect(corners(camp.group, camp.mats.gear!.food), 'not built yet').toBe(0);
    camp.dispose();
  });

  it("a fire that was burning when you came has its column of smoke up; one you've just lit, or lit again, hasn't yet", () => {
    const { g } = camped('campfire', 'campfire'), [old, out] = g.s.structures, puffs = { add() {} } as unknown as Puffs; old.fuel = 200; const camp = over(g);
    const fresh = () => { camp.refresh(); camp.animate(1 / 60, 0, puffs, puffs); return Object.fromEntries(camp.plumes.map((p) => [p.id, !!p.fresh])); };
    expect(fresh()).toEqual({ [old.id]: false });
    out.fuel = 60; g.s.structures.push({ ...old, id: 950, x: old.x + 3, fuel: 60 }); // finishBuild() gives a new one its wood as it's built
    expect(fresh()).toEqual({ [old.id]: false, [out.id]: true, 950: true }); expect(fresh()).toEqual({ [old.id]: false, [out.id]: false, 950: false });
    camp.dispose();
  });

  it('burns clear of every shelter, whichever way that was put up and wherever by it the rules have the fire', () => {
    const g = new Game(newGame('green', 0, [])), X = 80, Y = 80, S2 = 2; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { g.world.tiles[g.idx(X + i, Y + j)] = Tile.Meadow; g.objIndex.delete(g.idx(X + i, Y + j)); }
    const camp = over(g), sums = camp as unknown as { dirs: Map<number, number>; offWalls(x: number, y: number, at: [number, number]): [number, number] }, one = (type: string, x = X, y = Y, id = 900) => ({ id, type, x, y, progress: 9999, built: true, fuel: type === 'campfire' ? 60 : 0, lastCheck: 0 }) as Structure; let moved = 0;
    const clear = (type: string, x: number, z: number, k: string) => { const [dx, dz] = camp.dirOf(g.s.structures[0]), u = x - (X + 0.5) * S2, v = z - (Y + 0.5) * S2, a = -u * dz + v * dx, b = u * dx + v * dz, B = BODY[type]; expect(Math.abs(a) > B.half + 0.6 || b < -0.25 || b > B.far + 0.4, `${type} ${k}: across ${a.toFixed(2)}, in ${b.toFixed(2)}`).toBe(true); };
    for (const type of ['leanto', 'debris', 'quinzhee', 'aframe', 'cabin']) for (let k = 0; k < 8; k++) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) for (const at of [[0, 0], [0.9, -0.5], [-0.5, 0.9]] as [number, number][]) {
      const fire = one('campfire', X + x, Y + y, 901); g.s.structures = [one(type), fire]; if (inHearth(g, fire)) continue;
      sums.dirs.set(900, k); const to = sums.offWalls(fire.x, fire.y, at); clear(type, (fire.x + 0.5) * S2 + to[0], (fire.y + 0.5) * S2 + to[1], `${k} ${x},${y}`); expect(sums.offWalls(fire.x, fire.y, to), 'and stays there').toEqual(to); if (Math.hypot(to[0] - at[0], to[1] - at[1]) > 1) moved++;
    }
    // And drawn there, tended there and lit there: a run from before this, whose lean-to has its back to its fire; and with two shelters side by side.
    g.s.structures = [one('leanto'), one('campfire', X, Y + 1, 901)]; sums.dirs.set(900, 4); camp.refresh(true); const { x, z } = camp.fires[0].at; clear('leanto', x, z, 'drawn'); expect(camp.fireAt(901)!.x * S2).toBeCloseTo(x, 1); expect(camp.fireAt(901)!.y * S2).toBeCloseTo(z, 1);
    g.s.structures.push(one('debris', X, Y - 2, 902)); sums.dirs.set(902, 4); camp.refresh(true); clear('leanto', camp.fires[0].at.x, camp.fires[0].at.z, 'beside another'); const was = { ...camp.fires[0].at }; camp.refresh(true); expect(camp.fires[0].at).toMatchObject(was); camp.dispose();
    expect(moved).toBeGreaterThan(20);
  });

  it('puts a lean-to up with its open side to where its fire goes', () => {
    const g = new Game(newGame('green', 0, [])), X = 80, Y = 80; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { g.world.tiles[g.idx(X + i, Y + j)] = Tile.Meadow; g.objIndex.delete(g.idx(X + i, Y + j)); }
    for (const type of ['leanto', 'debris', 'quinzhee'] as const) { g.s.structures = [{ id: 900, type, x: X, y: Y, progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure]; const camp = over(g); expect(camp.dirOf(g.s.structures[0])[1]).toBeLessThan(-0.5); camp.dispose(); }
  });

  it('lays a new fire a step in front of you, not under your boots', () => {
    const open = () => true, shut = () => false, r = rand(11), ahead = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)];
    for (let i = 0; i < 400; i++) {
      const p = { x: r() * 2 - 1, z: r() * 2 - 1 }, yaw = r() * 7, [fx, fz] = ahead(yaw);
      // With clear ground all round it's straight ahead, unless that's well off its own tile.
      const [x, z] = fireLay(p, yaw, open), gap = Math.hypot(x - p.x, z - p.z); expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(0.9); expect(gap, 'clear of your boots').toBeGreaterThan(0.8);
      if (Math.max(Math.abs(p.x + fx * 0.95), Math.abs(p.z + fz * 0.95)) <= 0.9) { expect(x).toBeCloseTo(p.x + fx * 0.95, 1); expect(z).toBeCloseTo(p.z + fz * 0.95, 1); }
      // Hemmed in, it stays on its own tile, and as far from you as that allows or nearly.
      const [u, v] = fireLay(p, yaw, shut); expect(Math.max(Math.abs(u), Math.abs(v))).toBeLessThanOrEqual(0.55); expect(Math.hypot(u - p.x, v - p.z), `hemmed in at ${p.x},${p.z} facing ${yaw}`).toBeGreaterThan(0.7);
      // Round what's standing there already, if it can be.
      const [a, b] = fireLay(p, yaw, open, (q, w) => Math.hypot(q - x, w - z) < 0.3); expect(Math.hypot(a - x, b - z)).toBeGreaterThanOrEqual(0.3);
    }
    expect(fireLay({ x: 2.4, z: 0.3 }, 1, open), 'laid from a tile away, as before a lean-to').toEqual([0, 0]);
  });

  it("a fire under an A-frame's or a cabin's roof is its hearth's, wherever under it the rules have it; a lean-to's burns out in front and smokes there", () => {
    const g = new Game(newGame('camp', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y), puffs = { add() {} } as unknown as Puffs;
    const at = (id: number, type: Structure['type'], X: number, Y: number, fuel = 0) => ({ id, type, x: X, y: Y, progress: 9999, built: true, fuel, lastCheck: 0 }) as Structure;
    for (const type of ['cabin', 'aframe', 'leanto', 'debris'] as const) for (const [dx, dy] of [[0, 0], [1, 0], [0, -1], [1, 1]]) {
      g.s.structures = [at(1, type, x + 20, y), at(2, 'campfire', x + 20 + dx, y + dy, 200)]; const camp = over(g), [home, fire] = g.s.structures, hearth = type === 'cabin' || type === 'aframe';
      camp.refresh(); camp.animate(1 / 60, 1, puffs, puffs);
      expect(g.fireInside(home), 'the rules have it under the roof').toBe(fire); expect(inHearth(g, fire), `${type} ${dx},${dy}`).toBe(hearth);
      expect(camp.fires.length, 'drawn out of doors').toBe(hearth ? 0 : 1); expect(camp.targets.some((t) => t.id === 2)).toBe(!hearth);
      expect(camp.fireAt(2), 'somewhere to turn to as you feed it, out of doors').toEqual(hearth ? null : { x: camp.fires[0].at.x / S, y: camp.fires[0].at.z / S });
      // One column of smoke: from the chimney or the smoke hole, or from the flames.
      expect(camp.plumes.map((p) => p.id)).toEqual(hearth ? [-1] : [2]); if (!hearth) expect(camp.plumes[0].at.distanceTo(camp.fires[0].at)).toBeLessThan(1);
      expect(camp.glows().length).toBe(1);
      // Before the walls are up it burns where it was lit.
      home.built = false; camp.refresh(); expect(camp.fires.length).toBe(1); camp.dispose();
    }
  });

  it("#245: a cabin's door stands ajar; shut, its boards fill the doorway, and the firelight shows at the window alone", () => {
    const { g, camp } = camped('cabin'), [home] = g.s.structures, puffs = { add() {} } as unknown as Puffs; g.s.structures.push({ ...home, id: 950, type: 'campfire', fuel: 200 });
    /** How far past the face of the wall you see in at the doorway (metres), at the least and the most over all of it; and how high the light by the cabin is, how strong, and how far along the wall from the middle of the doorway. */
    const seen = () => {
      camp.refresh(); camp.animate(2, 0, puffs, puffs); const o = (camp as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts.get(`st${home.id}`)!.o, wall = -0.8, far: number[] = []; o.updateMatrixWorld(true);
      for (const x of [-0.4, -0.25, 0.05, 0.2, 0.4]) for (const y of [0.15, 0.7, 1.2, 1.8]) far.push(new THREE.Raycaster(o.localToWorld(new THREE.Vector3(x, y, wall + 3)), new THREE.Vector3(0, 0, -1).transformDirection(o.matrixWorld)).intersectObject(o, true)[0].distance - 3);
      const [glow, ...more] = camp.glows(); expect(more).toEqual([]); const at = o.worldToLocal(new THREE.Vector3(glow.x, glow.y, glow.z));
      return { near: Math.min(...far), deep: Math.max(...far), power: glow.power, along: at.x, out: at.z - wall };
    };
    const open = seen(), built = camp.built; expect(open.near).toBeGreaterThan(0.5); expect(open.along).toBeCloseTo(0, 5); expect(open.out).toBeGreaterThan(0.3);
    home.doorShut = true; const shut = seen(); expect(camp.built).toBe(built + 1); expect(shut.deep, 'boards all over the doorway').toBeLessThan(0); expect(shut.near, 'and close up against its posts').toBeGreaterThan(-0.3);
    expect(shut.power).toBeLessThan(open.power * 0.6); expect(shut.power).toBeGreaterThan(open.power * 0.15); expect(shut.along, 'by the window').toBeCloseTo(1.4, 1); expect(shut.out).toBeGreaterThan(0.3);
    delete home.doorShut; expect(seen()).toEqual(open); camp.dispose();
  });

  it("the trodden ring is round the shelter whose cover you're in, or else the nearest near you, and fades as you walk off", () => {
    const g = new Game(newGame('camp', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y), stand = (X: number, Y: number) => { g.s.x = X; g.s.y = Y; return ringOf(g); };
    const at = (id: number, type: Structure['type'], X: number, Y: number, built = true) => ({ id, type, x: X, y: Y, progress: 9999, built, fuel: 0, lastCheck: 0 }) as Structure;
    expect(ringOf(g), 'no shelter, no ring').toBeNull();
    g.s.structures = [at(1, 'leanto', x + 20, y), at(2, 'cabin', x + 26, y), at(3, 'aframe', x + 22, y, false), at(4, 'campfire', x + 21, y + 4)];
    // As far out as its cover reaches by the rules, and all of it while you're in that cover.
    const mine = stand(x + 20.5 + 2.2, y + 0.5)!; expect(g.shelterHere()?.id).toBe(1); expect(mine).toEqual({ x: (x + 20.5) * S, z: (y + 0.5) * S, r: 2.3 * S, show: 1 });
    expect(stand(x + 20.5 + 2.4, y + 0.5), 'a stride outside it').toEqual(mine); expect(g.shelterHere()).toBeNull();
    // The one whose cover you're in; between two, the nearer one's (built ones only: the A-frame's frame between them counts for nothing).
    expect(stand(x + 24.5, y + 0.5)!.x).toBe((x + 26.5) * S); expect(stand(x + 23.2, y + 0.5)!.x).toBe((x + 20.5) * S); expect(stand(x + 23.6, y + 0.5)!.x).toBe((x + 26.5) * S);
    // Out of sight a few tiles off: all of it at five, none by seven.
    expect(stand(x + 15.6, y + 0.5)!.show).toBe(1); const far = stand(x + 14.5, y + 0.5)!.show; expect(far).toBeGreaterThan(0.2); expect(far).toBeLessThan(0.8); expect(stand(x + 13.4, y + 0.5)).toBeNull();
    // And gone when the run is over.
    g.s.x = x + 20.5; g.s.exit = { kind: 'evac' } as never; expect(ringOf(g)).toBeNull();
  });

  it('#204: changes to the tools and lashings built in Blender when they come after the run has begun', async () => {
    expect(toolsReady()).toBe(false);
    const { camp } = camped('leanto'), you = new Person('you'), stand = { stride: null, speed: 0 }, doing = begin('fell-axe', ACTS['fell-axe'], 3000), chop = (ms: number) => ({ ...stand, act: { doing, ms } });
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
    let turned = 0;
    for (let seed = 0; seed < 8; seed++) {
      const run = `camp${seed}|0`, g = new Game(newGame(`camp${seed}`, 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y), at = (id: number, type: Structure['type'], X: number, Y: number) => ({ id, type, x: X, y: Y, progress: 9999, built: true, fuel: 0, lastCheck: 0 }) as Structure;
      g.s.structures = [at(1, 'cabin', x, y)]; const cabin = g.s.structures[0], was = over(g, run).dirOf(cabin);
      expect(over(g, run).dirOf(cabin)).toEqual(was);
      for (const o of g.world.objects) if (Math.hypot(o.x - x, o.y - y) < 4 && g.amountOf(o) > 0) g.deplete(o, g.amountOf(o));
      g.s.structures.push(at(2, 'rack', Math.round(x + was[0] * 1.2), Math.round(y + was[1] * 1.2)));
      expect(over(g, run).dirOf(cabin), `seed ${seed}`).toEqual(was);
      const fresh = over(g, '').dirOf(cabin); if (fresh[0] !== was[0] || fresh[1] !== was[1]) turned++; // worked out from the ground as it is now
      // Another run on the same map, with something else under that number.
      const other = new Game(newGame(`camp${seed}`, 0, [])); other.s.structures = [at(1, 'aframe', x + 3, y)]; over(other, run).dirOf(other.s.structures[0]); expect(JSON.parse(kept.get(`3d.dirs.${run}`)!)).toEqual([[1, x + 3, y, expect.any(Number)]]);
    }
    expect(turned).toBeGreaterThan(4);
    vi.unstubAllGlobals();
  });

  it("a fire you build is where you laid it when you come back to the run, and one that was there before is where it always was", () => {
    const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
    const g = new Game(newGame('camp', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y), fire = (id: number, X: number, Y: number) => ({ id, type: 'campfire', x: X, y: Y, progress: 9999, built: true, fuel: 80, lastCheck: 0 }) as Structure;
    g.s.structures = [fire(1, x + 5, y)]; const camp = over(g, 'camp|0'), me = () => new THREE.Vector3(g.s.x * S, 0, g.s.y * S); camp.yaw = () => 2.2; camp.refresh();
    expect(camp.fires[0].at.toArray(), 'the old one').toEqual([(x + 5.5) * S, 0, (y + 0.5) * S]);
    // The world asks where it will go, to turn you to it; then the rules put it on your tile.
    const to = camp.layFire(2.2)!; g.s.structures.push(fire(2, x, y)); camp.refresh();
    const at = camp.fires[1].at.clone(); expect(at.x).toBeCloseTo(to.x * S, 5); expect(at.z).toBeCloseTo(to.y * S, 5); expect(at.distanceTo(me()), 'not under your boots').toBeGreaterThan(0.7);
    expect(Math.max(Math.abs(at.x - (x + 0.5) * S), Math.abs(at.z - (y + 0.5) * S)), 'on its own tile, or just over the edge').toBeLessThanOrEqual(0.9);
    expect(camp.solids.some((c) => c.x === at.x && c.z === at.z)).toBe(true); expect(camp.targets.some((t) => t.id === 2 && t.x === at.x && t.z === at.z && Math.floor(t.at.x) === x)).toBe(true);
    // Feeding it, you turn to where it burns, not to the middle of its tile.
    expect(camp.fireAt(2)).toEqual({ x: at.x / S, y: at.z / S }); expect(camp.fireAt(1)).toEqual({ x: x + 5.5, y: y + 0.5 }); expect(camp.fireAt(9)).toBeNull(); expect(camp.fireAt(undefined)).toBeNull();
    // One whose tinder didn't catch is turned to as well, as you try it again.
    g.s.structures.push({ ...fire(4, x + 9, y), built: false, fuel: 0 }); expect(camp.fireAt(4), 'not seen yet').toBeNull(); camp.refresh(); expect(camp.fires.some((f) => f.st.id === 4)).toBe(false); expect(camp.fireAt(4)).toEqual({ x: x + 9.5, y: y + 0.5 }); g.s.structures.pop(); camp.refresh();
    // One that's simply there (laid while the world wasn't looking) is clear of you too; and it stays put when you walk off.
    g.s.structures.push(fire(3, x, y + 1)); g.s.y += 1; camp.refresh(); const third = camp.fires[2].at.clone(); expect(third.distanceTo(me())).toBeGreaterThan(0.7);
    g.s.x += 3; camp.refresh(true); expect(camp.fires[2].at).toEqual(third); expect(camp.fires[1].at).toEqual(at);
    const back = over(g, 'camp|0'); back.refresh(); expect(back.fires.map((f) => f.at.toArray())).toEqual(camp.fires.map((f) => f.at.toArray()));
    const elsewhere = over(g, 'camp|1'); elsewhere.refresh(); expect(elsewhere.fires[1].at.toArray(), 'on a device that never saw it laid').toEqual([(x + 0.5) * S, 0, (y + 0.5) * S]);
    for (const c of [camp, back, elsewhere]) c.dispose(); vi.unstubAllGlobals();
  });

  it('hangs up the hides and pelts you hold, and takes them down as you use them (#296)', () => {
    const { g, camp } = camped('leanto'), hung = () => { camp.refresh(); return (camp as unknown as { parts: Map<string, { look: string }> }).parts.get('hide')?.look.split('|')[0]; };
    g.s.inv = {}; expect(hung()).toBeUndefined(); g.log('You took down a deer! You pack out 9,000 calories of meat.', 'good'); expect(hung(), 'its hide is still on it').toBeUndefined();
    g.s.inv.hide_raw = 2; const raw = hung(); expect(raw).toBe(hangKey(hangs(g.s.inv))); expect(raw).toBeTruthy(); const built = camp.built; camp.refresh(); expect(camp.built).toBe(built);
    g.s.inv = { hide: 2, pelt: 1 }; expect(hung()).not.toBe(raw); g.s.inv = {}; expect(hung()).toBeUndefined(); camp.dispose();
  });

  it("says of every corner whether it's a shelter's or stands on posts, so that the cutaway leaves your shelters whole, and a cache its legs (#274)", () => {
    // Six tiles apart in a row: each shape belongs to whatever stands within a few metres of it, or to the country (a beaver lodge).
    const types = ['leanto', 'debris', 'aframe', 'quinzhee', 'cabin', 'rack', 'cache', 'campfire', 'cairn'] as const, { g, camp } = camped(...types), POST = 170 / 255, LOAD = 85 / 255;
    g.s.inv = { fish_dried: 4000, meat_dried: 4000, pemmican: 3000 }; camp.refresh(true); camp.group.updateMatrixWorld(true);
    const said = types.map(() => new Set<number>()); let shapes = 0;
    camp.group.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || !isHomely(m.material as THREE.Material)) return;
      const a = m.geometry.attributes.aHome; expect(a, 'a shape that says nothing').toBeTruthy(); expect(a.count).toBe(m.geometry.attributes.position.count);
      const mid = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()), i = g.s.structures.findIndex((st) => Math.hypot((st.x + 0.5) * S - mid.x, (st.y + 0.5) * S - mid.z) < 6);
      for (let k = 0; k < a.count; k++) if (i < 0) expect(a.getX(k), 'out in the country').toBe(0); else said[i].add(a.getX(k));
      shapes++;
    });
    expect(shapes).toBeGreaterThan(types.length);
    types.forEach((type, i) => { const as = [...said[i]].sort(); if (type === 'rack' || type === 'cache') { expect(as, type).toHaveLength(2); expect(as[0]).toBeCloseTo(LOAD, 5); expect(as[1]).toBeCloseTo(POST, 5); } else expect(as, type).toEqual([(SHELTER_TYPES as string[]).includes(type) ? 1 : 0]); });
    // All of a cache or a rack that reaches the ground is its posts and its ladder; and what's up on a cache is not.
    for (const type of ['rack', 'cache'] as const) { const i = types.indexOf(type), v = new THREE.Vector3(); let low = 0, up = 0; camp.group.traverse((o) => {
      const m = o as THREE.Mesh, a = m.geometry?.attributes.aHome; if (!m.isMesh || !a) return; const p = m.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld); if (Math.hypot(v.x - (g.s.structures[i].x + 0.5) * S, v.z - (g.s.structures[i].y + 0.5) * S) > 2) continue; if (v.y < (type === 'cache' ? 2.1 : 0.85)) { low++; expect(a.getX(k), `${type} at ${v.y}`).toBeCloseTo(POST, 5); } else if (a.getX(k) < 0.5) up++; }
    }); expect(low, type).toBeGreaterThan(100); expect(up, type).toBeGreaterThan(100); }
    camp.dispose();
  });

  it('#274: a cache, a rack and a pole of hides stand with every post in the ground, on a slope too', () => {
    const { g } = camped('cache', 'rack', 'campfire'), slope = (x: number, y: number) => 0.31 * x - 0.24 * y; g.s.inv = { hide_raw: 2 }; const long = poleFor(hangs(g.s.inv)) / 2 + 0.04;
    const camp = new Camp(g, { relief: { at: slope }, floor: slope } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures); camp.refresh(true); camp.group.updateMatrixWorld(true);
    const parts = (camp as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts, v = new THREE.Vector3(), feet: [string, [number, number][]][] = [['st900', [-0.715, 0.715].flatMap((x) => [-0.605, 0.605].map((z): [number, number] => [x, z]))], ['st901', [-0.75, 0.75].flatMap((x) => [-0.42, 0.42].map((z): [number, number] => [x, z]))], ['hide', [-long, long].flatMap((x) => [-0.42, 0.42].map((z): [number, number] => [x, z]))]];
    for (const [name, at] of feet) { const o = parts.get(name)!.o; for (const [fx, fz] of at) {
      let least = Infinity; o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - fx, p.getZ(i) - fz) < 0.22) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); least = Math.min(least, v.y - slope(v.x / S, v.z / S)); } });
      expect(least, `${name}, the post at ${fx}, ${fz}`).toBeLessThan(-0.05);
    } }
    camp.dispose();
  });

  it.each(['bare', 'a cabin under the deepest snow'])('is no bigger than the eye takes it to be, %s: all of a finished shelter that could hide you is in the shape the eye keeps out of', (how) => {
    // With the pictures of real boughs, as in the game. What lies about its foot (the snow dug out of a snow shelter), and a lean-to's poles and lines, hide nobody.
    // A cabin twice: with its door standing ajar, and with it shut (#245).
    const g = new Game(newGame('camp', 0, [])); g.s.inv = {};
    g.s.structures = [...SHELTER_TYPES, 'cabin' as const].map((type, i) => ({ id: 900 + i, type, x: Math.floor(g.s.x) + i * 6, y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0, ...(i === SHELTER_TYPES.length ? { doorShut: true } : {}), ...(how === 'bare' ? {} : { wear: 80 }) }) as Structure); if (how !== 'bare') g.s.minute = 40 * 1440;
    const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, { thatch: new THREE.Texture(), eaves: new THREE.Texture() } as unknown as Textures);
    camp.refresh(true); camp.group.updateMatrixWorld(true);
    expect(camp.hulls.map((c) => c.type)).toEqual([...SHELTER_TYPES, 'cabin']);
    // The door ajar is in the one cabin's shape and not the other's: half way along the leaf, a metre up.
    const leaf = (c: typeof camp.hulls[0]) => c.solid(-0.79, 0.2, 1, 0), cabins = camp.hulls.filter((c) => c.type === 'cabin');
    expect(cabins.map(leaf)).toEqual([true, false]);
    const v = new THREE.Vector3();
    for (const c of camp.hulls) if (how === 'bare' || c.type === 'cabin') {
      let seen = 0, out = 0, worst = '';
      camp.group.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry.attributes.aHome?.getX(0) || (c.type === 'leanto' && m.material !== camp.mats.tarp)) return;
        const mid = new THREE.Box3().setFromObject(m).getCenter(v); if (Math.hypot(mid.x - c.x, mid.z - c.z) > 6) return;
        const p = m.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const qx = v.x - c.x, qz = v.z - c.z, a = -qx * c.dz + qz * c.dx, b = qx * c.dx + qz * c.dz, h = v.y - c.y;
          if (h < 0.6) continue; // below the knee
          seen++; if (!c.solid(a, b, h, 0.2)) { out++; worst ||= `${a.toFixed(2)} across, ${b.toFixed(2)} back, ${h.toFixed(2)} up`; }
        }
      });
      expect(seen, c.type).toBeGreaterThan(100); expect(`${c.type}: ${out} outside it${worst && ', such as ' + worst}`).toBe(`${c.type}: 0 outside it`);
    }
  });

  describe('a shelter in bad weather', () => {
    // With the pictures of real boughs, as in the game.
    const hut = (type: 'debris' | 'aframe', more: Partial<Structure>) => {
      const { g } = camped(type); Object.assign(g.s.structures[0], more); g.s.minute = 8 * 1440 + 700;
      const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, { thatch: new THREE.Texture(), eaves: new THREE.Texture() } as unknown as Textures);
      camp.refresh(true); camp.group.updateMatrixWorld(true); const of = (...m: THREE.Material[]) => { const out: THREE.Mesh[] = []; camp.group.traverse((o) => { if (m.includes((o as THREE.Mesh).material as THREE.Material)) out.push(o as THREE.Mesh); }); return out; };
      return { camp, of };
    };
    const points = (ms: THREE.Mesh[]) => ms.flatMap((m) => { const p = m.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => m.localToWorld(new THREE.Vector3().fromBufferAttribute(p, i))); });

    it('has its tarp over the boughs, not in among them, and the wind lifts it off them', () => {
      for (const type of ['debris', 'aframe'] as const) for (const wear of [0, 80]) {
        const { camp, of } = hut(type, { tarped: true, wear }), [tarp] = of(camp.mats.tarp), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0); let under = 0, through = 0;
        for (const p of points(of(camp.mats.thatch, camp.mats.eaves))) { ray.set(new THREE.Vector3(p.x, 9, p.z), down); const hit = ray.intersectObject(tarp)[0]; if (!hit) continue; under++; if (p.y > hit.point.y + 0.005) through++; }
        expect(under).toBeGreaterThan(300); expect(through / under, `${type}: how much of the boughs comes through`).toBeLessThan(0.005);
        const { position: P, normal: N, uv } = tarp.geometry.attributes, box = new THREE.Box3().setFromObject(tarp), mid = tarp.worldToLocal(new THREE.Vector3((box.min.x + box.max.x) / 2, 0, (box.min.z + box.max.z) / 2)), way = new THREE.Vector3(), from = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) if (uv.getX(i) > 0.3) { way.fromBufferAttribute(N, i); from.fromBufferAttribute(P, i).sub(mid); expect(way.x * from.x + way.y * from.y, type).toBeGreaterThan(0); }
        camp.dispose();
      }
    });

    it('shows its lashing, over everything and down to pegs in the ground', () => {
      for (const type of ['debris', 'aframe'] as const) for (const tarped of [false, true]) {
        const plain = hut(type, { tarped }), tied = hut(type, { tarped, lashed: true }), key = (p: THREE.Vector3) => p.toArray().map((v) => v.toFixed(4)).join(), had = new Set(points(plain.of(plain.camp.mats.plain)).map(key));
        const cords = points(tied.of(tied.camp.mats.plain)).filter((p) => !had.has(key(p))), roof = tied.of(tied.camp.mats.thatch, ...(tarped ? [tied.camp.mats.tarp] : [])), ray = new THREE.Raycaster(); let over = 0, under = 0;
        for (const p of cords) { ray.set(new THREE.Vector3(p.x, 9, p.z), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(roof)[0]; if (hit) { if (p.y > hit.point.y - 0.025) over++; else under++; } }
        expect(over, type).toBeGreaterThan(20); expect(under / over, `${type}: how much of the cord is under the roof`).toBeLessThan(0.03); expect(Math.min(...cords.map((p) => p.y))).toBeLessThan(0.02); plain.camp.dispose(); tied.camp.dispose();
      }
    });

    it('shows its poles where the boughs have slipped, once an A-frame is worn past half', () => {
      const look = (wear: number) => {
        const { camp, of } = hut('aframe', { wear }), laid = of(camp.mats.thatch), poles = of(camp.mats.bark.mat), box = new THREE.Box3().setFromObject(laid[0]), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), roof: number[] = []; let poking = 0;
        for (let x = box.min.x; x < box.max.x; x += 0.1) for (let z = box.min.z; z < box.max.z; z += 0.1) { ray.set(new THREE.Vector3(x, 9, z), down); const y = ray.intersectObjects(laid)[0]?.point.y ?? 0; roof.push(y); if (y && (ray.intersectObjects(poles)[0]?.point.y ?? 0) > y) poking++; }
        camp.dispose(); return { roof, poking };
      };
      const whole = look(40), worn = look(60), gone = whole.roof.filter((y, i) => y - worn.roof[i] > 0.1).length / whole.roof.length;
      expect(gone, 'how much has slipped').toBeGreaterThan(0.08); expect(gone).toBeLessThan(0.4); expect(worn.poking).toBeGreaterThan(whole.poking * 1.3);
    });
  });

  describe('makes again only what looks different', () => {
    const puffs = { add() {} } as unknown as Puffs;
    const at = (id: number, type: Structure['type'], x: number, y: number, more: Partial<Structure> = {}) => ({ id, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more }) as Structure;
    const stood = (g: Game) => new Camp(g, { relief: { at: (x: number, y: number) => 0.3 * Math.sin(x) * Math.cos(y * 0.7) + 0.5 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures);
    /** Every shape in the camp by where it stands, what it's made of and what's in it. */
    const shapes = (camp: Camp) => { const out: string[] = []; camp.group.updateMatrixWorld(true); camp.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return; let sum = 0; for (const n of ['position', 'normal', 'color', 'uv']) { const a = m.geometry.attributes[n]?.array; if (a) for (let i = 0; i < a.length; i++) sum = (sum * 31 + Math.round(a[i] * 1e4)) | 0; } out.push(`${camp.mats.all.indexOf(m.material as THREE.Material)} ${m.geometry.attributes.position.count} ${sum} ${m.matrixWorld.elements.map((v) => v.toFixed(3))}`); }); return out.sort(); };

    it('looks as if it were built afresh, whatever it has been through', () => {
      const g = new Game(newGame('camp', 0, ['pot'])), s = g.s, x = Math.floor(s.x), y = Math.floor(s.y), camp = stood(g), r = rand(4), pick = <T,>(...of: T[]) => of[Math.floor(r() * of.length)], N = new Set<string>();
      for (let i = 0; i < 40; i++) {
        s.minute = pick(5, 25, 32, 60) * 1440 + pick(0, 700); const some = () => r() < 0.75, built = () => r() < 0.8;
        s.structures = [
          at(1, 'cabin', x, y, { built: built(), progress: r() * 3000, wear: pick(0, 40, 80), lashed: r() < 0.5 }), at(2, 'campfire', x, y, { fuel: pick(0, 200) }), at(3, 'campfire', x + 4, y, { fuel: pick(0, 20, 90, 400), coals: pick(0, 1, 60, 200) as never, built: built() }), at(4, 'rack', x + 7, y, { built: built() }), at(5, 'cache', x + 10, y, { built: built() }),
          at(6, 'snare', x, y + 6, { baited: r() < 0.5, result: pick(undefined, 'lost' as never) }), at(7, 'gillnet', x + 4, y + 6, { foul: pick(0, 1, 2, 5) }), at(8, 'tipup', x + 8, y + 6), at(9, 'cairn', x + 11, y + 6), at(10, 'aframe', x, y + 14, { built: built(), progress: r() * 900, wear: pick(0, 80), tarped: r() < 0.5, lashed: r() < 0.5 }),
          at(11, 'debris', x + 6, y + 14, { built: built(), progress: r() * 400, wear: pick(0, 80), tarped: r() < 0.5 }), at(12, 'leanto', x + 12, y + 14, { built: built(), progress: r() * 100 }), at(13, 'quinzhee', x + 18, y + 14, { built: built(), progress: r() * 300, vented: r() < 0.5 }),
        ].filter(some);
        s.inv = { log: pick(0, 4, 30), stick: pick(0, 5, 40), bone: pick(0, 2, 20), fish_dried: pick(0, 900, 9000), meat_dried: pick(0, 900, 9000), pemmican: pick(0, 4000) }; s.iceHoles = [1, 2].map((d) => g.idx(x + 8, y + 6 + d)).filter(some); s.log.push({ minute: 0, text: pick('You took down a moose!', 'You took down a deer!', 'Nothing.'), tone: 'good' } as never);
        camp.refresh(r() < 0.5); camp.animate(2, 0, puffs, puffs); /* (so that the flames of one just put out have sunk) */ const fresh = stood(g); for (const kept of ['dirs', 'lays', 'hearths', 'turns', 'burnt'] as const) (fresh as unknown as Record<string, unknown>)[kept] = (camp as unknown as Record<string, unknown>)[kept]; fresh.refresh(true);
        for (const c of [camp, fresh]) for (const q of c.tarps.list) { q.cloth.lay((q as unknown as { rest: Float64Array }).rest); q.draw(); } /* (the wind has had hold of the one's tarps: both as they were hung) */
        const now = shapes(camp); expect(now, `state ${i}`).toEqual(shapes(fresh)); expect(camp.fires.length).toBe(fresh.fires.length); expect(camp.solids).toEqual(fresh.solids); fresh.dispose(); N.add(now.join());
      }
      expect(N.size).toBeGreaterThan(35); camp.dispose(); expect(camp.group.children).toHaveLength(0);
    });

    it('leaves the rest standing, and frees what goes', () => {
      const g = new Game(newGame('camp', 0, ['pot'])), s = g.s, x = Math.floor(s.x), y = Math.floor(s.y), camp = stood(g); s.minute = 60 * 1440;
      s.structures = [at(1, 'cabin', x, y), at(2, 'campfire', x + 4, y, { fuel: 300 }), at(3, 'rack', x + 7, y), at(4, 'snare', x + 9, y + 3)]; s.inv = { log: 30, stick: 30 }; camp.refresh();
      const now = () => { const m = new Map<string, THREE.BufferGeometry>(); camp.group.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.parent !== camp.group) m.set((o as THREE.Mesh).geometry.uuid, (o as THREE.Mesh).geometry); }); return m; }; let was = now(); // all but the flames, which share one shape
      const freed = new Set<string>(); for (const [k, q] of was) q.addEventListener('dispose', () => freed.add(k));
      const changed = (forced: boolean) => { camp.refresh(forced); const is = now(), fresh = [...is.keys()].filter((k) => !was.has(k)), left = [...was.keys()].filter((k) => !is.has(k)); for (const k of fresh) is.get(k)!.addEventListener('dispose', () => freed.add(k)); was = is; expect(left.every((k) => freed.has(k))).toBe(true); expect([...is.keys()].some((k) => freed.has(k))).toBe(false); return [fresh.length, left.length]; };
      expect(changed(true), 'nothing changed').toEqual([0, 0]);
      const flame = camp.fires[0].flames[0]; s.structures[1].fuel = 20; let [fresh, left] = changed(false); expect(fresh).toBeGreaterThan(0); expect(fresh).toBeLessThan(6); expect(Math.abs(left - fresh), 'the one fire, with or without a log still in its bark').toBeLessThan(2); expect(camp.fires[0].flames[0], 'the same flame').toBe(flame);
      s.structures[1].fuel = 0; changed(false); expect(flame.mesh.visible).toBe(false); s.structures[1].fuel = 300; changed(false); expect(camp.fires[0].flames[0]).toBe(flame); expect(flame.mesh.visible).toBe(true);
      s.inv.log = 0; s.inv.stick = 0; [fresh, left] = changed(false); expect(fresh).toBe(0); expect(left).toBeGreaterThan(0);
      s.structures.splice(1, 1); changed(true); camp.animate(2, 0, puffs, puffs); expect(flame.mesh.parent, 'a cleared fire takes its flames with it').toBeNull(); camp.dispose();
    });
  });
});
