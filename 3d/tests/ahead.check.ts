/** Shaders made before they're needed: nothing in camp, in a room or on a medic stops the picture when it first shows. */
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ASIDE, Ahead, EVERY, hurry, inTurn, may, playedIn, room, Veils, type Coming } from '../src/ahead';
import { CampMats } from '../src/camp';
import { shaderKeeper } from '../src/host';
import { Build } from '../src/kit';
import { LampGlow } from '../src/lampglow';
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

  it('may be a picture that turns to the eye, as the halo of a headlamp is', () => {
    const lamp = new THREE.Object3D(), g = new LampGlow(lamp), w = world(() => [g.coming]); w.draw(false); w.draw(true); const before = w.asked.linkProgram ?? 0;
    w.go(4 * (EVERY + 0.3)); const made = w.asked.linkProgram; expect(made).toBeGreaterThan(before); lamp.position.z = 2; g.update(1, new THREE.Vector3(0, 0, -5)); show(w.scene, lamp); expect(lamp.children[0].visible).toBe(true); w.draw(false); w.draw(true); expect(w.asked.linkProgram).toBe(made);
  });

  it('is asked for one thing at a time, on the move as well, and drawn with only while nothing moves that would show a late picture', () => {
    const mats = Array.from({ length: 4 }, (_, i) => Object.assign(new THREE.MeshLambertMaterial(), { defines: { N: i } })), w = world(() => mats); w.draw(false);
    let walked = 0; w.scene.onBeforeRender = () => { walked += w.scene.children.length - w.here; };
    const way = w.go(2 * (EVERY + 0.2), false, false); expect(way.filter((n) => n).length).toBe(2); expect(Math.max(...way)).toBe(2); expect(walked).toBe(0); // walking
    const each = w.go(5 * (EVERY + 0.3)), busy = each.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
    expect(busy.length).toBeGreaterThanOrEqual(3); expect(Math.max(...each)).toBeLessThanOrEqual(4); // the two that are left, by day and by lamplight; and the shadow they throw
  });

  it('is drawn by lamplight only once what has just been built can be too', () => {
    const w = world(() => [new THREE.MeshLambertMaterial()].slice(0, done ? 0 : 1)); let done = false, ok = false, lit = 0; w.ahead.known = () => ok; w.draw(false); w.scene.onBeforeRender = () => { lit += +w.lamps[0].visible; };
    w.go(EVERY + 0.5); done = true; w.go(4); expect(lit).toBe(0); ok = true; w.go(1); expect(lit).toBeGreaterThan(0); w.ahead.dispose();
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

describe('how many are made at once', () => {
  /** A graphics card that makes what it's given till it's told that it's done. */
  const maker = (aside = true) => {
    const sent: number[] = [], done = new Set<number>(), gone: number[] = [], used: number[] = [], long = new Map<number, number>();
    const gl = { isContextLost: () => false, getAttachedShaders: (p: number) => [p], getShaderSource: (p: number) => 'x'.repeat(long.get(p) ?? 9), getExtension: (n: string) => (aside && n === ASIDE ? {} : null), linkProgram: (p: number) => { sent.push(p); }, deleteProgram: (p: number) => { gone.push(p); }, useProgram: (p: number) => { used.push(p); },
      getProgramParameter: (p: number, k: number) => (k === 0x91b1 ? done.has(p) : `${p}:${k}`), getProgramInfoLog: (p: number) => `log ${p}`, getUniformLocation: () => 1, getAttribLocation: () => 1, getActiveUniform: () => 1, getActiveAttrib: () => 1, getUniformBlockIndex: () => 1 };
    return { gl: gl as unknown as WebGL2RenderingContext, sent, done, gone, used, long };
  };
  const p = (n: number) => n as unknown as WebGLProgram;
  it('leaves a computer some of its cores, and more of them while you play', () => {
    for (const cores of [1, 2, 4, 6, 8, 12, 32]) { expect(room(false, cores)).toBeGreaterThanOrEqual(2); expect(room(true, cores)).toBeGreaterThanOrEqual(1); expect(room(true, cores)).toBeLessThanOrEqual(room(false, cores)); }
    expect(room(false, 6)).toBe(4); expect(room(true, 6)).toBe(2);
  });
  it('hands them on in turn as there is room, and at once what is wanted at once', () => {
    vi.useFakeTimers();
    try {
      const { gl, sent, done, gone, used } = maker(); inTurn(gl); playedIn({ getContext: () => gl } as unknown as THREE.WebGLRenderer, true); const n = room(true);
      const all = Array.from({ length: n + 5 }, (_, i) => i + 1); for (const k of all) gl.linkProgram(p(k));
      expect(sent).toEqual(all.slice(0, n)); expect(gl.getProgramParameter(p(n + 1), 0x91b1)).toBe(false); vi.advanceTimersByTime(100); expect(sent).toHaveLength(n); // (none is done yet)
      done.add(1); vi.advanceTimersByTime(10); expect(sent).toEqual(all.slice(0, n + 1)); expect(gl.getProgramParameter(p(1), 0x91b1)).toBe(true);
      expect(gl.getProgramInfoLog(p(n + 4))).toBe(`log ${n + 4}`); expect(sent.at(-1)).toBe(n + 4); gl.useProgram(p(n + 5)); expect(sent.at(-1)).toBe(n + 5); expect(used).toEqual([n + 5]);
      gl.deleteProgram(p(n + 2)); expect(gone).toEqual([n + 2]); for (const k of all) done.add(k); vi.advanceTimersByTime(50);
      expect([...sent].sort((a, b) => a - b)).toEqual(all.filter((k) => k !== n + 2)); expect(vi.getTimerCount()).toBe(0); // (each once, but for the one that was let go; and nothing goes on)
    } finally { vi.useRealTimers(); }
  });
  it('sends many more at once while they come from an earlier visit, and few again once one has to be made', () => {
    vi.useFakeTimers();
    try {
      const { gl, sent, done } = maker(); inTurn(gl); playedIn({ getContext: () => gl } as unknown as THREE.WebGLRenderer, false); const n = room(false); for (let i = 0; i < 200; i++) gl.linkProgram(p(i));
      vi.advanceTimersByTime(0); expect(sent).toHaveLength(n); for (let i = 0; i < n; i++) done.add(i); vi.advanceTimersByTime(5); for (let i = 0; i < n * 2; i++) done.add(i); vi.advanceTimersByTime(5); expect(sent.length).toBeGreaterThanOrEqual(n * 7);
      const was = sent.length; vi.advanceTimersByTime(200); expect(sent).toHaveLength(was); for (const k of sent.slice(0, -n)) done.add(k); vi.advanceTimersByTime(20); expect(sent).toHaveLength(was); // (the last of those take their time)
      done.add(sent.at(-1)!); vi.advanceTimersByTime(20); expect(sent).toHaveLength(was + 1);
    } finally { vi.useRealTimers(); }
  });
  it('holds up what was kept for no one that has to be made, till there are as many of those as may be made at once', () => {
    expect(may(4, 0, 0, 0)).toBe(4); expect(may(4, 1, 2, 2)).toBe(1); // (too little known yet: so many at once, whatever they are)
    expect(may(4, 0, 4, 3)).toBe(20); expect(may(4, 3, 0, 3)).toBe(24); expect(may(4, 4, 0, 8)).toBe(0);
    vi.useFakeTimers();
    try {
      const { gl, sent, done } = maker(); inTurn(gl); playedIn({ getContext: () => gl } as unknown as THREE.WebGLRenderer, false); for (let i = 0; i < 200; i++) gl.linkProgram(p(i));
      for (let t = 0; t < 40; t++) { for (const k of sent) if (k !== 7) done.add(k); vi.advanceTimersByTime(5); } // (number 7 isn't among the kept ones, and takes its time)
      expect(sent).toHaveLength(200);
    } finally { vi.useRealTimers(); }
  });
  it('sends the longest first while a run waits for all of them, as the one sent last is waited for by itself', () => {
    vi.useFakeTimers();
    try {
      const { gl, sent, done, long } = maker(), r = { getContext: () => gl } as unknown as THREE.WebGLRenderer; inTurn(gl); playedIn(r, false); const n = room(false), all = Array.from({ length: n + 6 }, (_, i) => i + 1); for (const k of all) long.set(k, 10 * k);
      for (const k of all) gl.linkProgram(p(k)); expect(sent).toEqual([]); vi.advanceTimersByTime(0); expect(sent).toEqual(all.slice(-n).reverse()); hurry(r, [p(2)]);
      done.add(all.at(-1)!); done.add(all.at(-2)!); vi.advanceTimersByTime(300); expect(sent.slice(n)).toEqual([2, all.length - n]); for (const k of all) done.add(k); vi.advanceTimersByTime(50); expect([...sent].sort((a, b) => a - b)).toEqual(all); expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it('lets those the picture waits for go before all others, and loses none', () => {
    vi.useFakeTimers();
    try {
      const { gl, sent, done } = maker(), r = { getContext: () => gl } as unknown as THREE.WebGLRenderer; inTurn(gl); playedIn(r, true); const n = room(true), all = Array.from({ length: n + 6 }, (_, i) => i + 1);
      for (const k of all) gl.linkProgram(p(k)); hurry(r, [p(n + 5), p(1), p(n + 3)]); // (the first is on its way already)
      done.add(1); vi.advanceTimersByTime(10); done.add(2); done.add(n + 5); vi.advanceTimersByTime(10); expect(sent.slice(n, n + 2)).toEqual([n + 5, n + 3]);
      for (const k of all) done.add(k); vi.advanceTimersByTime(50); expect([...sent].sort((a, b) => a - b)).toEqual(all);
    } finally { vi.useRealTimers(); }
  });
  it('changes nothing where they are made on the spot', () => { const { gl, sent } = maker(false), was = gl.linkProgram; inTurn(gl); expect(gl.linkProgram).toBe(was); for (let i = 0; i < 40; i++) gl.linkProgram(p(i)); expect(sent).toHaveLength(40); });
});

describe('what waits out of sight for its shaders', () => {
  it('comes back as it was once all of them are made, though it was put away twice for its two kinds', () => {
    const v = new Veils(), cloth = new THREE.Layers(), own = new THREE.Layers(), a = { ready: false, isReady() { return this.ready; } }, b = { ready: false, isReady() { return this.ready; } }; own.enable(3); const was = own.mask;
    v.put(cloth, [a], 1000); v.put(cloth, [b], 1000); v.put(own, [b], 1000); expect([cloth.mask, own.mask]).toEqual([0, 0]); v.lift(1); expect(cloth.mask).toBe(0);
    a.ready = true; v.lift(2); expect(cloth.mask).toBe(0); b.ready = true; v.lift(3); expect([cloth.mask, own.mask]).toEqual([1, was]); v.lift(4); expect(cloth.mask).toBe(1);
  });
  it('comes back when it has waited long enough, or when it is looked at afresh', () => {
    const v = new Veils(), one = new THREE.Layers(), never = { isReady: () => false }; v.put(one, [never], 1000); v.lift(999); expect(one.mask).toBe(0); v.lift(1000); expect(one.mask).toBe(1);
    v.put(one, [never], 5000); v.put(one, [never], 5000); v.clear(); expect(one.mask).toBe(1);
  });
  it('stays away while the rest is shown, if it is named: an animal that comes as a shelter is put up', () => {
    const v = new Veils(), camp = new THREE.Layers(), jay = new THREE.Layers(), a = { ready: false, isReady() { return this.ready; } }; v.put(camp, [a], 1000); v.put(jay, [a], 1000);
    v.clear(new Set([jay])); expect([camp.mask, jay.mask]).toEqual([1, 0]); v.lift(1); expect(jay.mask).toBe(0); a.ready = true; v.lift(2); expect(jay.mask).toBe(1);
  });
});
