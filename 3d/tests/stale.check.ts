/** Stale, smoky air in a shut cabin (#268): how it hangs, how it comes and goes, and what it costs. Looks only: the rules say how stale it is. */
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { view } from '../../src/game/textures';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';
import { pace } from '../src/pace';
import { shaftIn, smokeAt } from '../src/stale';

const was = { dpr: view.dpr, sharp: view.canBeSharp, level: pace.level }; afterEach(() => { view.dpr = was.dpr; view.canBeSharp = was.sharp; pace.level = was.level; });
interface Own { smoke: { p: Float32Array; v: Float32Array; life: Float32Array }; haze: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> } }
const NOON = 45 * 1440 + 12 * 60;
const come = (stale: number | undefined, o: { shut?: boolean; type?: string; minute?: number; fire?: boolean } = {}) => {
  const g = new Game(newGame('stale', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y); g.s.minute = o.minute ?? NOON;
  const st = { id: 900, type: o.type ?? 'cabin', x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, doorShut: o.shut ?? true, stale } as Structure, fire = { id: 950, type: 'campfire', x, y, progress: 99, built: true, fuel: 200, lastCheck: g.s.minute } as Structure;
  g.s.structures = o.fire === false ? [st] : [st, fire]; const tex = { puff: new THREE.Texture() } as Textures;
  const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures), mats = new RoomMats(tex), room = new Room(g, st, camp.mats, tex, mats), own = room as unknown as Own;
  const stay = (secs: number) => { for (let i = 0; i < Math.round(secs * 30); i++) room.update(1 / 30); }, u = () => own.haze.mesh.material.uniforms;
  /** How much smoke is drawn: in each sheet of it, from the lowest up, and the light that falls through it from the window or the door. */
  const sheets = () => (u().much.value as THREE.Vector4).toArray(), all = () => sheets().reduce((a, b) => a + b, 0), beam = () => u().beam.value as number;
  /** What's on its way out: the puffs at the top of the doorway, and how fast they go. */
  const leaving = () => { const at: { y: number; out: number }[] = [], S = own.smoke; for (let i = 0; i < S.life.length / 2; i++) if (S.life[i * 2 + 1] && Math.abs(S.p[i * 3]) < 0.6 && S.p[i * 3 + 2] > 1.3) at.push({ y: S.p[i * 3 + 1], out: S.v[i * 4 + 2] }); return at; };
  return { g, st, room, mats, own, stay, u, sheets, all, beam, leaving };
};

