/**
 * Which picture a camp structure shows, from the state the sim already keeps (#56, #57). Phaser-free
 * so tests can check it. Looks only: reads the sim, never writes it, and never shows anything the
 * sim hasn't decided yet (a snare's catch is rolled when you check it, so it isn't drawn).
 */
import type { Structure } from '../sim/state';
import type { StructureType } from '../sim/data';
import { recipe } from '../sim/data';
import { SAG_MEND_FROM } from '../sim/balance';

export interface ShelterLook {
  /** Snow on the roof: 0 none, 1 a cap, 2 thick, 3 heavy and sagging. */
  snow: 0 | 1 | 2 | 3;
  /** Worn: gaps in the thatch or chinking. */
  gaps: boolean;
  /** A tarp pulled over the roof. */
  tarp: boolean;
  /** Lashed down with cord at the corners. */
  lashed: boolean;
}

/** Shelters whose wear, snow, tarp and lashing show from outside. */
export const WEATHERED: StructureType[] = ['debris', 'aframe', 'cabin'];
/** Shelters drawn in build stages while they're going up (or after a storm wrecked them). */
export const STAGED: StructureType[] = ['leanto', 'debris', 'aframe', 'quinzhee', 'cabin'];

/**
 * Snow load follows the wear the sim piles on in snowy weeks; worn past half, gaps show. The
 * roof is clean again after upkeep (wear back to 0), though new snow still caps it.
 */
export function shelterLook(st: Structure, snowCover: number): ShelterLook {
  const wear = st.wear ?? 0;
  const snowy = snowCover > 0.4;
  return {
    snow: !snowy ? 0 : wear < 25 ? 1 : wear < 60 ? 2 : 3,
    gaps: wear >= 50,
    tarp: !!st.tarped,
    lashed: !!st.lashed,
  };
}

/** Texture keys made on demand by ensureStructTexture: a build stage, or a weathered shelter's look. */
export const STAGE_KEY = /^(leanto|debris|aframe|quinzhee|cabin)_stage([012])$/;
export const LOOK_KEY = /^(debris|aframe|cabin)_s([0-3])g([01])t([01])l([01])$/;

export function shelterKey(type: StructureType, l: ShelterLook): string {
  return `${type}_s${l.snow}g${+l.gaps}t${+l.tarp}l${+l.lashed}`;
}

/** 0: poles only, 1: half-walled, 2: nearly roofed. A storm-wrecked shelter keeps half its work. */
export function buildStage(st: Structure): 0 | 1 | 2 {
  const f = st.progress / Math.max(1, recipe(st.type).minutes);
  return f < 0.34 ? 0 : f < 0.67 ? 1 : 2;
}

/** Snares and nets: lost, baited, fouled or locked in the ice. */
export function trapKey(st: Structure, frozen: boolean): string | null {
  if (st.type === 'snare') return `snare${st.cord ? '_cord' : ''}${st.result === 'lost' ? '_lost' : st.baited ? '_bait' : ''}`;
  if (st.type === 'gillnet') {
    if (frozen) return 'gillnet_ice';
    const f = st.foul ?? 0;
    return f >= 3 ? 'gillnet_foul2' : f >= 1 ? 'gillnet_foul1' : 'gillnet';
  }
  return null;
}

/** The texture for a structure, or null to keep the drawing code's own pick (fires, tip-ups...). */
export function structKey(st: Structure, snowCover: number, frozen: boolean): string | null {
  if (!st.built) return STAGED.includes(st.type) ? `${st.type}_stage${buildStage(st)}` : 'frame';
  if (WEATHERED.includes(st.type)) return shelterKey(st.type, shelterLook(st, snowCover));
  // #13: the air hole shows; and so does a roof the thaw has let down, till fresh snow is heaped on it.
  if (st.type === 'quinzhee') return `quinzhee${st.vented ? '_vent' : ''}${(st.wear ?? 0) >= SAG_MEND_FROM ? '_sag' : ''}`;
  return trapKey(st, frozen);
}
