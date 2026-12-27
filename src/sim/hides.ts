/**
 * Hides and furs (#296): long, stinking work in stages. A raw hide sours within days in mild air and draws everything
 * with a nose; scraped and laced on a frame it keeps, and smoked a little each day it comes out leather or fur. From that:
 * rawhide strips that hold where cord gives, a sleeping robe, a curtain for the doorway, and patches for what you wear.
 */
import type { Game } from './game';
import type { Action, Structure } from './state';
import * as B from './balance';
import { SHELTER_TYPES, recipe } from './data';
import { cutter, dulled, rawHide } from './carcass';
import { Tile } from './world';
import { owned, stores } from './load';

const raw = (g: Game) => g.count('hide_raw') + g.count('pelt_raw');
/** Hides still wet, as a nose counts them (calories of fresh meat). */
export const reek = (g: Game): number => Math.floor((g.s.inv.hide_raw ?? 0) + (g.s.inv.pelt_raw ?? 0)) * B.RAW_HIDE_SMELL;

/** Something big has been through camp: it takes a raw hide along. */
export function chewed(g: Game) {
  const k = g.count('hide_raw') > 0 ? 'hide_raw' : g.count('pelt_raw') > 0 ? 'pelt_raw' : null;
  if (!k) return;
  g.s.inv[k] -= 1;
  g.log('One of the raw hides is gone too. You find a chewed corner of it out in the brush.', 'bad');
}

/** A hare or a beaver you could skin yet. */
export function furred(g: Game, what: 'hare' | 'beaver') { g.s.unskinned = { what, day: g.day }; }

/** The turn of a day: raw hides turn, and one left too long on the frame goes stiff. */
export function newDay(g: Game, day: number) {
  const s = g.s, warm = g.climate.high > 32;
  if (s.unskinned && day - s.unskinned.day > 1) s.unskinned = null;
  if (owned(g, 'hide_raw') + owned(g, 'pelt_raw') > 0) {
    const was = s.hideTurn ?? 0, now = (s.hideTurn = was + (warm ? 1 : B.RAW_HIDE_COLD));
    if (now >= B.RAW_HIDE_ROT) { for (const inv of stores(g)) { delete inv.hide_raw; delete inv.pelt_raw; } s.hideTurn = 0; g.log('The raw hides have gone slimy, and the hair slips off in your fingers. You carry them out on a stick and leave them for whatever wants them.', 'bad'); }
    else if (was < B.RAW_HIDE_WARN && now >= B.RAW_HIDE_WARN) g.log('The raw hides have begun to stink: sour, and a little sweet. They want scraping, or they are lost.', 'warn');
  }
  const f = s.frame;
  if (f && day - f.day >= B.CURE_STIFF) {
    if (f.stiff) { s.frame = null; g.log('The hide on the frame has cracked right across. Nothing will bring it back now, and you break the frame up.', 'bad'); g.onStructures?.(); }
    else { f.stiff = true; f.done = 0; f.day = day; g.log('The hide on the frame has dried stiff as a board. It will have to be worked soft from the start.', 'warn'); }
  }
}

/** Where the frame leans: beside your shelter, on ground you can walk, or else where you stand. */
function frameSpot(g: Game): { x: number; y: number } {
  const sh = g.shelterHere();
  if (sh) for (const [dx, dy] of [[-2, 1], [2, 1], [-2, 0], [2, 0], [-1, 2], [1, 2], [-2, 2], [2, 2], [-2, -1], [2, -1]]) {
    const x = sh.x + dx, y = sh.y + dy;
    if (g.inBounds(x, y) && g.canWalk(x, y) && ![Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(x, y)) && !g.s.structures.some((o) => o.x === x && o.y === y) && !(g.objIndex.get(g.idx(x, y)) ?? []).some((o) => g.amountOf(o) > 0)) return { x, y };
  }
  return { x: g.tx, y: g.ty };
}

