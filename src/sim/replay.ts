import { Game } from './game';
import { newGame, isTwist, type ExitKind, type GameState, type Input, type LogEntry, type Twist } from './state';
import { KIT, kitSize } from './data';
import { fair, handsOn } from './hunting';
import { SERVED_UNTIL, SIM_VERSION, WILD_SINCE, TWIST_SINCE } from './version';

export interface RunSetup {
  seedText: string;
  slot: number;
  kit: string[];
  name: string;
  challenge?: string;
  /** When the challenge opened (ms). Says which older rules a run in it could honestly be on. */
  opened?: number;
  /** #117: the challenge's rules, read from the challenge row by whoever checks the run (absent = standard). */
  mode?: 'standard' | 'wild';
  /** #117 twist, from the challenge row like mode (absent = none). */
  twist?: Twist;
}

export interface ReplayResult {
  game: Game;
  /** Index of the first input that could not be applied, or null if every input replayed. */
  failedAt: number | null;
  why?: string;
}

/** What a run was started with, read from its save. */
export function setupOf(s: GameState): RunSetup {
  return { seedText: s.seedText, slot: s.slot, kit: [...s.kit], name: s.name, challenge: s.challenge, ...(s.mode === 'wild' ? { mode: s.mode } : {}), ...(isTwist(s.twist) ? { twist: s.twist } : {}) };
}

/** Fastest tile changes per game minute: 3.2 tiles/s at 1.4 game min/s, and a diagonal crosses an x and a y edge separately (3.2·√2/1.4 ≈ 3.23), plus margin. */
const TILES_PER_MIN = 3.5;
const STEP_SLACK = 4, STEP_BANK = 8;

/** Is this a kit the game would let you pick: exactly KIT_SIZE different items from the list (7 with a light pack, #117)? */
export function validKit(kit: readonly string[], twist?: Twist): boolean {
  const n = kitSize(twist);
  return kit.length === n && new Set(kit).size === n && kit.every((k) => KIT.some((i) => i.id === k));
}

/**
 * Plays a run again from its starting setup and the inputs the player made. The sim is
 * deterministic, so an honest run lands on exactly the same state. A save that was edited
 * by hand, or a client that skipped the rules, ends up somewhere else (or fails to replay).
 */
