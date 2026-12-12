import { Backend, ChallengeInfo, EventRow, PlayerRow, isLastStanding, isOut, rank } from '../net/backend';
import { Game, START_MINUTE } from '../sim/game';
import { dayOf } from '../sim/climate';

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

const STATUS: Record<string, string> = { in: 'Still out there', tapout: 'Tapped out', medical: 'Medical pull', evac: 'Evacuated', won: 'Winner' };

export function boardHtml(info: ChallengeInfo, players: PlayerRow[], events: EventRow[], meId: string | null): string {
  const now = Date.now();
  const phase = now < info.startsAt ? `Starts in ${fmtLeft(info.startsAt - now)}` : now < info.endsAt ? `${fmtLeft(info.endsAt - now)} left in the week` : 'The week is over';
  const over = now >= info.endsAt;
  const rows = rank(players).map((p, i) => `
    <tr class="${p.userId === meId ? 'me' : ''} st-${p.status}">
      <td>${i + 1}</td><td>${esc(p.name)}</td>
      <td>${(p.survivedMin / 1440).toFixed(1)} days</td>
      <td>${over && i === 0 && players.length > 1 ? 'Winner' : p.status === 'in' && isOut(p, now, info.startsAt) ? 'Gone quiet' : STATUS[p.status] ?? p.status}</td>
      <td>${p.weightLost.toFixed(1)} lb</td><td>${p.fish}</td>
    </tr>`).join('');
  const feed = events.map((e) => `<li><span class="t">${new Date(e.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span> ${esc(e.text)}</li>`).join('');
  return `
    <div class="board">
      <div class="board-head"><b>${esc(info.name)}</b> <span class="small">${phase}${info.paceLimit ? ` · up to ${info.paceLimit} game days per real day` : ''}</span></div>
      <table><thead><tr><th>#</th><th>Player</th><th>Survived</th><th>Status</th><th>Weight lost</th><th>Fish</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Nobody has joined yet.</td></tr>'}</tbody></table>
      <h4>What's happening</h4>
      <ul class="feed">${feed || '<li class="small">Nothing yet.</li>'}</ul>
    </div>`;
}

/** Keeps one player's run in sync with the challenge. */
export class ChallengeSession {
  players: PlayerRow[] = [];
  events: EventRow[] = [];
  private unsub: (() => void) | null = null;
  private lastReport = 0;
  private lastSent = '';
  private lastSaveDay = 0;
  private refreshTimer = 0;
  private claiming = false;
  private lastMilestone = 0;
  onChange: (() => void) | null = null;
  playerName: string;

  constructor(public backend: Backend, public info: ChallengeInfo, public me: PlayerRow, public game: Game) {
    this.playerName = me.name;
    this.lastMilestone = Math.floor(dayOf(game.s.minute) / 5) * 5;
    game.onPublic = (text) => void this.post(`${this.playerName} ${text}.`);
    this.lastSaveDay = dayOf(game.s.minute);
    // Bursts of changes (several players reporting at once) become one refetch.
    this.unsub = backend.subscribe(info.code, () => {
      window.clearTimeout(this.refreshTimer);
      this.refreshTimer = window.setTimeout(() => void this.refresh(), 1200);
    });
    void this.refresh();
  }

  async refresh() {
    try {
      [this.players, this.events] = await Promise.all([this.backend.players(this.info.code), this.backend.events(this.info.code)]);
      this.checkWin();
      this.onChange?.();
    } catch { /* offline: try again later */ }
  }

  post(text: string) {
    return this.backend.postEvent(this.info.code, this.playerName, text).catch(() => {});
  }

