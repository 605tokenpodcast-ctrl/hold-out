/** The sums behind what's made in code for a place: gusts, tarps, logs and skim ice, and the sounds themselves, sample by sample. What's heard of them in a run is in soundscape.check.ts. */
import { describe, expect, it } from 'vitest';

const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const airs = await import('../src/airs'), { drySnow, shares } = airs, tarps = await import('../src/tarps'), timber = await import('../src/timber'), skim = await import('../src/skim'), { RATE } = await import('../src/grains');
type Structure = Parameters<typeof tarps.nearestTarp>[0][number];

describe('a gust', () => {
  it('is handed over between the trees and the open ground, never louder for being in both', () => {
    expect(shares(0)).toEqual({ wood: 0, bare: 1 }); expect(shares(0.6).wood).toBeCloseTo(1); expect(shares(0.6).bare).toBeCloseTo(0);
    for (let t = 0; t <= 1; t += 0.05) { const { wood, bare } = shares(t); expect(wood ** 2 + bare ** 2).toBeCloseTo(1); }
  });
  it('drives snow that is dry and lies on something', () => {
    const h = { air: 5, season: 40, ice: 'solid' as const, thaw: false }; expect(drySnow(h, 1)).toBe(1); expect(drySnow({ ...h, season: 8 }, 0)).toBe(0); expect(drySnow({ ...h, air: 36, thaw: true }, 0)).toBe(0); expect(drySnow({ ...h, season: 20, ice: 'open' }, 1)).toBe(0);
  });
});
describe('a tarp', () => {
  const st = (type: string, more = {}, x = 0) => ({ id: x, type, x, y: 0, built: true, ...more }) as unknown as Structure;
  it('is a lean-to, or a hut with one over it, and the nearest of them', () => {
    expect(tarps.nearestTarp([st('aframe'), st('cabin'), st('quinzhee'), st('leanto', { built: false })], 0, 0)).toBeNull();
    for (const k of ['aframe', 'debris']) expect(tarps.nearestTarp([st(k, { tarped: true })], 0, 0)?.st.type).toBe(k);
    expect(tarps.nearestTarp([st('leanto', {}, 6), st('debris', { tarped: true }, 2)], 0, 0)?.st.type).toBe('debris'); expect(tarps.nearestTarp([st('leanto', {}, 40)], 0, 0)).toBeNull();
  });
  it('hangs still in a light air, and works harder the harder it blows', () => { expect(tarps.worked(0.2, false)).toBe(0); expect(tarps.worked(0.7, false)).toBeGreaterThan(0.3); expect(tarps.worked(1, true)).toBeGreaterThan(tarps.worked(0.7, false) * 1.2); });
});
describe('the logs of a cabin', () => {
  /** So many game minutes of a room as warm as `room` says, a few at a time: the most they had to go on the way, and at the end. */
  const live = (logs: InstanceType<typeof timber.Logs>, from: number, mins: number, room: (m: number) => number) => { let most = 0, now = 0; for (let m = from; m <= from + mins; m += 3) { now = logs.step(1, m, room(m)); if (Math.abs(now) > Math.abs(most)) most = now; } return { most, now }; };
  it('tick most when a fire has just been lit, and are still once they are as warm as the room', () => {
    const logs = new timber.Logs(); expect(live(logs, 0, 60, () => 0).most).toBe(0); expect(timber.stirs(0, -10)).toEqual({ ticks: 0, cracks: 0 });
    const lit = live(logs, 60, 10, () => 40); expect(timber.stirs(lit.now, 0).ticks).toBeGreaterThan(0.12); expect(timber.stirs(lit.now, 0).cracks).toBe(0); expect(timber.stirs(live(logs, 70, 300, () => 40).now, 0).ticks).toBe(0);
  });
  it('crack as the cabin cools, if the night is bitter, and seldom', () => {
    const logs = new timber.Logs(); live(logs, 0, 30, () => 30); const { now } = live(logs, 30, 200, (m) => 30 - 40 * (m - 30) / 300), at = (air: number) => timber.stirs(now, air); expect(at(-15).ticks).toBe(0); expect(at(-15).cracks).toBeGreaterThan(0.01); expect(at(-15).cracks).toBeLessThan(0.05); expect(at(25).cracks).toBe(0);
  });
  it('are where they would be after a sleep, however long, with nothing left to go', () => { const logs = new timber.Logs(); logs.step(1, 0, 40); expect(Math.abs(logs.step(1, 500, 0))).toBeLessThan(0.1); expect(logs.step(2, 501, 60)).toBe(0); expect(logs.step(2, 10, 0)).toBe(0); });
});
describe('skim ice', () => {
  const at = (season: number, blow = 0.7, lake = 1, onIce = false) => skim.skimLevels({ season, ice: season < 22 ? 'open' : season < 27 ? 'thin' : 'solid', lake, blow }, onIce), none = { tinkle: 0, slush: 0 };
  it('comes with the first cold days, tinkling before there is slush, and is gone before the ice is hard', () => {
    expect(at(12)).toEqual(none); expect(at(18).tinkle).toBeGreaterThan(at(18).slush); expect(at(21).slush).toBeGreaterThan(at(19).slush); expect(at(22).slush).toBeLessThan(at(21).slush); expect(at(24).slush).toBe(0); expect(at(24).tinkle).toBeGreaterThan(0); expect(at(26).tinkle).toBe(0); expect(at(30)).toEqual(none);
  });
  it('hardly stirs on still water, fades as you walk off, and is never heard out on the ice', () => { expect(at(21, 0).tinkle).toBeLessThan(at(21).tinkle * 0.2); expect(at(21, 0.7, 9).slush).toBeLessThan(at(21).slush * 0.2); expect(at(22, 1, 0, true)).toEqual(none); });
});
describe('the sounds themselves', () => {
  const all = { ...airs.WAVES, ...tarps.WAVES, ...timber.WAVES, ...skim.WAVES } as Record<string, () => Float32Array>, rounds = ['tarp-loose', 'tarp-taut', 'slush'];
  const loud = (d: Float32Array, from: number, n: number) => { let e = 0; for (let i = from; i < from + n; i++) e += d[i] ** 2; return Math.sqrt(e / n); };
  it('have no sample gone wrong, none that clips, and no seam where a round begins again', () => {
    for (const [k, make] of Object.entries(all)) {
      const d = make(); let top = 0, step = 0; for (let i = 0; i < d.length; i++) { top = Math.max(top, Math.abs(d[i])); if (i) step = Math.max(step, Math.abs(d[i] - d[i - 1])); } expect(top, k).toBeGreaterThan(0.1); expect(top, k).toBeLessThan(1.5);
      if (rounds.includes(k)) expect(Math.abs(d[0] - d.at(-1)!), k).toBeLessThanOrEqual(step); else expect(Math.abs(d.at(-1)!), k).toBeLessThan(0.001);
      const w = RATE / 20; let most = 0; for (let i = 0; i + w <= d.length; i += w) most = Math.max(most, loud(d, i, w)); expect(most, k).toBeCloseTo(0.1, 1);
    }
  });
});