export function replay(setup: RunSetup, inputs: readonly Input[], onLog?: (e: LogEntry) => void): ReplayResult {
  const st = newGame(setup.seedText, setup.slot, setup.kit, setup.name, setup.challenge ? setup.mode : undefined, setup.challenge ? setup.twist : undefined);
  if (setup.challenge) st.challenge = setup.challenge;
  st.inputs = [];
  const g = new Game(st);
  // #120: every line the run writes (a save keeps only the last 200), for the week's-end story.
  if (onLog) g.onLog = onLog;
  if (!validKit(setup.kit, st.twist)) return { game: g, failedAt: 0, why: 'not a kit the game allows' };
  // The run starts at the drop point and moves one walkable tile at a time, no faster than walking (issue #17).
  let tx = Math.floor(st.x), ty = Math.floor(st.y), steps = STEP_SLACK;
  const here = (x: number, y: number) => Math.floor(x) === tx && Math.floor(y) === ty;
  const at = (x: number, y: number) => { g.s.x = x; g.s.y = y; };
  let ver = 1;
  for (let i = 0; i < inputs.length; i++) {
    const inp = inputs[i];
    if (g.s.exit) return { game: g, failedAt: i, why: 'input after the run ended' };
    const fail = (why: string): ReplayResult => ({ game: g, failedAt: i, why });
    switch (inp[0]) {
      case 't':
        if (inp[3] !== tx || inp[4] !== ty) return fail('time passed somewhere you never walked to');
        at(inp[3] + 0.5, inp[4] + 0.5); g.realTick(inp[1], inp[2] === 1);
        steps = Math.min(STEP_BANK, steps + inp[1] * TILES_PER_MIN);
        break;
      case 'e': {
        const [, x, y, px, py] = inp;
        // 0 is allowed: the first step after loading re-enters the tile you're on.
        const dist = Math.max(Math.abs(x - tx), Math.abs(y - ty));
        if (dist > 1) return fail('stepped to a tile that isn\'t next door');
        if (!g.canWalk(x, y)) return fail('walked onto a tile you can\'t walk on');
        if (Math.floor(px) !== x || Math.floor(py) !== y) return fail('position and tile disagree');
        if (dist === 1 && --steps < 0) return fail('moved faster than anyone can walk');
        tx = x; ty = y;
        at(px, py); g.enterTile(x, y);
        break;
      }
      case 'a': {
        if (!here(inp[3], inp[4])) return fail('acted somewhere you never walked to');
        at(inp[3], inp[4]);
        const a = [...g.actionsHere(), ...g.craftOptions()].find((o) => o.id === inp[1] && o.label === inp[2]);
        if (!a || a.disabled) return fail(`action not available: ${inp[2]}`);
        a.run();
        break;
      }
      case 'b': {
        if (!here(inp[2], inp[3])) return fail('built somewhere you never walked to');
        at(inp[2], inp[3]);
        const a = g.buildOptions().find((o) => o.id === 'build-' + inp[1]);
        if (!a || a.disabled) return fail(`can't build ${inp[1]}`);
        a.run();
        break;
      }
      case 's': if (!here(inp[2], inp[3])) return fail('slept somewhere you never walked to'); at(inp[2], inp[3]); g.sleepAction(inp[1] ?? undefined).run(); break;
      case 'f': if (!here(inp[2], inp[3])) return fail('ate somewhere you never walked to'); at(inp[2], inp[3]); g.eat(inp[1]); break;
      case 'd': if (!here(inp[1], inp[2])) return fail('drank somewhere you never walked to'); at(inp[1], inp[2]); g.drink(); break;
      case 'm': if (!here(inp[1], inp[2])) return fail('treated somewhere you never walked to'); at(inp[1], inp[2]); g.treat(); break;
      case 'h': {
        if (!here(inp[3], inp[4])) return fail('hunted somewhere you never walked to');
        at(inp[3], inp[4]);
        const a = g.actionsHere().find((o) => o.id === inp[1] && o.label === inp[2]);
        if (!a || a.disabled || !handsOn(a.id)) return fail(`hunt not available: ${inp[2]}`);
        g.stalk(a);
        break;
      }
      case 'z':
        if (!here(inp[2], inp[3])) return fail('shot somewhere you never walked to');
        if (!g.s.quarry) return fail('shot with no animal there');
        if (!fair(inp[1])) return fail('a shot no bow could make');
        at(inp[2], inp[3]); g.loose(inp[1]);
        break;
      case 'l': g.leave(inp[1] as ExitKind, inp[2]); break;
      case 'v':
        // The first input says which rules the run started on; a later one marks an update it was carried across.
        if (i > 0 && inp[1] === ver) return fail('version marker that changes nothing');
        ver = inp[1]; g.s.inputs!.push(inp);
        break;
      default: return fail('unknown input');
    }
  }
  return { game: g, failedAt: null };
}

/** The numbers a replay has to match for a run to count as verified. */
export function fingerprint(s: GameState) {
  const v = s.survivor;
  return {
    minute: s.minute,
    exit: s.exit ? `${s.exit.kind}@${s.exit.minute}` : null,
    weight: Math.round(v.weight * 10) / 10,
    rng: s.rng,
  };
}

/** Replays a saved run and says whether it matches what the save claims. */
export function verifySave(s: GameState): { ok: boolean; why?: string; replayed?: ReturnType<typeof fingerprint> } {
  if (!s.inputs) return { ok: false, why: 'no input log' };
  const r = replay(setupOf(s), s.inputs);
  if (r.failedAt !== null) return { ok: false, why: `input ${r.failedAt}: ${r.why}` };
  const want = fingerprint(s), got = fingerprint(r.game.s);
  const ok = JSON.stringify(want) === JSON.stringify(got);
  return { ok, why: ok ? undefined : 'replay ended somewhere else', replayed: got };
}

export interface Claim { status: string; survivedMin: number; weightLost: number }
/** 'old': the run was played on other rules, so this game can't check it either way. */
export type Verdict = 'ok' | 'bad' | 'old';

/** The rules version a run started on (runs from before versions existed are 1). */
export function versionOf(inputs: readonly Input[]): number {
  const first = inputs[0];
  return first && first[0] === 'v' ? first[1] : 1;
}

/** Every rules version a run was played on, in order: the one it started on, then each update it was carried across. */
export function versionsIn(inputs: readonly Input[]): number[] {
  const out = [versionOf(inputs)];
  for (let i = 1; i < inputs.length; i++) { const e = inputs[i]; if (e[0] === 'v') out.push(e[1]); }
  return out;
}

