/**
 * Winter dangers and the gear against them (owner's picks from the ideas list, Dec 15):
 * - #77 sweat and layers: open your coat for hard work, or sweat soaks your base layer;
 * - #81 snow blindness: a clear day's glare off the snow, and slit goggles carved from bark;
 * - #68 ice picks: through thin ice, picks round your neck usually let you claw out;
 * - #101 overflow: slush under the snow on the lake ice soaks your boots (you can see the patches);
 * - #58 bear spray: drives off one bear or wolf visit;
 * - #104 breaking trail: deep fresh snow is slow, hard going, and a path you keep walking packs down.
 * Everything here is deterministic from the run's state and rng, so runs replay.
 */
import type { Game } from './game';
import type { Action, Activity } from './state';
import * as B from './balance';
import { Tile } from './world';
import { snowCover, darkness, iceState } from './climate';
import { hash2 } from './rng';
import { trodden } from './yard';
import { hasToboggan } from './toboggan';
import { shod } from './hides';
import { loaded } from './load';
import { chill, leaky, fray } from './wear';

// ---------- #77 Sweat and layers ----------

/** Open or close your coat: a minute's fuss, and it replays like any action. */
export function coatAction(g: Game): Action {
  const open = !!g.s.coatOpen;
  return g.act('coat', open ? 'Do your coat back up' : 'Open your coat for hard work', 1, 1, () => {
    g.s.coatOpen = !open;
    g.log(open ? 'You do your coat up to the chin.' : 'You open your coat and loosen your collar. Cooler work, but do it up again when you stop.');
  });
}

/** What your clothing gives you (°F). Asleep, you always do the coat up. */
export function clothingWarmth(g: Game, sleeping: boolean): number {
  const whole = g.s.coatOpen && !sleeping ? B.COAT_OPEN_WARMTH : 15;
  return Math.round(Math.max(1, whole - chill(g))); // #292: less as it wears
}

/** Hard work, warmer than the work needs, with your coat done up: the sweat soaks in. */
export function sweat(g: Game, activity: Activity, sleeping: boolean, feels: number, comfort: number) {
  if (sleeping || activity < B.SWEAT_ACTIVITY || g.s.coatOpen) return;
  const over = feels - (comfort + B.SWEAT_MARGIN);
  if (over <= 0) return;
  const v = g.s.survivor;
  v.wetness = Math.min(100, v.wetness + B.SWEAT_RATE * Math.min(1, over / 15));
  if (v.wetness >= 12 && !g.s.dayFlags.used.includes('sweat')) {
    g.s.dayFlags.used.push('sweat');
    g.log('You\'re sweating hard under your coat, and your shirt is soaked through. Open your coat while you work, or the sweat will chill you when you stop.', 'warn');
  }
}

// ---------- #81 Snow blindness ----------

/** A minute in the sun on the snow: the glare builds up, and past a point you go snow-blind. */
export function glareStep(g: Game, sleeping: boolean) {
  const s = g.s;
  if ((s.snowBlindMin ?? 0) > 0) {
    // Healing: twice as fast in the dark of your shelter or asleep.
    const dark = sleeping || !!g.shelterHere() || darkness(g.day, g.hour) > 0.5;
    s.snowBlindMin = Math.max(0, s.snowBlindMin! - (dark ? 2 : 1));
    if (s.snowBlindMin === 0) g.log('Your eyes have stopped burning, and the world has its edges back.', 'good');
    return;
  }
  if (sleeping || g.climate.weather !== 'clear' || snowCover(g.season) < B.GLARE_SNOW || darkness(g.day, g.hour) > 0.3 || g.shelterHere()) return;
  const ground = B.GLARE_GROUND[g.tileAt(g.tx, g.ty)] ?? 1;
  s.glare = (s.glare ?? 0) + ground * (g.count('goggles') > 0 ? B.GLARE_GOGGLES : 1);
  if (s.glare >= B.GLARE_BLIND) {
    s.glare = 0;
    s.snowBlindMin = B.SNOW_BLIND_MIN;
    g.log('Your eyes burn like they\'re full of sand, and everything has gone a blinding white. Snow blindness. Rest them in the dark of your shelter; it passes in a day or two.', 'bad');
    g.event('went snow-blind');
    g.setback();
  } else if (s.glare >= B.GLARE_WARN && !s.dayFlags.used.includes('glare')) {
    s.dayFlags.used.push('glare');
    g.log(g.count('goggles') > 0 ? 'Even through the goggles the glare is fierce today.'
      : 'Your eyes ache and water from the glare off the snow. Slit goggles carved from bark would spare them, or the shade of the trees.', 'warn');
  }
}

