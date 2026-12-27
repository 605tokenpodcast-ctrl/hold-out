/**
 * Food frozen solid (#294). In hard cold everything with water in it goes like a board: what lies out in a cache or an
 * unheated shelter, and what rides in your pack. By a fire it only takes longer. Away from one you can warm a little
 * inside your coat, or break your teeth on it.
 */
import type { Game } from './game';
import type { Action, Structure } from './state';
import * as B from './balance';
import { RESOURCES } from './data';
import { clamp } from './rng';
import { meal } from './food';
import { STOMACH_MAX } from './state';

/** What freezes hard. Fat, tallow, trail mix, bars, bannock and berries you can always get your teeth into. */
export const FREEZES = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'organ', 'fish_salted', 'meat_salted', 'fish_dried', 'meat_dried', 'pemmican', 'roots'];
export const frozen = (g: Game, res: string): boolean => (g.s.frost ?? 0) >= B.FROZEN_FROM && FREEZES.includes(res);

/** A minute: do the stores freeze or thaw? In a shelter kept warm they thaw, but not up in a cache. */
export function minute(g: Game, shelter: Structure | null) {
  const s = g.s, was = s.frost ?? 0, air = g.air;
  if (was <= 0 && air >= B.FREEZE_AIR) return;
  const cached = s.structures.some((st) => st.type === 'cache' && st.built && Math.hypot(st.x + 0.5 - s.x, st.y + 0.5 - s.y) <= B.CACHE_REACH);
  const warm = !!shelter && !cached && ((shelter.warmUntil ?? 0) > s.minute || !!g.fireInside(shelter));
  const step = warm || air >= 34 ? -1 / (B.THAW_HOURS * 60) : air < B.FREEZE_AIR ? Math.min(2, (B.FREEZE_AIR - air) / B.FREEZE_AIR) / (B.FREEZE_HOURS * 60) : 0;
  const now = (s.frost = clamp(was + step, 0, 1));
  if (was < B.FROZEN_FROM && now >= B.FROZEN_FROM && FREEZES.some((k) => g.count(k) >= 100) && !s.dayFlags.used.includes('frozen') && !g.sleepingNow) {
    s.dayFlags.used.push('frozen'); g.log('You knock two pieces of your food together and they clunk like stones. It has frozen hard as a board, and it will want the fire.', 'warn');
  }
}

/** By a fire or its coals you can thaw as you eat. */
export const byFire = (g: Game): boolean => !!g.fireNear(3.2) || [...g.s.structures.filter((st) => st.type === 'campfire' && Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y) <= 3.2), ...g.firesInHere()].some((st) => st.fuel > 0 || (st.coals ?? 0) > 0);
/** x the time it takes to cook, thawing it first. */
export const cookSlow = (g: Game, ...what: string[]): number => (what.some((k) => g.count(k) > 0 && frozen(g, k)) ? (g.has('pot') || g.has('pan') ? B.THAW_COOK_POT : B.THAW_COOK) : 1);

/** Gnawing at it as it is. */
export function gnawed(g: Game) {
  const s = g.s, v = s.survivor;
  v.core -= B.GNAW_CORE;
  if ((s.toothMin ?? 0) <= 0 && g.rng.chance(B.GNAW_TOOTH)) {
    s.toothMin = B.TOOTH_MIN; g.morale(-3);
    g.log('Something cracks, and it isn\'t the meat. A white pain goes up through your jaw and stays there.', 'bad'); g.event('cracked a tooth on frozen food');
  } else g.log('You gnaw at it like a dog, shaving off splinters with your teeth. It lies in your belly like snow.');
}

/** A meal's worth into your coat, and out again. */
export function tuckActions(g: Game): Action[] {
  const s = g.s, t = s.tucked;
  if (t) {
    if (s.minute < t.till) return [];
    return [g.act('tucked', `Eat the ${RESOURCES[t.res].name.toLowerCase()} you thawed in your coat`, 10, 1, () => {
      if (s.tucked !== t) return;
      const k = Math.min(t.n, Math.floor(STOMACH_MAX - s.survivor.stomach));
      s.tucked = null;
      if (k < t.n) s.inv[t.res] = (s.inv[t.res] ?? 0) + t.n - Math.max(0, k);
      if (k <= 0) { g.log('You are too full to eat more.'); return; }
      meal(g, t.res, k, `Soft enough to bite, and nearly warm. You eat the ${RESOURCES[t.res].name.toLowerCase()} out of your hand.`);
    })];
  }
  const res = ['meat_cooked', 'fish_cooked', 'meat_dried', 'fish_dried', 'pemmican', 'meat_salted', 'fish_salted'].find((k) => g.count(k) >= 100 && frozen(g, k));
  if (!res || byFire(g)) return [];
  return [g.act('tuck', `Tuck some frozen ${RESOURCES[res].name.toLowerCase()} inside your coat to thaw`, 3, 1, () => {
    const n = Math.min(B.TUCK_KCAL, g.count(res));
    if (n <= 0) { g.log('There is none left.', 'warn'); return; }
    s.inv[res] -= n; s.tucked = { res, n, till: s.minute + B.TUCK_MIN };
    g.log('You push it down inside your shirt against your ribs, and it is like holding a river stone there.');
  })];
}
/** What lies against your ribs takes a little of your warmth till it's thawed. */
export const tuckCold = (g: Game): number => (g.s.tucked && g.s.minute < g.s.tucked.till ? B.TUCK_COLD : 0);
