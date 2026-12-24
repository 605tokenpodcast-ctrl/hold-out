import { describe, it, expect } from 'vitest';
import { playBot, STRATEGY_KITS } from './bot';
import { SIM_VERSION, SERVED_UNTIL } from '../src/sim/version';
import { judge, liveRules, setupOf } from '../src/sim/replay';
import type { Input } from '../src/sim/state';

/** Issue #23: a rules marker newer than any released game, or a backdated challenge, hides a run. */
describe('forged rules markers (#23)', () => {
  const r = playBot('issue23', 2, STRATEGY_KITS.trapper, 6, 'trapper').game;
  const log = r.s.inputs!, rest = log.slice(1);
  const N = SIM_VERSION;
  const late = Math.max(...Object.values(SERVED_UNTIL)) + 86_400_000;
  const setup = { ...setupOf(r.s), opened: late };
  const real = { status: 'in', survivedMin: r.survivedMinutes(), weightLost: r.s.survivor.startWeight - r.s.survivor.weight };
  const inflated = { ...real, survivedMin: real.survivedMin * 3 };

  it('with the live version known, a marker newer than any released game is "bad"', () => {
    const live = liveRules(N);
    expect(judge(setup, log, real, live).verdict).toBe('ok');
    expect(judge(setup, log, inflated, live).verdict).toBe('bad');
    expect(judge(setup, [['v', 99], ...rest], inflated, live).verdict).toBe('bad');
    expect(judge(setup, [['v', 99], ...log], inflated, live).verdict).toBe('bad');
    expect(judge(setup, [...log, ['v', 99]] as Input[], inflated, live).verdict).toBe('bad');
    expect(judge(setup, [['v', N + 1], ...rest], inflated, live).verdict).toBe('bad');
  }, 60_000);

  it('a tab left open across a real update still says "old", never "bad"', () => {
    // This game is on N, the site now serves N+1, and the run was played on N+1.
    const stale = { version: N, servedUntil: SERVED_UNTIL, latest: N + 1 };
    expect(judge(setup, [['v', N + 1], ...rest], inflated, stale).verdict).toBe('old');
    const carried: Input[] = [...log.slice(0, 40), ['v', N + 1], ...log.slice(40)];
    expect(judge(setup, carried, inflated, stale).verdict).toBe('old');
    // If the live version can't be fetched (offline), a newer marker gets the benefit of the doubt.
    expect(judge(setup, [['v', 99], ...rest], inflated, liveRules(null)).verdict).toBe('old');
    expect(judge(setup, [['v', 99], ...rest], inflated).verdict).toBe('old');
  }, 60_000);
});

/** #23, reopened: a tab that loaded before an update must not call honest runs on the new rules "bad". */
describe('a tab asks the site again when a log is on newer rules (#23)', () => {
  it('first sees N, the site moves to N+1: a run on N+1 is "old"; [v, 99] is still "bad"', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const N = SIM_VERSION;
    let served = N, clock = 1_000_000, fetches = 0;
    vi.stubGlobal('fetch', async () => { fetches++; return { ok: true, json: async () => ({ sim: served }) }; });
    const now = vi.spyOn(Date, 'now').mockImplementation(() => clock);
    try {
      const { liveVersion, LIVE_RECHECK_MS } = await import('../src/ui/verify');
      expect(await liveVersion(N)).toBe(N);
      served = N + 1; // the site updates while the tab stays open
      clock += 10_000;
      expect(await liveVersion(N + 1)).toBe(N); // asked under a minute ago: no new request yet
      expect(fetches).toBe(1);
      clock += LIVE_RECHECK_MS;
      const [a, b] = await Promise.all([liveVersion(N + 1), liveVersion(N + 1)]); // two checks at once: one request
      expect([a, b, fetches]).toEqual([N + 1, N + 1, 2]);
      const stale = { version: N, servedUntil: SERVED_UNTIL, latest: a };
      const run: Input[] = [['v', N + 1], ['t', 30, 0, 0, 0]];
      const claim = { status: 'in', survivedMin: 99999, weightLost: 0 };
      expect(judge({ seedText: 's', slot: 0, kit: [], name: 'x' }, run, claim, stale).verdict).toBe('old');
      clock += LIVE_RECHECK_MS;
      const v = await liveVersion(99);
      expect(fetches).toBe(3);
      expect(judge({ seedText: 's', slot: 0, kit: [], name: 'x' }, [['v', 99]], claim, { version: N, servedUntil: SERVED_UNTIL, latest: v }).verdict).toBe('bad');
    } finally {
      now.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});

/** A lobby left open until its challenge starts can be days old: a run it starts on retired rules would be marked as one that doesn't check out. */
describe('an old page, before a run goes on', () => {
  it('gets the newest game, once for each version, and never waits long to find out', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    vi.useFakeTimers();
    const told = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => told.get(k) ?? null, setItem: (k: string, v: string) => void told.set(k, v) });
    let served: number | null = SIM_VERSION;
    vi.stubGlobal('fetch', () => (served === null ? new Promise(() => {}) : Promise.resolve({ ok: true, json: async () => ({ sim: served }) })));
    try {
      const { newerGame, LIVE_RECHECK_MS } = await import('../src/ui/verify');
      expect(await newerGame()).toBe(false);
      served = SIM_VERSION + 1;
      vi.advanceTimersByTime(LIVE_RECHECK_MS);
      expect(await newerGame()).toBe(true);
      expect(await newerGame()).toBe(false); // it came back with the same page: go on with that
      served = null; // a line that never answers
      vi.resetModules();
      const again = (await import('../src/ui/verify')).newerGame();
      await vi.advanceTimersByTimeAsync(3000);
      expect(await again).toBe(false);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
