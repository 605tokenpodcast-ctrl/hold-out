/** Building and crafting: structures, storms, recipes and their actions. */
import type { Game } from './game';
import * as B from './balance';
import { Tile, exposureOf, dampOf, type WorldObject } from './world';
import { RECIPES, RESOURCES, SHELTER_TYPES, HEARTHS, recipe, num } from './data';
import type { Structure, Action } from './state';
import { windChill, snowCover, type Weather } from './climate';
import { hash2 } from './rng';
import type { Recipe } from './data';
import * as WINTER from './winter';
import * as COUNTRY from './country';
import * as QZ from './quinzhee';
import * as CABIN from './cabin';
import * as TRAPLINE from './trapline';
import * as MIND from './mind';
import * as WOOD from './wood';
import * as TINDER from './tinder';
import * as FLUE from './flue';
import * as HIDES from './hides';
import { fletchOption } from './arrows';
import { mendOption } from './wear';
import { owned } from './load';

export function storm(g: Game, p: number) {
  for (const st of [...g.s.structures]) {
    if (!st.built) continue;
    const weak = st.type === 'leanto' || st.type === 'debris';
    const neglected = (st.type === 'aframe' || st.type === 'cabin') && (st.wear ?? 0) >= B.WEAR_STORM_RISK;
    const shelter = SHELTER_TYPES.includes(st.type);
    const site = shelter ? siteProfile(g, st.x, st.y) : null;
    // #42: an open site catches more of the storm, and a dead snag beside a shelter can come down on it.
    const exposed = 1 + B.SITE_STORM * (site?.exposure ?? 0);
    if ((weak || neglected) && g.rng.chance(p * (neglected ? 0.6 : 1) * (st.lashed ? st.rawhide ? B.LASH_RAWHIDE : 0.4 : 1) * exposed)) {
      wreck(g, st, neglected, `The storm tore up your ${recipe(st.type).name.toLowerCase()}. It needs repairs.`);
    } else if (site?.snag && g.rng.chance(B.SNAG_FALL)) {
      g.deplete(site.snag);
      wreck(g, st, false, `The wind brought the dead snag down across your ${recipe(st.type).name.toLowerCase()}. It needs repairs, and there's firewood where the snag stood.`);
      g.gain('log', 2);
    } else if (st.type === 'gillnet' && !g.lakeFrozen() && g.rng.chance(p * 0.6)) { // under the ice, no waves reach it (#37)
      g.s.structures = g.s.structures.filter((x) => x !== st);
      g.s.gear.nets = 0;
      g.log('The wind and waves ripped your gill net away. You could knot a rough new one from cordage.', 'bad');
      g.morale(-6);
      g.event('lost the gill net to a storm');
      g.setback();
    }
  }
  g.onStructures?.();
}

/**
 * What a wrecked shelter's tarp loses, if it had one up. True when that was the last of a lean-to: with no tarp to hang,
 * its frame could never be finished or cleared, and would keep other shelters off the spot for good, so it goes too.
 */
export function tearTarp(g: Game, st: Structure): boolean {
  if (st.type === 'leanto' || st.tarped) g.s.gear.tarp = Math.max(0, g.s.gear.tarp - B.TARP_PER_STORM);
  st.tarped = false;
  if (st.type !== 'leanto' || g.s.gear.tarp > 0) return false;
  g.s.structures = g.s.structures.filter((x) => x !== st);
  return true;
}

/** A shelter knocked down: half its work kept (three quarters for a neglected big one), a morale hit, never an injury. */
function wreck(g: Game, st: Structure, neglected: boolean, text: string) {
  const over = g.shelterHere() === st; // the one you're sleeping in (not the lean-to beside your quinzhee or cabin)
  st.built = false;
  st.lashed = false;
  delete st.doorShut; delete st.stale; delete st.curtain; FLUE.forget(st);
  st.progress = Math.floor(recipe(st.type).minutes * (neglected ? 0.75 : 0.5));
  st.wear = 0;
  g.log(tearTarp(g, st) ? 'The storm shredded your tarp. The lean-to is finished.' : text, 'bad');
  g.morale(-8);
  g.event(`a storm wrecked the ${recipe(st.type).name.toLowerCase()}`);
  if (g.sleepingNow && over) g.stormWake = true;
  g.setback();
}

/** What a camp spot is like (#42): wind exposure 0..1, damp ground 0..1, and a dead snag close enough to fall on it. Pure: no dice. */
export interface Site { exposure: number; damp: number; snag: WorldObject | null }
export function siteProfile(g: Game, x = g.tx, y = g.ty): Site {
  const at = (a: number, b: number) => g.tileAt(a, b);
  let snag: WorldObject | null = null;
  for (let dy = -2; dy <= 2 && !snag; dy++) for (let dx = -2; dx <= 2 && !snag; dx++) {
    for (const o of g.objIndex.get(g.idx(x + dx, y + dy)) ?? []) if (o.type === 'snag' && g.inBounds(x + dx, y + dy) && g.amountOf(o) > 0) { snag = o; break; }
  }
  return { exposure: exposureOf(at, x, y), damp: dampOf(at, x, y), snag };
}
/**
 * What you notice when you study a spot (#47): a few plain sentences about the wind, the ground and
 * what stands overhead. No ratings and no category words: you read the place, the game doesn't
 * grade it. The wording is picked from the tile, so the same spot always reads the same way.
 */
