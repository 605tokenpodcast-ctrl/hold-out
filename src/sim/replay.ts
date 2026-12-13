import { Game } from './game';
import { newGame, type ExitKind, type GameState, type Input } from './state';
import { KIT, KIT_SIZE } from './data';
import { SIM_VERSION } from './version';

export interface RunSetup {
  seedText: string;
  slot: number;
  kit: string[];
  name: string;
  challenge?: string;
}

export interface ReplayResult {
  game: Game;
  /** Index of the first input that could not be applied, or null if every input replayed. */
  failedAt: number | null;
  why?: string;
}

/** What a run was started with, read from its save. */
export function setupOf(s: GameState): RunSetup {
  return { seedText: s.seedText, slot: s.slot, kit: [...s.kit], name: s.name, challenge: s.challenge };
}

/**
 * Plays a run again from its starting setup and the inputs the player made. The sim is
 * deterministic, so an honest run lands on exactly the same state. A save that was edited
 * by hand, or a client that skipped the rules, ends up somewhere else (or fails to replay).
 */
/** Fastest tile changes per game minute: 3.2 tiles/s at 1.4 game min/s, and a diagonal crosses an x and a y edge separately (3.2·√2/1.4 ≈ 3.23), plus margin. */
const TILES_PER_MIN = 3.5;
const STEP_SLACK = 4, STEP_BANK = 8;

/** Is this a kit the game would let you pick: exactly KIT_SIZE different items from the list? */
export function validKit(kit: readonly string[]): boolean {
  return kit.length === KIT_SIZE && new Set(kit).size === KIT_SIZE && kit.every((k) => KIT.some((i) => i.id === k));
}

export function replay(setup: RunSetup, inputs: readonly Input[]): ReplayResult {
  const st = newGame(setup.seedText, setup.slot, setup.kit, setup.name);
  if (setup.challenge) st.challenge = setup.challenge;
  st.inputs = [];
  const g = new Game(st);
  if (!validKit(setup.kit)) return { game: g, failedAt: 0, why: 'not a kit the game allows' };
  // The run starts at the drop point and moves one walkable tile at a time, no faster than walking (issue #17).
  let tx = Math.floor(st.x), ty = Math.floor(st.y), steps = STEP_SLACK;
  const here = (x: number, y: number) => Math.floor(x) === tx && Math.floor(y) === ty;
  const at = (x: number, y: number) => { g.s.x = x; g.s.y = y; };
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
      case 'l': g.leave(inp[1] as ExitKind, inp[2]); break;
      case 'v': if (i !== 0) return fail('version marker after the start'); g.s.inputs!.push(inp); break;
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

/**
 * Does a replayed run back up what the leaderboard shows? Reports can lag the game a little
 * (they're sent every 20 s and nothing counts after the deadline), so the board may show a bit
 * less than the replay, never more: more days or less weight lost than the replay is a mismatch.
 */
export function judge(setup: RunSetup, inputs: readonly Input[], claim: Claim): { verdict: Verdict; why?: string } {
  const ver = versionOf(inputs);
  if (ver !== SIM_VERSION) return { verdict: 'old', why: `played on rules v${ver}, this game is v${SIM_VERSION}` };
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
