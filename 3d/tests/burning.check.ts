/** Green wood on the fire, and in the stack (#291). Looks only. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Sap, burnOf, greenLogsOf, greenPile, gutter, lie, woodKey } from '../src/burning';
import { Camp } from '../src/camp';
import type { Puffs } from '../src/fx';
import { rand } from '../src/kit';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';

const fire = (fuel: number, wetSpruce = 0, wetBirch = 0) => ({ id: 901, type: 'campfire', x: 0, y: 0, progress: 99, built: true, fuel, wetSpruce, wetBirch, lastCheck: 0 }) as Structure;
const camped = (st: Structure) => { const g = new Game(newGame('green', 0, [])); g.s.inv = {}; st.x = Math.floor(g.s.x) + 1; st.y = Math.floor(g.s.y); g.s.structures = [st]; return { g, camp: new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures) }; };
beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });
afterEach(() => { vi.restoreAllMocks(); });

describe('green wood (#291)', () => {
  it('burns lower, duller and under far more smoke the greener it is, and dry wood burns steady with little', () => {
    const [dry, half, birch, spruce] = [fire(200), fire(200, 100), fire(200, 0, 200), fire(200, 200)].map(burnOf);
    for (const [a, b] of [[dry, half], [half, spruce], [dry, birch], [birch, spruce]]) { expect(b.tall).toBeLessThan(a.tall); expect(b.bright).toBeLessThan(a.bright); expect(b.dull).toBeGreaterThan(a.dull); expect(b.smoke).toBeGreaterThan(a.smoke); expect(b.lift).toBeLessThan(a.lift); }
    expect(spruce.smoke / dry.smoke, 'by the rules, three times as much').toBeGreaterThan(2.5); expect(spruce.tall).toBeGreaterThan(0.5); expect(dry).toMatchObject({ green: 0, dull: 0, jets: 0, spit: 0 });
    for (let t = 0; t < 40; t += 0.1) { expect(gutter(0, 1, t)).toBe(1); expect(gutter(1, 1, t)).toBeGreaterThan(0.25); expect(gutter(1, 1, t)).toBeLessThanOrEqual(1); }
    expect(Math.min(...Array.from({ length: 400 }, (_, i) => gutter(1, 0, i / 10))), 'it comes and goes').toBeLessThan(0.5);
  });
  it('spits and steams when it is green, spruce far oftener than birch, and not at all when it is dry or out', () => {
    let seed = rand(5); vi.spyOn(Math, 'random').mockImplementation(() => seed());
    const run = (f: Structure) => { seed = rand(5); const puffs = { n: 0, low: Infinity, add(_x: number, y: number) { this.n++; this.low = Math.min(this.low, y); } }, sparks = { n: 0, add() { this.n++; } }, sap = new Sap(); let spat = 0; for (let i = 0; i < 1200; i++) sap.update(0.05, f, burnOf(f), new THREE.Vector3(), 0.7, 1, puffs as unknown as Puffs, sparks as unknown as Puffs, [1, 1, 1], 1, (k) => { spat++; expect(k).toBeGreaterThan(0); expect(k).toBeLessThanOrEqual(1); }); return { puffs: puffs.n, sparks: sparks.n, spat }; };
    const spruce = run(fire(200, 200)), birch = run(fire(200, 0, 200));
    expect(spruce.spat).toBeGreaterThan(12); expect(spruce.spat, 'not a firework either').toBeLessThan(60); expect(birch.spat).toBeLessThan(spruce.spat / 3); expect(birch.puffs).toBeGreaterThan(200); expect(spruce.sparks / spruce.spat, 'a spray of them').toBeGreaterThan(9);
    expect(run(fire(200))).toEqual({ puffs: 0, sparks: 0, spat: 0 }); expect(run(fire(0, 50))).toEqual({ puffs: 0, sparks: 0, spat: 0 });
  });
  it('has as many green logs on it, and in the stack, as there is green wood', () => {
    expect(greenLogsOf(fire(200), 5)).toEqual({ spruce: 0, birch: 0 }); expect(greenLogsOf(fire(200, 200), 5)).toEqual({ spruce: 5, birch: 0 }); expect(greenLogsOf(fire(200, 0, 200), 5)).toEqual({ spruce: 0, birch: 5 });
    for (let w = 0; w <= 200; w += 5) { const q = greenLogsOf(fire(200, w / 2, w / 2), 5); expect(q.spruce + q.birch).toBeLessThanOrEqual(5); }
    expect(woodKey(fire(200))).toBe(''); expect(woodKey(fire(0, 20))).toBe(''); expect(woodKey(fire(200, 200))).not.toBe(woodKey(fire(200, 0, 200)));
    expect(greenPile({ log: 9 })).toEqual([0, 0]); expect(greenPile({ log: 40, green_spruce: 1 }), 'one still shows').toEqual([1, 0]); expect(greenPile({ green_birch: 3 })).toEqual([4, 4]);
    const [foot, head] = lie(2); expect(Math.hypot(foot[0], foot[2])).toBeGreaterThan(Math.hypot(head[0], head[2])); expect(head[1]).toBeGreaterThan(foot[1]);
  });
  it('is drawn on a camp fire and told apart in the camp: new shapes only as the wood changes, thicker slower smoke, less light', () => {
    const st = fire(200), { g, camp } = camped(st), none = { add() {} } as unknown as Puffs, see = () => { const fresh = camp.refresh(); camp.animate(1 / 60, 0, none, none); return { ...camp.plumes[0], fresh, power: camp.glows()[0].power }; };
    const dry = see(); expect(see().fresh).toBe(false); st.wetSpruce = 200; const wet = see(); expect(wet.fresh).toBe(true); expect(see().fresh).toBe(false);
    expect(wet.thick).toBeGreaterThan(dry.thick * 2); expect(wet.wide).toBeGreaterThan(dry.wide); expect(wet.lift).toBeLessThan(1); expect(wet.power).toBeLessThan(dry.power * 0.75);
    st.fuel -= 1; st.wetSpruce -= 1; expect(see().fresh, 'as it burns down, nothing is made again').toBe(false);
    g.s.inv = { log: 6 }; camp.refresh(); g.s.inv = { log: 3, green_spruce: 3 }; expect(camp.refresh(), 'the woodpile').toBe(true); expect(camp.refresh()).toBe(false); camp.dispose();
  });
});
