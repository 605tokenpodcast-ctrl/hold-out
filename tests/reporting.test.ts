/**
 * Getting a run to the server over a real network: calls take time, fail, and can overtake each other.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { LocalBackend } from '../src/net/local';
import { ChallengeSession, boardHtml } from '../src/ui/online';
import { pickSave, type PlayerRow } from '../src/net/backend';
import { STRATEGY_KITS } from './bot';

const D = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  g.window ??= globalThis;
  g.dispatchEvent ??= () => true;
  const m = new Map<string, string>();
  g.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
});
beforeEach(() => localStorage.clear());

/** The pretend server at the far end of a phone's connection. */
class FarBackend extends LocalBackend {
  /** Nothing gets through. */
  down = false;
  /** These calls fail, the rest work. */
  failing = new Set<string>();
  /** How long the next uploads of the log take to arrive, in order. */
  trips: number[] = [];
  log: string[] = [];
  private async trip(what: string, ms = 1) {
    this.log.push(what);
    await sleep(ms);
    if (this.down || this.failing.has(what)) throw new Error('Failed to fetch');
  }
  async players(code: string) { await this.trip('players'); return super.players(code); }
  async sendInputs(...a: Parameters<LocalBackend['sendInputs']>) { await this.trip('sendInputs', this.trips.shift()); return super.sendInputs(...a); }
  async report(...a: Parameters<LocalBackend['report']>) { await this.trip('report'); return super.report(...a); }
  async saveGame(...a: Parameters<LocalBackend['saveGame']>) { await this.trip('saveGame'); return super.saveGame(...a); }
  async postEvent(...a: Parameters<LocalBackend['postEvent']>) { await this.trip('postEvent'); return super.postEvent(...a); }
}

async function setup() {
  const b = new FarBackend();
  const c = await b.createChallenge('Week', Date.now() - D, false);
  const me = await b.join(c.code, 'Ann');
  const st = newGame(c.seedText, me.slot, STRATEGY_KITS.fisher, 'Ann');
  st.challenge = c.code;
  const g = new Game(st);
  const open = (row: PlayerRow = me) => new ChallengeSession(b, c, row, g);
  const row = async () => (await b.players(c.code))[0];
  return { b, c, me, g, open, row };
}
const settle = () => sleep(60);

