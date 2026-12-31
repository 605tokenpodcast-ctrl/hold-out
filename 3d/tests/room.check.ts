/** Inside a shelter: the light follows the clock while you're in there. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import { U } from '../src/kit';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';
import { airNow } from '../src/sky';

describe('a room', () => {
  const g = new Game(newGame('room', 0, [])), st = { id: 900, type: 'cabin', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure;
  g.s.structures = [st];
  const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures);

  it('your headlamp comes on when night falls while you\'re in, and goes out with the day', () => {
    const lit = (hour: number) => { g.s.minute = 5 * 1440 + hour * 60; room.update(1 / 30); return (room as unknown as { lamp: THREE.PointLight }).lamp.intensity; };
    const room = new Room(g, st, camp.mats, {} as Textures, new RoomMats({} as Textures));
    expect(lit(14)).toBe(0); expect(lit(23)).toBeGreaterThan(3); expect(lit(38)).toBe(0);
    room.dispose();
  });

  it('has the lights, the shadow and the haze of the world with its lamps lit, so nothing seen outside needs a shader of its own in here', () => {
    const room = new Room(g, st, camp.mats, {} as Textures, new RoomMats({} as Textures)), world = readFileSync(new URL('../src/World3D.ts', import.meta.url), 'utf8');
    const lights: THREE.Light[] = []; room.scene.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o as THREE.Light); });
    // World3D: two fires and the headlamp; sky.ts: the sun and the sky. The sun has a shadow, and one more is the headlamp's or a fire's (shade.ts).
    expect(world).toMatch(/for \(let i = 0; i < 2; i\+\+\) \{ const l = new THREE\.PointLight\(/); expect(world).toMatch(/private lamp = new THREE\.SpotLight\(/); expect(world).toMatch(/this\.lamp\.castShadow = true/);
    expect(lights.map((l) => l.type).sort()).toEqual(['DirectionalLight', 'HemisphereLight', 'PointLight', 'PointLight', 'SpotLight']);
    expect(lights.filter((l) => l.castShadow).map((l) => l.type).sort()).toEqual(['DirectionalLight', 'SpotLight']); expect(room.scene.fog).toBeTruthy();
    expect(lights.find((l) => l.type === 'PointLight')!.position.distanceTo(room.casting.at), 'the hearth is the first of the point lights, whose shadows are drawn').toBeLessThan(0.3);
    room.dispose();
  });

  it('in a cabin the camera stands in the room with you: inside the walls and clear of the hearth wherever you walk and look, and it is your own eyes with your back to a wall', () => {
    const room = new Room(g, st, camp.mats, {} as Textures, new RoomMats({} as Textures)), cam = new THREE.PerspectiveCamera(56, 1.6), fire = { x: -1.35, z: -1.5 };
    expect(room.walled).toBe(true);
    room.camera(cam, 1.6); expect(room.showsYou, 'just in at the door').toBe(false); expect(cam.position.y).toBeGreaterThan(1.3); expect(cam.position.y).toBeLessThan(1.9);
    expect(cam.getWorldDirection(new THREE.Vector3()).z, 'looking into the room').toBeLessThan(-0.9);
    let seen = 0;
    for (let x = -1.85; x <= 1.85; x += 0.37) for (let z = -1.7; z <= 1.65; z += 0.335) for (let yaw = 0; yaw < 6.2; yaw += 0.39) for (const pitch of [-0.5, 0.1, 0.75]) {
      room.pos.x = x; room.pos.z = z; room.spin.yaw = yaw; room.spin.pitch = pitch; room.camera(cam, 1.6);
      const c = cam.position, at = `standing at ${x.toFixed(2)}, ${z.toFixed(2)} looking ${yaw.toFixed(2)}`;
      expect(Math.abs(c.x), at).toBeLessThanOrEqual(2.2 - 0.44); expect(c.z, at).toBeGreaterThanOrEqual(-2 + 0.54); expect(c.z, at).toBeLessThanOrEqual(2 - 0.31);
      expect(Math.hypot(c.x - fire.x, c.z - fire.z), at).toBeGreaterThan(0.94); expect(c.y, at).toBeGreaterThanOrEqual(0.9); expect(c.y, at).toBeLessThanOrEqual(1.9);
      if (room.showsYou) seen++;
    }
    expect(seen, 'and mostly you are in the picture').toBeGreaterThan(900);
    // It takes in more than the camera out of doors does, more still on a phone held upright.
    room.camera(cam, 0.5); expect(cam.fov).toBe(82); room.camera(cam, 1.6); expect(cam.fov).toBe(64);
    room.turn(0, 9); expect(room.spin.pitch).toBe(0.75); room.zoom(0.01); expect(room.spin.dist).toBe(0.9);
    room.dispose();
  });

  it('the country outside is looked at on coming in, again as the light changes, and now and then besides; never for a hut seen from above', () => {
    const room = new Room(g, st, camp.mats, {} as Textures, new RoomMats({} as Textures));
    expect(room.outlookDue(1000, 5000)).toBe(true); expect(room.outlookDue(1000, 5016)).toBe(false); expect(room.outlookDue(1003, 7000)).toBe(false);
    expect(room.outlookDue(1010, 5100), 'not twice in a moment, however fast the clock runs').toBe(false); expect(room.outlookDue(1010, 5700)).toBe(true);
    expect(room.outlookDue(1010, 14000)).toBe(false); expect(room.outlookDue(1010, 14800)).toBe(true);
    room.stale(); expect(room.outlookDue(1010, 14900), 'the graphics were lost and are back').toBe(true);
    room.dispose();
    const hut = new Room(g, { ...st, id: 901, type: 'debris' } as Structure, camp.mats, {} as Textures, new RoomMats({} as Textures));
    expect(hut.walled).toBe(false); expect(hut.outlookDue(1000, 5000)).toBe(false); hut.turn(0, -9); expect(hut.spin.pitch).toBe(0.3);
    hut.dispose();
  });

  it('the picture of the country outside is as big as it\'s asked for, in one piece or two, and is kept while that stays the same', () => {
    const own = new RoomMats({} as Textures), u = own.view.uniforms, wide = own.sight(1024, 768, 1);
    expect([wide.image.width, wide.image.height, u.halves.value]).toEqual([1024, 768, 1]); expect(u.seen.value).toBe(wide); expect(u.wide.value.x / u.wide.value.y).toBeCloseTo(4 / 3, 6);
    expect(own.sight(1024, 768, 1), 'nothing made again for the same size').toBe(wide);
    // An upright screen: the left half under the right, each half as high as the whole.
    const tall = own.sight(281, 421, 2);
    expect(tall).not.toBe(wide); expect([tall.image.width, tall.image.height, u.halves.value]).toEqual([281, 842, 2]); expect(u.seen.value).toBe(tall);
    expect(u.wide.value.x / u.wide.value.y, 'as wide as the two halves side by side').toBeCloseTo(562 / 421, 6); expect(u.edge.value.x).toBeCloseTo(0.5 / 281, 9); expect(u.edge.value.y).toBeCloseTo(0.5 / 421, 9);
    own.dispose();
  });

  it('by day a cabin is lit from its door and by night by its fire alone, and snow falls past the door when it snows', () => {
    const fire = { id: 902, type: 'campfire', x: st.x, y: st.y, progress: 9999, built: true, fuel: 5, lastCheck: 5 * 1440 } as Structure; g.s.structures = [st, fire];
    const room = new Room(g, st, camp.mats, {} as Textures, new RoomMats({} as Textures)), own = room as unknown as { door: THREE.SpotLight; hemi: THREE.HemisphereLight; lamp: THREE.PointLight; fireLight: THREE.PointLight; flakes: { live: number } };
    const at = (hour: number) => { g.s.minute = 5 * 1440 + hour * 60; fire.lastCheck = g.s.minute; room.update(1 / 30); return { door: own.door.intensity, round: own.hemi.intensity, lamp: own.lamp.intensity, fire: own.fireLight.intensity }; };
    const noon = at(13), night = at(23);
    expect(noon.door).toBeGreaterThan(5); expect(night.door).toBeLessThan(0.5); expect(night.round).toBeLessThan(noon.round * 0.7); expect(night.lamp).toBe(0); expect(night.fire).toBeGreaterThan(5);
    expect(own.flakes.live).toBeLessThanOrEqual(0); room.weather = { snow: 1, rain: 0, wind: 0.5 }; room.update(1 / 30); expect(own.flakes.live).toBeGreaterThan(0);
    room.dispose(); g.s.structures = [st];
  });

  describe('whose chinking has worn out (#246)', () => {
    const fire = { id: 903, type: 'campfire', x: st.x, y: st.y, progress: 9999, built: true, fuel: 5, lastCheck: 0 } as Structure;
    type Own = { smoke: { p: Float32Array; life: Float32Array }; flakes: { p: Float32Array; life: Float32Array }; drift: THREE.Group; shell: THREE.Group; fireLight: THREE.PointLight };
    /** A cabin this worn, three seconds after you've come in, with this falling and blowing outside; `minute`: of the run. */
    const come = (wear: number, weather: { snow: number; rain: number; wind: number }, minute: number, into: [number, number] = [0, -1]) => {
      const cabin = { ...st, wear } as Structure; g.s.structures = [cabin, fire]; g.s.minute = minute; fire.lastCheck = minute;
      const tex = { puff: new THREE.Texture() } as Textures; // without its picture a puff is an ember, and darts about
      const own = new RoomMats(tex), room = new Room(g, cabin, camp.mats, tex, own, into), its = room as unknown as Own;
      const stay = (secs = 3) => { room.weather = weather; for (let i = 0; i < secs * 30; i++) room.update(1 / 30); };
      /** Where the bits of a pool are that are inside the walls. */
      const inside = (q: Own['smoke']) => { const out: THREE.Vector3[] = []; for (let i = 0; i < q.life.length / 2; i++) { const [x, y, z] = q.p.subarray(i * 3); if (q.life[i * 2 + 1] && Math.abs(x) < 2.3 && Math.abs(z) < 2.05) out.push(new THREE.Vector3(x, y, z)); } return out; };
      const seen = () => ({ lean: own.draft.value, blow: own.blow.toArray(), air: inside(its.smoke), snow: inside(its.flakes), lies: its.drift.children.length ? new THREE.Box3().setFromObject(its.drift) : null });
      stay(); return { room, cabin, stay, seen, drift: its.drift, slits: () => { let n = 0; its.shell.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material === own.glint) n += m.geometry.attributes.position.count / 4; }); return n; } };
    };
    /** A minute five hours into a blizzard, and one in a dry wind that no snow has fallen for half a day before. */
    const when = (ok: (m: number) => boolean) => { for (let m = 12 * 1440; m < 80 * 1440; m += 20) if (ok(m)) return m; throw new Error('no such weather in this run'); };
    const back = (m: number, hours: number, ok: (a: ReturnType<typeof airNow>) => boolean) => { for (let k = 0; k <= hours * 3; k++) if (!ok(airNow(g, m - k * 20))) return false; return true; };
    const storm = when((m) => back(m, 5, (a) => a.snow > 0.95)), dry = when((m) => airNow(g, m).wind > 0.7 && back(m, 12, (a) => !a.snow)), BLIZZARD = { snow: 1, rain: 0, wind: 1 }, WIND = { snow: 0, rain: 0, wind: 0.75 };

    it('a sound one keeps it all out: its flames stand straight and nothing comes in, in a wind or a blizzard', () => {
      for (const [weather, minute] of [[WIND, dry], [BLIZZARD, storm]] as const) { const c = come(0, weather, minute), s = c.seen(); expect(s.lean).toBe(0); expect(s.air).toEqual([]); expect(s.snow).toEqual([]); expect(s.lies).toBe(null); c.room.dispose(); }
    });

    it('in a wind the flames lean with it and cold air creeps in at the gaps of the wall it blows on, but no snow', () => {
      const c = come(60, WIND, dry), s = c.seen();
      expect(s.lean).toBeGreaterThan(0.3); expect(s.blow[0]).toBeCloseTo(-1, 6); expect(s.blow[1]).toBeCloseTo(0, 6);
      expect(s.air.length).toBeGreaterThan(2); for (const p of s.air) expect(p.x, 'from the wall on the wind\'s side').toBeGreaterThan(0);
      expect(s.snow).toEqual([]); expect(s.lies).toBe(null);
      const calm = come(60, { snow: 0, rain: 0, wind: 0.14 }, dry).seen(); expect(calm.lean).toBeLessThan(s.lean * 0.35); expect(calm.air.length).toBeLessThan(s.air.length);
      c.room.dispose();
    });

    it('in a blizzard fine snow blows in as well, and lies along the foot of that wall', () => {
      const c = come(60, BLIZZARD, storm), s = c.seen();
      expect(s.snow.length).toBeGreaterThan(12); for (const p of s.snow) { expect(p.x).toBeGreaterThan(0.4); expect(p.y).toBeGreaterThan(-0.1); }
      let up = 0, down = 0; c.drift.traverse((o) => { const n = (o as THREE.Mesh).geometry?.attributes.normal; for (let i = 0; n && i < n.count; i++) if (n.getY(i) > 0) up++; else down++; }); expect(up, 'its top side up, or it would not be drawn').toBeGreaterThan(down * 3);
      expect(s.lies!.min.x).toBeGreaterThan(1.5); expect(s.lies!.max.x).toBeLessThan(2.35); expect(s.lies!.max.z - s.lies!.min.z).toBeGreaterThan(1.5);
      c.room.dispose();
      // With its door to the east the wind blows on the front of it: along that, and not across the doorway.
      const east = come(60, BLIZZARD, storm, [-1, 0]), t = east.seen(); expect(t.blow[1]).toBeCloseTo(-1, 6); expect(t.snow.length).toBeGreaterThan(12); for (const p of t.snow) expect(p.z).toBeGreaterThan(0.2);
      expect(t.lies!.min.z).toBeGreaterThan(1.3); east.room.dispose();
      // And to the west, on the back.
      const west = come(60, BLIZZARD, storm, [1, 0]), u = west.seen(); expect(u.snow.length).toBeGreaterThan(12); for (const p of u.snow) expect(p.z).toBeLessThan(-0.2); expect(u.lies!.max.z).toBeLessThan(-1.3); west.room.dispose();
    });

    it('starts faintly at about 40, and is plain once the gaps show', () => {
      const little = come(43, BLIZZARD, storm).seen(), plain = come(52, BLIZZARD, storm).seen();
      expect(little.lean).toBeGreaterThan(0.02); expect(little.lean).toBeLessThan(plain.lean * 0.5); expect(little.snow.length).toBeLessThan(plain.snow.length * 0.6); expect(plain.lean).toBeGreaterThan(0.4);
    });

    it('follows the wear while you are in there, and is gone once it is chinked again', () => {
      const c = come(30, BLIZZARD, storm); expect(c.slits()).toBeLessThan(10); expect(c.seen().snow).toEqual([]);
      c.cabin.wear = 60; c.stay(); expect(c.slits(), 'daylight in at the gaps').toBeGreaterThan(20); expect(c.seen().snow.length).toBeGreaterThan(12); expect(c.seen().lies).not.toBe(null);
      c.cabin.wear = 0; c.stay(4); const s = c.seen(); expect(c.slits()).toBeLessThan(10); expect(s.lean).toBe(0); expect(s.air).toEqual([]); expect(s.snow).toEqual([]); expect(s.lies).toBe(null);
      c.room.dispose();
    });

    it('a hut seen from above has none of it, and its flames lean with the wind outside as they did', () => {
      const own = new RoomMats({} as Textures), hut = new Room(g, { ...st, id: 904, type: 'aframe', wear: 80 } as Structure, camp.mats, {} as Textures, own), was = U.wind.value; U.wind.value = 0.62;
      hut.update(1 / 30); expect(own.draft.value).toBe(0.62); expect(own.blow.toArray()).toEqual([-1, 0]); U.wind.value = was; hut.dispose();
    });
  });

  describe('its door (#245)', () => {
    type Own = { door: THREE.SpotLight; hemi: THREE.HemisphereLight; day: THREE.DirectionalLight; fireLight: THREE.PointLight; lamp: THREE.PointLight; leaf: THREE.Object3D; flakes: { p: Float32Array; life: Float32Array }; closed: number; smoke: { life: Float32Array } };
    const noon = 5 * 1440 + 13 * 60, fire = { id: 905, type: 'campfire', x: st.x, y: st.y, progress: 9999, built: true, fuel: 200, lastCheck: 0 } as Structure;
    const come = (more: Partial<Structure> = {}, minute = noon, burning = true) => {
      const cabin = { ...st, ...more } as Structure, tex = { puff: new THREE.Texture() } as Textures, mats = new RoomMats(tex); g.s.structures = burning ? [cabin, fire] : [cabin]; g.s.minute = minute; fire.lastCheck = minute;
      const room = new Room(g, cabin, camp.mats, tex, mats), its = room as unknown as Own; let weather = { snow: 1, rain: 0, wind: 0.3 };
      const stay = (secs = 1.5) => { for (let i = 0; i < secs * 60; i++) { room.weather = weather; room.update(1 / 60); } };
      const light = () => ({ door: its.door.intensity, round: its.hemi.intensity, day: its.day.intensity, fire: its.fireLight.intensity });
      /** Flakes there to be seen through the doorway, and at the window. */
      const falling = () => { let doorway = 0, window = 0; const F = its.flakes; for (let i = 0; i < F.life.length / 2; i++) if (F.life[i * 2 + 1] && F.p[i * 3 + 2] > 2.1) { const x = F.p[i * 3]; if (Math.abs(x) < 0.45) doorway++; else if (Math.abs(x - 1.4) < 0.31) window++; } return { doorway, window }; };
      const over = () => { its.leaf.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(its.leaf); };
      return { room, cabin, its, mats, stay, light, falling, over, still: (w: typeof weather) => { weather = w; } };
    };

    it('shut, its boards fill the doorway: the room goes dim but for the window and the fire, and no snow falls past it; opened, it is all as it was', () => {
      const c = come(); c.still({ snow: 1, rain: 0, wind: 0 }); c.stay(3); const open = c.light(), was = c.over(); expect(c.falling().doorway).toBeGreaterThan(3); expect(c.falling().window).toBeGreaterThan(0);
      expect(was.max.x, 'ajar, it stands clear of the doorway').toBeLessThan(-0.4);
      c.cabin.doorShut = true; c.stay(3); const shut = c.light(), leaf = c.over();
      expect(leaf.min.x).toBeLessThan(-0.45); expect(leaf.max.x).toBeGreaterThan(0.45); expect(leaf.min.y).toBeLessThan(0.03); expect(leaf.max.y).toBeGreaterThan(1.75); expect(leaf.min.z, 'outside the posts, clear of where you stand').toBeGreaterThan(2.05); expect(leaf.max.z).toBeLessThan(2.4);
      expect(shut.door).toBeLessThan(open.door * 0.5); expect(shut.door, 'the window still lets some in').toBeGreaterThan(0.5); expect(shut.round).toBeLessThan(open.round * 0.75); expect(shut.day).toBeLessThan(open.day * 0.6);
      expect(c.its.door.position.x, 'what light there is comes by the window').toBeGreaterThan(1); expect(shut.fire).toBeGreaterThan(open.fire * 0.8);
      expect(c.falling()).toMatchObject({ doorway: 0 }); expect(c.falling().window).toBeGreaterThan(0);
      c.cabin.doorShut = false; c.stay(3); const again = c.light();
      expect(again.door).toBeCloseTo(open.door, 5); expect(again.round).toBeCloseTo(open.round, 1); expect(c.its.door.position.x).toBeCloseTo(0.05, 5); expect(c.over().max.x).toBeCloseTo(was.max.x, 5); expect(c.falling().doorway).toBeGreaterThan(3);
      c.room.dispose();
    });

    it('swings to and fro in about half a second, and says once when it meets its frame and when it leaves it (#280)', () => {
      const c = come(); c.stay(1); expect(c.room.knock()).toBeNull(); c.cabin.doorShut = true; c.stay(0.2); expect(c.its.closed).toBeGreaterThan(0.1); expect(c.its.closed).toBeLessThan(0.9); expect(c.room.knock()).toBeNull();
      c.stay(0.6); expect(c.its.closed).toBe(1); expect(c.room.knock()).toBe('shut'); expect(c.room.knock()).toBeNull(); c.stay(1); expect(c.room.knock()).toBeNull();
      c.cabin.doorShut = false; c.stay(0.1); expect(c.room.knock(), 'and once as it leaves it').toBe('open'); c.stay(2); expect(c.room.knock()).toBeNull(); c.room.dispose();
    });

    it('never keeps you in: walk at it and it opens and lets you out, and stands shut again for whoever stays', () => {
      const c = come({ doorShut: true }); c.stay(2); expect(c.its.closed, 'it swung to behind you as you came in').toBe(1);
      c.room.pos.x = 0.1; c.room.pos.z = 0.4; let out = 0; for (let i = 1; i < 60 * 6 && !out; i++) { if (c.room.walk(0, 1, 1, 1 / 60)) out = i; c.room.update(1 / 60); }
      expect(out, 'you get out').toBeGreaterThan(0); expect(out / 60, 'without waiting about').toBeLessThan(2.6); expect(c.its.closed).toBeLessThan(0.5); expect(c.cabin.doorShut, 'and it is still a shut door for the rules').toBe(true); c.room.dispose();
      // Beside it, or against it and then away again: shut.
      const d = come({ doorShut: true }); d.stay(2); d.room.pos.x = 0; d.room.pos.z = 1.6; d.stay(1); expect(d.its.closed, 'standing by it').toBe(1);
      for (let i = 0; i < 20; i++) { expect(d.room.walk(0, 1, 1, 1 / 60)).toBe(false); d.room.update(1 / 60); } expect(d.its.closed).toBeLessThan(0.8); d.stay(2); expect(d.its.closed).toBe(1); d.room.dispose();
    });

    it('keeps out none of what comes in through worn walls', () => {
      const c = come({ doorShut: true, wear: 60 }); c.still({ snow: 1, rain: 0, wind: 1 }); c.stay(3); expect(c.mats.draft.value).toBeGreaterThan(0.4); let inside = 0; for (let i = 0; i < c.its.flakes.life.length / 2; i++) if (c.its.flakes.life[i * 2 + 1] && c.its.flakes.p[i * 3 + 2] < 2.05) inside++; expect(inside).toBeGreaterThan(12); c.room.dispose();
    });

    it('is where a tap on the doorway lands, and nowhere else on the wall', () => {
      const c = come(), cam = new THREE.PerspectiveCamera(64, 1.6), at = (x: number, y: number, z: number) => { const p = new THREE.Vector3(x, y, z).project(cam); return c.room.doorAt(p.x, p.y, cam); };
      c.room.pos.x = 0; c.room.pos.z = -0.6; c.room.spin.yaw = Math.PI; c.room.camera(cam, 1.6); cam.updateMatrixWorld();
      expect(at(0, 1, 2)).toBe(true); expect(at(-0.35, 0.3, 2)).toBe(true); expect(at(1.4, 1.25, 2), 'the window').toBe(false); expect(at(-1.2, 1, 2), 'the logs').toBe(false); expect(at(0, 2.3, 2), 'over it').toBe(false);
      c.room.spin.yaw = 0; c.room.pos.z = 1.2; c.room.camera(cam, 1.6); cam.updateMatrixWorld(); expect(c.room.doorAt(0, 0, cam), 'behind you').toBe(false); c.room.dispose();
      const hut = new Room(g, { ...st, id: 906, type: 'debris' } as Structure, camp.mats, {} as Textures, new RoomMats({} as Textures)); expect(hut.doorAt(0, 0, cam)).toBe(false); hut.dispose();
    });
  });
});
