/** What animals leave in the air (#317): their breath in the cold, and the loose snow their feet throw up as they run. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BeastAir, POOL, airMuch, looseAt, type Weather } from '../src/beastair';
import { Creature, beastsReady, loadBeasts, type Beast } from '../src/beasts';
import type { Puffs } from '../src/fx';
import { U } from '../src/kit';
import { Game, newGame } from '../../src/sim/game';
import { Tile } from '../../src/sim/world';

/** A pool that only takes notes. `falls`: lumps of snow, which come back down; the rest hangs in the air. */
class Notes {
  all: { x: number; y: number; z: number; size: number; alpha: number; falls: boolean; kind: number }[] = [];
  add(x: number, y: number, z: number, _vx: number, _vy: number, _vz: number, _s: number, _a: number, b: number, alpha: number, _c: unknown, fall = 0, kind = 0) { this.all.push({ x, y, z, size: b, alpha, falls: fall > 1, kind }); }
}
const cold: Weather = { temp: -5, much: 1, snow: () => 0, light: () => [1, 1, 1] };
/** Moves one on for so long at a speed (m/s), with what it leaves in the air on the way. */
const run = (m: Creature, secs: number, v: number, w: Partial<Weather> = {}, notes = new Notes(), air = new BeastAir(notes as unknown as Puffs)) => {
  for (let t = 0; t < secs; t += 0.03) { m.root.position.z -= v * 0.03; m.update(0.03, v * 0.03); air.update(0.03, [m], { ...cold, ...w }); }
  return notes.all;
};
const beast = (k: Beast) => { const m = new Creature(k, true); m.ground = () => 0; return m; };
const FURRED: Beast[] = ['moose', 'deer', 'wolf', 'bear', 'fox', 'hare'];