describe('the end of a run', () => {
  it('goes up once the network is back, while the end screen is still open', async () => {
    const { b, c, me, g, open, row } = await setup();
    const ss = open();
    g.realTick(300, false);
    await ss.report(true);
    g.realTick(300, true);
    b.down = true;
    g.leave('medical', 'Medical pull: a test.');
    ss.onExit();
    await settle();
    b.down = false;
    expect((await row()).status).toBe('in');
    await ss.refresh(); // the 30-second poll
    await settle();
    expect(await row()).toMatchObject({ status: 'medical', survivedMin: g.survivedMinutes() });
    expect((await b.runLog(c.code, me.userId))!.inputs).toEqual(g.s.inputs);
    ss.close();
  });

  it('sends the rest of the log again if only the result got through, or everyone would see a run that does not check out', async () => {
    const { b, c, me, g, open, row } = await setup();
    const ss = open();
    g.realTick(300, false);
    await ss.report(true);
    g.realTick(300, true);
    b.failing.add('sendInputs');
    g.leave('medical', 'Medical pull: a test.');
    ss.onExit();
    await settle();
    expect((await row()).status).toBe('medical');
    b.failing.clear();
    await ss.refresh();
    await settle();
    expect((await b.runLog(c.code, me.userId))!.inputs).toEqual(g.s.inputs);
    // And that's that: with everything up, nothing more is sent.
    b.log.length = 0;
    await ss.refresh(); await ss.refresh(); await settle();
    expect(b.log.filter((x) => x !== 'players')).toEqual([]);
    ss.close();
  });

  it('is told to the others once, however often the result is opened again', async () => {
    const { b, c, g, open, row } = await setup();
    const ss = open();
    await sleep(5);
    g.realTick(300, false);
    g.leave('medical', 'Medical pull: a test.');
    ss.onExit();
    await settle();
    ss.close();
    for (let i = 0; i < 2; i++) { const again = open(await row()); again.onExit(); await settle(); again.close(); }
    expect((await b.events(c.code)).filter((e) => e.kind === 'exit').length).toBe(1);
  });

  it('shows a pulled player who won as the winner on their own board', async () => {
    const { b, c, g, open } = await setup();
    const db = JSON.parse(localStorage.getItem('holdout.localdb')!);
    db.players[c.code].push({ ...db.players[c.code][0], userId: 'bob', name: 'Bob', slot: 1, survivedMin: 10 });
    localStorage.setItem('holdout.localdb', JSON.stringify(db));
    const ss = open();
    g.realTick(3000, false);
    g.leave('medical', 'Medical pull: a test.');
    ss.onExit();
    await settle();
    const db2 = JSON.parse(localStorage.getItem('holdout.localdb')!);
    db2.players[c.code][1].status = 'medical'; // Bob is out too, with less: Ann has won
    localStorage.setItem('holdout.localdb', JSON.stringify(db2));
    await ss.refresh();
    await settle();
    expect((await b.players(c.code)).find((p) => p.name === 'Ann')!.status).toBe('won');
    expect(ss.myRow().status).toBe('won');
    const html = boardHtml(c, ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x)), [], ss.me.userId);
    expect(html).toContain('Winner');
    expect(html).not.toContain('the next time anyone opens');
    ss.close();
  });

  it('waits for the log to land before checking the run on the end screen', async () => {
    const { b, c, g, open } = await setup();
    const ss = open();
    g.realTick(300, false);
    await ss.report(true);
    g.realTick(300, true);
    b.trips = [40];
    g.leave('medical', 'Medical pull: a test.');
    ss.onExit();
    const board = () => boardHtml(c, [ss.myRow()], [], ss.me.userId, b);
    const seen = [board()];
    for (let i = 0; i < 12; i++) { await sleep(20); seen.push(board()); }
    expect(seen.filter((h) => h.includes('vbadge bad'))).toEqual([]);
    expect(seen.at(-1)).toContain('vbadge ok');
    ss.close();
  });
});