/** Skinning, scraping, smoking, and what you can make of it. */
export function hideOptions(g: Game, m: (n: number) => number): Action[] {
  const s = g.s, out: Action[] = [], blade = cutter(g), slow = blade?.[1] ?? 1, NEED = 'Needs a blade, or a stone to split for one';
  const lace = () => (g.count('rawhide') > 0 ? 'rawhide' : 'cordage');
  if (s.unskinned) {
    const { what } = s.unskinned;
    out.push(g.act('skin-small', `Skin the ${what} for its pelt`, m(Math.round(B.SKIN_MIN[what] * slow)), 1.5, () => {
      if (!s.unskinned) { g.log('It has lain too long. The fur is spoiled.', 'warn'); return; }
      s.unskinned = null; dulled(g, B.SKIN_DULL[what]); rawHide(g, 'pelt_raw', B.PELT[what]);
      g.log(what === 'hare' ? 'The hare\'s skin comes off like a sock, thin as paper and white as the snow.' : 'You cut the beaver out of its hide a hand\'s breadth at a time. The fur is so thick you can\'t find the skin with your fingers.', 'good');
    }, blade ? undefined : NEED));
  }
  const near = !!g.shelterHere() || !!g.fireNear(3.2), by = !!s.frame && Math.hypot(s.frame.x + 0.5 - s.x, s.frame.y + 0.5 - s.y) <= B.FRAME_NEAR;
  if (raw(g) > 0) {
    const room = B.FRAME_MOST - (s.frame ? s.frame.hide + s.frame.pelt : 0), n = Math.max(1, Math.min(room, raw(g))), first = !s.frame;
    out.push(g.act('flesh', `Scrape a hide clean and lace it on a frame${first ? ' (4 sticks, 1 cordage)' : ''}`, m(Math.round(B.FLESH_MIN * n * Math.min(slow, 1.5))), 2.2, () => {
      const hide = Math.min(n, g.count('hide_raw')), pelt = Math.min(n - hide, g.count('pelt_raw'));
      if (hide + pelt <= 0) { g.log('There is nothing left to scrape.', 'warn'); return; }
      g.spend({ hide_raw: hide, pelt_raw: pelt }); if (first) { g.spend({ stick: 4 }); g.spend({ [lace()]: 1 }); }
      const f = (s.frame ??= { hide: 0, pelt: 0, done: 0, day: g.day, ...frameSpot(g) }); f.hide += hide; f.pelt += pelt; f.done = 0; f.day = g.day;
      dulled(g, 2 * (hide + pelt));
      g.log('You kneel on it and scrape: fat, then gristle, then a grey skin that comes off in curls. When there is nothing left to take off you punch holes round the edge and lace it tight in a frame, till it rings when you flick it.', 'good');
      g.onStructures?.();
    }, !near ? 'Take it to your camp' : s.frame && !by ? 'Your hide frame stands at your other camp' : room <= 0 ? 'The frame is full' : !blade ? NEED : first && (g.count('stick') < 4 || g.count(lace()) < 1) ? 'Needs 4 sticks and 1 cordage' : undefined));
  }
  if (s.frame && by) out.push(g.act('cure', 'Smoke the hide on its frame and work it soft', B.CURE_MIN, 1.8, () => {
    const f = s.frame;
    if (!f) return;
    f.done++; f.day = g.day;
    if (f.done < B.CURE_DAYS) { g.log(f.done === 1 ? 'You prop the frame in the smoke and rub the hide with your knuckles as it dries. It is the colour of an old candle.' : 'More smoke, and more rubbing. It has gone brown at the edges and begins to give under your thumbs.'); return; }
    s.frame = null;
    if (f.hide) g.gain('hide', f.hide);
    if (f.pelt) g.gain('pelt', f.pelt);
    g.log(f.hide ? 'You cut the lacing and the hide drops off the frame into your arms, brown and soft and smelling of smoke. It will turn wind and wet as well as anything you brought.' : 'You cut the lacing, and there it is: a fur, supple and dry, and warm in your hands already.', 'good');
    g.morale(4); g.event(f.hide ? 'cured a hide' : 'cured a pelt'); g.onStructures?.();
  }, !g.fireNear(3.2) ? 'Needs a fire for the smoke' : s.dayFlags.used.includes('cure') ? 'It wants a night to dry now' : undefined, 'cure'));
  if (g.count('hide') > 0) out.push(g.act('rawhide', `Cut a hide into ${B.RAWHIDE} rawhide strips`, m(30), 1.2, () => {
    g.spend({ hide: 1 }); g.gain('rawhide', B.RAWHIDE); g.log('You cut round and round the hide in one long spiral, and then into lengths. Tied on wet, rawhide dries as hard as iron.', 'good');
  }, blade ? undefined : NEED));
  const pieces = g.count('pelt') + g.count('hide');
  if (pieces > 0 && g.count('robe') < 1) out.push(g.act('robe', `Sew a sleeping robe (${B.ROBE_PIECES} hides or pelts, 2 cordage)`, m(150), 1.2, () => {
    const pelt = Math.min(B.ROBE_PIECES, g.count('pelt')); g.spend({ pelt, hide: B.ROBE_PIECES - pelt, cordage: 2 }); g.gain('robe', 1); g.morale(5);
    g.log('You punch the holes one by one and pull the cord through. By the time it is done you have a robe big enough to roll up in, fur side in.', 'good');
  }, !blade ? NEED : pieces < B.ROBE_PIECES ? 'Needs more hides than you have' : g.count('cordage') < 2 ? 'Needs 2 cordage' : undefined));
  return out;
}

