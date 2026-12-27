/**
 * #66 / #78: what the survivor does, and how it sounds, while an action runs: an axe swing,
 * a saw stroke, chipping ice, casting, kneeling at the fire, bending to gather, lashing.
 * Phaser-free so tests can check it. Looks and sound only: it never touches the sim.
 */

export const POSES = ['chop', 'saw', 'chip', 'cast', 'kneel', 'bend', 'lash'] as const;
export type Pose = (typeof POSES)[number];
export type WorkSound = 'axe' | 'hatchet' | 'saw' | 'ice' | 'sharpen' | 'knock' | 'cast' | 'log' | 'gather'
  /** The 3D game's hunt: a bowstring let go, slingshot rubber, and an arrow or stone striking wood or ground, or an animal. */
  | 'bowstring' | 'rubber' | 'strike' | 'hit';

export interface Work {
  pose: Pose;
  /** Milliseconds per frame (4 frames a cycle). */
  frameMs: number;
  /** Frames of the cycle that make a sound (an axe biting, a saw stroke...). */
  hits: number[];
  sound: WorkSound | null;
  /** Only the first cycle sounds (a cast, a log going on). */
  once?: boolean;
  /** The tree comes down at the end. */
  fall?: boolean;
  /** Wood chips fly at each hit. */
  chips?: boolean;
}

export const POSE_FRAMES = 4;

const FIRE = new Set(['fuel-log', 'fuel-gbirch', 'fuel-gspruce', 'fuel-stick', 'bank', 'bank-green', 'relight', 'damp']);
const COOK = new Set(['boil', 'cook', 'tea', 'tea-c', 'smoke', 'salt', 'salt-fish', 'bannock', 'broth', 'drink-raw', 'fry', 'cure']);
const BUILD = new Set(['work', 'lash', 'upkeep', 'mend', 'patch', 'tarproof', 'curtain']);
const CRAFT = new Set(['cordage', 'paracord', 'snowshoes', 'spear', 'sling', 'bonehook', 'pitch-dress', 'fletch', 'bowdrill', 'mendwear', 'rawhide', 'robe', 'relace', 'relash', 'shoulder', 'shoulder-wood']);
const ICE = new Set(['icehole', 'shorehole', 'rechip', 'icetest']);
const GATHER = new Set(['berries', 'roots', 'mushrooms', 'moss', 'boughs', 'bark', 'stones', 'pitch', 'clear', 'bait', 'fill', 'wash', 'haul', 'check', 'tipup', 'tipup-pull', 'chew', 'netup', 'snareup', 'putout', 'dress', 'skin', 'skin-small', 'flesh', 'drag', 'seek', 'back', 'choke', 'sweep', 'setdown', 'unshoulder']);

/** The work for an action id (and the felling tool, when there is one), or null to stand. */
export function workFor(id: string, tool?: string): Work | null {
  if (id === 'fell' || id === 'snag') {
    if (tool === 'saw') return { pose: 'saw', frameMs: 120, hits: [0, 2], sound: 'saw', fall: true, chips: true };
    if (tool === 'hatchet') return { pose: 'chop', frameMs: 95, hits: [2], sound: 'hatchet', fall: true, chips: true };
    return { pose: 'chop', frameMs: 125, hits: [2], sound: 'axe', fall: true, chips: true };
  }
  if (id === 'deadfall') return tool === 'hatchet' ? { pose: 'chop', frameMs: 95, hits: [2], sound: 'hatchet', chips: true } : { pose: 'bend', frameMs: 170, hits: [2], sound: 'gather' };
  if (ICE.has(id)) return { pose: 'chip', frameMs: 110, hits: [2], sound: 'ice' };
  if (id === 'fish') return { pose: 'cast', frameMs: 160, hits: [1], sound: 'cast', once: true };
  if (FIRE.has(id)) return { pose: 'kneel', frameMs: 170, hits: [2], sound: 'log', once: true };
  if (COOK.has(id)) return { pose: 'kneel', frameMs: 200, hits: [], sound: null };
  // Dec 18: studying a spot, you kneel and press a hand to the ground (the words tell what it felt).
  if (id === 'study') return { pose: 'kneel', frameMs: 260, hits: [], sound: null };
  if (id === 'sharpen') return { pose: 'kneel', frameMs: 130, hits: [1, 3], sound: 'sharpen' };
  if (id.startsWith('build-') || BUILD.has(id)) return { pose: 'lash', frameMs: 150, hits: [2], sound: 'knock' };
  if (CRAFT.has(id)) return { pose: 'lash', frameMs: 170, hits: [], sound: null };
  if (GATHER.has(id)) return { pose: 'bend', frameMs: 170, hits: [2], sound: 'gather' };
  return null;
}

/**
 * #78: one chop. A sharp edge bites: a bright, tight crack over a small knock. A dull one
 * thuds: lower, wider, more knock than crack. A hatchet is lighter and higher.
 */
export interface ChopVoice { hz: number; q: number; crack: number; thump: number; thumpHz: number }
export function chopVoice(edge: number, tool: 'axe' | 'hatchet'): ChopVoice {
  const sharp = Math.max(0, Math.min(1, edge / 100));
  const dull = edge < 50 ? 1 - edge / 50 : 0;
  const light = tool === 'hatchet' ? 1 : 0;
  return {
    hz: (900 + 1300 * sharp) * (1 + 0.25 * light),
    q: 0.8 + 1.8 * sharp,
    crack: (0.1 + 0.12 * sharp) * (1 - 0.3 * light),
    thump: (0.18 + 0.3 * dull) * (1 - 0.4 * light),
    thumpHz: 120 + 40 * light - 25 * dull,
  };
}
