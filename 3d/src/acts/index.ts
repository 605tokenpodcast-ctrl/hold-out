/** Which act each job is shown as. Every job in the game has one (tests/acts.check.ts). */
import type { Act } from '../acts';
import * as build from './build';
import * as camp from './camp';
import * as craft from './craft';
import * as game from './game';
import * as gather from './gather';
import * as hearth from './hearth';
import { props, type Make } from './props';
import * as water from './water';
import * as wood from './wood';

/** What there is to know of a job: the tool the action names, what you carry, and whether you're indoors. */
export interface Job { id: string; tool?: string; /** As the list of actions words it, or what's eaten (its name in the rules). */ label?: string; item?: string; has(item: string): boolean; inside: boolean; /** Whether you're at an open hole in the ice, and whether what you're at is frozen in (a net). */ hole?: boolean; frozen?: boolean;
  /** What there is to take up or let down (`lifting` in carry.ts): how many logs, or which by kind; and whether there's a hide, and food, to go in the pack. Left out: a bit of everything. */
  load?: { logs: number | readonly string[]; hide: boolean; meat: boolean } }
/** One kind of work: its acts, which of them a job is (null: none of its), and what they have in the hands. */
interface Trade { acts: Record<string, Act>; pick(j: Job): string | null; props?: Record<string, Make>; /** Makes one that's not among its acts, for what a job has to carry, the first time it's asked for. */ made?(name: string): Act | null }
const TRADES: Trade[] = [wood, gather, game, water, hearth, craft, build, camp];
export const ACTS: Record<string, Act> = Object.assign({}, ...TRADES.map((t) => t.acts));
export const PROPS: Record<string, Make> = Object.assign({}, props, ...TRADES.map((t) => t.props ?? {}));
export { COVERS } from './camp';
/** The name of the act for a job. */
export function actFor(j: Job): string | null { for (const t of TRADES) { const n = t.pick(j); if (!n) continue; if (!ACTS[n]) { const a = t.made?.(n); if (a) ACTS[n] = a; } return n; } return null; }
