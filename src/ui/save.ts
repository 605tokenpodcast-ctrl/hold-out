import { GameState, SAVE_VERSION } from '../sim/game';

const KEY = 'holdout.save.v1';

export function loadSave(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    return s.version === SAVE_VERSION ? s : null;
  } catch {
    return null;
  }
}
export function writeSave(s: GameState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}
export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* blocked */ }
}
