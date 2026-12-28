/** Gathering and looking: berries, mushrooms, roots, stones, moss, arrows, a photograph, a call, a sling. */
import { type Act } from '../acts';
import type { Job } from './index';
import type { Make } from './props';

export const props: Record<string, Make> = {};
export const acts: Record<string, Act> = {};
export function pick(_j: Job): string | null { return null; }
