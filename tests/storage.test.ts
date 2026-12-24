/** Saves on this device: when its storage fills up (a browser gives a site about 5 MB, for good), and with a run open in two tabs. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame, type GameState } from '../src/sim/state';
import { STRATEGY_KITS } from './bot';

const LIMIT = 200_000;
const store = new Map<string, string>();
const used = () => [...store].reduce((n, [k, v]) => n + k.length + v.length, 0);
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (used() - (store.get(k)?.length ?? -k.length) + v.length > LIMIT) throw new DOMException('full', 'QuotaExceededError');
      store.set(k, v);
    },
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  };
});

const run = (challenge: string | undefined, over: boolean, steps = 6000): GameState => {
  const s = newGame('forest', 0, STRATEGY_KITS.fisher);
  if (challenge) s.challenge = challenge;
  for (let i = 0; i < steps; i++) s.inputs!.push(['e', 80 + (i % 9), 90, 80.5 + (i % 9), 90.5]);
  if (over) s.exit = { kind: 'medical', reason: 'Medical pull: a test.', minute: 5000 };
  return s;
};

const GAMES = [['2D', () => import('../src/ui/save'), 'holdout'], ['3D', () => import('../3d/src/save3d'), 'holdout3d']] as const;

describe.each(GAMES)('%s saves on a full device', (_n, load, prefix) => {
  it('let go of finished challenges, the longest ago first, never of one still going', async () => {
    const { writeSave, loadSave, rememberChallenge } = await load();
    const left = () => [...store.keys()].filter((k) => k.startsWith(`${prefix}.save.v1.`)).map((k) => k.slice(prefix.length + 9));
    rememberChallenge('still-going', 'x');
    writeSave(run('still-going', false));
    // Week after week of finished challenges, until the device takes no more.
    let weeks = 0;
    for (; weeks < 100 && used() < LIMIT * 0.93; weeks++) { rememberChallenge(`week-${weeks}`, 'x'); writeSave(run(`week-${weeks}`, true)); }
    expect(weeks).toBeGreaterThan(2);
    // A practice run that keeps growing is still saved.
    const s = run(undefined, false, 9000);
    writeSave(s);
    expect(loadSave()?.inputs?.length).toBe(s.inputs!.length);
    expect(left()).toContain('still-going');
    expect(left()).toContain(`week-${weeks - 1}`);
    expect(left()).not.toContain('week-0');
  });
});

describe.each(GAMES)('%s: a run belongs to the tab that opened it last', (_n, load, prefix) => {
  afterEach(() => vi.unstubAllGlobals());
  const settle = () => new Promise((r) => setTimeout(r, 0));
  /** Locks as browsers have them: taking one over turns down whoever held it. Or, where storage is blocked, turning everyone down. */
  const locks = (blocked = false) => {
    const held = new Map<string, (e: DOMException) => void>();
    vi.stubGlobal('navigator', { locks: { request: (name: string) => new Promise((_, no) => {
      if (blocked) { no(new DOMException('Access to the Locks API is denied in this context.', 'SecurityError')); return; }
      held.get(name)?.(new DOMException('stolen', 'AbortError')); held.set(name, no);
    }) } });
    return { another: (name: string) => held.get(name)?.(new DOMException('stolen', 'AbortError')), names: () => [...held.keys()] };
  };
  it('and the older tab is told, for the run it has open', async () => {
    const { holdRun } = await load(), l = locks(), lost = vi.fn();
    holdRun('week-1', () => lost('first')); holdRun('week-1', () => lost('again')); // opened twice in this same tab: still ours
    await settle();
    expect(lost).not.toHaveBeenCalled();
    expect(l.names()).toEqual([`${prefix}.save.v1.week-1`]);
    l.another(`${prefix}.save.v1.week-1`);
    await settle();
    expect(lost.mock.calls).toEqual([['again']]);
  });
  it('but a browser with storage blocked, or without locks, plays on', async () => {
    const { holdRun } = await load(), lost = vi.fn();
    locks(true);
    holdRun(undefined, lost); await settle();
    vi.stubGlobal('navigator', {});
    holdRun(undefined, lost); await settle();
    expect(lost).not.toHaveBeenCalled();
  });
});
