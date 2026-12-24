/**
 * Getting a run to the server over a real network: calls take time, fail, and can overtake each other.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { LocalBackend } from '../src/net/local';
import { ChallengeSession } from '../src/ui/online';
import type { PlayerRow } from '../src/net/backend';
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
});