export function studyText(site: Site, x: number, y: number): string {
  const pick = (list: string[], salt: number) => list[hash2(hash2(x, y), salt) % list.length];
  const wind = site.exposure < 0.3 ? STUDY.still : site.exposure < 0.65 ? STUDY.breeze : STUDY.blast;
  const ground = site.damp >= 1 ? STUDY.soaked : site.damp > 0 ? STUDY.seep : STUDY.firm;
  const over = site.snag ? STUDY.deadTree : STUDY.liveTrees;
  return `${pick(wind, 1)} ${pick(ground, 2)} ${pick(over, 3)}`;
}
const STUDY = {
  still: [
    'Spruce crowd in on every side. Even the treetops barely move.',
    'You can hear the wind up in the canopy, but down here you can\'t feel it.',
    'Thick timber all round. Your breath hangs in the air instead of blowing away.',
    'The trees stand so close that the wind only ever reaches their tops.',
  ],
  breeze: [
    'The trees thin out on one side, and a steady breeze finds its way through.',
    'A few trees break the wind, but gusts still worry at your collar now and then.',
    'Half in the timber, half out. The branches on the far side sway when it gusts.',
    'You can feel the air moving here. Not hard, but it never quite lets up.',
  ],
  blast: [
    'Nothing stands between you and the far shore. Every limb on the trees here points the same way.',
    'The few trees are bent, and bare on the side the weather comes from. The wind never stops.',
    'The wind tugs at your hood and hums in your ears the whole time you stand here.',
    'The gusts come straight at you across the clearing, with nothing to stand behind.',
  ],
  firm: [
    'The ground is firm and springy with old needles; your boots barely mark it.',
    'Packed earth and needle duff under your palm, cool but not cold.',
    'You kneel and press a hand flat. Nothing comes back but needles.',
    'Good footing. The moss is thin and crunches when you step on it.',
  ],
  seep: [
    'The soil is dark and gives a little underfoot. Water isn\'t far below.',
    'Your knee comes up darker where you knelt on it.',
    'Sedge tufts and a skin of moss. Press down and the ground sighs.',
    'Cold seeps up through the ground here, and your boot print slowly darkens.',
  ],
  soaked: [
    'The moss is spongy, and water seeps into your boot print as you watch.',
    'Every step squelches. Water stands in the hollows between the tussocks.',
    'You sink to the ankle in sphagnum. Anything laid down here would soak through.',
    'Black water wells up round your boots the moment you stand still.',
  ],
  deadTree: [
    'A grey, dead spruce leans over this spot, bark peeling, creaking when the wind takes it.',
    'Overhead a dead tree stands with no needles left, its top already snapped off.',
    'One of the trees close by is long dead and leans your way. It groans in a gust.',
  ],
  liveTrees: [
    'The trees around are all green and sound.',
    'Nothing overhead but living branches.',
    'You look up: green crowns, and no dead wood hanging over you.',
  ],
};

/** Study the spot before you build (#47): ten minutes of looking, a few sentences in the log. */
export function studyOption(g: Game): Action[] {
  const t = g.tileAt(g.tx, g.ty);
  const water = t === Tile.Water || t === Tile.Deep || t === Tile.Creek;
  return [g.act('study', 'Study this spot for a camp', 10, 1, () => {
    g.log(studyText(siteProfile(g), g.tx, g.ty));
  }, water ? 'Nowhere to build out here' : undefined)];
}

/**
 * The first night a shelter's site costs you something, you feel it (#47): a draft through the
 * walls, or a clammy bed off damp ground. Once per shelter, so you learn what the spot was telling you.
 */
export function siteHindsight(g: Game, st: Structure, evening: Weather) {
  const felt = (st.felt ??= []);
  if (!felt.includes('draft') && !QZ.isQuinzhee(st)) { // #13: no wind gets through snow walls
    // The night's weather: the evening's or the morning's, whichever blew harder.
    const chill = Math.min(windChill(evening), windChill(g.climate.weather));
    const cabin = st.type === 'cabin';
    const draft = Math.round(chill * B.SITE_WIND * (cabin ? B.SITE_WIND_CABIN * g.openness(st.x, st.y) : g.exposureAt(st.x, st.y)));
    if (draft <= (cabin ? -2 : -3)) {
      felt.push('draft');
      g.log(cabin ? 'The wind found every gap in the log walls all night, and the fire roared through its wood. Nothing out there breaks the wind.'
        : 'Cold air knifed through the walls all night. Nothing out there breaks the wind.', 'warn');
    }
  }
  if (!felt.includes('damp')) {
    const damp = g.groundDamp(st);
    if (damp >= 0.5) { felt.push('damp'); g.log(damp >= 1 ? 'You woke on a sodden bed. Water has crept up through the boughs from the ground below.' : 'Your bedding is clammy by morning. The cold comes up out of the ground.', 'warn'); }
  }
}

