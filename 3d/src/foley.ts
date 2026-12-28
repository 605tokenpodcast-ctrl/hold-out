/** What the survivor's hands are heard doing, moment by moment (acts.ts tells when). */
import { workFor, type Pose } from '../../src/game/work-look';
import { frozenCut } from './gearsounds';
import { knifeWork, stroke } from './huntnoises';
import { sound } from '../../src/ui/sound';

/** A blow on its way, landing, or wrenched free; a stroke out or home; a hand reaching, taking or putting down; the body getting down or up; and a shovelful. */
export type Moment = 'swing' | 'strike' | 'free' | 'push' | 'pull' | 'reach' | 'grab' | 'place' | 'shift' | 'dig';
export interface Cue { what: Moment; /** The action's id. */ job: string; tool?: string; pose: Pose; /** How sharp the edge is, 0..100. */ edge: number; /** How hard, 0..1. */ k?: number; /** What's being cut is frozen. */ icy?: boolean; /** The last stroke of it. */ last?: boolean; /** Where in the world, metres. */ at?: { x: number; y: number; z: number } }

export function foley(c: Cue) {
  const w = workFor(c.job, c.tool), cut = knifeWork(c.job), saws = c.pose === 'saw' || !!cut, now = saws ? c.what === 'pull' || c.what === 'push' || c.what === 'strike' : c.what === 'strike' || c.what === 'place' || c.what === 'grab' && !w?.hits.length;
  if (!now) return;
  if (c.icy) frozenCut(); else if (cut) stroke(cut); else if (w?.sound) sound.work(w.sound, c.edge);
}
