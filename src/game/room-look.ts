/**
 * #68 the warmth and the damp you can see inside a shelter. The room holds the fire's heat for a
 * while after it dies (the sim's `warmUntil`); as that runs out, frost feathers creep in from the
 * walls, the light goes blue-grey and your breath shows. On damp ground (the sim's `groundDamp`)
 * the floor has dark wet patches, the walls bead, and the roof drips in the rain.
 *
 * Looks only, and free of Phaser so tests can check the rules. Nothing here touches the sim or its
 * random numbers.
 */
import { COAL_MIN, THAW_DRIPS } from '../sim/balance';
import type { Structure } from '../sim/state';

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Frost starts this long (game minutes) before the held heat is gone... */
export const FROST_LEAD = 45;
/** ...and is at its thickest this long after. */
export const FROST_FULL = 75;

/** What the room knows about its fire and its heat. `hold` is the shelter's heat hold in minutes (null: it holds none). */
export interface Heat {
  burning: boolean;
  hold: number | null;
  warmUntil?: number;
  /** Minutes of hot coals left once the flames are out (the sim counts them down from COAL_MIN). */
  coals?: number;
  minute: number;
  /** How hard the cold before dawn is on it, 0..1 (#269). */
  bite?: number;
}

/** How much of the fire's heat the room still holds: 1 with a fire going, falling to 0 as `warmUntil` runs out. */
export function warmth(h: Heat): number {
  if (h.burning) return 1;
  if (!h.hold || !h.warmUntil) return 0;
  return clamp((h.warmUntil - h.minute) / h.hold);
}

/**
 * Frost on the walls, 0..1. None while a fire burns or above freezing. In a shelter that holds heat
 * it creeps in from FROST_LEAD minutes before `warmUntil` and is full FROST_FULL minutes after, so an
 * A-frame frosts up within two hours of the fire dying and a cabin a few hours later. A hut that holds
 * no heat frosts up as its coals cool. Colder air, thicker frost, and in the bitterest hours before dawn
 * it gets into a cabin early, and a little of it even past a burning fire (#269).
 */
export function frostLevel(h: Heat, air: number): number {
  const cold = clamp((32 - air) / 10), bite = h.bite ?? 0;
  if (h.burning) return bite * cold;
  if (cold <= 0) return 0;
  let creep: number;
  if (h.hold && h.warmUntil) creep = clamp((h.minute - (h.warmUntil - FROST_LEAD)) / (FROST_LEAD + FROST_FULL));
  else if ((h.coals ?? 0) > 0) creep = clamp((COAL_MIN - (h.coals ?? 0) - 15) / 60);
  else creep = 1;
  return Math.max(creep, bite) * cold;
}

/** The frost comes in rings from the walls: how strong each of the three is at a frost level. */
export function frostRings(level: number): [number, number, number] {
  const ring = (k: number) => clamp((level - k * 0.25) / 0.5);
  return [ring(0), ring(1), ring(2)];
}

/** The air in the room (°F) for breath you can see: the fire's heat, or what's left of it. */
export function roomAir(air: number, warm: number): number {
  return air + 40 * warm;
}

/** The light in the room, as a multiplier on its colour: amber when it's warm, blue-grey when the frost is in. */
export function roomTone(warm: number, frost: number): [number, number, number] {
  const w = clamp(warm) * 0.8, f = clamp(frost);
  const mix = (a: number, b: number, c: number) => (1 + (a - 1) * w) * (1 + (b - 1) * f) * c;
  return [mix(1.06, 0.8, 1), mix(1.0, 0.88, 1), mix(0.86, 1.04, 1)];
}

/** Dark wet patches on the floor: none on firm ground, up to three on a sodden one. */
export function wetPatches(damp: number): number {
  return damp > 0.3 ? Math.max(1, Math.round(clamp(damp) * 3)) : 0;
}

/** #98: snow lying on the roof is melting: a thaw day with snow on the ground. */
export const thawing = (airF: number, snowCover: number) => airF > THAW_DRIPS && snowCover > 0.1;

/**
 * The roof drips on a damp site (0.5 and up): in the rain, in a thaw, and in snow once the room is
 * warm enough to melt it. A dry site doesn't. #98: the one rule for what you see and what you hear.
 */
export function dripping(damp: number, weather: string, warm: number, thaw = false): boolean {
  if (damp < 0.5) return false;
  return weather === 'rain' || thaw || (weather === 'snow' && warm > 0.3);
}

/** What roomHeat needs from the game (Game fits). */
export interface HeatWorld {
  s: { structures: Structure[]; minute: number };
  coverFor(f: Structure): Structure | null | undefined;
  heatHold(st: Structure): [number, number] | null | undefined;
  dawnBite?(st: Structure): number;
}
/** The shelter's fire and held heat, for warmth() and frostLevel(): the same for the room you see and the drips you hear. */
export function roomHeat(g: HeatWorld, st: Structure): Heat {
  const f = g.s.structures.find((x) => x.type === 'campfire' && x.built && g.coverFor(x)?.id === st.id) ?? null;
  const hold = g.heatHold(st);
  return { burning: !!f && f.fuel > 0, hold: hold ? hold[0] : null, warmUntil: st.warmUntil, coals: f?.coals, minute: g.s.minute, bite: g.dawnBite?.(st) };
}

/** Water pools on the floor of a sodden site in the rain. */
export function puddle(damp: number, weather: string): boolean {
  return damp >= 0.75 && weather === 'rain';
}

/** Seconds to the next drip from one spot: wetter ground, quicker drips. */
export function dripGap(damp: number, rand: number): number {
  return (damp >= 1 ? 0.7 : 1.3) + rand * 1.4;
}

/** Wood smoke hangs under the roof of a debris hut with a fire in it: how thick (0..1). */
export function smokeHaze(kind: string, burning: boolean, smokeA: number): number {
  return kind === 'debris' && burning ? clamp(0.6 + smokeA) : 0;
}
