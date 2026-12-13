import { Game } from './game';
import { newGame, type ExitKind, type GameState, type Input } from './state';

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
export function replay(setup: RunSetup, inputs: readonly Input[]): ReplayResult {
  const st = newGame(setup.seedText, setup.slot, setup.kit, setup.name);
  if (setup.challenge) st.challenge = setup.challenge;
  st.inputs = [];
  const g = new Game(st);
  const at = (x: number, y: number) => { g.s.x = x; g.s.y = y; };
  for (let i = 0; i < inputs.length; i++) {
    const inp = inputs[i];
    if (g.s.exit) return { game: g, failedAt: i, why: 'input after the run ended' };
    switch (inp[0]) {
      case 't': at(inp[3] + 0.5, inp[4] + 0.5); g.realTick(inp[1], inp[2] === 1); break;
      case 'e': at(inp[3], inp[4]); g.enterTile(inp[1], inp[2]); break;
      case 'a': {
        at(inp[3], inp[4]);
        const a = [...g.actionsHere(), ...g.craftOptions()].find((o) => o.id === inp[1] && o.label === inp[2]);
        if (!a || a.disabled) return { game: g, failedAt: i, why: `action not available: ${inp[2]}` };
        a.run();
        break;
      }
      case 'b': {
        at(inp[2], inp[3]);
        const a = g.buildOptions().find((o) => o.id === 'build-' + inp[1]);
        if (!a || a.disabled) return { game: g, failedAt: i, why: `can't build ${inp[1]}` };
        a.run();
        break;
      }
      case 's': at(inp[2], inp[3]); g.sleepAction(inp[1] ?? undefined).run(); break;
      case 'f': at(inp[2], inp[3]); g.eat(inp[1]); break;
      case 'd': at(inp[1], inp[2]); g.drink(); break;
      case 'm': at(inp[1], inp[2]); g.treat(); break;
      case 'l': g.leave(inp[1] as ExitKind, inp[2]); break;
      default: return { game: g, failedAt: i, why: 'unknown input' };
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
export type Verdict = 'ok' | 'bad';

/**
 * Does a replayed run back up what the leaderboard shows? Reports can lag the game a little
 * (they're sent every 20 s and nothing counts after the deadline), so the board may show a bit
 * less than the replay, never more: more days or less weight lost than the replay is a mismatch.
 */
export function judge(setup: RunSetup, inputs: readonly Input[], claim: Claim): { verdict: Verdict; why?: string } {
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
