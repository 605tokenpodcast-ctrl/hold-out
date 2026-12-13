import { describe, it, expect } from 'vitest';
import { playBot, STRATEGY_KITS } from './bot';
import { SIM_VERSION, SERVED_UNTIL } from '../src/sim/version';
import { judge, replay, setupOf, stampVersion, versionsIn } from '../src/sim/replay';
import type { Input } from '../src/sim/state';

/** Issue #21: rules-version markers for runs carried across an update, and stripped or faked markers. */
describe('rules versions across an update (#21)', () => {
  const r = playBot('issue21', 1, STRATEGY_KITS.trapper, 6, 'trapper').game;
  const log = r.s.inputs!;
  const claim = { status: 'in', survivedMin: r.survivedMinutes(), weightLost: r.s.survivor.startWeight - r.s.survivor.weight };
  const N = SIM_VERSION;
  const mid = Math.floor(log.length / 2);
  // A run started on rules N and carried on after the update to N+1.
  const carried: Input[] = [...log.slice(0, mid), ['v', N + 1], ...log.slice(mid)];

  it('the run is "old" (never "bad") for a game on either version', () => {
    expect(judge(setupOf(r.s), log, claim).verdict).toBe('ok');
    expect(versionsIn(carried)).toEqual([N, N + 1]);
    expect(judge(setupOf(r.s), carried, claim).verdict).toBe('old');
    expect(judge(setupOf(r.s), carried, claim, { version: N + 1, servedUntil: { [N]: Infinity } }).verdict).toBe('old');
  }, 60_000);

  it('replay accepts a marker later in the log, but not one that changes nothing', () => {
    expect(replay(setupOf(r.s), carried).failedAt).toBeNull();
    const same: Input[] = [...log.slice(0, mid), ['v', N], ...log.slice(mid)];
    expect(replay(setupOf(r.s), same).failedAt).toBe(mid);
    expect(judge(setupOf(r.s), same, claim).verdict).toBe('bad');
  }, 60_000);

  it('resuming an older save adds exactly one marker; a current or finished one gets none', () => {
    const fresh = () => JSON.parse(JSON.stringify(r.s)) as typeof r.s;
    const older = fresh(); older.inputs![0] = ['v', N - 1];
    const n = older.inputs!.length;
    expect(stampVersion(older)).toBe(true);
    expect(older.inputs!.length).toBe(n + 1);
    expect(older.inputs![n]).toEqual(['v', N]);
    expect(stampVersion(older)).toBe(false);
    expect(older.inputs!.length).toBe(n + 1);
    // Before markers existed (no leading marker): still gets one.
    const v1 = fresh(); v1.inputs = v1.inputs!.slice(1);
    expect(stampVersion(v1)).toBe(true);
    expect(versionsIn(v1.inputs!)).toEqual([1, N]);
    const current = fresh();
    expect(stampVersion(current)).toBe(false);
    expect(current.inputs).toEqual(log);
    const done = fresh(); done.inputs![0] = ['v', N - 1]; done.exit = { kind: 'medical', reason: 'x', minute: done.minute };
    expect(stampVersion(done)).toBe(false);
    const noLog = fresh(); delete noLog.inputs;
    expect(stampVersion(noLog)).toBe(false);
  });

  it('a run carried over keeps replaying from where it was saved', () => {
    // The first half is exactly what an older save would hold, then the game goes on with a marker.
    const half = log.slice(0, mid);
    const s = replay(setupOf(r.s), half).game.s;
    expect(stampVersion(s)).toBe(false); // same version: nothing to add
    s.inputs![0] = ['v', N - 1];
    expect(stampVersion(s)).toBe(true);
    expect(s.inputs!.at(-1)).toEqual(['v', N]);
  }, 60_000);

  it('older rules only excuse a run in a challenge that opened while they were still in use', () => {
    const rest = log.slice(1);
    const prev: Input[] = [['v', N - 1], ...rest];
    const cut = SERVED_UNTIL[N - 1];
    expect(Number.isFinite(cut)).toBe(true);
    expect(judge({ ...setupOf(r.s), opened: cut - 3_600_000 }, prev, claim).verdict).toBe('old');
    expect(judge({ ...setupOf(r.s), opened: cut + 3_600_000 }, prev, claim).verdict).toBe('bad');
    // A marker for retired rules tacked on later is no excuse either.
    const tacked: Input[] = [...log, ['v', N - 1]];
    expect(judge({ ...setupOf(r.s), opened: cut + 3_600_000 }, tacked, claim).verdict).toBe('bad');
    // No marker at all (version 1): an excuse only in a challenge that opened while version 1 was still served.
    expect(Number.isFinite(SERVED_UNTIL[1])).toBe(true);
    expect(judge({ ...setupOf(r.s), opened: SERVED_UNTIL[1] - 3_600_000 }, rest, claim).verdict).toBe('old');
    expect(judge({ ...setupOf(r.s), opened: SERVED_UNTIL[1] + 3_600_000 }, rest, claim).verdict).toBe('bad');
    expect(judge({ ...setupOf(r.s), opened: 2e12 }, rest, claim, { version: N, servedUntil: { 1: 1e12 } }).verdict).toBe('bad');
    expect(judge({ ...setupOf(r.s), opened: 0.5e12 }, rest, claim, { version: N, servedUntil: { 1: 1e12 } }).verdict).toBe('old');
    // A newer version than this game, live version unknown: this game may be the one out of date (#23 covers the known case).
    expect(judge({ ...setupOf(r.s), opened: cut + 3_600_000 }, [['v', N + 1], ...rest], claim).verdict).toBe('old');
    // Nonsense versions are not an excuse.
    expect(judge(setupOf(r.s), [['v', 'x' as unknown as number], ...rest], claim).verdict).toBe('bad');
  }, 60_000);

  it('every older version says when it stopped being served', () => {
    for (let v = 1; v < SIM_VERSION; v++) expect(SERVED_UNTIL[v], `add SERVED_UNTIL[${v}] in src/sim/version.ts`).toBeTypeOf('number');
  });
});
