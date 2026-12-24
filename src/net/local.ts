import type { GameState } from '../sim/game';
import { isTwist, type Input, type Twist } from '../sim/state';
import { kitSize } from '../sim/data';
import { Backend, RunLog, serverSave, ChallengeInfo, ChallengeMode, EventKind, EventRow, PlayerRow, Report, decideWinners, rewindAt, DEADLINE_REASON, freeSlot, makeCode, challengeSeed, MAX_PLAYERS, CHALLENGE_DAYS } from './backend';

/**
 * A stand-in backend that keeps everything in this browser's localStorage.
 * Used for development and testing (add ?local=1 to the address).
 */
interface Db {
  uid: string;
  challenges: Record<string, ChallengeInfo>;
  players: Record<string, (PlayerRow & { save?: GameState; kit?: string[]; inputs?: Input[] })[]>;
  events: Record<string, EventRow[]>;
  nextEvent: number;
}
const KEY = 'holdout.localdb';

export class LocalBackend implements Backend {
  readonly kind = 'local' as const;
  private listeners = new Set<() => void>();

  private load(): Db {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw) as Db;
    } catch { /* ignore */ }
    return { uid: crypto.randomUUID(), challenges: {}, players: {}, events: {}, nextEvent: 1 };
  }
  private store(db: Db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore */ }
    for (const l of this.listeners) l();
  }

  async userId() { const db = this.load(); this.store(db); return db.uid; }

  async createChallenge(name: string, startsAt: number, blind: boolean, mode: ChallengeMode = 'standard', twist: Twist | null = null) {
    const db = this.load();
    const code = makeCode();
    const c: ChallengeInfo = { code, name, seedText: challengeSeed(code), startsAt, endsAt: startsAt + CHALLENGE_DAYS * 86400000, hostId: db.uid, blind, mode, ...(isTwist(twist) ? { twist } : {}) };
    db.challenges[code] = c;
    this.store(db);
    return c;
  }
  async getChallenge(code: string) { const c = this.load().challenges[code]; return c ? { ...c, mode: c.mode ?? 'standard' } : null; }
  async wildReady() { return true; }
  async twistReady() { return true; }

  async join(code: string, name: string) {
    const db = this.load();
    const list = (db.players[code] ??= []);
    const mine = list.find((p) => p.userId === db.uid);
    if (mine) return mine;
    if (list.length >= MAX_PLAYERS) throw new Error('This challenge is full (12 players).');
    const row: PlayerRow = { userId: db.uid, name, slot: freeSlot(list), status: 'in', exitReason: null, survivedMin: 0, weightLost: 0, fish: 0, updatedAt: Date.now() };
    list.push(row);
    (db.events[code] ??= []).push({ id: db.nextEvent++, name, text: 'joined the challenge.', at: Date.now(), kind: 'join' });
    this.store(db);
    return row;
  }
  async myRun(code: string) {
    const db = this.load();
    const me = db.players[code]?.find((p) => p.userId === db.uid);
    return { save: me?.save ?? null, log: me?.kit && me.inputs ? { kit: me.kit, inputs: me.inputs } : null };
  }
  async players(code: string) {
    return (this.load().players[code] ?? []).map(({ save: _s, kit: _k, inputs: _i, ...p }) => p);
  }
  async events(code: string, limit = 30) {
    return [...(this.load().events[code] ?? [])].filter((e) => e.kind !== 'day').reverse().slice(0, limit);
  }
  async dayNotes(code: string, limit = 150) {
    // Same rule as the server (issue #19): your own notes, and everyone's once your run has ended.
    const db = this.load();
    const me = db.players[code]?.find((p) => p.userId === db.uid);
    const all = !!me && me.status !== 'in';
    return [...(db.events[code] ?? [])].filter((e) => e.kind === 'day' && (all || e.userId === db.uid)).reverse().slice(0, limit);
  }
  async report(code: string, r: Report) {
    const db = this.load();
    const me = db.players[code]?.find((p) => p.userId === db.uid);
    const c = db.challenges[code];
    if (!me || !c) return;
    if (me.status !== 'in') return; // exits are final
    if (Date.now() >= c.endsAt) return; // the week is over: nothing counts after the deadline
    const status = r.status === 'won' ? 'in' : r.status;
    Object.assign(me, { status, exitReason: status === 'in' ? null : r.exitReason, survivedMin: Math.max(me.survivedMin, r.survivedMin), weightLost: r.weightLost, fish: r.fish, updatedAt: Date.now() });
    this.store(db);
  }
  async saveGame(code: string, save: GameState) {
    const db = this.load();
    const me = db.players[code]?.find((p) => p.userId === db.uid);
    if (me) { me.save = serverSave(save); try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore */ } } // saves don't notify listeners
  }
  async sendInputs(code: string, start: number, data: Input[], kit: string[]) {
    const db = this.load();
    const me = db.players[code]?.find((p) => p.userId === db.uid);
    if (!me) throw new Error('You are not in this challenge');
    // Same limits as record_inputs on the server (issue #17).
    if (data.length > 20000 || JSON.stringify(data).length > 1_000_000) throw new Error('Bad chunk');
    const want = kitSize(db.challenges[code]?.twist);
    if (kit.length !== want || new Set(kit).size !== want) throw new Error('Bad kit');
    if (start > (me.inputs?.length ?? 0)) throw new Error('Gap in the log');
    if (start + data.length < (me.inputs?.length ?? 0)) throw new Error(`Rewind refused: the log already has ${me.inputs!.length} inputs`);
    const back = rewindAt(me.inputs ?? [], start, data);
    if (back !== null) throw new Error(`Rewind refused: input ${back} differs from the log already sent`);
    me.kit ??= [...kit];
    me.inputs = (me.inputs ?? []).slice(0, start).concat(data);
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore */ }
  }
  async runLog(code: string, userId: string): Promise<RunLog | null> {
    const db = this.load();
    const p = db.players[code]?.find((q) => q.userId === userId);
    if (!p?.kit || !p.inputs || (p.userId !== db.uid && p.status === 'in')) return null;
    return { kit: p.kit, inputs: p.inputs };
  }
  async claimWin(code: string) {
    const db = this.load();
    const list = db.players[code] ?? [];
    const me = list.find((p) => p.userId === db.uid);
    const c = db.challenges[code];
    if (!me || !c) return false;
    const now = Date.now();
    const w = decideWinners(list, now, c.startsAt, c.endsAt);
    let changed = false;
    if (!w.length) {
      // No winner can be decided (one player, or nobody played): the week still ends for everyone (issue #15).
      if (now >= c.endsAt) for (const p of list) if (p.status === 'in') { p.status = 'evac'; p.exitReason = DEADLINE_REASON; p.updatedAt = now; changed = true; }
      if (changed) this.store(db);
      return false;
    }
    // The week is over: anyone still out there is evacuated at the deadline.
    if (now >= c.endsAt) for (const p of list) if (p.status === 'in' && !w.includes(p)) { p.status = 'evac'; p.exitReason = DEADLINE_REASON; p.updatedAt = now; changed = true; }
    for (const p of w) if (p.status !== 'won') { p.status = 'won'; p.updatedAt = now; changed = true; }
    if (changed) this.store(db);
    return w.some((p) => p.userId === me.userId);
  }
  async postEvent(code: string, kind: EventKind, text: string) {
    const db = this.load();
    const name = db.players[code]?.find((p) => p.userId === db.uid)?.name ?? '?';
    (db.events[code] ??= []).push({ id: db.nextEvent++, name, text: text.slice(0, 280), at: Date.now(), kind, userId: db.uid });
    this.store(db);
  }
  subscribe(_code: string, onChange: () => void) {
    this.listeners.add(onChange);
    return () => { this.listeners.delete(onChange); };
  }
}
