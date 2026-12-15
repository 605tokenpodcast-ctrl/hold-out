/**
 * Recommended kits, one for each way of playing (owner, Dec 15). The first is the one the
 * "recommended kit" button has always filled in (#kpreset), so tests and tools that click it keep working.
 * Each was checked with the careful and careless bots over 12 seeds and 2 drops (tests/kits.test.ts keeps a light check).
 */
/** `light`: the same style in 7 items, for a #117 light-pack challenge (it still carries everything `how` leans on). */
export interface StyleKit { id: string; name: string; items: string[]; light: string[]; how: string }

export const STYLE_KITS: StyleKit[] = [
  {
    id: 'allround', name: 'All-rounder',
    items: ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag'],
    light: ['axe', 'saw', 'pot', 'line', 'net', 'snare', 'bag'],
    how: 'A bit of everything, and the safest first run. Fish and keep the net set, run snares in the trees, and build a log cabin with the axe and saw before the deep cold.',
  },
  {
    id: 'fisher', name: 'Lake fisher',
    items: ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'salt'],
    light: ['axe', 'saw', 'pot', 'line', 'net', 'bag', 'salt'],
    how: 'Live off the lake. Fish every day, keep the net set, and salt what you can\'t eat so it keeps. Once the ice is solid, chop holes with the axe and set tip-ups.',
  },
  {
    id: 'trapper', name: 'Trapper',
    items: ['axe', 'saw', 'knife', 'pot', 'line', 'snare', 'tarp', 'paracord', 'bag', 'salt'],
    light: ['axe', 'saw', 'pot', 'line', 'snare', 'bag', 'salt'],
    how: 'Set your snares in cover, bait them and check them every day. Fell with the quiet saw so the game stays close, and salt the meat so it doesn\'t draw the bear.',
  },
  {
    id: 'hunter', name: 'Hunter',
    items: ['axe', 'saw', 'knife', 'pot', 'line', 'bow', 'tarp', 'paracord', 'bag', 'salt'],
    light: ['axe', 'saw', 'pot', 'line', 'bow', 'bag', 'salt'],
    how: 'The hardest start and the biggest meals. Fish while you learn the woods, look for fresh tracks, hunt in the dawn and dusk light, and salt the meat from a deer or moose so none of it spoils.',
  },
  {
    id: 'builder', name: 'Cabin builder',
    items: ['axe', 'saw', 'shovel', 'knife', 'pot', 'line', 'net', 'rope', 'bag', 'pemmican'],
    light: ['axe', 'saw', 'shovel', 'pot', 'line', 'rope', 'pemmican'],
    how: 'Put everything into a snug cabin early. The rope gives plenty of cordage for a rack and a cache, the shovel digs a fire pit and banks snow round the walls, and the pemmican feeds you while you build. No tarp, so your first nights are by the fire.',
  },
  {
    id: 'comfort', name: 'Steady mind',
    items: ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'bag', 'cards', 'journal'],
    light: ['axe', 'pot', 'line', 'net', 'bag', 'cards', 'journal'],
    how: 'For when the long dark nights wear you down. Cards on storm days and the journal each evening keep your spirits up, while the line and net feed you.',
  },
  {
    id: 'wild', name: 'Wild challenge',
    items: ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'bag', 'harmonica'],
    light: ['axe', 'saw', 'pot', 'line', 'snare', 'bag', 'harmonica'],
    how: 'For a challenge with bad luck turned on. Play the harmonica in the evening and no bear comes near camp that night. Fish and snares both, so one lean spell doesn\'t empty your pot.',
  },
];
