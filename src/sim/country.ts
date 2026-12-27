/**
 * Food from the country (owner's picks from the ideas list, Dec 15):
 * - #53 tallow and pemmican: render fat into tallow that keeps and doesn't draw the bear; pound jerky and tallow into pemmican;
 * - #72 a fat lamp: a stone, a moss wick and tallow, an evening's light in your shelter;
 * - #56 food boredom: days of one kind of food and it gets hard to face; something different lifts you;
 * - #33 the moose rut: early in the season a bull may answer a birch-bark call at dawn or dusk;
 * - #24 beaver: a lodge near every drop point, for snare wire on the run or the bow at dusk;
 * - #41 ravens to a wolf kill: late in the season ravens mark where wolves pulled down a moose.
 * Deterministic from the run's state, rng and seed, so runs replay. Places come from the map and the seed only.
 */
import type { Game } from './game';
import type { Action } from './state';
import * as B from './balance';
import { Tile, type World } from './world';
import { hash2 } from './rng';
import { goldenWindow, darkness } from './climate';
import { longNightHours } from './nights';
import { num } from './data';
import { keepBones } from './wildlife';
import * as ARROWS from './arrows';
import { downed } from './carcass';
import { furred } from './hides';
import * as WILD from './wild';

// ---------- #53 Tallow and pemmican ----------

/** Render fat into tallow in your pot or pan, at the fire. */
export function renderOption(g: Game, slow: number, coalsShort: (m: number) => string | undefined): Action[] {
  const fat = g.count('fat');
  if (fat <= 0 || !(g.has('pot') || g.has('pan'))) return [];
  const batch = Math.min(fat, B.RENDER_BATCH);
  const mins = Math.round(45 * slow);
  return [g.act('render', `Render fat into tallow (${num(batch)} cal)`, mins, 1.2, () => {
    // #123: a raider may have carried fat off while it rendered (fat is perishable): only what's left.
    const use = Math.min(batch, g.count('fat'));
    if (use <= 0) { g.log('Nothing left to render.', 'warn'); return; }
    g.s.inv.fat = g.count('fat') - use;
    const t = Math.round(use * B.RENDER_KEEP);
    g.gain('tallow', t);
    g.log(`You melt the fat down slowly and strain it. ${num(t)} calories of hard white tallow: it keeps for months, and nothing smells it.`, 'good');
  }, coalsShort(mins))];
}

/** Pound jerky into tallow: pemmican, the best food there is for the cold. */
export function pemmicanOption(g: Game, m: (n: number) => number): Action[] {
  if (g.count('tallow') <= 0 && g.count('meat_dried') <= 0) return [];
  const half = B.PEMMICAN_BATCH / 2;
  return [g.act('pound', `Pound pemmican (${num(half)} cal each of jerky and tallow)`, m(60), 1.8, () => {
    // The mice may have been at it while you worked (2 AM).
    if (!g.canAfford({ meat_dried: half, tallow: half })) { g.log('Mice have been into it. There isn\'t enough left to pound.', 'warn'); return; }
    g.spend({ meat_dried: half, tallow: half });
    g.gain('pemmican', B.PEMMICAN_BATCH);
    g.morale(B.PEMMICAN_MORALE);
    g.log(`You pound the jerky to a powder on a flat stone and work the warm tallow through it. ${num(B.PEMMICAN_BATCH)} calories of pemmican, hard and rich.`, 'good');
  }, g.count('meat_dried') < half ? `Needs ${num(half)} cal of jerky (smoke meat on the rack)` : g.count('tallow') < half ? `Needs ${num(half)} cal of tallow (render fat at the fire)` : undefined)];
}

// ---------- #72 The fat lamp ----------

