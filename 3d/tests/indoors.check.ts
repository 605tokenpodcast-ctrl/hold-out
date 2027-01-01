/** Work done indoors: that every job has its place in every kind of room, that you're seen at it from there, and that what's in your hands isn't lying about as well. Looks only. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { ACTS, actFor } from '../src/acts/index';
import { Camp } from '../src/camp';
import { LAMP_AT } from '../src/fatlamp';
import { PLANS, outOf, turn, type Kind } from '../src/indoors';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { KNEELING, Room, RoomMats } from '../src/room';

const KINDS: Kind[] = ['cabin', 'aframe', 'debris'], NIGHT = 45 * 1440 + 22 * 60;
const land = { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, plants = { spots: new Map(), touch() {} } as unknown as Plants;
interface Own { stuff: THREE.Group; cover: THREE.Object3D; closed: number; lit: number; potAt: [number, number]; hung: { x: number; z: number } | null; eye: { at: number[] }; shot: number[] | null }
const come = (type: Kind, dry = false) => {
  const g = new Game(newGame('indoors', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y); g.s.minute = NIGHT; g.s.inv = { lamp: 1, trailmix: 1, log: 12, stick: 8 }; g.s.kit = ['axe', 'saw', 'pot', 'pan', 'journal', 'cards', 'harmonica', 'pad', 'bag', 'blanket'];
  const st = { id: 900, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure, fire = { id: 950, type: 'campfire', x, y: y + (type === 'debris' ? 1 : 0), progress: 99, built: true, fuel: 200, lastCheck: NIGHT } as Structure;
  g.s.structures = [st, fire]; if (dry) g.s.dry = { till: NIGHT + 400 } as typeof g.s.dry; const camp = new Camp(g, land, plants, {} as Textures), room = new Room(g, st, camp.mats, {} as Textures, new RoomMats({} as Textures)), own = room as unknown as Own;
  const cam = new THREE.PerspectiveCamera(56, 1, 0.1, 100);
  /** Some moments of it, with you at `act` where it's done from `ms` on, in a picture so wide for its height; each frame seen by `see`. */
  const run = (secs: number, act: string | null = null, at: { x: number; z: number; yaw: number } | null = null, from = 0, aspect = 844 / 390, see: (i: number) => void = () => {}) => {
    for (let i = 0; i < secs * 30; i++) { if (at) { room.pos.x = at.x; room.pos.z = at.z; } room.using(act, from + i * 1000 / 30); room.watch(act ? ACTS[act] : null, room.pos.x, room.pos.z, at?.yaw ?? 0); void room.at; room.update(1 / 30); if (!room.walled) cam.fov = aspect < 1 ? 68 : 56; cam.aspect = aspect; cam.updateProjectionMatrix(); room.camera(cam, aspect, 1 / 30); cam.updateMatrixWorld(); see(i); }
  };
  return { g, st, room, own, cam, run, thing: (name: string) => own.stuff.children.find((o) => o.name === name)! };
};
const has = (k: string) => ['pan', 'pot', 'bag', 'knife'].includes(k);
/** What's done in there, by its name in the rules, and what it's shown as. */
const JOBS = ['fuel-log', 'cook', 'boil', 'putout', 'lamp', 'sleep', 'carve', 'write', 'cards', 'harmonica', 'salt', 'curtain', 'upkeep'].map((id) => ({ id, name: actFor({ id, label: '', has, inside: true })! }));
/** And which of them in that kind of shelter: a debris hut's fire is before it, and whatever's done there has you out of it. */
const jobs = (kind: Kind) => JOBS.filter(({ id, name }) => !outOf(kind, id, ACTS[name], false));

