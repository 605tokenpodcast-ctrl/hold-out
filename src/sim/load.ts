/**
 * What you carry, and what you leave behind (#293). Near a camp, a cache or a pile of yours, your things are set down and
 * at hand, and weigh nothing. Walk off and you go light: what's in your pockets and your pack, unless you shoulder more.
 * The rest stays where it is, for you or for whatever finds it. A heavy load slows you, tires you, sinks you in the snow
 * and turns your ankle on rock and ice; a toboggan takes the weight wherever it runs.
 *
 * `s.inv` is always what's at hand: set down round you, or on your back. `s.heaps` is what lies somewhere else.
 */
import type { Game } from './game';
import type { Action, GameState } from './state';
import * as B from './balance';
import { RESOURCES, SHELTER_TYPES } from './data';
import { clamp } from './rng';
import { Tile } from './world';
import { snowCover } from './climate';
import { deepAt, packed } from './winter';
import { shod } from './hides';

type Inv = Record<string, number>;
/** Things of yours lying at a place you aren't. `kept`: you set them down there on purpose. */
export interface Heap { x: number; y: number; inv: Inv; kept?: true; /** What has been at it since you left. */ raided?: 'bear' | 'mice' }

const FOODS = Object.keys(RESOURCES).filter((k) => RESOURCES[k].food);
/** Food you'd eat as it is, the densest first. */
const READY = ['pemmican', 'trailmix', 'bars', 'meat_dried', 'fish_dried', 'bannock', 'fish_salted', 'meat_salted', 'meat_cooked', 'fish_cooked'];
const WOOD = ['log', 'green_birch', 'green_spruce'], ROUGH = ['bough', 'moss', 'stone'];
/** What you'd pack first, moving on. */
const PACKED = [...READY, 'tallow', 'fat', 'flour', 'organ', 'meat_raw', 'fish_raw', 'roots', 'berries', 'mushrooms', 'robe', 'lamp', 'pelt', 'rawhide', 'hide', 'feather', 'bone', 'cordage', 'pitch', 'bark', 'pelt_raw', 'hide_raw', 'water', 'lakewater', 'stick'];

const off = (a: { x: number; y: number }, x: number, y: number) => Math.hypot(a.x - x, a.y - y);
const pounds = (k: string, n: number) => (B.WEIGHT[k] ?? 0.2) * n;
const weigh = (inv: Inv) => { let a = 0; for (const k in inv) a += pounds(k, inv[k]); return a; };

/** What a place is worth as somewhere to keep your things: a shelter most, then a cache, a fire, and a site you've begun. */
function rank(g: Game, p: { x: number; y: number }): number {
  let best = 0;
  for (const st of g.s.structures) if (st.x === p.x && st.y === p.y) best = Math.max(best, SHELTER_TYPES.includes(st.type) ? (st.built ? 4 : 1) : !st.built ? 0 : st.type === 'cache' ? 3 : st.type === 'campfire' ? 2 : 0);
  return best;
}
function bestPlace(g: Game, x: number, y: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, r = 0, d = 0;
  for (const st of g.s.structures) {
    const k = off(st, x, y), q = k <= B.LOAD_REACH ? rank(g, st) : 0;
    if (q > r || (q && q === r && k < d)) { best = { x: st.x, y: st.y }; r = q; d = k; }
  }
  return best;
}
/** Where you sleep, if there's a bed yet. */
const isHome = (g: Game, p: { x: number; y: number }) => { const b = g.s.mind?.bed; return !!b && off(p, b[0], b[1]) <= B.LOAD_REACH; };

/** Everything of yours, wherever it lies. */
export const stores = (g: { s: GameState }): Inv[] => [g.s.inv, ...(g.s.heaps ?? []).map((h) => h.inv)];
export function owned(g: { s: GameState }, k: string): number { let n = g.s.inv[k] ?? 0; for (const h of g.s.heaps ?? []) n += h.inv[k] ?? 0; return Math.floor(n); }
/** Your things as they lie round this spot, whether you're there or not. */
export function stockAt(g: Game, x: number, y: number): Inv {
  const at = g.s.at;
  if (at ? off(at, x, y) <= B.LOAD_REACH + 2 : !(g.s.heaps ?? []).length) return g.s.inv;
  return (g.s.heaps ?? []).find((h) => off(h, x, y) <= B.LOAD_REACH + 2)?.inv ?? {};
}

