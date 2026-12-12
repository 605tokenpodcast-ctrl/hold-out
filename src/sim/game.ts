import { Rng, clamp, hash2 } from './rng';
import {
  MIN_PER_DAY, airTemp, dayClimate, dayOf, hourOf, iceState, phaseOf, sunTimes, windChill, snowCover, darkness,
} from './climate';
import { World, WorldObject, Tile, generateWorld, idx, inBounds, isWater, MAP_W, MAP_H } from './world';
import { FISH, FISH_KCAL_PER_LB, RATION_KCAL, RECIPES, RESOURCES, Recipe, SHELTER_TYPES, StructureType, recipe } from './data';

export const SAVE_VERSION = 3;
export const START_MINUTE = 8 * 60; // Day 1, 8:00 AM
export const STOMACH_MAX = 3500;
const KCAL_PER_LB = 3500;

/** 'tapout' only appears in old saves: tapping out was removed. */
export type ExitKind = 'tapout' | 'medical' | 'evac' | 'won';
export interface Exit { kind: ExitKind; reason: string; minute: number }

export interface Survivor {
  core: number; // °F
  stomach: number; // kcal waiting to be used
  weight: number; // lb
  startWeight: number;
  hydration: number; // 0..100
  morale: number; // 0..100
  fatigue: number; // 0..100
  wetness: number; // 0..100
  cut: number; // minutes since an untreated cut, -1 = none
  sprainMin: number; // minutes of sprain left
  illnessMin: number; // minutes of gut illness left
  hypoMin: number;
  dehydMin: number;
  warned: Record<string, boolean>;
}

export interface Structure {
  id: number;
  type: StructureType;
  x: number;
  y: number;
  progress: number; // minutes of work done
  built: boolean;
  fuel: number; // campfire minutes of fuel left
  lastCheck: number; // snares and nets
}

export interface LogEntry { minute: number; text: string; tone?: 'good' | 'bad' | 'warn' | 'radio' }

export interface Stats {
  kcalEaten: number;
  kcalGathered: number;
  fishCaught: number;
  biggestFishLb: number;
  biggestFishName: string;
  treesFelled: number;
  gameCaught: number;
}

export interface GameState {
  version: number;
  seed: number;
  seedText: string;
  slot: number;
  name: string;
  minute: number;
  x: number;
  y: number;
  kit: string[];
  inv: Record<string, number>;
  objAmount: Record<number, number>;
  structures: Structure[];
  nextStructId: number;
  iceHoles: number[];
  log: LogEntry[];
  journal: { day: number; text: string }[];
  stats: Stats;
  survivor: Survivor;
  exit: Exit | null;
  rng: number;
  lastDay: number;
  dayFlags: { day: number; used: string[]; kcalEaten: number; events: string[] };
  realMsPlayed: number;
  /** Online challenge code, if this run is part of one. */
  challenge?: string;
  /** How often each comfort has been used (they wear thin). */
  comfortUses: Record<string, number>;
  /** Consumable gear: matches, hooks, snare wire. */
  gear: Record<string, number>;
  /** Minutes spent at rock-bottom morale. */
  despairMin: number;
  /** Minutes of healing frostbite still needs (0 = none). */
  frostbite: number;
  lastCheckinDay: number;
  /** Minutes of lifted spirits after a big win; isolation bites less meanwhile. */
  resolveMin: number;
}

/** Brings older saves up to date instead of throwing them away. */
export function migrateSave(raw: unknown): GameState | null {
  const s = raw as Partial<GameState> & { version?: number };
  if (!s || typeof s !== 'object' || typeof s.version !== 'number' || !s.kit || !s.survivor) return null;
  if (s.version > SAVE_VERSION) return null;
  if (s.version < 2) {
    s.comfortUses = {};
    s.gear = startingGear(s.kit);
    s.despairMin = 0;
    s.frostbite = 0;
    s.lastCheckinDay = 1;
    s.version = 2;
  }
  if (s.version < 3) {
    s.frostbite = (s.frostbite as unknown) === true ? 3 * 1440 : 0;
    s.resolveMin = 0;
    const g = s.gear ?? (s.gear = startingGear(s.kit));
    const fresh = startingGear(s.kit);
    g.cord ??= fresh.cord;
    g.nets ??= s.structures?.some((st) => st.type === 'gillnet') || !s.kit.includes('net') ? fresh.nets : 0;
    s.version = 3;
  }
  return s as GameState;
}

function startingGear(kit: string[]): Record<string, number> {
  return {
    matches: kit.includes('matches') ? 30 : 0, hooks: kit.includes('line') ? 10 : 0, snarewire: kit.includes('snare') ? 8 : 0,
    // Cordage you can still cut from paracord or rope.
    cord: (kit.includes('paracord') ? 24 : 0) + (kit.includes('rope') ? 30 : 0),
    nets: kit.includes('net') ? 1 : 0,
  };
}

export interface Action {
  id: string;
  label: string;
  minutes: number;
  activity: number;
  disabled?: string;
  run: () => void;
}

export type Activity = number; // 1 rest, 1.5 walk, 2 light work, 3 hard work

export function newGame(seedText: string, slot: number, kit: string[], name = 'You'): GameState {
  const seed = hashSeed(seedText);
  const world = generateWorld(seed);
  const drop = world.drops[slot % world.drops.length];
  const inv: Record<string, number> = { firstaid: 3, stick: 2, bark: 1 };
  for (const k of kit) if (RATION_KCAL[k]) inv[k] = RATION_KCAL[k];
  const weight = 180;
  return {
    version: SAVE_VERSION,
    seed,
    seedText,
    slot,
    name,
    minute: START_MINUTE,
    x: drop.x + 0.5,
    y: drop.y + 0.5,
    kit: [...kit],
    inv,
    objAmount: {},
    structures: [],
    nextStructId: 1,
    iceHoles: [],
    log: [],
    journal: [],
    stats: { kcalEaten: 0, kcalGathered: 0, fishCaught: 0, biggestFishLb: 0, biggestFishName: '', treesFelled: 0, gameCaught: 0 },
    survivor: {
      core: 98.6, stomach: 1800, weight, startWeight: weight, hydration: 85, morale: 80, fatigue: 10, wetness: 0,
      cut: -1, sprainMin: 0, illnessMin: 0, hypoMin: 0, dehydMin: 0, warned: {},
    },
    exit: null,
    rng: hash2(seed, slot + 1),
    lastDay: 1,
    dayFlags: { day: 1, used: [], kcalEaten: 0, events: [] },
    realMsPlayed: 0,
    comfortUses: {},
    gear: startingGear(kit),
    despairMin: 0,
    frostbite: 0,
    lastCheckinDay: 1,
    resolveMin: 0,
  };
}