describe('where a job is done in a shelter', () => {
  it.each(KINDS)('in a %s: inside its walls, clear of the flames, the lamp and what hangs by the fire, with room for your legs', (kind) => {
    const c = come(kind, true), P = PLANS[kind], [fx, , fz] = P.fire, [lx, , lz] = LAMP_AT[kind].at; c.run(0.1); expect(c.own.hung).not.toBe(null);
    for (const { id, name } of jobs(kind)) {
      const act = ACTS[name], p = c.room.placeFor(id, act)!, far = act.low === 'sit' ? 0.9 : act.low === 'knees' ? 0.5 : 0.25; expect(p, `${kind} ${id}`).not.toBe(null);
      expect(Math.abs(p.x), id).toBeLessThan(P.w / 2 - 0.2); expect(Math.abs(p.z), id).toBeLessThan(P.d / 2 - 0.2); expect(Math.hypot(p.x - fx, p.z - fz), id).toBeGreaterThan(0.68); expect(Math.hypot(p.x - lx, p.z - lz), id).toBeGreaterThan(id === 'lamp' ? 0.4 : 0.35);
      const hx = p.x - Math.sin(p.yaw) * far, hz = p.z - Math.cos(p.yaw) * far; if (act.low && act.low !== 'lie' && !act.fire) expect(Math.hypot(hx - fx, hz - fz), `${id}: your feet`).toBeGreaterThan(0.4);
      if (id !== 'sleep') expect(Math.hypot(p.x - c.own.hung!.x, p.z - c.own.hung!.z), `${id}: the wet things`).toBeGreaterThan(0.4);
    }
    // To the fire for a light struck, too; and at the wet things, with them within reach.
    const s = c.room.placeFor('relight', null, { far: 0.7, round: 0 })!; expect(Math.hypot(s.x - fx, s.z - fz)).toBeCloseTo(0.7, 5); const b = c.room.placeFor('back', ACTS['hang-back'])!; expect(Math.hypot(b.x - c.own.hung!.x, b.z - c.own.hung!.z)).toBeLessThan(0.7); expect(Math.abs(b.x), 'and not out through the wall').toBeLessThan(P.w / 2 - 0.7); expect(Math.hypot(b.x - fx, b.z - fz)).toBeGreaterThan(0.68);
    expect(c.room.placeFor('eat', ACTS['eat-jerky']), 'a bite is had where you are').toBe(null); c.room.dispose();
  });

  it('is walked to, looking where you go, and turned about once you are there: nobody glides across a room backwards', () => {
    for (const kind of KINDS) { const c = come(kind), from = { ...c.room.pos, yaw: 0 }; for (const { id, name } of jobs(kind)) {
      const W = c.room.wayTo(from, c.room.placeFor(id, ACTS[name])!), end = W.at(W.ms + 1), far = Math.hypot(W.to.x - from.x, W.to.z - from.z); expect(end.v, id).toBe(0); expect(Math.hypot(end.x - W.to.x, end.z - W.to.z), id).toBeLessThan(1e-6); expect(end.yaw, id).toBe(W.to.yaw); if (far < 0.61) continue;
      expect(W.walked, `${kind} ${id}`).toBe(true); expect(W.ms, id).toBeLessThan(2000); let p = W.at(0);
      for (let ms = 33; ms < W.ms; ms += 33) { const q = W.at(ms); if (q.v > 1.2) expect(Math.abs(turn(q.yaw, Math.atan2(p.x - q.x, p.z - q.z))), `${kind} ${id} at ${ms}`).toBeLessThan(1.36); expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.12); p = q; }
    }
      // And off from it again, it's from there you go.
      for (const { id, name } of [...jobs(kind), { id: 'back', name: 'hang-back' }]) { const w = come(kind, true); w.run(0.1); const p = w.room.placeFor(id, ACTS[name])!; w.room.pos.x = p.x; w.room.pos.z = p.z; w.room.walk(0, 0.01, 1, 1 / 30); expect(Math.hypot(w.room.pos.x - p.x, w.room.pos.z - p.z), `${kind} ${id}: off again`).toBeLessThan(0.08); w.room.dispose(); }
      c.room.dispose(); }
  });

  it('has the pot at your right hand as you kneel to the fire, whichever side of it that is', () => {
    for (const kind of KINDS) { const c = come(kind), p = c.room.fireside(0.9), [x, z] = c.own.potAt, dx = x - p.x, dz = z - p.z, s = Math.sin(p.yaw), k = Math.cos(p.yaw); expect(dx * k - dz * s, kind).toBeGreaterThan(0.4); expect(-dx * s - dz * k, kind).toBeGreaterThan(0.2); c.room.dispose(); }
  });

  it('is lain down in, the length of the bed and on top of it', () => {
    for (const kind of KINDS) { const c = come(kind), P = PLANS[kind], p = c.room.placeFor('sleep', ACTS['sleep-bag'])!, along = (d: number) => [p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d]; c.room.pos.x = p.x; c.room.pos.z = p.z; expect(c.room.at.y, kind).toBeGreaterThan(0.08); for (const d of [-0.7, 1.0]) { const [x, z] = along(d); expect(Math.hypot(x - P.bed[0], z - P.bed[2]), kind).toBeLessThan(1); expect(c.room.under(x - p.x, z - p.z), kind).toBeGreaterThan(-0.05); } c.room.dispose(); }
  });
});

