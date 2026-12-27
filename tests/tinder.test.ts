/** #297: a ferro rod wears away, and after it there is the bow drill. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { campOn, job, said } from './winter-camp';
import { lighter, strike } from '../src/sim/tinder';
import type { Game } from '../src/sim/game';

const camp = (kit?: string[], day = 5) => { const g = campOn(day, 12, kit ? { kit } : {}); Object.assign(g.s.inv, { stick: 40, bark: 40, cordage: 10 }); return g; };
const BARE = ['pot', 'pan', 'line', 'snare', 'tarp', 'paracord', 'bag', 'pad', 'blanket', 'cards'];
const craft = (g: Game, id: string) => g.craftOptions().find((a) => a.id === id);

describe('#297 lighting fires', () => {
  it('every strike wears the rod, and one that fails wears it more', () => {
    const g = camp(); strike(g); expect(g.s.gear.rod).toBeCloseTo(100 - B.ROD_STRIKE, 5);
    const h = campOn(5, 12, { bare: true }); h.s.survivor.wetness = 90; let tries = 0;
    while (strike(h) && tries++ < 60) h.s.gear.rod = 100;
    expect(h.s.gear.rod).toBeCloseTo(100 - B.ROD_FAIL, 5);
  });

  it('says when it has worn thin, and when it is gone', () => {
    const g = camp(); g.s.gear.rod = B.ROD_THIN + 0.5; const n = said(g).length; strike(g);
    expect(said(g, n).some((t) => /pencil lead/.test(t))).toBe(true);
    for (let i = 0; i < 80 && g.s.gear.rod > 0; i++) strike(g);
    expect(g.s.gear.rod).toBe(0); expect(lighter(g)).toBeNull(); expect(strike(g)).toBe(false);
  });

  it('matches save it, and a spare rod is another', () => {
    const g = camp(['matches', ...BARE.slice(1)]); strike(g); expect(g.s.gear.rod).toBe(100); expect(g.s.gear.matches).toBe(29);
    const h = camp(['ferro2', ...BARE.slice(1)]); h.s.gear.rod = 0; expect(lighter(h)).toBe('ferro rod'); strike(h); expect(h.s.gear.rod2).toBeLessThan(100);
  });

  it('with the rod gone you can always carve a bow drill, blade or no blade', () => {
    const g = camp(BARE); expect(craft(g, 'bowdrill')).toBeUndefined();
    g.s.gear.rod = 0; expect(craft(g, 'bowdrill')!.disabled).toMatch(/stone/);
    g.s.inv.stone = 1; const slow = craft(g, 'bowdrill')!; expect(slow.disabled).toBeUndefined(); slow.run(); expect(g.count('bowdrill')).toBe(1); expect(lighter(g)).toBe('bow drill');
    const h = camp(); h.s.gear.rod = 0; expect(craft(h, 'bowdrill')!.minutes).toBeLessThan(slow.minutes);
  });

  it('the drill is long hard work and often fails, worse in the wet, but never always', () => {
    const odds = (wet: number, w: string, open = false) => {
      let hit = 0;
      for (let i = 0; i < 400; i++) {
        const g = odd; g.s.gear.rod = 0; g.s.inv.bowdrill = 1; g.s.survivor.wetness = wet; if (open) g.s.structures = [];
        Object.defineProperty(g, 'climate', { get: () => ({ weather: w, high: 30, low: 20 }), configurable: true });
        if (strike(g)) hit++;
      }
      return hit / 400;
    };
    const odd = camp();
    const dry = odds(0, 'clear'), damp = odds(80, 'clear'), storm = odds(80, 'blizzard', true);
    expect(dry).toBeGreaterThan(0.55); expect(dry).toBeLessThan(0.75); expect(damp).toBeLessThan(dry); expect(storm).toBeLessThan(damp); expect(storm).toBeGreaterThan(0.04);
  });

  it('relights the hearth with whatever you have left', () => {
    const g = camp(); const f = g.s.structures[1]; f.fuel = 0; f.coals = 0;
    expect(job(g, 'relight')!.label).toMatch(/ferro rod/);
    g.s.gear.rod = 0; expect(job(g, 'relight')!.disabled).toMatch(/light/);
    g.s.inv.bowdrill = 1; const a = job(g, 'relight')!; expect(a.label).toMatch(/bow drill/); expect(a.minutes).toBeGreaterThanOrEqual(B.DRILL_MIN);
    const sticks = g.count('stick'); for (let i = 0; i < 30 && f.fuel <= 0; i++) { g.s.inv.bowdrill = 1; g.s.survivor.wetness = 0; job(g, 'relight')!.run(); }
    expect(f.fuel).toBeGreaterThan(0); expect(g.count('stick')).toBe(sticks - 2); // a try that fails burns nothing
  });

  it('and lays a first fire with it too', () => {
    const g = camp(); g.s.structures = []; g.s.gear.rod = 0;
    expect(g.buildOptions().find((a) => a.id === 'build-campfire')!.disabled).toMatch(/light/);
    g.s.inv.bowdrill = 1; const a = g.buildOptions().find((o) => o.id === 'build-campfire')!; expect(a.disabled).toBeUndefined(); expect(a.minutes).toBeGreaterThanOrEqual(B.DRILL_MIN);
    a.run(); for (let i = 0; i < 40 && !g.s.structures[0].built; i++) { g.s.inv.bowdrill = 1; g.s.survivor.wetness = 0; job(g, 'work')!.run(); }
    expect(g.s.structures[0].built).toBe(true);
  });
});