export function lampCraft(g: Game, m: (n: number) => number): Action[] {
  if (g.count('tallow') <= 0 && g.count('lamp') <= 0) return [];
  return [g.act('lamp-make', 'Make a fat lamp (a hollow stone, moss for a wick)', m(40), 1.2, () => {
    g.spend({ stone: 1, moss: 1 }); g.gain('lamp', 1);
    g.log('You peck a hollow into a flat stone and lay a twist of dry moss in it for a wick. Fill it with tallow and it will burn for an evening.', 'good');
  }, g.count('lamp') > 0 ? 'You already have one' : !g.canAfford({ stone: 1, moss: 1 }) ? 'Needs a stone and some moss' : undefined)];
}

/** Light the lamp in your shelter: an evening's steady light. */
export function lampAction(g: Game): Action[] {
  if (g.count('lamp') <= 0 || !g.shelterHere()) return [];
  if (lampLit(g)) return [];
  return [g.act('lamp', 'Light the fat lamp', 2, 1, () => {
    if (g.count('tallow') < B.LAMP_TALLOW) { g.log('There isn\'t enough tallow left for the lamp.', 'warn'); return; } // the mice, at 2 AM
    g.spend({ tallow: B.LAMP_TALLOW });
    g.s.lampUntil = g.s.minute + B.LAMP_MIN;
    g.log(longNightHours(g.day) >= B.LAMP_LONG_HOURS ? LONG_LIGHT[hash2(g.s.seed ^ 0x2730, g.day) % LONG_LIGHT.length] : 'The little flame steadies and the shelter fills with a warm, smoky light.', 'good');
    g.onStructures?.();
  }, g.count('tallow') < B.LAMP_TALLOW ? 'Needs a little tallow' : darkness(g.day, g.hour) < 0.3 ? 'Save it for the dark' : undefined)];
}

export const lampLit = (g: Game) => (g.s.lampUntil ?? 0) > g.s.minute;
/** The lamp is lighting the shelter you're in. */
export const lampHere = (g: Game) => lampLit(g) && !!g.shelterHere();
/** #273: what a minute of sitting up by it does for your spirits. */
export function lampComfort(g: Game, fire: boolean): number {
  if (!lampHere(g)) return 0;
  return (longNightHours(g.day) >= B.LAMP_LONG_HOURS ? B.LAMP_LONG : B.LAMP_MORALE) * (fire ? B.LAMP_BY_FIRE : 1);
}
const LONG_LIGHT = [
  'The little flame steadies. It has been dark for hours out there, and in here there is a small gold room with you in it.',
  'The wick takes, and the light comes up warm on the wood round you. The night is as long as it was, but it stays out there.',
  'You cup your hands round the flame until it stands up straight. Everything in here has its colour back.',
];
/** In a small shelter the little flame warms the air a few degrees. */
export function lampWarmth(g: Game): number {
  const sh = lampLit(g) ? g.shelterHere() : null;
  return sh && (sh.type === 'debris' || (sh.type as string) === 'quinzhee') ? B.LAMP_WARMTH : 0;
}

// ---------- #56 Food boredom ----------

/** Which kind of food this is, for boredom: what it tastes like, not what it's made of. */
export function family(res: string): string | null {
  if (res.startsWith('fish_')) return 'fish';
  if (res.startsWith('meat_') || res === 'organ') return 'meat';
  if (res === 'fat' || res === 'tallow') return 'fat';
  if (res === 'berries' || res === 'roots' || res === 'mushrooms') return 'wild';
  if (res === 'bannock') return 'bread';
  if (res === 'broth') return 'soup';
  if (res === 'trailmix' || res === 'pemmican' || res === 'bars') return 'ration';
  return null;
}
const BORED_LINES: Record<string, string> = {
  fish: 'Fish again. You can hardly face another mouthful of it.',
  meat: 'Meat again, and only meat. You chew and chew and taste nothing.',
  fat: 'More grease. Your stomach turns at it.',
  wild: 'Roots and berries again. You eat because you have to.',
  bread: 'Bannock again. It sits like a stone.',
  soup: 'Broth again. You drink it down without tasting it.',
  ration: 'The same rations again. You could tell them apart blindfold.',
};

/** Counted as you eat (food.ts). */
export function noteMeal(g: Game, res: string, k: number) {
  const f = family(res);
  if (!f) return;
  const fam = (g.s.dayFlags.fam ??= {});
  fam[f] = (fam[f] ?? 0) + k;
}