describe('the eye on it', () => {
  const HIGH = { sit: [0.3, 0.95], knees: [0.35, 1.2], knee: [0.35, 1.25], squat: [0.35, 1.2], stoop: [0.7, 1.3], lie: [0.15, 0.3] } as const;
  it.each(KINDS)('in a %s has the whole of you in the picture, on a phone held either way, and what your hands are at', (kind) => {
    for (const aspect of [844 / 390, 390 / 700]) for (const { id, name } of jobs(kind)) {
      const c = come(kind), act = ACTS[name], p = c.room.placeFor(id, act)!; c.run(0.1, null, null, 0, aspect); c.run(1.6, name, p, 0, aspect);
      // (Lighting a lamp in a debris hut is seen with your own eyes: there your head's in its roof.)
      if (kind === 'debris' && id === 'lamp') { expect(c.room.showsYou).toBe(false); const L = LAMP_AT.debris.at, v = new THREE.Vector3(L[0], 0.15, L[2]).project(c.cam); expect(Math.max(Math.abs(v.x), Math.abs(v.y))).toBeLessThan(0.7); c.room.dispose(); continue; }
      expect(c.room.showsYou, `${kind} ${id}`).toBe(true);
      const lying = act.low === 'lie'; for (const y of act.low ? HIGH[act.low] : [0.9, 1.6]) { const v = new THREE.Vector3(p.x + (lying ? Math.sin(p.yaw) * 0.6 : 0), y, p.z + (lying ? Math.cos(p.yaw) * 0.6 : 0)).project(c.cam); expect(Math.max(Math.abs(v.x), Math.abs(v.y)), `${kind} ${id} ${aspect.toFixed(1)} at ${y}`).toBeLessThan(0.95); expect(v.z).toBeLessThan(1); }
      // From before you or from the side, and never at your back (but for a curtain seen to at the mouth of a hut, where that's the only side there is).
      const a = Math.atan2(c.cam.position.x - p.x, c.cam.position.z - p.z) - p.yaw - Math.PI; expect(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), `${kind} ${id}`).toBeLessThan(id === 'curtain' ? 2.6 : 2.3); c.room.dispose();
    }
  });

  it('goes there without a jump, stays when the work is done, and comes along behind you when you walk', () => {
    for (const kind of KINDS) {
      const c = come(kind), p = c.room.placeFor('carve', ACTS.carve)!, was = new THREE.Vector3(), aim = new THREE.Vector3(), to = new THREE.Vector3(); let most = 0, swung = 0, first = true;
      const see = () => { c.cam.getWorldDirection(to); if (!first) { most = Math.max(most, was.distanceTo(c.cam.position)); swung = Math.max(swung, aim.angleTo(to)); } first = false; was.copy(c.cam.position); aim.copy(to); };
      c.run(0.3, null, null, 0, 2, see); c.run(3, 'carve', p, -1000, 2, see); expect(most, kind).toBeLessThan(kind === 'cabin' ? 0.22 : 0.4); expect(swung, kind).toBeLessThan(0.16);
      expect(c.own.shot).not.toBe(null); c.run(3, null, null, 0, 2, see); expect(c.own.shot, 'still on you').not.toBe(null); c.room.walk(0.01, 1, 1, 1 / 30); c.run(1.5, null, null, 0, 2, see); expect(c.own.shot).toBe(null); expect(most, kind).toBeLessThan(kind === 'cabin' ? 0.22 : 0.4); c.room.dispose();
    }
  });

  it('is yours the moment you look about, till you are at something else', () => {
    for (const kind of KINDS) {
      const c = come(kind), p = c.room.placeFor('carve', ACTS.carve)!; c.run(0.3); c.run(0.6, 'carve', p); const yaw = c.own.eye.at[3]; c.room.turn(0.3, 0); c.room.turn(0.1, 0); c.run(1 / 30, 'carve', p, 600); expect(c.own.eye.at[3], kind).toBeCloseTo(yaw + 0.4, 5);
      c.run(2, 'carve', p, 650); expect(c.room.spin.yaw, 'and it does not go back').toBeCloseTo(yaw + 0.4, 5); c.run(0.3); c.run(1.5, 'carve', p); expect(Math.abs(c.room.spin.yaw - yaw - 0.4)).toBeGreaterThan(0.05); c.room.dispose();
    }
  });

  it('is there at once if less motion is asked for', () => {
    const c = come('aframe'), p = c.room.placeFor('carve', ACTS.carve)!; c.run(0.3); c.room.watch(KNEELING, p.x, p.z, p.yaw, true); c.room.camera(c.cam, 2, 1 / 30); const at = c.cam.position.clone(); c.room.camera(c.cam, 2, 1 / 30); expect(at.distanceTo(c.cam.position)).toBeLessThan(1e-6); expect(at.distanceTo(new THREE.Vector3(p.x, 0.5, p.z))).toBeLessThan(3.6); c.room.dispose();
  });
});

