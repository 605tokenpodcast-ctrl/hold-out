import { describe, it, expect } from 'vitest';
import { Game, newGame, type Action } from '../src/sim/game';
import type { Structure } from '../src/sim/state';
import { dayClimate } from '../src/sim/climate';

const KIT = ['axe', 'knife', 'pot', 'net', 'tarp', 'salt', 'paracord', 'line', 'bag', 'trailmix'];
const put = (g: Game, type: Structure['type'], x = g.tx, y = g.ty, more: Partial<Structure> = {}): Structure => {
  const st: Structure = { id: g.s.nextStructId++, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more };
  g.s.structures.push(st);
  return st;
};
const job = (g: Game, id: string): Action => {
  const a = [...g.actionsHere(), ...g.craftOptions()].find((o) => o.id === id && !o.disabled);
  if (!a) throw new Error(`no ${id} here`);
  return a;
};
/** Day 10, `mins` before midnight, with a storm coming that spares nothing it can touch. */
const stormAt = (mins: number, seed = 'midjob') => {
  const g = new Game(newGame(seed, 0, KIT)), newDay = g.newDay.bind(g);
  g.s.minute = 10 * 1440 - mins; g.s.lastDay = 10;
  g.newDay = (day) => { newDay(day); g.storm(1e9); };
  return g;
};
/** `mins` before 2 AM, with something that night taking all but a crumb of `res`. */
const raidAt = (mins: number, res: string[]) => {
  const g = new Game(newGame('midjob2', 0, KIT));
  g.s.minute = 9 * 1440 + 120 - mins; g.s.lastDay = 10;
  g.nightEvents = () => { for (const k of res) g.s.inv[k] = Math.floor((g.s.inv[k] ?? 0) * 0.1); };
  return g;
};

/**
 * Time passes before a job's effect, and midnight or 2 AM can fall inside it: food goes off, mice and bears take
 * some, a storm brings down what you were working on. As with the snares (#126), the job looks again at what's left.
 */
describe('a job that midnight or the night raid falls in the middle of', () => {
  it('a meal is what is left of it, never more', () => {
    const g = raidAt(5, ['fish_raw']);
    g.s.inv.fish_raw = 900; g.s.survivor.stomach = 0;
    g.eat('fish_raw');
    expect(g.s.inv.fish_raw).toBe(0);
    expect(g.s.stats.kcalEaten).toBe(90);
    // Nothing left at all: no meal, and no hot-meal lift or sick stomach from thin air.
    const h = raidAt(5, ['fish_raw']);
    h.s.inv.fish_raw = 5; h.s.survivor.stomach = 0;
    h.eat('fish_raw');
    expect(h.s.inv.fish_raw).toBe(0);
    expect(h.s.stats.kcalEaten).toBe(0);
    expect(h.s.log.at(-1)!.text).toMatch(/left to eat|almost out of energy/);
  });

  it('pemmican and the fat lamp need the tallow still to be there', () => {
    const g = raidAt(30, ['tallow', 'meat_dried']);
    Object.assign(g.s.inv, { tallow: 1000, meat_dried: 1000 });
    job(g, 'pound').run();
    expect(g.s.inv).toMatchObject({ tallow: 100, meat_dried: 100 });
    expect(g.count('pemmican')).toBe(0);
    const h = raidAt(1, ['tallow']);
    put(h, 'debris'); Object.assign(h.s.inv, { tallow: 130, lamp: 1 });
    job(h, 'lamp').run();
    expect(h.s.inv.tallow).toBe(13);
    expect(h.s.lampUntil ?? 0).toBe(0);
  });

  it('nothing left to cure, cook or smoke costs no salt and is no meal', () => {
    for (const id of ['salt-fish', 'cook', 'smoke']) {
      const g = raidAt(5, ['fish_raw']);
      put(g, 'campfire', g.tx, g.ty, { fuel: 900 }); put(g, 'rack', g.tx + 1, g.ty);
      g.s.inv.fish_raw = 100;
      const night = g.nightEvents;
      g.nightEvents = () => { night(); g.s.inv.fish_raw = 0; };
      const salt = g.s.gear.salt;
      job(g, id).run();
      expect(g.s.gear.salt, id).toBe(salt);
      expect(g.s.log.at(-1)!.text, id).toMatch(/nothing left/);
      expect(Object.values(g.s.inv).every((n) => n >= 0), id).toBe(true);
    }
  });

  it('a net the storm took is gone: not checked, not mended, not coiled up and carried home', () => {
    for (const id of ['check', 'mend', 'netup']) {
      const g = stormAt(10, 'stormnet'), w = g.waterNear()!; // a drop point on the shore
      put(g, 'gillnet', w.x, w.y, { foul: 2 }); g.s.gear.nets = 0; g.s.inv.cordage = 3;
      job(g, id).run();
      expect(g.s.structures.some((s) => s.type === 'gillnet'), id).toBe(false);
      expect(g.s.gear.nets, id).toBe(0);
      expect(g.s.inv.cordage, id).toBe(3);
      expect(g.s.stats.fishCaught, id).toBe(0);
    }
  });

  it('a shelter the storm brought down is not lashed, tarped or snug', () => {
    for (const [id, type, more] of [['lash', 'debris', {}], ['tarproof', 'debris', {}], ['upkeep', 'aframe', { wear: 95 }]] as [string, Structure['type'], Partial<Structure>][]) {
      const g = stormAt(5), st = put(g, type, g.tx, g.ty, more);
      Object.assign(g.s.inv, { cordage: 3, moss: 5 });
      job(g, id).run();
      expect(st.built, id).toBe(false);
      expect(!!st.lashed || !!st.tarped, id).toBe(false);
      expect(g.s.inv, id).toMatchObject({ cordage: 3, moss: 5 });
      expect(g.s.log.at(-1)!.text, id).toMatch(/came down before you were done/);
    }
  });

  it('a snag the storm dropped first gives its wood once', () => {
    for (let n = 0; n < 60; n++) {
      const g = stormAt(10, 'snag' + n), snag = g.world.objects.find((o) => o.type === 'snag' && g.canWalk(o.x + 1, o.y));
      if (!snag) continue;
      g.s.x = snag.x + 1.5; g.s.y = snag.y + 0.5;
      put(g, 'aframe', snag.x, snag.y + 1);
      const chance = g.rng.chance.bind(g.rng);
      g.rng.chance = (p) => p > 0 && (p >= 0.02 || chance(p)); // the storm's dice all fall badly
      const a = [...g.actionsHere()].find((o) => o.id === 'snag');
      if (!a || a.disabled) continue;
      a.run();
      if (g.s.log.some((l) => /brought the dead snag down/.test(l.text))) { expect(g.s.inv.log).toBe(2); expect(g.s.stats.treesFelled).toBe(0); return; }
    }
    throw new Error('no snag came down');
  });
});