/** At the turn of a day: the last few days of food, and what (if anything) you're sick of. */
export function dietNewDay(g: Game) {
  const s = g.s;
  const diet = (s.diet ??= []);
  diet.push(s.dayFlags.fam ?? {});
  while (diet.length > B.BORED_DAYS) diet.shift();
  const sum: Record<string, number> = {};
  for (const d of diet) for (const [f, k] of Object.entries(d)) sum[f] = (sum[f] ?? 0) + k;
  const total = Object.values(sum).reduce((a, b) => a + b, 0);
  const top = Object.entries(sum).sort((a, b) => b[1] - a[1])[0];
  s.boredOf = diet.length >= B.BORED_DAYS && total >= B.BORED_MIN_KCAL && top && top[1] / total >= B.BORED_SHARE ? top[0] : null;
}

/** How a meal goes down when you're sick of something. Returns the morale it's worth. */
export function mealMood(g: Game, res: string, k: number): number {
  const f = family(res), bored = g.s.boredOf;
  if (!f || !bored || k < 200) return 0;
  const used = g.s.dayFlags.used;
  if (f === bored) {
    const n = used.filter((u) => u === 'bored-meal').length;
    if (n >= 2) return 0;
    used.push('bored-meal');
    if (n === 0) g.log(BORED_LINES[f] ?? 'The same food again.', 'warn');
    return B.BORED_MORALE;
  }
  if (k >= 300 && !used.includes('change-meal')) {
    used.push('change-meal');
    g.log('Something different, at last. It tastes wonderful.', 'good');
    return B.CHANGE_MORALE;
  }
  return 0;
}

// ---------- #33 The moose rut ----------

/** Roll a call from birch bark: only worth it with a bow, in the rut. */
export function callCraft(g: Game, m: (n: number) => number): Action[] {
  if (!g.has('bow') || g.day > B.RUT_LAST_DAY) return [];
  return [g.act('mcall', 'Roll a birch-bark moose call (2 bark)', m(20), 1, () => {
    g.spend({ bark: 2 }); g.gain('mcall', 1);
    g.log('You roll a sheet of birch bark into a cone. Grunted into, it sounds like a cow moose in the rut: a bull may come to it at dawn or dusk.', 'good');
  }, g.count('mcall') > 0 ? 'You already have one' : g.count('bark') < 2 ? 'Needs 2 birch bark' : undefined)];
}

/** Call for a bull from the timber at dawn or dusk, bow ready. */
export function callAction(g: Game): Action[] {
  if (!g.has('bow') || g.count('mcall') <= 0 || g.day > B.RUT_LAST_DAY) return [];
  const t = g.tileAt(g.tx, g.ty);
  if (t !== Tile.Forest && t !== Tile.Meadow && t !== Tile.Bog) return [];
  return [g.act('call', 'Call for a moose with the birch-bark horn', B.CALL_MIN, 1.5, () => {
    const w = g.climate.weather;
    const weather = w === 'wind' ? 0.5 : w === 'rain' ? 0.7 : 1;
    const quiet = g.s.minute < (g.s.noiseUntil ?? 0) ? 0.5 : 1;
    const roll = g.shared('call', ANYWHERE);
    const r = roll();
    const p = B.MOOSE_CALL * weather * quiet * WILD.lean(g) * g.gameLuck; // #117: a lean year too
    if (r < p) {
      const rough = ARROWS.nock(g); // #290
      if (rough && roll() < B.ROUGH_MISS) {
        g.morale(B.BIG_MISS_MORALE); g.log('A bull answered, grunting, and came crashing through the willows straight to you. The arrow wandered off wide of him, and he was gone.', 'bad');
        ARROWS.missed(g, roll, rough); return;
      }
      downed(g, 'moose', 'A bull answered, grunting, and came crashing through the willows straight to you. One arrow. He went forty yards and lay down.', 'called in a bull moose', 'called in a bull moose');
      ARROWS.struck(g, roll, rough, true);
    } else if (r < p + B.BULL_CHARGE) {
      g.morale(-8);
      if (g.s.survivor.sprainMin === 0 && roll() < 0.3) { g.s.survivor.sprainMin = 2 * 1440; g.log('A bull came in angry, hackles up, and charged. You threw yourself behind a spruce and turned your ankle. He thrashed the brush and left.', 'bad'); }
      else g.log('A bull came in angry, hackles up, and charged. You got a tree between you, and he thrashed the brush and left. Your hands won\'t stop shaking.', 'bad');
      g.event('was charged by a bull moose');
    } else {
      g.log(goldenWindow(g.day, g.hour) ? 'You grunt into the horn and wait. Once something answers far off, then nothing.' : 'You grunt into the horn and wait, but nothing answers.');
    }
  }, g.climate.weather === 'blizzard' ? 'Nothing moves in a blizzard' : !ARROWS.quiver(g) ? ARROWS.NO_ARROWS : !goldenWindow(g.day, g.hour) ? 'Bulls answer at dawn and dusk' : undefined)];
}
/** Shared luck everywhere (same as the hunt): the same call on the same day goes the same way for everyone. */
const ANYWHERE = -1;

