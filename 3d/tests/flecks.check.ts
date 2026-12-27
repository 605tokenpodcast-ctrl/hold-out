/** Ash and soot from a cabin's chimney, speckling the snow downwind of it until new snow buries it (#289). Looks only. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { snowCover } from '../../src/sim/climate';
import { Camp } from '../src/camp';
import { FLECKS } from '../src/flecks';
import type { Puffs } from '../src/fx';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { HearthUse } from '../src/soot';

const DAY = 1440, CALM = { snow: 0, wind: 0.14 }, SNOW = { snow: 0.5, wind: 0.3 }, BLIZZARD = { snow: 1, wind: 1 };
/** A cabin just finished, the weather over it, and a fire kept in or let go out in it. */
const home = (day = 45, run = '') => {
  const g = new Game(newGame('flecks', 0, [])), s = g.s, x = Math.floor(s.x), y = Math.floor(s.y); s.inv = {}; s.minute = (day - 1) * DAY;
  s.structures = [{ id: 900, type: 'cabin', x, y, progress: 9999, built: false, fuel: 0, lastCheck: 0 } as Structure, { id: 901, type: 'campfire', x, y, progress: 99, built: true, fuel: 0, lastCheck: 0 } as Structure];
  let air = CALM; const use = new HearthUse(g, run, () => air); use.watch(); s.structures[0].built = true; use.watch();
  const pass = (min: number, lit: boolean, by = 20) => { const f = s.structures[1]; for (let t = 0; t < min; t += by) { f.fuel = lit ? 600 : 0; use.watch(); s.minute += by; use.watch(); } return use.flecks(900); };
  return { g, s, use, pass, sky: (a: typeof CALM) => { air = a; } };
};

describe('chimney ash on the snow (#289)', () => {
  beforeEach(() => { const kept = new Map<string, string>(); vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); });

  it('gathers bit by bit while a fire burns in the cabin, and only then', () => {
    const h = home(); expect(h.use.flecks(900)).toBe(0); expect(h.pass(600, false)).toBe(0);
    const hour = h.pass(60, true), evening = h.pass(300, true), days = h.pass(3 * DAY, true); expect(hour).toBeGreaterThan(0); expect(hour).toBeLessThan(0.12); expect(evening).toBeGreaterThan(hour); expect(days).toBeGreaterThan(0.8); expect(days).toBeLessThanOrEqual(1);
    const out = h.pass(DAY, false); expect(out, 'the fire is out: it lies there, paling slowly').toBeLessThan(days); expect(out).toBeGreaterThan(days * 0.75);
  });
  it('is buried by new snow, the sooner the harder it snows, and comes back once the snow has stopped and the hearth burns', () => {
    const until = (air: typeof CALM, lit: boolean) => { const h = home(); h.pass(2 * DAY, true); h.sky(air); let m = 0; while (h.pass(20, lit) > 0.01 && m < 9999) m += 20; return m; };
    expect(until(BLIZZARD, false)).toBeLessThan(until(SNOW, false)); expect(until(SNOW, false)).toBeLessThan(14 * 60); expect(until(BLIZZARD, false)).toBeGreaterThan(60); expect(until(SNOW, true), 'snow falls faster than ash').toBeLessThan(DAY);
    const h = home(); h.pass(2 * DAY, true); h.sky(BLIZZARD); expect(h.pass(600, true)).toBeLessThan(0.05); h.sky(CALM); expect(h.pass(600, false)).toBeLessThan(0.05); expect(h.pass(600, true)).toBeGreaterThan(0.2);
  });
  it('wants snow on the ground to lie on', () => {
    const day = 3, h = home(day); expect(snowCover(h.g.seasonOf(day))).toBeLessThan(0.3); expect(h.pass(600, true)).toBe(0);
  });
  it('comes to the same whether you watch it or sleep through it, and after a reload', () => {
    for (const air of [CALM, SNOW]) { const a = home(), b = home(); a.pass(DAY, true); b.pass(DAY, true); a.sky(air); b.sky(air); expect(Math.abs(a.pass(480, true, 10) - b.pass(480, true, 480))).toBeLessThan(0.04); }
    const h = home(45, 'r1'); const was = h.pass(900, true); h.use.save(); expect(new HearthUse(h.g, 'r1', () => CALM).flecks(900)).toBeCloseTo(was, 2);
    // A cabin this device never saw, or saw before there was any of this, has had its fires and the weather since.
    expect(new HearthUse(h.g, 'r2', () => CALM).flecks(900)).toBeGreaterThan(0.3); expect(new HearthUse(h.g, 'r2', () => BLIZZARD).flecks(900)).toBe(0);
    const [row] = JSON.parse(localStorage.getItem('3d.soot.r1')!) as number[][]; localStorage.setItem('3d.soot.r1', JSON.stringify([row.slice(0, 4)])); const old = new HearthUse(h.g, 'r1', () => CALM); expect(old.flecks(900)).toBeGreaterThan(0.3); expect(old.minutes(900)).toBe(row[1]);
    const run = JSON.stringify(h.s); h.use.watch(); expect(JSON.stringify(h.s), 'the run knows nothing of it').toBe(run);
  });
  it('is handed to the ground where the chimney stands, comes on without a jump, and goes with the camp', () => {
    const h = home(); h.s.structures[1].fuel = 400;
    const camp = new Camp(h.g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures), puffs = { add() {} } as unknown as Puffs;
    camp.refresh(); camp.animate(0.016, 0, puffs, puffs); const F = FLECKS.value; expect(F[1].z, 'one cabin').toBe(0);
    const vent = camp.plumes.find((p) => p.id < 0)!; expect(vent).toBeTruthy(); expect(F[0].x).toBeCloseTo(vent.at.x, 3); expect(F[0].y).toBeCloseTo(vent.at.z, 3);
    const z = F[0].z; h.s.minute += 1500; h.s.structures[1].fuel = 300; camp.refresh(); camp.animate(0.016, 0, puffs, puffs); const next = F[0].z; for (let i = 0; i < 400; i++) camp.animate(0.05, 0, puffs, puffs); if (Math.abs(F[0].z - z) > 0.05) expect(Math.abs(next - z)).toBeLessThan(Math.abs(F[0].z - z) * 0.2);
    camp.dispose(); expect(F[0].z).toBe(0);
  });
});
