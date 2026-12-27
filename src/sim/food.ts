/** Eating and drinking. */
import type { Game } from './game';
import * as B from './balance';
import { RESOURCES } from './data';
import { STOMACH_MAX } from './state';
import * as COUNTRY from './country';
import * as FROZEN from './frozen';

export const HUNGRY_WARNING = 'You are almost out of energy. Eat something soon or your body starts burning weight.';

export function eat(g: Game, res: string): void {
  const v = g.s.survivor;
  const have = g.count(res);
  const room = STOMACH_MAX - v.stomach;
  if (have <= 0 || room < 50) { if (room < 50) g.log('You are too full to eat more.'); return; }
  const def = RESOURCES[res];
  if (res === 'flour') { g.log('Flour has to be baked into bannock at a fire.'); return; }
  if (g.s.exit || g.atLimit()) return;
  // #294: frozen hard, it thaws by a fire while you wait; with no fire you gnaw at it as it is.
  const hard = FROZEN.frozen(g, res), gnaw = hard && !FROZEN.byFire(g), sore = (g.s.toothMin ?? 0) > 0 ? 10 : 0;
  const want = Math.min(have, gnaw ? B.GNAW_KCAL : 800, room), mins = (gnaw ? B.GNAW_MIN : hard ? 10 + B.THAW_EAT : 10) + sore;
  const warned = !!v.warned.hungry;
  g.eating = true;
  let done: number;
  try { done = g.advance(mins, 1); } finally { g.eating = false; }
  // Energy ran low while you were eating: say so after the meal only if the meal didn't fix it (#25).
  const lateWarning = !warned && !!v.warned.hungry;
  if (g.s.exit) return;
  if (done < mins) { g.log('You ran out of time before finishing.', 'warn'); if (lateWarning) g.log(HUNGRY_WARNING, 'warn'); return; }
  // Over midnight or 2 AM some of it may have gone off, or gone to the mice or a bear: you eat what's left.
  const k = Math.min(want, g.count(res));
  if (k <= 0) { g.log(`There is no ${def.name.toLowerCase()} left to eat.`, 'warn'); if (lateWarning) g.log(HUNGRY_WARNING, 'warn'); return; }
  g.s.inv[res] -= k;
  meal(g, res, k);
  if (gnaw && !g.s.exit) FROZEN.gnawed(g);
  if (lateWarning) { if (v.stomach >= 300) v.warned.hungry = false; else g.log(HUNGRY_WARNING, 'warn'); }
  g.s.rng = g.rng.state;
}

/** So much of this food goes down: what it does for you, and what it does to you. `told`: say this instead of what you ate. */
export function meal(g: Game, res: string, k: number, told?: string, cooked = false): void {
  const v = g.s.survivor, def = RESOURCES[res];
  v.stomach += k;
  g.s.stats.kcalEaten += k;
  g.s.dayFlags.kcalEaten += k;
  // #40: how much of the day's food was fat. #39: berries and roots carry vitamin C.
  g.s.dayFlags.fatKcal = (g.s.dayFlags.fatKcal ?? 0) + k * (B.FAT_SHARE[res] ?? 0);
  const c = res === 'berries' ? B.VITC_BERRIES : res === 'roots' ? B.VITC_ROOTS : res === 'organ' ? B.VITC_ORGAN : 0;
  if (c) g.vitamin(k * c);
  // A hot meal lifts you once a day; a second kind of food that day adds a little variety.
  const used = g.s.dayFlags.used;
  const hot = (cooked || ['fish_cooked', 'meat_cooked', 'bannock', 'broth'].includes(res)) && k >= 400 && !used.includes('hot-meal');
  if (hot) used.push('hot-meal');
  const variety = !used.includes('ate:' + res);
  if (variety) used.push('ate:' + res);
  const kinds = used.filter((u) => u.startsWith('ate:')).length;
  g.morale(def.food?.raw && !cooked ? 0 : (hot ? 3 : 0) + (variety && kinds >= 2 && kinds <= 3 ? 1 : 0));
  // #56: what you've been eating for days on end, and something different for a change.
  g.morale(COUNTRY.mealMood(g, res, k));
  COUNTRY.noteMeal(g, res, k);
  // Kit rations each have their own perk: chocolate in the trail mix, quick sugar in the bars.
  if (res === 'trailmix') g.morale(k * B.TRAILMIX_MORALE);
  if (res === 'bars' && v.core < 98) v.core = Math.min(98.6, v.core + k * B.BAR_WARMTH);
  const risk = cooked ? 0 : def.food?.risky ?? 0;
  if (risk && g.rng.chance(risk * (k / 800))) g.sick(res === 'mushrooms' ? 'That mushroom was a mistake. Your gut is churning.' : 'Raw food. Your gut is churning.');
  else g.log(told ?? `Ate ${k} calories of ${def.name.toLowerCase()}.`, told ? 'good' : undefined);
}

export function drink(g: Game): void {
  if (g.s.exit || g.atLimit() || g.count('water') < 1) return;
  g.advance(2, 1);
  if (g.s.exit) return;
  g.s.inv.water -= 1;
  g.s.survivor.hydration = Math.min(100, g.s.survivor.hydration + 35);
  g.log('Drank 1 L of clean water.');
}

  /** Before eating raw fish or meat: is there a better option close by? (issue #13) */
export function rawEatWarning(g: Game, res: string): string | null {
  if (res !== 'fish_raw' && res !== 'meat_raw' && res !== 'organ') return null;
  const fire = g.s.structures.find((st) => st.type === 'campfire' && st.built && Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y) <= 3.2);
  // #103: no odds: raw food can make you sick, and that's all you know.
  if (fire && (fire.fuel > 0 || (fire.coals ?? 0) > 0)) return `Your fire is ${fire.fuel > 0 ? 'going' : 'still glowing'}. Cook it first: raw food can make you sick.`;
  if (fire) return 'Your fire is out. Relight it and cook it first: raw food can make you sick.';
  return null;
}

/** #271: what weeks without fat do to you, as each of LEAN_STAGES comes on (the first of them first). */
export const LEAN_LINES = [
  'You eat until your belly is tight, and an hour later you are hungry again. The meat is all lean and it runs straight through you.',
  'You are thirsty all the time now, and your legs are heavy by noon. You find yourself sucking at a bone long after there is nothing left on it.',
  'You chew and swallow, and it is like eating wood. Your head aches, your temper is short, and you would trade the whole larder for one spoonful of grease.',
] as const;
/** At the turn of a day: said once as each comes on, and again only after you have had fat enough to be over it. */
export function leanWords(g: Game): void {
  const n = g.s.leanDays ?? 0, seen = g.s.survivor.warned, from = B.LEAN_STAGES.map(([d]) => d).reverse(); let say = -1;
  from.forEach((d, i) => { const k = `lean${d}`; if (n >= d && !seen[k]) { seen[k] = true; say = i; } else if (n < 3 && seen[k]) seen[k] = false; });
  if (say >= 0) g.log(LEAN_LINES[say], 'warn');
}