export function hashSeed(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const worldCache = new Map<number, World>();
export function worldFor(seed: number): World {
  let w = worldCache.get(seed);
  if (!w) { w = generateWorld(seed); worldCache.set(seed, w); }
  return w;
}

export class Game {
  s: GameState;
  world: World;
  rng: Rng;
  private objIndex = new Map<number, WorldObject[]>();
  /** Listeners for UI (log entries and state changes). */
  onLog: ((e: LogEntry) => void) | null = null;
  onExit: ((e: Exit) => void) | null = null;
  onDay: ((day: number) => void) | null = null;
  onStructures: (() => void) | null = null;
  onObjects: ((id: number) => void) | null = null;
  /** Notable moments worth telling the other players about. */
  onPublic: ((text: string) => void) | null = null;
  /** Time can't pass beyond this minute (challenge pace limit or week end). */
  maxMinute: number | null = null;

  constructor(state: GameState) {
    this.s = state;
    this.world = worldFor(state.seed);
    this.rng = new Rng(state.rng);
    for (const o of this.world.objects) {
      const k = idx(o.x, o.y);
      const list = this.objIndex.get(k);
      if (list) list.push(o); else this.objIndex.set(k, [o]);
    }
    if (state.log.length === 0) this.intro();
  }

  // ---------- Queries ----------

  get day(): number { return dayOf(this.s.minute); }
  get hour(): number { return hourOf(this.s.minute); }
  get climate() { return dayClimate(this.s.seed, this.day); }
  get air(): number { return airTemp(this.s.seed, this.s.minute); }
  has(kitId: string): boolean { return this.s.kit.includes(kitId); }
  count(res: string): number { return Math.floor(this.s.inv[res] ?? 0); }
  tileAt(x: number, y: number): Tile {
    if (!inBounds(x, y)) return Tile.Rock;
    return this.world.tiles[idx(x, y)] as Tile;
  }
  get tx(): number { return Math.floor(this.s.x); }
  get ty(): number { return Math.floor(this.s.y); }

  amountOf(o: WorldObject): number {
    return this.s.objAmount[o.id] ?? o.amount;
  }
  objectsNear(radius = 1.6): WorldObject[] {
    const out: WorldObject[] = [];
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const list = this.objIndex.get(idx(this.tx + dx, this.ty + dy));
        if (!list || !inBounds(this.tx + dx, this.ty + dy)) continue;
        for (const o of list) {
          if (this.amountOf(o) <= 0) continue;
          if (Math.hypot(o.x + 0.5 - this.s.x, o.y + 0.5 - this.s.y) <= radius) out.push(o);
        }
      }
    out.sort((a, b) => Math.hypot(a.x + 0.5 - this.s.x, a.y + 0.5 - this.s.y) - Math.hypot(b.x + 0.5 - this.s.x, b.y + 0.5 - this.s.y));
    return out;
  }
  structuresNear(radius = 1.6): Structure[] {
    return this.s.structures
      .filter((st) => Math.hypot(st.x + 0.5 - this.s.x, st.y + 0.5 - this.s.y) <= radius)
      .sort((a, b) => Math.hypot(a.x + 0.5 - this.s.x, a.y + 0.5 - this.s.y) - Math.hypot(b.x + 0.5 - this.s.x, b.y + 0.5 - this.s.y));
  }
  waterNear(): { x: number; y: number } | null {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = this.tx + dx, y = this.ty + dy;
        if (inBounds(x, y) && isWater(this.tileAt(x, y))) return { x, y };
      }
    return null;
  }
  lakeFrozen(): boolean { return iceState(this.day) !== 'open'; }
  /** The creek runs fast and stays open until the deep freeze. */
  creekNear(): boolean {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (this.tileAt(this.tx + dx, this.ty + dy) === Tile.Creek) return true;
    return false;
  }
  iceHoleNear(): boolean {
    return this.s.iceHoles.some((h) => Math.hypot((h % MAP_W) + 0.5 - this.s.x, Math.floor(h / MAP_W) + 0.5 - this.s.y) <= 1.6);
  }
  onIce(): boolean {
    const t = this.tileAt(this.tx, this.ty);
    return (t === Tile.Deep || t === Tile.Water) && this.lakeFrozen();
  }

  canWalk(x: number, y: number): boolean {
    if (!inBounds(x, y)) return false;
    const t = this.tileAt(x, y);
    if (t === Tile.Deep || t === Tile.Water) return this.lakeFrozen();
    return true;
  }

  /** Walking speed in tiles per real second. */
  walkSpeed(): number {
    let sp = 3.2;
    const t = this.tileAt(this.tx, this.ty);
    if (t === Tile.Bog || t === Tile.Creek) sp *= 0.6;
    if (t === Tile.Rock) sp *= 0.8;
    const snow = snowCover(this.day);
    if (snow > 0.3 && this.count('snowshoes') < 1) sp *= 1 - (snow - 0.3) * 0.6;
    if (this.s.survivor.sprainMin > 0) sp *= 0.55;
    if (this.s.survivor.fatigue > 85) sp *= 0.75;
    if (this.s.survivor.core < 95) sp *= 0.8;
    return sp;
  }

  shelterHere(): Structure | null {
    let best: Structure | null = null;
    for (const st of this.structuresNear(2.3)) {
      if (!st.built || !SHELTER_TYPES.includes(st.type)) continue;
      if (!best || (recipe(st.type).warmth ?? 0) > (recipe(best.type).warmth ?? 0)) best = st;
    }
    return best;
  }
  fireNear(radius: number): Structure | null {
    return this.structuresNear(radius).find((st) => st.type === 'campfire' && st.built && st.fuel > 0) ?? null;
  }

  /** The temperature your body feels, in °F. */
  feelsLike(sleeping = false): { temp: number; parts: string[] } {
    const c = this.climate;
    let t = this.air;
    const parts: string[] = [];
    const shelter = this.shelterHere();
    if (shelter) {
      const w = recipe(shelter.type).warmth ?? 0;
      t += w;
      parts.push(`${recipe(shelter.type).name} +${w}`);
      if (this.has('shovel') && snowCover(this.day) > 0.4) { t += 5; parts.push('snow banking +5'); }
    } else {
      const wc = windChill(c.weather);
      if (wc) { t += wc; parts.push(`wind ${wc}`); }
    }
    const fire = this.fireNear(3.2);
    if (fire) {
      const d = Math.hypot(fire.x + 0.5 - this.s.x, fire.y + 0.5 - this.s.y);
      const bonus = d <= 1.6 ? 35 : 16;
      t += bonus;
      parts.push(`fire +${bonus}`);
    }
    t += 15; // clothing layers
    parts.push('clothing +15');
    if (!shelter && !fire && darkness(this.day, this.hour) > 0.5) { t -= 6; parts.push('open sky -6'); }
    const wetPenalty = Math.round(this.s.survivor.wetness * 0.2);
    if (wetPenalty > 0) { t -= wetPenalty; parts.push(`wet -${wetPenalty}`); }
    if (sleeping) {
      let s = 0;
      if (this.has('bag')) s += 18;
      if (this.has('blanket')) s += 10;
      if (this.has('pad')) s += 8;
      else if (!shelter) { s -= 6; } // cold ground
      if (this.has('groundsheet')) s += 4;
      if (shelter) s += 6; // bough bedding
      t += s;
      if (s) parts.push(`bedding +${s}`);
    }
    return { temp: t, parts };
  }

  survivedMinutes(): number {
    return (this.s.exit ? this.s.exit.minute : this.s.minute) - START_MINUTE;
  }

  atLimit(): boolean {
    return this.maxMinute !== null && this.s.minute >= this.maxMinute;
  }

  // ---------- Log ----------

  log(text: string, tone?: LogEntry['tone']) {
    const e = { minute: this.s.minute, text, tone };
    this.s.log.push(e);
    if (this.s.log.length > 200) this.s.log.splice(0, this.s.log.length - 200);
    this.onLog?.(e);
  }
  private event(text: string) {
    this.s.dayFlags.events.push(text);
  }

  private intro() {
    const c = this.climate;
    this.log(`The floatplane drops you on the shore and banks away. Day 1. ${Math.round(this.air)} °F and ${c.weather}.`);
    this.log('Find water, gather wood and get a fire going before dark.', 'radio');
  }

  // ---------- Time ----------

  /** Advance time minute by minute. Stops early if you leave the challenge. */
  advance(minutes: number, activity: Activity, sleeping = false): number {
    let done = 0;
    for (let i = 0; i < minutes; i++) {
      if (this.s.exit || this.atLimit()) break;
      this.step(activity, sleeping);
      done++;
      if (sleeping && this.wakeCheck()) break;
    }
    this.s.rng = this.rng.state;
    return done;
  }

  private wakeReason: string | null = null;
  private stormWake = false;
  private sleepingNow = false;
  private wakeCheck(): boolean {
    const v = this.s.survivor;
    if (this.stormWake) { this.stormWake = false; this.wakeReason = 'The wind tears your shelter apart around you. You are out in the open.'; return true; }
    if (v.core < 94.5) { this.wakeReason = 'You wake up shivering. Too cold to sleep.'; return true; }
    if (v.hydration < 3) { this.wakeReason = 'You wake up parched.'; return true; }
    if (v.morale < 25 && this.rng.chance(0.0015)) { this.wakeReason = 'You lie awake thinking about home.'; return true; }
    return false;
  }

  private step(activity: Activity, sleeping: boolean) {
    const s = this.s;
    const v = s.survivor;
    s.minute++;
    const day = this.day;
    if (day !== s.lastDay) this.newDay(day);
    const c = this.climate;
    const feels = this.feelsLike(sleeping).temp;
    const shelter = this.shelterHere();
    const fire = this.fireNear(3.2);

    // Fires burn fuel.
    for (const st of s.structures) {
      if (st.type !== 'campfire' || st.fuel <= 0) continue;
      const exposed = !this.isSheltered(st);
      const mult = exposed && (c.weather === 'wind' || c.weather === 'blizzard') ? 1.5 : exposed && c.weather === 'rain' ? 1.3 : 1;
      st.fuel = Math.max(0, st.fuel - mult);
      if (st.fuel === 0 && Math.hypot(st.x - this.s.x, st.y - this.s.y) < 6) this.log('Your fire has burned out.', 'warn');
    }

    // Wetness.
    if (!shelter && (c.weather === 'rain')) v.wetness = Math.min(100, v.wetness + 0.25);
    else if (!shelter && (c.weather === 'snow' || c.weather === 'blizzard')) v.wetness = Math.min(100, v.wetness + 0.08);
    else if (fire) v.wetness = Math.max(0, v.wetness - 0.6);
    else if (shelter) v.wetness = Math.max(0, v.wetness - 0.12);
    else v.wetness = Math.max(0, v.wetness - 0.04);

    // Body heat.
    const comfort = sleeping ? 64 : 58; // a sleeping body makes less heat
    if (feels >= comfort) v.core += (98.6 - v.core) * 0.012;
    else {
      const loss = (comfort - feels) * 0.0005;
      v.core -= loss;
      if (v.core < 97.5) v.core += 0.006; // shivering makes heat, and burns calories
      if (v.core > 98.6) v.core = Math.max(98.6, v.core - 0.01);
    }
    v.core = clamp(v.core, 70, 99.2);

    // Calories.
    let burn = 2.3 * activity;
    if (feels < 58) burn *= 1 + Math.min(0.8, (58 - feels) * 0.01);
    if (v.core < 97.5) burn += 0.5;
    if (sleeping) burn *= 0.85;
    let absorbed = Math.min(v.stomach, v.illnessMin > 0 ? burn * 0.6 : burn);
    v.stomach -= absorbed;
    const deficit = burn - absorbed;
    if (deficit > 0) v.weight -= deficit / KCAL_PER_LB;
    else if (v.stomach > 2200) { v.stomach -= 0.4; v.weight += 0.4 / KCAL_PER_LB; }

    // Water.
    let thirst = 0.06 * (1 + (activity - 1) * 0.35);
    if (v.illnessMin > 0) thirst *= 2;
    if (sleeping) thirst *= 0.6;
    v.hydration = clamp(v.hydration - thirst, 0, 100);

    // Fatigue.
    if (sleeping) {
      let q = clamp((feels - 30) / 40, 0.15, 1);
      if (v.morale < 25) q *= 0.6; // restless nights
      v.fatigue = Math.max(0, v.fatigue - 0.22 * q);
    } else v.fatigue = Math.min(100, v.fatigue + 0.06 * (1 + (activity - 1) * 0.25));

    // Morale.
    // Isolation wears on you more as the weeks go by, up to a point. A recent win takes the edge off.
    let dm = -0.0016 * (1 + Math.min(day, 30) / 40);
    if (s.resolveMin > 0) { s.resolveMin--; dm *= 0.4; }
    if (v.stomach <= 0) dm -= 0.0015;
    if (v.core < 97) dm -= 0.01;
    if (v.hydration < 25) dm -= 0.005;
    if (v.illnessMin > 0) dm -= 0.006;
    if (v.cut > 1440) dm -= 0.006;
    if (!sleeping && darkness(day, this.hour) > 0.8 && !fire) dm -= 0.004;
    if (c.weather === 'blizzard' && !shelter) dm -= 0.004;
    if (fire && !sleeping) dm += (this.hour >= 18 && this.hour < 23 && shelter) ? 0.007 : 0.003; // a calm evening by the fire
    if (s.frostbite > 0) {
      dm -= 0.0015;
      // Frostbite heals with warmth; slowly otherwise.
      s.frostbite = Math.max(0, s.frostbite - (v.core >= 97 && (fire || shelter) ? 1 : 0.25));
      if (s.frostbite === 0) this.log('The feeling has come back to your toes. The frostbite has healed.', 'good');
    }
    v.morale = clamp(v.morale + dm, 0, 100);
    if (v.morale <= 0.5) this.s.despairMin++;
    else if (v.morale > 15) this.s.despairMin = Math.max(0, this.s.despairMin - 2);
    if (v.morale < 20 && !v.warned.low) { v.warned.low = true; this.log('Everything feels heavy. Home has never felt so far away. If this doesn\'t lift, the medics will notice.', 'warn'); }
    if (v.morale > 35) v.warned.low = false;
    // Frostbite: out in deep cold, unsheltered and chilled.
    if (!this.s.frostbite && v.core < 95 && this.air < 5 && !shelter && !fire && this.rng.chance(0.002)) {
      this.s.frostbite = 3 * 1440;
      this.log('Your toes have gone white and numb. Frostbite. Keep them warm by the fire and treat them with the first-aid kit.', 'bad');
      this.event('got frostbite');
    }

    // Ailments.
    if (v.illnessMin > 0) { v.illnessMin--; if (v.illnessMin === 0) this.log('Your stomach has settled.', 'good'); }
    if (v.sprainMin > 0) { v.sprainMin--; if (v.sprainMin === 0) this.log('Your ankle feels strong again.', 'good'); }
    if (v.cut >= 0) {
      v.cut++;
      if (v.cut === 1440) this.log('The cut on your hand is red and swollen. It is getting infected.', 'warn');
    }

    if (v.stomach < 300 && !v.warned.hungry) { v.warned.hungry = true; this.log('You are almost out of energy. Eat something soon or your body starts burning weight.', 'warn'); }
    if (v.stomach > 800) v.warned.hungry = false;

    // Night visitors.
    if (Math.abs(this.hour - 2) < 1 / 120) this.nightEvents();

    this.checkExits();
  }

  private isSheltered(st: Structure): boolean {
    return this.s.structures.some((o) => o.built && SHELTER_TYPES.includes(o.type) && Math.hypot(o.x - st.x, o.y - st.y) <= 1.5);
  }

  private nightEvents() {
    const day = this.day;
    const perishable = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + (this.s.inv[k] ?? 0), 0);
    const cache = this.s.structures.some((st) => st.type === 'cache' && st.built);
    const dried = ['fish_dried', 'meat_dried', 'trailmix', 'pemmican', 'bars', 'bannock'].reduce((a, k) => a + (this.s.inv[k] ?? 0), 0);
    if (!cache && dried > 300 && this.rng.chance(0.08)) {
      for (const k of ['fish_dried', 'meat_dried', 'trailmix', 'pemmican', 'bars', 'bannock']) this.s.inv[k] = Math.floor((this.s.inv[k] ?? 0) * 0.85);
      this.morale(-4);
      this.log('Mice got into your food in the night. A raised cache would stop them.', 'bad');
    }
    if (day < 26 && perishable > 700 && !cache && this.rng.chance(perishable > 3000 ? 0.25 : 0.12)) {
      const fire = this.s.structures.some((st) => st.type === 'campfire' && st.fuel > 0 && Math.hypot(st.x - this.s.x, st.y - this.s.y) < 4);
      if (!fire && this.rng.chance(0.12)) {
        this.leave('evac', 'A bear came into camp after your food and charged. You hit the SOS button.');
        return;
      }
      for (const k of ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked']) this.s.inv[k] = Math.floor((this.s.inv[k] ?? 0) * 0.35);
      this.s.survivor.morale = Math.max(0, this.s.survivor.morale - 15);
      this.log('A bear raided your camp in the night and got most of your fresh food. A food cache would keep it safe.', 'bad');
      this.event('a bear raided camp');
      this.onPublic?.(`had their camp raided by a bear on day ${day}`);
    } else if (day >= 28 && this.rng.chance(0.12)) {
      this.s.survivor.morale = Math.max(0, this.s.survivor.morale - 4);
      this.log('Wolves howl close by in the dark.', 'warn');
    }
  }

  private newDay(day: number) {
    const s = this.s;
    const prev = s.lastDay;
    s.lastDay = day;
    // Journal summary of the day that ended.
    const v = s.survivor;
    const lost = v.startWeight - v.weight;
    const ev = s.dayFlags.events.length ? ` ${capitalize(s.dayFlags.events.join(', '))}.` : '';
    s.journal.push({
      day: prev,
      text: `Ate ${Math.round(s.dayFlags.kcalEaten).toLocaleString()} calories.${ev} Weight ${v.weight.toFixed(1)} lb (down ${lost.toFixed(1)}). Morale ${Math.round(v.morale)}.`,
    });
    s.dayFlags = { day, used: [], kcalEaten: 0, events: [] };
    // Spoilage.
    const c = this.climate;
    if (c.high > 32) {
      const rate = this.has('salt') ? 0.1 : 0.2;
      for (const [k, def] of Object.entries(RESOURCES)) {
        if (def.food?.spoils && (s.inv[k] ?? 0) > 0) s.inv[k] = Math.floor(s.inv[k] * (1 - rate));
      }
    }
    // Wind knocks down fresh deadfall.
    for (const o of this.world.objects) {
      if (o.type === 'deadfall' && (s.objAmount[o.id] ?? o.amount) < o.amount && this.rng.chance(0.04)) {
        s.objAmount[o.id] = (s.objAmount[o.id] ?? o.amount) + 1;
        this.onObjects?.(o.id);
      }
    }
    // Phase changes.
    if (day === 11) this.log('Snow on the ground this morning. The berries are finished soon.', 'warn');
    if (day === 22) this.log('Ice is forming on the lake. It is thin and dangerous for a few days.', 'warn');
    if (day === 27) this.log('The lake ice is thick enough to walk on now. Cut a hole to ice fish.', 'good');
    if (day === 31) this.log('Deep winter has arrived.', 'warn');
    const w = c.weather;
    this.log(`Day ${day}. ${capitalize(w)}, high ${c.high} °F, low ${c.low} °F.`);
    if (w === 'blizzard' || w === 'wind') this.storm(w === 'blizzard' ? 0.35 : 0.15);
    if (day >= s.lastCheckinDay + 4) { s.lastCheckinDay = day; this.medicalCheckin(); }
    if (w === 'clear') v.morale = Math.min(100, v.morale + 3);
    this.onDay?.(day);
  }

  private storm(p: number) {
    for (const st of [...this.s.structures]) {
      if (!st.built) continue;
      if ((st.type === 'leanto' || st.type === 'debris') && this.rng.chance(p)) {
        st.built = false;
        st.progress = Math.floor(recipe(st.type).minutes * 0.5);
        this.log(`The storm tore up your ${recipe(st.type).name.toLowerCase()}. It needs repairs.`, 'bad');
        this.morale(-8);
        this.event(`a storm wrecked the ${recipe(st.type).name.toLowerCase()}`);
        if (this.sleepingNow) this.stormWake = true;
        this.setback();
      } else if (st.type === 'gillnet' && this.rng.chance(p * 0.6)) {
        this.s.structures = this.s.structures.filter((x) => x !== st);
        this.s.gear.nets = 0;
        this.log('The wind and waves ripped your gill net away. You could knot a rough new one from cordage.', 'bad');
        this.morale(-6);
        this.event('lost the gill net to a storm');
        this.setback();
      }
    }
    this.onStructures?.();
  }

  /** Every few days the medics radio in. Enough red flags and they come for you. */
  private medicalCheckin() {
    const v = this.s.survivor;
    const flags: string[] = [];
    const lost = (v.startWeight - v.weight) / v.startWeight;
    if (lost > 0.17) flags.push(`you've lost ${(lost * 100).toFixed(0)}% of your weight`);
    if (v.illnessMin > 0) flags.push("you're sick");
    if (v.cut > 1440) flags.push('that wound is infected');
    if (this.s.frostbite > 0) flags.push('the frostbite');
    if (v.morale < 15) flags.push("you don't sound like yourself");
    if (v.core < 95) flags.push("you're too cold");
    if (flags.length >= 3 || (flags.length >= 2 && v.warned.checkin)) {
      this.leave('medical', `Medical check-in: ${flags.join(', ')}. The medics decided to pull you.`);
      return;
    }
    if (flags.length) {
      v.warned.checkin = true;
      this.log(`Medic check-in: "We're worried: ${flags.join(', ')}. Get that sorted before the next check-in or we pull you."`, 'radio');
    } else {
      v.warned.checkin = false;
      this.log('Medic check-in: "Vitals look okay. Keep it up out there."', 'radio');
    }
  }

  private checkExits() {
    const v = this.s.survivor;
    if (this.s.exit) return;
    if (v.core < 86) return this.leave('evac', 'Severe hypothermia. You lost the ability to help yourself and the rescue team came in.');
    if (v.core < 92) {
      v.hypoMin++;
      if (v.hypoMin === 180 && !v.warned.hypo) { v.warned.hypo = true; this.log('Medic on the radio: "Your core temperature is dangerously low. Get warm now or we are coming to get you."', 'radio'); }
      if (v.hypoMin >= 300) return this.leave('medical', 'Medical pull: moderate hypothermia lasted too long.');
    } else { v.hypoMin = Math.max(0, v.hypoMin - 2); if (v.core > 96) v.warned.hypo = false; }
    const lostPct = (v.startWeight - v.weight) / v.startWeight;
    if (lostPct >= 0.2 && !v.warned.weight) { v.warned.weight = true; this.log('Medic on the radio: "You have lost 20% of your body weight. At 25% we pull you."', 'radio'); }
    if (lostPct >= 0.25) return this.leave('medical', `Medical pull: you lost ${(lostPct * 100).toFixed(0)}% of your body weight.`);
    if (v.hydration <= 0) {
      v.dehydMin++;
      if (v.dehydMin === 60) this.log('Medic on the radio: "You are severely dehydrated. Drink now."', 'radio');
      if (v.dehydMin >= 240) return this.leave('medical', 'Medical pull: severe dehydration.');
    } else v.dehydMin = 0;
    if (v.cut >= 4 * 1440) return this.leave('medical', 'Medical pull: an infected wound spread.');
    if (this.s.despairMin >= 6 * 60 && !v.warned.despair) v.warned.despair = true, this.log('Medic on the radio: "We\'re hearing you\'re in a really dark place. If it doesn\'t lift, we\'re coming in."', 'radio');
    if (this.s.despairMin === 0) v.warned.despair = false;
    if (this.s.despairMin >= 18 * 60) return this.leave('medical', 'Medical pull: after days at rock bottom, the psych team decided it was time to bring you home.');
  }

  leave(kind: ExitKind, reason: string) {
    if (this.s.exit) return;
    this.s.exit = { kind, reason, minute: this.s.minute };
    this.log(reason, 'bad');
    this.onExit?.(this.s.exit);
  }

  /** Called by the renderer when the player walks onto a new tile. */
  enterTile(x: number, y: number) {
    const t = this.tileAt(x, y);
    const v = this.s.survivor;
    if (t === Tile.Creek && !this.lakeFrozen()) {
      v.wetness = Math.min(100, v.wetness + 25);
    }
    if ((t === Tile.Water || t === Tile.Deep) && iceState(this.day) === 'thin') {
      if (!v.warned.ice) { v.warned.ice = true; this.log('The ice creaks and flexes under your feet.', 'warn'); }
      if (this.rng.chance(t === Tile.Deep ? 0.03 : 0.012)) {
        this.leave('evac', 'You fell through thin ice. Soaked and freezing, you hit the SOS button.');
      }
    }
    if ((t === Tile.Rock || (t !== Tile.Bog && snowCover(this.day) > 0.5)) && this.rng.chance(0.0015) && v.sprainMin === 0) {
      v.sprainMin = 2 * 1440;
      this.log('You rolled your ankle. Walking will be slow for a couple of days.', 'bad');
    }
    this.s.rng = this.rng.state;
  }

  // ---------- Actions ----------

  private dur(base: number): number {
    let m = base;
    if (this.s.survivor.fatigue > 85) m *= 1.5;
    if (this.s.survivor.core < 95) m *= 1.25;
    if (this.s.survivor.morale < 30) m *= 1 + (30 - this.s.survivor.morale) / 60;
    return Math.round(m);
  }

  private gain(res: string, n: number) {
    this.s.inv[res] = (this.s.inv[res] ?? 0) + n;
    if (RESOURCES[res]?.food) this.s.stats.kcalGathered += n;
  }
  private spend(cost: Record<string, number>) {
    for (const [k, n] of Object.entries(cost)) this.s.inv[k] = (this.s.inv[k] ?? 0) - n;
  }
  canAfford(cost: Record<string, number>): boolean {
    return Object.entries(cost).every(([k, n]) => (this.s.inv[k] ?? 0) >= n);
  }
  private deplete(o: WorldObject, n = 1) {
    this.s.objAmount[o.id] = Math.max(0, this.amountOf(o) - n);
    this.onObjects?.(o.id);
  }
  /** Comforts lift morale less each time you lean on them. */
  private comfort(key: string, base: number) {
    const n = this.s.comfortUses[key] ?? 0;
    this.s.comfortUses[key] = n + 1;
    this.morale(Math.max(1, base * Math.pow(0.88, n)));
  }
  /** A win that keeps you going for a while. */
  private lift(minutes: number) { this.s.resolveMin = Math.max(this.s.resolveMin, minutes); }
  /** A hard knock while already low digs the hole deeper. */
  private setback() {
    const v = this.s.survivor;
    if (v.morale < 40) { this.morale(-3); this.log('It\'s one thing after another out here.', 'warn'); }
  }
  private morale(d: number) {
    const v = this.s.survivor;
    v.morale = clamp(v.morale + d, 0, 100);
  }
  private maybeCut(p: number) {
    if (this.s.survivor.cut < 0 && this.rng.chance(p)) {
      this.s.survivor.cut = 0;
      this.log('You slipped and cut your hand. Clean and dress it with the first-aid kit.', 'bad');
    }
  }

  /** Wraps an action so time passes before its effect. */
  /** Minutes of game time still allowed right now (pace limit), or Infinity. */
  timeLeft(): number {
    return this.maxMinute === null ? Infinity : Math.max(0, this.maxMinute - this.s.minute);
  }

  private act(id: string, label: string, base: number, activity: number, effect: () => void, disabled?: string): Action {
    const minutes = this.dur(base);
    if (!disabled && minutes > this.timeLeft()) disabled = 'Not enough time left today (pace limit)';
    return {
      id, label, minutes, activity, disabled,
      run: () => {
        if (disabled || this.atLimit()) return;
        const done = this.advance(minutes, activity);
        if (this.s.exit) return;
        if (done < minutes) { this.log('You ran out of time before finishing.', 'warn'); this.s.rng = this.rng.state; return; }
        effect();
        this.s.rng = this.rng.state;
      },
    };
  }

  /** Context actions for whatever is around the player. */
  actionsHere(): Action[] {
    const out: Action[] = [];
    const day = this.day;
    const fellTool = this.has('axe') ? 'axe' : this.has('saw') ? 'saw' : this.has('hatchet') ? 'hatchet' : null;
    const fellBase = (fellTool === 'axe' ? 60 : fellTool === 'saw' ? 75 : 100) * (this.has('stone') ? 0.8 : 1);
    const seen = new Set<string>();

    for (const o of this.objectsNear()) {
      if (seen.has(o.type)) continue;
      seen.add(o.type);
      switch (o.type) {
        case 'spruce':
        case 'birch': {
          const nm = o.type === 'spruce' ? 'spruce' : 'birch';
          out.push(this.act('fell', `Fell ${nm} tree`, fellBase, 3, () => {
            this.deplete(o);
            this.gain('log', 4); this.gain('stick', 3);
            if (o.type === 'birch') this.gain('bark', 2); else this.gain('bough', 6);
            this.s.stats.treesFelled++;
            this.maybeCut(0.02);
            this.log(`Felled a ${nm}: +4 logs, +3 sticks${o.type === 'birch' ? ', +2 bark' : ', +6 boughs'}.`);
          }, fellTool ? undefined : 'Needs an axe, saw or hatchet'));
          if (o.type === 'spruce') out.push(this.act('boughs', 'Cut spruce boughs', 20, 2, () => { this.gain('bough', 4); this.log('+4 spruce boughs.'); }));
          else out.push(this.act('bark', 'Peel birch bark', 15, 2, () => { this.gain('bark', 2); this.log('+2 birch bark. Good tinder.'); }));
          break;
        }
        case 'deadfall':
          out.push(this.act('deadfall', 'Gather deadfall', 20, 2, () => {
            this.deplete(o);
            this.gain('stick', 4);
            const log = this.rng.chance(0.35);
            if (log) this.gain('log', 1);
            this.log(`+4 sticks${log ? ', +1 log' : ''}.`);
          }));
          break;
        case 'bush':
          out.push(this.act('berries', 'Pick berries', 30, 1.5, () => {
            this.deplete(o);
            const k = Math.round(this.rng.range(120, 320));
            this.gain('berries', k);
            this.morale(1);
            this.log(`Picked a handful of berries (${k} cal).`, 'good');
          }, day > 15 ? 'The berries are gone for the year' : undefined));
          break;
        case 'mushroom':
          out.push(this.act('mushrooms', 'Pick mushrooms', 15, 1.5, () => {
            this.deplete(o);
            const k = Math.round(this.rng.range(50, 140));
            this.gain('mushrooms', k);
            this.log(`Picked mushrooms (${k} cal). Some of these might not agree with you.`);
          }, day > 14 ? 'Frozen and rotten' : undefined));
          break;
        case 'cattail':
          out.push(this.act('roots', 'Dig cattail roots', 40, 2, () => {
            this.deplete(o);
            const k = Math.round(this.rng.range(180, 380));
            this.gain('roots', k);
            this.wet(15);
            this.log(`Dug cattail roots (${k} cal). Your feet are wet.`);
          }, day > 21 ? 'The ground is frozen' : undefined));
          break;
        case 'rocks':
          out.push(this.act('stones', 'Gather stones', 20, 2.5, () => { this.deplete(o); this.gain('stone', 3); this.log('+3 stones.'); }));
          break;
      }
    }

    const t = this.tileAt(this.tx, this.ty);
    if (t === Tile.Forest || t === Tile.Bog) {
      const deep = snowCover(day) > 0.6;
      out.push(this.act('moss', 'Gather moss', deep ? 40 : 20, 2, () => { this.gain('moss', 4); this.log('+4 moss for chinking and bedding.'); }));
    }
    if ((t === Tile.Forest || t === Tile.Meadow) && (this.has('bow') || this.has('slingshot'))) {
      out.push(this.act('hunt', `Hunt with the ${this.has('bow') ? 'bow' : 'slingshot'}`, 180, 2, () => this.hunt()));
    }

    // Water.
    const water = this.waterNear();
    const frozen = this.lakeFrozen();
    const hole = this.iceHoleNear();
    const creek = this.creekNear();
    const creekOpen = creek && iceState(day) !== 'solid';
    if ((water && !frozen) || hole || creekOpen) {
      const src = hole ? 'the ice hole' : (water && !frozen) ? 'the lake' : 'the creek';
      out.push(this.act('drink-raw', `Drink straight from ${src}`, 5, 1, () => {
        this.s.survivor.hydration = Math.min(100, this.s.survivor.hydration + 35);
        if (this.rng.chance(0.22)) this.sick('Untreated water. Your gut is cramping. Boil it next time.', 2 * 1440);
        else this.log('Cold, clean-tasting water. Probably fine.');
      }));
      if (this.has('pot')) out.push(this.act('fill', `Fill your pot from ${src} (up to 2 L)`, 3, 1, () => {
        const n = Math.min(2, 4 - this.count('lakewater'));
        this.gain('lakewater', n); this.log(`+${n} L of untreated water. Boil it at your fire before drinking.`);
      }, this.count('lakewater') >= 4 ? 'You can only carry 4 L of unboiled water' : undefined));
      const creekOnly = !((water && !frozen) || hole);
      const gear = this.has('line') && this.s.gear.hooks > 0 ? 'line' : this.count('spear') > 0 ? 'spear' : null;
      const mult = (gear === 'line' ? 1 : 0.6) * (creekOnly ? 0.6 : 1);
      if (gear) out.push(this.act('fish', gear === 'line' ? `Fish with line and hooks (${this.s.gear.hooks} hook${this.s.gear.hooks === 1 ? '' : 's'} left)` : 'Spear fish', 120, 1.5, () => this.fish(mult, gear === 'line')));
      else out.push({ id: 'fish', label: 'Fish', minutes: 0, activity: 1, disabled: this.has('line') ? 'No hooks left. Carve a spear' : 'Needs fishing line or a carved spear', run: () => {} });
    }
    if (this.onIce() && !hole) {
      const tool = this.has('axe') ? 60 : this.has('hatchet') ? 100 : 0;
      out.push(this.act('icehole', 'Chop an ice hole', tool || 60, 3, () => {
        this.s.iceHoles.push(idx(this.tx, this.ty));
        this.onStructures?.();
        this.log('You chopped through the ice to dark water.', 'good');
      }, tool ? undefined : 'Needs an axe or hatchet'));
    }

    // Structures.
    for (const st of this.structuresNear()) out.push(...this.structureActions(st));

    return out;
  }

  private wet(n: number) { this.s.survivor.wetness = Math.min(100, this.s.survivor.wetness + n); }
  private sick(text: string, minutes = 1440) {
    this.s.survivor.illnessMin = Math.max(this.s.survivor.illnessMin, minutes);
    this.s.survivor.hydration = Math.max(0, this.s.survivor.hydration - 15);
    this.morale(-8);
    this.log(text, 'bad');
    this.event('got sick');
  }

  private fish(gearMult: number, hooks = false) {
    const day = this.day;
    if (hooks && this.rng.chance(0.12)) {
      this.s.gear.hooks = Math.max(0, this.s.gear.hooks - 1);
      this.log(this.s.gear.hooks ? `A snag took one of your hooks. ${this.s.gear.hooks} left.` : 'A snag took your last hook.', 'warn');
    }
    const base = day <= 10 ? 0.42 : day <= 21 ? 0.32 : day <= 30 ? 0.2 : 0.1;
    const p = base * gearMult;
    let caught = 0;
    for (let i = 0; i < 2; i++) if (this.rng.chance(p * (i === 0 ? 1 : 0.3))) { this.landFish(); caught++; }
    if (!caught) { this.morale(-1); this.log('Two hours of fishing and nothing.'); }
  }

  private landFish(fromNet = false) {
    const f = FISH[this.pickWeighted(FISH.map((x) => x.weight))];
    const lb = Math.round(this.rng.range(f.minLb, f.maxLb) * 10) / 10;
    const kcal = Math.round(lb * FISH_KCAL_PER_LB);
    this.gain('fish_raw', kcal);
    this.s.stats.fishCaught++;
    if (lb > this.s.stats.biggestFishLb) { this.s.stats.biggestFishLb = lb; this.s.stats.biggestFishName = f.name; }
    const big = lb >= 8;
    this.morale(big ? 12 : 6);
    if (lb >= 5) this.lift(big ? 1440 : 720);
    this.log(`${fromNet ? 'In the net: a' : 'Caught a'} ${lb} lb ${f.name}! (${kcal.toLocaleString()} cal)`, 'good');
    this.event(`caught a ${lb} lb ${f.name}`);
    if (lb >= 8) this.onPublic?.(`landed a ${lb} lb ${f.name} on day ${this.day}`);
  }

  private pickWeighted(ws: number[]): number {
    const total = ws.reduce((a, b) => a + b, 0);
    let r = this.rng.next() * total;
    for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; }
    return ws.length - 1;
  }

  private hunt() {
    const day = this.day;
    const bow = this.has('bow');
    if (bow && day < 36 && this.rng.chance(day < 20 ? 0.045 : 0.03)) {
      const moose = this.rng.chance(0.25);
      const kcal = moose ? 90000 : 32000;
      this.gain('meat_raw', kcal);
      this.s.stats.gameCaught++;
      this.morale(30);
      this.lift(3 * 1440);
      this.log(`You took down a ${moose ? 'moose' : 'deer'}! ${kcal.toLocaleString()} calories of meat. Protect it from the bear.`, 'good');
      this.event(`shot a ${moose ? 'moose' : 'deer'}`);
      this.onPublic?.(`took down a ${moose ? 'moose' : 'deer'} on day ${this.day}`);
      return;
    }
    if (this.rng.chance(bow ? 0.28 : 0.2)) {
      const k = Math.round(this.rng.range(350, 550));
      this.gain('meat_raw', k);
      this.s.stats.gameCaught++;
      this.morale(5);
      this.log(`Got a grouse (${k} cal).`, 'good');
      this.event('got a grouse');
    } else {
      this.morale(-2);
      this.log('Three hours stalking the woods and nothing to show for it.');
    }
  }

  private structureActions(st: Structure): Action[] {
    const out: Action[] = [];
    const r = recipe(st.type);
    if (!st.built) {
      const left = r.minutes - st.progress;
      const session = Math.min(left, r.session ?? left);
      out.push(this.act('work', `Keep building the ${r.name.toLowerCase()} (${Math.round((st.progress / r.minutes) * 100)}% done)`, session, 3, () => {
        st.progress += session;
        if (st.progress >= r.minutes) this.finishBuild(st);
        else this.log(`${r.name}: ${Math.round((st.progress / r.minutes) * 100)}% done.`);
      }));
      return out;
    }
    if (st.type === 'campfire') {
      if (this.count('log') > 0) out.push(this.act('fuel-log', 'Add a log to the fire (+2 h)', 2, 1, () => { this.spend({ log: 1 }); st.fuel = Math.min(900, st.fuel + 120); this.onStructures?.(); }));
      if (this.count('log') >= 3) out.push(this.act('bank', 'Bank the fire with 3 logs for the night (+8 h)', 5, 1, () => { this.spend({ log: 3 }); st.fuel = Math.min(900, st.fuel + 480); this.log('You bank the fire with three big logs. It will smoulder for hours.'); this.onStructures?.(); }));
      if (this.count('stick') > 0) out.push(this.act('fuel-stick', 'Add sticks to the fire (+35 min)', 1, 1, () => { this.spend({ stick: 1 }); st.fuel = Math.min(900, st.fuel + 35); this.onStructures?.(); }));
      if (st.fuel <= 0) {
        const can = this.count('stick') >= 2 && this.count('bark') >= 1;
        const mins = this.s.gear.matches > 0 ? 5 : 15;
        out.push(this.act('relight', 'Relight the fire', mins, 1.5, () => {
          if (this.s.gear.matches > 0) { this.s.gear.matches--; if (this.s.gear.matches === 0) this.log('That was your last match. Back to the ferro rod.', 'warn'); }
          else if (!this.has('ferro2') && this.s.survivor.wetness > 40 && this.rng.chance(0.4)) {
            this.log('Your hands are too wet and cold. The spark won\'t take.', 'warn'); return;
          }
          this.spend({ stick: 2, bark: 1 }); st.fuel = 60; this.onStructures?.(); this.log('The fire catches.', 'good');
        }, can ? undefined : 'Needs 2 sticks and 1 birch bark'));
      } else {
        const rawFish = this.count('fish_raw'), rawMeat = this.count('meat_raw');
        if (rawFish + rawMeat > 0) {
          const kcal = rawFish + rawMeat;
          const mins = Math.max(10, Math.round((kcal / 1000) * (this.has('pan') ? 8 : 15)));
          out.push(this.act('cook', `Cook fish and meat (${kcal.toLocaleString()} cal)`, mins, 1.2, () => {
            // Read what is left now: food can spoil or be stolen while it cooks.
            const fishNow = this.count('fish_raw'), meatNow = this.count('meat_raw');
            const bonus = this.has('pot') ? 1.1 : 1;
            this.s.inv.fish_raw = 0; this.s.inv.meat_raw = 0;
            this.gain('fish_cooked', Math.round(fishNow * bonus));
            this.gain('meat_cooked', Math.round(meatNow * bonus));
            this.comfort('cook', this.has('pan') ? 4 : 2);
            this.log(`Cooked ${(fishNow + meatNow).toLocaleString()} calories of food${bonus > 1 ? ' into a stew' : ''}.`, 'good');
          }));
        }
        if (this.count('flour') > 0) {
          out.push(this.act('bannock', 'Bake bannock (500 cal of flour)', 25, 1.2, () => {
            const k = Math.min(500, this.count('flour'));
            this.s.inv.flour -= k; this.gain('bannock', k); this.morale(3); this.log(`Baked bannock (${k} cal). Smells like home.`, 'good');
          }));
        }
        if (this.has('pot')) {
          const carried = this.count('lakewater') >= 1;
          const byLake = (this.waterNear() !== null && !this.lakeFrozen()) || (this.creekNear() && iceState(this.day) !== 'solid');
          const snow = snowCover(this.day) > 0.2;
          const src = carried ? 'carried' : byLake ? 'lake' : 'snow';
          const label = src === 'carried' ? 'Boil the lake water you carried' : src === 'lake' ? 'Boil lake water (2 L)' : 'Melt and boil snow (2 L)';
          out.push(this.act('boil', label, src === 'snow' ? 40 : 25, 1.2, () => {
            const n = src === 'carried' ? Math.min(2, this.count('lakewater')) : 2;
            if (src === 'carried') this.s.inv.lakewater -= n;
            this.gain('water', n); this.log(`+${n} L of clean water.`);
          }, (carried || byLake || snow) ? (this.count('water') >= 6 ? 'You can only carry 6 L' : undefined) : 'Fill your pot at the lake first'));
        }
        const rack = this.s.structures.find((o) => o.type === 'rack' && o.built && Math.hypot(o.x - st.x, o.y - st.y) <= 3);
        const smokeable = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + this.count(k), 0);
        if (rack && smokeable > 0) {
          out.push(this.act('smoke', `Smoke fish and meat on the rack (${smokeable.toLocaleString()} cal)`, 240, 1.2, () => {
            const fish = this.count('fish_raw') + this.count('fish_cooked');
            const meat = this.count('meat_raw') + this.count('meat_cooked');
            for (const k of ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked']) this.s.inv[k] = 0;
            this.s.inv.fish_dried = (this.s.inv.fish_dried ?? 0) + Math.round(fish * 0.9);
            this.s.inv.meat_dried = (this.s.inv.meat_dried ?? 0) + Math.round(meat * 0.9);
            this.log('Smoked your catch. It will keep through the winter.', 'good');
          }));
        }
        for (const c of ['harmonica', 'cards']) {
          if (this.has(c) && !this.s.dayFlags.used.includes(c)) {
            out.push(this.act(c, c === 'harmonica' ? 'Play the harmonica by the fire' : 'Play solitaire by the fire', 30, 1, () => {
              this.s.dayFlags.used.push(c); this.comfort(c, 8); this.log(c === 'harmonica' ? 'You play every song you know twice.' : 'You win a game of solitaire. Small victories.', 'good');
            }));
          }
        }
      }
    }
    if (st.type === 'snare' || st.type === 'gillnet') {
      const wait = 720 - (this.s.minute - st.lastCheck);
      out.push(this.act('check', `Check the ${st.type === 'snare' ? 'snare' : 'gill net'}`, st.type === 'snare' ? 10 : 30, 1.5, () => {
        st.lastCheck = this.s.minute;
        if (st.type === 'snare') {
          if (this.rng.chance(0.1)) {
            this.s.structures = this.s.structures.filter((x) => x !== st);
            this.onStructures?.();
            this.log(this.day >= 28 && this.rng.chance(0.5) ? 'Wolves tore the snare apart.' : 'The snare is gone, wire and all. Something big pulled it loose.', 'bad');
            return;
          }
          if (this.rng.chance(0.3)) { const k = this.rng.chance(0.7) ? 900 : 300; this.gain('meat_raw', k); this.s.stats.gameCaught++; this.morale(6); this.log(`The snare caught a ${k > 500 ? 'rabbit' : 'squirrel'}! (${k} cal)`, 'good'); this.event(`snared a ${k > 500 ? 'rabbit' : 'squirrel'}`); }
          else this.log('The snare is empty.');
        } else {
          if (this.lakeFrozen()) { this.log('The net is frozen into the ice. It is done for the year.', 'warn'); return; }
          let n = 0;
          for (let i = 0; i < 3; i++) if (this.rng.chance(0.22)) { this.landFish(true); n++; }
          if (!n) this.log('The net is empty.');
          if (this.rng.chance(0.15)) this.wet(20);
        }
      }, wait > 0 ? `Check again in ${Math.ceil(wait / 60)} h` : undefined));
    }
    if (SHELTER_TYPES.includes(st.type) && this.has('journal') && !this.s.dayFlags.used.includes('journal') && this.hour >= 16) {
      out.push(this.act('write', 'Write in your journal', 30, 1, () => {
        this.s.dayFlags.used.push('journal'); this.comfort('journal', 7); this.log('You write about the day and about home. It helps.', 'good');
      }));
    }
    return out;
  }

  private finishBuild(st: Structure) {
    st.built = true;
    const r = recipe(st.type);
    if (st.type === 'campfire') st.fuel = 60;
    st.lastCheck = this.s.minute;
    this.morale(SHELTER_TYPES.includes(st.type) ? 10 : 3);
    if (SHELTER_TYPES.includes(st.type)) this.lift(st.type === 'cabin' ? 4 * 1440 : st.type === 'aframe' ? 2 * 1440 : 1440);
    this.log(`${r.name} finished.`, 'good');
    if (st.type === 'cabin') this.onPublic?.(`finished a log cabin on day ${this.day}`);
    this.event(`built a ${r.name.toLowerCase()}`);
    this.onStructures?.();
  }

  /** Minutes until 7 AM. */
  minutesToMorning(): number {
    const h = this.hour;
    return Math.round(h < 7 ? (7 - h) * 60 : (24 - h + 7) * 60);
  }

  sleepAction(minutes?: number): Action {
    const shelter = this.shelterHere();
    const mins = Math.max(1, minutes ?? (this.hour >= 17 || this.hour < 6 ? this.minutesToMorning() : 180));
    const night = minutes === undefined && (this.hour >= 17 || this.hour < 6);
    return {
      id: 'sleep',
      label: night ? `Sleep until morning${shelter ? '' : ' (no shelter nearby)'}` : `Nap for ${Math.round(mins / 60)} hour${mins >= 120 ? 's' : ''}`,
      minutes: mins,
      activity: 1,
      run: () => {
        if (this.atLimit()) return;
        this.wakeReason = null;
        this.sleepingNow = true;
        const done = this.advance(mins, 1, true);
        this.sleepingNow = false;
        if (this.s.exit) return;
        if (this.wakeReason) this.log(`${this.wakeReason} You slept ${(done / 60).toFixed(1)} hours.`, 'warn');
        else this.log(`You slept ${(done / 60).toFixed(1)} hours.`);
      },
    };
  }

  /** Rough calories you will burn over the next n minutes at rest. */
  burnEstimate(minutes: number, sleeping = true): number {
    const feels = this.feelsLike(sleeping).temp;
    let burn = 2.3 * (sleeping ? 0.85 : 1.1);
    if (feels < 58) burn *= 1 + Math.min(0.8, (58 - feels) * 0.01);
    return Math.round(burn * minutes);
  }

  /** Build options at the player's spot. */
  buildOptions(): Action[] {
    return RECIPES.map((r) => {
      const why = this.buildBlocker(r);
      const first = r.session ? Math.min(r.session, r.minutes) : r.minutes;
      return {
        id: 'build-' + r.type,
        label: r.name,
        minutes: this.dur(first),
        activity: 3,
        disabled: why ?? (this.dur(first) > this.timeLeft() ? 'Not enough time left today (pace limit)' : undefined),
        run: () => {
          if (this.buildBlocker(r) || this.dur(first) > this.timeLeft()) return;
          this.spend(this.costOf(r));
          if (r.type === 'snare') this.s.gear.snarewire--;
          if (r.type === 'gillnet' && this.s.gear.nets > 0) this.s.gear.nets--;
          if (r.type === 'campfire' && this.s.gear.matches > 0) { this.s.gear.matches--; if (this.s.gear.matches === 0) this.log('That was your last match. Back to the ferro rod.', 'warn'); }
          const st: Structure = { id: this.s.nextStructId++, type: r.type, x: this.tx, y: this.ty, progress: 0, built: false, fuel: 0, lastCheck: this.s.minute };
          if (r.type === 'gillnet') { const w = this.waterNear()!; st.x = w.x; st.y = w.y; }
          this.s.structures.push(st);
          this.onStructures?.();
          const want = this.dur(first);
          const done = this.advance(want, 3);
          if (this.s.exit) return;
          st.progress += Math.round(first * (done / want));
          if (st.progress >= r.minutes) this.finishBuild(st);
          else this.log(`Started a ${r.name.toLowerCase()}. ${Math.round((st.progress / r.minutes) * 100)}% done. Keep working on it.`);
          this.onStructures?.();
        },
      };
    });
  }

  buildBlocker(r: Recipe): string | null {
    if (r.needsAny && !r.needsAny.some((k) => this.has(k))) return `Needs: ${r.needsAny.join(' or ')}`;
    if (!this.canAfford(this.costOf(r))) return r.type === 'gillnet' && this.s.gear.nets <= 0 ? 'Your net is gone. Knotting a new one takes 6 cordage' : 'Not enough materials';
    if (r.nearWater && (!this.waterNear() || this.lakeFrozen())) return 'Stand next to open water';
    if (!r.nearWater && !this.canWalk(this.tx, this.ty)) return 'Can\'t build on the ice';
    if (r.type === 'campfire' && this.structuresNear(1).some((s) => s.type === 'campfire')) return 'There is a fire here already';
    if (r.type === 'snare' && this.s.structures.filter((s) => s.type === 'snare').length >= 6) return 'All 6 snares are set';
    if (r.type === 'snare' && this.s.gear.snarewire <= 0) return 'Out of snare wire';
    if (r.type === 'gillnet' && this.s.structures.some((s) => s.type === 'gillnet')) return 'Your net is already set';
    if (SHELTER_TYPES.includes(r.type) && this.structuresNear(1).some((s) => SHELTER_TYPES.includes(s.type))) return 'Too close to another shelter';
    const ws = this.s.structures.find((s) => s.x === this.tx && s.y === this.ty && r.type !== 'campfire');
    if (ws && r.type !== 'gillnet') return `Your ${recipe(ws.type).name.toLowerCase()} is on this spot. Step to an open one`;
    return null;
  }

  /** What a recipe costs right now (a lost gill net must be knotted from cordage). */
  costOf(r: Recipe): Record<string, number> {
    if (r.type === 'gillnet' && this.s.gear.nets <= 0) return { ...r.cost, cordage: 6 };
    return r.cost;
  }

  craftOptions(): Action[] {
    const knife = this.has('knife') || this.has('multitool');
    return [
      this.act('cordage', 'Twist bark cordage (3 bark)', 30, 1.2, () => { this.spend({ bark: 3 }); this.gain('cordage', 1); this.log('+1 cordage.'); }, this.count('bark') < 3 ? 'Needs 3 birch bark' : undefined),
      this.act('paracord', `Cut cordage from your ${this.has('paracord') ? 'paracord' : 'rope'} (${this.s.gear.cord} left)`, 5, 1, () => {
        const n = Math.min(3, this.s.gear.cord);
        this.s.gear.cord -= n; this.gain('cordage', n); this.s.dayFlags.used.push('cut-cord');
        this.log(this.s.gear.cord ? `+${n} cordage.` : `+${n} cordage. That's the last of it.`);
      }, !(this.has('paracord') || this.has('rope')) ? 'Needs paracord or rope' : this.s.gear.cord <= 0 ? 'All used up. Twist bark cordage instead' : this.s.dayFlags.used.includes('cut-cord') ? 'Once a day, to make it last' : undefined),
      this.act('spear', 'Carve a fishing spear', this.has('knife') ? 40 : 60, 1.5, () => { this.spend({ stick: 1 }); this.gain('spear', 1); this.log('Carved a three-pronged fishing spear.'); },
        !knife ? 'Needs a knife or multi-tool' : this.count('stick') < 1 ? 'Needs 1 stick' : this.count('spear') > 0 ? 'You already have one' : undefined),
      this.act('snowshoes', 'Make snowshoes (6 sticks, 2 cordage)', 180, 1.5, () => { this.spend({ stick: 6, cordage: 2 }); this.gain('snowshoes', 1); this.log('Made a pair of snowshoes. Deep snow is easier now.', 'good'); },
        this.count('snowshoes') > 0 ? 'You already have a pair' : !this.canAfford({ stick: 6, cordage: 2 }) ? 'Needs 6 sticks and 2 cordage' : undefined),
    ];
  }

  // ---------- Inventory use ----------

  eat(res: string): void {
    const v = this.s.survivor;
    const have = this.count(res);
    const room = STOMACH_MAX - v.stomach;
    if (have <= 0 || room < 50) { if (room < 50) this.log('You are too full to eat more.'); return; }
    const def = RESOURCES[res];
    if (res === 'flour') { this.log('Flour has to be baked into bannock at a fire.'); return; }
    if (this.s.exit || this.atLimit()) return;
    const k = Math.min(have, 800, room);
    const done = this.advance(10, 1);
    if (this.s.exit) return;
    if (done < 10) { this.log('You ran out of time before finishing.', 'warn'); return; }
    this.s.inv[res] -= k;
    v.stomach += k;
    this.s.stats.kcalEaten += k;
    this.s.dayFlags.kcalEaten += k;
    const hot = ['fish_cooked', 'meat_cooked', 'bannock'].includes(res) && k >= 400;
    const variety = !this.s.dayFlags.used.includes('ate:' + res);
    if (variety) this.s.dayFlags.used.push('ate:' + res);
    this.morale(def.food?.raw ? 0 : (hot ? 3 : 2) + (variety && this.s.dayFlags.used.filter((u) => u.startsWith('ate:')).length >= 2 ? 1 : 0));
    const risk = def.food?.risky ?? 0;
    if (risk && this.rng.chance(risk * (k / 800))) this.sick(res === 'mushrooms' ? 'That mushroom was a mistake. Your gut is churning.' : 'Raw food. Your gut is churning.');
    else this.log(`Ate ${k} calories of ${def.name.toLowerCase()}.`);
    this.s.rng = this.rng.state;
  }

  drink(): void {
    if (this.s.exit || this.atLimit() || this.count('water') < 1) return;
    this.advance(2, 1);
    if (this.s.exit) return;
    this.s.inv.water -= 1;
    this.s.survivor.hydration = Math.min(100, this.s.survivor.hydration + 35);
    this.log('Drank 1 L of clean water.');
  }

  treat(): void {
    const v = this.s.survivor;
    if (this.s.exit || this.atLimit() || !this.canTreat()) return;
    const done = this.advance(15, 1);
    if (this.s.exit || done < 15) return;
    this.s.inv.firstaid -= 1;
    if (v.cut >= 0) { v.cut = -1; this.log('Cleaned and dressed the wound.', 'good'); }
    else if (this.s.frostbite > 0 && v.illnessMin <= 0) {
      this.s.frostbite = Math.max(0, this.s.frostbite - 1440);
      this.log(this.s.frostbite ? 'You rewarm and dress your frostbitten toes. They will need warmth to finish healing.' : 'You dress your toes. The frostbite is healing well.', 'good');
    }
    else { v.illnessMin = Math.floor(v.illnessMin / 3); this.log('Took medicine from the first-aid kit. You feel a bit better.', 'good'); }
  }

  /** Is there anything the first-aid kit can help with? */
  canTreat(): boolean {
    const v = this.s.survivor;
    return this.count('firstaid') >= 1 && (v.cut >= 0 || v.illnessMin > 0 || this.s.frostbite > 0);
  }

  /** Real time ticking while the player walks or stands around. */
  realTick(gameMinutes: number, walking: boolean) {
    this.advance(gameMinutes, walking ? 1.5 : 1.1);
  }
}

function capitalize(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

export { MAP_W, MAP_H, phaseOf, sunTimes, iceState, snowCover, darkness };