/** What lies at the camp you're nearest to, for drawing it: the woodpile, the rack, the bones. */
export const campStock = (g: Game): Inv => { const h = g.haulAnchor(); return h ? stockAt(g, h.x, h.y) : g.s.inv; };

/** What's on your back, in pounds: nothing, near a place your things are set down, unless you've taken them up to go. */
export function burden(g: Game): number {
  if (!g.s.heaps || (g.s.at && !g.s.heft)) return 0; // (a run from before there were loads, till `settle` has put its things down)
  const kit = g.s.kit.reduce((a, k) => a + (B.KIT_WEIGHT[k] ?? 0), 0);
  return kit + weigh(g.s.at ? taking(g) : g.s.inv) * (glides(g) ? B.LOAD_GLIDE : 1);
}
/** Does the toboggan run on this ground? */
function glides(g: Game): boolean {
  if ((g.s.inv.toboggan ?? 0) < 1 || g.s.gear.sledbroke || snowCover(g.season) < 0.3) return false;
  return g.crust() || g.onIce() || packed(g, g.tx, g.ty) || !deepAt(g, g.tx, g.ty);
}
/** How loaded down you are: 0 (you hardly notice) to 1 (bent double) and a little over. */
export const loaded = (g: Game): number => clamp((burden(g) - B.LOAD_EASY) / (B.LOAD_FULL - B.LOAD_EASY), 0, 1.3);

/** x your walking pace. */
export function pace(g: Game): number {
  const k = loaded(g);
  if (!k) return 1;
  const loose = snowCover(g.season) > 0.3 && !shod(g) && !packed(g, g.tx, g.ty) && !g.crust() && !g.onIce();
  return Math.max(0.35, (1 - B.LOAD_SLOW * k) * (loose ? 1 - B.LOAD_SINK * Math.min(1, k) : 1));
}
/** x the odds of turning an ankle on bad ground: the load, and how tired you are under it. */
export const footing = (g: Game): number => 1 + B.LOAD_SPRAIN * loaded(g) * (g.s.survivor.fatigue / 100);

/** Take as much as `limit` pounds of these, in this order, on top of what `got` already holds. */
function fill(from: Inv, got: Inv, order: string[], limit: number) {
  for (const k of order) {
    const left = Math.floor((from[k] ?? 0) - (got[k] ?? 0)), one = B.WEIGHT[k] ?? 0.2;
    if (left <= 0) continue;
    const n = one > 0 ? Math.min(left, Math.floor((limit - weigh(got)) / one + 1e-9)) : left;
    if (n > 0) got[k] = (got[k] ?? 0) + n;
  }
  return got;
}
/** What goes in your pockets and your pack without thinking about it. */
function pocket(g: Game): Inv {
  const inv = g.s.inv, got: Inv = {};
  for (const [k, n] of Object.entries(B.POCKET)) if ((inv[k] ?? 0) > 0) got[k] = Math.min(Math.floor(inv[k]), n);
  const bait = ['fish_raw', 'meat_raw', 'berries', 'roots'].find((k) => (inv[k] ?? 0) >= 100);
  if (bait) got[bait] = Math.min(Math.floor(inv[bait]), B.POCKET_BAIT);
  const food: Inv = fill(inv, {}, READY, B.POCKET_FOOD);
  return { ...got, ...food };
}
/** What you'll walk off with from here. */
function taking(g: Game): Inv {
  const inv = g.s.inv, at = g.s.at!, got = pocket(g), most = (inv.toboggan ?? 0) >= 1 && !g.s.gear.sledbroke && snowCover(g.season) >= 0.3 ? B.LOAD_SLED : B.LOAD_FULL;
  const kit = g.s.kit.reduce((a, k) => a + (B.KIT_WEIGHT[k] ?? 0), 0);
  if (g.s.heft === 'gear') return fill(inv, got, [...PACKED, ...ROUGH], most - kit);
  if (g.s.heft === 'wood') return fill(inv, got, [...WOOD, 'stick', ...ROUGH], most - kit);
  // From home, or somewhere you put things on purpose, you go light. From anywhere else you bring away what you'd carry without grumbling.
  if (at.kept || rank(g, at) === 3 || isHome(g, at)) return got;
  return fill(inv, got, rank(g, at) ? PACKED : [...PACKED, ...ROUGH, ...WOOD], B.LOAD_FAIR - kit);
}

