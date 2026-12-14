/** World pixels per map tile. */
export const TS = 16;

const LOWRES_KEY = 'holdout.lowres';
const deviceDpr = typeof window === 'undefined' ? 1 : Math.max(1, Math.min(2, window.devicePixelRatio || 1));
/** '1' = fast (1x pixels), '0' = the player chose sharp, missing = decide by frame rate. */
let choice: string | null = null;
try { choice = typeof localStorage !== 'undefined' ? localStorage.getItem(LOWRES_KEY) : null; } catch { /* storage blocked */ }

/**
 * Device pixels per CSS pixel the game draws at: the screen's own density, capped at 2 (sharper
 * than that costs battery for nothing you'd see). The canvas is this many times the CSS size,
 * shown at 1/dpr. A phone that can't keep up drops to 1 (see WorldScene's frame-rate check), and
 * that's remembered; the More menu switches it back.
 */
export const view = { dpr: choice === '1' ? 1 : deviceDpr, canGoLower: choice === null && deviceDpr > 1, canBeSharp: deviceDpr > 1 };

/** Sharp (full density) or fast (1x) graphics, remembered on this device. */
export function setSharp(sharp: boolean) {
  view.dpr = sharp ? deviceDpr : 1;
  view.canGoLower = false;
  try { localStorage.setItem(LOWRES_KEY, sharp ? '0' : '1'); } catch { /* storage blocked */ }
}
