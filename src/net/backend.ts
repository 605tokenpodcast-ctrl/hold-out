import type { GameState } from '../sim/game';
import { isTwist, type Input, type Twist } from '../sim/state';
import { rebuildRun, setupOf } from '../sim/replay';

/** Every challenge lasts one real week (owner rule; #28). */
export const CHALLENGE_DAYS = 7;

export interface ChallengeInfo {
  code: string;
  name: string;
  seedText: string;
  startsAt: number; // ms
  endsAt: number; // ms
  hostId: string;
  /** Hide rivals' progress from players who are still out there (like the show). */
  blind: boolean;
  /** #117: 'wild' = bad luck can end a run. Fixed when the challenge is created; a missing column reads as standard. */
  mode?: ChallengeMode;
  /** #117 twist the host picked (absent = none). Fixed when the challenge is created; a missing column reads as none. */
  twist?: Twist;
}

export type ChallengeMode = 'standard' | 'wild';
export type { Twist };

/** What each twist is called on the board and the create screen, and what it does. */
export const TWIST_INFO: Record<Twist, { name: string; what: string }> = {
  hard: { name: 'Hard winter', what: 'Winter comes a week early: the cold, the snow and the ice all arrive sooner.' },
  lean: { name: 'Lean year', what: 'Game is scarce: hunts, snares, the beaver and the moose call come up empty more often. Fish are as usual.' },
  light: { name: 'Light pack', what: 'Everyone packs 7 kit items instead of 10.' },
};

/**
 * #117: the challenge row decides a run's rules, never the save: a hand-edited or stale save can't change them.
 * Practice runs (no challenge) are always standard with no twist.
 */
export function withMode<T extends GameState | null>(save: T, mode: ChallengeMode | undefined, twist?: Twist | null): T {
  if (!save) return save;
  if (mode === 'wild' && save.challenge) save.mode = 'wild'; else delete save.mode;
  if (isTwist(twist) && save.challenge) save.twist = twist; else delete save.twist;
  return save;
}

/** 'tapout' is only on the board rows of the first two days' runs: no run can end that way any more. */
export type PlayerStatus = 'in' | 'tapout' | 'medical' | 'evac' | 'won';

export interface PlayerRow {
  userId: string;
  name: string;
  slot: number;
  status: PlayerStatus;
  exitReason: string | null;
  survivedMin: number;
  weightLost: number;
  fish: number;
  updatedAt: number;
  /** This player's own finished run, while its log is still on the way up: there's nothing to check it against yet. */
  uploading?: boolean;
}

export type EventKind = 'info' | 'join' | 'exit' | 'brag' | 'milestone' | 'day';

/** Everything needed to replay a run besides the challenge seed and the player's slot. */
export interface RunLog { kit: string[]; inputs: Input[] }

/** Stitches stored chunks back together. A later chunk replaces everything from its start on. */
export function joinChunks(rows: { start: number; data: Input[] }[]): Input[] {
  const out: Input[] = [];
  for (const r of [...rows].sort((a, b) => a.start - b.start)) {
    if (r.start > out.length) break; // a gap: the rest can't be trusted
    out.length = r.start;
    out.push(...r.data);
  }
  return out;
}

/**
 * Where a chunk of inputs starting at `start` goes back on the log already stored, or null if it
 * doesn't (review #5; record_inputs on the server applies the same rule). Entries the store already
 * has may be sent again but must be the same, except the newest one: standing still folds more
 * minutes into a tick, so it may come back with more minutes. The log never gets shorter.
 */
export function rewindAt(stored: readonly Input[], start: number, data: readonly Input[]): number | null {
  if (start + data.length < stored.length) return start + data.length;
  for (let i = start; i < Math.min(stored.length, start + data.length); i++) {
    const was = stored[i], now = data[i - start];
    if (JSON.stringify(was) === JSON.stringify(now)) continue;
    const grew = i === stored.length - 1 && was[0] === 't' && now[0] === 't' && now[1] >= was[1]
      && JSON.stringify(was.slice(2)) === JSON.stringify(now.slice(2));
    if (!grew) return i;
  }
  return null;
}

/** The part of a save that goes to the server: the input log travels separately in chunks. */
export function serverSave(s: GameState): GameState {
  const { inputs: _i, ...rest } = s;
  return rest as GameState;
}

/** This device can't go on with the run: it went on elsewhere and can't be caught up here (#27). */
export class StaleRunError extends Error {
  constructor() { super('This run went on from another device, and this device can\'t catch up with it. Continue it on the device you last played it on.'); }
}