/** Owner, Dec 16: a fire you don't want any more (in the wrong spot, or one too many) can be put out and scattered. */
function clearFire(g: Game, st: Structure): Action {
  const live = st.fuel > 0, coals = !live && (st.coals ?? 0) > 0;
  const label = live ? 'Put the fire out and scatter it' : coals ? 'Douse the coals and scatter the fire pit' : 'Clear away the fire pit';
  return g.act('putout', label, live ? B.PUT_OUT_MIN : B.PUT_OUT_MIN / 2, 1.5, () => {
    g.s.structures = g.s.structures.filter((x) => x !== st);
    g.onStructures?.();
    // #124: snow only once there is some on the ground.
    const snow = snowCover(g.season) > 0.2 ? 'snow and dirt' : 'dirt';
    g.log(live || coals ? `You kick ${snow} over the fire until nothing hisses, and scatter the blackened wood.` : 'You scatter the fire pit. Just a dark patch on the ground now.');
  });
}

export function structureActions(g: Game, st: Structure): Action[] {
  const out: Action[] = [];
  const r = recipe(st.type);
  if (!st.built && QZ.isQuinzhee(st)) return QZ.workActions(g, st); // #13: heap, settle, hollow
  if (!st.built) {
    const left = r.minutes - st.progress;
    const lighting = st.type === 'campfire' && left <= 5;
    const session = lighting && TINDER.lighter(g) === 'bow drill' ? B.DRILL_MIN : Math.min(left, r.session ?? left); // #297
    const shredded = st.type === 'leanto' && g.s.gear.tarp <= 0;
    out.push(g.act('work', lighting ? 'Try lighting the fire again' : `Keep building the ${r.name.toLowerCase()} (${Math.round((st.progress / r.minutes) * 100)}% done)`, session, 3, () => {
      st.progress += session;
      if (st.progress >= r.minutes) g.finishBuild(st);
      else g.log(`${r.name}: ${Math.round((st.progress / r.minutes) * 100)}% done.`);
    }, shredded ? 'Your tarp is shredded' : lighting && !TINDER.lighter(g) ? TINDER.NO_LIGHT : undefined));
    if (st.type === 'campfire') out.push(clearFire(g, st)); // a fire you never got going can go too
    return out;
  }
  if (st.type === 'campfire') out.push(...g.fireActions(st), clearFire(g, st));
  if (st.type === 'snare') out.push(...g.snareActions(st));
  if (st.type === 'gillnet') out.push(...g.netActions(st));
  if (st.type === 'tipup') out.push(...g.tipupActions(st));
  if (SHELTER_TYPES.includes(st.type)) {
    // A midnight storm or a spark can bring it down in the middle of a job on it: then there's nothing to finish.
    const down = () => { if (!st.built) g.log(`The ${r.name.toLowerCase()} came down before you were done.`, 'warn'); return !st.built; };
    if ((st.type === 'aframe' || st.type === 'cabin') && (st.wear ?? 0) >= 25) {
      out.push(g.act('upkeep', `Clear the snow and re-chink with moss (${Math.round(st.wear ?? 0)}% worn, 3 moss)`, 40, 2.5, () => {
        if (down()) return;
        g.spend({ moss: 3 }); st.wear = 0; delete st.scorched; g.log(`Your ${r.name.toLowerCase()} is snug again.`, 'good');
      }, g.count('moss') < 3 ? 'Needs 3 moss' : undefined));
    }
    if ((st.type === 'aframe' || st.type === 'debris') && !st.tarped && g.has('tarp') && g.s.gear.tarp > 0) {
      const lean = g.s.structures.some((o) => o.type === 'leanto');
      out.push(g.act('tarproof', `Stretch your tarp over the roof${lean ? ' (takes down the lean-to)' : ''}`, B.TARP_ROOF_MIN, 1.5, () => {
        if (down()) return;
        if (g.s.gear.tarp <= 0) { g.log('The storm has shredded your tarp. There is nothing left to stretch.', 'bad'); return; }
        for (const o of g.s.structures) o.tarped = false; // one tarp
        g.s.structures = g.s.structures.filter((o) => o.type !== 'leanto');
        st.tarped = true;
        g.log(`${lean ? 'You take down the lean-to and stretch' : 'You stretch'} the tarp tight over the ${r.name.toLowerCase()}. It will hold the fire's heat longer, and the snow slides off.`, 'good');
        g.onStructures?.();
      }));
    }
    if (QZ.isQuinzhee(st)) out.push(...QZ.mendAction(g, st), ...QZ.ventAction(g, st));
    if (!st.lashed && st.type !== 'cabin' && !QZ.isQuinzhee(st)) {
      const hide = g.count('rawhide') >= 2; // #296
      out.push(g.act('lash', `Lash the ${r.name.toLowerCase()} down against storms (2 ${hide ? 'rawhide strips' : 'cordage'})`, 30, 2, () => {
        if (down()) return;
        g.spend(hide ? { rawhide: 2 } : { cordage: 2 }); st.lashed = true; if (hide) st.rawhide = true; else delete st.rawhide;
        g.log(hide ? 'You lash it down with wet rawhide. By morning it will have dried as tight as wire.' : 'Lashed down tight. It should ride out the next storm better.', 'good');
      }, !hide && g.count('cordage') < 2 ? 'Needs 2 cordage' : undefined));
    }
    if (g.has('journal') && !g.s.dayFlags.used.includes('journal') && g.hour >= 16) {
      out.push(g.act('write', 'Write in your journal', 30, 1, () => {
        g.comfort('journal', 7, B.JOURNAL_FADE); g.log('You write about the day and about home. It helps.', 'good');
      }, undefined, 'journal'));
    }
    out.push(...HIDES.curtainAction(g, st)); // #296
    if (st.type === 'cabin') out.push(...FLUE.actions(g, st)); // #298
    // #245: the 3D game shows it, so only there is it on the menu (ui.ts). Last, so no other job changes its number key.
    if (st.type === 'cabin') {
      const shut = !st.doorShut;
      out.push(g.act('door', shut ? 'Shut the door' : 'Open the door', 1, 1, () => {
        if (down()) return;
        st.doorShut = shut; g.onStructures?.();
        if (!shut) CABIN.aired(g, st); // #268
      }));
    }
  }
  return out;
}

