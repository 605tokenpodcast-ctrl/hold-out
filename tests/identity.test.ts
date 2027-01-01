/**
 * An anonymous player's whole claim to their run is the sign-in kept in this browser: lose it and the
 * run, its place on the board and the server's copy of the save belong to somebody nobody can be again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const URL_ = 'https://project.example';
const KEY = 'sb-project-auth-token';
const store = new Map<string, string>();

const jwt = (sub: string, exp: number) => {
  const b = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub, exp, role: 'authenticated', is_anonymous: true })}.sig`;
};
const session = (id: string, expiresIn: number) => {
  const expires_at = Math.floor(Date.now() / 1000) + expiresIn;
  return { access_token: jwt(id, expires_at), refresh_token: `refresh-${id}`, token_type: 'bearer', expires_in: 3600, expires_at, user: { id, aud: 'authenticated', role: 'authenticated', is_anonymous: true } };
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** 'down': nothing gets through. 'up': the server answers, and knows this player's refresh token. 'gone': it no longer does. */
let net: 'down' | 'up' | 'gone';
let signups: number;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-20T12:00:00Z') });
  store.clear();
  net = 'up'; signups = 0;
  const g = globalThis as Record<string, unknown>;
  g.window ??= globalThis;
  g.addEventListener ??= () => {}; g.removeEventListener ??= () => {};
  g.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  vi.stubGlobal('fetch', async (u: RequestInfo | URL) => {
    const url = String(u instanceof Request ? u.url : u);
    if (net === 'down') throw new TypeError('Failed to fetch');
    if (url.includes('grant_type=refresh_token')) return net === 'gone' ? json(400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }) : json(200, session('me', 3600));
    if (url.includes('/signup')) { signups++; return json(200, session('stranger', 3600)); }
    if (url.endsWith('/user')) return json(200, session('rival', 3600).user);
    return json(404, {});
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete (globalThis as Record<string, unknown>).document; });

/** Come back a day later: the saved sign-in's hour is long up, so it has to be renewed first. */
async function comeBack() {
  store.set(KEY, JSON.stringify(session('me', -86400)));
  const { SupabaseBackend } = await import('../src/net/supabase');
  return new SupabaseBackend(URL_, 'key');
}
/** The answer to "who am I", with every retry and wait in the library run through. */
async function ask(b: { userId(): Promise<string> }) {
  let out: { id?: string; error?: string } = {};
  void b.userId().then((id) => { out = { id }; }, (e) => { out = { error: String(e.message) }; });
  await vi.advanceTimersByTimeAsync(45_000);
  return out;
}

describe('coming back on a bad connection', () => {
  it('never swaps the player for a new one: the run is still theirs when the network is back', async () => {
    net = 'down';
    const b = await comeBack();
    expect((await ask(b)).error).toBeTruthy(); // could not reach the server
    net = 'up';
    // "Try again", straight away, and again a minute on.
    const again = await ask(b);
    expect(again.id ?? 'me').toBe('me');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await ask(b)).toEqual({ id: 'me' });
    expect(signups).toBe(0);
    expect(JSON.parse(store.get(KEY)!).user.id).toBe('me');
  });

  it('still signs in afresh when the server says the old sign-in is gone for good', async () => {
    net = 'gone';
    const b = await comeBack();
    const first = await ask(b);
    const id = first.id ?? (await ask(b)).id;
    expect(id).toBe('stranger');
    expect(signups).toBe(1);
  });

  it('signs a first-time visitor in', async () => {
    const { SupabaseBackend } = await import('../src/net/supabase');
    expect(await ask(new SupabaseBackend(URL_, 'key'))).toEqual({ id: 'stranger' });
  });

  it('a first-time visitor without a connection is told about the connection, not about the server\'s settings', async () => {
    net = 'down';
    const { SupabaseBackend, said } = await import('../src/net/supabase');
    expect((await ask(new SupabaseBackend(URL_, 'key'))).error).toBe('Check your connection and try again in a minute.');
    // Chrome, Firefox, Safari, a call given up on; anything the server did say is passed on.
    for (const w of ['TypeError: Failed to fetch', 'TypeError: NetworkError when attempting to fetch resource.', 'TypeError: Load failed', 'TimeoutError: signal timed out', '{}']) expect(said(w)).toMatch(/^Check your connection/);
    expect(said('new row violates a check')).toBe('new row violates a check');
  });
});

