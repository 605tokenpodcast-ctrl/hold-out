/** Eating and drinking. */
import type { Game } from './game';
import * as B from './balance';
import { RESOURCES } from './data';
import { STOMACH_MAX } from './state';
import * as COUNTRY from './country';

export const HUNGRY_WARNING = 'You are almost out of energy. Eat something soon or your body starts burning weight.';

export function eat(g: Game, res: string): void {
  const v = g.s.survivor;
  const have = g.count(res);
  const room = STOMACH_MAX - v.stomach;
  if (have <= 0 || room < 50) { if (room < 50) g.log('You are too full to eat more.'); return; }
  const def = RESOURCES[res];
  if (res === 'flour') { g.log('Flour has to be baked into bannock at a fire.'); return; }
  if (g.s.exit || g.atLimit()) return;
  const want = Math.min(have, 800, room);
  const warned = !!v.warned.hungry;
  g.eating = true;
  let done: number;
  try { done = g.advance(10, 1); } finally { g.eating = false; }
  // Energy ran low while you were eating: say so after the meal only if the meal didn't fix it (#25).
  const lateWarning = !warned && !!v.warned.hungry;
  if (g.s.exit) return;
  if (done < 10) { g.log('You ran out of time before finishing.', 'warn'); if (lateWarning) g.log(HUNGRY_WARNING, 'warn'); return; }
  // Over midnight or 2 AM some of it may have gone off, or gone to the mice or a bear: you eat what's left.
  const k = Math.min(want, g.count(res));
  if (k <= 0) { g.log(`There is no ${def.name.toLowerCase()} left to eat.`, 'warn'); if (lateWarning) g.log(HUNGRY_WARNING, 'warn'); return; }
  g.s.inv[res] -= k;
  v.stomach += k;
  g.s.stats.kcalEaten += k;
  g.s.dayFlags.kcalEaten += k;
  // #40: how much of the day's food was fat. #39: berries and roots carry vitamin C.
  g.s.dayFlags.fatKcal = (g.s.dayFlags.fatKcal ?? 0) + k * (B.FAT_SHARE[res] ?? 0);
  const c = res === 'berries' ? B.VITC_BERRIES : res === 'roots' ? B.VITC_ROOTS : 0;
  if (c) g.vitamin(k * c);
  // A hot meal lifts you once a day; a second kind of food that day adds a little variety.
  const used = g.s.dayFlags.used;
  const hot = ['fish_cooked', 'meat_cooked', 'bannock'].includes(res) && k >= 400 && !used.includes('hot-meal');
  if (hot) used.push('hot-meal');
  const variety = !used.includes('ate:' + res);
  if (variety) used.push('ate:' + res);
  const kinds = used.filter((u) => u.startsWith('ate:')).length;
  g.morale(def.food?.raw ? 0 : (hot ? 3 : 0) + (variety && kinds >= 2 && kinds <= 3 ? 1 : 0));
  // #56: what you've been eating for days on end, and something different for a change.
  g.morale(COUNTRY.mealMood(g, res, k));
  COUNTRY.noteMeal(g, res, k);
  // Kit rations each have their own perk: chocolate in the trail mix, quick sugar in the bars.
  if (res === 'trailmix') g.morale(k * B.TRAILMIX_MORALE);
  if (res === 'bars' && v.core < 98) v.core = Math.min(98.6, v.core + k * B.BAR_WARMTH);
  const risk = def.food?.risky ?? 0;
  if (risk && g.rng.chance(risk * (k / 800))) g.sick(res === 'mushrooms' ? 'That mushroom was a mistake. Your gut is churning.' : 'Raw food. Your gut is churning.');
  else g.log(`Ate ${k} calories of ${def.name.toLowerCase()}.`);
  if (lateWarning) { if (v.stomach >= 300) v.warned.hungry = false; else g.log(HUNGRY_WARNING, 'warn'); }
  g.s.rng = g.rng.state;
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
  if (res !== 'fish_raw' && res !== 'meat_raw') return null;
  const fire = g.s.structures.find((st) => st.type === 'campfire' && st.built && Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y) <= 3.2);
  // #103: no odds: raw food can make you sick, and that's all you know.
  if (fire && (fire.fuel > 0 || (fire.coals ?? 0) > 0)) return `Your fire is ${fire.fuel > 0 ? 'going' : 'still glowing'}. Cook it first: raw food can make you sick.`;
  if (fire) return 'Your fire is out. Relight it and cook it first: raw food can make you sick.';
  return null;
}
