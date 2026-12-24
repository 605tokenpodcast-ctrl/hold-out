import { GameState, migrateSave } from '../sim/game';
import { LogPacker, unpackInputs } from '../sim/pack';

/** On the device the input log is kept packed (review #6): walking steps take a few characters, not forty. */
type Stored = Omit<GameState, 'inputs'> & { inputs?: GameState['inputs']; inputsPacked?: string };

/**
 * Where a game keeps its runs on this device: the practice run under `slot`, each challenge's under `slot.CODE`, and the
 * challenges joined under `list`. The 2D and the 3D game each have their own (save.ts, ../../3d/src/save3d.ts).
 */
export function saveSlots(slot: string, list: string) {
  const keyFor = (challenge?: string) => (challenge ? `${slot}.${challenge}` : slot);
  const packer = new LogPacker();
  /** The runs opened in this tab so far. */
  let turn = 0;

  function loadSave(challenge?: string): GameState | null {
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

  function writeSave(s: GameState) {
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
      const kept = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '').filter((k) => k.startsWith(`${slot}.`) && k !== key);
      for (const k of kept.sort((a, b) => age(b) - age(a))) {
        if (!(JSON.parse(localStorage.getItem(k) ?? '{}') as Stored).exit) continue;
        localStorage.removeItem(k);
        try { localStorage.setItem(key, text); return; } catch { /* still full */ }
      }
    } catch { /* storage blocked */ }
  }

  function clearSave(challenge?: string) {
    try { localStorage.removeItem(keyFor(challenge)); } catch { /* blocked */ }
  }

  /**
   * The run is saved by the tab that opened it last. One left open from before still shows it as it was then,
   * and used to put that copy back over the progress made since: on its next save, or just by being closed or
   * reloaded. `lost` is called in that older tab, and only if the run was really taken over (AbortError): a browser
   * that keeps storage from the page turns every request down too.
   */
  function holdRun(challenge: string | undefined, lost: () => void) {
    const mine = ++turn;
    navigator.locks?.request(keyFor(challenge), { steal: true }, () => new Promise(() => {}))
      .catch((e: { name?: string } | undefined) => { if (mine === turn && e?.name === 'AbortError') lost(); });
  }

  /** Challenges this browser has joined, newest first. */
  function myChallenges(): { code: string; name: string }[] {
    try { return JSON.parse(localStorage.getItem(list) ?? '[]'); } catch { return []; }
  }
  function rememberChallenge(code: string, name: string) {
    const joined = [{ code, name }, ...myChallenges().filter((c) => c.code !== code)];
    try { localStorage.setItem(list, JSON.stringify(joined.slice(0, 10))); } catch { /* ignore */ }
  }

  return { loadSave, writeSave, clearSave, holdRun, myChallenges, rememberChallenge };
}
