/**
 * What weeks alone do that nobody else would see (#286 to #288): dreams of food and home on winter nights, your own
 * face in still water when there is less of it, and a word or a name that won't come. Things you notice and nothing
 * more: none of it costs or gives you anything, and each line is said once in a run. Worked out from the run's seed
 * and what has already been said, never the dice, so it moves nobody else's luck.
 */
import type { Game } from './game';
import * as B from './balance';
import { iceState, darkness } from './climate';
import { hash2 } from './rng';

export interface AloneState { /** The day of your last dream, and how many of food and of home you've had. */ dream?: number; food?: number; home?: number; /** The day a word last failed you, and how many times it has. */ word?: number; words?: number }

/** The `n`th line of a list in this run's own order: no two runs alike, and none said twice. */
const nth = (g: Game, salt: number, lines: readonly string[], n: number): string | undefined => (n < lines.length ? [...lines].map((l, i) => [hash2(g.s.seed ^ salt, i), l] as const).sort((a, b) => a[0] - b[0])[n][1] : undefined);
/** One time in so many, by the day (and the hour). */
const oneIn = (g: Game, salt: number, k: number, many: number) => hash2(hash2(g.s.seed ^ salt, g.day), k) % many === 0;

// ---------- #286 Dreams ----------

export const FOOD_DREAMS = [
  'You dreamed of your own kitchen, onions in butter and the window steamed up. You wake with the taste of it still in your mouth, and it is a while before it goes.',
  'In the dream somebody kept filling your plate. You wake up chewing.',
  'You dreamed of bread. Only bread, a whole warm loaf of it, and nobody hurrying you.',
  'All night you stood in a shop you used to know, reading the labels, and could not choose. You would take any of it now.',
  'You dreamed you had found a chocolate bar in your coat. You lie there a minute, and then you check the pocket.',
  'You were at a long table, and the dish was just coming round to you when you woke. You keep your eyes shut a little longer, in case.',
] as const;
export const HOME_DREAMS = [
  'Somebody called your name from the next room, in a voice you know. You had answered before you remembered where you are.',
  'You dreamed of a hot tap running, and nothing else happened in it at all. You could have stayed there for days.',
  'You were driving home in the rain with the radio on. You wake with your hands still closed round the wheel.',
  'In the dream it was an ordinary evening at home: shoes by the door, a light left on for you. It takes you a minute to be here again.',
  'You dreamed of a dog you knew when you were small. It was so glad to see you.',
  'You dreamed they were all in the kitchen, talking, and you stood in the doorway in your boots and listened. Nobody wanted anything from you.',
] as const;

/** You wake from a long sleep. `sound`: nothing broke it and nothing else about it wanted saying. True if you had been dreaming. */
export function dream(g: Game, slept: number, sound: boolean): boolean {
  const lost = g.lostPct(), a = g.s.alone ?? {};
  if (!sound || slept < B.DREAM_SLEEP || !(g.day >= B.DREAM_DAY || (g.day >= B.DREAM_HUNGRY_DAY && lost >= B.DREAM_THIN))) return false;
  if (g.day - (a.dream ?? -99) < B.DREAM_GAP || !oneIn(g, 0x2860, 0, B.DREAM_ODDS)) return false;
  // Hungry, you mostly dream of food; fed, as often of home.
  const of = hash2(g.s.seed ^ 0x2861, g.day) % 100 < (lost >= B.DREAM_THIN ? 85 : 45) ? 'food' : 'home', n = a[of] ?? 0;
  const line = nth(g, of === 'food' ? 0x2862 : 0x2863, of === 'food' ? FOOD_DREAMS : HOME_DREAMS, n);
  if (!line) return false;
  g.s.alone = { ...a, dream: g.day, [of]: n + 1 };
  g.log(line);
  return true;
}

// ---------- #287 Your face in the water ----------

export const FACES = {
  lake: [
    'The water is so still that you see yourself in it before you see the stones. The cheeks have fallen in. You touch your face to be sure whose it is.',
    'You lean out over the water, and a stranger leans up to meet you, all eyes and cheekbones. It is a moment before either of you moves.',
  ],
  creek: [
    'In a slow bend of the creek there is a face you don\'t know, worn down to the bone and the weather. You look at it longer than you meant to.',
    'The creek holds still for a moment, and somebody hollow-cheeked looks out of it at you. You had thought you were looking better than that.',
  ],
  hole: [
    'Someone looks up at you out of the hole in the ice, cheeks fallen in, eyes too big for the face. You lift a hand, and so do they.',
    'Black water, and a face in it that you would pass in the street. You turn your head to the light and back. So that is what the winter has been doing.',
  ],
} as const;
/** The second time, when there's a good deal less of you again. */
export const FACE_AGAIN = [
  'The face in the water is still there, and there is less of it than last time. You are the one who looks away.',
  'You had made your peace with the face in the water. This one is older. You drop a pebble of ice on it and go on with what you were doing.',
] as const;

/** By open water, drinking or filling the pot, or only standing there. */
export function atWater(g: Game) {
  const seen = g.s.survivor.warned, lost = g.lostPct(), again = !!seen.face;
  if (seen.face2 || g.day < B.FACE_DAY || lost < (again ? B.FACE_THIN[1] : B.FACE_THIN[0])) return;
  if (darkness(g.day, g.hour) > 0.4 || !['clear', 'overcast', 'snow'].includes(g.climate.weather) || g.shelterHere()) return; // it takes light, and still water
  const where = g.iceHoleNear() ? 'hole' : g.lakeNear() && !g.lakeFrozen() ? 'lake' : g.creekNear() && iceState(g.season) !== 'solid' ? 'creek' : null;
  if (!where) return;
  const lines: readonly string[] = again ? FACE_AGAIN : FACES[where];
  seen[again ? 'face2' : 'face'] = true;
  g.log(lines[hash2(g.s.seed ^ 0x2870, again ? 1 : 0) % lines.length]);
}

// ---------- #288 A word that won't come ----------

export const WORDS = [
  'You reach for the word for the thing you pour tea out of, and there is nothing there. You can see it, blue, with a chip in the spout. You are halfway through something else before it comes to you: teapot.',
  'You try to name everyone on your street, house by house, and stop at the third door. You can see their face. The name is gone.',
  'There is somebody you worked beside for years, and you cannot find their name. You go through the alphabet for it, twice, and give it up.',
  'You are talking out loud, to hear somebody talk, and the last word of the sentence will not come. You leave the sentence where it is.',
  'What do you call it, the little room by the front door where the coats hang? You had one for years. You stand there with your hand out, as if you could feel for it.',
] as const;

/** Called every game minute you're awake. `quiet`: you're sitting, or doing something small. */
export function minute(g: Game, quiet: boolean) {
  if (!quiet) return;
  const s = g.s;
  if (g.day >= B.FACE_DAY && !s.survivor.warned.face2) atWater(g);
  if (g.day < B.WORD_DAY || s.minute % 60 !== 17) return;
  const a = s.alone ?? {}, n = a.words ?? 0;
  if (n >= B.WORD_TIMES || g.day - (a.word ?? -99) < B.WORD_GAP || !(g.fireNear(3.2) || g.shelterHere())) return;
  const strained = s.survivor.morale < B.WORD_LOW || (s.mind?.shut ?? 0) > B.MIND_FREE;
  if (!oneIn(g, 0x2880, Math.floor(g.hour), strained ? B.WORD_ODDS_LOW : B.WORD_ODDS)) return;
  s.alone = { ...a, word: g.day, words: n + 1 };
  g.log(nth(g, 0x2881, WORDS, n)!);
}
