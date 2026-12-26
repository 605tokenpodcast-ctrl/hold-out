/** #260: steam rises off wet clothes as you dry them by the fire. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Drying, dryingSteam } from '../src/drying';
import { Person } from '../src/people';
import { PUFF, type Puffs } from '../src/fx';

const by = (over: Partial<Structure> = {}) => {
  const g = new Game(newGame('steam', 0, [])); g.s.minute = 12 * 60;
  g.s.structures = [{ id: 900, type: 'campfire', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 300, lastCheck: 0, ...over } as Structure];
  g.s.survivor.wetness = 60;
  return g;
};
const weather = (g: Game, w: string, air = 30) => { vi.spyOn(g, 'climate', 'get').mockReturnValue({ ...g.climate, weather: w } as typeof g.climate); vi.spyOn(g, 'air', 'get').mockReturnValue(air); return g; };

describe('drying out by the fire', () => {
  beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('steams only while the rules are drying you by a fire', () => {
    expect(dryingSteam(weather(by(), 'clear'))).toBeGreaterThan(0.3);
    expect(dryingSteam(weather(by({ fuel: 0, coals: 0 }), 'clear')), 'out').toBe(0);
    expect(dryingSteam(weather(by({ x: 5, y: 5 }), 'clear')), 'far off').toBe(0);
    for (const w of ['rain', 'snow', 'blizzard']) expect(dryingSteam(weather(by(), w)), w).toBe(0);
    const dry = weather(by(), 'clear'); dry.s.survivor.wetness = 8; expect(dryingSteam(dry), 'dry').toBe(0);
    // Under a roof you dry by its fire whatever falls outside.
    const g = weather(by(), 'rain'); g.s.structures.push({ ...g.s.structures[0], id: 901, type: 'cabin' });
    expect(dryingSteam(g), 'indoors in the rain').toBeGreaterThan(0.3);
    // And whenever it shows, a minute takes the wet off as only a fire does.
    for (const w of ['clear', 'wind', 'rain', 'snow']) for (const over of [{}, { fuel: 0, coals: 40 }, { fuel: 0 }]) {
      const g = weather(by(over), w), k = dryingSteam(g), was = g.s.survivor.wetness; g.advance(1, 1.1);
      expect(was - g.s.survivor.wetness > 0.5, `${w} ${JSON.stringify(over)}`).toBe(k > 0);
    }
  });

  it('is thicker the wetter you are, with no step in it, and shows best in cold air', () => {
    const g = weather(by(), 'clear'), at = (n: number) => { g.s.survivor.wetness = n; return dryingSteam(g); }, all = Array.from({ length: 101 }, (_, i) => at(i));
    for (let i = 1; i < all.length; i++) { expect(all[i]).toBeGreaterThanOrEqual(all[i - 1]); expect(all[i] - all[i - 1], `at ${i}`).toBeLessThan(0.05); }
    expect(at(90)).toBeGreaterThan(2 * at(35)); expect(at(100)).toBeLessThanOrEqual(1);
    expect(dryingSteam(weather(by(), 'clear', 0))).toBeGreaterThan(dryingSteam(weather(by(), 'clear', 50)));
  });

  it('comes on and thins away bit by bit, a few thin wisps at a time off your own clothes', () => {
    const you = new Person('you'); you.root.position.set(4, 1, -7); you.root.updateMatrixWorld(true);
    const out: { at: number; p: number[] }[] = []; let t = 0; const puffs = { add: (...p: number[]) => { out.push({ at: t, p }); } } as unknown as Puffs, drying = new Drying();
    const run = (secs: number, want: number) => { const from = out.length; for (let i = 0; i < secs * 60; i++) { t += 1 / 60; drying.update(1 / 60, want, you, puffs, [0.9, 0.9, 0.9], 0); } return out.slice(from); };
    expect(run(10, 0)).toHaveLength(0);
    const first = run(1, 1), later = (run(4, 1), run(20, 1));
    expect(first.length).toBeLessThan(later.length / 20); expect(later.length / 20).toBeGreaterThan(2); expect(later.length / 20).toBeLessThan(10);
    for (const { p } of later) {
      const [x, y, z, , vy, , secs, , size, alpha] = p;
      expect(Math.hypot(x - 4, z + 7), 'on your body').toBeLessThan(0.5); expect(y - 1).toBeGreaterThan(0.45); expect(y - 1).toBeLessThan(1.95);
      expect(vy).toBeGreaterThan(0.1); expect(vy).toBeLessThan(0.5); expect(secs, 'gone sooner than the pot\'s').toBeLessThan(1.7); expect(size).toBeLessThan(0.6); expect(alpha, 'thinner than the pot\'s').toBeLessThan(0.7); expect(p[12]).toBe(PUFF.wisp);
      const alive = later.filter((q) => q.at <= out[out.length - 1].at && q.at > out[out.length - 1].at - q.p[6]).length; expect(alive).toBeLessThanOrEqual(14);
    }
    // Off the shoulders, the chest and the thighs: high, middle and low.
    const h = later.map(({ p }) => p[1] - 1); for (const [a, b] of [[0.45, 0.95], [0.95, 1.4], [1.4, 1.95]]) expect(h.filter((v) => v >= a && v < b).length, `${a} to ${b} m up`).toBeGreaterThan(5);
    const end = run(8, 0); expect(end.length).toBeGreaterThan(0); expect(end.length).toBeLessThan(15); expect(run(5, 0)).toHaveLength(0);
    // Off your feet for a moment (up and walking) it stops there and then.
    run(6, 1); drying.stop(); expect(run(0.5, 0)).toHaveLength(0);
  });
});
