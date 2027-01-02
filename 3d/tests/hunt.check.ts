/** What the hunt and its hides leave to be seen and heard: arrows (#290), a kill opened (#295), hides on their frame and in the doorway (#296). */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
import { Game, newGame } from '../../src/sim/game';
import * as B from '../../src/sim/balance';
import type { Structure } from '../../src/sim/state';
import { flight, dropAt, EYE, wander, type Quarry, type Shot } from '../../src/sim/hunting';
import { missed, struck } from '../../src/sim/arrows';
import { Build, S, isHomely, rand } from '../src/kit';
import { LEGS } from '../src/beasts';
import { FULL, Strays, bent, brokeOn, goodArrow, quiverKey, quiverShape, roughArrow, shaftsIn, since, slot, strayAt, strayLies, track, wobble } from '../src/quiver';
import { Guts, SHY, draped, comeDown, gutHeap, gutsAge, gutsAt, perch, poseRaven, settled, steamOf } from '../src/guts';
import { DOORWAY, curtain, frameKey, frameSize, frameState, hangKey, hangs, hideFrame, hung, poleFor, rawMat, robe, swayOf, type Kit } from '../src/hides3d';
import { flayed } from '../src/kill';
import { Drag } from '../src/drag';
import { PX, workedAt } from '../src/tracks';
import type { Puffs } from '../src/fx';
const { Camp } = await import('../src/camp');
const { knifeWork, wolfNear } = await import('../src/huntnoises');

const M = new THREE.MeshLambertMaterial({ vertexColors: true }), box = (b: Build) => { const g = b.group(); g.updateMatrixWorld(true); return new THREE.Box3().setFromObject(g); };
const kit: Kit = { bark: M, char: M, cord: M, skins: { bare: M, fur: M }, pole: '#888', stand: (b, a, z, r, r2) => void b.log(M, a, z, r, '#888', r2), lash: (b, a, r) => void b.ball(M, a, [r, r, r]) };
const quarry = (o: Partial<Quarry> = {}): Quarry => ({ kind: 'deer', weapon: 'bow', seed: 77, rest: 30, tries: 0, ...o } as Quarry);

