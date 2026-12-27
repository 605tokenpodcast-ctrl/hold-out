/**
 * Arrows (#290). You bring a quiverful. One that kills is usually there to pull out again; one that misses is out in the
 * brush or under the snow, and may or may not be found; one that meets a stone is two sticks. With feathers, pitch and a
 * straight stick you can make your own, and they fly like it. No arrows, no hunting with the bow.
 */
import type { Game, Roll } from './game';
import type { Action } from './state';
import * as B from './balance';
import { Tile } from './world';
import { snowCover } from './climate';
import { deepAt } from './winter';

/** An arrow you know is out there: where you shot it from, whether you made it, how often you've looked, and whether snow has come down on it since. */
export interface Stray { x: number; y: number; rough?: true; tries: number; under?: true }

export const quiver = (g: Game): number => (g.s.gear.arrows ?? 0) + (g.s.gear.rough ?? 0);
export const NO_ARROWS = 'Your quiver is empty';
/** Is the next one on the string one of your own? The good ones go first. */
export const nextRough = (g: Game): boolean => (g.s.gear.arrows ?? 0) <= 0;

/** The quiver as your pack has it: how full to the eye, whose make they are, and any broadheads you've saved. */
export function quiverWords(g: Game): string {
  const { rough = 0, heads = 0 } = g.s.gear, n = quiver(g), own = 'your own make';
  const has = n >= 7 ? 'a full quiver' : n >= 3 ? 'a half-empty quiver' : n === 2 ? 'a couple of arrows' : n === 1 ? 'one arrow' : 'an empty quiver';
  const make = rough <= 0 ? '' : rough >= n ? (n > 2 ? `, all of it ${own}` : ` of ${own}`) : n > 2 ? `, some of it ${own}` : `, one of ${own}`;
  return `${has}${make}${heads > 0 ? heads > 1 ? ', a few saved broadheads' : ', a saved broadhead' : ''}`;
}

/** One off the quiver. Says whether it was one of your own. */
export function nock(g: Game): boolean {
  const rough = nextRough(g), k = rough ? 'rough' : 'arrows';
  g.s.gear[k] = Math.max(0, (g.s.gear[k] ?? 0) - 1);
  return rough;
}
const back = (g: Game, rough: boolean) => { const k = rough ? 'rough' : 'arrows'; g.s.gear[k] = (g.s.gear[k] ?? 0) + 1; };
/** What's left, when it's few enough to think about. */
export function few(g: Game) {
  const n = quiver(g);
  if (n === 2) g.log('Only a couple of arrows left in the quiver.', 'warn');
  else if (n === 1) g.log('One arrow left in the quiver.', 'warn');
  else if (n === 0) g.log('The quiver is empty.', 'warn');
}
/** Snapped. A broadhead can be worth saving; a point you hardened in the fire is not. */
function snapped(g: Game, roll: Roll, rough: boolean, how: string) {
  const head = !rough && roll() < B.ARROW_HEAD;
  if (head) g.s.gear.heads = (g.s.gear.heads ?? 0) + 1;
  g.log(`${how}${head ? ' You keep the broadhead.' : ''}`, 'warn');
  few(g);
}

/** It has done its work: out it comes, or it broke on bone. */
export function struck(g: Game, roll: Roll, rough: boolean, big: boolean) {
  if (roll() < (big ? B.ARROW_BONE : B.ARROW_BIRD)) snapped(g, roll, rough, big ? 'The shaft has snapped off against a rib.' : 'The arrow went through and split on the root behind.');
  else back(g, rough);
}
/** Hit, and never found: sometimes the arrow is there on the trail. */
export function carriedOff(g: Game, roll: Roll, rough: boolean) {
  if (roll() < B.ARROW_CARRIED) { g.log('It took the arrow with it.'); few(g); } else { back(g, rough); g.log('You find the arrow on the trail, bloody to the feathers.'); }
}
/** A miss. It snaps on a stone, or it's out there somewhere. */
export function missed(g: Game, roll: Roll, rough: boolean) {
  const rock = g.tileAt(g.tx, g.ty) === Tile.Rock || g.objectsNear(3).some((o) => o.type === 'rocks');
  if (roll() < (rock ? B.ARROW_ROCK : B.ARROW_SNAP)) { snapped(g, roll, rough, rock ? 'You hear it crack on the rock. The shaft is in two pieces.' : 'It has split along its length against a trunk.'); return; }
  const list = (g.s.strays ??= []);
  list.push({ x: g.tx, y: g.ty, ...(rough ? { rough } : {}), tries: 0 });
  if (list.length > B.STRAYS) list.shift();
  g.log(snowCover(g.season) > 0.3 ? 'The arrow has gone in under the snow somewhere out there, and left hardly a mark.' : 'The arrow has gone skipping off into the brush.');
  few(g);
}

