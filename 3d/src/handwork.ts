/** Work done with a knife in the hand. The 2D game shows it as lashing, gathering, or nothing, so what's added is only for here. */
import { POSE_FRAMES, workFor, type Pose, type Work } from '../../src/game/work-look';

const CARVE = new Set(['spear', 'bonehook', 'carve', 'fletch', 'bowdrill', 'rawhide', 'mendwear', 'flesh']), CUT = new Set(['haul', 'wolfkill', 'dress', 'skin', 'skin-small']);

/** The work for an action, and what's in your hand for it; `has` tells what you carry. */
export function handWork(id: string, tool: string | undefined, has: (item: string) => boolean): { work: Work | null; tool?: string } {
  let work = workFor(id, tool);
  if (work && id === 'flesh') work = { ...work, pose: 'lash' }; // it stands before you in its frame (#296)
  if (work && id === 'cure') work = { ...work, pose: 'lash', hits: [1, 3] }; // rubbed soft with your knuckles
  if (!has('knife') && !has('multitool')) return { work, tool };
  if (CARVE.has(id)) return { work: { ...(work ?? { frameMs: 170, hits: [], sound: null }), pose: 'lash' }, tool: 'knife' };
  if (CUT.has(id)) return { work: { ...(work ?? { frameMs: 170, hits: [], sound: null }), pose: 'bend' }, tool: 'knife' };
  return { work, tool };
}

/** How long one beat takes somebody doing it for real, ms: an axe goes round in a good second, not half of one as the 2D sprite's does. */
const BEAT: Record<Pose, number> = { chop: 1150, saw: 950, chip: 1000, cast: 640, kneel: 1500, bend: 1500, lash: 1350 }, QUICK: Record<string, number> = { 'chop hatchet': 800, 'lash knife': 950, 'bend knife': 1300 };
/** The same work at a person's pace, over the `ms` it's shown for: whole strokes of it, the last sound just before the end. */
export function paced(work: Work, tool: string | undefined, ms: number): Work {
  if (work.pose === 'cast') return work;
  const want = QUICK[`${work.pose} ${tool}`] ?? (work.sound === 'sharpen' ? 850 : BEAT[work.pose]); if (!work.hits.length) return { ...work, frameMs: want / POSE_FRAMES };
  const end = Math.max(...work.hits) / POSE_FRAMES + 0.12;
  return { ...work, frameMs: ms / (Math.max(0, Math.round(ms / want - end + 0.2)) + end) / POSE_FRAMES };
}