/** Carve a pair of slit goggles from birch bark, tied on with a little cordage. */
export function gogglesOption(g: Game, m: (n: number) => number): Action[] {
  const blade = g.has('knife') || g.has('multitool') || g.has('hatchet');
  return [g.act('goggles', 'Carve snow goggles (1 bark, 1 cordage)', m(B.GOGGLES_MIN), 1.2, () => {
    g.spend({ bark: 1, cordage: 1 }); g.gain('goggles', 1);
    g.log('You cut two thin slits in a strip of birch bark and tie it on. The world goes narrow and dim, and the glare is gone.', 'good');
  }, !blade ? 'Needs a knife, multi-tool or hatchet' : g.count('goggles') > 0 ? 'You already have a pair'
    : !g.canAfford({ bark: 1, cordage: 1 }) ? 'Needs 1 birch bark and 1 cordage' : undefined)];
}

// ---------- #68 Ice picks and #101 overflow ----------

/** Two sharpened pegs on a cord round your neck. */
export function icePicksOption(g: Game, m: (n: number) => number): Action[] {
  const blade = g.has('knife') || g.has('multitool') || g.has('hatchet');
  return [g.act('icepicks', 'Make ice picks (2 sticks, 1 cordage)', m(B.ICEPICK_MIN), 1.2, () => {
    g.spend({ stick: 2, cordage: 1 }); g.gain('icepicks', 1);
    g.log('You whittle two sticks to hard points and join them with a cord to hang round your neck. If the ice ever gives way, they are your way out.', 'good');
  }, !blade ? 'Needs a knife, multi-tool or hatchet' : g.count('icepicks') > 0 ? 'You already have a pair'
    : !g.canAfford({ stick: 2, cordage: 1 }) ? 'Needs 2 sticks and 1 cordage' : undefined)];
}

/** Through the thin ice: with picks you usually claw out, soaked; without them, the SOS button. */
export function fellThrough(g: Game) {
  const v = g.s.survivor;
  if (g.count('icepicks') > 0 && g.rng.chance(B.ICEPICK_SAVE)) {
    v.wetness = 100;
    v.core = Math.min(v.core, Math.max(88, v.core - B.ICE_FALL_CORE)); // never warmer than you went in
    g.morale(B.ICE_FALL_MORALE);
    g.log('The ice gives way and you plunge into black water. You drive the ice picks in and claw yourself out onto the ice, soaked and gasping. Get to a fire, now.', 'bad');
    g.event('fell through the ice and clawed out');
    g.onPublic?.(`fell through the ice on day ${g.day} and clawed their way out`);
    g.setback();
    return;
  }
  g.leave('evac', g.count('icepicks') > 0 ? 'You fell through thin ice and the picks couldn\'t find a grip. Soaked and freezing, you hit the SOS button.'
    : 'You fell through thin ice. Soaked and freezing, you hit the SOS button.');
}

/**
 * A step on a creek's thin ice. The first of each day is the warning, as on the lake (#44); after it any step can go through.
 * There's no more than knee-deep water under it, so it's a soaking, never the end of a run. Where it broke you wade for the rest of the day.
 */
export function creekIce(g: Game, x: number, y: number) {
  const s = g.s, v = s.survivor;
  if (s.creek?.day !== g.day) {
    s.creek = { day: g.day, broke: [] };
    g.log('The creek ice creaks and sags under you, and you can hear the water running beneath it. It may not hold you again: find another way over, or wait for the real cold.', 'warn');
  } else if (s.creek.broke.includes(g.idx(x, y))) v.wetness = Math.min(100, v.wetness + B.CREEK_WADE_WET * leaky(g, 'boots'));
  else if (g.rng.chance(B.CREEK_ICE_BREAK)) {
    s.creek.broke.push(g.idx(x, y));
    v.wetness = Math.min(100, v.wetness + B.CREEK_ICE_WET * leaky(g, 'boots'));
    v.core = Math.min(v.core, Math.max(B.CREEK_ICE_FLOOR, v.core - B.CREEK_ICE_CORE)); // never warmer than you went in
    g.morale(B.CREEK_ICE_MORALE);
    g.log('The creek ice gives way and you go in over your knees. Your boots fill, and your legs ache with the cold. Get to a fire and dry off.', 'bad');
    g.event('went through the creek ice');
    g.onStructures?.();
  } else g.log('The creek ice groans under you, and holds.', 'warn');
}

