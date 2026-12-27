import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { verifySave } from '../src/sim/replay';
import { bearSmell, PERISHABLE } from '../src/sim/wildlife';
import { RESOURCES } from '../src/sim/data';
import * as COUNTRY from '../src/sim/country';
import * as B from '../src/sim/balance';
import { job, at } from './winter-camp';

/** #267: salted fish and salted meat are two foods, each as lean or as fat as what went into the salt. */
const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'salt'];
const game = (inv: Record<string, number> = {}, seed = 'cure') => { const g = new Game(newGame(seed, 0, KIT)); Object.assign(g.s.inv, inv); return g; };
const cures = (g: Game) => g.craftOptions().filter((a) => a.id.startsWith('salt'));
const kcal = (g: Game) => ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'fish_salted', 'meat_salted'].reduce((a, k) => a + g.count(k), 0);

describe('#267 salted fish and salted meat', () => {
  it('fish goes into the salt on its own and comes out as fish, with the fat it had', () => {
    const g = game({ fish_raw: 1200, fish_cooked: 300 }), before = kcal(g), gathered = g.s.stats.kcalGathered, salt = g.s.gear.salt, c = cures(g);
    expect(c.map((a) => a.label)).toEqual([`Salt-cure fish (1,500 cal; ${salt} batches of salt left)`]);
    c[0].run();
    expect(g.count('fish_salted')).toBe(1500); expect(g.count('meat_salted')).toBe(0); expect(kcal(g)).toBe(before); expect(g.s.gear.salt).toBe(salt - 1); expect(g.s.stats.kcalGathered).toBe(gathered);
    expect(B.FAT_SHARE.fish_salted).toBe(B.FAT_SHARE.fish_raw); expect(B.FAT_SHARE.fish_salted).toBeGreaterThan(B.LEAN_SHARE);
  });

  it('meat comes out as meat, and salt puts no fat into it', () => {
    const g = game({ meat_raw: 900, meat_cooked: 200 }), c = cures(g);
    expect(c.map((a) => a.id)).toEqual(['salt']); c[0].run();
    expect(g.count('meat_salted')).toBe(1100); expect(g.count('fish_salted')).toBe(0);
    expect(B.FAT_SHARE.meat_salted).toBe(B.FAT_SHARE.meat_raw); expect(B.FAT_SHARE.meat_salted).toBeLessThan(B.LEAN_SHARE);
  });

  it('with both to hand they are two jobs, and neither touches the other', () => {
    const g = game({ fish_raw: 700, meat_raw: 5000 });
    expect(cures(g).map((a) => a.disabled)).toEqual([undefined, undefined]);
    cures(g).find((a) => /meat/.test(a.label))!.run();
    expect(g.s.inv).toMatchObject({ fish_raw: 700, meat_raw: 5000 - B.SALT_BATCH, meat_salted: B.SALT_BATCH });
    cures(g).find((a) => /fish/.test(a.label))!.run();
    expect(g.s.inv).toMatchObject({ fish_salted: 700, meat_salted: B.SALT_BATCH }); expect(g.count('fish_raw')).toBe(0);
  });

  it('with nothing fresh, or no salt, there is one row that says why', () => {
    expect(cures(game()).map((a) => a.disabled)).toEqual(['Nothing fresh to cure']);
    const g = game({ fish_raw: 800, meat_raw: 800 }); g.s.gear.salt = 0;
    expect(cures(g).map((a) => a.disabled)).toEqual(['Out of salt']);
  });

  it('a day on salted meat is a lean one, and a day on salted fish is not', () => {
    const lean = (res: string) => {
      const g = game({ [res]: 1600 }); g.s.survivor.stomach = 0;
      g.eat(res); g.s.survivor.stomach = 0; g.eat(res);
      return (g.s.dayFlags.fatKcal ?? 0) / g.s.dayFlags.kcalEaten < B.LEAN_SHARE;
    };
    expect(lean('meat_salted')).toBe(true); expect(lean('fish_salted')).toBe(false);
  });

  it('you get sick of salted fish as fish, and of salted meat as meat', () => {
    expect(COUNTRY.family('fish_salted')).toBe('fish'); expect(COUNTRY.family('meat_salted')).toBe('meat');
  });

  it('otherwise it is as it was: it keeps, it is safe cold, and nothing smells it', () => {
    const g = game({ fish_salted: 2000, meat_salted: 2000 });
    expect(bearSmell(g)).toBe(0);
    for (const k of ['fish_salted', 'meat_salted']) {
      expect(PERISHABLE).not.toContain(k); expect(RESOURCES[k].food).toEqual({});
      expect(RESOURCES[k].name).toMatch(/^Salt-cured (fish|meat)$/);
    }
    g.sleepAction(24 * 60).run(); // no fresh food goes off in the night either
    expect(g.s.inv).toMatchObject({ fish_salted: 2000, meat_salted: 2000 });
  });

  it('a camp saved with the old mixed stack still has all of it, and all its fat', () => {
    const g = game(), raw = JSON.parse(JSON.stringify(g.s)); raw.inv.salted = 1501;
    const s = new Game(raw).s;
    expect(s.inv.salted ?? 0).toBe(0); expect(s.inv.fish_salted + s.inv.meat_salted).toBe(1501);
    const fat = s.inv.fish_salted * B.FAT_SHARE.fish_salted + s.inv.meat_salted * B.FAT_SHARE.meat_salted;
    expect(Math.abs(fat - 1501 * 0.08)).toBeLessThan(0.2);
    const again = new Game(JSON.parse(JSON.stringify(s))).s; // and no more of it the next time
    expect(again.inv.fish_salted + again.inv.meat_salted).toBe(1501);
  });

  it('a run that cured both replays to the same end', () => {
    const g = new Game(newGame('cure-replay', 0, KIT));
    // Fish until there is something to cure, by the lake the plane left you on.
    for (let y = g.ty - 6; y <= g.ty + 6; y++) for (let x = g.tx - 6; x <= g.tx + 6; x++) if (g.canWalk(x, y) && !job(g, 'fish')) at(g, x, y);
    for (let i = 0; i < 12 && g.count('fish_raw') < 200; i++) job(g, 'fish')!.run();
    expect(g.count('fish_raw')).toBeGreaterThanOrEqual(200);
    cures(g).find((a) => !a.disabled)!.run();
    expect(g.count('fish_salted')).toBeGreaterThan(0);
    expect(g.s.inputs!.some((e) => e[0] === 'a' && String(e[1]).startsWith('salt'))).toBe(true);
    expect(verifySave(g.s)).toMatchObject({ ok: true });
  });
});
