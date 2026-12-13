/** Building and crafting: structures, storms, recipes and their actions. */
import type { Game, Roll } from './game';
import * as B from './balance';
import { Tile, exposureOf, dampOf, type WorldObject } from './world';
import { RECIPES, RESOURCES, SHELTER_TYPES, recipe } from './data';
import type { Structure, Action } from './state';
import type { Recipe } from './data';

export function storm(g: Game, p: number) {
  for (const st of [...g.s.structures]) {
    if (!st.built) continue;
    const weak = st.type === 'leanto' || st.type === 'debris';
    const neglected = (st.type === 'aframe' || st.type === 'cabin') && (st.wear ?? 0) >= B.WEAR_STORM_RISK;
    const shelter = SHELTER_TYPES.includes(st.type);
    const site = shelter ? siteProfile(g, st.x, st.y) : null;
    // #42: an open site catches more of the storm, and a dead snag beside a shelter can come down on it.
    const exposed = 1 + B.SITE_STORM * (site?.exposure ?? 0);
    if ((weak || neglected) && g.rng.chance(p * (neglected ? 0.6 : 1) * (st.lashed ? 0.4 : 1) * exposed)) {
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

/** A shelter knocked down: half its work kept (three quarters for a neglected big one), a morale hit, never an injury. */
function wreck(g: Game, st: Structure, neglected: boolean, text: string) {
  st.built = false;
  st.lashed = false;
  st.progress = Math.floor(recipe(st.type).minutes * (neglected ? 0.75 : 0.5));
  st.wear = 0;
  if (st.type === 'leanto' || st.tarped) g.s.gear.tarp = Math.max(0, g.s.gear.tarp - B.TARP_PER_STORM);
  st.tarped = false;
  g.log(st.type === 'leanto' && g.s.gear.tarp <= 0 ? 'The storm shredded your tarp. The lean-to is finished.' : text, 'bad');
  g.morale(-8);
  g.event(`a storm wrecked the ${recipe(st.type).name.toLowerCase()}`);
  if (g.sleepingNow) g.stormWake = true;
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
/** The site read shown before you build (#42). */
export function siteRead(site: Site): string {
  const wind = site.exposure < 0.3 ? 'sheltered' : site.exposure < 0.65 ? 'some wind' : 'open to the wind';
  const ground = site.damp >= 1 ? 'wet ground' : site.damp > 0 ? 'damp ground' : 'dry';
  return `${wind}, ${ground}${site.snag ? ', dead snag overhead ⚠' : ''}`;
}

export function structureActions(g: Game, st: Structure): Action[] {
  const out: Action[] = [];
  const r = recipe(st.type);
  if (!st.built) {
    const left = r.minutes - st.progress;
    const session = Math.min(left, r.session ?? left);
    const shredded = st.type === 'leanto' && g.s.gear.tarp <= 0;
    const lighting = st.type === 'campfire' && left <= 5;
    out.push(g.act('work', lighting ? 'Try lighting the fire again' : `Keep building the ${r.name.toLowerCase()} (${Math.round((st.progress / r.minutes) * 100)}% done)`, session, 3, () => {
      st.progress += session;
      if (st.progress >= r.minutes) g.finishBuild(st);
      else g.log(`${r.name}: ${Math.round((st.progress / r.minutes) * 100)}% done.`);
    }, shredded ? 'Your tarp is shredded' : undefined));
    return out;
  }
  if (st.type === 'campfire') out.push(...g.fireActions(st));
  if (st.type === 'snare') out.push(...g.snareActions(st));
  if (st.type === 'gillnet') out.push(...g.netActions(st));
  if (st.type === 'tipup') out.push(...g.tipupActions(st));
  if (SHELTER_TYPES.includes(st.type)) {
    if ((st.type === 'aframe' || st.type === 'cabin') && (st.wear ?? 0) >= 25) {
      out.push(g.act('upkeep', `Clear the snow and re-chink with moss (${Math.round(st.wear ?? 0)}% worn, 3 moss)`, 40, 2.5, () => {
        g.spend({ moss: 3 }); st.wear = 0; g.log(`Your ${r.name.toLowerCase()} is snug again.`, 'good');
      }, g.count('moss') < 3 ? 'Needs 3 moss' : undefined));
    }
    if ((st.type === 'aframe' || st.type === 'debris') && !st.tarped && g.has('tarp') && g.s.gear.tarp > 0) {
      const lean = g.s.structures.some((o) => o.type === 'leanto');
      out.push(g.act('tarproof', `Stretch your tarp over the roof${lean ? ' (takes down the lean-to)' : ''}`, B.TARP_ROOF_MIN, 1.5, () => {
        for (const o of g.s.structures) o.tarped = false; // one tarp
        g.s.structures = g.s.structures.filter((o) => o.type !== 'leanto');
        st.tarped = true;
        g.log(`${lean ? 'You take down the lean-to and stretch' : 'You stretch'} the tarp tight over the ${r.name.toLowerCase()}. It will hold the fire's heat longer, and the snow slides off.`, 'good');
        g.onStructures?.();
      }));
    }
    if (!st.lashed && st.type !== 'cabin') {
      out.push(g.act('lash', `Lash the ${r.name.toLowerCase()} down against storms (2 cordage)`, 30, 2, () => {
        g.spend({ cordage: 2 }); st.lashed = true; g.log('Lashed down tight. It should ride out the next storm better.', 'good');
      }, g.count('cordage') < 2 ? 'Needs 2 cordage' : undefined));
    }
    if (g.has('journal') && !g.s.dayFlags.used.includes('journal') && g.hour >= 16) {
      out.push(g.act('write', 'Write in your journal', 30, 1, () => {
        g.s.dayFlags.used.push('journal'); g.comfort('journal', 7, B.JOURNAL_FADE); g.log('You write about the day and about home. It helps.', 'good');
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
  if (st.type === 'campfire') st.fuel = 60;
  st.lastCheck = g.s.minute;
  if (st.type === 'tipup') g.setTipup(st);
  g.morale(SHELTER_TYPES.includes(st.type) ? 10 : 3);
  if (SHELTER_TYPES.includes(st.type)) g.lift(st.type === 'cabin' ? 4 * 1440 : st.type === 'aframe' ? 2 * 1440 : 1440);
  g.log(`${r.name} finished.`, 'good');
  if (st.type === 'cabin') g.onPublic?.(`finished a log cabin on day ${g.day}`);
  g.event(`built a ${r.name.toLowerCase()}`);
  g.onStructures?.();
}

  /** Build options at the player's spot. */
/** Short shelter names for labels and the HUD. */
export const SHELTER_SHORT: Record<string, string> = { leanto: 'lean-to', debris: 'debris hut', aframe: 'A-frame', cabin: 'cabin' };

export function buildOptions(g: Game): Action[] {
  return RECIPES.map((r) => {
    const why = g.buildBlocker(r);
    // A match lights a new campfire in 5 minutes instead of 15 with the ferro rod.
    const quick = r.type === 'campfire' && g.s.gear.matches > 0;
    const first = quick ? 5 : r.session ? Math.min(r.session, r.minutes) : r.minutes;
    // Say when a new fire would sit in your shelter (owner, Dec 13). Builds replay by id, so the label is free to change.
    const cover = r.type === 'campfire' ? g.coverAt(g.tx, g.ty) : null;
    const inside = cover && (cover.type === 'aframe' || cover.type === 'cabin');
    // #42: a shelter's label reads the site before you commit.
    const site = SHELTER_TYPES.includes(r.type) ? ` here: ${siteRead(siteProfile(g))}` : r.type === 'tipup' && g.s.gear.hooks <= 0 && (g.s.gear.bonehooks ?? 0) > 0 ? ' (bone hook)' : '';
    return {
      id: 'build-' + r.type,
      label: cover ? `${r.name} ${inside ? 'inside' : 'by'} your ${SHELTER_SHORT[cover.type]}${cover.type === 'cabin' ? ' (burns longer, warms it)' : inside ? ' (burns longer and warms it; mind the sparks)' : ' (out of the wind and rain; mind the sparks)'}` : r.name + site,
      minutes: g.dur(first),
      activity: 3,
      disabled: why ?? (g.dur(first) > g.timeLeft() ? 'Not enough time left in the challenge' : undefined),
      run: () => {
        if (g.buildBlocker(r) || g.dur(first) > g.timeLeft()) return;
        g.outside(['b', r.type, g.s.x, g.s.y], () => build(g, r, first, quick));
      },
    };
  });
}

function build(g: Game, r: Recipe, first: number, quick: boolean) {
        g.spend(g.costOf(r));
        if (r.type === 'snare') g.s.gear.snarewire--;
        if (r.type === 'gillnet' && g.s.gear.nets > 0) g.s.gear.nets--;
        const st: Structure = { id: g.s.nextStructId++, type: r.type, x: g.tx, y: g.ty, progress: 0, built: false, fuel: 0, lastCheck: g.s.minute };
        if (r.type === 'gillnet') { const w = g.netSpot()!; st.x = w.x; st.y = w.y; }
        if (r.type === 'tipup') {
          const h = g.freeIceHole()!; st.x = h.x; st.y = h.y;
          if (g.s.gear.hooks > 0) g.s.gear.hooks--; else { g.s.gear.bonehooks--; st.bone = true; } // steel first (#46)
        }
        g.s.structures.push(st);
        g.onStructures?.();
        const want = g.dur(first);
        const done = g.advance(want, 3);
        if (g.s.exit) return;
        st.progress += quick ? (done >= want ? r.minutes : 0) : Math.round(first * (done / want));
        if (st.progress >= r.minutes) g.finishBuild(st);
        else g.log(`Started a ${r.name.toLowerCase()}. ${Math.round((st.progress / r.minutes) * 100)}% done. Keep working on it.`);
        g.onStructures?.();
}

/** What a build is still short of, e.g. "Needs 4 more logs, 2 more bark cordage" (#24). */
export function shortfall(g: Game, cost: Record<string, number>): string {
  const short = Object.entries(cost).filter(([k, n]) => g.count(k) < n)
    .map(([k, n]) => `${n - g.count(k)} more ${(RESOURCES[k]?.name ?? k).toLowerCase()}`);
  return short.length ? `Needs ${short.join(', ')}` : 'Not enough materials';
}

export function buildBlocker(g: Game, r: Recipe): string | null {
  if (r.needsAny && !r.needsAny.some((k) => g.has(k))) return `Needs: ${r.needsAny.join(' or ')}`;
  if (r.type === 'leanto' && g.s.gear.tarp <= 0) return 'Your tarp is shredded';
  if (r.type === 'leanto' && g.s.structures.some((s) => s.tarped)) return 'Your tarp is on your shelter roof';
  if (!g.canAfford(g.costOf(r))) return r.type === 'gillnet' && g.s.gear.nets <= 0 ? 'Your net is gone. Knotting a new one takes 6 cordage' : shortfall(g, g.costOf(r));
  if (r.nearWater && (!g.waterNear() || g.lakeFrozen())) return 'Stand next to open water';
  if (r.type === 'tipup') {
    if (!g.lakeFrozen() || !g.iceHoleNear()) return 'Stand at an ice hole';
    if (g.s.gear.hooks <= 0 && !((g.s.gear.bonehooks ?? 0) > 0)) return 'No hooks left. Carve a bone hook';
    if (g.s.structures.filter((s) => s.type === 'tipup').length >= B.TIPUP_MAX) return `All ${B.TIPUP_MAX} tip-ups are set`;
    if (!g.freeIceHole()) return 'There is a tip-up on this hole already';
    return null;
  }
  if (!r.nearWater && !g.canWalk(g.tx, g.ty)) return 'Can\'t build on the ice';
  if (r.type === 'campfire' && g.structuresNear(1).some((s) => s.type === 'campfire')) return 'There is a fire here already';
  if (r.type === 'snare' && g.s.structures.filter((s) => s.type === 'snare' && s.result !== 'lost').length >= 6) return 'All 6 snares are set';
  if (r.type === 'snare' && !g.snareCover()) return 'Snares need cover: set them in the forest, a bog, or beside brush';
  if (r.type === 'snare' && g.s.gear.snarewire <= 0) return 'Out of snare wire';
  if (r.type === 'gillnet' && g.s.structures.some((s) => s.type === 'gillnet')) return 'Your net is already set';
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

export function craftOptions(g: Game): Action[] {
  // Anything with a small, sharp edge can carve: the knife quickest, then the multi-tool or the hatchet.
  const knife = g.has('knife') || g.has('multitool') || g.has('hatchet');
  const rope = !g.has('paracord') && g.has('rope'); // paracord cuts quick and any time; heavy rope is unlaid slowly
  // Chores go quicker sitting in your shelter, slower out in the rain and snow (owner, Dec 13).
  const pace = g.craftPace(), m = (n: number) => Math.round(n * pace);
  return [
    g.act('cordage', 'Twist bark cordage (3 bark)', m(30), 1.2, () => { g.spend({ bark: 3 }); g.gain('cordage', 1); g.log('+1 cordage.'); }, g.count('bark') < 3 ? 'Needs 3 birch bark' : undefined),
    g.act('paracord', rope ? `Unlay 3 cordage from your rope (${g.s.gear.cord} left)` : `Cut cordage from your paracord (${g.s.gear.cord} left)`, rope ? m(B.ROPE_CUT_MIN) : 5, 1, () => {
      const n = Math.min(3, g.s.gear.cord);
      g.s.gear.cord -= n; g.gain('cordage', n); g.s.dayFlags.used.push('cut-cord');
      g.log(g.s.gear.cord ? `+${n} cordage.` : `+${n} cordage. That's the last of it.`);
    }, !(g.has('paracord') || g.has('rope')) ? 'Needs paracord or rope' : g.s.gear.cord <= 0 ? 'All used up. Twist bark cordage instead'
      : rope && g.s.dayFlags.used.includes('cut-cord') ? 'Unlaying rope is slow work: once a day' : undefined),
    g.act('sharpen', `Sharpen your blade (${g.s.gear.edge}% sharp)`, m(g.has('stone') ? 15 : 30), 1.2, () => { g.s.gear.edge = 100; g.log('Your edge is keen again.', 'good'); },
      !(g.has('axe') || g.has('saw') || g.has('hatchet')) ? 'No blade to sharpen' : g.s.gear.edge >= 95 ? 'Already sharp' : !g.has('stone') && g.count('stone') < 1 ? 'Needs a stone (gather some from rocks)' : undefined),
    g.act('spear', 'Carve a fishing spear', m(g.has('knife') ? 40 : 60), 1.5, () => { g.spend({ stick: 1 }); g.gain('spear', 1); g.log('Carved a three-pronged fishing spear.'); },
      !knife ? 'Needs a knife, multi-tool or hatchet' : g.count('stick') < 1 ? 'Needs 1 stick' : g.count('spear') > 0 ? 'You already have one' : undefined),
    ...boneHookOption(g, m),
    g.act('snowshoes', 'Make snowshoes (6 sticks, 2 cordage)', m(180), 1.5, () => { g.spend({ stick: 6, cordage: 2 }); g.gain('snowshoes', 1); g.log('Made a pair of snowshoes. Deep snow is easier now.', 'good'); },
      g.count('snowshoes') > 0 ? 'You already have a pair' : !g.canAfford({ stick: 6, cordage: 2 }) ? 'Needs 6 sticks and 2 cordage' : undefined),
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
    g.spend({ cordage: 1 });
    gear.tarpMax = best;
    gear.tarp = Math.min(best, gear.tarp + B.TARP_PATCH);
    g.log(`You stitch the torn tarp with the awl and some cordage. It's ${gear.tarp}% whole again${best < 60 ? ', but it is more patch than tarp now' : ''}.`, 'good');
  }, gear.tarp <= 0 ? 'Shredded past patching' : gear.tarp >= best ? "Patched as far as it'll go" : g.count('cordage') < 1 ? 'Needs 1 cordage' : undefined)];
}

  /** Salt-curing keeps fish and meat through any weather and away from the bear's nose (issue #12). */
export function saltOption(g: Game): Action[] {
  if (!g.has('salt')) return [];
  const fresh = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + g.count(k), 0);
  const batch = Math.min(fresh, B.SALT_BATCH);
  return [g.act('salt', `Salt-cure fish and meat (${batch.toLocaleString()} cal; ${g.s.gear.salt} batch${g.s.gear.salt === 1 ? '' : 'es'} of salt left)`, 60, 1.2, () => {
    let room = B.SALT_BATCH, done = 0;
    for (const k of ['meat_raw', 'fish_raw', 'meat_cooked', 'fish_cooked']) {
      const n = Math.min(room, g.count(k));
      g.s.inv[k] = (g.s.inv[k] ?? 0) - n; room -= n; done += n;
    }
    g.s.inv.salted = (g.s.inv.salted ?? 0) + done;
    g.s.gear.salt--;
    g.log(`Salt-cured ${done.toLocaleString()} calories. It will keep, and it's safe to eat cold.${g.s.gear.salt ? '' : ' That was the last of the salt.'}`, 'good');
  }, g.s.gear.salt <= 0 ? 'Out of salt' : fresh < 100 ? 'Nothing fresh to cure' : undefined)];
}
