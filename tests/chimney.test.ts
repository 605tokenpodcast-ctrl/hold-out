/** #298: tar in the chimney, and what it does in a gale. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { campOn, job, said } from './winter-camp';
import { feed } from '../src/sim/wood';
import type { Game } from '../src/sim/game';
import type { Structure } from '../src/sim/state';

function cabin(o: { tar?: number; weather?: string; kind?: 'log' | 'green_spruce' | 'green_birch'; fuel?: number } = {}) {
  const g = campOn(36, 12); g.s.structures = g.s.structures.filter((s) => s.type === 'cabin');
  const c = g.s.structures[0]; if (o.tar) c.tar = o.tar;
  const f: Structure = { id: 99, type: 'campfire', x: c.x, y: c.y, progress: 99, built: true, fuel: 0, lastCheck: 0, lit: 0 };
  g.s.structures.push(f); feed(g, f, o.kind ?? 'log', o.fuel ?? 600); f.lit = 0;
  const w = o.weather ?? 'overcast';
  Object.defineProperty(g, 'climate', { get: () => ({ weather: w, high: 10, low: 0 }) });
  return { g, c, f };
}
const well = (g: Game) => Object.assign(g.s.survivor, { core: 98.6, hydration: 90, stomach: 2500, fatigue: 5, morale: 70 });
const days = (g: Game, n: number, each: () => void) => { for (let i = 0; i < n * 24; i++) { each(); well(g); g.advance(60, 1); } };

describe('#298 the chimney', () => {
  it('green spruce tars it up in a fortnight, green birch far slower, dry wood hardly at all', () => {
    const after = (kind: 'log' | 'green_spruce' | 'green_birch') => { const { g, c, f } = cabin({ kind }); days(g, 13, () => { f.fuel = 0; feed(g, f, kind, 600); }); return c.tar!; };
    const spruce = after('green_spruce'), birch = after('green_birch'), dry = after('log');
    expect(spruce).toBeGreaterThan(50); expect(spruce).toBeLessThan(75);
    expect(birch).toBeLessThan(spruce / 2.5); expect(dry).toBeLessThan(birch / 3);
  });

  it('tells you well ahead: the draw goes lazy, soot falls, it reeks', () => {
    const { g, c, f } = cabin({ kind: 'green_spruce' });
    const n = said(g).length, at: number[] = [];
    days(g, 18, () => { f.fuel = 0; feed(g, f, 'green_spruce', 600); if ((c.sooty ?? 0) > at.length) at.push(g.s.minute); });
    expect(at).toHaveLength(3); expect(at[2] - at[0]).toBeGreaterThan(2 * 1440);
    expect(said(g, n).filter((t) => /chimney|soot/i.test(t)).length).toBeGreaterThanOrEqual(3);
  });

  it('sweeping a cold chimney clears it; over a fire it only does half the job', () => {
    const { g, c, f } = cabin({ tar: 60 }); Object.assign(g.s.inv, { bough: 4, stick: 4 });
    job(g, 'sweep')!.run(); expect(c.tar).toBeCloseTo(60 * B.SWEEP_HOT, 0);
    f.fuel = 0; f.coals = 0; job(g, 'sweep')!.run(); expect(c.tar ?? 0).toBe(0); expect(job(g, 'sweep')).toBeUndefined();
    expect(g.count('bough')).toBe(0);
  });

  it('roars first in a gale over a fierce fire, and catches only if you leave it', () => {
    const { g, c, f } = cabin({ tar: 85, weather: 'blizzard' }); f.fierce = g.s.minute + B.FIERCE_MIN;
    g.advance(12, 1); expect(c.rumble).toBeDefined(); expect(c.flue).toBeUndefined(); expect(said(g).some((t) => /roar/.test(t))).toBe(true);
    g.advance(B.RUMBLE_MIN - 10, 1); expect(c.flue).toBeUndefined();
    g.advance(20, 1); expect(c.flue).toBeDefined(); expect(g.s.exit).toBeNull();
    g.advance(B.FLUE_BURNS + 5, 1);
    expect(c.flue).toBeUndefined(); expect(c.tar ?? 0).toBeLessThan(1); expect(c.wear).toBeGreaterThan(70); expect(c.scorched).toBe(true);
    expect(g.s.exit).toBeNull(); expect(g.s.survivor.morale).toBeGreaterThanOrEqual(20);
  });

  it('damping the fire down stops it before it starts', () => {
    const { g, c, f } = cabin({ tar: 85, weather: 'wind' }); f.fierce = g.s.minute + B.FIERCE_MIN; g.advance(12, 1);
    job(g, 'damp')!.run(); g.advance(120, 1);
    expect(c.rumble).toBeUndefined(); expect(c.flue).toBeUndefined(); expect(f.fuel).toBeLessThanOrEqual(B.DAMPED_FUEL);
  });

  it('snow in the hearth puts out a burning chimney, and the fire with it', () => {
    const { g, c, f } = cabin({ tar: 85, weather: 'wind' }); c.flue = g.s.minute; g.advance(5, 1); const worn = c.wear!;
    job(g, 'choke')!.run();
    expect(c.flue).toBeUndefined(); expect(f.fuel).toBe(0); expect(f.coals ?? 0).toBe(0); expect(c.wear! - worn).toBeLessThan(20);
  });

  it('never catches in still weather, with a banked fire, a cleaner chimney, or in the middle of a job', () => {
    const run = (o: Parameters<typeof cabin>[0], fierce = true) => { const { g, c, f } = cabin(o); if (fierce) f.fierce = g.s.minute + 45; g.advance(200, 1); return c.rumble ?? c.flue; };
    expect(run({ tar: 90 })).toBeUndefined(); expect(run({ tar: 90, weather: 'blizzard' }, false)).toBeUndefined(); expect(run({ tar: 60, weather: 'blizzard' })).toBeUndefined();
    const { g, c, f } = cabin({ tar: 85, weather: 'blizzard' }); f.fierce = g.s.minute + 45; g.s.busyTill = g.s.minute + 180;
    g.advance(180 + B.RUMBLE_FREE - 1, 1); expect(c.rumble).toBeDefined(); expect(c.flue).toBeUndefined();
  });

  it('wakes you', () => {
    const { g, c, f } = cabin({ tar: 85, weather: 'blizzard' }); f.fierce = g.s.minute + 45; g.s.survivor.fatigue = 80;
    g.sleepAction(180).run();
    expect(c.rumble).toBeDefined(); expect(said(g).at(-1)).toMatch(/wakes you/); expect(c.flue).toBeUndefined();
  });
});
