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

describe('issue #16: field remedies, coals and salt', () => {
  const D = 1440;
  const fresh = () => {
    const g = new Game(newGame('rem', 2, ['axe', 'pot', 'knife']));
    g.s.inv.firstaid = 0; g.s.inv.water = 6; g.s.inv.pitch = 4; g.s.inv.bough = 10;
    return g;
  };
  const opt = (g: Game, id: string) => g.craftOptions().find((a) => a.id === id);
  it('an infected wound can\'t be cured in one sitting by stacking remedies', () => {
    const g = fresh();
    g.s.survivor.cut = 5000;
    for (let i = 0; i < 8; i++) { const a = opt(g, 'wash'); if (a && !a.disabled) a.run(); const p = opt(g, 'pitch-dress'); if (p && !p.disabled) p.run(); }
    expect(g.s.survivor.cut).toBeGreaterThan(1440); // still infected
    expect(opt(g, 'wash')!.disabled).toMatch(/12 hours/);
  });
  it('steady care twice a day clears an infection in about 2-3 days', () => {
    const g = fresh();
    g.s.survivor.cut = 5000;
    let days = 0;
    for (let half = 0; half < 12 && g.s.survivor.cut >= 0; half++) {
      g.s.inv.water = 6; g.s.inv.pitch = 4;
      for (const id of ['pitch-dress', 'wash', 'pitch-dress', 'wash']) { const a = opt(g, id); if (a && !a.disabled) a.run(); }
      if (g.s.survivor.cut < 0) break;
      const v = g.s.survivor; v.core = 98.6; v.hydration = 90; v.stomach = 2000; v.morale = 80;
      // Half a day passes; the wound keeps getting worse in the meantime.
      v.cut += 720; g.s.minute += 720; days += 0.5;
    }
    expect(g.s.survivor.cut).toBe(-1);
    expect(days).toBeGreaterThanOrEqual(1.5);
    expect(days).toBeLessThanOrEqual(3.5);
  });
  it('tea for a sick stomach works once every 12 hours', () => {
    const g = fresh();
    g.s.survivor.illnessMin = 3 * D;
    g.s.structures.push({ id: 1, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 300, lastCheck: g.s.minute });
    const tea = () => g.actionsHere().find((a) => a.id === 'tea')!;
    tea().run();
    const after = g.s.survivor.illnessMin;
    expect(tea().disabled).toMatch(/12 hours/);
    g.s.minute += 720;
    expect(tea().disabled).toBeUndefined();
    expect(after).toBeLessThan(3 * D);
  });
  it('cooking on coals is capped by the coals left', () => {
    const g = fresh();
    g.s.structures.push({ id: 1, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 0, coals: 60, lastCheck: g.s.minute });
    g.s.inv.meat_raw = 32000;
    const cook = g.actionsHere().find((a) => a.id === 'cook')!;
    expect(cook.minutes).toBeLessThanOrEqual(60);
    cook.run();
    expect(g.s.inv.meat_raw).toBeGreaterThan(20000); // most of it is still raw
    g.s.structures[0].coals = 5; g.s.inv.flour = 500;
    expect(g.actionsHere().find((a) => a.id === 'bannock')!.disabled).toMatch(/coals/);
  });
  it('salt stops slowing spoilage once it runs out', () => {
    const run = (salt: number) => {
      const g = new Game(newGame('salt', 1, ['axe', 'salt']));
      g.s.gear.salt = salt; g.s.inv.fish_raw = 10000;
      // A warm early day: advance to the next morning.
      g.s.survivor.stomach = 2000;
      g.realTick(D, false);
      return g.s.inv.fish_raw ?? 0;
    };
    expect(run(0)).toBeLessThan(run(3));
  });
});
