import { Game, newGame, type Action } from '../src/sim/game';
import type { Structure, Twist } from '../src/sim/state';
import { Tile, type WorldObject } from '../src/sim/world';
import { goldenWindow, darkness } from '../src/sim/climate';
import { remedyWait } from '../src/sim/medical';
import { brightMoon } from '../src/sim/deep-winter';
import { siteProfile, type Site } from '../src/sim/camp';
import { GAME_MIN_PER_SEC } from '../src/sim/move';
import type { Strategy } from './bot';
import { HUNTER } from './marksman';
import { farCountry } from './far-country';
import { deepAt, deepSnow, slushAt } from '../src/sim/winter';
import { GREEN_BED, GREEN_FUEL, SWEAT_ACTIVITY, SWEAT_MARGIN, COAT_OPEN_WARMTH, WORK_HEAT, WORK_COMFORT_FLOOR } from '../src/sim/balance';
import { snowCover } from '../src/sim/climate';
import * as COUNTRY from '../src/sim/country';
import { recipe } from '../src/sim/data';
import { owned } from '../src/sim/load';
import { byFire, frozen } from '../src/sim/frozen';
import { worn as raggedness, GARMENTS } from '../src/sim/wear';
import { BEAVER_MAX, RUT_LAST_DAY, QUINZHEE_SNOW } from '../src/sim/balance';

/**
 * #77: before each job, open the coat if the work would make you sweat, and do it up again for light
 * work and rest (unless doing it up would itself make you sweat). Wraps the actions this bot is offered,
 * so the coat toggles are ordinary recorded actions and the run replays.
 */
function coatWise(g: Game) {
  const comfort = (act: number) => Math.max(WORK_COMFORT_FLOOR, 58 - WORK_HEAT * Math.max(0, act - 1));
  const prep = (act: number) => {
    if (g.s.exit) return;
    const closed = g.feelsLike().temp + (g.s.coatOpen ? 15 - COAT_OPEN_WARMTH : 0);
    const wantOpen = act >= SWEAT_ACTIVITY && closed > comfort(act) + SWEAT_MARGIN && closed - (15 - COAT_OPEN_WARMTH) >= comfort(act);
    if (wantOpen !== !!g.s.coatOpen) g.actionsHere().find((a) => a.id === 'coat')?.run();
  };
  const wrap = (list: Action[]) => list.map((a) => a.id === 'coat' || a.disabled ? a : { ...a, run: () => { prep(a.activity); a.run(); } });
  const here = g.actionsHere.bind(g), craft = g.craftOptions.bind(g), build = g.buildOptions.bind(g);
  g.actionsHere = () => wrap(here());
  g.craftOptions = (() => wrap(craft())) as typeof g.craftOptions;
  g.buildOptions = () => wrap(build());
}

/**
 * The expert bot (#111): plays the way someone does after a few runs. It uses only the player's own
 * actions and what the screen tells them: the map they can see, the words "Study this spot" gives,
 * the sky and the cold, and their own body. It never reads the rng, a forecast or hidden odds.
 * Its runs replay (every step and action goes through the same inputs a player's would).
 *
 * What it does better than the careless bot in bot.ts:
 * - walks at the game's real pace (snow, bog, fatigue and hunger slow it down), never onto ice until it has tested it solid;
 * - reaches a tree or rock from any side, and goes further for stones;
 * - picks a camp: shore, good timber, rocks near, and a cabin spot that studies still, firm and safe;
 * - with an axe or saw, a tarp lean-to on day 1 and the cabin from day 2, fire inside, chinking kept up;
 * - banks the fire at night, feeds it sticks when the logs run out, stocks wood for deep winter;
 * - stays in when the weather is harsh, treats frostbite and burns, sharpens, plays cards and the harmonica, writes;
 * - eats full meals, fishes at the edges of the day, runs 6 baited snares, hunts in the good light.
 */
const SHELTERS = ['leanto', 'debris', 'aframe', 'cabin'];
const RING1 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
const RING2 = [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2], [2, 2], [-2, 2], [2, -2], [-2, -2]];
/** How far off a walk may lead at most (the moose yard is up to 54 tiles from the drop). */
const FAR = 80;
const isLake = (t: number) => t === Tile.Water || t === Tile.Deep;
const isLand = (t: number) => !isLake(t) && t !== Tile.Creek;
const FRESH = ['fish_cooked', 'meat_cooked', 'berries', 'roots', 'mushrooms'];
const KEEPS = ['fish_salted', 'meat_salted', 'fish_dried', 'meat_dried', 'fat', 'bannock', 'trailmix', 'pemmican', 'bars'];
const FOODS = ['fish_raw', 'meat_raw', 'flour', ...FRESH, ...KEEPS];

/** What "Study this spot" tells you, as a cost: still / breeze / blast, firm / seep / soaked, a dead tree overhead. */
export function studyCost(p: Site): number {
  const wind = p.exposure < 0.3 ? 0 : p.exposure < 0.65 ? 1 : 2;
  const ground = p.damp >= 1 ? 2 : p.damp > 0 ? 1 : 0;
  return wind * 2 + ground * 1.5 + (p.snag ? 0.5 : 0);
}

/** Walks one tile at a time at the player's own pace, so the run replays and snow costs what it should. */
function expertWalker(g: Game, iceOk: () => boolean) {
  // #101: the overflow patches show as darker, sunken snow: walk round them (unless one is where you're going).
  // Breadth-first over walkable tiles (8 directions) in a box of radius R; typed arrays, reused between walks.
  let prev = new Int32Array(0), seen = new Uint32Array(0), queue = new Int32Array(0), stamp = 0;
  const path = (fx: number, fy: number, tx: number, ty: number, R: number): [number, number][] | null => {
    if (fx === tx && fy === ty) return [];
    if (Math.abs(tx - fx) > R || Math.abs(ty - fy) > R) return null;
    if (deepSnow(g)) return overDeep(fx, fy, tx, ty, R);
    const W = 2 * R + 1, N = W * W;
    if (seen.length < N) { prev = new Int32Array(N); seen = new Uint32Array(N); queue = new Int32Array(N); stamp = 0; }
    stamp++;
    const ice = iceOk();
    const start = R * W + R, goal = (ty - fy + R) * W + (tx - fx + R);
    seen[start] = stamp; prev[start] = -1; queue[0] = start;
    for (let h = 0, n = 1; h < n; h++) {
      const c = queue[h], cx = c % W, cy = (c - cx) / W;
      for (const [dx, dy] of RING1) {
        const lx = cx + dx, ly = cy + dy;
        if (lx < 0 || ly < 0 || lx >= W || ly >= W) continue;
        const k = ly * W + lx;
        if (seen[k] === stamp) continue;
        const nx = lx + fx - R, ny = ly + fy - R;
        if (!g.canWalk(nx, ny) || (!ice && isLake(g.tileAt(nx, ny)))) continue; // never onto ice you haven't tested
        if (k !== goal && slushAt(g, nx, ny)) continue;
        seen[k] = stamp; prev[k] = c;
        if (k === goal) {
          const out: [number, number][] = [];
          for (let p = k; p !== start; p = prev[p]) out.push([p % W + fx - R, Math.floor(p / W) + fy - R]);
          return out.reverse();
        }
        queue[n++] = k;
      }
    }
    return null;
  };
  // Once the snow lies deep, by the packed paths, the moose trails and the ice, as far as they're worth it (as a tap does).
  const overDeep = (fx: number, fy: number, tx: number, ty: number, R: number): [number, number][] | null => {
    const W = 2 * R + 1, cost = new Int32Array(W * W).fill(1e9), from = new Int32Array(W * W).fill(-1), rings: number[][] = [[R * W + R]], goal = (ty - fy + R) * W + (tx - fx + R), ice = iceOk();
    cost[R * W + R] = 0;
    for (let c = 0; c < rings.length; c++) for (const k of rings[c] ?? []) {
      if (cost[k] !== c) continue;
      if (k === goal) { const out: [number, number][] = []; for (let p = k; from[p] >= 0; p = from[p]) out.push([p % W + fx - R, Math.floor(p / W) + fy - R]); return out.reverse(); }
      const cx = k % W, cy = (k - cx) / W;
      for (const [dx, dy] of RING1) {
        const lx = cx + dx, ly = cy + dy, n = ly * W + lx, nx = lx + fx - R, ny = ly + fy - R;
        if (lx < 0 || ly < 0 || lx >= W || ly >= W || !g.canWalk(nx, ny) || (!ice && isLake(g.tileAt(nx, ny))) || (n !== goal && slushAt(g, nx, ny))) continue;
        const to = c + (dx && dy ? 14 : 10) + (deepAt(g, nx, ny) ? 8 : 0);
        if (to < cost[n]) { cost[n] = to; from[n] = k; (rings[to] ??= []).push(n); }
      }
    }
    return null;
  };
  let acc = 0;
  return (x: number, y: number, R = 40) => {
    const steps = path(g.tx, g.ty, Math.floor(x), Math.floor(y), R);
    if (!steps) return false;
    for (const [sx, sy] of steps) {
      if (g.s.exit) return false;
      const d = Math.hypot(sx + 0.5 - g.s.x, sy + 0.5 - g.s.y);
      acc += (d / g.walkSpeed()) * GAME_MIN_PER_SEC; // at the pace of the ground you're leaving
      g.s.x = sx + 0.5; g.s.y = sy + 0.5;
      g.enterTile(sx, sy);
      if (acc >= 1) { const n = Math.floor(acc); acc -= n; g.realTick(n, true); }
    }
    if (g.s.exit) return false;
    g.s.x = x; g.s.y = y;
    return true;
  };
}

