/** #292: coat, boots and mittens wear, scorch, and can be mended. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { Tile } from '../src/sim/world';
import { at, campOn, ground, job, said, when } from './winter-camp';
import { bare, chill, fray, leaky, worn } from '../src/sim/wear';
import { clothingWarmth } from '../src/sim/winter';
import type { Game } from '../src/sim/game';

const craft = (g: Game, id: string) => g.craftOptions().find((a) => a.id === id);
const walk = (tile: Tile, day = 8, n = 400) => { const g = campOn(day, 11, { bare: true }), r = ground(g, tile, 24); for (let i = 0; i < n; i++) { at(g, r.x + (i % 2), r.y); g.enterTile(r.x + (i % 2), r.y); } return g.s.gear; };

describe('#292 wear', () => {
  it('walking wears boots, worst on rock, and brush wears the coat', () => { const f = walk(Tile.Forest), r = walk(Tile.Rock); expect(r.boots).toBeLessThan(f.boots); expect(f.boots).toBeLessThan(100); expect(f.coat).toBeLessThan(100); expect(r.coat).toBe(100); });
  it('hard work wears what you do it in', () => { const g = campOn(12, 10), t = g.objectsNear(14).find((o) => o.type === 'spruce' || o.type === 'birch')!; at(g, t.x, t.y); job(g, 'fell')!.run(); expect(g.s.gear.mitts).toBeLessThan(100); expect(g.s.gear.coat).toBeLessThan(100); });
  it('whole enough, it makes no odds; worn, it lets in the cold and the wet', () => {
    const g = campOn(40, 11); g.s.gear.coat = 85; expect(chill(g)).toBe(0); expect(clothingWarmth(g, false)).toBe(15); Object.assign(g.s.gear, { coat: 0, boots: 0, mitts: 0 }); expect(clothingWarmth(g, false)).toBe(9); expect(leaky(g)).toBeCloseTo(1 + B.WORN_WET); expect(bare(g)).toBe(B.WORN_FROSTBITE); expect(worn(g, 'boots')).toBe(1);
    g.s.coatOpen = true; expect(clothingWarmth(g, false)).toBeGreaterThanOrEqual(1);
  });
  it('says so once at each stage, and never in numbers', () => { const g = campOn(40, 11), n = said(g).length; for (let i = 0; i < 100; i++) fray(g, 'boots', 1); const t = said(g, n); expect(t).toHaveLength(3); expect(t.join()).not.toMatch(/\d/); });

  const wet = (day = 40) => { const g = campOn(day, 11), f = g.s.structures[1]; at(g, f.x, f.y); g.s.survivor.wetness = 95; f.fierce = g.s.minute + 300; return g; };
  it('wet boots by a roaring fire: a warning first, then they scorch', () => { const g = wet(); g.advance(3, 1); expect(said(g).at(-1)).toMatch(/hot leather/); expect(g.s.gear.boots).toBe(100); g.advance(B.SCORCH_GRACE - 5, 1); expect(g.s.gear.boots).toBe(100); g.advance(10, 1); expect(g.s.gear.boots).toBeCloseTo(100 - B.SCORCH); g.advance(100, 1); expect(g.s.gear.boots).toBeCloseTo(100 - B.SCORCH); });
  it('hang them back, bank it low or step away, and nothing burns', () => {
    const g = wet(); g.advance(3, 1); job(g, 'back')!.run(); expect(job(g, 'back')).toBeUndefined(); g.advance(60, 1); expect(g.s.gear.boots).toBe(100); const slow = g.s.survivor.wetness; const h = wet(); h.s.structures[1].fierce = 0; h.advance(65, 1); expect(h.s.gear.boots).toBe(100); expect(h.s.survivor.wetness).toBeLessThan(slow);
    const k = wet(); k.advance(3, 1); at(k, k.tx + 5, k.ty); k.advance(60, 1); expect(k.s.gear.boots).toBe(100);
  });
  it('a long job never runs you past the warning', () => { const g = wet(); g.s.busyTill = g.s.minute + 200; g.advance(200, 1); expect(g.s.gear.boots).toBe(100); });
  it('asleep beside it you wake to the smell, singed', () => { const g = wet(); when(g, 40, 22); g.s.survivor.wetness = 95; g.s.structures[1].fierce = g.s.minute + 300; g.sleepAction().run(); expect(g.s.gear.boots).toBeCloseTo(100 - B.SCORCH_SLEEP); expect(said(g).some((t) => /burning leather wakes you/.test(t))).toBe(true); });

  it('hide, cord and pitch mend the worst of it, but never to new; cord alone hardly', () => {
    const g = campOn(40, 11); expect(craft(g, 'mendwear')).toBeUndefined(); g.s.gear.boots = 40; g.s.gear.coat = 60; Object.assign(g.s.inv, { cordage: 5, pitch: 5 }); expect(craft(g, 'mendwear')!.label).toMatch(/boots/); craft(g, 'mendwear')!.run(); expect(g.s.gear.boots).toBeLessThanOrEqual(B.MEND_CORD[1]); expect(craft(g, 'mendwear')!.disabled).toMatch(/hide/);
    g.s.inv.pelt = 3; craft(g, 'mendwear')!.run(); expect(g.s.gear.boots).toBeGreaterThan(80); expect(g.s.gear.boots).toBeLessThanOrEqual(B.MEND_HIDE[1]); expect(g.s.gear.bootsPatch).toBe(2); expect(craft(g, 'mendwear')!.label).toMatch(/coat/); expect(g.count('pelt')).toBe(2);
    const n = campOn(40, 11, { kit: ['axe', 'pot'] }); n.s.gear.boots = 20; expect(craft(n, 'mendwear')!.disabled).toMatch(/knife/);
  });
});