export function finishBuild(g: Game, st: Structure) {
  const r = recipe(st.type);
  if (st.type === 'campfire' && !g.strike()) {
    st.progress = r.minutes - 5; // the fire lay is ready; try again
    g.onStructures?.();
    return;
  }
  st.built = true;
  if (st.type === 'campfire') { st.fuel = 60; st.lit = g.s.minute; }
  st.lastCheck = g.s.minute;
  if (st.type === 'tipup') g.setTipup(st);
  if (st.type !== 'cairn') g.morale(SHELTER_TYPES.includes(st.type) ? 10 : 3); // #145: a cairn is a waymark, not a comfort
  if (SHELTER_TYPES.includes(st.type)) g.lift(st.type === 'cabin' ? 4 * 1440 : st.type === 'aframe' ? 2 * 1440 : 1440);
  g.log(`${r.name} finished.`, 'good');
  if (st.type === 'cabin') g.onPublic?.(`finished a log cabin on day ${g.day}`);
  if (st.type !== 'cairn') g.event(`built a ${r.name.toLowerCase()}`);
  if (r.minutes >= B.MIND_WORK) MIND.finished(g);
  g.onStructures?.();
}

/** Short shelter names for labels and the HUD. */
export const SHELTER_SHORT: Record<string, string> = { leanto: 'lean-to', debris: 'debris hut', aframe: 'A-frame', quinzhee: 'quinzhee', cabin: 'cabin' };

/** Build options at the player's spot. */
export function buildOptions(g: Game): Action[] {
  return RECIPES.map((r) => {
    const why = g.buildBlocker(r);
    // A match lights a new campfire in 5 minutes instead of 15 with the ferro rod.
    const by = r.type === 'campfire' ? TINDER.lighter(g) : null, quick = by === 'match' || by === 'bow drill'; // done in one go, or not at all
    const first = by === 'match' ? 5 : by === 'bow drill' ? r.minutes - 5 + B.DRILL_MIN : r.session ? Math.min(r.session, r.minutes) : r.minutes;
    const pace = r.type === 'quinzhee' ? QZ.pace(g) : 1; // #13: a shovel moves the snow quicker
    // Say when a new fire would sit in your shelter (owner, Dec 13). Builds replay by id, so the label is free to change.
    const spot = r.type === 'campfire' ? fireSpot(g) : null;
    const cover = spot ? (g.hearthHere() ?? g.coverAt(spot.x, spot.y)) : null;
    const inside = cover && (cover.type === 'aframe' || cover.type === 'cabin');
    const home = spot && !cover ? g.shelterHere() : null, qz = !!home && QZ.isQuinzhee(home);
    // #47: no site readout here. Study the spot, and read the trees and the ground, to judge it.
    const site = r.type === 'tipup' && g.s.gear.hooks <= 0 && (g.s.gear.bonehooks ?? 0) > 0 ? ' (bone hook)'
      : r.type === 'leanto' && g.s.structures.some((s) => s.type === 'leanto') ? ' (takes down the one you have)' : '';
    return {
      id: 'build-' + r.type,
      label: cover ? `${r.name} ${inside ? 'inside' : 'by'} your ${SHELTER_SHORT[cover.type]}${cover.type === 'cabin' ? ' (burns longer, warms it)' : inside ? ' (burns longer and warms it; mind the sparks)' : ' (out of the wind and rain; mind the sparks)'}`
        : spot && qz ? `${r.name} outside your quinzhee (a fire can't go in it)` : r.name + site,
      minutes: g.dur(first * pace),
      activity: 3,
      disabled: why ?? (g.dur(first * pace) > g.timeLeft() ? 'Not enough time left in the challenge' : undefined),
      run: () => {
        if (g.buildBlocker(r) || g.dur(first * pace) > g.timeLeft()) return;
        g.outside(['b', r.type, g.s.x, g.s.y], () => build(g, r, first, quick, pace));
      },
    };
  });
}

