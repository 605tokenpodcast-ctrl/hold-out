/**
 * A deer or moose on the ground (#295). It lies there whole until you open it up, and until you do, its own heat sours the
 * meat from the inside. Dressing it gives you the liver, heart and tongue, which are the best of it and the first to go
 * off, and leaves a gut pile that everything with a nose will find: so the meat is better dragged clear of it, and better
 * still brought home.
 */
import type { Game } from './game';
import type { Action, Carcass } from './state';
import * as B from './balance';
import { Tile } from './world';
import { num } from './data';
import { darkness } from './climate';
import { keen, keepBones } from './wildlife';
import { yardHere, yardKill } from './yard';

export type Big = 'deer' | 'moose';

/** The blade you'd cut with, and how long it makes the work. */
export function cutter(g: Game): [name: string, slow: number] | null {
  for (const [k, name] of [['knife', 'knife'], ['multitool', 'multi-tool'], ['hatchet', 'hatchet'], ['axe', 'axe']] as const) if (g.has(k)) return [name, B.DRESS_BLADE[k] * (1 + (100 - g.s.gear.edge) / 200)];
  return g.count('stone') > 0 ? ['split stone', B.DRESS_BLADE.stone] : null;
}
export function dulled(g: Game, n: number) {
  const was = g.s.gear.edge;
  g.s.gear.edge = Math.max(0, was - n);
  if (was > 40 && g.s.gear.edge <= 40) g.log('Your blade has stopped biting. It wants a stone.', 'warn');
}

/** One is down: `line` says how. All of it lies where you stand. */
export function downed(g: Game, kind: Big, line: string, told: string, news: string) {
  g.s.carcass = { x: g.tx, y: g.ty, kcal: g.dressed(kind === 'moose' ? B.MOOSE_KCAL : B.DEER_KCAL), kind, at: g.s.minute, whole: true, hide: true };
  g.s.stats.gameCaught++;
  g.morale(30); g.lift(3 * 1440);
  g.log(line, 'good');
  g.event(told);
  if (yardHere(g)) yardKill(g);
  g.onPublic?.(`${news} on day ${g.day}`);
  g.onStructures?.();
}

/** x the time to cut at it: frozen hard, once it has lain a night in deep cold (#294). */
export const stiff = (g: Game, c: Carcass): number => (g.air < 15 && c.at !== undefined && g.s.minute - c.at > 600 ? B.THAW_CUT : 1);

/** How much of it has gone sour, lying whole till now: by the hours, and by how mild the air is. */
export function soured(g: Game, c: Carcass): number {
  if (!c.whole || c.at === undefined) return 0;
  const hours = (g.s.minute - c.at) / 60 - B.SOUR_FROM, warm = Math.max(g.air, (g.climate.high + g.climate.low) / 2), rate = B.SOUR.find(([t]) => warm >= t)![1];
  return Math.min(B.SOUR_MOST, Math.max(0, hours) * rate);
}
const near = (g: Game, c: { x: number; y: number }, d: number) => Math.hypot(c.x + 0.5 - g.s.x, c.y + 0.5 - g.s.y) <= d;
/** Does it lie by its own guts? */
export const byGuts = (g: Game, c = g.s.carcass): boolean => !!c && !!g.s.guts && Math.hypot(c.x - g.s.guts.x, c.y - g.s.guts.y) < B.GUTS_NEAR;

/** What there is to do with it, standing over it. */
export function carcassActions(g: Game): Action[] {
  const c = g.s.carcass, out: Action[] = [];
  if (!c || !near(g, c, 2)) return out;
  const blade = cutter(g), kind = c.kind as Big;
  if (c.whole) {
    const stiff = g.air < 20 && c.at !== undefined && g.s.minute - c.at > 480;
    return [g.act('dress', `Dress the ${c.kind}`, Math.round(B.DRESS_MIN[kind] * (blade?.[1] ?? 1) * (stiff ? B.SKIN_FROZEN : 1)), 2.5, () => dress(g, c), blade ? undefined : 'Needs a blade, or a stone to split for one')];
  }
  if (c.hide) {
    const stiff = c.at !== undefined && g.air < 20 && g.s.minute - c.at > 1440;
    out.push(g.act('skin', `Skin the ${c.kind} for its hide`, Math.round(B.SKIN_MIN[kind] * (blade?.[1] ?? 1) * (stiff ? B.SKIN_FROZEN : 1)), 2.2, () => {
      if (g.s.carcass !== c || !c.hide) { g.log('There is nothing left of the hide worth having.', 'warn'); return; }
      delete c.hide; dulled(g, B.SKIN_DULL[kind]); rawHide(g, 'hide_raw', B.HIDE[kind]);
      g.log(`You work the hide off with the blade flat and your fist behind it${stiff ? ', cracking it loose where it has frozen on' : ''}. It comes away heavy, wet and stinking of fat. It will want scraping soon.`, 'good');
      if (c.kcal <= 0) g.s.carcass = null;
      g.onStructures?.();
    }, blade ? undefined : 'Needs a blade, or a stone to split for one'));
  }
  if (c.kcal > 0 && byGuts(g, c)) out.push(g.act('drag', `Drag the ${c.kind} clear of the gut pile`, B.DRAG_MIN[kind], 3.2, () => {
    if (g.s.carcass !== c) return;
    const to = clearOf(g, c);
    c.x = to.x; c.y = to.y;
    g.log(`You get a line round what is left of the ${c.kind} and lean into it, a yard at a time, till the wind no longer brings you the guts.`);
    g.onStructures?.();
  }));
  return out;
}

