import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { GameState } from '../sim/game';
import { Backend, ChallengeInfo, EventKind, EventRow, PlayerRow, Report, freeSlot, makeCode, MAX_PLAYERS } from './backend';

/* eslint-disable @typescript-eslint/no-explicit-any */
const toChallenge = (r: any): ChallengeInfo => ({
  code: r.code, name: r.name, seedText: r.seed_text, startsAt: Date.parse(r.starts_at), endsAt: Date.parse(r.ends_at), paceLimit: r.pace_limit, hostId: r.host_id, blind: r.blind === true,
});
const toPlayer = (r: any): PlayerRow => ({
  userId: r.user_id, name: r.display_name, slot: r.slot, status: r.status, exitReason: r.exit_reason,
  survivedMin: r.survived_min, weightLost: Number(r.weight_lost), fish: r.fish, updatedAt: Date.parse(r.updated_at),
});
const PLAYER_COLS = 'user_id,display_name,slot,status,exit_reason,survived_min,weight_lost,fish,updated_at';

export class SupabaseBackend implements Backend {
  readonly kind = 'supabase' as const;
  private sb: SupabaseClient;
  private uid: Promise<string> | null = null;
  private channelSeq = 0;

  constructor(url: string, key: string) {
    this.sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
  }

  userId(): Promise<string> {
    if (!this.uid) {
      this.uid = (async () => {
        const { data } = await this.sb.auth.getSession();
        if (data.session) return data.session.user.id;
        const { data: d, error } = await this.sb.auth.signInAnonymously();
        if (error || !d.user) throw new Error(`Couldn't sign in: ${error?.message ?? 'unknown error'}. Is anonymous sign-in turned on in Supabase?`);
        return d.user.id;
      })();
      this.uid.catch(() => { this.uid = null; });
    }
    return this.uid;
  }

  async createChallenge(name: string, startsAt: number, days: number, paceLimit: number, blind: boolean): Promise<ChallengeInfo> {
    await this.userId();
    for (let i = 0; i < 5; i++) {
      const code = makeCode();
      const row = { code, name, seed_text: code, starts_at: new Date(startsAt).toISOString(), ends_at: new Date(startsAt + days * 86400000).toISOString(), pace_limit: paceLimit, blind };
      let { data, error } = await this.sb.from('challenges').insert(row).select().single();
      if (error && /blind/.test(error.message)) { const { blind: _b, ...old } = row; ({ data, error } = await this.sb.from('challenges').insert(old).select().single()); } // before migration 003
      if (!error) return toChallenge(data);
      if (error.code !== '23505') throw new Error(error.message);
    }
    throw new Error('Could not make a unique challenge code. Try again.');
  }

  async getChallenge(code: string): Promise<ChallengeInfo | null> {
    await this.userId();
    const { data, error } = await this.sb.from('challenges').select().eq('code', code).maybeSingle();
    if (error) throw new Error(error.message);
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
        await this.postEvent(code, 'join', 'joined the challenge.');
        return toPlayer(data);
      }
      if (error.code !== '23505') throw new Error(error.message);
    }
    throw new Error('Could not get a drop point. Try again.');
  }

  async mySave(code: string): Promise<GameState | null> {
    const uid = await this.userId();
    const { data } = await this.sb.from('player_saves').select('save').eq('challenge_code', code).eq('user_id', uid).maybeSingle();
    if (data?.save) return data.save as GameState;
    // Older setups kept the save on the player row.
    const { data: old } = await this.sb.from('players').select('save').eq('challenge_code', code).eq('user_id', uid).maybeSingle();
    return (old?.save as GameState) ?? null;
  }

  async players(code: string): Promise<PlayerRow[]> {
    const { data, error } = await this.sb.from('players').select(PLAYER_COLS).eq('challenge_code', code);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toPlayer);
  }

  async events(code: string, limit = 30): Promise<EventRow[]> {
    const { data, error } = await this.sb.from('events').select('*').eq('challenge_code', code).order('id', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({ id: r.id, name: r.display_name, text: r.text, at: Date.parse(r.created_at), kind: (r.kind ?? 'info') as EventKind }));
  }

  /** True until we learn the database has the checked functions (migration 002). */
  private legacy: boolean | null = null;
  private isMissing(e: { code?: string; message?: string } | null): boolean {
    return !!e && (e.code === 'PGRST202' || e.code === 'PGRST205' || e.code === '42883' || e.code === '42P01' || /could not find|does not exist/i.test(e.message ?? ''));
  }

  async report(code: string, r: Report): Promise<void> {
    const uid = await this.userId();
    const status = r.status === 'won' ? 'in' : r.status; // wins only come from claimWin
    if (this.legacy !== true) {
      const { error } = await this.sb.rpc('report_progress', {
        p_code: code, p_status: status, p_exit_reason: r.exitReason, p_survived_min: Math.round(r.survivedMin),
        p_weight_lost: Math.round(r.weightLost * 10) / 10, p_fish: r.fish,
      });
      if (!error) { this.legacy = false; return; }
      if (!this.isMissing(error)) throw new Error(error.message);
      this.legacy = true;
    }
    const { error } = await this.sb.from('players').update({
      status, exit_reason: r.exitReason, survived_min: Math.round(r.survivedMin), weight_lost: Math.round(r.weightLost * 10) / 10,
      fish: r.fish, updated_at: new Date().toISOString(),
    }).eq('challenge_code', code).eq('user_id', uid);
    if (error) throw new Error(error.message);
  }

  async saveGame(code: string, save: GameState): Promise<void> {
    const uid = await this.userId();
    const { error } = await this.sb.from('player_saves').upsert({ challenge_code: code, user_id: uid, save, updated_at: new Date().toISOString() });
    if (!error) return;
    if (!this.isMissing(error)) throw new Error(error.message);
    const { error: e2 } = await this.sb.from('players').update({ save }).eq('challenge_code', code).eq('user_id', uid);
    if (e2) throw new Error(e2.message);
  }

  async claimWin(code: string): Promise<boolean> {
    const { data, error } = await this.sb.rpc('claim_win', { p_code: code });
    if (!error) return data === true;
    if (!this.isMissing(error)) throw new Error(error.message);
    const uid = await this.userId();
    const { error: e2 } = await this.sb.from('players').update({ status: 'won', updated_at: new Date().toISOString() }).eq('challenge_code', code).eq('user_id', uid);
    return !e2;
  }

  async postEvent(code: string, kind: EventKind, text: string): Promise<void> {
    // The server fills in display_name from our player row.
    const { error } = await this.sb.from('events').insert({ challenge_code: code, display_name: '-', text, kind });
    if (error && /kind/.test(error.message)) await this.sb.from('events').insert({ challenge_code: code, display_name: '-', text }); // before migration 003
  }

  subscribe(code: string, onChange: () => void): () => void {
    const ch = this.sb.channel(`challenge-${code}-${++this.channelSeq}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `challenge_code=eq.${code}` }, onChange)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events', filter: `challenge_code=eq.${code}` }, onChange)
      .subscribe();
    // Realtime can be blocked by networks, so also poll gently.
    const t = window.setInterval(onChange, 30000);
    return () => { window.clearInterval(t); void this.sb.removeChannel(ch); };
  }
}