function build(g: Game, r: Recipe, first: number, quick: boolean, pace = 1) {
        WOOD.pay(g, g.costOf(r));
        const cord = r.type === 'snare' && g.s.gear.snarewire <= 0;
        if (r.type === 'snare') { if (cord) g.s.gear.cordsnares!--; else g.s.gear.snarewire--; }
        if (r.type === 'leanto') g.s.structures = g.s.structures.filter((s) => s.type !== 'leanto'); // one tarp: it comes down from the old one
        if (r.type === 'gillnet' && g.s.gear.nets > 0) g.s.gear.nets--;
        const st: Structure = { id: g.s.nextStructId++, type: r.type, x: g.tx, y: g.ty, progress: 0, built: false, fuel: 0, lastCheck: g.s.minute, ...(cord ? { cord } : {}) };
        // Owner, Dec 16: a fire built in an A-frame or cabin goes in it (on its floor), not on the ground outside where you stood;
        // built from in any other shelter, it goes just in front of it.
        if (r.type === 'campfire') { const at = fireSpot(g); st.x = at.x; st.y = at.y; }
        if (r.type === 'gillnet') {
          const w = g.netSpot()!; st.x = w.x; st.y = w.y;
          if (g.s.netFoul) { st.foul = g.s.netFoul; delete g.s.netFoul; } // a net you moved is as dirty as when you pulled it
        }
        if (r.type === 'tipup') {
          const h = g.freeIceHole()!; st.x = h.x; st.y = h.y;
          if (g.s.gear.hooks > 0) g.s.gear.hooks--; else { g.s.gear.bonehooks--; st.bone = true; } // steel first (#46)
        }
        g.s.structures.push(st);
        g.onStructures?.();
        const want = g.dur(first * pace);
        const done = g.advance(want, 3);
        if (g.s.exit) return;
        st.progress += quick ? (done >= want ? r.minutes : 0) : Math.round(first * (done / want));
        if (st.progress >= r.minutes) g.finishBuild(st);
        else if (QZ.isQuinzhee(st) && st.progress >= B.QUINZHEE_HEAP) QZ.worked(g, st);
        else g.log(`Started a ${r.name.toLowerCase()}. ${Math.round((st.progress / r.minutes) * 100)}% done. Keep working on it.`);
        g.onStructures?.();
}

/**
 * Where a new fire goes: on the floor of the A-frame or cabin you're in; just in front of any other shelter you're in
 * (the open side of a lean-to, a debris hut's door, outside a quinzhee) if that's ground to build on; else where you stand.
 */
export function fireSpot(g: Game): { x: number; y: number } {
  const hearth = g.hearthHere();
  if (hearth) return { x: hearth.x, y: hearth.y };
  const sh = g.shelterHere();
  if (sh && (g.coverAt(g.tx, g.ty)?.id !== sh.id || (g.tx === sh.x && g.ty === sh.y) || QZ.isQuinzhee(sh))) {
    // The front first, then the other sides, nearest you first: ground you can stand on, beside the shelter.
    const ok = (x: number, y: number) => { const t = g.tileAt(x, y); return g.inBounds(x, y) && g.canWalk(x, y) && t !== Tile.Water && t !== Tile.Deep; };
    if (ok(sh.x, sh.y + 1)) return { x: sh.x, y: sh.y + 1 };
    const round = [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [0, -1], [1, -1]].map(([dx, dy]) => ({ x: sh.x + dx, y: sh.y + dy })).filter((p) => ok(p.x, p.y));
    round.sort((a, b) => Math.hypot(a.x + 0.5 - g.s.x, a.y + 0.5 - g.s.y) - Math.hypot(b.x + 0.5 - g.s.x, b.y + 0.5 - g.s.y));
    if (round.length) return round[0];
  }
  return { x: g.tx, y: g.ty };
}

/** What a build is still short of, e.g. "Needs 4 more logs, 2 more bark cordage" (#24). */
export function shortfall(g: Game, cost: Record<string, number>): string {
  const have = (k: string) => (k === 'log' ? WOOD.timber(g) : g.count(k)); // #291: any log will do to build with
  const short = Object.entries(cost).filter(([k, n]) => have(k) < n)
    .map(([k, n]) => `${n - have(k)} more ${k === 'log' ? 'logs' : (RESOURCES[k]?.name ?? k).toLowerCase()}`);
  // #293: you have it, but it lies somewhere else.
  const all = (k: string) => (k === 'log' ? ['log', ...WOOD.GREEN] : [k]).reduce((a, x) => a + owned(g, x), 0);
  if (short.length && Object.entries(cost).every(([k, n]) => all(k) >= n)) return 'What it takes is lying at your camp';
  return short.length ? `Needs ${short.join(', ')}` : 'Not enough materials';
}

