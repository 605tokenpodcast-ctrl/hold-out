import { describe, it, expect } from 'vitest';
import { playBot, STRATEGY_KITS } from './bot';
import { replay, setupOf, verifySave, fingerprint } from '../src/sim/replay';
import { Game } from '../src/sim/game';
import { newGame, type GameState, type Input } from '../src/sim/state';
import { SIM_VERSION } from '../src/sim/version';
import { dayClimate } from '../src/sim/climate';
import * as B from '../src/sim/balance';

describe('run replay (code review #5: cheating limits)', () => {
  it('a whole bot run replays to the exact same state', () => {
    const r = playBot('replay-a', 2, STRATEGY_KITS.trapper, 40);
    const s = r.game.s;
    expect(s.inputs!.length).toBeGreaterThan(50);
    const again = replay(setupOf(s), s.inputs!);
    expect(again.failedAt).toBeNull();
    expect(fingerprint(again.game.s)).toEqual(fingerprint(s));
    expect(again.game.s.survivor).toEqual(s.survivor);
    expect(again.game.s.structures).toEqual(s.structures);
    expect(verifySave(s).ok).toBe(true);
  }, 60_000);

  it('catches a hand-edited save', () => {
    const r = playBot('replay-b', 1, STRATEGY_KITS.trapper, 12);
    const s = structuredClone(r.game.s);
    s.survivor.weight += 15;
    expect(verifySave(s).ok).toBe(false);
    const t = structuredClone(r.game.s);
    t.minute += 1440 * 3;
    expect(verifySave(t).ok).toBe(false);
  }, 60_000);

  it('folds standing-still ticks and survives a save/reload mid-run', () => {
    const st = newGame('fold', 0, STRATEGY_KITS.fisher);
    const g = new Game(st);
    for (let i = 0; i < 100; i++) g.realTick(1, false);
    expect(st.inputs!.length).toBe(2); // the rules version, then one folded tick
    g.enterTile(g.tx, g.ty);
    // Reload from a save halfway through and keep playing.
    const g2 = new Game(JSON.parse(JSON.stringify(g.s)));
    for (let i = 0; i < 300; i++) g2.realTick(1, i % 2 === 0);
    g2.sleepAction().run();
    expect(verifySave(g2.s).ok).toBe(true);
  });

  /** Time as the log has it, put through a copy of where the run stood the way replay() does. */
  const again = (from: GameState, log: readonly Input[]) => {
    const g = new Game(structuredClone(from));
    for (const e of log) if (e[0] === 't') { g.s.x = e[3] + 0.5; g.s.y = e[4] + 0.5; g.realTick(e[1], e[2] === 1); }
    return { ...g.s, x: 0, y: 0, inputs: [], log: [] };
  };
  const now = (g: Game) => ({ ...g.s, x: 0, y: 0, inputs: [], log: [] });

  it('walking on past midnight, the snow that fell on your path counts from the same minute', () => {
    const s = newGame('mid1', 0, STRATEGY_KITS.fisher);
    let day = 30;
    while (dayClimate(s.seed, day).weather !== 'snow') day++;
    s.minute = day * 1440 - 5; s.lastDay = day;
    const g = new Game(s);
    s.trail = { [g.idx(g.tx, g.ty)]: B.TRAIL_PACKED }; // a packed path, till the day's snow buries it
    const from = structuredClone(g.s), n = s.inputs!.length;
    for (let i = 0; i < 20; i++) g.realTick(1, true);
    expect(again(from, s.inputs!.slice(n))).toEqual(now(g));
    expect(s.inputs!.length - n).toBe(2); // still folded, but for midnight
  });

  it('a hunt cut short by closing the game ends the same, wherever on the tile you stood', () => {
    const g = new Game(newGame('mid2', 0, STRATEGY_KITS.hunter));
    // In the fire's warmth from the middle of the tile, just out of it from where you stand.
    g.s.structures.push({ id: 99, type: 'campfire', x: g.tx + 3, y: g.ty + 1, progress: 15, built: true, fuel: 900, lastCheck: 0 });
    g.s.x = g.tx + 0.05;
    g.s.quarry = { kind: 'deer', weapon: 'bow', seed: 5, rest: 100, tries: 0 };
    const from = structuredClone(g.s), n = g.s.inputs!.length, x = g.s.x;
    g.realTick(1, false);
    expect(g.s.quarry).toBeNull();
    expect(g.s.x).toBe(x);
    expect(again(from, g.s.inputs!.slice(n))).toEqual(now(g));
  });

  it('time while the challenge is frozen is not recorded', () => {
    const g = new Game(newGame('frozen', 0, ['axe']));
    g.maxMinute = g.s.minute;
    g.realTick(5, false);
    expect(g.s.inputs).toEqual([['v', SIM_VERSION]]); // only the rules version it started on
  });
});

import { judge } from '../src/sim/replay';
import { joinChunks, withInputs, serverSave } from '../src/net/backend';

describe('replay checks on the board', () => {
  const r = playBot('judge', 3, STRATEGY_KITS.trapper, 20);
  const s = r.game.s;
  const claim = { status: s.exit?.kind ?? 'in', survivedMin: r.game.survivedMinutes(), weightLost: Math.round((s.survivor.startWeight - s.survivor.weight) * 10) / 10 };
  it('an honest claim checks out, even if the board lags behind', () => {
    expect(judge(setupOf(s), s.inputs!, claim).verdict).toBe('ok');
    expect(judge(setupOf(s), s.inputs!, { ...claim, survivedMin: claim.survivedMin - 300, weightLost: claim.weightLost - 0.3 }).verdict).toBe('ok');
  });
  it('more days, less weight lost, or a different kit than the replay is flagged', () => {
    expect(judge(setupOf(s), s.inputs!, { ...claim, survivedMin: claim.survivedMin + 1440 }).verdict).toBe('bad');
    expect(judge(setupOf(s), s.inputs!, { ...claim, weightLost: claim.weightLost - 5 }).verdict).toBe('bad');
    expect(judge({ ...setupOf(s), kit: ['axe', 'pot'] }, s.inputs!, claim).verdict).toBe('bad');
  });
  it('chunks stitch back together, later chunks win, and a gap stops the log', () => {
    const a = (n: number) => ['d', n, n] as ['d', number, number];
    expect(joinChunks([{ start: 2, data: [a(30), a(4)] }, { start: 0, data: [a(1), a(2), a(3)] }, { start: 3, data: [a(40)] }])).toEqual([a(1), a(2), a(30), a(40)]);
    expect(joinChunks([{ start: 0, data: [a(1)] }, { start: 5, data: [a(9)] }])).toEqual([a(1)]);
  });
  it('server saves leave the log out and get it back on load', () => {
    const save = structuredClone(s); save.inputsSent = s.inputs!.length;
    const up = serverSave(save);
    expect(up.inputs).toBeUndefined();
    const back = withInputs(structuredClone(up), { kit: s.kit, inputs: [...s.inputs!, ['d', 1, 1]] });
    expect(back.inputs).toEqual(s.inputs);
    expect(withInputs(structuredClone(up), null).inputs).toBeUndefined();
  });
});
