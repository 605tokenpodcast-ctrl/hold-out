/** Living: sleeping, eating, drinking, dressing wounds, the pack, the coat, the journal, cards, the harmonica. */
import { type Act } from '../acts';
import type { Job } from './index';
import type { Make } from './props';

export const props: Record<string, Make> = {};
export const acts: Record<string, Act> = {};
export function pick(_j: Job): string | null { return null; }