  /** Real-time limits on how far the game clock may run. */
  applyLimits(): string | null {
    const g = this.game;
    const now = Date.now();
    if (now < this.info.startsAt) { g.maxMinute = g.s.minute; return `The challenge starts in ${fmtLeft(this.info.startsAt - now)}.`; }
    if (now >= this.info.endsAt) { g.maxMinute = g.s.minute; return 'The week is over. Time has stopped.'; }
    if (this.info.paceLimit > 0) {
      const realDays = Math.max(1, Math.ceil((now - this.info.startsAt) / 86400000));
      g.maxMinute = START_MINUTE + realDays * this.info.paceLimit * 1440;
      if (g.atLimit()) {
        const next = this.info.startsAt + realDays * 86400000;
        return `You've reached today's pace limit (day ${dayOf(g.maxMinute)}). More days unlock in ${fmtLeft(next - now)}.`;
      }
    } else g.maxMinute = null;
    return null;
  }

  myRow(): PlayerRow {
    const g = this.game, s = g.s;
    return {
      ...this.me,
      status: s.exit ? s.exit.kind : 'in',
      exitReason: s.exit?.reason ?? null,
      survivedMin: g.survivedMinutes(),
      weightLost: s.survivor.startWeight - s.survivor.weight,
      fish: s.stats.fishCaught,
      updatedAt: Date.now(),
    };
  }

  /** Send progress when it changed (at most every 20 s), plus a heartbeat. Forced on exits and when the page hides. */
  async report(force = false) {
    const now = Date.now();
    if (!force && now - this.lastReport < 20000) return;
    const r = this.myRow();
    const sig = [r.status, Math.round(r.survivedMin), r.weightLost.toFixed(1), r.fish].join('|');
    if (!force && sig === this.lastSent && now - this.lastReport < 10 * 60000) return;
    this.lastReport = now;
    this.lastSent = sig;
    // Milestones every 5 days.
    const d = dayOf(this.game.s.minute);
    if (!this.game.s.exit && d >= this.lastMilestone + 5) {
      this.lastMilestone = Math.floor(d / 5) * 5;
      void this.post(`${this.playerName} made it to day ${this.lastMilestone}.`);
    }
    try {
      await this.backend.report(this.info.code, { status: r.status, exitReason: r.exitReason, survivedMin: r.survivedMin, weightLost: r.weightLost, fish: r.fish });
    } catch { this.lastSent = ''; /* will retry */ }
    // The full save only goes up on a new day, at the end, or when the page is hidden.
    if (force || d !== this.lastSaveDay || this.game.s.exit) {
      this.lastSaveDay = d;
      try { await this.backend.saveGame(this.info.code, this.game.s); } catch { /* will retry */ }
    }
  }

  onExit() {
    const s = this.game.s;
    if (!s.exit) return;
    const d = (this.game.survivedMinutes() / 1440).toFixed(1);
    const what = s.exit.kind === 'tapout' ? 'tapped out' : s.exit.kind === 'medical' ? 'was medically pulled' : s.exit.kind === 'evac' ? 'was evacuated' : 'outlasted everyone and won the challenge';
    void this.post(`${this.playerName} ${what} after ${d} days.${s.exit.kind === 'medical' || s.exit.kind === 'evac' ? ` ${s.exit.reason.replace(/^Medical pull: /, 'Reason: ')}` : ''}`);
    void this.report(true);
  }

  private checkWin() {
    const g = this.game;
    if (g.s.exit || this.claiming) return;
    if (Date.now() < this.info.startsAt) return;
    const me = this.myRow();
    const now = Date.now();
    if (isLastStanding(me, this.players.map((p) => (p.userId === me.userId ? me : p)), now, this.info.startsAt, this.info.endsAt)) {
      // Make sure the server has our latest time, then let it decide.
      this.claiming = true;
      void (async () => {
        try {
          await this.report(true);
          if (await this.backend.claimWin(this.info.code) && !g.s.exit)
            g.leave('won', now >= this.info.endsAt ? 'The week is over and nobody lasted longer than you. You win the challenge!' : 'Everyone else is out, and you outlasted them all. You win the challenge!');
        } catch { /* try again on the next refresh */ }
        this.claiming = false;
      })();
    }
  }

  close() { this.unsub?.(); this.unsub = null; window.clearTimeout(this.refreshTimer); }
}