export function buildBlocker(g: Game, r: Recipe): string | null {
  if (r.type === 'snare') { const none = TRAPLINE.snareBlocker(g); if (none?.startsWith('Needs')) return none; }
  else if (r.needsAny && !r.needsAny.some((k) => g.has(k))) return `Needs: ${r.needsAny.join(' or ')}`;
  if (r.type === 'leanto' && g.s.gear.tarp <= 0) return 'Your tarp is shredded';
  if (r.type === 'leanto' && g.s.structures.some((s) => s.tarped)) return 'Your tarp is on your shelter roof';
  if (r.type === 'gillnet' && g.s.structures.some((s) => s.type === 'gillnet')) return 'Your net is already set'; // before the cost: a set net isn't a lost one
  if (!WOOD.affords(g, g.costOf(r))) return r.type === 'gillnet' && g.s.gear.nets <= 0 ? 'Your net is gone. Knotting a new one takes 6 cordage' : shortfall(g, g.costOf(r));
  if (r.nearWater && (!g.waterNear() || g.lakeFrozen())) return 'Stand next to open water';
  if (r.type === 'tipup') {
    if (!g.lakeFrozen() || !g.iceHoleNear()) return 'Stand at an ice hole';
    if (g.s.gear.hooks <= 0 && !((g.s.gear.bonehooks ?? 0) > 0)) return 'No hooks left. Carve a bone hook';
    if (g.s.structures.filter((s) => s.type === 'tipup').length >= B.TIPUP_MAX) return `All ${B.TIPUP_MAX} tip-ups are set`;
    if (!g.freeIceHole()) return 'There is a tip-up on this hole already';
    return null;
  }
  // #104: out on the lake (frozen or not, thin or solid) is no place for a camp. Tip-ups returned above; the net is nearWater.
  const here = g.tileAt(g.tx, g.ty);
  if (!r.nearWater && (here === Tile.Water || here === Tile.Deep)) return 'Can\'t build on the ice';
  if (r.type === 'quinzhee') { const q = QZ.blocker(g); if (q) return q; } // #13
  // #145: a cairn marks open ground (shore, rock, meadow or bog); in the trees you blaze a trunk instead.
  if (r.type === 'cairn') {
    if (![Tile.Sand, Tile.Meadow, Tile.Rock, Tile.Bog].includes(here)) return 'Stack a cairn in the open: in the trees, blaze a trunk';
    if (g.s.structures.filter((s) => s.type === 'cairn').length >= B.CAIRN_MAX) return `All ${B.CAIRN_MAX} of your cairns are standing`;
  }
  if (r.type === 'campfire') { const q = QZ.fireBlocker(g, fireSpot(g)); if (q) return q; }
  if (r.type === 'campfire' && !TINDER.lighter(g)) return TINDER.NO_LIGHT; // #297
  if (r.type === 'campfire') {
    const h = g.hearthHere() ?? g.shelterHere();
    if (h && g.firesOf(h).length) return `There is a fire ${HEARTHS.includes(h.type) ? 'in' : 'by'} your ${SHELTER_SHORT[h.type]} already`;
  }
  if (r.type === 'campfire' && g.structuresNear(1).some((s) => s.type === 'campfire')) return 'There is a fire here already';
  if (r.type === 'snare' && g.s.structures.filter((s) => s.type === 'snare' && s.result !== 'lost').length >= 6) return 'All 6 snares are set';
  if (r.type === 'snare' && !g.snareCover()) return 'Snares need cover: set them in the forest, a bog, or beside brush';
  if (r.type === 'snare') { const none = TRAPLINE.snareBlocker(g); if (none) return none; }
  if (SHELTER_TYPES.includes(r.type) && g.structuresNear(1).some((s) => SHELTER_TYPES.includes(s.type))) return 'Too close to another shelter';
  const ws = g.s.structures.find((s) => s.x === g.tx && s.y === g.ty && r.type !== 'campfire');
  if (ws && r.type !== 'gillnet') return `Your ${recipe(ws.type).name.toLowerCase()} is on this spot. Step to an open one`;
  return null;
}

  /** Forest or bog, or brush close by. */
export function snareCover(g: Game): boolean {
  const t = g.tileAt(g.tx, g.ty);
  if (t === Tile.Forest || t === Tile.Bog) return true;
  return g.objectsNear(1.6).some((o) => o.type === 'bush' || o.type === 'spruce' || o.type === 'birch');
}

  /** What a recipe costs right now (a lost gill net must be knotted from cordage). */
export function costOf(g: Game, r: Recipe): Record<string, number> {
  if (r.type === 'gillnet' && g.s.gear.nets <= 0) return { ...r.cost, cordage: 6 };
  return r.cost;
}

