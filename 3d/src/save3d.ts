/**
 * The 3D game's saves on this device: the same format as the 2D game's (../../src/ui/save.ts), in
 * their own slots, so a run in one never touches a run in the other even on the same site.
 */
import { GameState, migrateSave } from '../../src/sim/game';
import { LogPacker, unpackInputs } from '../../src/sim/pack';

const SLOT = 'holdout3d.save.v1';
const LIST = 'holdout3d.challenges';
const keyFor = (challenge?: string) => (challenge ? `${SLOT}.${challenge}` : SLOT);
type Stored = Omit<GameState, 'inputs'> & { inputs?: GameState['inputs']; inputsPacked?: string };

export function loadSave(challenge?: string): GameState | null {
  try {
    const raw = localStorage.getItem(keyFor(challenge));
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (s && typeof s.inputsPacked === 'string') { s.inputs = unpackInputs(s.inputsPacked); delete s.inputsPacked; }
    return migrateSave(s);
  } catch { return null; }
}

const packer = new LogPacker();
export function writeSave(s: GameState) {
  const { inputs, ...rest } = s;
  const stored: Stored = inputs ? { ...rest, inputsPacked: packer.pack(inputs) } : rest;
  const key = keyFor(s.challenge), text = JSON.stringify(stored);
  try { localStorage.setItem(key, text); } catch { makeRoom(key, text); /* storage full or blocked */ }
}
/** The device is full: finished challenge runs go, the longest ago first (the server has them), until this one fits. */
function makeRoom(key: string, text: string) {
  try {
    const recent = myChallenges().map((c) => keyFor(c.code));
    const age = (k: string) => { const i = recent.indexOf(k); return i < 0 ? recent.length : i; };
    const kept = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '').filter((k) => k.startsWith(`${SLOT}.`) && k !== key);
    for (const k of kept.sort((a, b) => age(b) - age(a))) {
      if (!(JSON.parse(localStorage.getItem(k) ?? '{}') as Stored).exit) continue;
      localStorage.removeItem(k);
      try { localStorage.setItem(key, text); return; } catch { /* still full */ }
    }
  } catch { /* storage blocked */ }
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

export function myChallenges(): { code: string; name: string }[] {
  try { return JSON.parse(localStorage.getItem(LIST) ?? '[]'); } catch { return []; }
}
export function rememberChallenge(code: string, name: string) {
  const list = myChallenges().filter((c) => c.code !== code);
  list.unshift({ code, name });
  try { localStorage.setItem(LIST, JSON.stringify(list.slice(0, 10))); } catch { /* ignore */ }
}
