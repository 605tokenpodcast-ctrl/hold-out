/**
 * #13 The quinzhee (owner's picks, Dec 15): once the snow is deep, heap it into a mound (quicker with a
 * shovel), let it settle a few hours, then hollow it out. Inside it stays near freezing on your body heat
 * alone, however cold the night. No fire inside it (a fire would melt it), and it needs an air hole: sleep
 * in it with the hole drifted shut and you wake with a pounding head.
 *
 * It gives kits with no axe or saw a real deep-winter shelter without making fire any stronger.
 */
import type { Game } from './game';
import type { Structure, Action } from './state';
import * as B from './balance';
import { snowCover, type Weather, type WinterMark } from './climate';
import { laterWords, recipe } from './data';

export const isQuinzhee = (st: Structure | null | undefined): boolean => st?.type === 'quinzhee';

/** Share of the time the snow work takes: a shovel moves it quicker. */
export function pace(g: Game): number { return g.has('shovel') ? B.QUINZHEE_SHOVEL : 1; }

/** Snow you can't heap: all through the thaw, the cold evenings of it too, for a roof heaped then has sagged again by morning. */
const tooWet = (g: Game) => (g.thawing() || g.climate.mark === 'thaw' ? 'The snow is too wet to hold its shape' : null);

/** Why you can't start one here, or null. */
export function blocker(g: Game): string | null {
  if (snowCover(g.season) < B.QUINZHEE_SNOW) return 'Needs deep snow';
  const wet = tooWet(g); if (wet) return wet;
  if (g.s.structures.some((s) => s.type === 'campfire' && s.x === g.tx && s.y === g.ty)) return 'Not on top of your fire';
  return null;
}
/** A campfire can't go where a quinzhee stands. */
export function fireBlocker(g: Game, at: { x: number; y: number } = { x: g.tx, y: g.ty }): string | null {
  return g.s.structures.some((s) => isQuinzhee(s) && s.x === at.x && s.y === at.y) ? 'A fire would melt the quinzhee' : null;
}

/** After some work: once the heap is up, it has to settle before you dig it out. */
export function worked(g: Game, st: Structure) {
  if (st.built || st.progress < B.QUINZHEE_HEAP || st.settleAt !== undefined) return;
  st.settleAt = g.s.minute + B.QUINZHEE_SETTLE;
  g.log('The heap is up: a dome of snow taller than you. Leave it a few hours to settle and harden before you dig it out.', 'good');
}

/** The work row on an unfinished quinzhee: heap the rest, or (once it has settled) hollow it out. */
export function workActions(g: Game, st: Structure): Action[] {
  const total = recipe('quinzhee').minutes;
  const heaping = st.progress < B.QUINZHEE_HEAP;
  const session = (heaping ? B.QUINZHEE_HEAP : total) - st.progress;
  const pct = Math.round((st.progress / total) * 100);
  const wait = st.settleAt !== undefined ? st.settleAt - g.s.minute : 0;
  return [g.act('work', heaping ? `Keep heaping snow for the quinzhee (${pct}% done)` : `Hollow out the quinzhee (${pct}% done)`, Math.max(1, Math.round(session * pace(g))), 3, () => {
    st.progress += session;
    if (st.progress >= total) g.finishBuild(st);
    else { worked(g, st); g.onStructures?.(); }
  }, heaping ? tooWet(g) ?? undefined : wait > 0 ? `The snow is still settling. Dig it out ${laterWords(wait)}` : undefined)];
}

/** Your body heat holds the inside near freezing; in mild weather it's no better than a debris hut. Less under a roof the thaw has let down. */
export function warmth(g: Game, st: Structure): number {
  return Math.round(Math.max(B.QUINZHEE_MIN_WARMTH, Math.round(B.QUINZHEE_INSIDE - g.air)) * (1 - (st.wear ?? 0) / 250));
}

/** A roof that has sagged: fresh snow heaped on and packed down, once the thaw is over. */
export function mendAction(g: Game, st: Structure): Action[] {
  if ((st.wear ?? 0) < B.SAG_MEND_FROM) return [];
  return [g.act('upkeep', 'Heap fresh snow on the sagging roof', Math.round(B.SAG_MEND_MIN * pace(g)), 3, () => {
    if (!st.built) { g.log('The quinzhee came down before you were done.', 'warn'); return; }
    st.wear = 0;
    g.log('You heap fresh snow over the sag, pat it down and leave it to set. The roof is thick again, and dry inside.', 'good');
  }, tooWet(g) ?? undefined)];
}

/** The air hole: a stick poked up through the roof. */
export function ventAction(g: Game, st: Structure): Action[] {
  if (st.vented) return [];
  return [g.act('vent', 'Poke an air hole through the roof (a stick)', 2, 1.2, () => {
    g.spend({ stick: 1 });
    st.vented = true;
    g.log('You work a stick up through the roof and twist it out. A thumb-wide hole of grey sky.', 'good');
  }, g.count('stick') < 1 ? 'Needs a stick' : undefined)];
}

/** At the turn of a day, from the one that ended: a snowy day drifts the air hole shut, a day of thaw makes the roof sag. */
export function newDay(g: Game, weather: Weather, mark?: WinterMark) {
  const snowed = weather === 'snow' || weather === 'blizzard';
  if (!snowed && mark !== 'thaw') return;
  for (const st of g.s.structures) {
    if (!isQuinzhee(st) || !st.built) continue;
    if (snowed && st.vented) {
      st.vented = false;
      g.log('Yesterday\'s snow will have drifted over the quinzhee\'s air hole.', 'warn');
    }
    if (mark !== 'thaw') continue;
    const before = st.wear ?? 0;
    st.wear = Math.min(100, before + B.THAW_SAG);
    if (before < B.SAG_MEND_FROM && st.wear >= B.SAG_MEND_FROM) g.log('The roof of the quinzhee has sagged in the thaw, and it drips on your bedding. Once it freezes again, heap fresh snow on it.', 'warn');
  }
}

/** After a night's sleep in it: with no air hole when you lay down, stale air and a pounding head. */
export function slept(g: Game, st: Structure, aired: boolean) {
  if (!isQuinzhee(st) || aired) return;
  const v = g.s.survivor;
  g.morale(B.QUINZHEE_STALE_MORALE);
  v.fatigue = Math.min(100, v.fatigue + B.QUINZHEE_STALE_FATIGUE);
  g.log('You wake with a pounding head in stale, close air. The quinzhee needs an air hole.', 'bad');
  g.event('woke with a headache in the quinzhee');
}
