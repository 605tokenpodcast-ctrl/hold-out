/** #296: skinning, scraping, smoking; what neglect does; and what a cured hide is good for. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { Tile } from '../src/sim/world';
import { at, campOn, ground, job, put, said, when } from './winter-camp';
import { takeBig } from '../src/sim/wildlife';
import { reek, shod } from '../src/sim/hides';
import { wadeDepth } from '../src/game/far-look';
import type { Game } from '../src/sim/game';

const craft = (g: Game, id: string) => g.craftOptions().find((a) => a.id === id);
const mild = (g: Game, high: number) => Object.defineProperty(g, 'climate', { get: () => ({ weather: 'overcast', high, low: high - 12 }), configurable: true });
const nights = (g: Game, n: number) => { for (let i = 0; i < n; i++) { g.s.minute = g.day * 1440 - 5; Object.assign(g.s.survivor, { stomach: 3000, core: 98.6, hydration: 90 }); g.advance(10, 1); } };

describe('#296 hides', () => {
  it('a dressed kill can be skinned, at a price in time and edge', () => {
    const g = campOn(40, 10), w = ground(g, Tile.Forest); at(g, w.x, w.y); takeBig(g, 'moose'); expect(job(g, 'skin')).toBeUndefined(); job(g, 'dress')!.run(); when(g, 40, 14);
    const e = g.s.gear.edge, a = job(g, 'skin')!; expect(a.minutes).toBeGreaterThanOrEqual(80); a.run(); expect(g.count('hide_raw')).toBe(B.HIDE.moose); expect(g.s.gear.edge).toBeLessThan(e); expect(job(g, 'skin')).toBeUndefined();
  });

  it('a hare or a beaver can be skinned while it is fresh', () => {
    const g = campOn(35, 10); expect(craft(g, 'skin-small')).toBeUndefined(); g.s.unskinned = { what: 'beaver', day: 35 }; craft(g, 'skin-small')!.run(); expect(g.count('pelt_raw')).toBe(B.PELT.beaver); expect(craft(g, 'skin-small')).toBeUndefined();
    g.s.unskinned = { what: 'hare', day: 35 }; nights(g, 3); expect(craft(g, 'skin-small')).toBeUndefined();
  });

  it('raw hides stink, then rot, in mild air; in hard frost they keep', () => {
    const g = campOn(14, 10); mild(g, 45); g.s.unskinned = { what: 'beaver', day: 14 }; craft(g, 'skin-small')!.run(); expect(reek(g)).toBe(2 * B.RAW_HIDE_SMELL); nights(g, B.RAW_HIDE_WARN); expect(said(g).some((t) => /begun to stink/.test(t))).toBe(true); expect(g.count('pelt_raw')).toBe(2);
    nights(g, B.RAW_HIDE_ROT - B.RAW_HIDE_WARN); expect(g.count('pelt_raw')).toBe(0); expect(said(g).some((t) => /gone slimy/.test(t))).toBe(true);
    const c = campOn(40, 10); mild(c, 10); c.s.inv.hide_raw = 2; nights(c, 5); expect(c.count('hide_raw')).toBe(2);
  });

  it('scraped, laced and smoked over several days, it comes out leather', () => {
    const g = campOn(40, 10); Object.assign(g.s.inv, { hide_raw: 2, stick: 10, cordage: 3 }); craft(g, 'flesh')!.run(); expect(g.s.frame).toMatchObject({ hide: 2, pelt: 0, done: 0 }); expect(g.count('hide_raw')).toBe(0); expect(g.count('stick')).toBe(6);
    for (let i = 0; i < B.CURE_DAYS; i++) { when(g, 41 + i, 10); g.s.structures[1].fuel = 500; const a = craft(g, 'cure')!; expect(a.disabled).toBeUndefined(); a.run(); if (i < B.CURE_DAYS - 1) expect(craft(g, 'cure')!.disabled).toMatch(/night to dry/); }
    expect(g.count('hide')).toBe(2); expect(g.s.frame).toBeNull();
  });

  it('left alone on the frame it goes stiff and wants doing again, and left again it is lost', () => {
    const g = campOn(40, 10); Object.assign(g.s.inv, { pelt_raw: 1, stick: 4, cordage: 1 }); craft(g, 'flesh')!.run(); craft(g, 'cure')!.run(); expect(g.s.frame!.done).toBe(1); nights(g, B.CURE_STIFF); expect(g.s.frame!.done).toBe(0); expect(said(g).some((t) => /stiff as a board/.test(t))).toBe(true);
    nights(g, B.CURE_STIFF); expect(g.s.frame).toBeNull();
  });

  it('needs a blade or a stone, a camp to do it at, and wood for the frame', () => {
    const g = campOn(40, 10, { kit: ['pot', 'line'] }); g.s.inv = { hide_raw: 1 }; expect(craft(g, 'flesh')!.disabled).toMatch(/blade/); g.s.inv.stone = 1; expect(craft(g, 'flesh')!.disabled).toMatch(/4 sticks/);
    const w = ground(g, Tile.Forest); at(g, w.x, w.y); expect(craft(g, 'flesh')!.disabled).toMatch(/camp/);
  });

  it('rawhide holds where cord gives', () => {
    const g = campOn(40, 10); g.s.inv = { hide: 1, stick: 20, rawhide: 0 }; craft(g, 'rawhide')!.run(); expect(g.count('rawhide')).toBe(B.RAWHIDE); expect(craft(g, 'snowshoes')!.disabled).toBeUndefined(); craft(g, 'snowshoes')!.run(); expect(g.s.gear.shoelace).toBe(1); expect(g.count('rawhide')).toBe(B.RAWHIDE - 2);
    const tiles = (lace: number) => { const h = campOn(60, 10), w = ground(h, Tile.Forest); h.s.inv.snowshoes = 1; h.s.gear.shoelace = lace; let n = 0; for (; n < 6000 && shod(h); n++) { at(h, w.x + (n % 2), w.y); h.s.trail = {}; h.s.survivor.sprainMin = 0; h.enterTile(w.x + (n % 2), w.y); } return { h, n }; };
    expect(tiles(1).n).toBe(6000); const { h, n } = tiles(0); expect(n).toBeLessThan(6000); expect(h.count('snowshoes')).toBe(1); expect(wadeDepth(h)).toBe(1); h.s.inv.cordage = 1; craft(h, 'relace')!.run(); expect(shod(h)).toBe(true); expect(craft(h, 'relace')).toBeUndefined();
  });

  it('a sleeping robe warms you asleep, and a curtain over the door warms the room', () => {
    const g = campOn(45, 22), bare = g.feelsLike(true).temp; Object.assign(g.s.inv, { pelt: 3, hide: 2, cordage: 2 }); craft(g, 'robe')!.run(); when(g, 45, 22); expect(g.feelsLike(true).temp - bare).toBeGreaterThan(3); expect(g.count('pelt') + g.count('hide')).toBe(0); expect(craft(g, 'robe')).toBeUndefined();
    const d = campOn(45, 12, { bare: true }), st = put(d, 'debris', d.tx, d.ty), was = d.feelsLike().temp; d.s.inv = { hide: 2, cordage: 1 }; job(d, 'curtain')!.run(); when(d, 45, 12); expect(st.curtain).toBe(true); expect(d.feelsLike().temp - was).toBeCloseTo(B.CURTAIN_WARMTH, 0); expect(job(d, 'curtain')).toBeUndefined();
  });
});
