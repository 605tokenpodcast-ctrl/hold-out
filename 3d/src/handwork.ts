/** Work done with a knife in the hand. The 2D game shows it as lashing, gathering, or nothing, so what's added is only for here. */
import { workFor, type Work } from '../../src/game/work-look';

const CARVE = new Set(['spear', 'bonehook', 'carve']), CUT = new Set(['haul', 'wolfkill']);

/** The work for an action, and what's in your hand for it; `has` tells what you carry. */
export function handWork(id: string, tool: string | undefined, has: (item: string) => boolean): { work: Work | null; tool?: string } {
  const work = workFor(id, tool);
  if (!has('knife') && !has('multitool')) return { work, tool };
  if (CARVE.has(id)) return { work: { ...(work ?? { frameMs: 170, hits: [], sound: null }), pose: 'lash' }, tool: 'knife' };
  if (CUT.has(id)) return { work: { ...(work ?? { frameMs: 170, hits: [], sound: null }), pose: 'bend' }, tool: 'knife' };
  return { work, tool };
}
