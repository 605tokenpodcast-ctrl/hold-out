/**
 * #91: your fire's smoke rises above the canopy and shows you the way home. A burning fire puts up a
 * tall, soft column (thick on fresh logs, a wisp on coals, nothing when cold) leaning downwind. It
 * is drawn above every tree, so it shows from far off through timber, and a fire just off the screen
 * still shows its plume as a faint smudge at the screen's edge on that side. Night and a blizzard
 * hide it: you learn to head home before dark. No marker, no arrow: just smoke.
 *
 * Phaser-free, so tests can check it.
 */
import type { Weather } from '../sim/climate';
import type { FireLook } from './fire-look';

/** Puffs in a column, and how high the column climbs (world px, screen height after lift). */
export const PLUME_PUFFS = 10;
export const PLUME_HIGH = 4.2 * 16;
/** Seconds for one puff to climb the column. */
export const PLUME_RISE = 9;

export interface Plume {
  /** 0..1: how thick the smoke is (0 = none to draw). */
  thick: number;
  /** World px it climbs (screen height). */
  high: number;
  /** Lean per px of climb, west (negative x) with the wind from the east (#47). */
  lean: number;
}

/** The plume for a fire this size, in this weather and light. `hard`: the still air of a cold spell (winter-look.ts), when it stands straight up. */
export function plumeFor(look: FireLook, burning: boolean, weather: Weather, dark: number, hard = 0): Plume {
  if (!look.smokeA || weather === 'blizzard') return { thick: 0, high: 0, lean: 0 };
  // Seen against the sky: fades out as the light goes (a dark column on a dark sky is nothing).
  const light = Math.max(0, Math.min(1, (0.62 - dark) / 0.32));
  const base = burning ? look.smokeA / 0.34 : 0.35; // smokeA: 0.18 (low) .. 0.34 (fresh logs); coals a wisp
  const thick = Math.round(Math.min(1, base) * light * 20) / 20;
  const wind = (weather === 'wind' ? 0.9 : weather === 'snow' || weather === 'rain' ? 0.45 : 0.22) * (1 - 0.85 * hard);
  return { thick, high: PLUME_HIGH * (burning ? 0.7 + 0.3 * Math.min(1, look.smokeEnd / 0.8) : 0.55) * (1 + 0.35 * hard), lean: -wind };
}

/** Puff i of a plume at time t (s): its climb 0..1, offset from the fire (world px, up is -y before lift), size and alpha. */
export function plumePuff(p: Plume, i: number, t: number): { k: number; dx: number; up: number; size: number; alpha: number } {
  const k = ((t / PLUME_RISE + i / PLUME_PUFFS) % 1 + 1) % 1;
  const up = p.high * k;
  // The column bends over as it rises: little lean low down, more up high.
  const dx = p.lean * up * (0.35 + 0.65 * k) + Math.sin(t * 0.4 + i * 1.7) * 2 * k;
  const size = 1.4 + 4 * k; // in puff textures (8 world px): soft, so drawn big
  // Dense low down, thinning as it climbs, but still there above the trees: that's the part you see from afar.
  const alpha = p.thick * 0.8 * Math.min(1, k / 0.08) * (1 - k) ** 0.6;
  return { k, dx, up, size, alpha };
}

/** How far past the screen's edge (world px) a plume still shows as a smudge: ~22 tiles. */
export const PLUME_REACH = 22 * 16;

/**
 * A fire's plume seen from where the camera is: drawn in place if its column is near the screen,
 * or, up to PLUME_REACH past the edge, as a faint smudge pinned just inside the edge on its side.
 * View in world px. A phone held upright sees few tiles across, so the reach is in tiles, not screens.
 */
export function plumeSeen(fx: number, fy: number, high: number, view: { x: number; y: number; width: number; height: number }):
  { mode: 'in' | 'edge' | 'none'; x: number; y: number; fade: number } {
  const top = fy - high * 0.7; // where most of the column shows
  const inX = fx >= view.x - 24 && fx <= view.x + view.width + 24, inY = top <= view.y + view.height + 24 && fy >= view.y - 24;
  if (inX && inY) return { mode: 'in', x: fx, y: fy, fade: 1 };
  const hw = view.width / 2, hh = view.height / 2, cx = view.x + hw, cy = view.y + hh;
  const ox = fx - cx, oy = top - cy;
  const off = Math.hypot(Math.max(0, Math.abs(ox) - hw), Math.max(0, Math.abs(oy) - hh));
  if (off > PLUME_REACH) return { mode: 'none', x: 0, y: 0, fade: 0 };
  // Pinned just inside the edge on its side, fading as it gets further off.
  const m = 0.88 / Math.max(Math.abs(ox) / hw, Math.abs(oy) / hh);
  const fade = Math.round(Math.min(1, (PLUME_REACH - off) / (PLUME_REACH * 0.5)) * 0.7 * 20) / 20;
  return { mode: 'edge', x: cx + ox * m, y: cy + oy * m, fade };
}