/** Where a creek's ice lies broken by your own weight: open water till the night skins it over. */
export const brokenCreek = (g: Game): number[] => (g.s.creek?.day === g.day ? g.s.creek.broke : []);

/**
 * Overflow on this lake tile now: on solid ice under deep enough snow, the same few patches for the
 * whole winter (fixed by the seed). Pure: the renderer draws them as darker, sunken snow. `day` is the season day (Game.season).
 */
export function overflowAt(seed: number, tile: Tile, x: number, y: number, day: number, perMil = B.OVERFLOW_PER_MIL): boolean {
  if (tile !== Tile.Water && tile !== Tile.Deep) return false;
  if (iceState(day) !== 'solid' || snowCover(day) < B.OVERFLOW_SNOW) return false;
  return hash2(hash2(seed, 0x0f10), x * 4099 + y) % 1000 < perMil;
}

/**
 * Slush on this lake tile today: the winter's patches, wider in the thaw, and frozen solid through a cold spell and
 * under a crust. The rules, both games' pictures and the way a tapped walk goes round it all ask this.
 */
export function slushAt(g: Game, x: number, y: number): boolean {
  const { mark } = g.climate;
  return mark !== 'cold' && !g.crust() && overflowAt(g.s.seed, g.tileAt(x, y), x, y, g.season, mark === 'thaw' ? B.THAW_SLUSH : undefined);
}

export function steppedOverflow(g: Game, x: number, y: number) {
  if (!slushAt(g, x, y)) return;
  const v = g.s.survivor;
  const shoes = shod(g);
  v.wetness = Math.min(100, v.wetness + B.OVERFLOW_WET * (shoes ? 0.5 : 1) * leaky(g, 'boots')); fray(g, 'boots', B.BOOT_SLUSH); // #292
  // The first soaking of a day gets you down; after that it's just wet feet.
  if (!g.s.dayFlags.used.includes('slush')) { g.s.dayFlags.used.push('slush'); g.morale(B.OVERFLOW_MORALE); }
  if (!v.warned.overflow) {
    v.warned.overflow = true;
    g.log(`Slush! Water has seeped up under the snow on the ice, and it ${shoes ? 'ices up your snowshoes and wets your boots' : 'soaks your boots'}. The darker, sunken patches in the snow are overflow: walk round them.`, 'bad');
  } else g.log(shoes ? 'Slush again: your snowshoes ice up.' : 'Slush again. Your boots are soaked.', 'warn');
}

// ---------- #58 Bear spray ----------

/** A bear (or wolves) coming into camp in the night: if you have the spray, you use it. True if it drove them off. */
export function sprayOff(g: Game, bear: boolean): boolean {
  if ((g.s.gear.spray ?? 0) <= 0) return false;
  g.s.gear.spray = 0;
  if (g.air < B.SPRAY_COLD && !g.has('bag') && g.rng.chance(B.SPRAY_COLD_FAIL)) {
    g.log(`${bear ? 'A bear' : 'Wolves'} came into camp in the night. You fired the bear spray, but the frozen can only sputtered.`, 'bad');
    return false;
  }
  g.morale(B.SPRAY_MORALE);
  g.log(bear ? 'A bear came into camp in the night. You fired the bear spray, and it wheeled away coughing into the dark. Your food is safe, and the can is empty.'
    : 'Wolves came into camp in the night. One blast of the bear spray and they scattered. Your food is safe, and the can is empty.', 'warn');
  g.event(bear ? 'drove off a bear with the spray' : 'drove off the wolves with the spray');
  return true;
}

// ---------- #104 Breaking trail ----------

/** Your step packs the snow on this tile a little more. */
export function packTrail(g: Game, x: number, y: number) {
  if (snowCover(g.season) < B.TRAIL_SNOW) return;
  const t = (g.s.trail ??= {});
  const k = g.idx(x, y);
  t[k] = Math.min(B.TRAIL_MAX, (t[k] ?? 0) + (hasToboggan(g) ? B.SLED_PACKS : 1)); // the toboggan irons the path flat behind you
  ways.delete(g);
}

/** A path walked often enough to be packed hard, or one the moose keep trodden. */
export function packed(g: Game, x: number, y: number): boolean {
  return (g.s.trail?.[g.idx(x, y)] ?? 0) >= B.TRAIL_PACKED || trodden(g, x, y);
}

