/**
 * Save-game state: types, new games, save migration and shared constants.
 * The rules that change this state live in game.ts (the Game class).
 */
import type { Raider } from './raiders';
import type { Quarry, Shot } from './hunting';
import { hash2 } from './rng';
import { World, generateWorld, WORLD_GEN } from './world';
import { RATION_KCAL, StructureType } from './data';
import { FILM, QUIVER } from './balance';
import type { Stray } from './arrows';
import type { Heap } from './load';
import type { Sighting, Photo } from './camera';
import { SIM_VERSION } from './version';
import type { YardState } from './yard';
import type { Broke, MindState } from './mind';
import type { AloneState } from './alone';

export const SAVE_VERSION = 3;
export const START_MINUTE = 8 * 60; // Day 1, 8:00 AM
export const STOMACH_MAX = 3500;
export const KCAL_PER_LB = 3500;

export type ExitKind = 'medical' | 'evac' | 'won';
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
  /** Vitamin C stores, 0-100 (#39). Older saves get 100. */
  vitC?: number;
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
  /** Campfire: minutes the coals stay hot after the flames die. */
  coals?: number;
  /** Campfire: how many of its minutes of fuel are green spruce and green birch (#291), and the minute it was last lit from cold. */
  wetSpruce?: number;
  wetBirch?: number;
  lit?: number;
  /** Campfire: it burns fierce until this minute: fresh wood on it, and nobody has damped it down (#298). */
  fierce?: number;
  /** Cabin: tar in its chimney, 0..100 (#298); how much of that you've noticed; the minute the chimney began to roar; and to burn. */
  tar?: number;
  sooty?: number;
  rumble?: number;
  flue?: number;
  /** Cabin: its roof is scorched round the chimney, till it's next seen to. */
  scorched?: boolean;
  /** A-frame/cabin: snow load and gaps in the chinking, 0..100. */
  wear?: number;
  /** Cabin: its door is shut (#245). Left alone, it stands open. */
  doorShut?: boolean;
  /** Cabin: how stale and smoky the air is, 0..1: it thickens while the door is shut on a fire, and clears once it's open (#268). */
  stale?: number;
  /** Shelter lashed down with cordage against storms, or with rawhide (#296). */
  lashed?: boolean;
  rawhide?: boolean;
  /** A-frame/debris hut: your tarp is stretched over the roof (review #3). */
  tarped?: boolean;
  /** A-frame/cabin: holds the fire's heat until this minute. */
  warmUntil?: number;
  /** Shelter: site costs you've already felt once and been told about (#47): 'draft', 'damp'. */
  felt?: string[];
  /** Gill net: weed and slime that cut the catch until it's mended. */
  foul?: number;
  /** Snare: baited for the next check. */
  baited?: boolean;
  /** Snare: twisted cord, not wire (deep winter, step 2). */
  cord?: boolean;
  /** Snare, wrecked: its wire is still there, twisted into a snarl (#272). */
  bent?: boolean;
  /** Snare: a marten got to the catch (#100): fur and wire at the next check. */
  robbed?: boolean;
  /** Tip-up: set with a bone hook (#46). */
  bone?: boolean;
  /** Tip-ups: the minute a fish takes the bait (the flag goes up), or null if none will this time. */
  biteAt?: number | null;
  /** Snares and nets: what the last check found. */
  result?: 'empty' | 'caught' | 'lost';
  /** Quinzhee (#13): the heap is settling until this minute; then it can be hollowed out. */
  settleAt?: number;
  /** Quinzhee: an air hole is poked through the roof (snow drifts it shut). */
  vented?: boolean;
  /** Debris hut, A-frame, cabin: a heavy hide hangs over the way in (#296). */
  curtain?: boolean;
}

/** What's left of a big-game kill at the place it fell. */
export interface Carcass {
  x: number; y: number; kcal: number; kind: string;
  /** #295: when it went down (runs from before then have none); lying there whole, still to be dressed; its hide still on it (#296); and you've caught the smell of it turning. */
  at?: number; whole?: boolean; hide?: boolean; smelt?: boolean;
}