/**
 * Which copy of an online run to go on with on this device (#26). The device's own save while it is
 * in step with the log on the server (it may well be further on). If the run went on from another
 * device since, the run the server's log plays out to (#27: even a save with as many entries as the
 * log can lag it, since the last standing-still entry grows). A run carried across a rules update
 * can't be replayed, so then the server's save, but only while it is level with the log. Anything
 * else would only be refused as a rewind: StaleRunError.
 */
export function pickSave(local: GameState | null, server: GameState | null, log: RunLog | null, mode?: ChallengeMode, twist?: Twist): GameState | null {
  withMode(local, mode, twist); withMode(server, mode, twist);
  const stored = log?.inputs ?? [];
  if (!stored.length) return local ?? (server && withInputs(server, log));
  if (local?.inputs && rewindAt(stored, 0, local.inputs) === null) return local;
  const base = server ?? local;
  const rebuilt = base && rebuildRun({ ...setupOf(base), kit: [...log!.kit] }, stored);
  if (rebuilt) { rebuilt.realMsPlayed = Math.max(server?.realMsPlayed ?? 0, local?.realMsPlayed ?? 0); return rebuilt; }
  if (server && server.inputsSent === stored.length) return withInputs(server, log);
  throw new StaleRunError();
}

/** Puts the input log back on a save loaded from the server, or drops it if it doesn't line up. */
export function withInputs(save: GameState, log: RunLog | null): GameState {
  const n = save.inputsSent;
  if (n === undefined) return save;
  if (n >= 0 && log && log.inputs.length >= n) save.inputs = log.inputs.slice(0, n);
  else delete save.inputs; // can't be replayed any more; keep playing without a log
  return save;
}
/** name comes from the poster's player row on the server; text never includes it. */
export interface EventRow { id: number; name: string; text: string; at: number; kind: EventKind; userId?: string }

/** Progress for the leaderboard. The server checks it (start, deadline, final exits). */
export interface Report {
  status: PlayerStatus;
  exitReason: string | null;
  survivedMin: number;
  weightLost: number;
  fish: number;
}

export interface Backend {
  readonly kind: 'supabase' | 'local';
  userId(): Promise<string>;
  /** Always one real week long (owner rule, #28; the server enforces it too). */
  createChallenge(name: string, startsAt: number, blind: boolean, mode?: ChallengeMode, twist?: Twist | null): Promise<ChallengeInfo>;
  getChallenge(code: string): Promise<ChallengeInfo | null>;
  join(code: string, name: string): Promise<PlayerRow>;
  /** This player's save on the server (without its log) and the log the server has, as stored. */
  myRun(code: string): Promise<{ save: GameState | null; log: RunLog | null }>;
  players(code: string): Promise<PlayerRow[]>;
  /** The feed, newest first, without day notes. */
  events(code: string, limit?: number): Promise<EventRow[]>;
  /** Day notes ('day' events) for people watching, newest first. */
  dayNotes(code: string, limit?: number): Promise<EventRow[]>;
  report(code: string, r: Report): Promise<void>;
  /** Store the full game state so the run can continue on another browser. Not broadcast. */
  saveGame(code: string, save: GameState): Promise<void>;
  /** Ask the server to confirm a win. True if it agreed. */
  claimWin(code: string): Promise<boolean>;
  postEvent(code: string, kind: EventKind, text: string): Promise<void>;
  /** Store a chunk of this run's input log, from index start on (anything after it is dropped). */
  sendInputs(code: string, start: number, data: Input[], kit: string[]): Promise<void>;
  /** A run's input log for replays: your own any time, anyone else's once they're out. */
  runLog(code: string, userId: string): Promise<RunLog | null>;
  /** Calls back when players or events change. Returns an unsubscribe function. */
  subscribe(code: string, onChange: () => void): () => void;
}

const A = ['lynx', 'loon', 'pike', 'birch', 'spruce', 'otter', 'raven', 'moose', 'wolf', 'cedar', 'frost', 'ember', 'heron', 'marten'];
const B = ['lake', 'ridge', 'bay', 'creek', 'point', 'hollow', 'narrows', 'island', 'falls', 'cove', 'pond', 'bluff'];
export function makeCode(): string {
  const r = (n: number) => Math.floor(Math.random() * n);
  return `${A[r(A.length)]}-${B[r(B.length)]}-${r(900) + 100}`;
}