describe('#290: the arrows you have', () => {
  it('stands as many shafts in the quiver as there are, the good ones used first, and none when it is empty', () => {
    expect(shaftsIn(9, 0)).toEqual(Array(9).fill(false)); expect(shaftsIn(2, 3)).toEqual([false, false, true, true, true]); expect(shaftsIn(0, 2)).toEqual([true, true]); expect(shaftsIn(0, 0)).toEqual([]);
    expect(shaftsIn(30, 4)).toHaveLength(FULL); expect(shaftsIn(30, 4).filter(Boolean)).toHaveLength(4);
    const size = (n: boolean[]) => { let c = 0; quiverShape(new Build(), M, n).group().traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) c += m.geometry.attributes.position.count; }); return c; };
    const empty = size([]), one = size([false]); expect(one).toBeGreaterThan(empty); expect(size([false, false, false]) - empty).toBe(3 * (one - empty));
    for (let i = 0; i < FULL; i++) { expect(Math.hypot(...slot(i))).toBeLessThanOrEqual(1.02); for (let j = 0; j < i; j++) expect(Math.hypot(slot(i)[0] - slot(j)[0], slot(i)[1] - slot(j)[1]), `${i} and ${j}`).toBeGreaterThan(0.2); }
  });
  it('is on your back only if you have a bow, and is made again when the count changes', () => {
    const g = new Game(newGame('q', 0, ['bow'])); g.s.gear.arrows = 9; g.s.gear.rough = 0; const k = quiverKey(g); g.s.gear.arrows = 8; expect(quiverKey(g)).not.toBe(k); g.s.gear.arrows = 0; expect(quiverKey(g), 'the quiver itself is still there').not.toBe('');
    expect(quiverKey(new Game(newGame('q', 0, ['axe'])))).toBe('');
  });
  it('draws an arrow where the rules say it goes, one of your own too', () => {
    for (const q of [quarry(), quarry({ rough: true }), quarry({ rough: true, seed: 5, tries: 1 }), quarry({ kind: 'moose', rough: true, seed: 901 })]) for (const shot of [[1200, 100, 90, -120, -1], [300, 70, -400, 60, -1]] as Shot[]) {
      const hit = flight(q, shot), [u, y] = track(q, shot)(hit.r); expect(u).toBeCloseTo(hit.u, 9); expect(y).toBeCloseTo(hit.y, 9);
    }
    const q = quarry({ rough: true }); expect(wander(q)).not.toEqual([0, 0]); expect(track(quarry(), [0, 100, 0, 0, -1])(10)[1]).toBeCloseTo(EYE + dropAt('bow', 100, 10), 9);
  });
  it("wobbles in flight, your own the more and the longer, and it's only in how it's held", () => {
    const most = (rough: boolean, a: number, b: number) => { let m = 0; for (let t = a; t < b; t += 0.003) m = Math.max(m, Math.hypot(...wobble(t, rough))); return m; };
    expect(most(true, 0, 0.3)).toBeGreaterThan(most(false, 0, 0.3) * 2); expect(most(true, 0.8, 1.2)).toBeLessThan(most(true, 0, 0.3)); expect(most(false, 0.6, 1)).toBeLessThan(0.002); expect(most(true, 0, 2)).toBeLessThan(0.2);
  });
  it('is crooked, but starts and ends where a straight one does', () => {
    for (const seed of [0.1, 0.5, 0.9]) { expect(Math.hypot(...bent(0, seed))).toBeLessThan(0.003); let m = 0; for (let t = 0; t <= 1; t += 0.05) m = Math.max(m, Math.hypot(...bent(t, seed))); expect(m).toBeGreaterThan(0.006); expect(m).toBeLessThan(0.016); }
    const a = box(roughArrow(M)), b = box(goodArrow(M)); expect(Math.abs(a.min.z - b.min.z)).toBeLessThan(0.03); expect(Math.abs(a.max.z - b.max.z)).toBeLessThan(0.01);
  });
  it('hears it break only when the log says that it did', () => {
    // The rules' own words, whichever way it goes.
    const said = new Map<string, string | null>(), g = new Game(newGame('snap', 0, ['bow'])); let r = 0; const roll = rand(3);
    for (let i = 0; i < 400; i++) { g.s.gear.arrows = 5; g.s.strays = []; const last = g.s.log[g.s.log.length - 1], miss = i % 3 > 0, n = g.s.strays.length; if (miss) missed(g, roll, false); else struck(g, roll, false, i % 2 > 0); const lines = since(g.s.log, last), on = brokeOn(lines); for (const l of lines) said.set(l.text.replace(/ You keep.*/, ''), on); if (miss) { expect(!!on, lines.map((l) => l.text).join()).toBe(g.s.strays.length === n); r += on ? 1 : 0; } }
    expect(r).toBeGreaterThan(5); expect([...said].filter(([, on]) => on).length).toBeGreaterThanOrEqual(2);
    expect(brokeOn([{ text: 'You hear it crack on the rock. The shaft is in two pieces.' }])).toBe('rock'); expect(brokeOn([{ text: 'The shaft has snapped off against a rib.' }]), 'found later, in the meat').toBeNull(); expect(brokeOn([])).toBeNull();
  });
  it('stands the ones you lost near where you shot, always in the same place, out of trees and water, and lets go of them once found', () => {
    for (let x = 3; x < 30; x++) { const a = { x, y: x * 2 + 1 }, p = strayAt(a, 0, (i, j) => (i + j) % 3 !== 0); expect(strayAt(a, 0, (i, j) => (i + j) % 3 !== 0)).toEqual(p); expect(Math.hypot(p.x - a.x - 0.5, p.y - a.y - 0.5)).toBeLessThan(3); expect((Math.floor(p.x) + Math.floor(p.y)) % 3).not.toBe(0); }
    expect(strayAt({ x: 5, y: 5 }, 0, () => true)).not.toEqual(strayAt({ x: 5, y: 5 }, 1, () => true));
    expect(strayLies(true, true).out).toBeLessThan(strayLies(false, true).out); expect(strayLies(false, true).out).toBeLessThan(strayLies(false, false).out);
    const g = new Game(newGame('stray', 0, ['bow'])), it = new Strays(M, () => 1); g.s.strays = [{ x: g.tx, y: g.ty, tries: 0 }, { x: g.tx, y: g.ty, tries: 0, rough: true, under: true }];
    it.update(0.1, g, 1); expect(it.group.children).toHaveLength(2); const [a, b] = it.group.children, gone = vi.fn(); a.traverse((o) => (o as THREE.Mesh).geometry?.addEventListener('dispose', gone)); expect(a.position.y).toBeGreaterThan(b.position.y); expect(b.position.y).toBeGreaterThan(1);
    g.s.strays.shift(); it.update(0.1, g, 1); expect(it.group.children).toHaveLength(1); expect(gone).toHaveBeenCalled(); it.dispose();
  });
});

