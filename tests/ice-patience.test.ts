import { describe, it, expect } from 'vitest';
import type { Game } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import { patience } from '../src/sim/wildlife';
import * as B from '../src/sim/balance';
import { at, campOn, job, said } from './winter-camp';

/** #270: staying by an open hole in the ice pays a little better than the first two hours at it. */
const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'snare', 'tarp', 'paracord', 'bag', 'salt'];
/** The nearest deep water to where the plane left you. */
function lake(g: Game) {
  const d = g.world.drops[g.s.slot]; let best = { x: 0, y: 0 }, far = Infinity;
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) { const q = Math.hypot(x - d.x, y - d.y); if (q < far && g.tileAt(x, y) === Tile.Deep) { best = { x, y }; far = q; } }
  return best;
}
/** You on the ice with a hole open at your feet, and the chance each session at it was fished with. */
function onIce(seed = 'sit', day = 40) {
  const g = campOn(day, 9, { kit: KIT, seed }), p = lake(g); at(g, p.x, p.y);
  job(g, 'icehole')!.run(); g.s.gear.hooks = 99;
  const odds: number[] = [], fish = g.fish.bind(g); g.fish = (m, ...rest) => { odds.push(m * patience(rest[1] ?? 0)); fish(m, ...rest); };
  return { g, odds, p };
}
const fishes = (g: Game, n = 1) => { for (let i = 0; i < n; i++) { Object.assign(g.s.survivor, { core: 98.6, hydration: 90, stomach: 2500, fatigue: 5 }); job(g, 'fish')!.run(); } };

describe('#270 patience at an ice hole', () => {
  it('each spell you stay on pays a little better than the last, up to a point', () => {
    const { g, odds } = onIce(); fishes(g, 6);
    for (let i = 1; i <= 3; i++) expect(odds[i], `spell ${i}`).toBeGreaterThan(odds[i - 1]);
    expect(odds[4]).toBe(odds[3]); expect(odds[5]).toBe(odds[3]);
    expect(odds[3] / odds[0]).toBeGreaterThan(1.15); expect(odds[3] / odds[0], 'a bit more, not a feast').toBeLessThanOrEqual(1.4);
  });

  it('going off and coming back, or another hole, starts it over', () => {
    const { g, odds, p } = onIce(); fishes(g, 2); expect(odds[1]).toBeGreaterThan(odds[0]);
    at(g, p.x + 3, p.y); for (let i = 0; i < B.SIT_GAP + 5; i++) g.realTick(1, false); at(g, p.x, p.y); fishes(g); expect(odds[2]).toBe(odds[0]);
    fishes(g); expect(odds[3]).toBeGreaterThan(odds[0]);
    at(g, p.x + 3, p.y); job(g, 'icehole')?.run(); const other = onIce('sit'); fishes(other.g, 1); other.g.s.iceHoles = []; other.g.s.iceUsed = {}; at(other.g, p.x + 1, p.y); job(other.g, 'icehole')!.run(); fishes(other.g); expect(other.odds[1]).toBe(other.odds[0]);
  });

  it('a moment to drink, or to see to a line, is not going off', () => {
    const { g, odds } = onIce(); fishes(g); job(g, 'drink-raw')!.run(); g.s.survivor.illnessMin = 0; fishes(g); expect(odds[1]).toBeGreaterThan(odds[0]);
  });

  it('open water pays the same however long you stand there', () => {
    const g = campOn(8, 9, { kit: KIT, seed: 'sit' }), d = g.world.drops[0]; g.s.gear.hooks = 99;
    outer: for (let r = 1; r < 40; r++) for (let y = d.y - r; y <= d.y + r; y++) for (let x = d.x - r; x <= d.x + r; x++) if (g.canWalk(x, y)) { at(g, x, y); if (job(g, 'fish')) break outer; }
    const odds: number[] = [], fish = g.fish.bind(g); g.fish = (m, ...rest) => { odds.push(m * patience(rest[1] ?? 0)); fish(m, ...rest); };
    fishes(g, 4); expect(odds.length).toBe(4); expect(new Set(odds).size).toBe(1);
  });

  it('a blank after hours at the hole is told by the hole, without a number', () => {
    let found = 0;
    for (let i = 0; i < 12 && found < 2; i++) {
      const { g } = onIce('blank' + i); fishes(g); const caught = g.s.stats.fishCaught, n = g.s.log.length, m = g.s.survivor.morale; fishes(g); if (g.s.stats.fishCaught > caught) continue;
      found++; const l = said(g, n).filter((t) => /hole|line/.test(t)); expect(l.length).toBe(1); expect(l[0]).not.toMatch(/\d|Two hours of fishing and nothing/); expect(g.s.survivor.morale).toBeGreaterThan(m - 3);
    }
    expect(found).toBe(2);
  });

  it('fish are still not the thing you live on: a whole short day of it brings less than two on average', () => {
    let caught = 0; const days = 60;
    for (let i = 0; i < days; i++) { const { g } = onIce('avg' + i); const n = g.s.stats.fishCaught; fishes(g, 4); caught += g.s.stats.fishCaught - n; }
    expect(caught / days).toBeLessThan(1.6); expect(caught / days).toBeGreaterThan(0.5);
  });
});
