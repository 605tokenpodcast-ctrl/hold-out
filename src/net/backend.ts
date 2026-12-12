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

export interface Report {
  status: PlayerStatus;
  exitReason: string | null;
  survivedMin: number;
  weightLost: number;
  fish: number;
  save: GameState;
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

/** Has this player outlasted everyone, with everyone else out? */
/** Someone who hasn't played for this long no longer blocks a win. */
export const IDLE_MS = 36 * 3600 * 1000;

/** Is this player out of contention: left the challenge, or gone quiet and behind? */
export function isOut(p: PlayerRow, now: number): boolean {
  return (p.status !== 'in' && p.status !== 'won') || now - p.updatedAt > IDLE_MS;
}

/** Has this player outlasted everyone, with everyone else out (or gone idle)? */
export function isLastStanding(me: PlayerRow, players: PlayerRow[], now = Date.now()): boolean {
  const others = players.filter((p) => p.userId !== me.userId);
  if (others.length === 0) return false;
  return others.every((p) => isOut(p, now)) && others.every((p) => me.survivedMin > p.survivedMin);
}