describe('what you have in your hands indoors', () => {
  it('is not lying about as well, and lies there again when you have put it down', () => {
    const c = come('cabin'); c.run(0.1); for (const [act, name] of [['cook-pan', 'pan'], ['pan-snow', 'pan'], ['camp-write', 'journal'], ['camp-cards', 'cards'], ['camp-harmonica', 'harmonica'], ['whet-axe', 'axe'], ['whet-saw', 'saw']]) {
      expect(c.thing(name).visible, name).toBe(true); c.room.using(act, 900); expect(c.thing(name).visible, act).toBe(false); c.room.update(1 / 30); expect(c.thing(name).visible, act).toBe(false); c.room.using(null); expect(c.thing(name).visible, name).toBe(true);
    }
    c.room.using('pot-stir', 900); expect(c.thing('pan').visible).toBe(true); c.room.dispose();
  });

  it('is the door: it swings with your hand, and back if nothing came of it', () => {
    const c = come('cabin'); c.run(0.2); expect(c.own.closed).toBe(0); c.run(0.9, 'build-door-pull'); expect(c.own.closed).toBe(1); c.st.doorShut = true; c.run(2.5); expect(c.own.closed).toBe(1);
    c.run(0.4, 'build-door-push'); expect(c.own.closed).toBe(1); c.run(0.7, 'build-door-push', null, 400); expect(c.own.closed).toBe(0); c.run(3); expect(c.own.closed, 'the rules have it shut').toBe(1); c.room.dispose();
  });

  it('is a door you can always walk out of, however long each frame takes, and it falls shut again if you turn back', () => {
    for (const frames of [[1 / 60], [0.1], [0.5], [0.5, 0.0334]]) {
      const c = come('cabin'), P = PLANS.cabin; c.st.doorShut = true; for (let i = 0; i < 4; i++) c.room.update(0.5); expect(c.own.closed).toBe(1);
      const go = (dz: number) => { let secs = 0, i = 0, out = false; while (!out && secs < 12) { const ms = frames[i++ % frames.length]; secs += ms; out = c.room.walk(0, dz, 1, Math.min(0.1, ms)); if (!out) c.room.update(ms); } return out; }; // (as World3D.frame has it: a long frame walks you a tenth of a second on)
      c.room.pos.x = 0; c.room.pos.z = P.d / 2 - 0.4; expect(go(1), `frames of ${frames.join(' and ')} s`).toBe(true); expect(go(-1)).toBe(false); expect(c.own.closed).toBe(1); c.room.dispose();
    }
  });

  it('is the light for the lamp: it catches as your hand leaves it, before the job is done', () => {
    const c = come('cabin'); c.run(1.1, 'lamp-lit'); expect(c.own.lit).toBe(0); c.run(0.3, 'lamp-lit', null, 1100); expect(c.own.lit).toBeGreaterThan(0.1); expect(c.own.lit).toBeLessThan(0.9); c.g.s.lampUntil = c.g.s.minute + 300; c.run(0.6, 'lamp-lit', null, 1400); expect(c.own.lit).toBe(1); c.room.dispose();
  });

  it('leaves nothing of itself behind: lighting the low lamp of a debris hut has you down to it, and not at the bite you have after', () => {
    const c = come('debris'), p = c.room.placeFor('lamp', ACTS['lamp-lit'])!; c.run(1.2, 'lamp-lit', p); expect(c.room.at.y).toBeLessThan(-0.05); c.run(1.2, 'eat-jerky', p); expect(c.room.at.y).toBeGreaterThan(-0.005); c.room.dispose();
  });

  it('is what is over you in bed: turned back as you come to it, gone from there while you draw it up, and laid out again once you have walked off', () => {
    for (const kind of KINDS) {
      const c = come(kind), p = c.room.placeFor('sleep', ACTS['sleep-bag'])!; c.run(0.2); expect(c.own.cover.scale.z, kind).toBe(1); c.run(0.9, 'sleep-bag', p, -500); expect(c.own.cover.scale.z, kind).toBeLessThan(0.4); expect(c.own.cover.visible).toBe(true); c.run(1, 'sleep-bag', p, 1500); expect(c.own.cover.visible).toBe(false); c.run(0.5, 'sleep-bag', p, 3300); expect(c.own.cover.visible).toBe(true);
      c.room.pos.x = PLANS[kind].fire[0]; c.room.pos.z = PLANS[kind].fire[2] + 0.4; c.run(1.5); expect(c.own.cover.scale.z, kind).toBe(1); c.room.dispose();
    }
  });
});
