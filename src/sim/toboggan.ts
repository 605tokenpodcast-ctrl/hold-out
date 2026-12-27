/**
 * Deep winter, step 2: the toboggan (owner, Dec 26). The winter's one big project for the long evenings: thin
 * boards split from a birch, shaved, steamed and bent, and lashed with cord, by the fire or the fat lamp. On a
 * packed path, the lake ice or a crust it brings three loads home in one. Off the path in deep snow it only
 * ploughs in and sticks, and within a short walk of camp it changes nothing.
 */
import type { Game } from './game';
import type { Action } from './state';
import * as B from './balance';
import { lampHere } from './country';
import { roadHome } from './winter';
import { finished } from './mind';
import * as WOOD from './wood';

export const hasToboggan = (g: Game): boolean => g.count('toboggan') > 0;
/** What this evening takes: rawhide does for cord, and holds better (#296). */
const costOf = (g: Game, e: Evening) => (e.cost.cordage && g.count('rawhide') >= e.cost.cordage ? { ...e.cost, cordage: 0, rawhide: e.cost.cordage } : e.cost);

interface Evening { what: string; cost: Record<string, number>; needs: string; done: string }
const EVENINGS: Evening[] = [
  { what: 'split the boards', cost: { log: 4, bark: 2 }, needs: 'Needs 4 logs and 2 birch bark', done: 'You split the straightest birch in the pile into long boards, tapping the blade along the grain. Two crack across. Three come away clean.' },
  { what: 'shave them thin', cost: {}, needs: '', done: 'You shave the boards down by the fire until they bend in your hands. The floor is ankle deep in curls, and they make fine tinder.' },
  { what: 'bend the front', cost: { stick: 4 }, needs: 'Needs 4 sticks', done: 'You hold the board ends in the steam till they give, bend them up and over, and tie them down to set. The place smells of hot birch.' },
  { what: 'lash it together', cost: { stick: 2, cordage: 4 }, needs: 'Needs 2 sticks and 4 cordage', done: 'You lash the crossbars down and tie on a hauling line. A toboggan, as long as you are and light enough to lift in one hand. On a packed path, the ice or a crust it will bring three loads home in one.' },
];

/** The next evening's work on it, by the fire or the lamp at camp. */
export function tobogganAction(g: Game): Action[] {
  if (hasToboggan(g) || g.season < B.SLED_DAY || g.hour < B.CARVE_FROM_HOUR) return [];
  if (!(g.has('axe') || g.has('hatchet') || g.has('saw'))) return [];
  if (!g.fireNear(3.2) && !g.shelterHere() && !lampHere(g)) return [];
  const n = Math.min(g.s.sled ?? 0, B.SLED_EVENINGS - 1), e = EVENINGS[n];
  return [g.act('toboggan', `Work on a toboggan: ${e.what} (evening ${n + 1} of ${B.SLED_EVENINGS})`, B.SLED_MIN, 1.5, () => {
    const cost = costOf(g, e);
    if (!WOOD.affords(g, cost)) { g.log('There isn\'t the wood for it any more.', 'warn'); return; }
    WOOD.pay(g, cost); if (cost.rawhide) g.s.gear.sledlace = 1;
    g.comfort('toboggan', B.SLED_LIFT, 1);
    g.s.sled = n + 1;
    g.log(e.done, 'good');
    if (g.s.sled < B.SLED_EVENINGS) return;
    delete g.s.sled;
    g.gain('toboggan', 1);
    g.morale(B.SLED_DONE_MORALE);
    g.event('finished a toboggan');
    finished(g);
    g.onPublic?.(`finished a toboggan on day ${g.day}`);
    g.onStructures?.();
  }, g.s.dayFlags.used.includes('toboggan') ? 'You have done what you can on it this evening' : g.inDark() ? 'Too dark for it. Sit by the fire or light the lamp'
    : !WOOD.affords(g, costOf(g, e)) ? e.needs : undefined, 'toboggan')];
}

/** Would it run from here back to camp? (Close to camp it makes no odds: you carry.) */
export function tobogganRuns(g: Game): boolean {
  if (!hasToboggan(g) || g.s.gear.sledbroke) return false;
  const to = g.haulAnchor();
  return !!to && Math.hypot(to.x + 0.5 - g.s.x, to.y + 0.5 - g.s.y) > B.HAUL_FREE_TILES && roadHome(g);
}
