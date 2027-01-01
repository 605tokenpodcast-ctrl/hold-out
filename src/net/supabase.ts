import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { GameState } from '../sim/game';
import { isTwist, type Input, type Twist } from '../sim/state';
import { Backend, ChallengeInfo, ChallengeMode, EventKind, EventRow, PlayerRow, Report, RunLog, serverClock, freeSlot, joinChunks, makeCode, challengeSeed, MAX_PLAYERS, serverSave, CHALLENGE_DAYS } from './backend';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const toChallenge = (r: any): ChallengeInfo => ({
  code: r.code, name: r.name, seedText: r.seed_text, startsAt: Date.parse(r.starts_at), endsAt: Date.parse(r.ends_at), hostId: r.host_id, blind: r.blind === true,
  mode: r.mode === 'wild' ? 'wild' : 'standard',
  ...(isTwist(r.twist) ? { twist: r.twist } : {}), // 'none' is no twist
});
const toPlayer = (r: any): PlayerRow => ({
  userId: r.user_id, name: r.display_name, slot: r.slot, status: r.status, exitReason: r.exit_reason,
  survivedMin: r.survived_min, weightLost: Number(r.weight_lost), fish: r.fish, updatedAt: Date.parse(r.updated_at),
});
const toEvent = (r: any): EventRow => ({ id: r.id, name: r.display_name, text: r.text, at: Date.parse(r.created_at), kind: (r.kind ?? 'info') as EventKind, userId: r.user_id });
const PLAYER_COLS = 'user_id,display_name,slot,status,exit_reason,survived_min,weight_lost,fish,updated_at';

/** A phone's connection can die without a word, and a call on it then waits for ever, with the run's next upload behind it. */
const PATIENCE_MS = 90_000;
/** What is sent as the tab closes only arrives if it may outlive the page. Browsers allow that for 64 KB at once, all calls together. */
const OUTLIVES = 30_000;
/** A device's clock this far from the server's is wrong. Less may just be the time an answer took to get here. */
const CLOCK_OFF = 60_000;

/** What a player is told went wrong: each browser has its own words for an answer that never came, and none of them help. */
export const said = (why: string): string => (/fetch|network|load failed|timed? ?out|abort|^\{\}$/i.test(why) ? 'Check your connection and try again in a minute.' : why);

export class SupabaseBackend implements Backend {
  readonly kind = 'supabase' as const;
  private sb: SupabaseClient;
  private uid: Promise<string> | null = null;
  private channelSeq = 0;