describe('#295: a kill opened', () => {
  it('steams in cold air for the first hours, most as you open it, and not at all in warm air', () => {
    expect(steamOf(10, 10, 'opening')).toBeGreaterThan(steamOf(10, 10, 'opened')); expect(steamOf(10, 10, 'opened')).toBeGreaterThan(steamOf(10, 10, 'whole')); expect(steamOf(10, 10, 'whole')).toBeGreaterThan(0.2);
    expect(steamOf(60, 10, 'opening')).toBe(0); expect(steamOf(10, 120, 'whole')).toBe(0); expect(steamOf(10, 400, 'opened')).toBe(0); expect(steamOf(10, 150, 'opened')).toBeLessThan(steamOf(10, 30, 'opened')); expect(steamOf(10, 400, 'opening')).toBeGreaterThan(0.3);
  });
  it('leaves a heap that shrinks and goes grey over the days it lies there', () => {
    expect(gutsAge(10, 9, 10)).toBe(0); expect(gutsAge(11, 12, 10)).toBe(2); expect(gutsAge(40, 12, 10)).toBe(B.GUTS_DAYS * 2);
    const size = (k: number) => { const b = new Build(); gutHeap(b, M, 1, k); return box(b).getSize(new THREE.Vector3()); }, a = size(0), z = size(0.9); expect(z.x).toBeLessThan(a.x * 0.75); expect(z.y).toBeLessThan(a.y * 0.6); expect(a.x).toBeLessThan(1.3); expect(a.y).toBeGreaterThan(0.2);
    const d = gutsAt({ x: 4, y: 9 }, 'deer'), m = gutsAt({ x: 4, y: 9 }, 'moose'), off = (p: { x: number; y: number }) => Math.hypot(p.x - 4.5, p.y - 9.5) * S; expect(off(d)).toBeGreaterThan(0.9); expect(off(m)).toBeGreaterThan(off(d)); expect(off(m)).toBeLessThan(2.2);
  });
  it('draws it where it was dressed, however far the rest is dragged, makes it again only as it ages, and lets go of it', () => {
    const g = new Game(newGame('guts', 0, [])), it = new Guts(g, M, () => 0), n = () => it.group.children.length; it.update('a'); expect(n()).toBe(0);
    g.s.minute = 20 * 1440 + 600; g.s.guts = { x: 10, y: 10, day: g.day }; it.update('a'); expect(n()).toBe(2); const heap = it.group.children[0]; g.s.minute += 30; it.update('a'); expect(it.group.children[0]).toBe(heap);
    const puffs = { add: vi.fn() } as unknown as Puffs & { add: ReturnType<typeof vi.fn> }; g.s.x = 10; g.s.y = 11; Object.defineProperty(g, 'air', { value: 5 }); for (let i = 0; i < 40; i++) it.steam(0.1, puffs, null, [1, 1, 1], 0); expect(puffs.add.mock.calls.length, 'fresh').toBeGreaterThan(5);
    g.s.minute += 400; puffs.add.mockClear(); for (let i = 0; i < 40; i++) it.steam(0.1, puffs, null, [1, 1, 1], 0); expect(puffs.add, 'cold by now').not.toHaveBeenCalled();
    g.s.minute += 1440; it.update('a'); expect(it.group.children[0]).not.toBe(heap); g.s.guts = null; it.update('a'); expect(n()).toBe(0); it.dispose();
  });
  it('is flayed only once its hide is off, and never one from before the rules knew of hides', () => {
    expect(flayed({ whole: true, hide: true, at: 5 })).toBe(false); expect(flayed({ hide: true, at: 5 })).toBe(false); expect(flayed({ at: 5 })).toBe(true); expect(flayed({})).toBe(false);
  });
  it('lies on the ground all round, however that bends, and keeps its own shape', () => {
    const shape = new THREE.BoxGeometry(1, 0.2, 1, 8, 1, 8).translate(0, 0.1, 0), floor = (x: number, y: number) => 3 + 0.3 * x + 0.12 * Math.sin(x * 9) * Math.cos(y * 7), m = new THREE.Mesh(shape, M), v = new THREE.Vector3(), h = 0.15;
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(floor(5 - h, 4) - floor(5 + h, 4), 2 * h * S, floor(5, 4 - h) - floor(5, 4 + h)).normalize()); m.scale.set(1.6, 1.3, 1.6); m.position.set(5 * S, floor(5, 4) + 0.004, 4 * S); m.updateMatrix(); const g = draped(shape, m, floor), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix); const off = v.y - floor(v.x / S, v.z / S), y = shape.attributes.position.getY(i); if (y < 1e-6) expect(Math.abs(off - 0.004)).toBeLessThan(0.025); else expect(off).toBeGreaterThan(0.17); }
    expect(g.index).toBe(shape.index); expect(g.attributes.uv).toBe(shape.attributes.uv);
  });
  it('has your prints round the heap where you knelt to it: a pair each, none on it or on the animal, and the same every time', () => {
    for (const kind of ['deer', 'moose'] as const) for (let x = 20; x < 26; x++) {
      const g = new Game(newGame('guts', 0, [])), t = { x, y: 30, day: 0 }; g.s.guts = t; g.s.carcass = { kind, x, y: 30, kcal: 9000, at: 0 } as never; const P = workedAt(g, t), c = gutsAt(t, kind); expect(P.length).toBeGreaterThan(5); expect(P.length % 2).toBe(0); expect(workedAt(g, t)).toEqual(P);
      for (const q of P) { const d = Math.hypot(q.x / PX - c.x, q.y / PX - c.y) * S; expect(d).toBeGreaterThan(kind === 'moose' ? 0.9 : 0.55); expect(d).toBeLessThan(kind === 'moose' ? 1.75 : 1.4); expect(Math.hypot(q.x / PX - x - 0.5, q.y / PX - 30.5) * S).toBeGreaterThan(0.7); }
    }
  });
  it('brings the ravens down once you have gone off, and sends them up as you come back', () => {
    const roll = rand(9), d = settled(0); let down = 0; for (let t = 0; t < 60; t += 0.1) down += comeDown(d, 0.1, SHY.land + 1, roll) ? 1 : 0; expect(down).toBeGreaterThan(80);
    for (let t = 0; t < 40 && d.low < 1; t += 0.1) comeDown(d, 0.1, SHY.land + 1, roll); expect(perch(d, 1, 4, 12, 0.3).h).toBeLessThan(0.2); expect(Math.hypot(perch(d, 1, 4, 12, 0.3).dx, perch(d, 1, 4, 12, 0.3).dy)).toBeCloseTo(0.3, 5);
    for (let t = 0; t < 3; t += 0.1) expect(comeDown(d, 0.1, SHY.up - 0.5, roll)).toBe(false); expect(d.low).toBe(0); expect(perch(d, 1, 4, 12, 0.3)).toMatchObject({ h: 12 }); for (let t = 0; t < 90; t += 0.1) expect(comeDown(d, 0.1, SHY.up - 0.5, roll), 'and none while you are there').toBe(false);
  });
  it('stands a raven on its feet once it is down, and tucks them away on the wing', () => {
    const legs = { at: -1, lean: 9 }, m = { root: new THREE.Group(), want: {}, fly() {}, update() {}, tuck(at: number, lean: number) { Object.assign(legs, { at, lean }); } } as never as Parameters<typeof poseRaven>[0], d = settled(1), [up, back] = LEGS.raven!;
    const pose = () => poseRaven(m, d, { x: 5, y: 5 }, 1, 4, 0.39, 2, 0.05, 0, (dx, dy) => Math.atan2(-dx, -dy)); pose(); expect(legs.at, 'tucked away').toBe(1); expect(m.root.position.y).toBeGreaterThan(10);
    // Its legs turn back at the hip by as much as it leans, so its feet are on the ground if its hip stays as high over it, and as far along, as when it stands straight.
    d.low = 1; for (const peck of [1, 0.1]) { d.peck = peck; for (let i = 0; i < 90; i++) pose(); m.root.updateMatrixWorld(true); const hip = new THREE.Vector3(0, up, back).applyMatrix4(m.root.matrixWorld), p = perch(d, 1, 4, 0, 0.39), y = m.root.rotation.y; expect(legs.at).toBe(0); expect(legs.lean).toBeCloseTo(m.root.rotation.x, 5); expect(hip.y - 2).toBeCloseTo(up, 3); expect(hip.x).toBeCloseTo((5 + p.dx) * S + Math.sin(y) * back, 3); expect(hip.z).toBeCloseTo((5 + p.dy) * S + Math.cos(y) * back, 3); }
    expect(m.root.rotation.x).toBeCloseTo(0.12, 2);
  });
  it('leaves a groove where it was dragged clear', () => {
    const g = new Game(newGame('drag', 0, [])); g.s.minute = 60 * 1440; const x = g.tx, y = g.ty, c = { x, y, kcal: 9000, kind: 'deer', at: 1 }; g.s.carcass = c as never; g.tileAt = (() => 3) as never;
    const d = new Drag(g, ''), was = d.before(); c.x += 4; d.after('drag', was); expect(d.list.length).toBeGreaterThan(8); for (const p of d.list) { expect(Math.abs(p.y - y - 0.5)).toBeLessThan(0.15); expect(p.x).toBeGreaterThan(x + 0.5); expect(p.x).toBeLessThan(x + 4.6); }
    const n = d.list.length; d.after('skin', d.before()); expect(d.list).toHaveLength(n);
  });
  it('has the wolves howl nearer the closer it lies, at night and once there is snow about', () => {
    expect(wolfNear(1, 5, 40)).toBeGreaterThan(wolfNear(1, 25, 40)); expect(wolfNear(1, 25, 40)).toBeGreaterThan(0.5); expect(wolfNear(0.2, 5, 40)).toBe(0); expect(wolfNear(1, 60, 40)).toBe(0); expect(wolfNear(1, 5, 3)).toBe(0);
  });
});

