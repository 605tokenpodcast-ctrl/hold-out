import { describe, it, expect } from 'vitest';
import type { Game } from '../src/sim/game';
import { STOMACH_MAX } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { KIT as ITEMS } from '../src/sim/data';
import { snowCover } from '../src/sim/climate';
import { menuRows } from '../src/ui/menu';
import { takeBig } from '../src/sim/wildlife';
import * as COUNTRY from '../src/sim/country';
import * as B from '../src/sim/balance';
import { at, campOn, job, put, said } from './winter-camp';

/** #272: one more honest use each for the shovel, the multi-tool, the sharpening stone and the flour, found by trying. */
const BASE = ['axe', 'saw', 'pot', 'line', 'snare', 'tarp', 'paracord', 'bag'];
const withKit = (...more: string[]) => [...BASE, ...more];
function lake(g: Game) {
  const d = g.world.drops[g.s.slot]; let best = { x: 0, y: 0 }, far = Infinity;
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) { const q = Math.hypot(x - d.x, y - d.y); if (q < far && g.tileAt(x, y) === Tile.Deep) { best = { x, y }; far = q; } }
  return best;
}

describe('#272 the shovel on the ice', () => {
  const chop = (day: number, kit: string[]) => { const g = campOn(day, 10, { kit }), p = lake(g); at(g, p.x, p.y); return { g, a: job(g, 'icehole')! }; };
  it('clears the snow before you chop, so a hole takes less time and less out of you', () => {
    const { g, a } = chop(45, withKit('shovel')), { a: bare } = chop(45, withKit()); expect(snowCover(g.season)).toBeGreaterThan(0.4);
    expect(a.minutes).toBeLessThan(bare.minutes); expect(a.minutes).toBeGreaterThan(bare.minutes * 0.6); expect(a.activity).toBeLessThan(bare.activity); expect(a.label).toBe(bare.label);
    const n = g.s.log.length; a.run(); expect(said(g, n).join(' ')).toMatch(/shovel/); expect(g.iceHoleNear()).toBe(true);
  });
  it('makes no odds on ice with no snow on it to speak of', () => {
    const day = [...Array(20).keys()].map((i) => 24 + i).find((d) => { const g = campOn(d, 10, { kit: withKit() }); return g.lakeFrozen() && snowCover(g.season) <= 0.4; });
    if (day) expect(chop(day, withKit('shovel')).a.minutes).toBe(chop(day, withKit()).a.minutes);
    expect(campOn(5, 10, { kit: withKit('shovel') }).chopping(60)).toEqual([60, 3]);
  });
});

describe('#272 the multi-tool and a wrecked snare', () => {
  const wreck = (kit: string[], more = {}) => { const g = campOn(30, 12, { kit }); const st = put(g, 'snare', g.tx, g.ty, { result: 'lost', ...more }); g.s.gear.snarewire = 2; return { g, st }; };
  it('its pliers get the wire back, when there is twisted wire left', () => {
    const { g } = wreck(withKit('multitool'), { bent: true }), n = g.s.log.length, a = job(g, 'clear')!; a.run();
    expect(g.s.gear.snarewire).toBe(3); expect(g.s.structures.some((s) => s.type === 'snare')).toBe(false); expect(said(g, n).join(' ')).toMatch(/pliers/);
  });
  it('without it the wire is done for, and a snare that went wire and all gives nothing back to anyone', () => {
    for (const [kit, more] of [[withKit('knife'), { bent: true }], [withKit('multitool'), {}], [withKit('multitool'), { bent: true, cord: true }]] as const) {
      const { g } = wreck([...kit], more); job(g, 'clear')!.run(); expect(g.s.gear.snarewire, JSON.stringify(more)).toBe(2); expect(g.s.structures.some((s) => s.type === 'snare')).toBe(false);
    }
  });
  it('the row reads the same either way: nothing tells you beforehand', () => {
    const a = job(wreck(withKit('multitool'), { bent: true }).g, 'clear')!, b = job(wreck(withKit('knife'), { bent: true }).g, 'clear')!; expect(a.label).toBe(b.label);
  });
  it('some of the snares that are pulled loose leave their wire behind, and some of those a big raider tears up', () => {
    let bent = 0, gone = 0;
    const g = campOn(20, 12, { kit: withKit('knife'), seed: 'wire' });
    for (let i = 0; i < 600 && bent + gone < 24; i++) { // (each check has dice of its own)
      g.s.minute = campOn(20, 12, { seed: 'wire' }).s.minute; g.s.structures = g.s.structures.filter((x) => x.type !== 'snare');
      const st = put(g, 'snare', g.tx, g.ty, { lastCheck: g.s.minute - 900 }), n = g.s.log.length; job(g, 'check')!.run();
      if (st.result !== 'lost') continue;
      const l = said(g, n).join(' '); if (st.bent) { bent++; expect(l).toMatch(/snarl|twisted/); } else { gone++; expect(l).toMatch(/wire and all/); }
    }
    expect(bent).toBeGreaterThan(5); expect(gone).toBeGreaterThan(5);
  });
});

