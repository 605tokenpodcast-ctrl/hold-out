import { MAX_PLAYERS, type Backend, type ChallengeInfo, type PlayerRow, type RunLog } from '../net/backend';
import { judge, liveRules, versionsIn, type Claim, type RunSetup, type Verdict } from '../sim/replay';
import type { Input } from '../sim/state';
import { SIM_VERSION } from '../sim/version';
import { replayStory, type FinishedRun } from './story';

/**
 * Checks finished runs by replaying them in this browser. Results are cached per run and result,
 * so each run is replayed once. 'none' means the run has no log (started before logs existed);
 * 'missing' that it has none and should have.
 */
export type Check = Verdict | 'none' | 'missing' | 'pending';
/** Every run has sent its moves since this day. A result in a later challenge without any can't be checked, and says so. */
const LOGS_SINCE = Date.parse('2026-12-14T00:00:00Z');
const KEY = 'holdout.verified';
const cache: Record<string, Check> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })();
const busy = new Set<string>();
/** Runs that didn't check out: when that was found, and how often. */
const misses = new Map<string, { at: number; n: number }>();
/** The result can be on the board before the last of its moves are, so a miss is looked at again, a minute apart. */
const lookAgain = (k: string) => { const m = misses.get(k); return !!m && m.n < 4 && Date.now() - m.at > 60_000; };
let worker: Worker | null | undefined;
/** An answer: a verdict, or (#120) a finished run played out again. */
interface Reply { verdict?: Verdict; run?: FinishedRun | null; why?: string }
/** Jobs with the worker, by id: where the answer goes, and how to do the work here instead. */
const waiting = new Map<string, { answer: (r: Reply) => void; here: () => Reply }>();

function getWorker(): Worker | null {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./replay.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Reply & { id: string }>) => { waiting.get(e.data.id)?.answer(e.data); waiting.delete(e.data.id); };
      // It couldn't load: this tab is older than the files the site has now. Its jobs are done on this page.
      worker.onerror = () => { worker = null; for (const j of waiting.values()) setTimeout(() => j.answer(j.here()), 0); waiting.clear(); };
    } catch { worker = null; }
  }
  return worker;
}

/** Has a job done off the main thread, or here if this browser can't. */
function work(id: string, job: object, replay: () => Reply): Promise<Reply> {
  const here = () => { try { return replay(); } catch (e) { return { why: String(e) }; } };
  return new Promise<Reply>((answer) => {
    const w = getWorker();
    if (!w) { setTimeout(() => answer(here()), 0); return; }
    waiting.set(id, { answer, here });
    w.postMessage({ id, ...job });
  }).then((r) => { if (r.why) console.warn(`Replay ${id}: ${r.why}`); return r; });
}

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
    if ((v === null || need > v) && Date.now() - askedAt >= LIVE_RECHECK_MS) { ask(); continue; }
    return v;
  }
}

/**
 * Has the site a newer game than this page? Says so once for each version, in case the new one is still on its
 * way and loading the page again brings back this one. No for want of a quick answer: a run can go on without.
 */
export async function newerGame(): Promise<boolean> {
  const latest = await Promise.race([liveVersion(SIM_VERSION + 1), new Promise<null>((r) => setTimeout(r, 3000, null))]);
  if (latest === null || latest <= SIM_VERSION) return false;
  try {
    if (sessionStorage.getItem('holdout.newest') === String(latest)) return false;
    sessionStorage.setItem('holdout.newest', String(latest));
    return true;
  } catch { return false; }
}

async function run(id: string, setup: RunSetup, inputs: Input[], claim: Claim): Promise<Verdict> {
  const latest = await liveVersion(Math.max(0, ...versionsIn(inputs)));
  return (await work(id, { setup, inputs, claim, latest }, () => judge(setup, inputs, claim, liveRules(latest)))).verdict ?? 'bad';
}

/** The rules a finished run is replayed by: the challenge row's, never the player's own save. */
function setupFor(info: ChallengeInfo, p: PlayerRow, kit: string[]): RunSetup {
  return { seedText: info.seedText, slot: p.slot, kit, name: p.name, challenge: info.code, opened: info.startsAt, mode: info.mode, ...(info.twist ? { twist: info.twist } : {}) };
}

const runs = new Map<string, Promise<FinishedRun | null>>();
/**
 * #120/#124: a finished player's run, played out again from its log (off the main thread), for the
 * week's-end story and the camp tour. Null if there's no log or this game can't replay it. Kept for
 * the visit; a failure to reach the server is not kept, so the next call tries again.
 */
export function finishedRun(backend: Backend, info: ChallengeInfo, p: PlayerRow): Promise<FinishedRun | null> {
  const k = 'story|' + keyOf(info.code, p);
  let got = runs.get(k);
  if (!got) {
    got = (async () => {
      const log = await backend.runLog(info.code, p.userId);
      if (!log) return null;
      const setup = setupFor(info, p, log.kit);
      return (await work(k, { kind: 'story', setup, inputs: log.inputs }, () => ({ run: replayStory(setup, log.inputs) }))).run ?? null;
    })();
    got.catch(() => runs.delete(k));
    runs.set(k, got);
  }
  return got;
}

/** The check for a player, starting one if needed. onDone fires when a pending check finishes. */
export function checkRun(backend: Backend, info: ChallengeInfo, p: PlayerRow, onDone: () => void): Check | null {
  if (p.status === 'in') return null;
  if (!(p.slot >= 0 && p.slot < MAX_PLAYERS)) return 'bad'; // the slot is part of the dice: a made-up one was picked for its luck
  const k = keyOf(info.code, p);
  if (cache[k] && !lookAgain(k)) return cache[k];
  if (!busy.has(k)) {
    busy.add(k);
    void (async () => {
      let log: RunLog | null;
      try { log = await backend.runLog(info.code, p.userId); } catch { busy.delete(k); return; } // offline: try again next time
      const result: Check = log ? await run(k, setupFor(info, p, log.kit), log.inputs, { status: p.status, survivedMin: p.survivedMin, weightLost: p.weightLost }).catch(() => 'bad' as const) // moves that can't even be read
        : p.survivedMin > 0 && info.startsAt >= LOGS_SINCE ? 'missing' : 'none';
      cache[k] = result;
      if (result === 'bad' || result === 'missing') misses.set(k, { at: Date.now(), n: (misses.get(k)?.n ?? 0) + 1 }); else misses.delete(k);
      // Only a match is remembered across visits. A miss is checked again next time, in case the log was still uploading.
      if (result === 'ok') {
        const keep = Object.fromEntries(Object.entries(cache).filter(([, v]) => v === 'ok'));
        try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* ignore */ }
      }
      busy.delete(k);
      onDone();
    })();
  }
  return cache[k] ?? 'pending';
}

export function badge(c: Check | null): string {
  if (c === 'ok') return ' <span class="vbadge ok" title="Replayed in your browser: the run checks out">✓</span>';
  if (c === 'bad') return ' <span class="vbadge bad" title="Replaying this run did not match the board">⚠</span>';
  if (c === 'missing') return ' <span class="vbadge bad" title="This run\'s moves never reached the server, so nothing backs it up">⚠</span>';
  if (c === 'old') return ' <span class="vbadge old" title="Played on a different version of the game, so this one can\'t replay it to check it">·</span>';
  return '';
}
