/**
 * A device whose own clock is hours off: set ahead for some other game, or never set right after a journey.
 * Challenges start and end by the server's clock, and so does the hour that a sign-in is good for.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serverClock } from '../src/net/backend';
import { LocalBackend } from '../src/net/local';
import { SupabaseBackend } from '../src/net/supabase';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { ChallengeSession } from '../src/ui/online';
import { STRATEGY_KITS } from './bot';

const H = 3_600_000, KEY = 'sb-project-auth-token';
const store = new Map<string, string>();
/** How far this device's clock is ahead of the server's. */
let off: number;
let renewals: number;
const server = () => Date.now() - off;

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const session = () => {
  const now = Math.floor(server() / 1000), expires_at = now + 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'me', iat: now, exp: expires_at, role: 'authenticated' })}.sig`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at, user: { id: 'me', aud: 'authenticated', role: 'authenticated', is_anonymous: true } };
};
const answer = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

function device(ahead: number) {
  off = ahead; renewals = 0; serverClock.ahead = 0;
  vi.useFakeTimers({ now: Date.parse('2026-12-20T12:00:00Z') + ahead });
  return new SupabaseBackend('https://project.example', 'key');
}

beforeEach(() => {
  store.clear();
  const g = globalThis as Record<string, unknown>;
  g.window ??= globalThis;
  g.addEventListener ??= () => {}; g.removeEventListener ??= () => {}; g.dispatchEvent ??= () => true;
  g.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  // Signs people in for an hour by its own clock, and turns away a sign-in whose hour is up, as the real one does.
  vi.stubGlobal('fetch', async (u: RequestInfo | URL, init?: RequestInit) => {
    if (String(u).includes('grant_type=refresh_token')) { renewals++; return answer(200, session()); }
    if (String(u).includes('/auth/')) return answer(200, session());
    const date = { date: new Date(server()).toUTCString() };
    if (init?.method === 'POST') return answer(201, JSON.parse(String(init.body)), date);
    const token = new Headers(init?.headers).get('Authorization')!.split('.')[1];
    return JSON.parse(atob(token)).exp * 1000 < server() ? answer(401, { code: 'PGRST303', message: 'JWT expired' }, date) : answer(200, [], date);
  });
});
afterEach(() => { serverClock.ahead = 0; vi.useRealTimers(); vi.unstubAllGlobals(); delete (globalThis as Record<string, unknown>).document; });

describe("a sign-in's hour", () => {
  it.each([['three hours ahead', 3 * H], ['right', 0], ['three hours behind', -3 * H]])('is an hour on a clock that is %s', async (_what, ahead) => {
    const b = device(ahead);
    await b.userId();
    for (let i = 0; i < 6; i++) await b.players('frost-raven');
    expect(renewals).toBe(0); // with every call it was: the server allows only so many, and then the player was signed out for good
    for (let h = 0; h < 5; h++) {
      await vi.advanceTimersByTimeAsync(H);
      expect(await b.players('frost-raven')).toEqual([]); // not "JWT expired"
    }
    expect(renewals).toBe(5);
  });

  it('is renewed when the server says it is over, whatever this device thinks', async () => {
    const b = device(0);
    // Signed in by a clock that was a day ahead, and has been put right since.
    store.set(KEY, JSON.stringify({ ...session(), access_token: `x.${b64({ sub: 'me', exp: server() / 1000 - 60 })}.sig`, expires_at: server() / 1000 + 86400 }));
    expect(await b.players('frost-raven')).toEqual([]);
    expect(renewals).toBe(1);
  });
});

describe("a challenge's week", () => {
  it("goes by the server's clock", async () => {
    for (const [ahead, near] of [[3 * H, 1000], [-26 * H, 1000], [0, 0], [20_000, 20_000]]) { // a few seconds out is only the time an answer takes
      const b = device(ahead);
      await b.userId(); await b.players('frost-raven');
      expect(Math.abs(serverClock.now() - server())).toBeLessThanOrEqual(near);
    }
  });

  it('starts when its host meant, on a wrong clock too', async () => {
    for (const ahead of [3 * H, 0, -3 * H]) {
      const b = device(ahead);
      const now = await b.createChallenge('Now', Date.now(), true), later = await b.createChallenge('In two hours', Date.now() + 2 * H, true);
      expect(Math.abs(now.startsAt - server())).toBeLessThanOrEqual(1000);
      expect(Math.abs(later.startsAt - server() - 2 * H)).toBeLessThanOrEqual(1000);
      expect(later.endsAt - later.startsAt).toBe(168 * H);
    }
  });

  it("isn't over for a run because a device's clock says so", async () => {
    vi.useRealTimers();
    const b = new LocalBackend();
    const c = await b.createChallenge('Week', Date.now() - 167 * H, false); // an hour to go
    const me = await b.join(c.code, 'Ann');
    const st = newGame(c.seedText, me.slot, STRATEGY_KITS.fisher, 'Ann');
    const g = new Game(st), s = new ChallengeSession(b, c, me, g);
    await vi.waitFor(() => expect(s.players.length).toBe(1));
    g.realTick(60, false);
    const wrong = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3 * H);
    serverClock.ahead = -3 * H;
    expect(s.applyLimits()).toBeNull();
    expect(g.s.exit).toBeFalsy();
    wrong.mockRestore(); s.close();
  });
});