describe('uploads', () => {
  it('never overtake each other: a slow one followed by the one sent as the page is hidden', async () => {
    const { b, c, me, g, open } = await setup();
    const ss = open();
    g.realTick(300, false);
    b.trips = [40, 1];
    const first = ss.report();
    g.realTick(300, true); g.realTick(300, false);
    await Promise.all([first, ss.report(true)]);
    expect(ss.refused).toBe(false); // or the game stops with "Your run went on from another device"
    expect((await b.runLog(c.code, me.userId))!.inputs).toEqual(g.s.inputs);
    ss.close();
  });

  it('go once when the page is hidden and then goes: the browser says so twice', async () => {
    const { b, g, open } = await setup();
    const ss = open();
    await sleep(20);
    g.realTick(300, false);
    b.log.length = 0;
    await Promise.all([ss.report(true), ss.report(true)]); // visibilitychange, pagehide
    expect(b.log.filter((x) => x !== 'players')).toEqual(['sendInputs', 'report', 'saveGame']);
    g.realTick(60, false);
    await ss.report(true); // and there is something new to send the next time
    expect(b.log.filter((x) => x === 'saveGame').length).toBe(2);
    ss.close();
  });

  it('all leave at once when the page is going: it gets no second turn, and a result without its moves reads as a cheat', async () => {
    const { b, g, open } = await setup();
    const ss = open();
    await sleep(20);
    g.realTick(300, false);
    b.log.length = 0;
    b.trips = [1e6]; // the answer comes after the tab is gone
    void ss.report(true, true);
    await Promise.resolve();
    expect(b.log).toEqual(['sendInputs', 'report']);
    ss.close();
  });

  it('of what the player did go up with every report, so the board has the moves behind its days, in few rows', async () => {
    const { b, c, me, g, open } = await setup();
    const ss = open();
    await ss.report(true);
    const starts = new Set<number>();
    const send = b.sendInputs.bind(b);
    b.sendInputs = (code, start, ...rest) => { starts.add(start); return send(code, start, ...rest); };
    const later = async () => { // 20 seconds on
      b.log.length = 0;
      (ss as unknown as { lastReport: number }).lastReport = 0;
      await ss.report();
      return b.log.filter((x) => x !== 'players');
    };
    for (let k = 0; k < 20; k++) {
      for (let i = 0; i < 30; i++) g.s.inputs!.push(['e', 80 + (i % 9), 90, 80.5 + (i % 9), 90.5]);
      g.s.survivor.weight -= 0.1; // something the board shows
      expect(await later()).toEqual(['sendInputs', 'report']); // the save itself keeps for later
      expect((await b.runLog(c.code, me.userId))!.inputs).toEqual(g.s.inputs);
    }
    expect([...starts]).toEqual([0, 200, 400]); // 601 moves in 20 calls: three rows
    // Nobody at the keys: the days still count, but the log is left alone, for the run may have gone on elsewhere.
    g.realTick(30, false);
    await later();
    g.realTick(30, false);
    expect(await later()).toEqual(['report']);
    ss.close();
  });

  it('leave a run where the next device can pick it up, and the device in use keeps it', async () => {
    const { b, c, me, g, open } = await setup();
    const desk = open();
    const soon = (ss: ChallengeSession) => { (ss as unknown as { lastReport: number }).lastReport = 0; return ss.report(); };
    await desk.report();
    g.realTick(200, true); g.realTick(300, false); // eight hours into the first day
    await soon(desk);
    const run = await b.myRun(c.code);
    const phoneRun = new Game(pickSave(null, run.save, run.log)!);
    expect(phoneRun.s.minute).toBe(g.s.minute); // not back at the start of the day
    const phone = new ChallengeSession(b, c, me, phoneRun);
    await sleep(20);
    g.realTick(30, false); // the game on the desk is still running
    await soon(desk);
    phoneRun.realTick(20, true); phoneRun.realTick(20, false);
    await soon(phone);
    expect(phone.refused).toBe(false);
    await desk.report(true);
    expect(desk.refused).toBe(true);
    desk.close(); phone.close();
  });

  it('of a long stretch without signal go in parts the server takes', async () => {
    const { b, c, me, g, open } = await setup();
    const ss = open();
    g.realTick(300, false);
    await ss.report(true);
    // An hour and more of walking: 45,000 steps, and the server takes 20,000 inputs or 1 MB at a time.
    for (let i = 0; i < 45_000; i++) g.s.inputs!.push(['e', 80 + (i % 9), 90, 80.5 + (i % 9), 90.50390625]);
    await ss.report(true);
    expect((await b.runLog(c.code, me.userId))!.inputs).toEqual(g.s.inputs);
    expect(g.s.inputsSent).toBe(g.s.inputs!.length);
    ss.close();
  });

  it('and carry on when the answer to one of them is lost: the server is further on than the device knows, but it is the same run', async () => {
    const { b, c, me, g, open } = await setup();
    const ss = open();
    await sleep(20);
    for (let i = 0; i < 18_000; i++) g.s.inputs!.push(['e', 80 + (i % 9), 90, 80.5 + (i % 9), 90.50390625]);
    let n = 0;
    const send = b.sendInputs.bind(b);
    b.sendInputs = async (...a) => { await send(...a); if (++n === 2) throw new Error('Failed to fetch'); };
    await ss.report(true);
    for (let i = 0; i < 6; i++) g.s.inputs!.push(['e', 70 + i, 90, 70.5 + i, 90.5]);
    await ss.report(true);
    expect(ss.refused).toBe(false);
    expect((await b.runLog(c.code, me.userId))!.inputs).toEqual(g.s.inputs);
    ss.close();
  });

  it('go on from what the server has when it has less than this device thought', async () => {
    const { b, c, me, g, open } = await setup();
    const ss = open();
    g.realTick(300, false); g.realTick(300, true); g.realTick(300, false);
    await ss.report(true);
    // Two uploads that crossed on the way (before they went one at a time) could leave the server the shorter one.
    const db = JSON.parse(localStorage.getItem('holdout.localdb')!);
    db.players[c.code][0].inputs.length = 2;
    localStorage.setItem('holdout.localdb', JSON.stringify(db));
    for (let i = 0; i < 2; i++) { g.realTick(300, i === 0); await ss.report(true); }
    expect((await b.runLog(c.code, me.userId))!.inputs).toEqual(g.s.inputs);
    ss.close();
  });
});

