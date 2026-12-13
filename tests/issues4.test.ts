import { describe, it, expect, beforeAll } from 'vitest';
import type { Backend, ChallengeInfo, PlayerRow, Report } from '../src/net/backend';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';

beforeAll(() => {
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  g.window ??= globalThis;
  const m = new Map<string, string>();
  g.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
});
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A server that behaves like claim_win: it only settles from the rows it has. */
function mockServer(info: ChallengeInfo, rows: PlayerRow[], meId: string) {
  let failNextReport = false, staleClaim = false;
  const calls = { claims: 0 };
  const backend: Partial<Backend> = {
    kind: 'local',
    players: async () => rows.map((r) => ({ ...r })),
    events: async () => [],
    dayNotes: async () => [],
    report: async (_c: string, r: Report) => {
      if (failNextReport) { failNextReport = false; throw new Error('offline'); }
      const me = rows.find((x) => x.userId === meId)!;
      if (Date.now() >= info.endsAt) return;
      Object.assign(me, { status: r.status === 'won' ? 'in' : r.status, survivedMin: Math.max(me.survivedMin, r.survivedMin) });
    },
    saveGame: async () => {},
    sendInputs: async () => {},
    postEvent: async () => {},
    subscribe: () => () => {},
    claimWin: async () => {
      calls.claims++;
      if (staleClaim) { staleClaim = false; return false; } // the server saw old numbers and settled nothing
      const { decideWinners } = await import('../src/net/backend');
      const w = decideWinners(rows, Date.now(), info.startsAt, info.endsAt);
      for (const p of w) p.status = 'won';
      return w.some((p) => p.userId === meId);
    },
  };
  return { backend: backend as Backend, calls, failReport: () => { failNextReport = true; }, staleClaim: () => { staleClaim = true; } };
}

describe('issue #15: deadline and win settling', () => {
  const D = 86400000;
  const mk = (endsIn: number) => ({ code: 'c', name: 'C', seedText: 'c', startsAt: Date.now() - D, endsAt: Date.now() + endsIn, hostId: 'h', blind: false } as ChallengeInfo);
  const row = (userId: string, survivedMin: number, status: PlayerRow['status'], slot: number): PlayerRow =>
    ({ userId, name: userId, slot, status, exitReason: null, survivedMin, weightLost: 0, fish: 0, updatedAt: Date.now() });

  it('a claim that settled nothing (failed report) is retried, and the leader wins in the same session', async () => {
    const { ChallengeSession } = await import('../src/ui/online');
    const info = mk(3 * D);
    const rows = [row('me', 1000, 'in', 0), row('rival', 3000, 'medical', 1)];
    const srv = mockServer(info, rows, 'me');
    const g = new Game(newGame('c', 0, ['axe']));
    g.s.minute += 4000; // locally I'm past the rival
    const ss = new ChallengeSession(srv.backend, info, rows[0], g);
    srv.failReport();
    await ss.refresh(); for (let i = 0; i < 5; i++) await tick();
    expect(srv.calls.claims).toBe(0); // no claim against stale numbers
    expect(g.s.exit).toBeNull();
    srv.staleClaim();
    await ss.refresh(); for (let i = 0; i < 5; i++) await tick();
    expect(srv.calls.claims).toBe(1); // this claim settled nothing...
    expect(g.s.exit).toBeNull();
    await ss.refresh(); for (let i = 0; i < 5; i++) await tick();
    expect(srv.calls.claims).toBe(2); // ...so the next refresh asks again
    expect(g.s.exit?.kind).toBe('won');
    ss.close();
  });

  it('at the deadline, the leader whose earlier claim settled nothing still gets an exit', async () => {
    const { ChallengeSession } = await import('../src/ui/online');
    const info = mk(D);
    const rows = [row('me', 1000, 'in', 0), row('rival', 3000, 'medical', 1)];
    const srv = mockServer(info, rows, 'me');
    const g = new Game(newGame('c', 0, ['axe']));
    g.s.minute += 4000;
    const ss = new ChallengeSession(srv.backend, info, rows[0], g);
    srv.staleClaim();
    await ss.refresh(); for (let i = 0; i < 5; i++) await tick();
    expect(srv.calls.claims).toBe(1); // settled nothing
    info.endsAt = Date.now() - 1; // the week ends before the next refresh
    rows[0].survivedMin = 3500;  // a later heartbeat got through before the deadline
    ss.applyLimits();
    for (let i = 0; i < 5; i++) await tick();
    await ss.refresh(); for (let i = 0; i < 5; i++) await tick();
    ss.applyLimits();
    for (let i = 0; i < 5; i++) await tick();
    expect(g.s.exit?.kind).toBe('won');
    ss.close();
  });

  it('LocalBackend: at the deadline nobody stays out there, even with no possible winner', async () => {
    const { LocalBackend } = await import('../src/net/local');
    const b = new LocalBackend();
    const c = await b.createChallenge('Solo', Date.now() - 9 * D, 7, false);
    await b.join(c.code, 'Ann');
    expect((await b.players(c.code))[0].status).toBe('in');
    expect(await b.claimWin(c.code)).toBe(false);
    expect((await b.players(c.code)).map((p) => p.status)).toEqual(['evac']);
  });
});