/** Things set down at a place you aren't. */
function put(g: Game, x: number, y: number, inv: Inv, kept?: true) {
  const heaps = (g.s.heaps ??= []), near = heaps.find((h) => off(h, x, y) <= B.LOAD_REACH), h = near ?? { x, y, inv: {} };
  if (!near) heaps.push(h);
  for (const [k, n] of Object.entries(inv)) if (n > 0) h.inv[k] = (h.inv[k] ?? 0) + n;
  if (kept) h.kept = kept;
}
/** What's brought home while you stand somewhere else: it goes on the pile at camp. `far`: it had to be hauled there. */
export function bring(g: Game, far: boolean, load: Inv) {
  const to = far ? g.haulAnchor() : null;
  if (!to || (g.s.at && off(g.s.at, to.x, to.y) <= B.LOAD_REACH)) { for (const [k, n] of Object.entries(load)) g.gain(k, n); return; }
  put(g, to.x, to.y, load);
  for (const [k, n] of Object.entries(load)) if (RESOURCES[k]?.food) g.s.stats.kcalGathered += n;
}
/** Uses up some of what you own, wherever it lies: what's at hand first. */
export function drain(g: { s: GameState }, k: string, n: number) {
  for (const inv of stores(g)) { const m = Math.min(n, inv[k] ?? 0); if (m > 0) { inv[k] -= m; n -= m; } }
}

/** After everything you do and every tile you walk on to: have you come up to your things, or walked away from them? */
export function settle(g: Game) {
  const s = g.s, x = g.tx, y = g.ty;
  if (s.exit) return;
  // A run from before there were loads: all of it is at camp.
  if (!s.heaps) { s.heaps = []; const home = g.haulAnchor(); if (home && !bestPlace(g, x, y)) { s.at = { x: home.x, y: home.y }; } }
  if (s.at && off(s.at, x, y) > B.LOAD_REACH) leave(g);
  const better = bestPlace(g, x, y), pile = s.at ? null : s.heaps.filter((h) => off(h, x, y) <= B.LOAD_REACH).sort((a, b) => off(a, x, y) - off(b, x, y))[0];
  if (better && (!s.at || rank(g, better) > rank(g, s.at))) s.at = better;
  else if (pile) s.at = { x: pile.x, y: pile.y, ...(pile.kept ? { kept: pile.kept } : {}) };
  else if (!s.at && burden(g) > B.LOAD_FULL * 1.02) {
    // Nowhere yet to call camp, and more than you could lift: it stays where it is.
    s.at = { x, y };
    if (!s.survivor.warned.pile) { s.survivor.warned.pile = true; g.log('That is more than you could lift, let alone carry. You stack it where it lies.'); }
  }
  if (!s.at) return;
  const at = s.at;
  for (const h of s.heaps) if (off(h, at.x, at.y) <= B.LOAD_REACH) {
    for (const [k, n] of Object.entries(h.inv)) s.inv[k] = (s.inv[k] ?? 0) + n;
    if (h.raided) g.log(h.raided === 'bear' ? 'Big tracks, and your stores pawed over and scattered. A bear has been here while you were gone.' : 'Droppings and gnawed corners: mice have been in the food you left here.', 'bad');
    h.inv = {};
  }
  s.heaps = s.heaps.filter((h) => Object.keys(h.inv).length);
}
function leave(g: Game) {
  const s = g.s, at = s.at!, got = taking(g), rest: Inv = {};
  for (const [k, n] of Object.entries(s.inv)) { const left = n - (got[k] ?? 0); if (left > 0) rest[k] = left; s.inv[k] = got[k] ?? 0; }
  const loose = !rank(g, at) && !at.kept, heft = s.heft;
  s.at = null; delete s.heft;
  if (!Object.keys(rest).length) return;
  put(g, at.x, at.y, rest, at.kept);
  if (loose) g.log('You take what you can carry without cursing it, and leave the rest stacked where it is.');
  else if (!heft && !s.survivor.warned.light && weigh(rest) > 20) { s.survivor.warned.light = true; g.log('You leave the wood and the stores at camp and go light.'); }
}

