/** Inside a shelter: the light follows the clock while you're in there. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';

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
    // World3D: two fires and the headlamp; sky.ts: the sun, with the only shadow, and the sky.
    expect(world).toMatch(/for \(let i = 0; i < 2; i\+\+\) \{ const l = new THREE\.PointLight\(/); expect(world).toMatch(/private lamp = new THREE\.SpotLight\(/);
    expect(lights.map((l) => l.type).sort()).toEqual(['DirectionalLight', 'HemisphereLight', 'PointLight', 'PointLight', 'SpotLight']);
    expect(lights.filter((l) => l.castShadow).map((l) => l.type)).toEqual(['DirectionalLight']); expect(room.scene.fog).toBeTruthy();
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
});
