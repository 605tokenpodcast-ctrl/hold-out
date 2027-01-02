// A hut stood up in (den.ts): what it's built of, and that the eye stays under its roof wherever you go and look.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game } from '../../src/sim/game';
import { newGame, type Structure } from '../../src/sim/state';
import { ACTS } from '../src/acts/index';
import { Camp, cord } from '../src/camp';
import { FOOT, aframeWithin, debrisWithin, floorWithin, outside, roofOver } from '../src/den';
import { PLANS, outOf } from '../src/indoors';
import { Build } from '../src/kit';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';

const HUTS = ['aframe', 'debris'] as const, land = { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, plants = { spots: new Map(), touch() {} } as unknown as Plants;
const come = (type: 'aframe' | 'debris', lit = true) => {
  const g = new Game(newGame('den', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y); g.s.minute = 5 * 1440 + 720;
  const st = { id: 900, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure, fire = { id: 950, type: 'campfire', x, y: y + (type === 'debris' ? 1 : 0), progress: 99, built: true, fuel: 200, lastCheck: g.s.minute } as Structure;
  g.s.structures = lit ? [st, fire] : [st]; const camp = new Camp(g, land, plants, {} as Textures); return { g, st, camp, room: new Room(g, st, camp.mats, {} as Textures, new RoomMats({} as Textures)) };
};

describe('a hut you stand or crawl about in', () => {
  it.each(HUTS)('a %s is built of whole shapes, within its own roof, and not too many of them', (kind) => {
    const mat = () => new THREE.MeshBasicMaterial(), M = { plain: mat() } as never, wood = { mat: mat(), strip: [0, 0.3] as [number, number], end: 0 as const, ends: '#fff' }, P = PLANS[kind];
    const b = new Build(), kit = { floor: mat(), bough: mat(), heap: mat(), bark: wood, wood, M, boughs: false, cord: (q: Build, at: [number, number, number], r: number, s?: boolean) => cord(q, M, at, r, s) };
    floorWithin(b, kit, kind, P); (kind === 'aframe' ? aframeWithin : debrisWithin)(b, kit, P, 904); let faces = 0, bad = 0;
    for (const g of [b.group(), new THREE.Mesh(outside(kind, P))]) g.traverse((o) => { const m = (o as THREE.Mesh).geometry; if (!m) return; for (const v of m.attributes.position.array) if (!Number.isFinite(v)) bad++; faces += (m.index?.count ?? m.attributes.position.count) / 3; });
    expect(bad).toBe(0); expect(faces).toBeGreaterThan(1000); expect(faces).toBeLessThan(40000);
  });

  it.each(HUTS)('in a %s the eye is under the roof and off the floor wherever you go and whichever way you look, close or far, on a phone held either way', (kind) => {
    for (const lit of [true, false]) for (const aspect of [844 / 390, 390 / 844]) {
      const { room } = come(kind, lit), P = PLANS[kind], cam = new THREE.PerspectiveCamera(aspect < 1 ? 68 : 56, aspect, 0.1, 100); let went = 0;
      for (let t = 0; t < 24; t++) {
        const a = t * 2.4, was = { ...room.pos }; for (let i = 0; i < 12; i++) room.walk(Math.sin(a) * 0.08, Math.cos(a) * 0.08, 1, 1 / 30); went += Math.hypot(room.pos.x - was.x, room.pos.z - was.z);
        room.turn(0.9, t % 3 - 1); room.zoom(t % 2 ? 1.3 : 0.75);
        for (let i = 0; i < 14; i++) { room.update(1 / 30); room.camera(cam, aspect, 1 / 30); const { x, y, z } = cam.position, roof = roofOver(kind, P, x, z); if (!(y < roof - 0.1 && y > 0.2)) expect([kind, aspect, room.pos.x, room.pos.z, x, y, z, roof], 'out through the roof or the floor').toBe(null); }
      }
      expect(went, 'and there is somewhere to go').toBeGreaterThan(kind === 'aframe' ? 2 : 0.6); room.dispose();
    }
  });

  it('its roof comes down to your knees at the foot of a debris hut, and to the ground at the sides of both', () => {
    const d = PLANS.debris, a = PLANS.aframe; expect(roofOver('debris', d, 0, -d.d / 2)).toBeLessThan(FOOT + 0.05); expect(roofOver('debris', d, 0, d.d / 2)).toBeGreaterThan(1); expect(roofOver('aframe', a, a.w / 2, 0)).toBeLessThan(0.05); expect(roofOver('aframe', a, 0, 0)).toBeCloseTo(a.h, 1);
  });

  it('a debris hut\'s fire is before it: what\'s done there has you out of it, and lying, sitting and kneeling jobs do not; nothing has you out of an A-frame', () => {
    expect(outOf('debris', 'cook', ACTS['cook-pan'], false)).toBe(true); expect(outOf('debris', 'relight', null, true)).toBe(true); for (const id of ['putout', 'upkeep', 'curtain']) expect(outOf('debris', id, null, false), id).toBe(true);
    for (const [id, act] of [['write', 'camp-write'], ['carve', 'carve'], ['sleep', 'sleep-bag'], ['lamp', 'lamp-light']]) { expect(outOf('debris', id, ACTS[act] ?? null, false), id).toBe(false); }
    expect(outOf('debris', 'rest', null, false), 'a while spent doing nothing').toBe(false); for (const id of ['cook', 'putout', 'upkeep', 'write']) expect(outOf('aframe', id, ACTS['cook-pan'], true)).toBe(false);
  });

  it('the picture of the country outside is taken without the hut and its fire, and both are there again after', () => {
    const { st, camp, room } = come('debris'); camp.refresh(true); const parts = (camp as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts, seen = (k: string) => parts.get(k)!.o.visible;
    expect([seen('st900'), seen('st950')]).toEqual([true, true]); const put = camp.without(st.id, [950]); put(false); expect([seen('st900'), seen('st950')]).toEqual([false, false]); put(true); expect([seen('st900'), seen('st950')]).toEqual([true, true]); room.dispose();
  });
});
