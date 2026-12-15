import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, fillDefaults, START_MINUTE, type Structure } from '../src/sim/state';
import * as B from '../src/sim/balance';

/** #39 vitamin C and #40 fat: slow, preventable, and never the thing that ends a run. */
const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
const game = (kit = KIT) => new Game(newGame('i39', 0, kit));
/** Run the day rollover for days 2..n without playing the minutes in between. */
const days = (g: Game, n: number, each?: (day: number) => void) => {
  for (let d = 2; d <= n; d++) { each?.(d); g.s.minute = START_MINUTE + (d - 1) * 1440; g.newDay(d); }
};
const fire = (g: Game) => {
  const st: Structure = { id: g.s.nextStructId++, type: 'campfire', x: g.tx, y: g.ty, progress: 99, built: true, fuel: 600, lastCheck: g.s.minute };
  g.s.structures.push(st);
};

describe('#39 vitamin C', () => {
  it('with no fresh food or tea: a warning near day 38, slower work near 47 and 57, and no exit', () => {
    const g = game();
    const seen: Record<string, number> = {};
    const leave = g.leave.bind(g);
    let left = false;
    g.leave = (...a: Parameters<Game['leave']>) => { left = true; leave(...a); };
    days(g, 60, (d) => {
      if (!seen.warn && g.s.log.some((l) => l.text.startsWith('Your gums are sore'))) seen.warn = d - 1;
      const [work] = g.scurvy();
      if (work >= 0.1 && !seen.ten) seen.ten = d - 1;
      if (work >= 0.2 && !seen.twenty) seen.twenty = d - 1;
    });
    expect(seen.warn).toBeGreaterThanOrEqual(37); expect(seen.warn).toBeLessThanOrEqual(40);
    expect(seen.ten).toBeGreaterThanOrEqual(46); expect(seen.ten).toBeLessThanOrEqual(49);
    expect(seen.twenty).toBeGreaterThanOrEqual(56); expect(seen.twenty).toBeLessThanOrEqual(59);
    expect(left).toBe(false);
    expect(g.s.exit).toBeNull();
    // It shows in how long work takes, and it is never a check-in flag. (#48: sixty long nights
    // alone, with no fire or company, wear your spirits down too; lift them to test vitamin C alone.)
    g.s.survivor.morale = 70;
    const plain = game();
    plain.s.minute = g.s.minute;
    expect(g.dur(60) / plain.dur(60)).toBeCloseTo(1.2, 1);
    g.medicalCheckin(true);
    expect(g.s.log.at(-1)!.text).toMatch(/Vitals look okay.*spruce-needle tea/);
  });

  it('spruce tea gives +20 and chewing tips +8, each once per 12 hours, capped at 100', () => {
    const g = game();
    g.s.minute = START_MINUTE + 30 * 1440;
    g.s.lastDay = g.day; // no day rollover in the middle of the test
    g.s.survivor.vitC = 30;
    fire(g);
    g.gain('water', 4); g.gain('bough', 6);
    const tea = () => g.actionsHere().find((a) => a.id === 'tea-c')!;
    tea().run();
    expect(g.s.survivor.vitC).toBe(50);
    expect(tea().disabled).toMatch(/Once every 12 hours/);
    g.s.minute += B.REMEDY_COOLDOWN;
    g.s.survivor.vitC = 95;
    tea().run();
    expect(g.s.survivor.vitC).toBe(100);
  });

  it('a pan-only or no-pot kit can still keep scurvy away by chewing spruce tips', () => {
    const g = game(KIT.map((k) => (k === 'pot' ? 'pan' : k)));
    g.s.minute = START_MINUTE + 30 * 1440;
    g.s.lastDay = g.day; // no day rollover in the middle of the test
    const o = g.world.objects.find((w) => w.type === 'spruce' && g.amountOf(w) > 0 && g.canWalk(w.x, w.y + 1))!;
    g.s.x = o.x + 0.5; g.s.y = o.y + 1.5;
    g.s.survivor.vitC = 20;
    const chew = () => g.actionsHere().find((a) => a.id === 'chew')!;
    chew().run();
    expect(g.s.survivor.vitC).toBe(20 + B.VITC_CHEW);
    expect(chew().disabled).toMatch(/Once every 12 hours/);
    // Twice a day beats the drain of 1.6 a day many times over.
    expect(2 * B.VITC_CHEW).toBeGreaterThan(B.VITC_DRAIN * 5);
  });

  it('berries and roots carry vitamin C; old saves start at 100', () => {
    const g = game();
    g.s.survivor.vitC = 50;
    g.s.survivor.stomach = 0;
    g.gain('berries', 400);
    g.eat('berries');
    expect(g.s.survivor.vitC).toBe(60);
    const s = newGame('old', 0, KIT);
    delete s.survivor.vitC;
    delete s.leanDays;
    fillDefaults(s);
    expect(s.survivor.vitC).toBe(100);
    expect(s.leanDays).toBe(0);
  });
});