describe('#296: hides', () => {
  it('goes from wet to pale to candle to brown on the frame, or stiff, and is drawn anew for each', () => {
    const f = { hide: 2, pelt: 0, done: 0, day: 20, x: 1, y: 1 }; expect(frameState(f, 20)).toBe('wet'); expect(frameState(f, 21)).toBe('dry'); expect(frameState({ ...f, done: 1 }, 20)).toBe('candle'); expect(frameState({ ...f, done: 2 }, 23)).toBe('brown'); expect(frameState({ ...f, stiff: true }, 25)).toBe('stiff'); expect(frameState({ ...f, stiff: true, done: 1 }, 25)).toBe('candle');
    expect(new Set([frameKey(f, 20), frameKey(f, 21), frameKey({ ...f, done: 1 }, 21), frameKey({ ...f, pelt: 1 }, 20)]).size).toBe(4);
  });
  it('laces every load the rules allow inside its frame, standing on the ground', () => {
    for (let hide = 0; hide <= B.FRAME_MOST; hide++) for (let pelt = hide ? 0 : 1; hide + pelt <= B.FRAME_MOST; pelt++) for (const state of ['wet', 'stiff', 'brown'] as const) {
      const raw = new THREE.MeshLambertMaterial(), b = new Build(); hideFrame(b, { ...kit, skins: { bare: raw, fur: raw } }, { hide, pelt, done: 0 }, state); const g = b.group(); g.updateMatrixWorld(true); const all = new THREE.Box3().setFromObject(g), skin = new THREE.Box3(); g.traverse((o) => { if ((o as THREE.Mesh).material === raw) skin.expandByObject(o); });
      const { half, high } = frameSize(hide, pelt), say = `${hide} hides, ${pelt} pelts, ${state}`; expect(skin.max.x, say).toBeLessThan(half); expect(skin.min.x, say).toBeGreaterThan(-half); expect(skin.min.y, say).toBeGreaterThan(0.3); expect(skin.max.y, say).toBeLessThan(0.4 + high); expect(all.min.y, say).toBeLessThan(-0.05); expect(all.max.y, say).toBeLessThan(2.9);
    }
  });
  it('hangs up what you hold, and nothing when you hold none', () => {
    expect(hangKey(hangs({}))).toBe(''); expect(hangs({ hide_raw: 2, pelt: 1 })).toEqual({ raw: 1, hide: 0, furRaw: 0, fur: 1 }); expect(hangs({ hide_raw: 40, hide: 40, pelt_raw: 40, pelt: 40 })).toEqual({ raw: 2, hide: 2, furRaw: 3, fur: 3 });
    const k = hangs({ hide_raw: 2, hide: 2, pelt: 2 }), b = new Build(); hung(b, kit, k); const at = box(b); expect(at.max.x - at.min.x).toBeLessThan(poleFor(k) + 0.6); expect(at.max.y).toBeLessThan(1.75);
  });
  it('fills each doorway with its curtain, and hangs in no other shelter', () => {
    for (const type of ['cabin', 'aframe', 'debris'] as const) { const D = DOORWAY[type], b = new Build(), raw = new THREE.MeshLambertMaterial(); curtain(b, { ...kit, skins: { bare: raw, fur: raw } }, type, 3); const skin = new THREE.Box3(); b.group().traverse((o) => { if ((o as THREE.Mesh).material === raw) skin.expandByObject(o); }); expect(skin.min.y, type).toBeCloseTo(-D.high, 1); expect(skin.max.x, type).toBeGreaterThan(D.top - 0.02); expect(skin.max.z - skin.min.z, type).toBeLessThan(0.16); }
    const g = new Game(newGame('curtain', 0, [])); g.s.inv = {}; g.s.structures = (['cabin', 'aframe', 'debris', 'quinzhee', 'leanto'] as const).map((type, i) => ({ id: 900 + i, type, x: g.tx + i * 6, y: g.ty, progress: 9999, built: true, fuel: 0, lastCheck: 0 }) as Structure);
    const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as never, { spots: new Map(), touch() {} } as never, {} as never), parts = () => [...(camp as unknown as { parts: Map<string, unknown> }).parts.keys()].filter((k) => k.startsWith('curtain')); camp.refresh(true); expect(parts()).toEqual([]);
    const built = camp.built; for (const st of g.s.structures) (st as Structure & { curtain?: boolean }).curtain = true; camp.refresh(); expect(camp.built).toBe(built + 1); expect(parts()).toEqual(['curtain900', 'curtain901', 'curtain902']); expect(isHomely(camp.mats.skins.bare)).toBe(true); expect(camp.mats.all).toContain(camp.mats.skins.fur);
    g.s.frame = { hide: 2, pelt: 0, done: 0, day: g.day, x: g.tx + 2, y: g.ty + 3 }; camp.refresh(); expect(camp.frameAt).toMatchObject({ x: (g.tx + 2.5) * S, z: (g.ty + 3.5) * S }); g.s.frame = null; camp.refresh(); expect(camp.frameAt).toBeNull(); camp.dispose();
  });
  it('moves a little in the wind and never flaps', () => {
    let most = 0, still = 0; for (let t = 0; t < 200; t += 0.1) { most = Math.max(most, Math.abs(swayOf(t, 1))); still = Math.max(still, Math.abs(swayOf(t, 0))); expect(Math.abs(swayOf(t + 0.1, 1) - swayOf(t, 1))).toBeLessThan(0.012); } expect(most).toBeGreaterThan(0.03); expect(most).toBeLessThan(0.1); expect(still).toBe(0); expect(Math.abs(swayOf(3, 1, true))).toBeLessThan(0.006);
  });
  it('lays the robe over the bed and no wider than it', () => { const b = new Build(); robe(b, { bare: M, fur: M }, M, 1.9, 0.155, true); const at = box(b); expect(at.max.x).toBeLessThan(0.52); expect(at.max.z).toBeLessThan(1.02); expect(at.max.y).toBeGreaterThan(0.3); expect(at.max.y).toBeLessThan(0.6); });
  it('has every stroke of a knife its own sound, whatever the blade, and stands you before the frame', () => {
    expect(['dress', 'skin', 'flesh', 'cure', 'fell'].map(knifeWork)).toEqual(['slice', 'flay', 'scrape', 'rub', null]);
  });
  it('is one stuff with one shader', () => { expect((rawMat() as THREE.Material).customProgramCacheKey()).toBe((rawMat() as THREE.Material).customProgramCacheKey()); });
});
