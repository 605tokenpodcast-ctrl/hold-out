import { Backend, ChallengeInfo, EventKind, EventRow, PlayerRow, DEADLINE_REASON, TWIST_INFO, serverClock, decideWinners, isOut, rank, serverSave } from '../net/backend';
import type { GameState, Input } from '../sim/state';
import { Game } from '../sim/game';
import { dayOf } from '../sim/climate';
import { badge, checkRun } from './verify';

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function fmtWhen(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function fmtLeft(ms: number): string {
  if (ms <= 0) return 'now';
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  if (h >= 48) return `${Math.floor(h / 24)} days ${h % 24} h`;
  if (h >= 1) return `${h} h ${m} min`;
  return `${m} min`;
}
export function shareLink(code: string): string {
  const u = new URL(location.href);
  u.search = `?c=${encodeURIComponent(code)}`;
  if (new URLSearchParams(location.search).has('local')) u.search += '&local=1';
  u.hash = '';
  return u.toString();
}

const STATUS: Record<string, string> = { in: 'Still out there', tapout: 'Went home', medical: 'Medical pull', evac: 'Evacuated', won: 'Winner' };

/** An event line: the name always comes from the server, never from the posted text. */
function eventLine(e: EventRow, hidden: boolean): string | null {
  // Old rows had the name baked into the text: strip it so nobody's words can pose as someone else's.
  const text = e.text.startsWith(e.name + ' ') ? e.text.slice(e.name.length + 1) : e.text;
  const when = `<span class="t">${new Date(e.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>`;
  if (!hidden) return `<li>${when} <b>${esc(e.name)}</b> ${esc(text)}</li>`;
  if (e.kind === 'join') return `<li>${when} <b>${esc(e.name)}</b> ${esc(text)}</li>`;
  if (e.kind === 'exit') return `<li>${when} Someone has left the challenge.</li>`;
  return null;
}

/** Fired when a replay check finishes, so boards on screen can redraw. */
export const VERIFIED_EVENT = 'holdout:verified';

/**
 * Day notes from everyone still out there, for people watching (gameplay #8). Only players whose
 * own run has ended get them (issue #19). In a blind challenge they're by drop point, not name, until there's a winner.
 */
function watchHtml(players: PlayerRow[], days: EventRow[], anonymous: boolean): string {
  const still = rank(players).filter((p) => p.status === 'in');
  if (!still.length || !days.length) return '';
  const rows = still.map((p) => {
    const mine = days.filter((e) => (e.userId ? e.userId === p.userId : e.name === p.name)).slice(0, 4);
    if (!mine.length) return '';
    const who = anonymous ? `Drop point ${p.slot + 1}` : esc(p.name);
    return `<details class="watch"><summary><b>${who}</b> ${esc(mine[0].text)}</summary>${mine.slice(1).map((e) => `<p class="small">${esc(e.text)}</p>`).join('')}</details>`;
  }).join('');
  return rows ? `<h4>Still out there</h4>${rows}` : '';
}

/**
 * The leaderboard. In a blind challenge, players still out there only see how many are left
 * (like the show) until a winner is decided; everyone else sees the full standings.
 */
export function boardHtml(info: ChallengeInfo, players: PlayerRow[], events: EventRow[], meId: string | null, backend?: Backend, days: EventRow[] = []): string {
  const now = serverClock.now();
  const winners = decideWinners(players, now, info.startsAt, info.endsAt);
  const winner = winners.length > 0;
  const phase = now < info.startsAt ? `Starts in ${fmtLeft(info.startsAt - now)}`
    : now < info.endsAt ? (winner ? 'Finished' : `Ends in ${fmtLeft(info.endsAt - now)}`) : 'Finished';
  const me = players.find((p) => p.userId === meId);
  const hidden = info.blind && !!me && me.status === 'in' && now >= info.startsAt && !winner;
  const head = `<div class="board-head"><b>${esc(info.name)}</b> <span class="small">${phase}${info.blind ? ' · blind standings' : ''}${info.mode === 'wild' ? ' · <span class="wild-tag">Wild: includes bad luck</span>' : ''}${info.twist ? ` · <span class="twist-tag">${esc(TWIST_INFO[info.twist].name)}</span>` : ''}</span></div>${info.twist ? `<p class="small twist-what"><b>${esc(TWIST_INFO[info.twist].name)}:</b> ${esc(TWIST_INFO[info.twist].what)}</p>` : ''}`;
  const feed = events.map((e) => eventLine(e, hidden)).filter(Boolean).join('');
  const feedHtml = `<h4>What's happening</h4><ul class="feed">${feed || '<li class="small">Nothing yet.</li>'}</ul>`;
  if (hidden) {
    const left = players.filter((p) => p.status === 'in').length;
    return `<div class="board">${head}
      <p class="blind-count"><b>${left} of ${players.length}</b> still out there.</p>
      <p class="small">Like the real thing, you won't know how the others are doing until your run ends or someone wins.</p>
      ${feedHtml}</div>`;
  }
  // #84: how much weight someone still out there has lost stays hidden until the challenge is settled.
  const live = now < info.endsAt && !winner;
  const rows = rank(players).map((p, i) => `
    <tr class="${p.userId === meId ? 'me' : ''} st-${p.status}">
      <td>${i + 1}</td><td>${esc(p.name)}${backend && !p.uploading ? badge(checkRun(backend, info, p, () => window.dispatchEvent(new Event(VERIFIED_EVENT)))) : ''}</td>
      <td>${(p.survivedMin / 1440).toFixed(1)} days</td>
      <td>${p.status === 'won' ? 'Winner' : p.status === 'in' && now < info.startsAt ? 'Ready'
        : p.status === 'in' && isOut(p, now, info.startsAt) ? 'Gone quiet' : STATUS[p.status] ?? p.status}</td>
      <td>${p.status === 'in' && live ? '—' : `${p.weightLost.toFixed(1)} lb`}</td><td>${p.fish}</td>
    </tr>`).join('');
  return `
    <div class="board">${head}
      <table><thead><tr><th>#</th><th>Player</th><th>Survived</th><th>Status</th><th>Weight lost</th><th>Fish</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Nobody has joined yet.</td></tr>'}</tbody></table>
      ${winner && winners.some((w) => w.status !== 'won') ? `<p class="small">${winners.map((w) => esc(w.name)).join(' and ')} ${winners.length > 1 ? 'share' : 'has'} the win. It's confirmed the next time anyone opens the challenge.</p>` : ''}
      ${players.some((p) => p.status !== 'in') && backend ? '<p class="small">✓ means your browser replayed that finished run from its moves and it matches the board. ⚠ means it didn\'t, or that its moves never arrived. · means it was played on an older version of the game, so it can\'t be checked.</p>' : ''}
      ${me && me.status !== 'in' ? watchHtml(players, days, info.blind && !winner) : ''}
      ${feedHtml}
    </div>`;
}

/** How many inputs go up in one call: record_inputs takes 20,000 or 1 MB at most. */
const PART = 5000;
/** The log is stored in stretches of this many (6 KB), and the last one is sent whole each time: a row for every call would soon be more than the server hands out (1,000). */
const STRETCH = 200;

/** Keeps one player's run in sync with the challenge. */
export class ChallengeSession {
  players: PlayerRow[] = [];
  events: EventRow[] = [];
  days: EventRow[] = [];
  private postedDay = 0;
  private unsub: (() => void) | null = null;
  private lastReport = 0;
  private lastSent = '';
  private lastSaveDay = 0;
  private refreshTimer = 0;
  private settled = false;
  private claiming = false;
  private lastMilestone = 0;
  onChange: (() => void) | null = null;
  playerName: string;
  /** The upload on its way, and the forced one waiting its turn behind it. */
  private sending: Promise<boolean> | null = null;
  private waiting: Promise<boolean> | null = null;
  /** How the run stood when all of it (log, result, save) was last on the server. */
  private sent = '';
  /** The end of the run and the whole of its log are on the server. */
  private landed = false;
  /** The others have been told how the run ended. */
  private told: boolean;

  constructor(public backend: Backend, public info: ChallengeInfo, public me: PlayerRow, public game: Game) {
    this.playerName = me.name;
    this.told = !!game.s.exit && me.status !== 'in'; // only looking at the result again
    this.lastMilestone = Math.floor(dayOf(game.s.minute) / 5) * 5;
    game.onPublic = (text) => void this.post('brag', `${text}.`);
    this.lastSaveDay = -1; // the first report sends the log too, so a copy that is out of date shows up straight away (#26)
    this.postedDay = game.s.journal.at(-1)?.day ?? 0;
    // Bursts of changes (several players reporting at once) become one refetch.
    this.unsub = backend.subscribe(info.code, () => {
      window.clearTimeout(this.refreshTimer);
      this.refreshTimer = window.setTimeout(() => void this.refresh(), 1200);
    });
    void this.refresh();
  }

  async refresh() {
    try {
      [this.players, this.events, this.days] = await Promise.all([this.backend.players(this.info.code), this.backend.events(this.info.code), this.game.s.exit ? this.backend.dayNotes(this.info.code).catch(() => []) : Promise.resolve([])]);
      this.checkWin();
      this.onChange?.();
      // The end of the run may not have got through when it came. The server is answering, so try again.
      if (this.game.s.exit && !this.landed) void this.report(true);
    } catch { /* offline: try again later */ }
  }

  post(kind: EventKind, text: string) {
    if (this.refused) return Promise.resolve(); // an out-of-date copy has nothing to tell anyone (#27)
    return this.backend.postEvent(this.info.code, kind, text).catch(() => {});
  }

  /** Real-time limits on how far the game clock may run. */
  applyLimits(): string | null {
    const g = this.game;
    const now = serverClock.now();
    if (this.refused) {
      g.maxMinute = g.s.minute;
      return 'Your run went on from another device, so this copy is out of date. Go back to the challenge page and press Continue your run to pick it up from there.';
    }
    if (now < this.info.startsAt) { g.maxMinute = g.s.minute; return `The challenge starts in ${fmtLeft(this.info.startsAt - now)}.`; }
    // The challenge lasts one real week: at the deadline, anyone still out there is evacuated.
    if (now >= this.info.endsAt) {
      g.maxMinute = g.s.minute;
      if (g.survivedMinutes() <= 0) return 'This challenge has ended.';
      if (!g.s.exit && this.players.length > 0) {
        // Winners are settled by checkWin (and the server); everyone else is flown out.
        const me = this.myRow();
        const w = decideWinners(this.players.map((p) => (p.userId === me.userId ? me : p)), now, this.info.startsAt, this.info.endsAt);
        if (!w.some((p) => p.userId === me.userId)) g.leave('evac', DEADLINE_REASON);
        else this.checkWin();
      }
      return 'The challenge week is over.';
    }
    g.maxMinute = null; // no pace limit: play the whole run on day one if you like (owner, Dec 12)
    return null;
  }

  /** This player's line on the board, from the run itself: it is ahead of the server. Only a win comes from there. */
  myRow(): PlayerRow {
    const g = this.game, s = g.s;
    const won = this.players.some((p) => p.userId === this.me.userId && p.status === 'won');
    return {
      ...this.me,
      status: won ? 'won' : s.exit ? s.exit.kind : 'in',
      exitReason: s.exit?.reason ?? null,
      survivedMin: g.survivedMinutes(),
      weightLost: Math.round((s.survivor.startWeight - s.survivor.weight) * 10) / 10, // as the server keeps it, so ties read the same
      fish: s.stats.fishCaught,
      updatedAt: serverClock.now(),
      uploading: !!s.exit && !this.landed,
    };
  }

  /**
   * Send progress when it changed (at most every 20 s), plus a heartbeat. Forced on exits and when the page hides.
   * Returns false if the progress report didn't reach the server (or was skipped).
   * One at a time: two at once can land in the wrong order, and the older log then reads as a rewind.
   * leaving: the page is hidden or going, so there may be no second turn to send anything in.
   */
  report(force = false, leaving = false): Promise<boolean> {
    const no = Promise.resolve(false);
    if (this.refused) return no; // nothing from this copy goes up (#26)
    if (this.sending) {
      if (!force) return no; // the game asks again in a moment
      return (this.waiting ??= this.sending.then(() => { this.waiting = null; return this.report(true); }));
    }
    const now = Date.now();
    if (!force && now - this.lastReport < 20000) return no;
    const r = this.myRow();
    const sig = [r.status, Math.round(r.survivedMin), r.weightLost.toFixed(1), r.fish].join('|');
    if (!force && sig === this.lastSent && now - this.lastReport < 10 * 60000) return no;
    // Asked twice (a page is hidden, and then it goes): all of this is up there already.
    const { minute, inputs } = this.game.s;
    const mark = JSON.stringify([r.status, minute, inputs?.length, inputs?.at(-1)]);
    if (mark === this.sent && now - this.lastReport < 10 * 60000) return Promise.resolve(true);
    this.lastReport = now;
    this.lastSent = sig;
    // A note for anyone watching each time a day ends (gameplay #8).
    const j = this.game.s.journal.at(-1);
    if (j && j.day > this.postedDay && !this.game.s.exit && serverClock.now() >= this.info.startsAt) {
      this.postedDay = j.day;
      void this.post('day', `Day ${j.day}: ${j.text}`);
    }
    // Milestones every 5 days.
    const d = dayOf(this.game.s.minute);
    if (!this.game.s.exit && d >= this.lastMilestone + 5) {
      this.lastMilestone = Math.floor(d / 5) * 5;
      void this.post('milestone', `made it to day ${this.lastMilestone}.`);
    }
    // The full save only goes up on a new day, at the end, or when the page is hidden.
    const saving = force || d !== this.lastSaveDay || !!this.game.s.exit;
    // What the player did goes up with every report, and first. Another device can go on from there, and the board has
    // the moves behind its days whoever ends the run: a rival's browser can settle a win. Time that only passed waits:
    // a game left running on a desk must not take the run back from the phone it went on from.
    const did = (inputs?.length ?? 0) > (this.game.s.inputsSent ?? 0);
    // Snapshot now: the game keeps running while we wait on the network, and the save
    // must line up with exactly the part of the log the server has.
    const snap = saving || did ? this.snapshot() : null;
    return (this.sending = this.upload(r, snap, saving, d, mark, leaving && !this.game.s.exit).finally(() => { this.sending = null; }));
  }

  private async upload(r: PlayerRow, snap: ReturnType<ChallengeSession['snapshot']> | null, saving: boolean, day: number, mark: string, together: boolean): Promise<boolean> {
    let logged = false, reported = false, saved = false;
    const log = snap && this.sendInputs(snap).then(() => { logged = true; }, () => { /* will retry */ });
    if (!together) await log;
    if (this.refused) return false; // nothing from this copy goes up (#26)
    try {
      await this.backend.report(this.info.code, { status: r.status, exitReason: r.exitReason, survivedMin: r.survivedMin, weightLost: r.weightLost, fish: r.fish });
      reported = true;
    } catch { this.lastSent = ''; /* will retry */ }
    await log;
    if (this.refused) return false;
    const exit = snap?.state.exit;
    if (exit && reported) {
      if (!this.told) { this.told = true; this.tell(exit); }
      if (logged) { this.landed = true; this.onChange?.(); }
    }
    if (snap) {
      this.lastSaveDay = day;
      if (!logged) { this.lastSaveDay = -1; if (snap.chunk) snap.state.inputsSent = -1; } // the server copy has no usable log
      if (saving) { try { await this.backend.saveGame(this.info.code, snap.state); saved = true; } catch { this.lastSaveDay = -1; /* will retry */ } }
    }
    if (logged && reported && saved) this.sent = mark;
    return reported;
  }

  /**
   * Sends the input log since last time, so anyone can replay the run once you're out.
   * The last entry already sent may have grown since (standing still folds into one input), so it goes again,
   * with the rest of its stretch.
   */
  private snapshot(): { state: GameState; chunk: Input[] | null; start: number; n: number } {
    const s = this.game.s;
    const n = s.inputs?.length ?? 0;
    const start = Math.floor(Math.max(0, (s.inputsSent ?? 0) - 1) / STRETCH) * STRETCH;
    const chunk = s.inputs ? (JSON.parse(JSON.stringify(s.inputs.slice(start, n))) as Input[]) : null;
    const state = JSON.parse(JSON.stringify(serverSave(s))) as GameState;
    if (s.inputs) state.inputsSent = n;
    return { state, chunk, start, n };
  }

  /**
   * Set once the server refuses our log as a rewind (review #5): this copy of the run is behind the
   * one on the server (it went on from another device, #26). Retrying can't fix it, and saving or
   * reporting from here would only overwrite the good copy, so this device stops until it reloads.
   */
  refused = false;
  private async sendInputs(snap: { chunk: Input[] | null; start: number; n: number }) {
    if (!snap.chunk) return;
    // In parts the server takes: a long stretch without signal is more than it accepts at once.
    let at = 0;
    do {
      const part = snap.chunk.slice(at, at + PART), end = snap.start + at + part.length;
      try {
        await this.backend.sendInputs(this.info.code, snap.start + at, part, this.game.s.kit);
        at += part.length;
      } catch (e) {
        const why = String((e as Error)?.message ?? e);
        // It has more than this part, but no more than this run: an answer got lost on the way back. Go on from there.
        const has = Number(/already has (\d+) inputs/.exec(why)?.[1]);
        if (has > end && has <= snap.n) { at = has - 1 - snap.start; continue; }
        // This device's run went back behind the log the server already has (an older save).
        if (/Rewind refused/.test(why)) this.refused = true;
        // The server has less than this device thought (two uploads that crossed on the way could do that): go on from there next time.
        if (/Gap in the log/.test(why)) this.game.s.inputsSent = (await this.backend.runLog(this.info.code, this.me.userId))?.inputs.length ?? 0;
        throw e;
      }
      this.game.s.inputsSent = snap.start + at;
    } while (at < snap.chunk.length);
  }

  onExit() { if (this.game.s.exit) void this.report(true); }

  /** The line everyone sees when the run is over. */
  private tell(exit: NonNullable<GameState['exit']>) {
    const d = (this.game.survivedMinutes() / 1440).toFixed(1);
    const what = exit.kind === 'medical' ? 'was medically pulled' : exit.kind === 'evac' ? 'was evacuated' : 'won the challenge';
    void this.post(exit.kind === 'won' ? 'info' : 'exit', `${what} after ${d} days.${exit.kind === 'medical' || exit.kind === 'evac' ? ` ${exit.reason.replace(/^Medical pull: /, 'Reason: ')}` : ''}`);
  }

  checkWin() {
    const g = this.game;
    if (this.claiming || this.settled || this.refused) return; // a copy that is out of date settles nothing (#27)
    const now = serverClock.now();
    if (now < this.info.startsAt) return;
    const me = this.myRow();
    const w = decideWinners(this.players.map((p) => (p.userId === me.userId ? me : p)), now, this.info.startsAt, this.info.endsAt);
    // At the deadline the server evacuates whoever is still out, even when nobody can win (issue #15).
    const tidy = now >= this.info.endsAt && this.players.some((p) => p.status === 'in');
    if (!w.length && !tidy) return;
    if (w.length && w.every((p) => p.status === 'won') && !w.some((p) => p.userId === me.userId) && !tidy) { this.settled = true; return; }
    // Make sure the server has our latest time, then let it settle (for whoever the winner is).
    this.claiming = true;
    void (async () => {
      try {
        // A claim against stale numbers would settle nothing (issue #15): wait for a report that got through.
        if (!g.s.exit && !(await this.report(true)) && serverClock.now() < this.info.endsAt) { this.claiming = false; return; }
        const mine = await this.backend.claimWin(this.info.code);
        if (mine && !g.s.exit) g.leave('won', w.length > 1
          ? 'Nobody lasted longer than you. You share the win!'
          : 'Nobody lasted longer than you. You win the challenge!');
        else if (!mine && !g.s.exit && serverClock.now() >= this.info.endsAt) g.leave('evac', DEADLINE_REASON);
        // Only stop asking once the server has actually settled it; otherwise the next refresh tries again.
        const rows = await this.backend.players(this.info.code).catch(() => null);
        if (rows) this.players = rows;
        if (mine || rows?.some((p) => p.status === 'won')) this.settled = true;
        // With no possible winner, one claim after the deadline is all it takes (it only tidies up).
        if (!w.length || (rows && serverClock.now() >= this.info.endsAt && !rows.some((p) => p.status === 'in'))) this.settled = true;
        this.onChange?.();
      } catch { /* try again on the next refresh */ }
      this.claiming = false;
    })();
  }

  close() { this.unsub?.(); this.unsub = null; window.clearTimeout(this.refreshTimer); }
}