/** Shelters with a doorway to hang one in. */
export const canCurtain = (st: Structure) => SHELTER_TYPES.includes(st.type) && ['debris', 'aframe', 'cabin'].includes(st.type);
/** A heavy hide over the door. */
export function curtainAction(g: Game, st: Structure): Action[] {
  if (!canCurtain(st) || st.curtain || g.count('hide') <= 0) return [];
  const by = g.count('rawhide') > 0 ? 'rawhide' : 'cordage';
  return [g.act('curtain', `Hang a hide curtain in the ${st.type === 'cabin' ? 'doorway' : 'way in'} (${B.CURTAIN_PIECES} hides, 1 ${by === 'rawhide' ? 'rawhide strip' : 'cordage'})`, 40, 1.8, () => {
    if (!st.built) { g.log(`The ${recipe(st.type).name.toLowerCase()} came down before you were done.`, 'warn'); return; }
    g.spend({ hide: B.CURTAIN_PIECES, [by]: 1 }); st.curtain = true;
    g.log('You lace the hides to a pole and hang them, heavy and stiff, with a stone sewn in the hem. The draught along the floor stops as if somebody had shut a door on it.', 'good');
    g.onStructures?.();
  }, g.count('hide') < B.CURTAIN_PIECES ? 'Needs more hide than you have' : g.count(by) < 1 ? 'Needs 1 cordage' : undefined)];
}

/** #296: cord lacing lets go in the end; rawhide doesn't. */
export function laceStep(g: Game, deep: boolean) {
  if (!deep || g.count('snowshoes') < 1 || g.s.gear.shoelace || g.s.gear.shoebroke || !g.rng.chance(B.LACE_CORD)) return;
  g.s.gear.shoebroke = 1;
  g.log('A lacing lets go under your heel, and one snowshoe folds up round your boot. You carry them the rest of the way.', 'warn');
}
/** Have you snowshoes that will bear you? */
export const shod = (g: Game): boolean => g.count('snowshoes') > 0 && !g.s.gear.shoebroke;
export function sledHauled(g: Game) {
  if (g.s.gear.sledlace || !g.rng.chance(B.SLED_CORD)) return;
  g.s.gear.sledbroke = 1;
  g.log('With camp in sight the cord on the toboggan parts, and a crossbar comes away in your hand. It won\'t carry again till it\'s lashed.', 'warn');
}
/** Lashing them up again: rawhide if you have it, and then it's for good. */
export function lashUp(g: Game, m: (n: number) => number): Action[] {
  const out: Action[] = [], by = g.count('rawhide') > 0 ? 'rawhide' : 'cordage', what = by === 'rawhide' ? '1 rawhide strip' : '1 cordage', none = g.count(by) < 1 ? 'Needs 1 cordage' : undefined;
  const done = (k: 'shoe' | 'sled') => { g.spend({ [by]: 1 }); g.s.gear[k + 'broke'] = 0; if (by === 'rawhide') g.s.gear[k + 'lace'] = 1; };
  if (g.s.gear.shoebroke && g.count('snowshoes') > 0) out.push(g.act('relace', `Lace your snowshoe up again (${what})`, m(35), 1.2, () => { done('shoe'); g.log(by === 'rawhide' ? 'You lace it with wet rawhide. Dry, it hums like a drum. That won\'t part again.' : 'You lace it tight again with cord.', 'good'); }, none));
  if (g.s.gear.sledbroke && g.count('toboggan') > 0) out.push(g.act('relash', `Lash the toboggan together again (${what})`, m(35), 1.5, () => { done('sled'); g.log(by === 'rawhide' ? 'You bind the crossbars down with wet rawhide and leave it to shrink. That won\'t part again.' : 'You bind the crossbars down again with cord.', 'good'); }, none));
  return out;
}