function dress(g: Game, c: Carcass) {
  if (g.s.carcass !== c || !c.whole) { g.log('Something got there before you were done. There isn\'t enough left to dress.', 'warn'); return; }
  const kind = c.kind as Big, bad = soured(g, c), all = Math.round(c.kcal * (1 - bad));
  const organ = bad > 0.4 ? 0 : Math.min(all, Math.round(g.dressed(B.ORGANS[kind]) * (1 - bad))), now = Math.min(B.CARRY_KCAL - organ, all - organ);
  delete c.whole; c.kcal = all - organ - now;
  if (organ) g.gain('organ', organ);
  g.gainGame(kind, now); keepBones(g, B.BONES_BIG_GAME); dulled(g, B.DRESS_DULL[kind]);
  g.wet(6); if (g.air < 20) g.s.survivor.core = Math.max(90, g.s.survivor.core - 0.3);
  g.s.guts = { x: c.x, y: c.y, day: g.day };
  g.log(bad > 0.4 ? `The smell that comes out when you open it makes you gag. The ${kind} has soured from the inside. You cut away what still looks like meat: ${num(now)} calories to carry${c.kcal > 0 ? `, and maybe ${num(c.kcal)} left on the bones` : ''}.`
    : `You open the ${kind} up, and the heat of it comes out in a cloud. Liver, heart and tongue go in the bag first, ${num(organ)} calories of the best of it, and they won't keep.${bad > B.SOUR_SMELL ? ' The meat round the hips has begun to turn, and you cut that away.' : ''} You shoulder ${num(now)} calories of meat${c.kcal > 0 ? ` and leave about ${num(c.kcal)} lying there, beside the guts` : ''}.`, bad > 0.4 ? 'bad' : 'good');
  g.log(g.air < 32 ? 'The blood on your hands has frozen by the time you are done.' : 'Every raven in the valley seems to know already.');
  keen(g);
  if (c.kcal <= 0 && !c.hide) g.s.carcass = null;
  g.onStructures?.();
}
/** Dry ground some tiles off, on the way home if there's any. */
function clearOf(g: Game, c: Carcass): { x: number; y: number } {
  const to = g.haulAnchor() ?? { x: g.tx, y: g.ty }, base = Math.atan2(to.y - c.y, to.x - c.x) || 0;
  for (let k = 0; k < 12; k++) {
    const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6), x = Math.round(c.x + Math.cos(a) * B.DRAG_TILES), y = Math.round(c.y + Math.sin(a) * B.DRAG_TILES);
    if (g.inBounds(x, y) && ![Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(x, y))) return { x, y };
  }
  return { x: c.x, y: c.y };
}
/** Raw hide or pelts in hand: they begin to turn from now, if there were none already. */
export function rawHide(g: Game, k: 'hide_raw' | 'pelt_raw', n: number) {
  if (g.count('hide_raw') + g.count('pelt_raw') <= 0) g.s.hideTurn = 0;
  g.gain(k, n);
}

/** Coming up on it: you can smell one that lay too long, and see the guts. */
export function stepped(g: Game) {
  const c = g.s.carcass;
  if (c?.whole && !c.smelt && near(g, c, 4) && soured(g, c) >= B.SOUR_SMELL) { c.smelt = true; g.log(`You smell the ${c.kind} before you get to it, sweet and wrong. Its belly has blown tight as a drum.`, 'warn'); }
}
/** Are the wolves (or a wolverine) that found the kill on it just now? They have left you sign before this. */
export function held(g: Game, c: Carcass): boolean {
  const r = g.s.raider;
  if (!r || r.target !== 'carcass' || r.kind === 'marten' || r.x !== c.x || r.y !== c.y || g.day <= r.foundDay) return false;
  return g.rng.chance(B.KILL_HELD[darkness(g.day, g.hour) > 0.3 ? 1 : 0] * (byGuts(g, c) ? 1 : 0.5));
}
/** What a night's scavengers take of it, x the usual. */
export const nightTake = (g: Game, c: Carcass): number => (c.whole ? 1 : byGuts(g, c) ? B.GUTS_TAKE : c.at !== undefined ? B.CLEAR_TAKE : 1);

/** The turn of a day: the guts are cleaned up in the end. */
export function newDay(g: Game, day: number) {
  const p = g.s.guts;
  if (!p) return;
  const old = day - p.day;
  if (old >= B.GUTS_DAYS) { g.s.guts = null; g.onStructures?.(); return; }
  if (old === 1 && g.s.carcass) g.log('Ravens went over at first light, one after another, all of them the same way: out to where the guts lie.', 'warn');
}
