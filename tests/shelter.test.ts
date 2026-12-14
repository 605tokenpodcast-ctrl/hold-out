import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { dayClimate } from '../src/sim/climate';
import * as B from '../src/sim/balance';
import { judge, setupOf } from '../src/sim/replay';
import { playBot, walker, STRATEGY_KITS } from './bot';

/** Owner, Dec 13: being in your shelter should be obvious and worth something. */
const shelter = (g: Game, type: Structure['type'], dx = 0, dy = 0): Structure => {
  const st: Structure = { id: g.s.nextStructId++, type, x: g.tx + dx, y: g.ty + dy, progress: 99999, built: true, fuel: 0, lastCheck: g.s.minute };
  g.s.structures.push(st);
  return st;
};
/** Moves the clock to noon on the first day from `from` with this kind of weather. */
const toWeather = (g: Game, stormy: boolean, from = g.day) => {
  for (let d = from; d < from + 60; d++) {
    if (B.STORMY.includes(dayClimate(g.s.seed, d).weather) === stormy) { g.s.minute = (d - 1) * 1440 + 12 * 60; return d; }
  }
  throw new Error('no such day');
};

describe('shelter life', () => {
  it('"Wait out the storm" is offered only in a shelter on a stormy day, and passes the time', () => {
    const g = new Game(newGame('shelter', 0, STRATEGY_KITS.fisher));
    toWeather(g, true);
    expect(g.actionsHere().some((a) => a.id === 'wait')).toBe(false); // no shelter yet
    shelter(g, 'aframe');
    const wait = g.actionsHere().find((a) => a.id === 'wait')!;
    expect(wait.label).toMatch(/^Wait out the (rain|wind|snow|blizzard) in your shelter$/); // #84: no hours
    const t0 = g.s.minute;
    wait.run();
    expect(g.s.minute - t0).toBe(B.WAIT_MIN);
    expect(g.s.log.at(-1)!.text).toMatch(/You sat out the worst of the/);
    toWeather(g, false, g.day + 1);
    expect(g.actionsHere().some((a) => a.id === 'wait')).toBe(false); // fair weather: go do something
  });

  it('waiting stops early when you get cold or thirsty', () => {
    const g = new Game(newGame('shelter', 0, STRATEGY_KITS.fisher));
    toWeather(g, true);
    shelter(g, 'leanto');
    g.s.survivor.hydration = 16;
    const t0 = g.s.minute;
    g.actionsHere().find((a) => a.id === 'wait')!.run();
    expect(g.s.minute - t0).toBeLessThan(B.WAIT_MIN);
    expect(g.s.log.at(-1)!.text).toMatch(/You need a drink/);
  });

  it('crafting is quicker in a shelter and slower out in bad weather', () => {
    const g = new Game(newGame('shelter', 0, STRATEGY_KITS.fisher));
    g.s.inv.bark = 30;
    const twist = () => g.craftOptions().find((a) => a.id === 'cordage')!.minutes;
    toWeather(g, false);
    const fair = twist();
    toWeather(g, true);
    expect(twist()).toBeGreaterThan(fair);
    expect(g.craftPace()).toBe(B.STORM_CRAFT);
    shelter(g, 'debris');
    expect(g.craftPace()).toBe(B.INDOOR_CRAFT);
    expect(twist()).toBeLessThan(fair);
  });

  it('the build menu says when a campfire will be inside your shelter, and the fire counts as inside', () => {
    const g = new Game(newGame('shelter', 0, STRATEGY_KITS.fisher));
    const fireLabel = () => g.buildOptions().find((o) => o.id === 'build-campfire')!.label;
    expect(fireLabel()).toBe('Campfire');
    const a = shelter(g, 'aframe', 1, 0);
    expect(fireLabel()).toBe('Campfire inside your A-frame (burns longer and warms it; mind the sparks)');
    const f: Structure = { id: g.s.nextStructId++, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 300, lastCheck: g.s.minute };
    g.s.structures.push(f);
    expect(g.fireInside(a)?.id).toBe(f.id);
    f.fuel = 0;
    expect(g.fireInside(a)).toBeNull();
    const h = new Game(newGame('shelter', 0, STRATEGY_KITS.fisher));
    shelter(h, 'leanto', 0, 1);
    expect(h.buildOptions().find((o) => o.id === 'build-campfire')!.label).toBe('Campfire by your lean-to (out of the wind and rain; mind the sparks)');
  });

  it('a run that waits out a storm replays and checks out', () => {
    let done = false;
    for (const days of [6, 7, 8, 9, 10, 11, 12, 13, 14]) {
      const r = playBot('shelter-wait', 1, STRATEGY_KITS.trapper, days, 'trapper');
      const g = r.game;
      if (g.s.exit || !g.stormy()) continue;
      const st = g.s.structures.find((s) => s.built && ['leanto', 'debris', 'aframe', 'cabin'].includes(s.type));
      if (!st) continue;
      walker(g)(st.x, st.y);
      const wait = g.actionsHere().find((a) => a.id === 'wait');
      if (!wait || wait.disabled) continue;
      wait.run();
      expect(g.s.inputs!.some((i) => i[0] === 'a' && i[1] === 'wait')).toBe(true);
      const claim = { status: 'in', survivedMin: g.survivedMinutes(), weightLost: g.s.survivor.startWeight - g.s.survivor.weight };
      expect(judge(setupOf(g.s), g.s.inputs!, claim).verdict).toBe('ok');
      done = true;
      break;
    }
    expect(done).toBe(true);
  }, 120_000);
});