export interface LogEntry { minute: number; text: string; tone?: 'good' | 'bad' | 'warn' | 'radio' | 'medic' }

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
  /** #145: trees you've blazed (object ids), cleared if the tree comes down. */
  blazed?: number[];
  structures: Structure[];
  nextStructId: number;
  iceHoles: number[];
  /** When each ice hole (by tile) was last opened or used: in the deep cold an idle one skins over. */
  iceUsed?: Record<number, number>;
  /** How fouled a net you pulled up was (it keeps its weed and slime until mended or set again). */
  netFoul?: number;
  log: LogEntry[];
  journal: { day: number; text: string }[];
  stats: Stats;
  survivor: Survivor;
  exit: Exit | null;
  rng: number;
  lastDay: number;
  /** workMin: minutes of work, camp chores or walking (#106); fireEve: minutes by a fire from 6 PM (#48 long nights). */
  dayFlags: { day: number; used: string[]; kcalEaten: number; events: string[]; reps?: Record<string, number>; fatKcal?: number; workMin?: number; fireEve?: number; fam?: Record<string, number>; /** Out of sight of camp (minutes awake), new squares of country walked into, and what broke the run at camp (mind.ts). */ away?: number; fresh?: number; got?: Broke };
  realMsPlayed: number;
  /** Online challenge code, if this run is part of one. */
  challenge?: string;
  /**
   * #117: the challenge's rules. Absent = standard (luck alone never ends a run). 'wild' only ever comes from
   * the challenge row: the UI and the verifier overwrite whatever a save says. Practice is always standard.
   */
  mode?: 'standard' | 'wild';
  /** #117 twist the host picked for the challenge (absent = none). Like mode, only the challenge row decides it. */
  twist?: Twist;
  /** #117 wild only: a personal misfortune on its way (it ends the run at `at`), and today's bad-luck days. */
  misfortune?: { kind: 'appendix' | 'sepsis'; at: number } | null;
  /** How often each comfort has been used (they wear thin). */
  comfortUses: Record<string, number>;
  /** Consumable gear: matches, hooks, snare wire. */
  gear: Record<string, number>;
  /** Minutes spent at rock-bottom morale. */
  despairMin: number;
  /** Minutes of healing frostbite still needs (0 = none). */
  frostbite: number;
  lastCheckinDay: number;
  /** Day of the next scheduled medic check-in (3-5 days apart, not predictable). */
  nextCheckinDay?: number;
  /** Minutes of lifted spirits after a big win; isolation bites less meanwhile. */
  resolveMin: number;
  /** The ground you've seen: one character per 4x4-tile chunk, '1' once seen. Taps and walks only reach seen ground. */
  explored?: string;
  /** Days in a row of snow or blizzard (cabin fever). */
  stormDays?: number;
  /** Minutes until a burn has healed. */
  burnMin?: number;
  /** Shared-luck attempt counters for today (issue #14): same seed, place and attempt = same result for everyone. */
  luck?: Record<string, number>;
  /** Day of an extra medic check-in called after a warning (never the same minute as the warning). */
  pendingCheckinDay?: number;
  /** #99: the minute today's medic check-in is due (0 = none booked). Booked at the day change, never shown. */
  checkinAt?: number;
  /** #99: today's booked check-in is the extra one called after a warning. */
  checkinExtra?: boolean;
  /** #100: a marten, wolverine or wolves that have found something you left out (sign first, then a loss). */
  raider?: Raider | null;
  /** Calories eaten yesterday (a well-fed day eases hunger fatigue). */
  yesterdayKcal?: number;
  /** A big-game kill still lying in the woods. */
  carcass?: Carcass | null;
  /** Fresh tracks you last noticed: fog chunk and day. */
  tracks?: { chunk: number; day: number } | null;
  /** Game is spooked by your noise until this minute (felling trees, chopping). */
  noiseUntil?: number;
  /** When you last played the harmonica: the bear keeps away for a while after. */
  musicAt?: number;
  /** Which world generator this run's map comes from (#41). Saves from before it are 1 (96×96). */
  worldGen?: number;
  /** Days in a row eating plenty but too little fat (#40). */
  leanDays?: number;
  /** On the lake ice since you last stood on land: only picks the "groans again" note. */
  iceOuting?: boolean;
  /** The day the free thin-ice warning step was used (#44: one per in-game day, not one per outing). */
  iceFreeDay?: number;
  /** The creeks' thin ice: the day it last warned you, and the tiles you've gone through that day (see brokenCreek). */
  creek?: { day: number; broke: number[] };
  /**
   * Replay log: every input from outside the sim, in order, so the server can re-run the game
   * and check the result. Only runs started with logging have one (older saves can't be checked).
   */
  inputs?: Input[];
  /** When each field remedy was last used (issue #16: once per 12 h each). */
  remedyAt?: Record<string, number>;
  /** Camera (gameplay #6): shots left, what's in view, and the album. */
  film?: number;
  sighting?: Sighting | null;
  photos?: Photo[];
  /** How many inputs the server has (online runs). */
  inputsSent?: number;
  /** #77: coat open for hard work (closed when absent). Sleeping, you always do it up. */
  coatOpen?: boolean;
  /** #81: minutes of snow glare today (strong ground counts more), and minutes of snow blindness left. */
  glare?: number;
  snowBlindMin?: number;
  /** #104: how packed your path is on each tile you've walked in snow (tile index -> 1..TRAIL_MAX). */
  trail?: Record<number, number>;
  /** #72: the fat lamp burns until this minute. */
  lampUntil?: number;
  /** #56: calories by kind of food on each of the last few days, and the kind you're sick of (if any). */
  diet?: Record<string, number>[];
  boredOf?: string | null;
  /** #24: beaver taken from your lodge, and the wire set on it. */
  beaver?: { taken: number; wire: { lastCheck: number } | null };
  /** #41: the moose the wolves pulled down, while there's something left on it. */
  wolfKill?: { x: number; y: number; kcal: number; day: number } | null;
  /** #89: pieces carved on long evenings, in the order finished, and the one under the knife. */
  carved?: string[];
  carving?: { piece: string; evenings: number } | null;
  /** Deep winter: what you've seen of the moose yard, and what they know of you. */
  yard?: YardState;
  /** Deep winter, step 3: days shut in at camp, and where you have walked (mind.ts). A run saved before it has none till its next step. */
  mind?: MindState;
  /** Deep winter: where hares were caught lately (tile and day): that ground is thinned out for a while. */
  caught?: [x: number, y: number, day: number][];
  /** Deep winter: evenings of work in the toboggan so far. */
  sled?: number;
  /** #270: the ice hole you last fished at, until when, and for how many spells on end before that one. */
  sit?: { hole: number; until: number; n: number };
  /** #286, #288: the dreams you've had and the words you've lost (alone.ts). */
  alone?: AloneState;
  /** #291: green logs drying in the stack: [spruce or birch, the day they were felled, how many]. */
  drying?: [kind: 'green_spruce' | 'green_birch', day: number, n: number][];
  /** #290: arrows you know are lying out there. */
  strays?: Stray[];
  /** #295: where you dressed a kill, and the day: what's left there smells for a few days. */
  guts?: { x: number; y: number; day: number } | null;
  /** #296: a hare or a beaver you could skin yet; how far the raw hides have turned (days of mild air); and the hides on the frame. */
  unskinned?: { what: 'hare' | 'beaver'; day: number } | null;
  hideTurn?: number;
  frame?: { hide: number; pelt: number; /** Sessions of smoking. */ done: number; /** The last day you worked on it. */ day: number; x: number; y: number; /** It has gone stiff once already. */ stiff?: true } | null;
  /** #293: the place your things are set down round you (null: they're on your back), what of yours lies elsewhere, and what you've made up your mind to carry off. */
  at?: { x: number; y: number; kept?: true } | null;
  heaps?: Heap[];
  heft?: 'gear' | 'wood';
  /** #294: how far your stores have frozen, 0..1; what's thawing inside your coat; and how long a cracked tooth will go on hurting. */
  frost?: number;
  tucked?: { res: string; n: number; till: number } | null;
  toothMin?: number;
  /** #292: wet things by a fierce fire: they scorch if they're still there at this minute, or they hang well back. */
  dry?: { till?: number; back?: true } | null;
  /** The minute you were last busy with a job until: nothing sudden starts before then (#298). */
  busyTill?: number;
  /** Hands-on hunting: the animal in front of you, till you shoot or it goes. */
  quarry?: Quarry | null;
}

