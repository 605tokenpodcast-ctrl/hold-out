import { GameState, migrateSave } from '../sim/game';
import { LogPacker, unpackInputs } from '../sim/pack';

const PRACTICE = 'holdout.save.v1';
const keyFor = (challenge?: string) => (challenge ? `holdout.save.v1.${challenge}` : PRACTICE);

/** On the device the input log is kept packed (review #6): walking steps take a few characters, not forty. */
type Stored = Omit<GameState, 'inputs'> & { inputs?: GameState['inputs']; inputsPacked?: string };

export function loadSave(challenge?: string): GameState | null {
  try {
    const raw = localStorage.getItem(keyFor(challenge));
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (s && typeof s.inputsPacked === 'string') {
      s.inputs = unpackInputs(s.inputsPacked);
      delete s.inputsPacked;
    }
    return migrateSave(s);
  } catch {
    return null;
  }
}

const packer = new LogPacker();
export function writeSave(s: GameState) {
  const { inputs, ...rest } = s;
  const stored: Stored = inputs ? { ...rest, inputsPacked: packer.pack(inputs) } : rest;
  try { localStorage.setItem(keyFor(s.challenge), JSON.stringify(stored)); } catch { /* storage full or blocked */ }
}
export function clearSave(challenge?: string) {
  try { localStorage.removeItem(keyFor(challenge)); } catch { /* blocked */ }
}

let turn = 0;
/**
 * The run is saved by the tab that opened it last. One left open from before still shows it as it was then,
 * and used to put that copy back over the progress made since: on its next save, or just by being closed or
 * reloaded. `lost` is called in that older tab.
 */
export function holdRun(challenge: string | undefined, lost: () => void) {
  const mine = ++turn;
  navigator.locks?.request(keyFor(challenge), { steal: true }, () => new Promise(() => {})).catch(() => { if (mine === turn) lost(); });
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