  constructor(url: string, key: string) {
    // Nobody signs in by link here, so a sign-in found in the address is somebody else's: taking it would replace the player's own.
    this.sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, global: { fetch: (to, init) => this.ask(to, init) } });
  }

  /** Every call to the server goes through here. */
  private async ask(url: RequestInfo | URL, init?: RequestInit, renewed = false): Promise<Response> {
    const signIn = String(url).includes('/auth/');
    const res = await fetch(url, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout?.(PATIENCE_MS),
      keepalive: typeof init?.body === 'string' && init.body.length < OUTLIVES && !signIn, // a renewed sign-in needs the page there to keep it
    });
    // Browsers may read the date on the database's answers, not on the sign-in's.
    const off = Date.parse(res.headers.get('date') ?? '') - Date.now();
    if (!Number.isNaN(off)) serverClock.ahead = Math.abs(off) > CLOCK_OFF ? off : 0;
    if (signIn) {
      // A sign-in is good for an hour. The library holds the server's time for its end against this device's clock: hours ahead,
      // it renewed it for every call; hours behind, it went on showing one long over. Without that time it counts the hour itself.
      const d = res.ok && await res.clone().json().catch(() => null);
      if (!d?.expires_at) return res;
      delete d.expires_at;
      return new Response(JSON.stringify(d), res);
    }
    if (res.status !== 401 || renewed) return res;
    // The server says the hour is up, and this device didn't know: its clock was put right since, say.
    const s = (await this.sb.auth.refreshSession().catch(() => null))?.data.session;
    if (!s) return res;
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${s.access_token}`);
    return this.ask(url, { ...init, headers }, true);
  }

  userId(): Promise<string> {
    if (!this.uid) {
      this.uid = (async () => {
        const { data, error: stuck } = await this.sb.auth.getSession();
        if (data.session) return data.session.user.id;
        // There is a sign-in here, but it couldn't be renewed (an hour-old one needs the server first). Signing in
        // afresh now would put a new player in its place for good, and the run would be nobody's. If the server says
        // the old one is gone, the library clears it, and the next try gets a new one.
        if (stuck) throw new Error("Your sign-in couldn't be renewed. Check your connection and try again in a minute.");
        const { data: d, error } = await this.sb.auth.signInAnonymously();
        if (error || !d.user) throw new Error(said(error?.message || 'The server didn\'t sign you in. Try again in a minute.')); // (or anonymous sign-in is off in Supabase)
        return d.user.id;
      })();
      this.uid.catch(() => { this.uid = null; });
    }
    return this.uid;
  }

  async createChallenge(name: string, startsAt: number, blind: boolean, mode: ChallengeMode = 'standard', twist: Twist | null = null): Promise<ChallengeInfo> {
    await this.userId();
    for (let i = 0; i < 5; i++) {
      const code = makeCode();
      if (await this.getChallenge(code)) continue; // taken; and the answer tells how far off this device's clock is, which the start was picked by
      const from = startsAt + serverClock.ahead;
      const row = { code, name, seed_text: challengeSeed(code), starts_at: new Date(from).toISOString(), ends_at: new Date(from + CHALLENGE_DAYS * 86400000).toISOString(), pace_limit: 0, blind, mode, twist: twist ?? 'none' };
      const { data, error } = await this.sb.from('challenges').insert(row).select().single();
      if (!error) return toChallenge(data);
      if (error.code !== '23505') throw new Error(said(error.message));
    }
    throw new Error('Could not make a unique challenge code. Try again.');
  }

  async getChallenge(code: string): Promise<ChallengeInfo | null> {
    await this.userId();
    const { data, error } = await this.sb.from('challenges').select().eq('code', code).maybeSingle();
    if (error) throw new Error(said(error.message));
    return data ? toChallenge(data) : null;
  }

  async join(code: string, name: string): Promise<PlayerRow> {
    const uid = await this.userId();
    for (let i = 0; i < 6; i++) {
      const players = await this.players(code);
      const mine = players.find((p) => p.userId === uid);
      if (mine) return mine;
      if (players.length >= MAX_PLAYERS) throw new Error('This challenge is full (12 players).');
      const slot = freeSlot(players);
      const { data, error } = await this.sb.from('players').insert({ challenge_code: code, display_name: name, slot }).select(PLAYER_COLS).single();
      if (!error) {
        await this.postEvent(code, 'join', 'joined the challenge.').catch(() => {}); // the join itself worked
        return toPlayer(data);
      }
      if (error.code === '42501') throw new Error("This challenge can't take you: it's full or already over."); // the server's own rules for joining
      if (error.code !== '23505') throw new Error(said(error.message));
    }
    throw new Error('Could not get a drop point. Try again.');
  }

  async myRun(code: string): Promise<{ save: GameState | null; log: RunLog | null }> {
    const uid = await this.userId();
    const [{ data, error }, log] = await Promise.all([
      this.sb.from('player_saves').select('save').eq('challenge_code', code).eq('user_id', uid).maybeSingle(),
      this.runLog(code, uid), // a failed fetch must not pass for "no log" (#27): that would drop the log
    ]);
    if (error) throw new Error(error.message);
    return { save: (data?.save as GameState) ?? null, log };
  }

  async players(code: string): Promise<PlayerRow[]> {
    const { data, error } = await this.sb.from('players').select(PLAYER_COLS).eq('challenge_code', code);
    if (error) throw new Error(said(error.message));
    return (data ?? []).map(toPlayer);
  }

  async events(code: string, limit = 30): Promise<EventRow[]> {
    const { data, error } = await this.sb.from('events').select('*').eq('challenge_code', code).neq('kind', 'day').order('id', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toEvent);
  }

  async dayNotes(code: string, limit = 150): Promise<EventRow[]> {
    const { data, error } = await this.sb.from('events').select('*').eq('challenge_code', code).eq('kind', 'day').order('id', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toEvent);
  }

  /** Progress goes through a checked server function (migration 002+): it checks the start, the deadline and that exits are final. */
  async report(code: string, r: Report): Promise<void> {
    const status = r.status === 'won' ? 'in' : r.status; // wins only come from claimWin
    const { error } = await this.sb.rpc('report_progress', {
      p_code: code, p_status: status, p_exit_reason: r.exitReason, p_survived_min: Math.round(r.survivedMin),
      p_weight_lost: Math.round(r.weightLost * 10) / 10, p_fish: r.fish,
    });
    if (error) throw new Error(error.message);
  }

  async saveGame(code: string, save: GameState): Promise<void> {
    const uid = await this.userId();
    const { error } = await this.sb.from('player_saves').upsert({ challenge_code: code, user_id: uid, save: serverSave(save), updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
  }

  /** The server decides the winner (migration 004); this only asks it to settle. */
  async claimWin(code: string): Promise<boolean> {
    const { data, error } = await this.sb.rpc('claim_win', { p_code: code });
    if (error) throw new Error(error.message);
    return data === true;
  }

  async postEvent(code: string, kind: EventKind, text: string): Promise<void> {
    // The server fills in display_name from our player row.
    const { error } = await this.sb.from('events').insert({ challenge_code: code, display_name: '-', text, kind });
    if (error) throw new Error(error.message);
  }

  async sendInputs(code: string, start: number, data: Input[], kit: string[]): Promise<void> {
    const { error } = await this.sb.rpc('record_inputs', { p_code: code, p_start: start, p_data: data, p_kit: kit });
    if (error) throw new Error(error.message);
  }

  async runLog(code: string, userId: string): Promise<RunLog | null> {
    const [p, rows] = await Promise.all([
      this.sb.from('players').select('kit').eq('challenge_code', code).eq('user_id', userId).maybeSingle(),
      this.sb.from('run_inputs').select('start,data').eq('challenge_code', code).eq('user_id', userId).order('start').limit(5000),
    ]);
    if (p.error || rows.error) throw new Error((p.error ?? rows.error)!.message);
    const kit = p.data?.kit as string[] | null;
    if (!kit || !rows.data?.length) return null;
    return { kit, inputs: joinChunks(rows.data as { start: number; data: Input[] }[]) };
  }

  subscribe(code: string, onChange: () => void): () => void {
    // Nobody is looking at a hidden tab. It catches up as soon as somebody does, and until then only asks now and
    // then (a run that has ended may still have to get through): a forgotten lobby used to fetch 50 KB twice a minute.
    let missed = false, polls = 0;
    const tell = (now: boolean) => { missed = !now; if (now) onChange(); };
    const changed = () => tell(!document.hidden);
    const seen = () => { if (missed && !document.hidden) tell(true); };
    document.addEventListener('visibilitychange', seen);
    const ch = this.sb.channel(`challenge-${code}-${++this.channelSeq}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `challenge_code=eq.${code}` }, changed)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events', filter: `challenge_code=eq.${code}` }, changed)
      .subscribe();
    // Realtime can be blocked by networks, so also poll gently.
    const t = window.setInterval(() => tell(!document.hidden || ++polls % 20 === 0), 30000);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', seen); void this.sb.removeChannel(ch); };
  }
}