/** One recorded input. Positions are where the player stood. */
export type Input =
  | ['t', number, 0 | 1, number, number]   // real time passing: minutes, walking, x, y
  | ['e', number, number, number, number]  // stepped onto tile x, y from position x, y
  | ['a', string, string, number, number]  // ran the action with this id and label at x, y
  | ['b', string, number, number]          // started building this recipe at x, y
  | ['s', number | null, number, number]   // slept (minutes, or null = until morning) at x, y
  | ['f', string, number, number]          // ate this food at x, y
  | ['d', number, number]                  // drank at x, y
  | ['m', number, number]                  // used the first-aid kit at x, y
  | ['h', string, string, number, number]  // set out on the hunt with this id and label, to take the shot by hand, at x, y
  | ['z', Shot | null, number, number]     // loosed at the animal (or let it go) at x, y
  | ['l', string, string]                  // left the challenge from outside (won, or the deadline)
  | ['v', number];                         // rules version: the one the run started on (first input), or an update it was carried across

/** Fills in fields added after a save was made (no version bump needed). */
export function fillDefaults(s: GameState) {
  const g = s.gear;
  g.edge ??= 100; // axe/saw/hatchet sharpness, %
  g.tarp ??= s.kit.includes('tarp') ? 100 : 0; // tarp condition, %
  g.tarpMax ??= 100; // the most a patch can bring it back to (#30)
  g.bonehooks ??= 0; // carved bone hooks (#46)
  g.rod ??= 100; // #297: what's left of the ferro rod, %
  g.rod2 ??= s.kit.includes('ferro2') ? 100 : 0;
  g.arrows ??= s.kit.includes('bow') ? QUIVER : 0; // #290
  g.rough ??= 0; g.heads ??= 0;
  g.coat ??= 100; g.boots ??= 100; g.mitts ??= 100; // #292: what's left of what you stand up in, %
  s.explored ??= '';
  s.film ??= FILM;
  s.remedyAt ??= {};
  s.sighting ??= null;
  s.photos ??= [];
  s.stormDays ??= 0;
  s.burnMin ??= 0;
  s.nextCheckinDay ??= s.lastCheckinDay + 4;
  g.salt ??= s.kit.includes('salt') ? SALT_CURES : 0;
  s.luck ??= {};
  s.pendingCheckinDay ??= 0;
  s.checkinAt ??= 0;
  s.checkinExtra ??= false;
  s.raider ??= null;
  s.yesterdayKcal ??= 0;
  s.carcass ??= null;
  s.tracks ??= null;
  s.noiseUntil ??= 0;
  s.survivor.vitC ??= 100;
  s.worldGen ??= 1; // runs from before #41 stay on the 96×96 world
  s.leanDays ??= 0;
  if (!s.iceUsed) { s.iceUsed = {}; for (const h of s.iceHoles) s.iceUsed[h] = s.minute; }
  g.spray ??= s.kit.includes('spray') ? 1 : 0; // #58 bear spray: one can
  s.trail ??= {};
  // Before v30 a job that ran over midnight could leave you with less than none. A load isn't in the run's log, so this is
  // only right because no run since can (tests/fuzz.test.ts): on rules that can, it would part a run from its replay.
  for (const k in s.inv) if (!(s.inv[k] >= 0)) s.inv[k] = 0;
  // Before v35 salted fish and meat were one stack, as fat as half of each (#267). No run since has it.
  if (s.inv.salted) { const fish = Math.round(s.inv.salted / 2); s.inv.fish_salted = (s.inv.fish_salted ?? 0) + fish; s.inv.meat_salted = (s.inv.meat_salted ?? 0) + s.inv.salted - fish; }
  delete s.inv.salted;
}
/** Salt-cure batches in the bag of salt. */
export const SALT_CURES = 8;
export const FOG_CHUNK = 4;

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
    // A net already in the water uses up the one you brought.
    g.nets ??= s.structures?.some((st) => st.type === 'gillnet') ? 0 : fresh.nets;
    s.version = 3;
  }
  return s as GameState;
}