/** #46: carve a bone hook once the steel ones run low. Only for the fishing-line kit: the hook still needs line. */
function boneHookOption(g: Game, m: (n: number) => number): Action[] {
  if (!g.has('line')) return [];
  const blade = g.has('knife') ? 'knife' : g.has('multitool') ? 'multi-tool' : g.has('hatchet') ? 'hatchet' : null;
  const have = g.s.gear.bonehooks ?? 0;
  return [g.act('bonehook', `Carve a bone hook (1 bone; ${have} carved, weaker than steel)`, m(blade === 'knife' ? B.BONE_HOOK_MIN : B.BONE_HOOK_MIN_SLOW), 1.2, () => {
    g.spend({ bone: 1 });
    g.s.gear.bonehooks = have + 1;
    g.log(`You carve a bone into a barbed hook with the ${blade}. It won't hold like steel, but it'll catch fish. (${have + 1} bone hook${have ? 's' : ''})`, 'good');
  }, !blade ? 'Needs a knife, multi-tool or hatchet' : g.count('bone') < 1 ? 'Needs a bone: keep them from fish and game' : undefined)];
}

/** Snowshoes, laced with cord or, better, with rawhide (#296). */
function snowshoeOption(g: Game, m: (n: number) => number): Action[] {
  const hide = g.count('rawhide') >= 2, cost: Record<string, number> = hide ? { stick: 6, rawhide: 2 } : { stick: 6, cordage: 2 };
  return [g.act('snowshoes', `Make snowshoes (6 sticks, 2 ${hide ? 'rawhide strips' : 'cordage'})`, m(180), 1.5, () => {
    g.spend(cost); g.gain('snowshoes', 1); if (hide) g.s.gear.shoelace = 1;
    g.log(hide ? 'Made a pair of snowshoes, laced with rawhide that dries as tight as a drum. Deep snow is easier now.' : 'Made a pair of snowshoes. Deep snow is easier now.', 'good');
  }, g.count('snowshoes') > 0 ? 'You already have a pair' : !g.canAfford(cost) ? 'Needs 6 sticks and 2 cordage' : undefined)];
}

export function craftOptions(g: Game): Action[] {
  // Anything with a small, sharp edge can carve: the knife quickest, then the multi-tool or the hatchet.
  const knife = g.has('knife') || g.has('multitool') || g.has('hatchet');
  const rope = !g.has('paracord') && g.has('rope'); // paracord cuts quick and any time; heavy rope is unlaid slowly
  // Chores go quicker sitting in your shelter, slower out in the rain and snow (owner, Dec 13).
  const pace = g.craftPace(), m = (n: number) => Math.round(n * pace);
  return [
    ...studyOption(g),
    g.act('cordage', 'Twist bark cordage (3 bark)', m(30), 1.2, () => { g.spend({ bark: 3 }); g.gain('cordage', 1); g.log('+1 cordage.'); }, g.count('bark') < 3 ? 'Needs 3 birch bark' : undefined),
    g.act('paracord', rope ? `Unlay 3 cordage from your rope (${g.s.gear.cord} left)` : `Cut cordage from your paracord (${g.s.gear.cord} left)`, rope ? m(B.ROPE_CUT_MIN) : 5, 1, () => {
      const n = Math.min(3, g.s.gear.cord);
      g.s.gear.cord -= n; g.gain('cordage', n);
      g.log(g.s.gear.cord ? `+${n} cordage.` : `+${n} cordage. That's the last of it.`);
    }, !(g.has('paracord') || g.has('rope')) ? 'Needs paracord or rope' : g.s.gear.cord <= 0 ? 'All used up. Twist bark cordage instead'
      : rope && g.s.dayFlags.used.includes('cut-cord') ? 'Unlaying rope is slow work: once a day' : undefined, 'cut-cord'),
    g.act('sharpen', `Sharpen your blade (${g.s.gear.edge}% sharp)`, m(g.has('stone') ? 15 : 30), 1.2, () => { g.s.gear.edge = 100; g.log('Your edge is keen again.', 'good'); },
      !(g.has('axe') || g.has('saw') || g.has('hatchet')) ? 'No blade to sharpen' : g.s.gear.edge >= 95 ? 'Already sharp' : !g.has('stone') && g.count('stone') < 1 ? 'Needs a stone (gather some from rocks)' : undefined),
    g.act('spear', 'Carve a fishing spear', m(g.has('knife') ? 40 : 60), 1.5, () => { g.spend({ stick: 1 }); g.gain('spear', 1); g.log('Carved a three-pronged fishing spear.'); },
      !knife ? 'Needs a knife, multi-tool or hatchet' : g.count('stick') < 1 ? 'Needs 1 stick' : g.count('spear') > 0 ? 'You already have one' : undefined),
    ...boneHookOption(g, m),
    ...TINDER.drillCraft(g, m), // #297
    ...TRAPLINE.cordSnareOption(g, m),
    ...WINTER.gogglesOption(g, m), // #81
    ...WINTER.icePicksOption(g, m), // #68
    ...COUNTRY.pemmicanOption(g, m), // #53
    ...COUNTRY.lampCraft(g, m), // #72
    ...COUNTRY.callCraft(g, m), // #33
    ...snowshoeOption(g, m),
    ...HIDES.lashUp(g, m), ...HIDES.hideOptions(g, m), ...fletchOption(g, m), ...mendOption(g, m), // #296, #290, #292
    ...g.remedyOptions(),
    ...g.saltOption(),
    ...patchOption(g),
  ];
}

  /** The multi-tool's awl and pliers patch a storm-torn tarp with a little cordage; every patch leaves it a little weaker (#30). */