/** Overnight, the day's snow buries some of the packing (a blizzard more). */
export function trailNewDay(g: Game, weather: string) {
  const t = g.s.trail;
  if (!t) return;
  const bury = weather === 'blizzard' ? B.TRAIL_SNOWFALL + 1 : weather === 'snow' ? B.TRAIL_SNOWFALL : 0;
  if (!bury) return;
  for (const k of Object.keys(t)) {
    const n = t[+k] - bury;
    if (n > 0) t[+k] = n; else delete t[+k];
  }
}

// ---------- Deep winter, step 2: deep snow (owner, Dec 26) ----------

/** The snow lies deep: slow, hard going off your own paths, till a thaw leaves a crust on it that bears you. */
export const deepSnow = (g: Game): boolean => g.season >= B.DEEP_SNOW_DAY && !g.crust();
/** Ground the wind keeps packed or bare: the lake, the creek, open rock. */
export const SWEPT = new Set<Tile>([Tile.Deep, Tile.Water, Tile.Creek, Tile.Rock]);
/** Would you wade here? Not on a path you've packed, a trail the moose keep, or the lake. */
export const deepAt = (g: Game, x: number, y: number): boolean => deepSnow(g) && !SWEPT.has(g.tileAt(x, y)) && !packed(g, x, y);

/** The way home last worked out for each run: it's asked for many times a minute, and only moves when you or the clock do. */
const ways = new WeakMap<Game, { key: string; road: boolean }>();
/**
 * Is there a hard way home from here for a load: packed path, moose trail or lake ice all the way to camp, but for
 * a few tiles you can heave it over? On a crust, or before the snow lies, everywhere is one.
 */
export function roadHome(g: Game): boolean {
  if (g.crust() || snowCover(g.season) <= 0.6) return true;
  const to = g.haulAnchor();
  if (!to) return false;
  const key = `${g.s.minute}|${g.tx}|${g.ty}|${to.x}|${to.y}`, had = ways.get(g);
  if (had?.key === key) return had.road;
  const road = findRoad(g, to);
  ways.set(g, { key, road });
  return road;
}
function findRoad(g: Game, to: { x: number; y: number }): boolean {
  // Out from you, the tiles with the fewest gaps on the way first, never far round.
  const x0 = Math.max(0, Math.min(g.tx, to.x) - 14), y0 = Math.max(0, Math.min(g.ty, to.y) - 14);
  const w = Math.min(g.world.w - 1, Math.max(g.tx, to.x) + 14) - x0 + 1, h = Math.min(g.world.h - 1, Math.max(g.ty, to.y) + 14) - y0 + 1;
  const frozen = iceState(g.season) === 'solid', gaps = new Uint8Array(w * h).fill(255);
  const hard = (x: number, y: number) => { const t = g.tileAt(x, y); return (frozen && (t === Tile.Water || t === Tile.Deep || t === Tile.Creek)) || packed(g, x, y); };
  let ring = [(g.ty - y0) * w + g.tx - x0];
  gaps[ring[0]] = 0;
  for (let n = 0; n <= B.ROAD_GAPS; n++) {
    const next: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const c = ring[i], cx = c % w, cy = (c - cx) / w;
      if (gaps[c] !== n) continue; // reached more easily since
      if (Math.hypot(cx + x0 - to.x, cy + y0 - to.y) <= B.HAUL_FREE_TILES) return true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, k = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || gaps[k] <= n) continue;
        if (hard(nx + x0, ny + y0)) { gaps[k] = n; ring.push(k); } else if (gaps[k] > n + 1) { gaps[k] = n + 1; next.push(k); }
      }
    }
    ring = next;
  }
  return false;
}

/** How hard walking is here: the ground, and what's on your back (#293). */
export const walkEffort = (g: Game): number => goingEffort(g) + B.LOAD_EFFORT * Math.min(1, loaded(g));
/** Breaking trail through deep unpacked snow is hard work. */
function goingEffort(g: Game): number {
  if (deepAt(g, g.tx, g.ty)) return shod(g) ? B.DEEP_SHOES_EFFORT : B.DEEP_WADE_EFFORT;
  if (snowCover(g.season) < B.TRAIL_DEEP || packed(g, g.tx, g.ty) || g.crust()) return 1.5;
  const t = g.tileAt(g.tx, g.ty);
  if (t === Tile.Creek) return 1.5;
  return shod(g) ? 1.9 : B.TRAIL_BREAK_EFFORT;
}
