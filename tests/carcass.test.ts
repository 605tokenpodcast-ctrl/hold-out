/** #295: a kill lies whole till you dress it, sours if you don't, and its guts bring everything with a nose. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { Tile } from '../src/sim/world';
import { at, campOn, ground, job, said, step, when } from './winter-camp';
import { byGuts, nightTake, soured } from '../src/sim/carcass';
import { bearSmell, perishableKcal, takeBig } from '../src/sim/wildlife';
import { attractors } from '../src/sim/raiders';
import type { Game } from '../src/sim/game';

const FULL = ['axe', 'saw', 'knife', 'pot', 'line', 'bow', 'snare', 'tarp', 'paracord', 'salt'];
const kill = (day: number, kind: 'deer' | 'moose' = 'deer', kit = FULL, high = 25) => {
  const g = campOn(day, 11, { kit }), w = ground(g, Tile.Forest); at(g, w.x, w.y);
  Object.defineProperty(g, 'climate', { get: () => ({ weather: 'overcast', high, low: high - 12 }), configurable: true }); Object.defineProperty(g, 'air', { get: () => high - 6, configurable: true });
  takeBig(g, kind); return g;
};
const meat = (g: Game) => g.count('meat_raw') + g.count('fat') + g.count('organ');

describe('#295 dressing a kill', () => {
  it('lies there whole: no meat in hand till you have dressed it', () => {
    const g = kill(40); expect(meat(g)).toBe(0); expect(g.s.carcass).toMatchObject({ whole: true, hide: true, kcal: g.dressed(B.DEER_KCAL) }); expect(job(g, 'haul')).toBeUndefined(); expect(job(g, 'dress')).toBeDefined();
  });

  it('gives the organs, a first load, and a gut pile; nothing is made or lost', () => {
    for (const kind of ['deer', 'moose'] as const) {
      const g = kill(40, kind), all = g.s.carcass!.kcal; job(g, 'dress')!.run();
      expect(g.count('organ')).toBe(g.dressed(B.ORGANS[kind])); expect(meat(g)).toBe(B.CARRY_KCAL); expect(g.s.carcass!.kcal + B.CARRY_KCAL).toBe(all);
      expect(g.s.guts).toMatchObject({ x: g.s.carcass!.x, y: g.s.carcass!.y, day: g.day }); expect(job(g, 'haul')).toBeDefined(); expect(job(g, 'dress')).toBeUndefined();
    }
  });

  it('is hard, bloody work that takes the edge off a blade, and slower without a proper one', () => {
    const g = kill(40), edge = g.s.gear.edge, wet = g.s.survivor.wetness, knife = job(g, 'dress')!; expect(knife.activity).toBeGreaterThanOrEqual(2.5); knife.run();
    expect(g.s.gear.edge).toBeLessThan(edge); expect(g.s.survivor.wetness).toBeGreaterThan(wet);
    const mins = (kit: string[], stone = 0) => { const h = kill(40, 'deer', kit); h.s.inv.stone = stone; return job(h, 'dress')!; };
    const none = mins(['bow', 'pot']); expect(none.disabled).toMatch(/blade/); expect(mins(['bow', 'pot'], 1).minutes).toBeGreaterThan(mins(['bow', 'axe']).minutes); expect(mins(['bow', 'axe']).minutes).toBeGreaterThan(knife.minutes);
    const blunt = kill(40); blunt.s.gear.edge = 20; expect(job(blunt, 'dress')!.minutes).toBeGreaterThan(knife.minutes);
  });

  it('left whole in mild weather it sours from the inside; in hard cold it hardly does', () => {
    const after = (high: number, hours: number) => { const g = kill(12, 'deer', FULL, high); g.s.minute += hours * 60; return soured(g, g.s.carcass!); };
    expect(after(50, 1)).toBe(0); expect(after(50, 10)).toBeGreaterThan(0.45); expect(after(36, 10)).toBeGreaterThan(0.2); expect(after(36, 10)).toBeLessThan(after(50, 10)); expect(after(5, 24)).toBeLessThan(0.12); expect(after(50, 200)).toBe(B.SOUR_MOST);
    const g = kill(12, 'deer', FULL, 50), all = g.s.carcass!.kcal; g.s.minute += 12 * 60; const c = g.s.carcass!;
    at(g, c.x + 6, c.y); step(g, c.x + 3, c.y); expect(said(g).filter((t) => /smell the deer/.test(t))).toHaveLength(1); step(g, c.x + 2, c.y); expect(said(g).filter((t) => /smell the deer/.test(t))).toHaveLength(1);
    at(g, c.x, c.y); job(g, 'dress')!.run(); expect(g.count('organ')).toBe(0); expect(meat(g) + c.kcal).toBeLessThan(all * 0.6); expect(said(g).some((t) => /soured from the inside/.test(t))).toBe(true);
  });

  it('organ meat is rich, goes off fastest of all, and is risky raw', () => {
    const g = campOn(40, 12); g.s.inv = { organ: 2000, meat_raw: 2000, stick: 5 }; g.s.survivor.vitC = 20; g.s.survivor.stomach = 500;
    const fry = job(g, 'fry')!; fry.run(); expect(g.s.survivor.vitC).toBeGreaterThan(35); expect(g.count('organ')).toBeLessThan(1000); expect(g.s.survivor.illnessMin).toBe(0);
    const h = campOn(12, 23, { bare: true, kit: ['pot', 'line'] }); Object.defineProperty(h, 'climate', { get: () => ({ weather: 'overcast', high: 45, low: 34 }), configurable: true }); h.s.inv.organ = 1000; h.s.inv.meat_raw = 1000; h.s.minute = 12 * 1440 - 5; h.advance(10, 1);
    expect(h.count('organ')).toBeLessThan(h.count('meat_raw')); expect(h.count('organ')).toBeLessThanOrEqual(500); expect(perishableKcal({ organ: 100 })).toBe(100);
  });

  it('the guts bring the scavengers: beside them a kill goes faster, dragged clear it goes slower', () => {
    const g = kill(40); job(g, 'dress')!.run(); const c = g.s.carcass!; expect(byGuts(g)).toBe(true); const worst = nightTake(g, c);
    const drag = job(g, 'drag')!; expect(drag.activity).toBeGreaterThan(3); drag.run(); expect(byGuts(g)).toBe(false); expect(nightTake(g, c)).toBeLessThan(1); expect(worst).toBeGreaterThan(1);
    at(g, c.x, c.y); expect(job(g, 'drag')).toBeUndefined(); expect(job(g, 'haul')).toBeDefined(); expect(g.tileAt(c.x, c.y)).not.toBe(Tile.Water);
  });

  it('the guts smell to a bear, and are cleaned up in a few days', () => {
    const g = kill(12); job(g, 'dress')!.run(); g.s.inv = {}; const c = g.s.carcass; g.s.carcass = null; expect(bearSmell(g)).toBeGreaterThan(1000); g.s.guts = null; expect(bearSmell(g)).toBe(0);
    g.s.carcass = c; g.s.guts = { x: g.tx, y: g.ty, day: 12 }; when(g, 12, 23.9); g.advance(20, 1); expect(g.s.guts).not.toBeNull(); g.s.guts = { x: g.tx, y: g.ty, day: 10 }; when(g, 13, 23.9); g.advance(20, 1); expect(g.s.guts).toBeNull();
  });

  it('wolves that have left their sign can be on the kill when you come back; without sign they never are', () => {
    const trips = (sign: boolean) => {
      const g = kill(45, 'moose'); job(g, 'dress')!.run(); let turned = 0; const c = g.s.carcass!;
      for (let i = 0; i < 80; i++) { c.kcal = 40000; g.s.raider = sign ? { kind: 'wolves', target: 'carcass', x: c.x, y: c.y, foundDay: 40, raids: 0 } : null; when(g, 45, 11); job(g, 'haul')!.run(); if (c.kcal === 40000) turned++; }
      return { turned, over: !!g.s.exit };
    };
    const w = trips(true); expect(w.turned).toBeGreaterThan(8); expect(w.turned).toBeLessThan(50); expect(w.over).toBe(false); expect(trips(false).turned).toBe(0);
  });

  it('a kill from before this was here is one already dressed', () => {
    const g = campOn(45, 11), w = ground(g, Tile.Forest); at(g, w.x, w.y); g.s.carcass = { x: w.x, y: w.y, kcal: 20000, kind: 'deer' }; expect(job(g, 'haul')).toBeDefined(); expect(job(g, 'dress')).toBeUndefined(); expect(job(g, 'skin')).toBeUndefined(); expect(nightTake(g, g.s.carcass)).toBe(1); expect(attractors(g, true)).toHaveLength(1);
  });
});