/**
 * A run saved on older rules goes on under this game's rules, so its log gets a marker where that
 * happens: a replay then knows the rules changed there instead of finding a mismatch. Call it when a
 * saved run is resumed. Returns true if it added the marker.
 */
export function stampVersion(s: GameState, version = SIM_VERSION): boolean {
  if (!s.inputs || s.exit) return false;
  if (versionsIn(s.inputs).at(-1) === version) return false;
  s.inputs.push(['v', version]);
  return true;
}

/**
 * The run a log plays out to, ready to go on from where the log ends (#26: the server's save can lag
 * its log). Null if this game can't replay it exactly (other rules, or it doesn't replay).
 */
export function rebuildRun(setup: RunSetup, inputs: readonly Input[]): GameState | null {
  if (versionsIn(inputs).some((v) => v !== SIM_VERSION)) return null;
  const r = replay(setup, inputs);
  if (r.failedAt !== null) return null;
  const s = r.game.s;
  s.inputs = JSON.parse(JSON.stringify(inputs)) as Input[];
  s.inputsSent = inputs.length;
  return s;
}

/**
 * The rules a game judges by: its own version, when older ones were retired, and the version the
 * live site serves right now if known (#23: no honest run is on rules newer than that). Tests swap these.
 */
export interface Rules { version: number; servedUntil: Record<number, number>; latest?: number | null }
/** This game's rules, plus the live site's version when it could be fetched. */
export function liveRules(latest?: number | null): Rules { return { version: SIM_VERSION, servedUntil: SERVED_UNTIL, latest }; }
const LIVE: Rules = liveRules();

/**
 * Does a replayed run back up what the leaderboard shows? Reports can lag the game a little
 * (they're sent every 20 s and nothing counts after the deadline), so the board may show a bit
 * less than the replay, never more: more days or less weight lost than the replay is a mismatch.
 */
export function judge(setup: RunSetup, inputs: readonly Input[], claim: Claim, rules: Rules = LIVE): { verdict: Verdict; why?: string } {
  const vs = versionsIn(inputs);
  if (vs.some((v) => !Number.isInteger(v) || v < 1)) return { verdict: 'bad', why: 'unreadable rules version' };
  // #121: a wild challenge's run on rules from before wild existed never met its bad luck.
  if (setup.mode === 'wild' && vs.some((v) => v < WILD_SINCE)) return { verdict: 'bad', why: `wild challenges began with rules v${WILD_SINCE}` };
  // ... and the same for a challenge twist: an older game played it without one.
  if (setup.twist && vs.some((v) => v < TWIST_SINCE)) return { verdict: 'bad', why: `challenge twists began with rules v${TWIST_SINCE}` };
  const other = vs.filter((v) => v !== rules.version);
  if (other.length) {
    // Older rules only excuse a run in a challenge that opened while the game still handed them out (#21).
    const retired = setup.opened === undefined ? undefined
      : other.find((v) => v < rules.version && setup.opened! > (rules.servedUntil[v] ?? Infinity));
    if (retired !== undefined) return { verdict: 'bad', why: `says rules v${retired}, which were retired before this challenge opened` };
    // Newer rules than this game only excuse a run if the live site really serves them (this tab is out of date).
    const newest = rules.latest == null ? Infinity : Math.max(rules.version, rules.latest);
    const unreleased = other.find((v) => v > newest);
    if (unreleased !== undefined) return { verdict: 'bad', why: `says rules v${unreleased}, but the newest game is v${newest}` };
    return { verdict: 'old', why: `played on rules v${vs.join('→')}, this game is v${rules.version}` };
  }
  const r = replay(setup, inputs);
  if (r.failedAt !== null) return { verdict: 'bad', why: `input ${r.failedAt}: ${r.why}` };
  const g = r.game, v = g.s.survivor;
  const days = g.survivedMinutes(), lost = v.startWeight - v.weight;
  if (claim.survivedMin > days + 1) return { verdict: 'bad', why: `board ${claim.survivedMin} min, replay ${days} min` };
  const lag = days > claim.survivedMin + 1;
  if (claim.weightLost + (lag ? 1 : 0.1) < lost) return { verdict: 'bad', why: `board ${claim.weightLost} lb lost, replay ${lost.toFixed(1)} lb` };
  if ((claim.status === 'medical' || claim.status === 'evac') && !lag && g.s.exit?.kind !== claim.status)
    return { verdict: 'bad', why: `board says ${claim.status}, replay ${g.s.exit?.kind ?? 'still in'}` };
  return { verdict: 'ok' };
}