// ---------- #24 Beaver ----------

const lodgeCache = new Map<string, { x: number; y: number }[]>();
/**
 * One beaver lodge for each drop point, out in the shallows 10-26 tiles away, by a creek mouth if there is
 * one: every drop gets one about as far off. Pure: from the map alone.
 */
export function lodges(w: World): { x: number; y: number }[] {
  const key = `${w.seed}:${w.gen}`;
  const hit = lodgeCache.get(key);
  if (hit) return hit;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w.w || y >= w.h ? Tile.Rock : w.tiles[y * w.w + x] as Tile);
  const out = w.drops.map((d) => {
    let best: { x: number; y: number } | null = null, bs = Infinity;
    for (let y = d.y - 26; y <= d.y + 26; y++) for (let x = d.x - 26; x <= d.x + 26; x++) {
      if (at(x, y) !== Tile.Water) continue;
      const dist = Math.hypot(x - d.x, y - d.y);
      if (dist < 10 || dist > 26) continue;
      let land = 0, creek = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = at(x + dx, y + dy); if (t !== Tile.Water && t !== Tile.Deep && t !== Tile.Creek) land++; }
      for (let dy = -3; dy <= 3 && !creek; dy++) for (let dx = -3; dx <= 3; dx++) if (at(x + dx, y + dy) === Tile.Creek) { creek = true; break; }
      if (land < 2) continue;
      const score = Math.abs(dist - 16) + (creek ? -4 : 0) + (hash2(x * 977 + y, w.seed) % 100) / 200;
      if (score < bs) { bs = score; best = { x, y }; }
    }
    return best ?? { x: -100, y: -100 };
  });
  lodgeCache.set(key, out);
  return out;
}

/** This run's lodge (by its drop point), or null on a map that has none near. */
export function lodgeOf(g: Game): { x: number; y: number } | null {
  const l = lodges(g.world)[g.s.slot % g.world.drops.length];
  return l && l.x >= 0 ? l : null;
}
export function nearLodge(g: Game): boolean {
  const l = lodgeOf(g);
  return !!l && Math.hypot(l.x + 0.5 - g.s.x, l.y + 0.5 - g.s.y) <= 2.3;
}

function takeBeaver(g: Game, how: string) {
  const b = (g.s.beaver ??= { taken: 0, wire: null });
  b.taken++;
  g.gain('meat_raw', g.dressed(B.BEAVER_KCAL));
  g.gain('fat', B.BEAVER_FAT);
  keepBones(g, 1); furred(g, 'beaver'); // #296
  g.s.stats.gameCaught++;
  g.morale(8);
  g.log(`${how} A big beaver, heavy with fat: ${num(g.dressed(B.BEAVER_KCAL))} calories of dark meat and ${num(B.BEAVER_FAT)} of fat from its tail.${b.taken >= B.BEAVER_MAX ? ' That is all this colony can spare.' : ''}`, 'good');
  g.event('took a beaver');
}

