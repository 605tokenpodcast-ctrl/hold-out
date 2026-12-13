import type { GameState } from '../sim/game';

export interface ChallengeInfo {
  code: string;
  name: string;
  seedText: string;
  startsAt: number; // ms
  endsAt: number; // ms
  paceLimit: number; // in-game days per real day, 0 = no limit
  hostId: string;
  /** Hide rivals' progress from players who are still out there (like the show). */
  blind: boolean;
}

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
}

export type EventKind = 'info' | 'join' | 'exit' | 'brag' | 'milestone';
/** name comes from the poster's player row on the server; text never includes it. */
export interface EventRow { id: number; name: string; text: string; at: number; kind: EventKind }

/** Progress for the leaderboard. The server checks it (pace caps, final exits). */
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
  createChallenge(name: string, startsAt: number, days: number, paceLimit: number, blind: boolean): Promise<ChallengeInfo>;
  getChallenge(code: string): Promise<ChallengeInfo | null>;
  join(code: string, name: string): Promise<PlayerRow>;
  mySave(code: string): Promise<GameState | null>;
  players(code: string): Promise<PlayerRow[]>;
  events(code: string, limit?: number): Promise<EventRow[]>;
  report(code: string, r: Report): Promise<void>;
  /** Store the full game state so the run can continue on another browser. Not broadcast. */
  saveGame(code: string, save: GameState): Promise<void>;
  /** Ask the server to confirm a win. True if it agreed. */
  claimWin(code: string): Promise<boolean>;
  postEvent(code: string, kind: EventKind, text: string): Promise<void>;
  /** Calls back when players or events change. Returns an unsubscribe function. */
  subscribe(code: string, onChange: () => void): () => void;
}

const A = ['lynx', 'loon', 'pike', 'birch', 'spruce', 'otter', 'raven', 'moose', 'wolf', 'cedar', 'frost', 'ember', 'heron', 'marten'];
const B = ['lake', 'ridge', 'bay', 'creek', 'point', 'hollow', 'narrows', 'island', 'falls', 'cove', 'pond', 'bluff'];
export function makeCode(): string {
  const r = (n: number) => Math.floor(Math.random() * n);
  return `${A[r(A.length)]}-${B[r(B.length)]}-${r(900) + 100}`;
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

/** Someone who hasn't played for this long shows as "gone quiet". */
export const IDLE_MS = 3 * 24 * 3600 * 1000;
/** After entries close, a player quiet for this long counts as finished. */
export const ABANDON_MS = 7 * 24 * 3600 * 1000;

/** Has this player left (pulled, evacuated, won)? */
export function isGone(p: PlayerRow): boolean {
  return p.status !== 'in';
}

/** Quiet for days (display only). */
export function isOut(p: PlayerRow, now: number, startsAt = 0): boolean {
  return isGone(p) || now - Math.max(p.updatedAt, startsAt) > IDLE_MS;
}

/** Finished for the purpose of deciding the winner. The week is only the window to join and start. */
export function isDone(p: PlayerRow, now: number, endsAt: number): boolean {
  return isGone(p) || (now >= endsAt && (p.survivedMin === 0 || now - p.updatedAt > ABANDON_MS));
}

/** Ahead on the board: more time survived, then less weight lost. */
function ahead(a: PlayerRow, b: PlayerRow): boolean {
  return a.survivedMin > b.survivedMin || (a.survivedMin === b.survivedMin && a.weightLost < b.weightLost);
}

/**
 * The winner rule (owner, Dec 12), same as claim_win on the server:
 * whoever survives the most days wins, even if later pulled; ties go to less weight lost,
 * and an exact tie has no winner. It's decided once everyone except the leader is finished.
 */
export function decideWinner(players: PlayerRow[], now: number, startsAt: number, endsAt: number): PlayerRow | null {
  const won = players.find((p) => p.status === 'won');
  if (won) return won;
  if (players.length < 2 || now < startsAt) return null;
  const sorted = [...players].sort((a, b) => b.survivedMin - a.survivedMin || a.weightLost - b.weightLost);
  const [top, second] = sorted;
  if (!ahead(top, second)) return null;
  return sorted.slice(1).every((p) => isDone(p, now, endsAt)) ? top : null;
}

/** Has this player won? */
export function isLastStanding(me: PlayerRow, players: PlayerRow[], now = Date.now(), startsAt = 0, endsAt = Infinity): boolean {
  return decideWinner(players, now, startsAt, endsAt)?.userId === me.userId;
}
