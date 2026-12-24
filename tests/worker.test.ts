/** Replays run in a worker. A tab left open across an update asks for a worker file the site no longer has. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { LocalBackend } from '../src/net/local';
import { STRATEGY_KITS } from './bot';

beforeAll(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  g.window ??= globalThis;
  const m = new Map<string, string>();
  g.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  // What a browser does with a worker it can't load: nothing at first, then an error event.
  g.Worker = class { onmessage = null; onerror: ((e: unknown) => void) | null = null; constructor() { setTimeout(() => this.onerror?.({ type: 'error' }), 5); } postMessage() { /* nobody home */ } };
});

describe('a worker that cannot load', () => {
  it('leaves the check and the story to the page itself, now and from then on', async () => {
    const { checkRun, finishedRun } = await import('../src/ui/verify');
    const b = new LocalBackend();
    const c = await b.createChallenge('Week', Date.now() - 86_400_000, false);
    const me = await b.join(c.code, 'Ann');
    const st = newGame(c.seedText, me.slot, STRATEGY_KITS.fisher, 'Ann');
    st.challenge = c.code;
    const g = new Game(st);
    g.realTick(300, false);
    g.leave('medical', 'Medical pull: a test.');
    await b.sendInputs(c.code, 0, g.s.inputs!, g.s.kit);
    await b.report(c.code, { status: 'medical', exitReason: 'x', survivedMin: g.survivedMinutes(), weightLost: Math.round((g.s.survivor.startWeight - g.s.survivor.weight) * 10) / 10, fish: 0 });
    const row = (await b.players(c.code))[0];
    const story = finishedRun(b, c, row);
    checkRun(b, c, row, () => {});
    expect((await story)?.state.exit?.kind).toBe('medical');
    await vi.waitFor(() => expect(checkRun(b, c, row, () => {})).toBe('ok'), 3000);
    expect((await finishedRun(b, c, { ...row, survivedMin: row.survivedMin + 1 }))?.state.exit?.kind).toBe('medical'); // asked after it was found missing
  }, 8000);
});