describe('what animals leave in the air', () => {
  beforeAll(async () => { await loadBeasts(); await vi.waitUntil(() => FURRED.every((k) => beastsReady(k))); });
  beforeEach(() => { let s = 7; vi.spyOn(Math, 'random').mockImplementation(() => (s = s * 16807 % 2147483647) / 2147483647); U.eye.value.set(0, 1.6, 6); U.zoom.value = 1; });
  afterAll(() => { vi.restoreAllMocks(); });

  it('is breath from the nose of every furred one in the cold, wherever its head is', () => {
    for (const k of FURRED) for (const down of [0, 1]) {
      const m = beast(k); m.want.down = down; run(m, 3, 0, { temp: 60 });
      const got = run(m, 9, 0), nose = m.nose(new THREE.Vector3())!; expect(got.length, k).toBeGreaterThan(4);
      for (const p of got) expect(Math.hypot(p.x - nose.x, p.y - nose.y, p.z - nose.z), `${k} ${down}`).toBeLessThan(0.45);
      expect(got.some((p) => p.falls)).toBe(false); m.dispose();
    }
  });
  it('is thicker the colder it is, and none when it isn\'t cold, from a dead one, or from one that isn\'t there to be seen', () => {
    const m = beast('moose'), thick = (temp: number) => { const a = run(m, 12, 0, { temp }); return a.reduce((n, p) => n + p.alpha * p.size, 0) / a.length; };
    expect(thick(-15)).toBeGreaterThan(thick(28) * 1.2); expect(run(m, 9, 0, { temp: 40 })).toHaveLength(0);
    m.root.visible = false; expect(run(m, 9, 0)).toHaveLength(0); m.root.visible = true;
    m.look.show.value = 0; expect(run(m, 9, 0)).toHaveLength(0); m.look.show.value = 1;
    U.eye.value.set(0, 1.6, 60); expect(run(m, 9, 0)).toHaveLength(0); U.eye.value.set(0, 1.6, 6);
    m.alive = false; expect(run(m, 9, 0)).toHaveLength(0); m.dispose();
  });
  it('comes faster once it has run, and a big one\'s is bigger', () => {
    const m = beast('deer'), rest = run(m, 10, 0).length; U.eye.value.set(0, 1.6, -40); run(m, 8, 7); U.eye.value.copy(m.root.position).setY(3); expect(run(m, 5, 0).length * 2).toBeGreaterThan(rest * 1.4); m.dispose();
    U.eye.value.set(0, 1.6, 6); const size = (k: Beast) => { const b = beast(k), a = run(b, 8, 0); b.dispose(); return a.reduce((n, p) => n + p.size, 0) / a.length; };
    expect(size('moose')).toBeGreaterThan(size('fox') * 1.8); expect(size('fox')).toBeGreaterThan(size('hare'));
  });
  it('hangs in a streak behind one that runs, not in a ball at each frame', () => {
    const m = beast('deer'), notes = new Notes(), air = new BeastAir(notes as unknown as Puffs), off: number[] = []; U.eye.value.set(0, 1.6, -16);
    for (let t = 0; t < 4; t += 0.05) { m.root.position.z -= 0.4; m.update(0.05, 0.4); const was = notes.all.length; air.update(0.05, [m], cold); const nose = m.nose(new THREE.Vector3()).z; for (const p of notes.all.slice(was)) off.push(p.z - nose); }
    expect(off.length).toBeGreaterThan(15); expect(Math.max(...off)).toBeGreaterThan(0.25); expect(Math.max(...off)).toBeLessThan(0.45); expect(off.filter((o) => o > 0.13).length).toBeGreaterThan(off.length * 0.3); m.dispose();
  });
  it('is snow off its feet when it runs, more of it the deeper it lies, and none on bare ground or at a walk', () => {
    const go = (v: number, snow: number) => { const m = beast('deer'); U.eye.value.set(0, 1.6, -10); const n = run(m, 3, v, { temp: 60, snow: () => snow }); m.dispose(); return n; };
    const deep = go(8, 1), thin = go(8, 0.25); expect(deep.filter((p) => p.falls).length).toBeGreaterThan(10); expect(deep.length).toBeGreaterThan(thin.length * 1.5); expect(thin.length).toBeGreaterThan(0);
    for (const p of deep) expect(p.y).toBeLessThan(1); // where its feet are
    expect(go(8, 0)).toHaveLength(0); expect(go(0.8, 1)).toHaveLength(0);
  });
  it('stays within bounds: half as much on slow devices, none on the slowest, and only from the nearest few', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((l) => airMuch(l, false))).toEqual([1, 1, 1, 0.5, 0.5, 0, 0]); expect(airMuch(0, true)).toBe(0);
    const one = (much: number) => { const m = beast('moose'), n = run(m, 20, 0, { much }).length; m.dispose(); return n; }, full = one(1);
    expect(one(0.5)).toBeGreaterThan(full * 0.35); expect(one(0.5)).toBeLessThan(full * 0.65); expect(one(0)).toBe(0);
    const notes = new Notes(), air = new BeastAir(notes as unknown as Puffs), all = Array.from({ length: 9 }, (_, i) => { const m = beast('wolf'); m.root.position.x = i - 4; return m; });
    U.eye.value.set(0, 1.6, -12); let most = 0;
    for (let t = 0; t < 6; t += 0.03) { for (const m of all) { m.root.position.z -= 0.2; m.update(0.03, 0.2); } const was = notes.all.length; air.update(0.03, all, { ...cold, snow: () => 1 }); most = Math.max(most, notes.all.length - was); }
    expect(most).toBeLessThan(POOL / 3); for (const m of all) m.dispose();
  });
  it('knows where snow lies loose: not on ice, open rock or a crust, nor where you\'ve trodden it', () => {
    const g = new Game(newGame('beastair', 0, [])); g.s.minute = 60 * 1440; const find = (t: Tile) => { for (let y = 5; y < 150; y++) for (let x = 5; x < 150; x++) if (g.tileAt(x, y) === t) return [x, y] as const; throw new Error('none'); };
    const wood = find(Tile.Forest), lake = find(Tile.Deep), on = (at: readonly [number, number]) => looseAt(g, at[0] + 0.5, at[1] + 0.5);
    let d = 60; while (g.crust() && d < 90) g.s.minute = ++d * 1440;
    expect(on(wood)).toBeGreaterThan(0.6); expect(on(lake)).toBe(0); g.s.minute = 3 * 1440; expect(on(wood)).toBe(0);
  });
});
