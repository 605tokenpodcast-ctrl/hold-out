/** Shaders made before they're needed: nothing in camp, in a room or on a medic stops the picture when it first shows. */
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Ahead, EVERY, type Coming } from '../src/ahead';
import { CampMats } from '../src/camp';
import { shaderKeeper } from '../src/host';
import { Build } from '../src/kit';
import { loadModel } from '../src/models';
import type { Textures } from '../src/paint';
import { medic } from '../src/rides';
import { RoomMats } from '../src/room';
import { card } from './card';

afterEach(() => { vi.restoreAllMocks(); });

/** A world's lights and haze, as in World3D and sky.ts, with a sun that throws shadows. */
function world(coming: () => Coming[], aside = true) {
  const { gl, asked, at, canvas, lose } = card(aside), r = new THREE.WebGLRenderer({ canvas, context: gl }), scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), keep = shaderKeeper(r);
  const sun = new THREE.DirectionalLight(), lamps = [new THREE.PointLight(), new THREE.PointLight(), new THREE.SpotLight()]; sun.castShadow = true; r.shadowMap.enabled = true;
  scene.add(sun, new THREE.HemisphereLight(), ...lamps); scene.fog = new THREE.Fog(0, 1, 100); eye.position.z = 5;
  const ahead = new Ahead(r, scene, lamps, coming), under = new THREE.Vector3(0, -2, 0), here = scene.children.length;
  const draw = (lit: boolean) => { for (const l of lamps) l.visible = lit; r.render(scene, eye); keep(); };
  /** Goes on for so many seconds, ten pictures to each, and hands back how many shaders were asked for in each. Nothing's left lying about after any. */
  const go = (seconds: number, lit = false, still = true) => Array.from({ length: seconds * 10 }, () => { const was = asked.linkProgram ?? 0; for (const l of lamps) l.visible = lit; ahead.step(0.1, eye, under, still); r.render(scene, eye); ahead.out(); keep(); expect(scene.children.length).toBe(here); return (asked.linkProgram ?? 0) - was; });
  return { asked, at, scene, lamps, ahead, draw, go, here, lose };
}
const show = (scene: THREE.Scene, o: THREE.Object3D) => { o.traverse((m) => { m.frustumCulled = false; }); scene.add(o); };

describe('what is still to come', () => {
  const tex = {} as Textures;
  beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadModel('survivor'); await loadModel('medic'); });
  it('has its shaders by the time it shows, by day, by a fire and in a room, and shows without a stop', () => {
    const camp = new CampMats(tex), rooms = new RoomMats(tex), mats = [...camp.all, rooms.wall, rooms.pack, rooms.floor, rooms.bough], w = world(() => [...mats, medic]);
    w.draw(false); w.draw(true); const before = w.asked.linkProgram ?? 0;
    const each = w.go((mats.length + 9) * (EVERY + 0.3)), made = w.asked.linkProgram; expect(made).toBeGreaterThan(before + mats.length); expect(Math.max(...each)).toBeLessThanOrEqual(4); // a medic too comes a piece at a time
    for (const m of mats) show(w.scene, new Build().box(m, [0, 0, 0], [1, 1, 1]).group());
    const { root } = medic(); expect(root.getObjectsByProperty('type', 'SkinnedMesh').length).toBeGreaterThan(4); show(w.scene, root); w.draw(false); w.draw(true); // dressed and with a helmet on
    expect(w.asked.linkProgram).toBe(made);
  });

  it('is asked for one thing at a time, and only while nothing moves that would show a late picture', () => {
    const mats = Array.from({ length: 4 }, (_, i) => Object.assign(new THREE.MeshLambertMaterial(), { defines: { N: i } })), w = world(() => mats); w.draw(false);
    expect(w.go(5, false, false).every((n) => n === 0)).toBe(true); // walking
    const each = w.go(5 * (EVERY + 0.3)), busy = each.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
    expect(busy.length).toBeGreaterThanOrEqual(4); expect(Math.max(...each)).toBeLessThanOrEqual(4); // by day and by lamplight; and the shadow it throws
  });

  it('is never waited for: nothing more is asked while the last is being made, and nothing at all of a browser that makes shaders only in turn', () => {
    const mats = Array.from({ length: 3 }, (_, i) => Object.assign(new THREE.MeshLambertMaterial(), { defines: { N: i } })), made = (w: ReturnType<typeof world>, seconds: number) => w.go(seconds).reduce((a, b) => a + b);
    const w = world(() => mats); w.at.busy = true; expect(made(w, 2)).toBe(2); expect(made(w, 10)).toBe(0); w.at.busy = false; expect(made(w, 5)).toBeGreaterThanOrEqual(4);
    expect(made(world(() => mats, false), 10)).toBe(0);
  });

  it('never puts out a fire that is lit, not for one picture', () => {
    const mats = [new THREE.MeshLambertMaterial(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })], w = world(() => mats), seen: boolean[] = []; w.scene.onBeforeRender = () => { seen.push(w.lamps[0].visible); };
    w.go(3 * EVERY, true); expect(seen.length).toBeGreaterThan(9); expect(seen.every(Boolean)).toBe(true);
  });

  it('is made again once a graphics card that was taken away is back', () => {
    const m = new THREE.MeshLambertMaterial(), w = world(() => [m]); vi.spyOn(console, 'log').mockImplementation(() => {});
    w.go(3 * (EVERY + 0.3)); const made = w.asked.linkProgram; w.go(3); expect(w.asked.linkProgram).toBe(made);
    w.lose(); w.ahead.again(); w.go(3 * (EVERY + 0.3)); expect(w.asked.linkProgram).toBeGreaterThan(made);
  });
});