describe('#272 the sharpening stone and the knife', () => {
  it('a knife kept keen wastes a little less than one that isn\'t; the stone does nothing for no knife', () => {
    const yields = (...k: string[]) => campOn(20, 12, { kit: withKit(...k) }).dressed(10_000);
    expect(yields('knife', 'stone')).toBeGreaterThan(yields('knife')); expect(yields('knife', 'stone')).toBeLessThan(yields('knife') * 1.05); expect(yields('stone')).toBe(yields());
  });
  it('and you notice it once, the first time there is something worth dressing', () => {
    const dress = (g: Game) => { const n = g.s.log.length; for (let i = 0; i < 2; i++) { takeBig(g, 'deer'); job(g, 'dress')!.run(); } return said(g, n).filter((t) => /keen/.test(t)).length; };
    expect(dress(campOn(20, 12, { kit: withKit('knife', 'stone') }))).toBe(1); expect(dress(campOn(20, 12, { kit: withKit('knife') }))).toBe(0);
  });
});

describe('#272 flour in a fish broth', () => {
  const cook = (inv: Record<string, number> = {}, kit = withKit('flour')) => { const g = campOn(20, 18, { kit }); Object.assign(g.s.inv, { fish_raw: 900, flour: 3000, water: 3, ...inv }); g.s.survivor.stomach = 200; return g; };
  it('is a hot meal at the fire, eaten there: the fish and the flour you put in, and the water', () => {
    const g = cook(), a = job(g, 'broth')!; expect(a.disabled).toBeUndefined(); g.s.survivor.hydration = 40;
    const eaten = g.s.stats.kcalEaten, morale = g.s.survivor.morale; a.run();
    const fish = 900 - g.count('fish_raw'), flour = 3000 - g.count('flour'); expect(fish).toBeGreaterThan(200); expect(flour).toBeGreaterThan(50); expect(flour).toBeLessThan(250); expect(g.count('water')).toBe(2);
    expect(g.s.stats.kcalEaten - eaten, 'no more in it than a stew and a bannock of the same').toBeLessThanOrEqual(Math.round(fish * 1.1) + flour); expect(g.s.stats.kcalEaten - eaten).toBeGreaterThan(fish);
    expect(g.s.survivor.hydration).toBeGreaterThan(60); expect(g.s.survivor.morale).toBeGreaterThan(morale + 1); expect(g.s.dayFlags.used).toContain('hot-meal'); expect(said(g).at(-1)).toMatch(/broth/);
    expect(g.s.survivor.stomach).toBeGreaterThan(600); expect((g.s.dayFlags.fatKcal ?? 0) / g.s.dayFlags.kcalEaten).toBeGreaterThan(B.LEAN_SHARE);
  });
  it('lifts you once a day, not by the potful', () => {
    const g = cook({ fish_raw: 5000 }), lift = () => { const m = g.s.survivor.morale; g.s.survivor.stomach = 200; job(g, 'broth')!.run(); return g.s.survivor.morale - m; };
    const first = lift(), second = lift(); expect(first).toBeGreaterThan(3); expect(second).toBeLessThan(1);
  });
  it('is something different when you are sick of fish, and of bannock', () => {
    expect(COUNTRY.family('broth')).toBe('soup'); const g = cook(); g.s.boredOf = 'fish'; job(g, 'broth')!.run(); expect(said(g).some((t) => /Something different/.test(t))).toBe(true); expect(g.s.dayFlags.fam?.soup).toBeGreaterThan(0);
  });
  it('needs a pot, flour, fish and clean water, and room for it', () => {
    expect(job(cook({}, ['axe', 'saw', 'pan', 'line', 'snare', 'tarp', 'paracord', 'bag', 'flour']), 'broth')).toBeUndefined(); expect(job(cook({ flour: 0 }), 'broth')).toBeUndefined(); expect(job(cook({ fish_raw: 0 }), 'broth')).toBeUndefined();
    expect(job(cook({ water: 0 }), 'broth')!.disabled).toMatch(/water/); const g = cook(); g.s.survivor.stomach = STOMACH_MAX - 100; expect(job(g, 'broth')!.disabled).toMatch(/full/);
  });
  it('uses raw fish or cooked, and says so if it was gone by the time the water boiled', () => {
    const g = cook({ fish_raw: 0, fish_cooked: 700 }); job(g, 'broth')!.run(); expect(g.count('fish_cooked')).toBeLessThan(700);
    const h = cook(), step = h.step.bind(h); h.step = (a, s) => { step(a, s); h.s.inv.fish_raw = 0; }; const eaten = h.s.stats.kcalEaten; job(h, 'broth')!.run(); expect(h.s.stats.kcalEaten).toBe(eaten); expect(h.count('flour')).toBe(3000); expect(said(h).at(-1)).toMatch(/nothing left|no fish left/i);
  });
  it('sits with the fire\'s other jobs, and baking is still the first thing flour is for', () => {
    const g = cook(), ids = g.actionsHere().map((a) => a.id); expect(ids.indexOf('bannock')).toBeLessThan(ids.indexOf('broth'));
    expect(menuRows(g, g.actionsHere()).find((r) => r.action?.id === 'broth')!.group).toBe('fire');
  });
});

it('the kit screen says no more than it did: these are yours to find', () => {
  const text = (id: string) => { const k = ITEMS.find((x) => x.id === id)!; return `${k.pro} ${k.con}`; };
  expect(text('shovel')).not.toMatch(/ice/i); expect(text('multitool')).not.toMatch(/wire|pliers/i); expect(text('stone')).not.toMatch(/knife/i); expect(text('flour')).not.toMatch(/broth/i);
});