describe('stale air in a cabin (#268)', () => {
  it('hangs under the roof and thins toward the floor; a little of it is only up there', () => {
    for (const s of [0.1, 0.3, 0.5, 0.75, 1]) for (let y = 0; y < 2.9; y += 0.1) { expect(smokeAt(y + 0.1, s)).toBeGreaterThanOrEqual(smokeAt(y, s)); expect(smokeAt(y, s)).toBeLessThanOrEqual(smokeAt(y, Math.min(1, s + 0.1))); }
    for (let y = 0; y < 3; y += 0.25) expect(smokeAt(y, 0)).toBe(0);
    expect(smokeAt(1.5, 0.3), 'nothing at the height of your eyes yet').toBeLessThan(0.02); expect(smokeAt(2.6, 0.3)).toBeGreaterThan(0.08); expect(smokeAt(2.6, 0.3)).toBeLessThan(0.4);
    expect(smokeAt(2.6, 1)).toBeGreaterThan(0.85); expect(smokeAt(1.5, 1)).toBeGreaterThan(0.25); expect(smokeAt(1.5, 1)).toBeLessThan(smokeAt(2.6, 1) * 0.7); expect(smokeAt(0.2, 1), 'you can see the floor').toBeLessThan(0.12);
  });

  it('is drawn as thick as the rules say it is, thickest highest, and not at all in fresh air', () => {
    let last = 0; for (const s of [undefined, 0, 0.3, 0.6, 0.9]) { const c = come(s); c.stay(0.1); if (!s) { expect(c.all()).toBe(0); expect(c.beam()).toBe(0); } else { expect(c.all()).toBeGreaterThan(last * 1.3); const q = c.sheets(); expect(q[3]).toBeGreaterThan(q[0] * 1.5); expect(c.beam()).toBeGreaterThan(0); } last = c.all(); c.room.dispose(); }
    // The old saves have none, and what never should be there does no harm.
    const wild = come(7); wild.stay(0.1); const full = come(1); full.stay(0.1); expect(wild.all()).toBeCloseTo(full.all(), 5); wild.room.dispose(); full.room.dispose();
  });

  it('is there as you come in, and after that comes and goes over a second or two, however far the clock jumps', () => {
    const c = come(0.9); c.stay(0.04); const full = c.all(); expect(full).toBeGreaterThan(0.2); c.st.stale = 0; let was = full, most = 0, secs = 0;
    while (c.all() > 0 && secs < 6) { c.room.update(1 / 30); secs += 1 / 30; most = Math.max(most, was - c.all()); expect(c.all()).toBeLessThanOrEqual(was); was = c.all(); }
    expect(secs).toBeGreaterThan(0.9); expect(secs).toBeLessThan(2.6); expect(most, 'and never in a jump').toBeLessThan(full * 0.08); expect(c.all()).toBe(0); expect(c.beam()).toBe(0);
    c.st.stale = 0.9; c.stay(0.1); expect(c.all()).toBeLessThan(full * 0.2); c.stay(2.5); expect(c.all()).toBeCloseTo(full, 5); c.room.dispose();
  });

  it('streams out at the top of the doorway once the door is open, and stops when the air is clear; none gets out by a shut one', () => {
    const c = come(0.9); c.stay(5); expect(c.leaving(), 'but for what went as you came in').toEqual([]); c.st.doorShut = false; c.stay(1.5); const out = c.leaving(); expect(out.length).toBeGreaterThan(4);
    for (const p of out) { expect(p.y).toBeGreaterThan(1.35); expect(p.out).toBeGreaterThan(0.2); }
    c.st.stale = 0; c.stay(6); expect(c.leaving()).toEqual([]); c.room.dispose();
    const clear = come(0, { shut: false }); clear.stay(2); expect(clear.leaving()).toEqual([]); clear.room.dispose();
  });

  it('veils what\'s across the room a little, and what\'s by you not at all; fresh air veils nothing', () => {
    const veil = (stale: number, far: number) => { const c = come(stale); c.stay(0.1); const f = c.room.scene.fog as THREE.Fog; c.room.dispose(); return THREE.MathUtils.smoothstep(far, f.near, f.far); };
    expect(veil(0, 5)).toBe(0); expect(veil(1, 0.8)).toBeLessThan(0.01); expect(veil(1, 4)).toBeGreaterThan(0.1); expect(veil(1, 4)).toBeLessThan(0.3); expect(veil(0.3, 4)).toBeLessThan(0.04); expect(veil(0.3, 4)).toBeGreaterThan(0);
    const c = come(1); c.stay(0.1); c.st.stale = 0; c.stay(2.5); expect((c.room.scene.fog as THREE.Fog).near, 'and it goes with the rest').toBeGreaterThan(1000); c.room.dispose();
  });

  it('drifts, and is drawn to an open door', () => {
    const c = come(0.9), at = () => (c.u().drift.value as THREE.Vector2).clone(), run = (secs: number) => { const a = at(); c.stay(secs); return at().sub(a); }; c.stay(1); const still = run(3); expect(still.length()).toBeGreaterThan(0.02); expect(still.length()).toBeLessThan(0.6);
    c.st.doorShut = false; c.stay(1); const drawn = run(3); expect(drawn.y, 'toward the front').toBeGreaterThan(Math.abs(still.y) * 2 + 0.2); c.room.dispose();
  });

  it('is lit by the fire, the window and the sky, and all but dark with none of them', () => {
    const day = come(0.9), night = come(0.9, { minute: NOON + 600 }), cold = come(0.9, { minute: NOON + 600, fire: false }); for (const c of [day, night, cold]) c.stay(0.2);
    const sum = (v: THREE.Vector3) => v.x + v.y + v.z, sky = (c: typeof day) => sum(c.u().sky.value as THREE.Vector3), fire = (c: typeof day) => (c.u().fire.value as THREE.Vector4).w;
    expect(sky(day)).toBeGreaterThan(sky(night) * 2.5); expect(fire(night)).toBeGreaterThan(0.3); expect(fire(cold)).toBe(0); expect(day.beam()).toBeGreaterThan(night.beam() * 2.5); for (const c of [day, night, cold]) c.room.dispose();
  });

  it('asks for no light and no shader the room hadn\'t, and half as much of it is drawn on fast graphics, as thick', () => {
    const c = come(0), parts = () => { const m = new Set<unknown>(), l: string[] = []; c.room.scene.traverseVisible((o) => { if ((o as THREE.Light).isLight) l.push(o.type); else if ((o as THREE.Mesh).isMesh) m.add((o as THREE.Mesh).material); }); return { m, l: l.sort().join() }; };
    c.stay(0.1); const was = parts(); c.st.stale = 1; c.stay(3); const now = parts(); expect(now.l).toBe(was.l); for (const m of now.m) expect(was.m.has(m)).toBe(true);
    const drawn = () => c.sheets().filter((q) => q > 0).length, tris = () => c.own.haze.mesh.geometry.drawRange.count; view.dpr = 2; view.canBeSharp = true; c.stay(0.1); expect(drawn()).toBe(4); const all = tris(), much = c.all(); expect(c.own.haze.mesh.geometry.index!.count / 3, 'light on a phone').toBeLessThan(1500);
    view.dpr = 1; c.stay(0.1); expect(drawn()).toBe(2); expect(tris()).toBeLessThan(all * 0.6); expect(c.all()).toBeGreaterThan(much * 0.75); expect(c.all()).toBeLessThan(much * 1.3); c.room.dispose();
  });

  it('is a cabin\'s alone', () => { for (const type of ['aframe', 'debris']) { const c = come(1, { type }); c.stay(0.2); expect(c.own.haze).toBeFalsy(); c.room.dispose(); } });

  it('stands clear of you wherever you go, or its lowest sheet would cut you off at the waist', () => {
    const c = come(0.9), you = () => (c.u().you.value as THREE.Vector2).toArray(); c.stay(0.1); expect(you()).toEqual([c.room.pos.x, c.room.pos.z]); c.room.pos.x = -0.4; c.room.pos.z = -0.2; c.stay(0.1); expect(you()).toEqual([-0.4, -0.2]);
  });
});