describe('a result with nothing to back it up', () => {
  const claim = async (log: unknown[] | null) => {
    const b = new FarBackend();
    const c = await b.createChallenge('Week', Date.now() - D, false);
    const me = await b.join(c.code, 'Mal');
    if (log) await b.sendInputs(c.code, 0, log as never, STRATEGY_KITS.fisher);
    await b.report(c.code, { status: 'medical', exitReason: 'x', survivedMin: 60 * 1440, weightLost: 1, fish: 9 });
    const row = (await b.players(c.code))[0];
    let asked = 0;
    const runLog = b.runLog.bind(b);
    b.runLog = (...a) => { asked++; return runLog(...a); };
    const board = () => boardHtml(c, [row], [], me.userId, b);
    board();
    for (let i = 0; i < 5; i++) { await sleep(30); board(); }
    return { html: board(), asked };
  };
  it('is marked: no moves were ever sent', async () => {
    expect((await claim(null)).html).toContain('vbadge bad');
  });
  it('is marked, and asked for once: moves that make no sense', async () => {
    const r = await claim([['v', 29], null, 7]);
    expect(r.html).toContain('vbadge bad');
    expect(r.asked).toBe(1);
  });
  it('is marked: a drop point the game doesn\'t have, which is a set of dice of one\'s own choosing', async () => {
    const { c, me, b } = await setup();
    const st = newGame(c.seedText, 4711, STRATEGY_KITS.fisher, 'Ann');
    st.challenge = c.code;
    const g = new Game(st);
    g.realTick(300, false);
    g.leave('medical', 'Medical pull: a test.');
    await b.sendInputs(c.code, 0, g.s.inputs!, g.s.kit);
    const row: PlayerRow = { ...me, slot: 4711, status: 'medical', survivedMin: 300, weightLost: Math.round((g.s.survivor.startWeight - g.s.survivor.weight) * 10) / 10 };
    boardHtml(c, [row], [], me.userId, b);
    await sleep(60);
    expect(boardHtml(c, [row], [], me.userId, b)).toContain('vbadge bad');
  });
  it('is looked at again a minute later, and not for ever: the last moves can land after the result', async () => {
    const { b, c, me, g } = await setup();
    const real = Date.now;
    let ahead = 0;
    Date.now = () => real() + ahead;
    try {
      g.realTick(300, false); g.realTick(60, true); g.realTick(30, false);
      const inputs = g.s.inputs!;
      await b.sendInputs(c.code, 0, inputs.slice(0, 2), g.s.kit);
      const row: PlayerRow = { ...me, status: 'won', survivedMin: g.survivedMinutes(), weightLost: Math.round((g.s.survivor.startWeight - g.s.survivor.weight) * 10) / 10 };
      let asked = 0;
      const runLog = b.runLog.bind(b);
      b.runLog = (...a) => { asked++; return runLog(...a); };
      const look = async () => { boardHtml(c, [row], [], me.userId, b); await sleep(60); return boardHtml(c, [row], [], me.userId, b); };
      expect(await look()).toContain('vbadge bad');
      for (let i = 0; i < 9; i++) { ahead += 61_000; expect(await look()).toContain('vbadge bad'); }
      expect(asked).toBe(4);
      // The same with the rest of the moves on their way.
      const late: PlayerRow = { ...row, weightLost: row.weightLost + 0.1 };
      const see = async () => { boardHtml(c, [late], [], me.userId, b); await sleep(60); return boardHtml(c, [late], [], me.userId, b); };
      expect(await see()).toContain('vbadge bad');
      await b.sendInputs(c.code, 1, inputs.slice(1), g.s.kit);
      ahead += 61_000;
      expect(await see()).toContain('vbadge ok');
    } finally { Date.now = real; }
  });
  it('is left alone for someone who never flew in', async () => {
    const b = new FarBackend();
    const c = await b.createChallenge('Week', Date.now() - D, false);
    const me = await b.join(c.code, 'Late');
    const row = { ...(await b.players(c.code))[0], status: 'evac' as const };
    boardHtml(c, [row], [], me.userId, b);
    await sleep(30);
    expect(boardHtml(c, [row], [], me.userId, b)).not.toContain('vbadge');
  });
});
