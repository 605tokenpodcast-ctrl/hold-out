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

import { judge, replay, setupOf } from '../src/sim/replay';
import { playBot, STRATEGY_KITS, walker } from './bot';
import type { Input } from '../src/sim/state';

describe('issue #17: replays check the kit and how you got around', () => {
  const kit = STRATEGY_KITS.fisher;
  const fresh = (seed = 'walk17') => new Game(newGame(seed, 1, kit));
  const claimOf = (g: Game) => ({ status: g.s.exit?.kind ?? 'in', survivedMin: g.survivedMinutes(), weightLost: Math.round((g.s.survivor.startWeight - g.s.survivor.weight) * 10) / 10 });
  /** Replays the log and says at which input it stopped. */
  const failsAt = (g: Game, inputs: Input[]) => replay(setupOf(g.s), inputs).failedAt;

  it('a kit the game would never let you pick is flagged', () => {
    const g = fresh();
    g.realTick(30, false);
    const big = [...kit, 'snare', 'bow', 'salt', 'cards'];
    expect(judge({ ...setupOf(g.s), kit: big }, g.s.inputs!, claimOf(g)).verdict).toBe('bad');
    expect(judge({ ...setupOf(g.s), kit: [...kit.slice(0, 9), 'axe'] }, g.s.inputs!, claimOf(g)).verdict).toBe('bad');
    expect(judge(setupOf(g.s), g.s.inputs!, claimOf(g)).verdict).toBe('ok');
  });

  it('time spent somewhere you never walked to is flagged', () => {
    const g = fresh();
    const [x, y] = [g.tx, g.ty];
    expect(failsAt(g, [['t', 30, 0, x, y]])).toBeNull();
    expect(failsAt(g, [['t', 30, 0, x + 3, y]])).toBe(0);                       // first input away from the drop point
    expect(failsAt(g, [['t', 30, 0, x, y], ['a', 'fish', 'Fish', x + 6.5, y + 0.5]])).toBe(1);
  });

  it('jumping tiles, walking on open water and outrunning the clock are flagged', () => {
    const g = fresh();
    const [x, y] = [g.tx, g.ty];
    expect(failsAt(g, [['e', x + 4, y, x + 4.5, y + 0.5]])).toBe(0);            // teleport
    // Find open water next to a walkable tile within a short walk.
    let land: [number, number] | null = null, water: [number, number] | null = null;
    for (let r = 1; r < 30 && !water; r++) for (let dy = -r; dy <= r && !water; dy++) for (let dx = -r; dx <= r && !water; dx++) {
      const lx = x + dx, ly = y + dy;
      if (!g.canWalk(lx, ly)) continue;
      for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g.tileAt(lx + ex, ly + ey) <= 1 && !g.canWalk(lx + ex, ly + ey)) { land = [lx, ly]; water = [lx + ex, ly + ey]; break; }
    }
    expect(water).not.toBeNull();
    const h = fresh();
    expect(walker(h)(land![0] + 0.5, land![1] + 0.5)).toBe(true);
    const honest = [...h.s.inputs!];
    expect(failsAt(h, honest)).toBeNull();
    expect(failsAt(h, [...honest, ['e', water![0], water![1], water![0] + 0.5, water![1] + 0.5]])).toBe(honest.length);
    // Pacing back and forth between two tiles with no time passing.
    const nx = g.canWalk(x + 1, y) ? x + 1 : x - 1;
    const dash: Input[] = [];
    for (let i = 0; i < 20; i++) dash.push(i % 2 ? ['e', x, y, x + 0.5, y + 0.5] : ['e', nx, y, nx + 0.5, y + 0.5]);
    expect(failsAt(g, dash)).not.toBeNull();
    // The same steps with walking time in between are fine.
    const paced: Input[] = [];
    for (let i = 0; i < 20; i++) { paced.push(dash[i]); paced.push(['t', 1, 1, i % 2 ? x : nx, y]); }
    expect(failsAt(g, paced)).toBeNull();
  });

  it('re-entering the tile you load in on is fine, and honest bot runs still check out', () => {
    const g = fresh();
    expect(failsAt(g, [['e', g.tx, g.ty, g.s.x, g.s.y], ['t', 10, 0, g.tx, g.ty]])).toBeNull();
    const r = playBot('walk17-bot', 2, STRATEGY_KITS.trapper, 15);
    expect(judge(setupOf(r.game.s), r.game.s.inputs!, claimOf(r.game)).verdict).toBe('ok');
  });
});

import { challengeSeed, practiceSeed, shownCode } from '../src/net/backend';
import { LocalBackend } from '../src/net/local';

describe('issue #18: practice can\'t rehearse an online challenge', () => {
  const kit = STRATEGY_KITS.fisher;
  const claimOf = (g: Game) => ({ status: g.s.exit?.kind ?? 'in', survivedMin: g.survivedMinutes(), weightLost: Math.round((g.s.survivor.startWeight - g.s.survivor.weight) * 10) / 10 });
  const sameForest = (a: string, b: string, slot: number) => {
    const x = new Game(newGame(a, slot, kit)), y = new Game(newGame(b, slot, kit));
    return JSON.stringify(x.world.objects) === JSON.stringify(y.world.objects) && x.s.rng === y.s.rng;
  };

  it('new challenges get a seed that isn\'t the code', async () => {
    const info = await new LocalBackend().createChallenge('Week one', Date.now(), 7, false);
    expect(info.seedText).not.toBe(info.code);
    expect(info.seedText.startsWith(info.code + '~')).toBe(true);
    expect(challengeSeed(info.code)).not.toBe(challengeSeed(info.code));
    expect(sameForest(practiceSeed(info.code), info.seedText, 4)).toBe(false);
  });

  it('a practice run with the code and drop point doesn\'t match the online run, old or new style', () => {
    const code = 'lynx-lake-123';
    for (const seedText of [code, challengeSeed(code)]) {
      expect(sameForest(practiceSeed(code), seedText, 4)).toBe(false);
      // The issue's repro: a practice log passed off as the online log no longer checks out.
      const r = playBot(practiceSeed(code), 4, kit, 8);
      r.game.leave('evac', 'test');
      expect(judge({ seedText, slot: 4, kit, name: 'Rival', challenge: code }, r.game.s.inputs!, claimOf(r.game)).verdict).toBe('bad');
    }
  });

  it('old-style challenges (seed = code) still play and replay exactly as before', () => {
    const code = 'loon-bay-456';
    const r = playBot(code, 2, kit, 8);
    r.game.s.challenge = code;
    r.game.leave('evac', 'test');
    expect(judge({ seedText: code, slot: 2, kit, name: 'Sam', challenge: code }, r.game.s.inputs!, claimOf(r.game)).verdict).toBe('ok');
  });

  it('screens show the challenge code online and the typed code in practice, never the online seed', () => {
    expect(shownCode({ challenge: 'pike-cove-300', seedText: 'pike-cove-300~abc123' })).toBe('pike-cove-300');
    expect(shownCode({ seedText: practiceSeed('otter-pond-77') })).toBe('otter-pond-77');
    expect(shownCode({ seedText: 'old-practice-12' })).toBe('old-practice-12');
  });
});
