import { describe, it, expect, beforeAll, vi } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type GameState } from '../src/sim/state';
import { SIM_VERSION } from '../src/sim/version';
import { pickSave, StaleRunError } from '../src/net/backend';
import { STRATEGY_KITS } from './bot';

beforeAll(() => {
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  g.window ??= globalThis;
  const m = new Map<string, string>();
  g.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
});
const clone = (s: GameState) => JSON.parse(JSON.stringify(s)) as GameState;
const D = 86_400_000;

/** Issue #27: follow-ups to the two-device fix (#26). */
describe('two devices, edge cases (#27)', () => {
  it('1. a run carried across a rules update, with a lagging server save, gives a clear error instead of a copy that will be refused', () => {
    const g = new Game(newGame('i27', 1, STRATEGY_KITS.fisher));
    g.s.inputs![0] = ['v', SIM_VERSION - 1]; // started on the old rules
    g.realTick(100, false); g.realTick(100, true);
    g.s.inputs!.push(['v', SIM_VERSION]); // continued after the update
    const lagging = { ...clone(g.s), inputsSent: g.s.inputs!.length };
    g.realTick(100, false); g.realTick(100, true);
    const log = { kit: g.s.kit, inputs: g.s.inputs! };
    expect(() => pickSave(null, lagging, log)).toThrow(StaleRunError);
    expect(() => pickSave(null, lagging, log)).toThrow(/device you last played it on/);
    // A save that is level with the log still works.
    expect(pickSave(null, { ...clone(g.s), inputsSent: g.s.inputs!.length }, log)!.minute).toBe(g.s.minute);
  });

  it('2. a server save with as many entries as the log can still lag it: the run goes on from where the log ends', () => {
    const g = new Game(newGame('i27', 2, STRATEGY_KITS.fisher));
    g.realTick(300, false);
    const n = g.s.inputs!.length;
    const server = { ...clone(g.s), inputsSent: n }; // saved at this point...
    g.realTick(300, false); // ...then the standing-still entry grew, the log upload worked and the save upload failed
    expect(g.s.inputs!.length).toBe(n);
    expect(server.minute).toBeLessThan(g.s.minute);
    const pick = pickSave(null, server, { kit: g.s.kit, inputs: g.s.inputs! })!;
    expect(pick.minute).toBe(g.s.minute);
  });

  it('3. a failed log fetch is an error, not "no log" (which would drop the inputs)', async () => {
    const { SupabaseBackend } = await import('../src/net/supabase');
    const b = Object.create(SupabaseBackend.prototype) as InstanceType<typeof SupabaseBackend>;
    const save = { inputsSent: 5 };
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { save }, error: null }) };
    Object.assign(b, { sb: { from: () => q }, uid: Promise.resolve('u1') });
    b.runLog = async () => { throw new Error('network down'); };
    await expect(b.myRun('code')).rejects.toThrow(/network down/);
  });

  it('4. a copy that was refused never posts to the feed or leaves the run', async () => {
    const { LocalBackend } = await import('../src/net/local');
    const { ChallengeSession } = await import('../src/ui/online');
    localStorage.clear();
    const b = new LocalBackend();
    const c = await b.createChallenge('Week', Date.now() - 8 * D, false); // already past its deadline
    const me = await b.join(c.code, 'Ann');
    const st = newGame(c.seedText, me.slot, STRATEGY_KITS.fisher, 'Ann');
    st.challenge = c.code;
    const g = new Game(st);
    g.realTick(300, false);
    const ss = new ChallengeSession(b, c, me, g);
    ss.refused = true;
    const post = vi.spyOn(b, 'postEvent');
    const claim = vi.spyOn(b, 'claimWin');
    await ss.post('info', 'hello');
    ss.checkWin();
    await ss.refresh();
    expect(ss.applyLimits()).toMatch(/another device/);
    expect(g.s.exit).toBeFalsy();
    g.s.exit = { kind: 'medical', reason: 'Medical pull: test', minute: g.s.minute } as GameState['exit'];
    ss.onExit();
    expect(post).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
    ss.close();
  });
});
