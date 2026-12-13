import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type GameState } from '../src/sim/state';
import { STRATEGY_KITS } from './bot';

beforeAll(() => {
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  g.window ??= globalThis;
  const m = new Map<string, string>();
  g.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
});
const D = 86_400_000;
const clone = (s: GameState) => JSON.parse(JSON.stringify(s)) as GameState;

/** Issue #26: one online run played on two devices (phone and PC). */
describe('two devices, one run (#26)', () => {
  async function setup() {
    const { LocalBackend } = await import('../src/net/local');
    const { ChallengeSession } = await import('../src/ui/online');
    const { pickSave } = await import('../src/net/backend');
    localStorage.clear();
    const b = new LocalBackend();
    const c = await b.createChallenge('Week', Date.now() - D, 7, false);
    const me = await b.join(c.code, 'Ann');
    const play = (s: GameState) => { const g = new Game(s); return { g, ss: new ChallengeSession(b, c, me, g) }; };
    // Device A plays the first part and uploads it; its own copy stays on A.
    const st = newGame(c.seedText, me.slot, STRATEGY_KITS.fisher, 'Ann');
    st.challenge = c.code;
    const A = play(st);
    A.g.realTick(300, false);
    await A.ss.report(true);
    const deviceA = clone(A.g.s);
    A.ss.close();
    // Device B has no copy of its own: it picks up the server's and plays on.
    const first = await b.myRun(c.code);
    const fromServer = pickSave(null, first.save, first.log)!;
    expect(fromServer.minute).toBe(deviceA.minute);
    const B = play(fromServer);
    B.g.realTick(200, false); B.g.realTick(200, true); // two entries: standing then walking
    await B.ss.report(true);
    B.ss.close();
    return { b, c, me, play, pickSave, deviceA, bMinute: B.g.s.minute, bLog: B.g.s.inputs!.length };
  }

  it('back on device A, Play continues from the server copy and uploads are accepted', async () => {
    const { b, c, play, pickSave, deviceA, bMinute } = await setup();
    const run = await b.myRun(c.code);
    const pick = pickSave(clone(deviceA), run.save, run.log)!;
    expect(pick.minute).toBe(bMinute);
    const A = play(pick);
    A.g.realTick(200, false);
    await A.ss.report(true);
    expect(A.ss.refused).toBe(false);
    expect((await b.runLog(c.code, (await b.userId())))!.inputs).toEqual(A.g.s.inputs);
    expect(A.ss.applyLimits()).toBeNull();
    A.ss.close();
  });

  it('a device that is ahead of the server keeps its own copy', async () => {
    const { b, c, play, pickSave } = await setup();
    const run = await b.myRun(c.code);
    const B = play(pickSave(null, run.save, run.log)!);
    B.g.realTick(100, false); // played on, not uploaded yet
    const local = clone(B.g.s);
    B.ss.close();
    expect(pickSave(local, (await b.myRun(c.code)).save, run.log)).toBe(local);
  });

  it('an old copy played anyway is refused: the good server save stays and the player is told', async () => {
    const { b, c, play, deviceA, bMinute, bLog } = await setup();
    const before = await b.myRun(c.code);
    const board = (await b.players(c.code))[0];
    const A = play(clone(deviceA)); // e.g. Play was pressed while the server couldn't be reached
    A.g.realTick(200, false);
    await A.ss.report(true);
    expect(A.ss.refused).toBe(true);
    const after = await b.myRun(c.code);
    expect(after.save!.inputsSent).toBe(bLog); // not overwritten with "no usable log"
    expect(after.save!.minute).toBe(bMinute);
    expect(after.log!.inputs).toEqual(before.log!.inputs);
    const now = (await b.players(c.code))[0];
    expect([now.survivedMin, now.weightLost, now.status]).toEqual([board.survivedMin, board.weightLost, board.status]); // A's numbers don't reach the board
    const msg = A.ss.applyLimits();
    expect(msg).toMatch(/another device/);
    expect(A.g.maxMinute).toBe(A.g.s.minute); // the clock stops: nothing more can be saved online
    A.ss.close();
  });

  it('an old copy is caught by the first ordinary report, before it can report anything', async () => {
    const { b, c, play, deviceA } = await setup();
    const board = (await b.players(c.code))[0];
    const A = play(clone(deviceA));
    A.g.realTick(50, false);
    expect(await A.ss.report()).toBe(false);
    expect(A.ss.refused).toBe(true);
    expect((await b.players(c.code))[0].weightLost).toBe(board.weightLost);
    A.ss.close();
  });

  it('a server save that lags its log is rebuilt from the log', async () => {
    const { b, c, pickSave, deviceA, bMinute, bLog } = await setup();
    const run = await b.myRun(c.code);
    const lagging = { ...clone(run.save!), minute: deviceA.minute, inputsSent: 2 }; // e.g. the last save upload failed
    const pick = pickSave(clone(deviceA), lagging, run.log)!;
    expect(pick.minute).toBe(bMinute);
    expect(pick.inputs!.length).toBe(bLog);
    expect(pick.inputsSent).toBe(bLog);
  });
});