export interface ExpertResult {
  game: Game; strategy: Strategy; days: number; exit: string; lost: number; fish: number; game_: number;
  cabinDay: number | null; shelters: string;
}

/**
 * `site`: 'best' scouts for a good camp (the default); 'worst' camps on the most open, soakedest spot in reach (#113 checks).
 * `twist`: plays it as a run in a #117 challenge with that twist (code 't-' + seed).
 * `habit`: how they spend deep winter (owner, Dec 25: nothing it brings may pay for staying in). 'stays' goes no further than
 * the wood, the hole and the snares by camp; 'goes' takes what it offers: work and hunts by moonlight, and far hunts on the day
 * a cold spell breaks and while the crust carries; and, since step 2, the moose yard, a trapline on the hares' runways and a
 * toboggan (far-country.ts). Neither knows more than a player: the sky, the snow and the log say it all.
 * (Hunting on in the bitter cold as well was tried: it costs a hunter about four days.)
 */
export type Habit = 'stays' | 'goes';
export function playExpert(seed: string, slot: number, kit: string[], maxDays = 120, strategy: Strategy = 'fisher', site: 'best' | 'worst' = 'best', twist?: Twist, habit?: Habit): ExpertResult {
  const st0 = newGame(seed, slot, kit, 'You', undefined, twist);
  if (twist) st0.challenge = 't-' + seed;
  const g = new Game(st0);
  coatWise(g);
  const v = g.s.survivor;
  const stays = () => habit === 'stays' && g.season >= 36, goes = () => habit === 'goes' && g.season >= 36;
  /** A day to go far: the animals are moving, or the snow carries you. */
  const farDay = () => goes() && (g.climate.mark === 'breaks' || g.crust());
  const axe = g.has('axe') || g.has('saw');
  const iceBlade = g.has('axe') || g.has('hatchet');
  let iceSafe = false, frozenSeen = -1, iceTested = -1;
  const goTo = expertWalker(g, () => iceSafe);
  const drop = { x: g.s.x, y: g.s.y };
  const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

  // --- Choosing camp (looking at the map only; nothing is recorded). ---
  const nearDrop = g.world.objects.filter((o) => Math.abs(o.x - drop.x) < 90 && Math.abs(o.y - drop.y) < 90);
  const trees = nearDrop.filter((o) => (o.type === 'spruce' || o.type === 'birch') && dist(o.x, o.y, drop.x, drop.y) < 27);
  const rocks = nearDrop.filter((o) => o.type === 'rocks');
  const spotCost = (x: number, y: number) => studyCost(siteProfile(g, x, y));
  const spotsAround = (hx: number, hy: number) => RING1.map(([dx, dy]) => [hx + dx, hy + dy]).filter(([x, y]) => g.inBounds(x, y) && isLand(g.tileAt(x, y)));
  let home = { x: drop.x, y: drop.y }, best = Infinity;
  {
    const dx0 = Math.floor(drop.x), dy0 = Math.floor(drop.y);
    for (let y = dy0 - 15; y <= dy0 + 15; y++) for (let x = dx0 - 15; x <= dx0 + 15; x++) {
      if (!g.inBounds(x, y) || !isLand(g.tileAt(x, y))) continue;
      const far = dist(x, y, dx0, dy0);
      if (far > 15) continue;
      let lake = false, deep = false;
      for (const [dx, dy] of RING1) { const t = g.tileAt(x + dx, y + dy); if (isLake(t)) lake = true; if (t === Tile.Deep) deep = true; }
      if (!lake) continue;
      const spots = spotsAround(x, y);
      if (spots.length < 2) continue;
      const cabin = Math.min(...spots.map(([sx, sy]) => spotCost(sx, sy)));
      const wood = trees.filter((o) => dist(o.x, o.y, x, y) < 10).length;
      const stone = Math.min(60, ...rocks.map((o) => dist(o.x, o.y, x, y)));
      const score = site === 'worst' ? -Math.max(...spots.map(([sx, sy]) => spotCost(sx, sy)))
        : cabin + Math.max(0, 30 - wood) / 10 + stone / 20 + far / 12 + (deep ? -0.4 : 0);
      if (score < best) { best = score; home = { x: x + 0.5, y: y + 0.5 }; }
    }
  }
  const hx = Math.floor(home.x), hy = Math.floor(home.y);
  // The cabin goes on the best-studied spot beside the fire; the lean-to on another, not right next to it.
  const ranked = spotsAround(hx, hy).sort((a, b) => (spotCost(a[0], a[1]) - spotCost(b[0], b[1])) * (site === 'worst' ? -1 : 1));
  const cabinSpot = ranked[0];
  const leantoSpots = ranked.slice(1).filter(([x, y]) => dist(x, y, cabinSpot[0], cabinSpot[1]) > 1.01);

  const goHome = () => goTo(home.x, home.y, FAR);
  if (!goHome()) home = { x: drop.x, y: drop.y };
  // Study the cabin spot in person (the same words the score used).
  if (goTo(cabinSpot[0] + 0.5, cabinSpot[1] + 0.5)) g.craftOptions().find((a) => a.id === 'study' && !a.disabled)?.run();
  goHome();

  // --- Little helpers. ---
  const find = (id: string): Action | undefined => g.actionsHere().find((a) => a.id === id && !a.disabled);
  const craft = (id: string) => { const a = g.craftOptions().find((x) => x.id === id && !x.disabled); if (a) a.run(); return !!a; };
  /** Harsh weather: a blizzard, or bitter cold. Long jobs wait, and wood comes from close in. */
  const harsh = () => g.climate.weather === 'blizzard' || g.air < -15;
  const tooLong = (a: Action) => a.minutes > (harsh() ? 150 : g.hour >= 15 ? 240 : Infinity);
  const built = (type: string) => g.s.structures.find((st) => st.type === type && st.built);
  /** Not the snow shelter or the fire out by the moose yard (far-country.ts). */
  const atHome = (s: Structure) => dist(s.x, s.y, home.x, home.y) < 20;
  const fire = () => g.s.structures.find((s) => s.type === 'campfire' && Math.floor(s.x) === hx && Math.floor(s.y) === hy) ?? g.s.structures.find((s) => s.type === 'campfire' && atHome(s));
  /** All they have of it, at hand or on the pile at camp (#293). */
  const have = (k: string) => owned(g, k), logs = () => have('log') + have('green_birch') + have('green_spruce');
  const stock = () => FOODS.reduce((a, k) => a + have(k), 0);
  const fresh = () => ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + g.count(k), 0);
  // An empty stomach doesn't stop work (the body burns weight); cold, thirst, exhaustion and the night do.
  const okToWork = () => !g.s.exit && v.core >= 96.5 && v.hydration >= 35 && v.fatigue < 85 && g.hour >= 7 && (g.hour < 19 || (goes() && g.hour < 21 && brightMoon(g)));

  const unreachable = new Set<WorldObject>();
  // Everything within 95 tiles of camp, by kind, nearest first (the map doesn't move).
  const byType = new Map<string, { o: WorldObject; d: number }[]>();
  for (const o of g.world.objects) {
    const d = dist(o.x + 0.5, o.y + 0.5, home.x, home.y);
    if (d >= 95) continue;
    let l = byType.get(o.type);
    if (!l) byType.set(o.type, l = []);
    l.push({ o, d });
  }
  for (const l of byType.values()) l.sort((a, b) => a.d - b.d);
  /** The nearest few of these, from home, still standing. */
  const near = (types: string[], max: number, n = 8) => {
    const out: { o: WorldObject; d: number }[] = [];
    for (const t of types) {
      let k = 0;
      for (const e of byType.get(t) ?? []) {
        if (e.d >= max || k >= n) break;
        if (unreachable.has(e.o) || g.amountOf(e.o) <= 0) continue;
        out.push(e); k++;
      }
    }
    return out.sort((a, b) => a.d - b.d).slice(0, n).map((e) => e.o);
  };
  /** Walk to any free side of the nearest of these and take from it once. Stays out there (the next job decides where to go). */
  const harvestOnce = (types: string[], id: string, max = 45): boolean => {
    const R = Math.ceil(max) + 6;
    for (const o of near(types, max)) {
      if (dist(o.x + 0.5, o.y + 0.5, g.s.x, g.s.y) > 1.5) {
        const sides = RING1.map(([dx, dy]) => [o.x + dx, o.y + dy])
          .filter(([x, y]) => g.canWalk(x, y) && (!isLake(g.tileAt(x, y)) || iceSafe))
          .sort((a, b) => dist(a[0], a[1], g.s.x, g.s.y) - dist(b[0], b[1], g.s.x, g.s.y));
        if (!sides.some(([x, y]) => goTo(x + 0.5, y + 0.5, R))) { unreachable.add(o); continue; }
      }
      const a = find(id);
      if (!a || tooLong(a)) return false;
      a.run();
      return true;
    }
    return false;
  };
  /** Gather until done() or the body or the day says stop, then go home. */
  const gather = (types: string[], id: string, done: () => boolean, max = 45, n = 30) => {
    let any = false;
    for (let k = 0; k < n && !done() && okToWork(); k++) { if (!harvestOnce(types, id, max)) break; any = true; }
    goHome();
    return any;
  };

  const build = (type: string, spots: number[][]) => {
    for (const [x, y] of spots) {
      if (g.s.structures.some((st) => st.x === x && st.y === y && st.type !== 'campfire')) continue;
      if (!goTo(x + 0.5, y + 0.5)) continue;
      const a = g.buildOptions().find((b) => b.id === 'build-' + type);
      if (a && !a.disabled) { a.run(); goHome(); return true; }
    }
    goHome();
    return false;
  };
  const ringSpots = (ring: number[][]) => ring.map(([dx, dy]) => [hx + dx, hy + dy]).filter(([x, y]) => g.inBounds(x, y) && isLand(g.tileAt(x, y)));
  const workOn = (st: Structure) => {
    goTo(st.x + 0.5, st.y + 0.5);
    const a = g.structureActions(st).find((x) => x.id === 'work' && !x.disabled);
    a?.run();
    goHome();
    return !!a;
  };
  const atStructure = (st: Structure, id: string) => {
    goTo(st.x + 0.5, st.y + 0.5);
    const a = g.structureActions(st).find((x) => x.id === id && !x.disabled);
    a?.run();
    return !!a;
  };
  /** Cordage from paracord, then birch bark. */
  const cordage = (n: number) => {
    for (let k = 0; k < 10 && g.count('cordage') < n && craft('paracord'); k++);
    for (let k = 0; k < 12 && g.count('cordage') < n && !g.s.exit; k++) {
      if (g.count('bark') < 3) { if (!gather(['birch'], 'bark', () => have('bark') >= 3, 45, 3)) return false; continue; }
      if (!craft('cordage')) return false;
    }
    return g.count('cordage') >= n;
  };
  const gatherMoss = (want: number) => {
    let any = false;
    for (let r = 1; r <= 14 && have('moss') < want; r++) {
      for (let y = hy - r; y <= hy + r && have('moss') < want; y++) for (let x = hx - r; x <= hx + r && have('moss') < want; x++) {
        if (Math.max(Math.abs(x - hx), Math.abs(y - hy)) !== r) continue;
        const t = g.tileAt(x, y);
        if (t !== Tile.Forest && t !== Tile.Bog) continue;
        if (!okToWork() || !goTo(x + 0.5, y + 0.5)) continue;
        for (let k = 0; k < 4 && have('moss') < want && okToWork(); k++) { const a = find('moss'); if (!a || tooLong(a)) break; a.run(); any = true; }
      }
    }
    goHome();
    return any;
  };
  // Fresh food first, but never a lean day (#40: the game warns you): some fat with the meat when the day's share is low.
  const FATTY = ['fat', 'tallow', 'trailmix', 'bars', 'pemmican', 'bannock', 'berries', 'roots'];
  // Raw scraps are bait for snares and tip-ups, so cook only when there's nothing ready to eat.
  const ready = () => [...FRESH, ...KEEPS].some((r) => g.count(r) > 0);
  const eatMeal = () => {
    if (!ready() || g.count('fish_raw') + g.count('meat_raw') > 600) find('cook')?.run();
    for (let n = 0; n < 8 && v.stomach < 3300 && !g.s.exit; n++) {
      const d = g.s.dayFlags;
      const lean = (d.fatKcal ?? 0) < 0.12 * (d.kcalEaten + 800);
      // #56: sick of one kind of food (the game says so), a meal of something else first.
      const sick = g.s.boredOf;
      const change = sick ? [...FRESH, ...KEEPS, 'tallow'].find((r) => g.count(r) >= 300 && COUNTRY.family(r) !== sick) : undefined;
      const k = change ?? (lean ? FATTY.find((r) => g.count(r) > 0) : undefined) ?? [...FRESH, ...KEEPS].find((r) => g.count(r) > 0);
      if (!k) { if (g.count('fish_raw') + g.count('meat_raw') >= 100 && find('cook')) { find('cook')!.run(); continue; } break; }
      if (frozen(g, k) && !byFire(g)) { (find('tucked') ?? find('tuck'))?.run(); const soft = FATTY.find((r) => g.count(r) > 0 && !frozen(g, r)); if (soft) g.eat(soft); else if (v.stomach < 300 && n < 2) g.eat(k); else break; continue; } // #294
      g.eat(k);
    }
  };
  const drinkUp = () => {
    for (let n = 0; n < 6 && v.hydration < 82 && !g.s.exit; n++) {
      if (g.count('water') > 0) { g.drink(); continue; }
      const b = find('boil') ?? find('drink-raw');
      if (!b) break;
      b.run();
    }
  };
  const comforts = () => {
    let any = false;
    // #89/#90: a word with the figure before bed. Whittling costs an hour: only when spirits are low, or shut in by a blizzard.
    const late = g.hour >= 20.5 || g.hour < 7; // after the last cast of the day
    const whittle = (late && v.morale < 70) || g.climate.weather === 'blizzard';
    for (const id of ['harmonica', 'cards', 'write', ...(late ? ['talk'] : []), ...(whittle ? ['carve'] : [])]) { const a = find(id); if (a && (id !== 'carve' || g.count('stick') >= 4)) { a.run(); any = true; } }
    return any;
  };
  /** Hot leather, or the chimney roaring (#292, #298): seen to at once. */
  const mind = () => { for (const id of ['choke', 'damp', 'back']) find(id)?.run(); };
  /** Time by the fire, with half an eye on it. */
  const wait = (mins: number) => { for (let n = mins; n > 0 && !g.s.exit; n -= 20) { mind(); g.realTick(Math.min(20, n), false); } };
  /** Keep this many minutes in the fire: logs, then three banked at once, then sticks. */
  const feed = (want: number) => {
    const f = fire();
    if (!f || !f.built) return;
    // Dry wood burns hot and clean, then birch, and green spruce last (#291); but a few dry logs are kept by for a dead fire.
    for (let n = 0; n < 12 && f.fuel < want && !g.s.exit; n++) {
      const dry = g.count('log'), young = g.s.minute - (f.lit ?? 0) < GREEN_BED;
      // Only green wood, and a fire too young or too low for it: a few sticks, and sit by till there are coals under them.
      if (f.fuel > 0 && dry < 1 && g.count('green_birch') + g.count('green_spruce') > 0 && (young || f.fuel < GREEN_FUEL)) {
        const st = f.fuel >= GREEN_FUEL + GREEN_BED + 2 ? undefined : find('fuel-stick');
        if (st) st.run(); else if (f.fuel >= GREEN_FUEL + 2) wait(GREEN_BED); else break;
        continue;
      }
      const a = (want - f.fuel >= 400 ? (dry >= 7 ? find('bank') : undefined) ?? find('bank-green') ?? find('bank') : undefined)
        ?? (dry > 4 ? find('fuel-log') : undefined) ?? find('fuel-gbirch') ?? find('fuel-gspruce') ?? find('fuel-log') ?? find('fuel-stick');
      if (!a) break;
      a.run();

    }
  };

  /** Firewood: dead snags are dry as they stand, birch is the better of the green. */
  const firewood = (want: number, max = 45, n = 6) => {
    let any = false;
    for (let k = 0; k < n && logs() < want && okToWork(); k++) { if (!harvestOnce(['snag'], 'snag', Math.min(max, 18)) && !harvestOnce(['birch'], 'fell', Math.min(max, 14)) && !harvestOnce(['spruce', 'birch'], 'fell', max)) break; any = true; }
    goHome();
    return any;
  };
  /** After a hunt, where it ended: open up what's down (#295), and look for the arrow that missed (#290). */
  const afterHunt = () => {
    if (g.s.exit) return;
    if (g.s.carcass?.whole) { find('dress')?.run(); return; }
    for (let n = 0; n < 2 && okToWork() && g.s.gear.arrows + g.s.gear.rough < 7; n++) { const a = find('seek'); if (!a) break; a.run(); }
  };
  /** Hides, arrows and mending: a skilled player finds the hour for them (#290, #292, #296). True if it took any time. */
  const handwork = (): boolean => {
    if (craft('skin-small') || craft('cure')) return true;
    if (g.count('hide_raw') + g.count('pelt_raw') > 0) { if (g.count('stick') >= 4 && cordage(1) && craft('flesh')) return true; }
    if (g.s.gear.shoebroke && g.count('snowshoes') > 0 && cordage(1) && craft('relace')) return true;
    if (g.s.gear.sledbroke && g.count('toboggan') > 0 && cordage(1) && craft('relash')) return true;
    if (g.has('bow') && g.s.gear.arrows + g.s.gear.rough <= 5 && g.count('feather') >= 4 && g.count('stick') >= 2 && g.count('pitch') >= 1 && craft('fletch')) return true;
    const skins = g.count('hide') + g.count('pelt');
    if ((skins ? GARMENTS.some((k) => raggedness(g, k) > 0.3) : GARMENTS.some((k) => raggedness(g, k) > 0.65)) && g.count('pitch') >= 1 && cordage(1) && craft('mendwear')) return true;
    if (skins >= 5 && g.count('robe') < 1 && cordage(2) && craft('robe')) return true;
    return craft('bowdrill');
  };
  /** Pitch in the pouch for arrows and seams. */
  const wantsPitch = () => g.count('pitch') < 1 && (GARMENTS.some((k) => raggedness(g, k) > 0.3) || (g.has('bow') && g.count('feather') >= 4 && g.s.gear.arrows + g.s.gear.rough <= 5));

  const far = farCountry(g, { afterHunt, home, goTo, goHome, find, feed, drinkUp, eatMeal, cordage, gather, okToWork, stock, iceSafe: () => iceSafe, cabined: () => !!built('cabin') || !!built('aframe') || !!built('quinzhee') });
  /**
   * Deep winter, step 3: when the log has said the walls are closing in, a walk on the next fair day, out of sight of
   * camp and round through country not walked before, by way of any fresh tracks; and with no new country left, an hour out there.
   */
  let bearing = 0, ring = 19, told = 0;
  const walkOut = (): boolean => {
    for (let i = g.s.log.length - 1; i >= 0 && g.s.log[i].minute >= g.s.minute - 1440; i--) if (g.s.log[i].tone === 'warn' && /hardly been out of sight|out of sight of this place|arguing out loud|been pacing|staring at one log|snap at a twig|out of this camp|listening for a voice/.test(g.s.log[i].text)) told = g.day;
    if (!told || g.hour < 9 || g.hour > 14 || !okToWork() || v.core < 97.5 || g.air < -20 || ['blizzard', 'snow'].includes(g.climate.weather)) return false;
    const from = g.s.minute, spirits = () => g.s.log.some((e) => e.minute >= from && e.tone === 'good' && /never (stood|walked|crossed|been|seen)|no camp|sight of camp|Camp (can wait|is out of sight)|thought of camp/.test(e.text));
    feed(400);
    for (let n = 0; n < 9 && !spirits() && okToWork() && v.core >= 96.8; n++) {
      const x = Math.floor(home.x + Math.cos(bearing) * ring), y = Math.floor(home.y + Math.sin(bearing) * ring);
      bearing += 0.4;
      if (bearing > 2 * Math.PI) { bearing = 0; ring += 8; }
      const spot = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => g.inBounds(a, b) && g.canWalk(a, b) && (isLand(g.tileAt(a, b)) || iceSafe));
      if (spot && goTo(spot[0] + 0.5, spot[1] + 0.5, FAR)) { const a = g.has('bow') && g.huntOdds('bow').tracks ? find('hunt') : undefined; if (a) { HUNTER.take(g, a); afterHunt(); } if (g.s.carcass) break; }
    }
    for (let n = 0; n < 8 && !spirits() && v.core >= 96.8 && dist(g.s.x, g.s.y, home.x, home.y) > 15; n++) g.realTick(10, false);
    if (spirits()) told = 0;
    goHome();
    return g.s.minute > from;
  };
  const noRoom = new Set<string>();
  const tried = new Map<string, number>();
  const once = (what: string) => { if (tried.get(what) === g.day) return false; tried.set(what, g.day); return true; };
  let cabinDay: number | null = null;
  let lastMinute = -1;
  let lastLogDay = 0;
  while (!g.s.exit && g.day <= maxDays) {
    if (g.s.minute === lastMinute) g.realTick(30, false);
    lastMinute = g.s.minute;
    const proc = (globalThis as { process?: { env: Record<string, string | undefined>; stdout: { write(s: string): void } } }).process;
    if (proc?.env.BOTLOG && g.day !== lastLogDay) {
      lastLogDay = g.day;
      proc.stdout.write(`\nd${g.day} ${g.climate.weather} ${Math.round(g.air)}F morale ${v.morale.toFixed(0)} core ${v.core.toFixed(1)} stomach ${Math.round(v.stomach)} stock ${stock()} hyd ${v.hydration.toFixed(0)} fat ${v.fatigue.toFixed(0)} wt ${(v.startWeight - v.weight).toFixed(1)} logs ${g.count('log')} [${g.s.structures.filter((s) => s.built).map((s) => s.type).join(',')}]\n`);
    }
    const h = g.hour;
    if (!cabinDay && built('cabin')) cabinDay = g.day;
    const ph = find('photo');
    if (ph) { ph.run(); continue; }
    mind();

    // Fire first: without it nothing else works.
    const f = fire();
    if (!f) {
      gather(['deadfall'], 'deadfall', () => have('stick') >= 8, 45, 6);
      if (g.count('bark') < 1) gather(['birch'], 'bark', () => have('bark') >= 1, 45, 2);
      goHome();
      const a = g.buildOptions().find((b) => b.id === 'build-campfire' && !b.disabled);
      if (a) a.run(); else g.realTick(30, false);
      continue;
    }
    goHome();
    if (!f.built) { workOn(f); continue; }
    if (f.fuel <= 0) {
      // Out: a log on the coals, or sticks and bark to relight, fetched even in the dark.
      const lg = (f.coals ?? 0) > 0 ? find('fuel-log') : undefined; // only dry wood takes from coals
      if (lg) { lg.run(); continue; }
      for (let k = 0; k < 4 && g.count('stick') < 3 && harvestOnce(['deadfall'], 'deadfall'); k++);
      for (let k = 0; k < 2 && g.count('bark') < 1 && !(f.coals ?? 0) && harvestOnce(['birch'], 'bark'); k++);
      goHome();
      const a = find('relight');
      if (a) { a.run(); continue; }
    }
    // The body.
    if (v.hydration < 40) { drinkUp(); if (v.hydration >= 40) continue; }
    if (g.canTreat()) { g.treat(); continue; }
    if (v.cut >= 0 && g.count('firstaid') < 1) {
      if (g.count('water') < 1) find('boil')?.run();
      const w = g.craftOptions().find((a) => a.id === 'wash' && !a.disabled);
      if (w) { w.run(); continue; }
      if (!remedyWait(g, 'pitch')) {
        if (g.count('pitch') < 1) gather(['spruce'], 'pitch', () => have('pitch') >= 1, 45, 2);
        const p = g.craftOptions().find((a) => a.id === 'pitch-dress' && !a.disabled);
        if (p) { p.run(); continue; }
      }
    }
    const chilly = g.day >= 30 || g.lakeFrozen() ? 97.3 : 96; // warm enough to go out on the ice
    if (v.core < chilly && f.fuel > 0) { feed(180); wait(30); continue; }
    if (v.stomach < 1800 && stock() > 0) { eatMeal(); if (v.stomach >= 1800) continue; }
    if (v.hydration < 75) drinkUp();

    // Rebuild a wrecked or burnt shelter at once (a torn lean-to even in the dark: it's quick).
    const broken = g.s.structures.find((st) => !st.built && SHELTERS.includes(st.type) && st.progress > 0 && (st.type !== 'cabin' || cabinDay !== null) && !(st.type === 'leanto' && g.s.gear.tarp <= 0));
    if (broken && !g.shelterHere() && (okToWork() || broken.type === 'leanto' || broken.type === 'cabin') && workOn(broken)) continue;
    // Night: comforts, a banked fire, and sleep (9 PM to 7 AM).
    if (h >= 21 || h < 7) {
      comforts();
      if (v.stomach < 2600 && stock() > 0) eatMeal();
      if (f.fuel < 420) feed(f.fuel + 480);
      // No roof tonight: sit up by the fire and keep it high rather than sleep cold.
      if (!g.shelterHere() && g.air < 20) { feed(300); wait(60); continue; }
      g.sleepAction().run();
      continue;
    }
    if (broken && okToWork() && workOn(broken)) continue;

    // A blizzard: stay in by the fire. Short jobs at home only; fell close in only when nearly out of logs.
    if (g.climate.weather === 'blizzard') {
      feed(300);
      if (logs() < 4 && g.count('stick') < 6) { if (firewood(8, 20, 2)) continue; }
      const snowed = g.s.structures.find((st) => st.built && (st.type === 'cabin' || st.type === 'aframe') && (st.wear ?? 0) >= 25);
      if (snowed && g.count('moss') >= 3 && atStructure(snowed, 'upkeep')) { goHome(); continue; }
      const qv = g.s.structures.find((s) => atHome(s) && s.type === 'quinzhee' && s.built && !s.vented);
      if (qv && g.count('stick') >= 1 && atStructure(qv, 'vent')) { goHome(); continue; } // #13: a minute's job, storm or not
      if (g.s.gear.edge < 60 && craft('sharpen')) continue;
      if (handwork()) continue;
      if (comforts()) continue;
      if (h >= 8 && h < 18 && cordage(Math.min(6, g.count('cordage') + 1))) continue;
      // Not the "wait out the storm" action: being shut in like that wears on you. Just an hour by the fire.
      feed(240);
      wait(60);
      continue;
    }
    // A kill out in the woods: pack it all out before the scavengers get it, into the evening if need be.
    const cc = g.s.carcass;
    if (cc && v.core >= 96 && v.fatigue < 90 && h >= 7 && h < 20) {
      if (goTo(cc.x + 0.5, cc.y + 0.5, FAR)) {
        if (cc.whole) find('dress')?.run();
        else {
          if (cc.hide && g.air > -10 && h < 16) find('skin')?.run();
          if (cc.kcal > 9000) find('drag')?.run();
          find('haul')?.run();
        }
      }
      goHome();
      continue;
    }
    // Ice: test it from the bank once a day once the lake has frozen; after the testing days, a week frozen is solid.
    if (g.lakeFrozen()) {
      if (frozenSeen < 0) frozenSeen = g.day;
      if (!iceSafe && iceTested !== g.day) {
        iceTested = g.day;
        const t = find('icetest');
        if (t) {
          const before = g.s.log.length;
          t.run();
          if (g.s.log.slice(before).some((e) => e.text.includes('Solid'))) iceSafe = true;
          continue;
        }
        if (g.day - frozenSeen >= 7) iceSafe = true;
      }
    }
    if (goes() && far.yard()) continue;
    if (habit !== 'stays' && walkOut()) continue;
    // Smoke or salt surplus fresh food so it keeps and doesn't draw the bear.
    if (fresh() >= 3000 || (h >= 17 && fresh() >= 1000)) {
      const a = (built('rack') ? find('smoke') : undefined) ?? find('salt') ?? find('salt-fish');
      if (a) { a.run(); continue; }
    }
    // #53: fat rendered down keeps and doesn't draw the bear; jerky and tallow pounded into pemmican.
    if (g.count('fat') >= 500 && (h >= 16 || g.count('fat') >= 1500)) { const a = find('render'); if (a) { a.run(); continue; } }
    if (g.count('meat_dried') >= 1000 && g.count('tallow') >= 1000 && craft('pound')) continue;
    if (g.s.gear.edge < 60 && craft('sharpen')) continue;
    if (handwork()) continue;
    if (wantsPitch() && okToWork() && once('pitch') && gather(['spruce'], 'pitch', () => have('pitch') >= 2, 45, 2)) continue;
    // Vitamin C.
    const vitTea = g.has('pot') ? 'tea-c' : 'chew';
    if ((v.vitC ?? 100) < 80 && h >= 8 && h < 17 && !remedyWait(g, vitTea)) {
      if (vitTea === 'chew') { gather(['spruce'], 'chew', () => false, 45, 1); continue; }
      if (g.count('bough') < 2) gather(['spruce'], 'boughs', () => have('bough') >= 2, 45, 1);
      if (g.count('water') < 1) find('boil')?.run();
      const t = find('tea-c');
      if (t) { t.run(); continue; }
    }
    if (g.has('line') && g.s.gear.hooks + (g.s.gear.bonehooks ?? 0) < 3 && g.count('bone') >= 1 && craft('bonehook')) continue;

    // Shelter: a tarp lean-to on day 1. With an axe or saw, straight on to the cabin; without, an A-frame.
    const shelters = g.s.structures.filter((s) => SHELTERS.includes(s.type));
    if (g.has('tarp') && g.s.gear.tarp > 0 && !shelters.some((s) => s.type === 'leanto') && !g.s.structures.some((s) => s.tarped) && !built('cabin') && !noRoom.has('leanto')) {
      if (g.count('stick') < 6) { gather(['deadfall'], 'deadfall', () => have('stick') >= 6, 45, 3); continue; }
      if (build('leanto', [...leantoSpots, ...ringSpots(RING2)])) continue;
      noRoom.add('leanto');
    }
    // The tarp burned or blew to rags, and the cabin is days off yet: a debris hut to sleep in meanwhile.
    if (!shelters.some((s) => s.built || s.type === 'debris') && g.s.gear.tarp <= 0 && !noRoom.has('debris') && okToWork()) {
      const need = recipe('debris').cost;
      if (g.count('stick') < (need.stick ?? 0)) { if (gather(['deadfall'], 'deadfall', () => have('stick') >= (need.stick ?? 0), 45, 6)) continue; }
      else if (g.count('bough') < (need.bough ?? 0)) { if (gather(['spruce'], 'boughs', () => have('bough') >= (need.bough ?? 0))) continue; }
      else if (g.count('moss') < (need.moss ?? 0)) { if (gatherMoss(need.moss ?? 0)) continue; }
      else if (build('debris', [...leantoSpots, ...ringSpots(RING2)])) continue;
      noRoom.add('debris');
    }
    // The gill net goes in on day 1 from the shore at home.
    // A net the waves took is knotted again from 6 cordage while the lake is open.
    if (g.has('net') && !g.s.structures.some((st) => st.type === 'gillnet') && !g.lakeFrozen() && (g.s.gear.nets > 0 || (g.season < 20 && okToWork() && cordage(6)))) {
      const a = g.buildOptions().find((b) => b.id === 'build-gillnet' && !b.disabled);
      if (a) { a.run(); continue; }
    }
    // A dead snag over a shelter comes down first.
    if (axe || g.has('hatchet')) {
      const sn = shelters.filter((st) => st.built).map((st) => siteProfile(g, st.x, st.y).snag).find((o) => o && !unreachable.has(o));
      if (sn && okToWork()) {
        const side = RING1.map(([dx, dy]) => [sn.x + dx, sn.y + dy]).find(([x, y]) => g.canWalk(x, y) && !isLake(g.tileAt(x, y)) && goTo(x + 0.5, y + 0.5));
        const a = side ? find('snag') : undefined;
        if (a) { a.run(); goHome(); continue; }
        unreachable.add(sn); goHome();
      }
    }
    // The draw has gone lazy: sweep the chimney before it gets worse (#298).
    const sooty = g.s.structures.find((st) => st.built && atHome(st) && (st.sooty ?? 0) >= 1 && (st.tar ?? 0) >= 15);
    if (sooty && h < 18) {
      if (g.count('bough') < 2 && okToWork()) gather(['spruce'], 'boughs', () => have('bough') >= 2, 45, 1);
      if (atStructure(sooty, 'sweep')) { goHome(); continue; }
      goHome();
    }
    // Keep the snow off and the chinking tight.
    const worn = g.s.structures.find((st) => st.built && (st.type === 'cabin' || st.type === 'aframe') && (st.wear ?? 0) >= 25);
    if (worn && h < 18) {
      if (g.count('moss') < 3) { if (gatherMoss(6)) continue; }
      else if (atStructure(worn, 'upkeep')) { goHome(); continue; }
      goHome();
    }
    const af = built('aframe');
    if (af && !af.lashed && cordage(2) && atStructure(af, 'lash')) { goHome(); continue; }
    if (af && g.has('tarp') && g.s.gear.tarp > 0 && !af.tarped && !built('cabin')) { if (atStructure(af, 'tarproof')) { goHome(); continue; } }

    // The cabin (axe or saw): from day 2, the middle of each good day, materials first.
    const cabin = g.s.structures.find((st) => st.type === 'cabin');
    if (axe && !noRoom.has('cabin') && (!cabin || !cabin.built) && g.day >= 2 && h >= 8 && h < 16 && okToWork()) {
      if (cabin) { if (workOn(cabin)) continue; }
      else if (logs() < 40 + 6) { if (gather(['spruce', 'birch'], 'fell', () => logs() >= 46)) continue; }
      else if (g.count('moss') < 30) { if (gatherMoss(30)) continue; }
      else if (g.count('stone') < 12) { if (gather(['rocks'], 'stones', () => have('stone') >= 12, 90)) continue; }
      else { if (build('cabin', [cabinSpot, ...ranked.slice(1), ...ringSpots(RING2)])) continue; noRoom.add('cabin'); }
    }
    if (!axe && !shelters.some((s) => s.type === 'aframe') && okToWork()) {
      if (logs() < 14) { if (gather(['spruce', 'birch'], 'fell', () => logs() >= 14)) continue; }
      else if (g.count('bough') < 25) { if (gather(['spruce'], 'boughs', () => have('bough') >= 25)) continue; }
      else if (g.count('moss') < 15) { if (gatherMoss(15)) continue; }
      else if (build('aframe', [cabinSpot, ...ranked.slice(1), ...ringSpots(RING2)])) continue;
    }
    // #13: no cabin to be had: once the snow is deep, a quinzhee by the fire for the deep-winter nights, its air hole kept open.
    if (!axe && snowCover(g.season) >= QUINZHEE_SNOW && !g.s.structures.some((s) => atHome(s) && s.type === 'quinzhee') && okToWork() && h < 14 && !noRoom.has('quinzhee')) {
      if (build('quinzhee', [...ringSpots(RING1), ...ringSpots(RING2)])) continue;
      noRoom.add('quinzhee');
    }
    const qz = g.s.structures.find((s) => atHome(s) && s.type === 'quinzhee');
    if (qz && !qz.built && (qz.settleAt === undefined || g.s.minute >= qz.settleAt) && okToWork()) { if (workOn(qz)) continue; }
    if (qz?.built && !qz.vented && g.count('stick') >= 1 && atStructure(qz, 'vent')) { goHome(); continue; }
    const unfinished = g.s.structures.find((s) => !s.built && atHome(s) && s.type !== 'campfire' && s.type !== 'cabin' && s.type !== 'quinzhee');
    if (unfinished && okToWork()) { if (workOn(unfinished)) continue; }

    // Wood: 10 logs at hand, 36 from day 20 for deep winter; in bitter cold a smaller stock, topped up early in the day.
    // Out of wood is worse than a chill: then go and fell some even when not quite warm.
    if (logs() < 4 && f.fuel < 240 && v.core >= 95.5 && h >= 7 && h < 15 && !g.s.exit) {
      for (let k = 0; k < 2 && logs() < 6 && v.core >= 95.5 && g.hour < 16 && (harvestOnce(['snag'], 'snag', 18) || harvestOnce(['birch'], 'fell', 14) || harvestOnce(['spruce', 'birch'], 'fell')); k++);
      goHome();
      if (logs() >= 3) continue;
    }
    const wantLogs = g.season >= 20 ? 36 : 10;
    const [low, fill] = harsh() ? [16, 24] : [wantLogs, wantLogs];
    if (logs() < low && okToWork() && h < 15 && (logs() < 10 || !g.stormy() || harsh())) {
      if (firewood(fill, 45, harsh() ? 3 : 6)) continue;
    }
    // Moss in hand for the chinking, so a storm never finds the cabin neglected.
    if (g.count('moss') < 6 && (cabinDay !== null || built('aframe')) && okToWork() && !harsh() && h < 17) { if (gatherMoss(9)) continue; }
    if (g.count('stick') < 8 && okToWork()) { if (gather(['deadfall'], 'deadfall', () => have('stick') >= 12, 45, 3)) continue; }
    // A smoking rack by the fire and a raised cache.
    if (!g.s.structures.some((st) => st.type === 'rack') && !noRoom.has('rack') && okToWork() && h < 17) {
      if (g.count('stick') < 10) { if (gather(['deadfall'], 'deadfall', () => have('stick') >= 10, 45, 4)) continue; }
      if (cordage(2) && g.count('stick') >= 10 && build('rack', [...ringSpots(RING2), ...ringSpots(RING1)])) continue;
      noRoom.add('rack');
    }
    if (!g.s.structures.some((st) => st.type === 'cache') && !noRoom.has('cache') && okToWork() && h < 16 && (!axe || built('cabin'))) {
      if (logs() < 8 + 10) { if (gather(['spruce', 'birch'], 'fell', () => logs() >= 18)) continue; }
      else if (cordage(3) && build('cache', [...ringSpots(RING2), ...ringSpots(RING1)])) continue;
      noRoom.add('cache');
    }
    if (g.day >= 10 && g.count('snowshoes') < 1 && g.count('stick') >= 6 && cordage(2) && craft('snowshoes')) continue;
    // #81: slit goggles before the snow is deep enough to glare.
    if (snowCover(g.season) >= 0.35 && g.count('goggles') < 1 && g.count('bark') >= 1 && cordage(1) && craft('goggles')) continue;

    // Check the net every 10 hours; chop it free under solid ice.
    const net = built('gillnet');
    if (net && g.netFrozen(net) && iceSafe && iceBlade && okToWork() && once('net-ice')) {
      if (goTo(net.x + 0.5, net.y + 0.5)) (find('icehole') ?? find('rechip'))?.run();
      goHome();
      if (!g.netFrozen(net)) continue;
    }
    if (net && !g.netFrozen(net) && g.s.minute - net.lastCheck >= 600) {
      goTo(net.x + 0.5, net.y + 0.5);
      if (!g.actionsHere().some((a) => a.id === 'check')) goHome();
      const c = find('check');
      if (c) {
        c.run();
        if (g.actionsHere().some((a) => a.id === 'mend') && cordage(1)) find('mend')?.run();
        goHome();
        continue;
      }
    }
    // #24: a wire on the beaver run by the lodge (or under the ice beside it), checked twice a day: the first wire goes there.
    const lodge = COUNTRY.lodgeOf(g);
    if (lodge && !stays() && g.has('snare') && (g.s.beaver?.taken ?? 0) < BEAVER_MAX && okToWork() && h < 16 && (!g.lakeFrozen() || (iceSafe && iceBlade))) {
      const wire = g.s.beaver?.wire;
      const due = wire ? g.s.minute - wire.lastCheck >= 720 : g.s.gear.snarewire > 0 && once('beaver');
      if (due) {
        const frozen = g.lakeFrozen();
        const ok = (x: number, y: number) => g.canWalk(x, y) && (frozen ? isLake(g.tileAt(x, y)) && !slushAt(g, x, y) : isLand(g.tileAt(x, y)));
        const side = RING1.map(([dx, dy]) => [lodge.x + dx, lodge.y + dy]).find(([x, y]) => ok(x, y) && goTo(x + 0.5, y + 0.5));
        let did = false;
        if (side) {
          if (frozen && !g.iceHoleNear()) (find('rechip') ?? find('icehole'))?.run();
          const a = find('bcheck') ?? find('bwire');
          if (a) { a.run(); did = true; }
        }
        goHome();
        if (did) continue;
      }
    }
    // Deep winter, step 2: out to the runways and the moose yard, and evenings on a toboggan.
    if (goes() && far.day()) continue;
    // Snares: six, baited, checked every 10 hours.
    if (g.has('snare') && !far.trapping()) {
      const snares = g.s.structures.filter((st) => st.type === 'snare');
      const lost = snares.find((st) => st.result === 'lost');
      if (lost && okToWork() && atStructure(lost, 'clear')) { goHome(); continue; }
      const live = snares.filter((st) => st.result !== 'lost');
      if (live.length < 6 && g.s.gear.snarewire > 0 && okToWork() && once('snare-' + live.length)) {
        // Spread out: snares within 3 tiles of each other share the same runs.
        let set = false;
        const spread = (x: number, y: number) => live.every((o) => Math.hypot(o.x - x, o.y - y) > 3.2);
        for (let r = 3; r <= 12 && !set; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r], [r, Math.round(r / 2)], [-r, -Math.round(r / 2)], [Math.round(r / 2), -r], [-Math.round(r / 2), r]]) {
          const x = hx + dx, y = hy + dy;
          if (!g.inBounds(x, y) || g.tileAt(x, y) !== Tile.Forest || g.s.structures.some((st) => st.x === x && st.y === y) || !spread(x, y)) continue;
          if (!goTo(x + 0.5, y + 0.5)) continue;
          const a = g.buildOptions().find((b) => b.id === 'build-snare' && !b.disabled);
          if (a) { a.run(); find('bait')?.run(); set = true; break; }
        }
        goHome();
        if (set) continue;
      }
      const due = live.find((st) => st.built && g.s.minute - st.lastCheck >= 720);
      if (due && okToWork()) {
        goTo(due.x + 0.5, due.y + 0.5);
        find('check')?.run();
        find('bait')?.run();
        goHome();
        continue;
      }
    }
    // #41: ravens over a wolf kill: go in the full daylight, cut what you can carry, and come away.
    const wk = g.s.wolfKill;
    if (wk && !stays() && okToWork() && h >= 9 && h < 14 && darkness(g.day, g.hour) <= 0.3 && stock() < 30000 && once('wolfkill')) {
      const side = [[0, 0], ...RING1].map(([dx, dy]) => [wk.x + dx, wk.y + dy]).find(([x, y]) => g.canWalk(x, y) && isLand(g.tileAt(x, y)) && goTo(x + 0.5, y + 0.5));
      let did = false;
      for (let n = 0; n < 2 && side && g.s.wolfKill && !g.s.exit; n++) { const a = find('wolfkill'); if (!a) break; const before = g.count('meat_raw'); a.run(); did = true; if (g.count('meat_raw') === before) break; }
      goHome();
      if (did) continue;
    }
    // #33: in the rut, a birch-bark call for a bull at dawn.
    if (g.has('bow') && g.day <= RUT_LAST_DAY && g.count('mcall') < 1 && okToWork()) {
      if (g.count('bark') < 2) { if (gather(['birch'], 'bark', () => have('bark') >= 2, 45, 2)) continue; }
      else if (craft('mcall')) continue;
    }
    // Hunting with the bow: only in the good light, never in a blizzard or bitter cold, and not with a full larder.
    // The slingshot is a quick hour near camp: in the good light first, otherwise between other jobs (below).
    const bow = g.has('bow'), sling = g.has('slingshot');
    const slingNow = (golden: boolean) => {
      if (!sling || stays() || stock() >= 15000 || g.air < -15 || v.core < 97 || v.fatigue >= 80 || darkness(g.day, g.hour) > 0.5 || golden !== goldenWindow(g.day, g.hour)) return false;
      const p = huntPatches(g, hx, hy, 2)[0];
      if (!p || !goTo(p[0] + 0.5, p[1] + 0.5)) { goHome(); return false; }
      const a = find('sling');
      if (a) { HUNTER.take(g, a); afterHunt(); } goHome();
      return !!a;
    };
    if (!bow && slingNow(true)) continue;
    const light = goldenWindow(g.day, h) || (farDay() && h >= 9 && h < 15) || (goes() && h >= 17 && brightMoon(g));
    if (bow && !stays() && light && g.air >= 0 && stock() < 40000 && v.core >= 97 && v.fatigue < 80) {
      const seen = () => (g.s.tracks && g.s.tracks.day >= g.day - 1 ? g.s.tracks.chunk : null);
      let spot: number[] | null = null;
      const patches = huntPatches(g, hx, hy, 4, farDay() ? 34 : 14), good = () => goldenWindow(g.day, g.hour) || goes();
      if (seen() === null) for (const p of patches.slice(0, farDay() ? 14 : 5)) { if (!good() || !goTo(p[0] + 0.5, p[1] + 0.5) || g.s.exit) continue; if (seen() !== null) break; }
      const c = seen();
      if (c !== null) spot = patches.find((p) => g.chunkOf(p[0], p[1]) === c) ?? null;
      spot ??= patches[0] ?? null;
      if (spot && good() && goTo(spot[0] + 0.5, spot[1] + 0.5)) {
        const a = (g.hour < 12 ? find('call') : undefined) ?? find('hunt');
        if (a) { if (a.id === 'hunt') HUNTER.take(g, a); else a.run(); afterHunt(); goHome(); continue; }
      }
      goHome();
    }
    // Tip-ups on solid ice: up to three on holes by camp, checked when the flag is up or every 5 hours.
    if (iceSafe && iceBlade && g.has('line')) {
      const tips = g.s.structures.filter((st) => st.type === 'tipup');
      const due = tips.find((st) => g.tipupFlag(st) || g.s.minute - st.lastCheck > 300);
      if (due && goTo(due.x + 0.5, due.y + 0.5)) {
        const a = g.structureActions(due).find((x) => x.id === 'tipup' && !x.disabled);
        a?.run(); goHome();
        if (a) continue;
      }
      if (tips.length < 3 && g.s.gear.hooks + (g.s.gear.bonehooks ?? 0) > 0 && g.count('stick') >= 2 && okToWork() && once('tipup')) {
        let placed = false;
        for (const [dx, dy] of [...RING1, ...RING2]) {
          const x = hx + dx, y = hy + dy;
          if (!isLake(g.tileAt(x, y)) || !g.canWalk(x, y) || tips.some((t) => t.x === x && t.y === y) || slushAt(g, x, y)) continue;
          if (!goTo(x + 0.5, y + 0.5)) continue;
          const tb = () => g.buildOptions().find((b) => b.id === 'build-tipup' && !b.disabled);
          if (!tb()) (find('icehole') ?? find('rechip'))?.run();
          const b = tb();
          if (b) { b.run(); placed = true; break; }
        }
        goHome();
        if (placed) continue;
      }
    }
    // Evenings: comforts.
    if (goes() && far.evening()) continue;
    if (h >= 17 && comforts()) continue;
    // Fish whenever nothing else is due, dusk included: from the shore in open water, at a hole on solid ice.
    // (Not with a full larder: blank sessions wear on you.)
    if (v.core >= (g.lakeFrozen() ? 97 : 96.5) && h < 20.5 && v.fatigue < 85 && stock() < 20000) {
      const rod = find('fish');
      const bored = (g.s.dayFlags.reps?.fish ?? 0) >= 4 && stock() >= 2000; // a fifth session in a day wears on you
      if (rod && !tooLong(rod) && !bored) { rod.run(); continue; }
      if (g.lakeFrozen() && iceSafe && iceBlade && once('hole')) {
        for (const [dx, dy] of RING1) {
          const x = hx + dx, y = hy + dy;
          if (!isLake(g.tileAt(x, y)) || !g.canWalk(x, y) || slushAt(g, x, y)) continue;
          if (goTo(x + 0.5, y + 0.5)) { (find('icehole') ?? find('rechip'))?.run(); break; }
        }
        goHome();
        if (find('fish')) continue;
      }
    }
    if (!bow && slingNow(false)) continue;
    // Nothing due: a quiet hour by the fire.
    feed(120);
    wait(60);
  }
  const days = g.survivedMinutes() / 1440;
  return {
    game: g, strategy, days, exit: g.s.exit?.reason ?? 'still in', lost: v.startWeight - v.weight,
    fish: g.s.stats.fishCaught, game_: g.s.stats.gameCaught, cabinDay,
    shelters: g.s.structures.filter((s) => s.built).map((s) => s.type).join('/'),
  };
}

/** One spot of woods, meadow or bog in each patch near home, nearest first. */
function huntPatches(g: Game, hx: number, hy: number, minD = 4, R = 14): number[][] {
  const best = new Map<number, { p: number[]; d: number }>();
  for (let y = hy - R; y < hy + R; y++) for (let x = hx - R; x < hx + R; x++) {
    const t = g.tileAt(x, y), d = Math.hypot(x - hx, y - hy);
    if ((t !== Tile.Forest && t !== Tile.Meadow && t !== Tile.Bog) || d < minD || !g.canWalk(x, y)) continue;
    const c = g.chunkOf(x, y), b = best.get(c);
    if (!b || d < b.d) best.set(c, { p: [x, y], d });
  }
  return [...best.values()].sort((a, b) => a.d - b.d).map((v) => v.p);
}
