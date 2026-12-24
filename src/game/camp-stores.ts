/**
 * #69 a camp that grows with your stores: a woodpile by the shelter that grows and shrinks with your
 * logs, the smoking rack hung with what you've smoked, a hide stretched to dry after a deer or moose,
 * and fish bones by the fire. The rules behind the look, kept free of Phaser so tests can check them.
 * Looks only: reads the game, never changes it, and never touches the sim's random numbers.
 */
import type { Structure, LogEntry } from '../sim/state';
import { RESOURCES } from '../sim/data';

/** Logs for a small, a middling and a big woodpile. */
export const WOOD_STEPS = [1, 4, 10];
/** Sticks for a few leaning on the pile, and a good bundle. */
export const STICK_STEPS = [1, 6];
/** Calories of smoked food per strip on the rack, and the strips it holds. */
export const RACK_STRIP = 1500;
export const RACK_SLOTS = 6;
/** Bones for one, two and three little piles of fish bones by the fire. */
export const BONE_STEPS = [1, 4, 8];
/** Calories kept for a first bundle on the raised cache, then for each step fuller (#206); and the bundles it shows, bare to full. */
export const CACHE_STEPS = [1, 1500, 4000, 9000, 18000];
export const CACHE_BUNDLES = [0, 1, 2, 4, 6, 9];

const step = (n: number, steps: number[]) => steps.filter((t) => n >= t).length;
export const woodStep = (logs: number) => step(logs, WOOD_STEPS);
export const stickStep = (sticks: number) => step(sticks, STICK_STEPS);
export const boneStep = (bones: number) => step(bones, BONE_STEPS);
export const cacheStep = (kcal: number) => step(kcal, CACHE_STEPS);
/** All the food you have, in calories, whatever it is. */
export const keptFood = (inv: Record<string, number>) => Object.entries(inv).reduce((sum, [k, n]) => sum + (RESOURCES[k]?.food ? n : 0), 0);

/**
 * What hangs on the rack: a strip per RACK_STRIP calories of smoked fish, then of smoked meat, up to
 * RACK_SLOTS. While a batch is smoking, the fresh food on it shows too (at least a few strips).
 */
export function rackLoad(fishDried: number, meatDried: number, smoking: { fish: number; meat: number } | null): { fish: number; meat: number } {
  let fish = Math.min(RACK_SLOTS, Math.ceil(Math.max(0, fishDried) / RACK_STRIP));
  let meat = Math.min(RACK_SLOTS - fish, Math.ceil(Math.max(0, meatDried) / RACK_STRIP));
  if (smoking && fish + meat < 3) {
    const want = Math.min(RACK_SLOTS, Math.max(3, Math.ceil((smoking.fish + smoking.meat) / RACK_STRIP)));
    if (smoking.fish >= smoking.meat) fish = Math.max(fish, want - meat); else meat = Math.max(meat, want - fish);
    fish = Math.min(fish, RACK_SLOTS); meat = Math.min(meat, RACK_SLOTS - fish);
  }
  return { fish, meat };
}

/** The rack's texture for a load: bare, or hung with fish (f) and meat (m) strips. */
export const rackKey = (load: { fish: number; meat: number }) => (load.fish + load.meat ? `rack_${load.fish}${load.meat}` : 'rack_bare');

/** The big animal you last took down, from the log ('moose' or 'deer'), if it's still in it. */
export function lastBigGame(log: LogEntry[]): 'moose' | 'deer' | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const m = /^You took down a (moose|deer)!/.exec(log[i].text);
    if (m) return m[1] as 'moose' | 'deer';
    if (/^A bull answered/.test(log[i].text)) return 'moose'; // the horn (src/sim/country.ts)
  }
  return null;
}

const SHELTER = new Set(['cabin', 'aframe', 'quinzhee', 'debris', 'leanto']);
/** Tiles round a shelter or fire to try, in order: beside it, then the corners in front, then further. */
const AROUND: [number, number][] = [[1, 0], [-1, 0], [1, 1], [-1, 1], [2, 0], [-2, 0], [0, 2], [2, 1], [-2, 1], [1, -1], [-1, -1]];

export interface StoreSpots {
  /** The shelter (or fire) the stores sit by. */
  home: { x: number; y: number } | null;
  wood: { x: number; y: number } | null;
  hide: { x: number; y: number } | null;
}

/**
 * Where the stores go: by the nearest built shelter to you (or fire, if you have no shelter), on the
 * first free tiles beside it. `free` says a tile is open land with nothing on it.
 */
export function storeSpots(structures: Structure[], px: number, py: number, reach: number, free: (x: number, y: number) => boolean): StoreSpots {
  const built = structures.filter((st) => st.built);
  const near = (types: (t: string) => boolean) => {
    let best: Structure | null = null, bd = reach;
    for (const st of built) {
      if (!types(st.type)) continue;
      const d = Math.hypot(st.x + 0.5 - px, st.y + 0.5 - py);
      if (d < bd) { bd = d; best = st; }
    }
    return best;
  };
  const home = near((t) => SHELTER.has(t)) ?? near((t) => t === 'campfire');
  if (!home) return { home: null, wood: null, hide: null };
  const taken = new Set(built.map((st) => `${st.x},${st.y}`));
  const spots: { x: number; y: number }[] = [];
  for (const [dx, dy] of AROUND) {
    const x = home.x + dx, y = home.y + dy;
    if (taken.has(`${x},${y}`) || !free(x, y)) continue;
    spots.push({ x, y });
    if (spots.length === 2) break;
  }
  return { home: { x: home.x, y: home.y }, wood: spots[0] ?? null, hide: spots[1] ?? null };
}