export function beaverActions(g: Game): Action[] {
  if (!nearLodge(g)) return [];
  const b = g.s.beaver ?? { taken: 0, wire: null };
  if (b.taken >= B.BEAVER_MAX) return [atPlace('lodge', g.act('lodge', 'Look over the beaver lodge', 5, 1, () => g.log('The lodge is quiet now. You\'ve taken what the colony can spare.')))];
  const out: Action[] = [];
  const frozen = g.lakeFrozen();
  if (!b.wire && g.has('snare')) {
    out.push(g.act('bwire', frozen ? 'Set snare wire under the ice by the lodge' : 'Set snare wire on the beaver run', 30, 2, () => {
      g.s.gear.snarewire--;
      (g.s.beaver ??= { taken: 0, wire: null }).wire = { lastCheck: g.s.minute };
      g.log(frozen ? 'You feed a loop of wire down the hole beside the lodge, where they come and go under the ice.' : 'You set a loop of wire where the beavers\' slide meets the water.', 'good');
    }, g.s.gear.snarewire <= 0 ? 'Out of snare wire' : frozen && !g.iceHoleNear() ? 'Chop a hole in the ice by the lodge first' : undefined));
  }
  if (b.wire) {
    const wait = 720 - (g.s.minute - b.wire.lastCheck);
    out.push(g.act('bcheck', 'Check the wire at the beaver lodge', 10, 1.5, () => {
      const w = g.s.beaver!.wire!;
      w.lastCheck = g.s.minute;
      const roll = g.shared('beaver', ANYWHERE);
      if (roll() < (frozen ? B.BEAVER_WIRE_ICE : B.BEAVER_WIRE) * WILD.lean(g) * g.gameLuck) { g.s.beaver!.wire = null; g.s.gear.snarewire++; takeBeaver(g, 'The wire held one. You work the wire free to use again.'); }
      else if (roll() < B.BEAVER_WIRE_LOST) { g.s.beaver!.wire = null; g.log('A beaver chewed clean through the wire. It\'s gone.', 'warn'); }
      else g.log('Nothing on the wire yet. Fresh chewings on the willow, though.');
    }, wait > 0 ? `Too soon. Check again ${wait <= 90 ? 'soon' : wait <= 300 ? 'in a few hours' : 'in several hours'}` : frozen && !g.iceHoleNear() ? 'The hole by the lodge has frozen over' : undefined));
  }
  if (g.has('bow') && !frozen) {
    out.push(g.act('bbow', 'Wait by the lodge with the bow', 120, 1.2, () => {
      const roll = g.shared('beaver-bow', ANYWHERE);
      if (roll() < B.BEAVER_BOW * WILD.lean(g) * g.gameLuck) {
        const rough = ARROWS.nock(g);
        if (rough && roll() < B.ROUGH_MISS) { g.morale(-2); g.log('A V of ripples came across the pond in the half-light, and you had your shot. The arrow wandered, and went into the pond.', 'warn'); ARROWS.few(g); return; }
        takeBeaver(g, 'A V of ripples came across the pond in the half-light, and you had your shot.'); ARROWS.struck(g, roll, rough, false);
      } else if (roll() < B.BEAVER_WILD) { ARROWS.nock(g); g.morale(-1); g.log('You had one shot, at a head no bigger than your fist, and the arrow went into the pond. A tail slapped the water, and that was all.'); ARROWS.few(g); }
      else { g.morale(-1); g.log('You sat still until your legs went numb. A tail slapped the water once, far out, and that was all.'); }
    }, !ARROWS.quiver(g) ? ARROWS.NO_ARROWS : !goldenWindow(g.day, g.hour) ? 'Beavers come out at dawn and dusk' : undefined));
  }
  return out.map((a) => atPlace('lodge', a));
}
/** For the tap menu (UI only): which place an action is about. */
function atPlace(place: 'lodge' | 'kill', a: Action): Action { a.place = place; return a; }