function patchOption(g: Game): Action[] {
  const gear = g.s.gear;
  if (!g.has('multitool') || !g.has('tarp') || gear.tarp >= 100) return [];
  const pace = g.craftPace();
  const best = Math.max(0, (gear.tarpMax ?? 100) - B.TARP_PATCH_WEAR);
  return [g.act('patch', `Patch your tarp with the multi-tool (${gear.tarp}% whole, up to ${best}%, 1 cordage)`, Math.round(40 * pace), 1.2, () => {
    if (gear.tarp <= 0) { g.log('The storm has shredded your tarp. It is past patching.', 'bad'); return; } // a midnight storm got to it first
    g.spend({ cordage: 1 });
    gear.tarpMax = best;
    gear.tarp = Math.min(best, gear.tarp + B.TARP_PATCH);
    g.log(`You stitch the torn tarp with the awl and some cordage. It's ${gear.tarp}% whole again${best < 60 ? ', but it is more patch than tarp now' : ''}.`, 'good');
  }, gear.tarp <= 0 ? 'Shredded past patching' : gear.tarp >= best ? "Patched as far as it'll go" : g.count('cordage') < 1 ? 'Needs 1 cordage' : undefined)];
}

/** Salt-curing keeps fish and meat through any weather and away from the bear's nose (issue #12). Each goes in the salt by itself and keeps the fat it had (#267). */
export function saltOption(g: Game): Action[] {
  if (!g.has('salt')) return [];
  const salt = g.s.gear.salt, left = `${salt} batch${salt === 1 ? '' : 'es'} of salt left`;
  const fresh = (kind: 'fish' | 'meat') => g.count(`${kind}_raw`) + g.count(`${kind}_cooked`);
  const cure = (id: string, kind: 'fish' | 'meat') => g.act(id, `Salt-cure ${kind} (${num(Math.min(fresh(kind), B.SALT_BATCH))} cal; ${left})`, 60, 1.2, () => {
    let room = B.SALT_BATCH, done = 0;
    for (const k of [`${kind}_raw`, `${kind}_cooked`]) {
      const n = Math.min(room, g.count(k));
      g.s.inv[k] = (g.s.inv[k] ?? 0) - n; room -= n; done += n;
    }
    if (done <= 0) { g.log('There is nothing left to cure.', 'warn'); return; }
    g.s.inv[`${kind}_salted`] = g.count(`${kind}_salted`) + done; // the same food as before: nothing new gathered
    g.s.gear.salt--;
    g.log(`Salt-cured ${num(done)} calories of ${kind}. It will keep, and it's safe to eat cold.${g.s.gear.salt ? '' : ' That was the last of the salt.'}`, 'good');
  });
  const out = salt > 0 ? (['meat', 'fish'] as const).filter((k) => fresh(k) >= 100).map((k) => cure(k === 'meat' ? 'salt' : 'salt-fish', k)) : [];
  return out.length ? out : [g.act('salt', `Salt-cure fish and meat (${left})`, 60, 1.2, () => {}, salt <= 0 ? 'Out of salt' : 'Nothing fresh to cure')];
}

/**
 * Owner, Dec 16: inside a shelter you only get indoor jobs (it let them fell a tree from inside the A-frame).
 * Being inside is the room view, not a rule of the sim, so this is how the game screen filters its menus:
 * nothing out in the world (trees, plants, ground, the lake, places, animals, the camera), no other camp
 * structures (snares, net, tip-ups, rack), and nothing done to the shelter from outside (lashing, the tarp,
 * re-chinking). The fire is in reach: in an A-frame or cabin it's in the room; by a lean-to, debris hut or
 * quinzhee it's at the door.
 */
export const OUTDOOR_JOBS = new Set([
  'bark', 'berries', 'boughs', 'chew', 'deadfall', 'fell', 'moss', 'mushrooms', 'pitch', 'roots', 'stones', 'snag',
  'drink-raw', 'fill', 'fish', 'hunt', 'haul', 'dress', 'skin', 'drag', 'seek', 'call', 'bbow', 'bwire', 'bcheck', 'lodge', 'wolfkill',
  'icehole', 'icetest', 'rechip', 'shorehole', 'tipup', 'tipup-pull', 'check', 'bait', 'clear', 'mend', 'netup', 'snareup', 'smoke',
  'study', 'photo', 'lash', 'tarproof', 'upkeep',
]);
export function indoorJob(g: Game, a: Action, home: Structure): boolean {
  if (OUTDOOR_JOBS.has(a.id) || a.obj !== undefined || a.ground || a.place) return false;
  if (a.id.startsWith('build-')) return a.id === 'build-campfire';
  return a.st === undefined || a.st === home.id || g.firesOf(home).some((f) => f.id === a.st);
}
