import { describe, it, expect } from 'vitest';
import { Game, newGame, type Action } from '../src/sim/game';
import { newGame as fresh, type Structure } from '../src/sim/state';
import { dayClimate } from '../src/sim/climate';
import { replay, setupOf, verifySave } from '../src/sim/replay';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS } from './bot';

const list = (g: Game): Action[] => [...g.actionsHere(), ...g.craftOptions()];
const same = (g: Game, a: Action) => list(g).find((o) => o.id === a.id && o.label === a.label);

/**
 * The clock runs under an open actions menu, and most of a player's jobs are picked from one that has stood open
 * for a few seconds. The log has only the job's id and label, so what runs has to be the job as a replay finds it.
 */
describe('a job picked from a menu that stood open', () => {
  /** Opens the menu just before dark and picks a job once it has fallen: everything takes longer in the dark. */
  const atDusk = (seed: string, kit: string[], pick: (a: Action) => boolean) => {
    const g = new Game(newGame(seed, 1, kit));
    while (g.hour < 17) g.realTick(1, false);
    for (let k = 0; k < 40; k++) {
      const menu = list(g).filter((a) => !a.disabled && pick(a));
      for (let i = 0; i < 10; i++) g.realTick(1, false);
      for (const a of menu) { const now = same(g, a); if (now && !now.disabled && now.minutes > a.minutes) return { g, a, now: now.minutes }; }
    }
    throw new Error('it never got dark');
  };

  it('takes as long as it takes by now, and the run still replays', () => {
    const { g, a, now } = atDusk('menu', STRATEGY_KITS.fisher, (o) => o.minutes >= 10);
    const t = g.s.minute;
    a.run();
    expect(g.s.minute - t).toBe(now);
    expect(verifySave(g.s)).toMatchObject({ ok: true });
  });

  it('so does a hunt set out on by hand (3D)', () => {
    const { g, a } = atDusk('menu2', STRATEGY_KITS.hunter, (o) => o.id === 'hunt');
    g.stalk(a);
    if (g.s.quarry) g.loose(null);
    expect(g.s.inputs!.some((e) => e[0] === 'h')).toBe(true);
    expect(verifySave(g.s)).toMatchObject({ ok: true });
  });

  it('a storm that changed under the menu can\'t be waited out by its old name', () => {
    // Two stormy days running, of different kinds: the menu says which storm you're waiting out.
    const mixed = (seed: string) => { const s = fresh(seed, 0, STRATEGY_KITS.fisher).seed; for (let d = 2; d < 60; d++) { const a = dayClimate(s, d).weather, b = dayClimate(s, d + 1).weather; if (a !== b && B.STORMY.includes(a) && B.STORMY.includes(b)) return d; } return 0; };
    let seed = 0;
    while (!mixed(`storm${seed}`)) seed++;
    const g = new Game(fresh(`storm${seed}`, 0, STRATEGY_KITS.fisher)), day = mixed(`storm${seed}`);
    g.s.minute = day * 1440 - 10; g.s.lastDay = day;
    const st: Structure = { id: g.s.nextStructId++, type: 'cabin', x: g.tx, y: g.ty, progress: 99999, built: true, fuel: 0, lastCheck: g.s.minute };
    g.s.structures.push(st);
    const wait = g.actionsHere().find((a) => a.id === 'wait')!;
    for (let i = 0; i < 20; i++) g.realTick(1, false);
    const n = g.s.inputs!.length;
    wait.run();
    expect(g.s.inputs!.length).toBe(n);
    expect(g.s.log.at(-1)!.text).toMatch(/changed while you thought it over/); // not a tap that does nothing without a word
    g.actionsHere().find((a) => a.id === 'wait')!.run();
    expect(g.s.inputs!.at(-1)!.slice(0, 2)).toEqual(['a', 'wait']);
  });

  it('coals that died under the menu cook nothing, and it says so', () => {
    const g = new Game(newGame('menu4', 1, STRATEGY_KITS.fisher));
    g.s.structures.push({ id: 1, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 0, coals: 12, lastCheck: 0 });
    Object.assign(g.s.inv, { fish_raw: 100, stick: 5 });
    const cook = g.actionsHere().find((a) => a.id === 'cook' && !a.disabled)!;
    for (let i = 0; i < 15; i++) g.realTick(1, false);
    const t = g.s.minute;
    cook.run();
    expect(g.s.minute).toBe(t);
    expect(g.count('fish_raw')).toBe(100);
    expect(g.s.log.at(-1)!.text).toMatch(/changed while you thought it over/);
  });

  it('a replay does the same jobs from the log', () => {
    const { g, a } = atDusk('menu3', STRATEGY_KITS.trapper, (o) => o.minutes >= 10);
    a.run();
    const again = replay(setupOf(g.s), g.s.inputs!);
    expect(again.failedAt).toBeNull();
    expect(again.game.s.survivor).toEqual(g.s.survivor);
    expect(again.game.s.inv).toEqual(g.s.inv);
  });
});
