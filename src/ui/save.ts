import { GameState, migrateSave } from '../sim/game';

const PRACTICE = 'holdout.save.v1';
const keyFor = (challenge?: string) => (challenge ? `holdout.save.v1.${challenge}` : PRACTICE);

export function loadSave(challenge?: string): GameState | null {
  try {
    const raw = localStorage.getItem(keyFor(challenge));
    if (!raw) return null;
    return migrateSave(JSON.parse(raw));
  } catch {
    return null;
  }
}
export function writeSave(s: GameState) {
  try { localStorage.setItem(keyFor(s.challenge), JSON.stringify(s)); } catch { /* storage full or blocked */ }
}
export function clearSave(challenge?: string) {
  try { localStorage.removeItem(keyFor(challenge)); } catch { /* blocked */ }
}

/** Challenges this browser has joined, newest first. */
export function myChallenges(): { code: string; name: string }[] {
  try { return JSON.parse(localStorage.getItem('holdout.challenges') ?? '[]'); } catch { return []; }
}
export function rememberChallenge(code: string, name: string) {
  const list = myChallenges().filter((c) => c.code !== code);
  list.unshift({ code, name });
  try { localStorage.setItem('holdout.challenges', JSON.stringify(list.slice(0, 10))); } catch { /* ignore */ }
}