/**
 * The forest seed for a new challenge: the code plus a random tail, so typing the code into
 * practice gives a different forest and dice (issue #18). Older challenges used the bare code.
 */
export function challengeSeed(code: string): string {
  const b = new Uint8Array(8);
  globalThis.crypto.getRandomValues(b);
  return code + '~' + [...b].map((x) => (x % 36).toString(36)).join('');
}

/** Practice forests never line up with an online challenge's, whatever code you type (issue #18). */
export const PRACTICE_PREFIX = 'practice~';
export function practiceSeed(code: string): string { return PRACTICE_PREFIX + code; }
/** The code to show for a run: the challenge code online, the typed code in practice. Never an online seed. */
export function shownCode(s: { challenge?: string; seedText: string }): string {
  return s.challenge ?? (s.seedText.startsWith(PRACTICE_PREFIX) ? s.seedText.slice(PRACTICE_PREFIX.length) : s.seedText);
}

/**
 * Should a member looking at the lobby ask the server to settle? 'win' when the rules have decided a
 * winner the server hasn't marked yet; 'tidy' when the week is over and someone is still listed as
 * out there, winner or not (issue #15).
 */
export function lobbyClaim(players: PlayerRow[], me: PlayerRow | null, now: number, info: Pick<ChallengeInfo, 'startsAt' | 'endsAt'>): 'win' | 'tidy' | null {
  if (!me) return null;
  const winners = decideWinners(players, now, info.startsAt, info.endsAt);
  if (now >= info.endsAt && players.some((p) => p.status === 'in')) return 'tidy';
  if (winners.length && !winners.every((p) => p.status === 'won')) return 'win';
  return null;
}

export const MAX_PLAYERS = 12;

/** Lowest free drop point. */
export function freeSlot(players: PlayerRow[]): number {
  const used = new Set(players.map((p) => p.slot));
  for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i;
  return -1;
}

/** Ranking: winner first, then by time survived; ties go to less weight lost. */
export function rank(players: PlayerRow[]): PlayerRow[] {
  return [...players].sort((a, b) =>
    (b.status === 'won' ? 1 : 0) - (a.status === 'won' ? 1 : 0) || b.survivedMin - a.survivedMin || a.weightLost - b.weightLost);
}

/**
 * What time it is by the server's clock, which starts and ends every challenge. A device's own can be hours off,
 * set ahead for some other game or never set right after a journey. `ahead`: how far the server's is ahead of it, in ms.
 */
export const serverClock = { ahead: 0, now: () => Date.now() + serverClock.ahead };

/** Why runs still going at the end of the week were stopped. */
export const DEADLINE_REASON = 'The challenge week ended. Everyone still out there was evacuated at the deadline.';

/** Someone who hasn't played for this long shows as "gone quiet". */
export const IDLE_MS = 3 * 24 * 3600 * 1000;

/** Has this player left (pulled, evacuated, won)? */
export function isGone(p: PlayerRow): boolean {
  return p.status !== 'in';
}

/** Quiet for days (display only). */
export function isOut(p: PlayerRow, now: number, startsAt = 0): boolean {
  return isGone(p) || now - Math.max(p.updatedAt, startsAt) > IDLE_MS;
}

/**
 * The winner rule (owner, Dec 12), same as claim_win on the server.
 * Whoever survives the most days wins, even if later pulled; ties go to less weight lost,
 * and an exact tie on both makes co-winners. The challenge lasts one real week: at the deadline
 * anyone still out there is evacuated and the winner is settled. Before then it's settled early
 * once everyone is out, or only the outright leader is left.
 * Returns the winners, or [] while it's still open.
 */
export function decideWinners(players: PlayerRow[], now: number, startsAt: number, endsAt: number): PlayerRow[] {
  const won = players.filter((p) => p.status === 'won');
  if (won.length) return won;
  if (players.length < 2 || now < startsAt) return [];
  const sorted = [...players].sort((a, b) => b.survivedMin - a.survivedMin || a.weightLost - b.weightLost);
  const top = sorted[0];
  if (top.survivedMin <= 0) return [];
  const tops = sorted.filter((p) => p.survivedMin === top.survivedMin && p.weightLost === top.weightLost);
  if (now >= endsAt) return tops;
  const still = players.filter((p) => p.status === 'in');
  if (still.length === 0) return tops;
  if (still.length === 1 && tops.length === 1 && still[0].userId === top.userId) return tops;
  return [];
}
