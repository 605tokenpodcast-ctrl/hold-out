import type { GameState } from '../sim/game';

export interface ChallengeInfo {
  code: string;
  name: string;
  seedText: string;
  startsAt: number; // ms
  endsAt: number; // ms
  paceLimit: number; // in-game days per real day, 0 = no limit
  hostId: string;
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

export interface EventRow { id: number; name: string; text: string; at: number }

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
  createChallenge(name: string, startsAt: number, days: number, paceLimit: number): Promise<ChallengeInfo>;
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
  postEvent(code: string, name: string, text: string): Promise<void>;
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

/** Someone who hasn't played for this long shows as "gone quiet" (display only). */
export const IDLE_MS = 3 * 24 * 3600 * 1000;

/** Has this player left the challenge for good? */
export function isGone(p: PlayerRow): boolean {
  return p.status !== 'in' && p.status !== 'won';
}

/** Gone, or quiet for days since the challenge started. Used for the board, never to award a win. */
export function isOut(p: PlayerRow, now: number, startsAt = 0): boolean {
  return isGone(p) || now - Math.max(p.updatedAt, startsAt) > IDLE_MS;
}

/**
 * Has this player won? Mid-week only when everyone else has actually left
 * (medical pull or evacuation) and you've outlasted them. Once the week is
 * over, whoever survived longest wins, so quiet players can't block or hand out a win.
 */
export function isLastStanding(me: PlayerRow, players: PlayerRow[], now = Date.now(), startsAt = 0, endsAt = Infinity): boolean {
  const others = players.filter((p) => p.userId !== me.userId);
  if (others.length === 0 || now < startsAt) return false;
  if (!others.every((p) => me.survivedMin > p.survivedMin)) return false;
  if (now >= endsAt) return true;
  return others.every(isGone);
}
