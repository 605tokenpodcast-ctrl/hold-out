/** Saves on this device when its storage fills up: a browser gives a site about 5 MB, for good. */
import { beforeEach, describe, expect, it } from 'vitest';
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

describe.each([['2D', () => import('../src/ui/save'), 'holdout'], ['3D', () => import('../3d/src/save3d'), 'holdout3d']] as const)('%s saves on a full device', (_n, load, prefix) => {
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