describe('#40 fat and lean diets', () => {
  it('a fish diet stays safe for 60 days; lean meat reaches the warning in about 6 days', () => {
    const fish = game();
    days(fish, 61, () => { fish.s.dayFlags.kcalEaten = 2500; fish.s.dayFlags.fatKcal = 2500 * B.FAT_SHARE.fish_cooked; });
    expect(fish.s.leanDays).toBe(0);
    const hare = game();
    let warnedOn = 0;
    days(hare, 20, (d) => {
      hare.s.dayFlags.kcalEaten = 2500; hare.s.dayFlags.fatKcal = 2500 * B.FAT_SHARE.meat_cooked;
      if (!warnedOn && hare.s.log.some((l) => l.text.startsWith('You are eating plenty and still feel hollow'))) warnedOn = d - 1;
    });
    expect(warnedOn).toBeGreaterThanOrEqual(6); expect(warnedOn).toBeLessThanOrEqual(8);
    // A couple of fatty days undo it.
    days(hare, 8, () => { hare.s.dayFlags.kcalEaten = 2500; hare.s.dayFlags.fatKcal = 1000; });
    expect(hare.s.leanDays).toBe(5);
  });

  it('near-starvation days do not count either way', () => {
    const g = game();
    g.s.leanDays = 7;
    days(g, 5, () => { g.s.dayFlags.kcalEaten = 400; g.s.dayFlags.fatKcal = 0; });
    expect(g.s.leanDays).toBe(7);
  });

  it('effects stay above the 0.8 absorption floor and never pull you', () => {
    const g = game();
    for (const n of [0, 9, 10, 13, 14, 40, 400]) {
      g.s.leanDays = n;
      const [absorb, thirst] = g.leanness();
      expect(absorb).toBeGreaterThanOrEqual(0.8);
      expect(thirst).toBeLessThanOrEqual(1.2);
    }
    g.s.leanDays = 400;
    g.s.minute = START_MINUTE + 1440;
    g.checkExits();
    g.medicalCheckin(true);
    expect(g.s.exit).toBeNull();
    expect(g.s.log.at(-1)!.text).toMatch(/get some fat in you/);
  });

  it('eating records the fat share; a kill splits its fat off without changing the calories', () => {
    const g = game();
    g.s.survivor.stomach = 0;
    g.gain('pemmican', 0);
    g.eat('pemmican');
    expect(g.s.dayFlags.fatKcal).toBeCloseTo(800 * B.FAT_SHARE.pemmican);
    const before = g.s.stats.kcalGathered;
    g.gainGame('moose', 8000);
    expect(g.count('fat')).toBe(Math.round(8000 * B.GAME_FAT.moose));
    expect(g.count('meat_raw') + g.count('fat')).toBe(8000);
    expect(g.s.stats.kcalGathered - before).toBe(8000);
  });
});