// ---------- #41 Ravens to a wolf kill ----------

/** When and where (from your drop point) the wolves pull down a moose on this seed: the same for everyone, as far from each drop. */
export function wolfKillPlan(g: Game): { day: number; x: number; y: number } | null {
  const h = hash2(g.s.seed ^ 0x7701f, 41);
  const day = B.WOLFKILL_FROM + (h % 10);
  const d = g.world.drops[g.s.slot % g.world.drops.length];
  // About 15 tiles off (12 to 18) in a direction from the seed; if that's lake or rock, the nearest bearing round that has woods, meadow or bog.
  const base = ((h >>> 8) % 360) * Math.PI / 180;
  for (let k = 0; k < 24; k++) {
    const ang = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
    for (const r of [15, 14, 16, 13, 17, 12, 18]) {
      const x = Math.round(d.x + Math.cos(ang) * r), y = Math.round(d.y + Math.sin(ang) * r);
      if (!g.inBounds(x, y)) continue;
      const t = g.tileAt(x, y);
      if (t === Tile.Forest || t === Tile.Meadow || t === Tile.Bog) return { day, x, y };
    }
  }
  return null;
}
const DIRS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];

/** Which way that is from here, in words. */
export function heading(from: { x: number; y: number }, to: { x: number; y: number }): string {
  return DIRS[((Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4)) % 8) + 8) % 8];
}

/** At the turn of a day: the kill appears, the wolves eat at it, and it's gone in the end. */
export function wolfKillNewDay(g: Game, day: number) {
  const s = g.s;
  const k = s.wolfKill;
  if (k) {
    k.kcal = Math.floor(k.kcal * (1 - B.WOLFKILL_TAKE));
    if (k.kcal < 1000 || day - k.day > 8) { s.wolfKill = null; g.onStructures?.(); }
    return;
  }
  const plan = wolfKillPlan(g);
  if (!plan || day !== plan.day || s.survivor.warned.wolfkill) return;
  s.survivor.warned.wolfkill = true;
  s.wolfKill = { x: plan.x, y: plan.y, kcal: B.WOLFKILL_KCAL, day };
  const dir = heading(s, plan);
  g.log(`Ravens are calling and circling over the timber to the ${dir}. Something big has died out there.`, 'warn');
  g.onStructures?.();
}

export function nearWolfKill(g: Game): boolean {
  const k = g.s.wolfKill;
  return !!k && Math.hypot(k.x + 0.5 - g.s.x, k.y + 0.5 - g.s.y) <= 2;
}

export function wolfKillActions(g: Game): Action[] {
  const k = g.s.wolfKill;
  if (!k || !nearWolfKill(g)) return [];
  return [atPlace('kill', g.act('wolfkill', 'Cut frozen meat from the wolves\' kill', 60, 3, () => {
    const kill = g.s.wolfKill;
    if (!kill) return;
    const dim = darkness(g.day, g.hour) > 0.3;
    if (g.rng.chance(dim ? B.WOLFKILL_WOLVES_DIM : B.WOLFKILL_WOLVES_DAY)) {
      g.morale(B.WOLFKILL_SCARE);
      g.log('Three wolves rose from the kill and stood staring at you, hackles up. You backed away slowly, empty-handed.', 'bad');
      g.event('backed off from wolves on their kill');
      return;
    }
    const take = Math.min(B.WOLFKILL_TRIP, kill.kcal);
    kill.kcal -= take;
    g.gain('meat_raw', take);
    g.gain('fat', Math.round(take * 0.05));
    g.morale(4);
    g.log(`A moose, half eaten, the snow trampled all round it. You hack off ${num(take)} calories of frozen meat and keep looking over your shoulder.${kill.kcal < 1000 ? ' There is nothing left worth taking.' : ''}`, 'good');
    if (kill.kcal < 1000) g.s.wolfKill = null;
    g.event('took meat from a wolf kill');
    g.onStructures?.();
  }))];
}