/** Cards, the harmonica, the journal, carving and a talk come once a day. A late one belongs to the evening it was begun in. */
describe('an evening\'s pastime begun before midnight', () => {
  const evening = (mins: number) => {
    const g = new Game(newGame('late', 0, ['cards', 'harmonica', 'journal', 'knife', 'rope', 'axe', 'pot', 'bag', 'line', 'tarp']));
    put(g, 'debris'); put(g, 'campfire', g.tx + 1, g.ty, { fuel: 900 });
    g.s.carved = ['figure']; g.s.inv.stick = 5;
    g.s.minute = 10 * 1440 - mins; g.s.lastDay = 10; g.s.dayFlags.day = 10;
    return g;
  };
  it('doesn\'t use up the next evening\'s', () => {
    for (const id of ['cards', 'harmonica', 'write', 'carve', 'talk', 'paracord']) {
      const g = evening(5);
      job(g, id).run();
      expect(g.day, id).toBe(11);
      expect(g.s.dayFlags.used, id).toEqual([]);
      g.s.minute = 10 * 1440 + 19 * 60;
      expect(() => job(g, id), id).not.toThrow();
      // And still only once an evening.
      job(g, id).run();
      expect(() => job(g, id), id).toThrow();
    }
  });
  it('is company for the night it was begun in', () => {
    for (const id of ['cards', 'harmonica', 'write', 'carve', 'talk']) {
      const g = evening(5), longNight = g.longNight.bind(g);
      let used: string[] = [];
      g.longNight = (day) => { used = [...g.s.dayFlags.used]; longNight(day); };
      job(g, id).run();
      expect(used, id).toHaveLength(1);
    }
  });
});

/** What wakes you isn't in the save, so none of it may outlast the sleep: the run and its replay would part over it. */
describe('two things that would wake you in the same minute', () => {
  it('are both over by the next sleep', () => {
    const g = new Game(newGame('stroke-of-ten', 0, KIT));
    let day = 10; while (dayClimate(g.s.seed, day).weather !== 'clear') day++;
    put(g, 'aframe'); put(g, 'campfire', g.tx, g.ty, { fuel: 900 });
    g.s.minute = (day - 1) * 1440 + 21 * 60 + 30; g.s.lastDay = day; g.s.dayFlags.day = day;
    // On the stroke of ten: the northern lights, and a spark in the boughs.
    const { shared } = g, chance = g.rng.chance.bind(g.rng);
    g.shared = () => () => 0; g.rng.chance = (p) => p > 0;
    g.sleepAction().run();
    expect(g.hour).toBe(22);
    expect(g.s.log.at(-1)!.text).toMatch(/smoke and crackling/);
    g.shared = shared; g.rng.chance = chance;
    // A nap at noon the next day.
    g.s.minute = day * 1440 + 12 * 60 - 1; g.advance(1, 1);
    Object.assign(g.s.survivor, { core: 98.6, hydration: 90, morale: 80, stomach: 2000 }); g.s.checkinAt = 0;
    const from = g.s.minute;
    g.sleepAction(60).run();
    expect(g.s.minute - from).toBe(60);
    expect(g.s.log.at(-1)!.text).not.toMatch(/green light/);
  });
});