function startingGear(kit: string[]): Record<string, number> {
  return {
    matches: kit.includes('matches') ? 30 : 0, hooks: kit.includes('line') ? 10 : 0, snarewire: kit.includes('snare') ? 8 : 0,
    // Cordage you can still cut from paracord or rope.
    cord: (kit.includes('paracord') ? 24 : 0) + (kit.includes('rope') ? 40 : 0),
    nets: kit.includes('net') ? 1 : 0,
    edge: 100,
    tarp: kit.includes('tarp') ? 100 : 0,
    tarpMax: 100,
    bonehooks: 0,
    rod: 100, coat: 100, boots: 100, mitts: 100,
    arrows: kit.includes('bow') ? QUIVER : 0, rough: 0, heads: 0,
    rod2: kit.includes('ferro2') ? 100 : 0,
    salt: kit.includes('salt') ? SALT_CURES : 0,
    spray: kit.includes('spray') ? 1 : 0,
  };
}

export interface Action {
  id: string;
  label: string;
  minutes: number;
  activity: number;
  disabled?: string;
  run: () => void;
  /** The job itself, as it was when this list was made. Only Game.perform() calls it, on a list made that moment. */
  go?: () => void;
  /** Looks only (#66): the tool in hand and the object worked on. Never part of a replay. */
  tool?: string;
  target?: { x: number; y: number };
  /** UI only: the world object (id) or structure (id) this action is about, for tap-to-act menus. */
  obj?: number;
  st?: number;
  /** UI only: a gather from the ground you stand on (moss), for the menu of a tapped moss clump (#115). */
  ground?: boolean;
  /** UI only: about the beaver lodge or the wolf kill (#24, #41), for the menu of a tapped lodge or kill. */
  place?: 'lodge' | 'kill';
}

