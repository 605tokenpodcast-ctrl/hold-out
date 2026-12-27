/**
 * #89 Carving on long evenings, and #90 the camp companion (owner's picks, Dec 15).
 *
 * With a knife, hatchet or multi-tool and a stick, an hour of whittling once an evening by the fire (or the
 * fat lamp): it lifts you like the journal does, a little less, and it counts as company against the long
 * dark (#48). Evening by evening it makes a little figure, a spoon, a cup and a set of game pieces. They sit
 * in your shelter and show on the end card. The little figure comes first: once it sits by your fire, being
 * alone wears on you a little less, and you can talk things over with it of an evening.
 */
import type { Game } from './game';
import type { Action } from './state';
import * as B from './balance';
import * as COUNTRY from './country';
import * as MIND from './mind';

export interface Piece { id: string; name: string; evenings: number; done: string }
export const PIECES: Piece[] = [
  { id: 'figure', name: 'a little figure', evenings: 2, done: 'You finish a little wooden figure, no bigger than your thumb: a hooded someone, sitting with knees drawn up. You set it by the fire, facing you.' },
  { id: 'spoon', name: 'a spoon', evenings: 2, done: 'You finish a birch spoon, the bowl smoothed down with the back of the blade. Broth tastes better out of it.' },
  { id: 'cup', name: 'a cup', evenings: 3, done: 'You finish a cup hollowed from a burl. It leaks a little at first, then swells tight.' },
  { id: 'pieces', name: 'a set of game pieces', evenings: 4, done: 'You finish a set of game pieces, sixteen of them, light and dark. Nobody to play with, but they look good lined up.' },
];

/** Something to carve with. */
export function blade(g: Game): string | null {
  return g.has('knife') ? 'knife' : g.has('multitool') ? 'multi-tool' : g.has('hatchet') ? 'hatchet' : null;
}
/** Enough light to carve by: daylight, the fire, or the fat lamp. */
const light = (g: Game) => !g.inDark();
/** At camp: by a fire or in your shelter. */
const atCamp = (g: Game) => !!g.fireNear(3.2) || !!g.shelterHere() || COUNTRY.lampHere(g);

export const companion = (g: Game) => (g.s.carved ?? []).includes('figure');

/** The next thing to carve (or keep carving), or null once all of them are done. */
function next(g: Game): Piece | null {
  const cur = g.s.carving;
  if (cur) return PIECES.find((p) => p.id === cur.piece) ?? null;
  const done = g.s.carved ?? [];
  return PIECES.find((p) => !done.includes(p.id)) ?? null;
}

export function carveAction(g: Game): Action[] {
  const b = blade(g);
  if (!b || g.hour < B.CARVE_FROM_HOUR || !atCamp(g)) return [];
  const p = next(g);
  const at = g.s.carving?.evenings ?? 0;
  const label = p ? `Whittle ${p.name} by the fire (evening ${at + 1} of ${p.evenings})` : 'Whittle by the fire';
  return [g.act('carve', label, B.CARVE_MIN, 1.2, () => {
    g.spend({ stick: 1 });
    g.comfort('carve', B.CARVE_LIFT, B.CARVE_FADE);
    if (!p) { g.log('You whittle a stick down to a heap of curled shavings. Your hands are busy and your mind goes quiet.', 'good'); return; }
    const n = (g.s.carving?.evenings ?? 0) + 1;
    if (n < p.evenings) {
      g.s.carving = { piece: p.id, evenings: n };
      g.log(`You work on ${p.name} with the ${b}. The shape is coming.`, 'good');
      return;
    }
    g.s.carving = null;
    (g.s.carved ??= []).push(p.id);
    g.log(p.done, 'good');
    g.event(`carved ${p.name}`);
    MIND.finished(g);
    g.onStructures?.();
  }, g.s.dayFlags.used.includes('carve') ? 'You\'ve carved this evening already' : !light(g) ? 'Too dark to carve. Sit by the fire or light the lamp' : g.count('stick') < 1 ? 'Needs a stick to carve' : undefined, 'carve')];
}

/** #90: talk things over with the little figure, once an evening. */
export function talkAction(g: Game): Action[] {
  if (!companion(g) || g.hour < B.CARVE_FROM_HOUR || !atCamp(g) || g.s.dayFlags.used.includes('talk')) return [];
  return [g.act('talk', 'Talk the day over with your little wooden figure', 10, 1, () => {
    g.comfort('talk', B.TALK_LIFT, B.TALK_FADE);
    g.log('You tell the little figure about the day. It listens, as it always does. Saying it out loud helps.', 'good');
  }, undefined, 'talk')];
}

/** Evenings spent like this count as company against the long dark (#48) and the lonely nights (#10). */
export const COMPANY = ['carve', 'talk'];