describe('daylight in the fresh air of a cabin (#316)', () => {
  it('shows best with a low sun that shines in at that wall, under a clear sky; less with it high, behind the cabin or under cloud, and never at night', () => {
    const best = shaftIn(9, 0.9, 0.05, 1); expect(best).toBeGreaterThan(0.8); expect(best).toBeLessThanOrEqual(1);
    for (const [deg, square, grey] of [[30, 0.9, 0.05], [9, -0.7, 0.05], [9, 0.9, 0.95]] as const) { const k = shaftIn(deg, square, grey, 1); expect(k).toBeLessThan(best * 0.65); expect(k, 'but there is daylight').toBeGreaterThan(0.05); }
    expect(shaftIn(9, 0.9, 1, 1)).toBeLessThan(shaftIn(9, -0.7, 0.05, 1)); expect(shaftIn(-12, 0.9, 0.05, 0)).toBe(0);
    for (let g = 0; g < 1; g += 0.1) expect(shaftIn(9, 0.9, g + 0.1, 1)).toBeLessThanOrEqual(shaftIn(9, 0.9, g, 1));
  });
  /** A cabin with fresh air in it, and the sun before its door. */
  const fresh = (o: Parameters<typeof come>[1] = {}, stale = 0) => { view.dpr = 2; view.canBeSharp = true; pace.level = 0; const c = come(stale, { shut: false, ...o }); c.room.sun = { deg: 9, square: 0.9, grey: 0.05 }; c.stay(0.1); return c; };
  const lit = (c: ReturnType<typeof come>) => c.u().fresh.value as number, motes = (c: ReturnType<typeof come>) => c.u().motes.value as number;
  it('falls in at an open door, or at the window when that is shut, with a few motes in it; far less than in smoke', () => {
    const open = fresh(), shut = fresh({ shut: true }), smoky = fresh({}, 0.9); for (const c of [open, shut]) { c.stay(4); expect(lit(c)).toBeGreaterThan(0.02); expect(lit(c)).toBeLessThan(smoky.beam()); expect(motes(c)).toBeGreaterThan(0); expect(motes(c)).toBeLessThan(40); }
    expect((open.u().from.value as THREE.Vector3).x).toBeLessThan(0.3); expect((shut.u().from.value as THREE.Vector3).x).toBeGreaterThan(1); for (const c of [open, shut, smoky]) c.room.dispose();
  });
  it('is gone at night, and leaves the smoke as it was', () => {
    const night = fresh({ minute: NOON + 600 }); expect(lit(night)).toBeLessThan(0.002); const smoky = fresh({}, 0.9), was = smoky.beam(); smoky.room.sun = { deg: -9, square: -1, grey: 1 }; smoky.stay(0.1); expect(smoky.beam()).toBeCloseTo(was, 6); night.room.dispose(); smoky.room.dispose();
  });
  it('is simpler on slow devices, and not there on the slowest or on fast graphics; whoever wants less motion gets no motes', () => {
    const c = fresh(), all = motes(c); pace.level = 3; c.stay(0.1); expect(lit(c)).toBeGreaterThan(0); expect(motes(c)).toBeLessThan(all * 0.6); expect(motes(c)).toBeGreaterThan(0); pace.level = 5; c.stay(0.1); expect(lit(c)).toBe(0); expect(motes(c)).toBe(0);
    pace.level = 0; c.stay(0.1); expect(motes(c)).toBe(all); c.room.watch(null, 0, 0, 0, true); c.stay(0.1); expect(lit(c)).toBeGreaterThan(0); expect(motes(c)).toBe(0); c.room.watch(null, 0, 0, 0, false); view.dpr = 1; c.stay(0.1); expect(lit(c)).toBe(0); expect(motes(c)).toBe(0); c.room.dispose();
  });
});