/** Shoulder more than your pockets hold, or set it down somewhere. */
export function loadActions(g: Game): Action[] {
  const s = g.s, out: Action[] = [];
  if (s.at) {
    if (s.heft) return [g.act('unshoulder', s.heft === 'wood' ? 'Put the wood back on the pile' : 'Set the pack back down', 2, 1, () => { delete s.heft; g.log('You let it slide off your shoulders.'); })];
    // Only worth it if there's more here than you'd have in your pockets anyway.
    const all = weigh(s.inv), kept = all > 8 ? pocket(g) : null;
    if (kept && all - weigh(kept) > 8 && PACKED.some((k) => k !== 'stick' && k !== 'bark' && (s.inv[k] ?? 0) - (kept[k] ?? 0) >= 1)) out.push(g.act('shoulder', 'Pack up your food and gear to carry', B.SHOULDER_MIN, 2, () => { s.heft = 'gear'; g.log('You pack it all as tight as it will go and swing it up. For a moment you only stand there under it.'); }));
    if (WOOD.some((k) => (s.inv[k] ?? 0) >= 1)) out.push(g.act('shoulder-wood', 'Take up as much wood as you can carry', B.SHOULDER_MIN, 2.5, () => { s.heft = 'wood'; g.log('You get the logs up on your shoulder one at a time, till another would put you on your knees.'); }));
    return out;
  }
  if (weigh(s.inv) > 20) out.push(g.act('setdown', 'Set your load down here', 2, 1, () => { s.at = { x: g.tx, y: g.ty, kept: true }; g.log('You ease the straps off and stack it all under a tree. Your shoulders float.'); }));
  return out;
}

/** What walking under it is like, once in a while: said, never shown. */
export function trudge(g: Game) {
  const k = loaded(g), used = g.s.dayFlags.used;
  if (k < 0.35) return;
  if (!used.includes('straps')) { used.push('straps'); g.log(k > 0.8 ? 'You are bent double under it. Twenty steps, and a rest, and twenty more.' : 'The straps bite into your shoulders, and you can hear your own breath.'); return; }
  if (!used.includes('legs') && g.tileAt(g.tx, g.ty) === Tile.Rock && k > 0.5) { used.push('legs'); g.log('Your thighs burn on the climb, and the load drags you back a little with every step.', 'warn'); }
}

/** The small hours, for what you left lying somewhere else with no cache by it. The dice are only rolled if there's something to find. */
export function night(g: Game) {
  for (const h of g.s.heaps ?? []) {
    if (g.s.structures.some((st) => st.type === 'cache' && st.built && off(st, h.x, h.y) <= B.CACHE_REACH)) continue;
    const fresh = FOODS.filter((k) => RESOURCES[k].food!.spoils && k !== 'berries' && k !== 'roots' && k !== 'mushrooms' || k === 'fat').reduce((a, k) => a + (h.inv[k] ?? 0), 0);
    if (g.season < 26 && fresh > 700 && g.rng.chance(Math.min(0.35, 0.04 + fresh / 15000))) { for (const k of FOODS) if (h.inv[k]) h.inv[k] = Math.floor(h.inv[k] * 0.35); h.raided = 'bear'; }
    const dry = ['fish_dried', 'meat_dried', 'trailmix', 'pemmican', 'bannock', 'tallow'].filter((k) => (h.inv[k] ?? 0) > 0);
    if (dry.reduce((a, k) => a + h.inv[k], 0) > 300 && g.rng.chance(0.08)) { for (const k of dry) h.inv[k] = Math.floor(h.inv[k] * 0.85); h.raided ??= 'mice'; }
  }
}
