import type { Backend, ChallengeInfo, PlayerRow } from '../net/backend';
import { judge, liveRules, versionsIn, type Claim, type RunSetup, type Verdict } from '../sim/replay';
import type { Input } from '../sim/state';

/**
 * Checks finished runs by replaying them in this browser. Results are cached per run and result,
 * so each run is replayed once. 'none' means the run has no log (started before logs existed).
 */
export type Check = Verdict | 'none' | 'pending';
const KEY = 'holdout.verified';
const cache: Record<string, Check> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })();
const busy = new Set<string>();
let worker: Worker | null | undefined;
const waiting = new Map<string, (v: Verdict) => void>();

function keyOf(code: string, p: PlayerRow) { return `${code}|${p.userId}|${p.status}|${p.survivedMin}|${p.weightLost}`; }

let live: Promise<number | null> | null = null;
let askedAt = 0;
/** How often a tab may ask the site again for its rules version. */
export const LIVE_RECHECK_MS = 60_000;
function ask(): Promise<number | null> {
  askedAt = Date.now();
  live = fetch(`./version.json?t=${askedAt}`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { sim?: unknown } | null) => (Number.isInteger(j?.sim) ? (j!.sim as number) : null))
    .catch(() => null);
  return live;
}
/**
 * The rules version the site serves right now (written by the build, see vite.config.ts), or null
 * offline (#23). A tab remembers the answer, but a log on newer rules than that means the site may
 * have updated since the tab loaded, so it asks again (at most once a minute) before judging.
 */
export async function liveVersion(need = 0): Promise<number | null> {
  for (;;) {
    const p = live ?? ask();
    const v = await p;
    if (p !== live) continue; // asked again meanwhile: use the newer answer
    if (v !== null && need > v && Date.now() - askedAt >= LIVE_RECHECK_MS) { ask(); continue; }
    return v;
  }
}

async function run(id: string, setup: RunSetup, inputs: Input[], claim: Claim): Promise<Verdict> {
  const latest = await liveVersion(Math.max(0, ...versionsIn(inputs)));
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./replay.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: string; verdict: Verdict; why?: string }>) => {
        if (e.data.why) console.warn(`Replay check ${e.data.id}: ${e.data.why}`);
        waiting.get(e.data.id)?.(e.data.verdict); waiting.delete(e.data.id);
      };
    } catch { worker = null; }
  }
  if (!worker) return new Promise((res) => setTimeout(() => {
    const j = judge(setup, inputs, claim, liveRules(latest));
    if (j.why) console.warn(`Replay check ${id}: ${j.why}`);
    res(j.verdict);
  }, 0));
  return new Promise((res) => { waiting.set(id, res); worker!.postMessage({ id, setup, inputs, claim, latest }); });
}

/** The check for a player, starting one if needed. onDone fires when a pending check finishes. */
export function checkRun(backend: Backend, info: ChallengeInfo, p: PlayerRow, onDone: () => void): Check | null {
  if (p.status === 'in') return null;
  const k = keyOf(info.code, p);
  if (cache[k]) return cache[k];
  if (!busy.has(k)) {
    busy.add(k);
    void (async () => {
      let result: Check = 'none';
      try {
        const log = await backend.runLog(info.code, p.userId);
        if (log) {
          // The rules come from the challenge row (#117: its mode and twist too), never from the player's own save.
          const setup: RunSetup = { seedText: info.seedText, slot: p.slot, kit: log.kit, name: p.name, challenge: info.code, opened: info.startsAt, mode: info.mode, ...(info.twist ? { twist: info.twist } : {}) };
          result = await run(k, setup, log.inputs, { status: p.status, survivedMin: p.survivedMin, weightLost: p.weightLost });
        }
      } catch { busy.delete(k); return; } // offline: try again next time
      cache[k] = result;
      // Only a match is remembered across visits. A miss is checked again next time, in case the log was still uploading.
      if (result === 'ok') {
        const keep = Object.fromEntries(Object.entries(cache).filter(([, v]) => v === 'ok'));
        try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* ignore */ }
      }
      busy.delete(k);
      onDone();
    })();
  }
  return 'pending';
}

export function badge(c: Check | null): string {
  if (c === 'ok') return ' <span class="vbadge ok" title="Replayed in your browser: the run checks out">✓</span>';
  if (c === 'bad') return ' <span class="vbadge bad" title="Replaying this run did not match the board">⚠</span>';
  if (c === 'old') return ' <span class="vbadge old" title="Played on a different version of the game, so this one can\'t replay it to check it">·</span>';
  return '';
}
