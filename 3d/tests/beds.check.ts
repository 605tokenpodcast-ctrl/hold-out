import { describe, expect, it } from 'vitest';
import { Tile } from '../../src/sim/world';

const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { MOST, nearest, placeLevels } = await import('../src/beds');
type Here = Parameters<typeof placeLevels>[0];

const woods: Here = { weather: 'clear', season: 5, dark: 0, air: 48, ice: 'open', inside: false, roof: null, trees: 1, lake: 99, creek: 99, birches: 0, blow: 0 };
const at = (h: Partial<Here>) => placeLevels({ ...woods, ...h });
describe('the sound of where you stand', () => {
  it('has one wind pass into the next as it rises, with no gap between them', () => {
    expect(at({ blow: 0 }).windlow).toBeCloseTo(1); expect(at({ blow: 0 }).windhigh).toBe(0); expect(at({ blow: 1 }).windhigh).toBeCloseTo(1); expect(at({ blow: 1 }).windlow).toBeCloseTo(0);
    for (let b = 0; b <= 1; b += 0.05) { const L = at({ blow: b }), all = L.windlow ** 2 + L.windmid ** 2 + L.windhigh ** 2; expect(all).toBeGreaterThan(0.95); expect(all).toBeLessThan(1.05); }
    expect(at({ trees: 0, blow: 0.8 }).windopen).toBeGreaterThan(0.7); expect(at({ trees: 1, blow: 0.8 }).windopen).toBe(0);
  });
  it('has rain on what is over you', () => {
    expect(at({ weather: 'rain' }).rainleaf).toBe(1); expect(at({ weather: 'rain', roof: 'tarp' }).raintarp).toBe(1);
    const cabin = at({ weather: 'rain', roof: 'cabin', inside: true }); expect(cabin.rainroof).toBe(1); expect(cabin.rainleaf).toBe(0); expect(cabin.raintarp).toBe(0);
  });
  it('has water where there is water, until it freezes', () => {
    expect(at({}).lap).toBe(0); expect(at({ lake: 1 }).lap).toBeGreaterThan(0.7); expect(at({ lake: 1 }).lap).toBeGreaterThan(at({ lake: 8 }).lap);
    expect(at({ lake: 1, blow: 1 }).waves).toBeGreaterThan(at({ lake: 1, blow: 0.3 }).waves);
    const hard = at({ lake: 1, creek: 1, ice: 'solid', season: 60 }); expect(hard.lap + hard.waves + hard.creek).toBe(0); expect(hard.brookice).toBeGreaterThan(0.3);
  });
  it('is stillest in deep winter, and never loud', () => {
    expect(at({ weather: 'blizzard' }).woods).toBe(0); expect(at({ dark: 1 }).night).toBeGreaterThan(0.9); expect(at({ dark: 1 }).woods).toBe(0);
    expect(at({ dark: 1, season: 40, air: 5 }).insects).toBe(0); expect(at({ dark: 1, season: 3 }).insects).toBeGreaterThan(0.3); expect(at({ dark: 1, season: 3, air: 38 }).insects).toBe(0);
    for (const w of ['clear', 'overcast', 'rain', 'wind', 'snow', 'blizzard'] as const) for (const inside of [false, true]) for (const [k, v] of Object.entries(at({ weather: w, inside, lake: 2, creek: 2, birches: 1, blow: 0.7, dark: 0.5 }))) { expect(v, k).toBeGreaterThanOrEqual(0); expect(v, k).toBeLessThanOrEqual(1.001); }
    for (const v of Object.values(MOST)) expect(v).toBeLessThanOrEqual(0.45);
  });
  it('finds the water nearest you', () => {
    const map = ['.....', '...~.', '.....', '~....'], g = { inBounds: (x: number, y: number) => x >= 0 && y >= 0 && x < 5 && y < 4, tileAt: (x: number, y: number) => (map[y][x] === '~' ? Tile.Water : Tile.Forest) };
    const w = nearest(g, 1.5, 1.5, 9, (t) => t === Tile.Water)!; expect([w.x, w.y]).toEqual([3.5, 1.5]); expect(w.d).toBeCloseTo(2);
    expect(nearest(g, 1.5, 1.5, 9, (t) => t === Tile.Creek)).toBeNull(); expect(nearest(g, 1.5, 1.5, 1, (t) => t === Tile.Water)).toBeNull();
  });
});
