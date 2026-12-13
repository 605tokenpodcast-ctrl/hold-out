import { describe, it, expect } from 'vitest';
import { playBot } from './bot';
import { replay, setupOf, verifySave, fingerprint } from '../src/sim/replay';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';

describe('run replay (code review #5: cheating limits)', () => {
  it('a whole bot run replays to the exact same state', () => {
    const r = playBot('replay-a', 2, ['axe', 'ferro', 'pot', 'line', 'tarp', 'sleeping', 'saw', 'knife', 'net', 'snare'], 40);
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
    const r = playBot('replay-b', 1, ['axe', 'ferro', 'pot', 'line', 'tarp', 'sleeping', 'saw', 'knife', 'net', 'snare'], 12);
    const s = structuredClone(r.game.s);
    s.survivor.weight += 15;
    expect(verifySave(s).ok).toBe(false);
    const t = structuredClone(r.game.s);
    t.minute += 1440 * 3;
    expect(verifySave(t).ok).toBe(false);
  }, 60_000);

  it('folds standing-still ticks and survives a save/reload mid-run', () => {
    const st = newGame('fold', 0, ['axe', 'ferro', 'pot']);
    const g = new Game(st);
    for (let i = 0; i < 100; i++) g.realTick(1, false);
    expect(st.inputs!.length).toBe(1);
    g.enterTile(g.tx, g.ty);
    // Reload from a save halfway through and keep playing.
    const g2 = new Game(JSON.parse(JSON.stringify(g.s)));
    for (let i = 0; i < 300; i++) g2.realTick(1, i % 2 === 0);
    g2.sleepAction().run();
    expect(verifySave(g2.s).ok).toBe(true);
  });

  it('time while the challenge is frozen is not recorded', () => {
    const g = new Game(newGame('frozen', 0, ['axe']));
    g.maxMinute = g.s.minute;
    g.realTick(5, false);
    expect(g.s.inputs).toEqual([]);
  });
});

import { judge } from '../src/sim/replay';
import { joinChunks, withInputs, serverSave } from '../src/net/backend';

describe('replay checks on the board', () => {
  const r = playBot('judge', 3, ['axe', 'ferro', 'pot', 'line', 'tarp', 'sleeping', 'saw', 'knife', 'net', 'snare'], 20);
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
