import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import * as B from '../src/sim/balance';
import { dayClimate } from '../src/sim/climate';

/** The survival balance package filed together: #32 metabolism, #33 raw water, #34 frostbite, #35 cold morale, #36 work heat, #38 the sleeping fire. */
const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
const game = (kit = KIT) => new Game(newGame('i32', 0, kit));
const calmDay = (g: Game, from = 2) => {
  for (let d = from; d < from + 60; d++) if (dayClimate(g.s.seed, d).weather === 'clear') { g.s.minute = START_MINUTE + (d - 1) * 1440 + 4 * 60; return; }
  throw new Error('no clear day');
};
/** Calories burned over `n` minutes at this activity, with a full stomach so nothing comes off the weight. */
const burned = (g: Game, n: number, activity: number, sleeping = false) => {
  g.s.survivor.stomach = 2100; // under 2,200: nothing goes to storing fat
  const before = g.s.survivor.stomach;
  for (let i = 0; i < n; i++) g.step(activity as 1, sleeping);
  return before - g.s.survivor.stomach;
};
const warm = (g: Game) => { g.feelsLike = () => ({ temp: 70, parts: [] }); };

describe('#32 metabolism', () => {
  it('burns 2.0 a minute per unit of activity, 0.7 of that asleep', () => {
    const g = game(); calmDay(g); warm(g);
    expect(burned(g, 60, 1)).toBeCloseTo(60 * B.BURN_PER_ACTIVITY, 0);
    expect(burned(g, 60, 1, true)).toBeCloseTo(60 * B.BURN_PER_ACTIVITY * B.SLEEP_BURN, 0);
  });

  it('a starving body adapts: up to 15% less burn after heavy weight loss', () => {
    const g = game(); calmDay(g); warm(g);
    const v = g.s.survivor;
    v.weight = v.startWeight * 0.9; // 10% lost: 6% adaptation
    expect(g.adapted()).toBeCloseTo(1 - 0.06);
    expect(burned(g, 60, 1)).toBeCloseTo(60 * B.BURN_PER_ACTIVITY * 0.94, 0);
    v.weight = v.startWeight * 0.7;
    expect(g.adapted()).toBeCloseTo(1 - B.ADAPT_MAX);
    expect(g.burnEstimate(60, true)).toBeLessThan(game().burnEstimate(60, true));
  });

  it('weight: a check-in flag at 22%, the warning at 25%, the pull at 30%', () => {
    const g = game(); calmDay(g);
    const v = g.s.survivor;
    v.weight = v.startWeight * (1 - 0.21);
    g.medicalCheckin(true);
    expect(g.s.log.at(-1)!.text).not.toMatch(/weight/);
    v.weight = v.startWeight * (1 - 0.23);
    g.medicalCheckin(true);
    expect(g.s.log.at(-1)!.text).toMatch(/lost too much weight/);
    expect(g.s.log.at(-1)!.text).not.toMatch(/\d/); // #84: no numbers
    v.warned.checkin = false;
    v.weight = v.startWeight * (1 - 0.26);
    g.checkExits();
    expect(g.s.log.some((l) => l.text.includes("You're getting too thin. Any more and we pull you"))).toBe(true);
    expect(g.s.exit).toBeNull();
    v.weight = v.startWeight * (1 - 0.3);
    g.checkExits();
    expect(g.s.exit?.reason).toMatch(/lost 30% of your body weight/);
  });
});

describe('#33 #34 rates', () => {
  it('raw water makes you sick 5% of the time, frostbite rolls 0.0005 a minute', () => {
    expect(B.RAW_WATER_ILLNESS).toBe(0.05);
    expect(B.FROSTBITE_CHANCE).toBe(0.0005);
  });
});

describe('#35 cold morale is tiered', () => {
  it('a mild chill costs about a third of real cold', () => {
    const drain = (core: number) => {
      const g = game(); calmDay(g); warm(g);
      g.s.survivor.core = core;
      g.s.survivor.morale = 60;
      const ref = game(); calmDay(ref); warm(ref); ref.s.survivor.morale = 60;
      g.step(1, false); ref.step(1, false);
      return ref.s.survivor.morale - g.s.survivor.morale;
    };
    expect(drain(96.5)).toBeCloseTo(B.CHILL_MORALE, 4);
    expect(drain(94)).toBeCloseTo(B.COLD_MORALE, 4);
  });
});

describe('#36 hard work keeps you warm', () => {
  it('felling-hard work loses less core than resting at the same feels-like', () => {
    const loss = (activity: number) => {
      const g = game(); calmDay(g);
      g.feelsLike = () => ({ temp: 20, parts: [] });
      g.s.survivor.core = 97.4;
      for (let i = 0; i < 60; i++) g.step(activity as 1, false);
      return 97.4 - g.s.survivor.core;
    };
    expect(loss(3)).toBeLessThan(loss(1) * 0.7);
  });
});

describe('#38 the fire while you sleep', () => {
  it('a fire beside you gives +12 asleep and +35 awake', () => {
    const g = game(); calmDay(g);
    const st: Structure = { id: g.s.nextStructId++, type: 'campfire', x: g.tx, y: g.ty, progress: 99, built: true, fuel: 300, lastCheck: g.s.minute };
    g.s.structures.push(st);
    expect(g.feelsLike(true).parts).toContain(`fire +${B.SLEEP_FIRE}`);
    expect(g.feelsLike(false).parts).toContain('fire +35');
  });

  it('so a sleeping bag matters again in a cold A-frame', () => {
    const night = (kit: string[]) => {
      const g = game(kit);
      g.s.minute = START_MINUTE + 39 * 1440 + 14 * 60; // day 40, 10 pm
      const at = { x: g.tx, y: g.ty };
      g.s.structures.push({ id: g.s.nextStructId++, type: 'aframe', x: at.x, y: at.y, progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute });
      g.s.structures.push({ id: g.s.nextStructId++, type: 'campfire', x: at.x, y: at.y, progress: 99, built: true, fuel: 900, lastCheck: g.s.minute });
      return g.feelsLike(true).temp;
    };
    const withBag = night(KIT), without = night(KIT.map((k) => (k === 'bag' ? 'journal' : k)));
    expect(withBag - without).toBeGreaterThanOrEqual(15);
  });
});