describe('opening a link', () => {
  afterEach(() => { delete (globalThis as Record<string, unknown>).location; });

  it('ignores a sign-in tucked into it: a rival could end your run with one', async () => {
    store.set(KEY, JSON.stringify(session('me', 3600)));
    const theirs = session('rival', 3600);
    (globalThis as Record<string, unknown>).location = { href: `https://game.example/?c=frost-raven#access_token=${theirs.access_token}&refresh_token=x&expires_in=3600&token_type=bearer`, hash: '' };
    const { SupabaseBackend } = await import('../src/net/supabase');
    expect(await ask(new SupabaseBackend(URL_, 'key'))).toEqual({ id: 'me' });
    expect(JSON.parse(store.get(KEY)!).user.id).toBe('me');
  });
});

describe('a call that is never answered', () => {
  it('is given up on, so the next upload gets its turn', async () => {
    store.set(KEY, JSON.stringify(session('me', 3600)));
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => { const c = new AbortController(); setTimeout(() => c.abort(new Error('timed out')), ms); return c.signal; }); // on the test's clock
    vi.stubGlobal('fetch', (_u: RequestInfo | URL, init?: RequestInit) => new Promise((_ok, no) => { init?.signal?.addEventListener('abort', () => no(init.signal!.reason)); })); // a dead connection says nothing
    const { SupabaseBackend } = await import('../src/net/supabase');
    let failed = '';
    new SupabaseBackend(URL_, 'key').report('frost-raven', { status: 'in', exitReason: null, survivedMin: 10, weightLost: 0, fish: 0 }).catch((e) => { failed = String(e.message); });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(failed).toMatch(/timed out/);
    vi.restoreAllMocks();
  });
});

describe('the calls of a page on its way out', () => {
  it('may outlive it, as far as browsers allow: 64 KB in all', async () => {
    store.set(KEY, JSON.stringify(session('me', 3600)));
    const sent: { url: string; keepalive?: boolean }[] = [];
    vi.stubGlobal('fetch', async (u: RequestInfo | URL, init?: RequestInit) => { sent.push({ url: String(u), keepalive: init?.keepalive }); return new Response(null, { status: 204 }); });
    const { SupabaseBackend } = await import('../src/net/supabase');
    const b = new SupabaseBackend(URL_, 'key');
    const step = ['e', 80, 90, 80.5, 90.5] as const;
    await b.sendInputs('frost-raven', 0, Array.from({ length: 400 }, () => [...step]) as never, []);
    await b.sendInputs('frost-raven', 0, Array.from({ length: 4000 }, () => [...step]) as never, []); // a bigger one would be refused by the browser
    expect(sent.map((x) => [x.url.split('/').pop(), x.keepalive])).toEqual([['record_inputs', true], ['record_inputs', false]]);
  });
});

describe('a tab left open', () => {
  it('rests while nobody is looking at it, and catches up when somebody does', async () => {
    vi.stubGlobal('WebSocket', class { close() {} send() {} }); // live updates never come: the poll has to do
    const heard: (() => void)[] = [];
    const doc = { hidden: false, visibilityState: 'visible', addEventListener: (_e: string, f: () => void) => void heard.push(f), removeEventListener: (_e: string, f: () => void) => void heard.splice(heard.indexOf(f), 1) };
    (globalThis as Record<string, unknown>).document = doc;
    const { SupabaseBackend } = await import('../src/net/supabase');
    let asked = 0;
    const stop = new SupabaseBackend(URL_, 'key').subscribe('frost-raven', () => { asked++; });
    const look = (yes: boolean) => { doc.hidden = !yes; for (const f of [...heard]) f(); };
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(asked).toBe(10); // twice a minute
    look(false);
    asked = 0;
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(asked).toBe(6); // now and then
    await vi.advanceTimersByTimeAsync(60_000);
    asked = 0;
    look(true);
    expect(asked).toBe(1); // at once
    look(false); look(true);
    expect(asked).toBe(1); // nothing was missed in between
    stop();
    expect(heard).toEqual([]);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(asked).toBe(1);
  });
});

describe('joining', () => {
  it("says why when the server's rules refuse it", async () => {
    store.set(KEY, JSON.stringify(session('me', 3600)));
    vi.stubGlobal('fetch', async (_u: RequestInfo | URL, init?: RequestInit) => (init?.method === 'POST'
      ? json(403, { code: '42501', message: 'new row violates row-level security policy for table "players"' }) : json(200, [])));
    const { SupabaseBackend } = await import('../src/net/supabase');
    await expect(new SupabaseBackend(URL_, 'key').join('frost-raven', 'Ann')).rejects.toThrow("it's full or already over");
  });
});