export type Activity = number; // 1 rest, 1.5 walk, 2 light work, 3 hard work

/** #117 challenge twists: a hard winter (the season runs a week early), a lean year (less game), a light pack (7 kit items). */
export type Twist = 'hard' | 'lean' | 'light';
export const TWISTS: readonly Twist[] = ['hard', 'lean', 'light'];
export function isTwist(t: unknown): t is Twist { return typeof t === 'string' && (TWISTS as readonly string[]).includes(t); }

export function newGame(seedText: string, slot: number, kit: string[], name = 'You', mode?: 'standard' | 'wild', twist?: Twist | null): GameState {
  const seed = hashSeed(seedText);
  const world = worldFor(seed, WORLD_GEN);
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
      cut: -1, sprainMin: 0, illnessMin: 0, hypoMin: 0, dehydMin: 0, vitC: 100, warned: {},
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
    nextCheckinDay: 5,
    resolveMin: 0,
    leanDays: 0,
    explored: '',
    stormDays: 0,
    mind: { shut: 0, been: '' },
    heaps: [],
    burnMin: 0,
    inputs: [['v', SIM_VERSION]],
    worldGen: WORLD_GEN,
    ...(mode === 'wild' ? { mode } : {}),
    ...(isTwist(twist) ? { twist } : {}),
  };
}

export function hashSeed(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Worlds by seed and generation (#41): a run keeps the world it started on. */
const worldCache = new Map<string, World>();
export function worldFor(seed: number, gen: number): World {
  const key = `${seed}:${gen}`;
  let w = worldCache.get(key);
  if (!w) { w = generateWorld(seed, gen); worldCache.set(key, w); }
  return w;
}
