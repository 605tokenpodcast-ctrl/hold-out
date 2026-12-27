/**
 * Lighting a fire (#297): matches while they last, then the ferro rod, which wears a little with every strike and more
 * with the ones that fail, and after that a bow drill, wood on wood, which anyone can make and nobody likes.
 */
import type { Game } from './game';
import type { Action } from './state';
import * as B from './balance';

export type Lighter = 'match' | 'ferro rod' | 'bow drill';
const rodLeft = (g: Game) => (g.s.gear.rod ?? 0) + (g.s.gear.rod2 ?? 0);

/** What you'd light the next one with, or null if there's nothing. */
export function lighter(g: Game): Lighter | null {
  return g.s.gear.matches > 0 ? 'match' : rodLeft(g) > 0 ? 'ferro rod' : g.count('bowdrill') > 0 ? 'bow drill' : null;
}
/** Minutes it takes over a lay that's ready, and how hard they are. */
export function lighting(g: Game): [number, number] {
  const by = lighter(g);
  return by === 'match' ? [5, 1.5] : by === 'bow drill' ? [B.DRILL_MIN, B.DRILL_WORK] : [15, 1.5];
}
export const NO_LIGHT = 'Nothing left to strike a light with';

/** The rod in use: the issued one till it's gone, then the spare. In the wet the spare's fatter sparks come out first. */
function rod(g: Game, foul: boolean): 'rod' | 'rod2' {
  const { rod: one, rod2: two } = g.s.gear;
  return two > 0 && (foul || one <= 0) ? 'rod2' : 'rod';
}
function wear(g: Game, k: 'rod' | 'rod2', n: number) {
  const was = g.s.gear[k], now = Math.max(0, was - n);
  g.s.gear[k] = now;
  if (now <= 0) g.log(rodLeft(g) > 0 ? 'The last of the ferro rod crumbles off its handle. You still have the other.' : 'The last of the ferro rod crumbles off its handle. No more easy sparks.', 'warn');
  else if (was > B.ROD_THIN && now <= B.ROD_THIN) g.log('The ferro rod is worn thin as a pencil lead. The sparks come small and orange now.', 'warn');
}

/** Strike a light. True if the tinder caught. */
export function strike(g: Game): boolean {
  const w = g.climate.weather, covered = !!g.shelterHere(), by = lighter(g);
  const open = !covered && (w === 'rain' || w === 'snow' || w === 'blizzard' || w === 'wind'), wet = g.s.survivor.wetness > 40;
  if (!by) { g.log('You have nothing left to strike a light with.', 'warn'); return false; }
  if (by === 'match') {
    g.s.gear.matches--;
    if (g.s.gear.matches === 0) g.log(`That was your last match.${rodLeft(g) > 0 ? ' Back to the ferro rod.' : ''}`, 'warn');
    if (w === 'blizzard' && !covered && g.rng.chance(0.1)) { g.log('The wind snuffs the match out.', 'warn'); return false; }
    return true;
  }
  if (by === 'bow drill') return drill(g, open, wet);
  const k = rod(g, open || wet), thin = g.s.gear[k] <= B.ROD_THIN;
  const fail = ((open ? 0.3 : 0) + (wet ? 0.3 : 0)) * (k === 'rod2' ? 0.3 : 1) + (thin ? B.ROD_WEAK : 0);
  if (g.rng.chance(fail)) {
    g.log(wet ? 'Your hands are too wet and cold. The sparks won\'t take.' : open ? 'The sparks won\'t take in this weather.' : 'You scrape and scrape at what is left of the rod, and the sparks die before they reach the bark.', 'warn');
    wear(g, k, B.ROD_FAIL);
    return false;
  }
  wear(g, k, B.ROD_STRIKE);
  return true;
}

const MISSED = [
  'You saw at the bow till your arms shake. A thread of smoke, a pinch of brown dust, and nothing.',
  'The spindle squeals and slips, and squeals and slips. The wood is only polished black.',
  'There is a coal, the size of a match head. You tip it into the bark and breathe on it, and it goes grey.',
];
function drill(g: Game, open: boolean, wet: boolean): boolean {
  const fail = Math.min(B.DRILL_MOST, B.DRILL_FAIL + (open ? B.DRILL_OPEN : 0) + (wet ? B.DRILL_WET : 0));
  if (!g.rng.chance(fail)) { g.log('Smoke, then more smoke, then a red coal in the dust. You carry it to the bark in your cupped hands and breathe it into flame.', 'good'); return true; }
  g.log(open || wet ? 'The board is damp and so are you. The dust comes off it dark and will not smoulder.' : MISSED[g.rng.int(0, MISSED.length - 1)], 'warn');
  if (g.rng.chance(B.DRILL_SNAPS)) { g.spend({ bowdrill: 1 }); g.log('The cord wears through and the spindle flies off across the floor. You\'ll have to make another.', 'warn'); }
  return false;
}

/** Making one: once the rod is on its way out, and always when it's gone. */
export function drillCraft(g: Game, m: (n: number) => number): Action[] {
  if (rodLeft(g) > B.DRILL_FROM || g.count('bowdrill') > 0) return [];
  const blade = ['knife', 'multitool', 'hatchet', 'axe'].some((k) => g.has(k)), stone = g.count('stone') > 0;
  return [g.act('bowdrill', 'Carve a bow drill to make fire with (3 sticks, 1 cordage)', m(Math.round(B.DRILL_MAKE * (blade ? 1 : B.DRILL_STONE))), 1.5, () => {
    g.spend({ stick: 3, cordage: 1 }); g.gain('bowdrill', 1);
    g.log(`A bow, a spindle, a notched board and a socket for your palm${blade ? '' : ', all of it scraped out with a split stone'}. Now it only wants dry air and a strong arm.`, 'good');
  }, !blade && !stone ? 'Needs a blade, or a stone to split for an edge' : !g.canAfford({ stick: 3, cordage: 1 }) ? 'Needs 3 sticks and 1 cordage' : undefined)];
}