/** Look for one you lost near here. */
export function seekAction(g: Game): Action[] {
  const near = (g.s.strays ?? []).filter((a) => Math.hypot(a.x - g.tx, a.y - g.ty) <= 3);
  if (!near.length) return [];
  const a = near[0], snow = snowCover(g.season);
  return [g.act('seek', near.length > 1 ? 'Search for the arrows you lost here' : 'Search for the arrow you lost here', B.SEEK_MIN, 2, () => {
    const list = g.s.strays ?? [];
    if (!list.includes(a)) return;
    const deep = !!a.under || deepAt(g, a.x, a.y);
    if (snow > 0.3) g.wet(3);
    if (g.rng.chance(B.SEEK_FOUND[deep ? 2 : snow > 0.3 ? 1 : 0] * (g.inDark() ? 0.4 : 1))) {
      g.s.strays = list.filter((o) => o !== a); back(g, !!a.rough);
      g.log(snow > 0.3 ? 'You comb the snow with your fingers a yard at a time, and there it is, lying flat a hand down.' : 'You quarter back and forth till you see the feathers, low in the brush. Not a mark on it.', 'good');
      return;
    }
    a.tries++;
    if (a.tries >= B.SEEK_TRIES) { g.s.strays = list.filter((o) => o !== a); g.log('You have been over every yard of it, and over it again. That arrow is gone.', 'warn'); g.morale(-1); }
    else g.log(snow > 0.3 ? 'You dig and sift till you can\'t feel your hands. Nothing.' : 'You walk the line of it twice, bent double. Nothing.');
  })];
}
/** A night's snow comes down on what's lying out. */
export function newDay(g: Game, weather: string) { if (weather === 'snow' || weather === 'blizzard') for (const a of g.s.strays ?? []) a.under = true; }

/** Feathers off a bird, if you have a bow to use them for. */
export function plucked(g: Game) { if (g.has('bow')) g.s.inv.feather = Math.min(B.FEATHERS_MOST, (g.s.inv.feather ?? 0) + B.FEATHERS); }

/** Two arrows of your own. */
export function fletchOption(g: Game, m: (n: number) => number): Action[] {
  if (!g.has('bow')) return [];
  const heads = Math.min(2, g.s.gear.heads ?? 0), blade = g.has('knife') || g.has('hatchet') || g.has('multitool'), cost = { stick: 2, feather: 4, pitch: 1 };
  const fire = !!g.fireNear(3.2);
  return [g.act('fletch', `Make two arrows (2 sticks, 4 feathers, 1 pitch${heads ? heads > 1 ? ', 2 saved broadheads' : ', a saved broadhead' : ''})`, m(B.FLETCH_MIN) + (2 - heads) * B.FLETCH_HARDEN / 2, 1.3, () => {
    g.spend(cost); g.s.gear.rough = (g.s.gear.rough ?? 0) + 2; g.s.gear.heads = Math.max(0, (g.s.gear.heads ?? 0) - heads);
    g.log(`You shave two shoots as straight as they'll come, set split feathers in pitch, and ${heads > 1 ? 'bind the saved broadheads on' : heads ? 'bind the saved broadhead on one and harden the point of the other in the coals' : 'harden the points in the coals'}. They have a bend in them you can see from here. They'll do.`, 'good');
  }, !blade ? 'Needs a knife, multi-tool or hatchet' : !g.canAfford(cost) ? g.count('feather') < 4 ? 'Needs 4 feathers off a bird, 2 sticks and 1 spruce pitch' : 'Needs 2 sticks and 1 spruce pitch'
    : heads < 2 && !fire ? 'Needs a fire to harden the points in' : quiver(g) >= B.QUIVER + 3 ? 'The quiver is full' : undefined)];
}
