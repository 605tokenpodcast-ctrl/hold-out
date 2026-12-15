import { describe, it, expect } from 'vitest';
import { playExpert } from './expert';
import { playBot, STRATEGY_KITS, type Strategy } from './bot';
import { verifySave } from '../src/sim/replay';
import type { GameState } from '../src/sim/state';

/**
 * Skilled play (#111). The careless bots in strategies.test.ts lose runs to their own mistakes, so their
 * band (30-55, the owner's) can't tell when a change makes the game too easy or too hard for someone who
 * knows what they're doing. These expert bots play the way a player does after a few runs (tests/expert.ts),
 * and must land in a band of their own: every style 60-85 days, all of them 65-80, none far ahead.
 * CI adds this table to the job summary next to the careless one (BALANCE_REPORT).
 */
describe('expert play', () => {
  // The 8 harness seeds, each from two drop points across the lake (the issue's design).
  const seeds = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'fox', 'golf', 'hotel'];
  const strategies = Object.keys(STRATEGY_KITS) as Strategy[];
  let replayable: GameState | null = null;
  const runs = strategies.flatMap((st) => seeds.flatMap((seed, i) => [i % 12, (i + 6) % 12].map((slot) => {
    const r = playExpert(seed, slot, STRATEGY_KITS[st], 120, st);
    if (!replayable) replayable = r.game.s; // keep one whole run for the replay check, drop the rest
    return { st, seed, slot, days: r.days, exit: r.exit, cabin: r.cabinDay !== null, lost: r.lost, fish: r.fish, game: r.game_ };
  })));
  const of = (st: Strategy) => runs.filter((r) => r.st === st);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const rows = strategies.map((st) => ({ st, days: mean(of(st).map((r) => r.days)), min: Math.min(...of(st).map((r) => r.days)), max: Math.max(...of(st).map((r) => r.days)), lost: mean(of(st).map((r) => r.lost)), fish: mean(of(st).map((r) => r.fish)), game: mean(of(st).map((r) => r.game)), cabins: of(st).filter((r) => r.cabin).length, exits: of(st).map((r) => r.exit) }));
  // Same kits, seeds and drops for the careless bot (the one strategies.test.ts bands at 30-55).
  const pairs = strategies.flatMap((st) => seeds.slice(0, 2).map((seed, i) => ({ careless: playBot(seed, i % 12, STRATEGY_KITS[st], 120, st).days, expert: of(st).find((r) => r.seed === seed && r.slot === i % 12)!.days })));
  const cause = (exit: string) => exit.replace(/^(Medical pull: |Emergency evacuation: |Medical check-in: )/, '').split(/[.:,]/)[0].slice(0, 40);

  it('prints a balance report', async () => {
    const md = [`### Expert play (${seeds.length} seeds x 2 drops each, to day 120)`, '', '| Strategy | Avg days | Range | Lost lb | Fish | Game | Cabins | How runs ended |', '|---|---|---|---|---|---|---|---|',
      ...rows.map((r) => {
        const ends = new Map<string, number>();
        for (const e of r.exits) ends.set(cause(e), (ends.get(cause(e)) ?? 0) + 1);
        return `| ${r.st} | ${r.days.toFixed(1)} | ${r.min.toFixed(0)}-${r.max.toFixed(0)} | ${r.lost.toFixed(1)} | ${r.fish.toFixed(0)} | ${r.game.toFixed(1)} | ${r.cabins}/${r.exits.length} | ${[...ends].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} x${n}`).join('; ')} |`;
      }), ''].join('\n');
    console.log(md);
    const out = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BALANCE_REPORT;
    if (out) { const fs = await import(['node', 'fs'].join(':')); fs.appendFileSync(out, md + '\n'); }
  });

  it('every run ends with a medical pull or evacuation before the 120-day cap', () => {
    for (const r of runs) {
      expect(r.exit, `${r.st} ${r.seed}/${r.slot}`).not.toBe('still in');
      expect(r.days, `${r.st} ${r.seed}/${r.slot}`).toBeLessThan(120);
    }
  });

  it('no expert run ends early from a bot mistake', () => {
    // A short run has to be bad food luck (a no-net hunter on a seed where the fish don't bite ends near day 49),
    // never the cold, an injury or despair, which a skilled player would have avoided.
    for (const r of runs) {
      expect(r.days, `${r.st} ${r.seed}/${r.slot}: ${r.exit}`).toBeGreaterThan(40);
      if (r.days < 50) expect(r.exit, `${r.st} ${r.seed}/${r.slot} at day ${r.days.toFixed(1)}`).toContain('lost too much weight');
    }
  });

  it('each way of playing averages 60 to 85 days', () => {
    for (const r of rows) { expect(r.days, r.st).toBeGreaterThan(60); expect(r.days, r.st).toBeLessThan(85); }
  });

  it('all the styles together average 65 to 80 days', () => {
    const all = mean(rows.map((r) => r.days));
    expect(all).toBeGreaterThan(65); expect(all).toBeLessThan(80);
  });

  it('no style is far ahead of the others', () => {
    const best = Math.max(...rows.map((r) => r.days)), worst = Math.min(...rows.map((r) => r.days));
    expect(best / worst).toBeLessThan(1.25);
  });

  it('the hunter and comfort kits build a cabin wherever the fisher does', () => {
    for (const f of of('fisher').filter((r) => r.cabin)) for (const st of ['hunter', 'comfort'] as Strategy[]) {
      expect(of(st).find((r) => r.seed === f.seed && r.slot === f.slot)?.cabin, `${st} ${f.seed}/${f.slot}`).toBe(true);
    }
    expect(of('fisher').filter((r) => r.cabin).length).toBeGreaterThan(12);
  });

  it('an expert run replays to the same end (it only uses what a player can do)', () => {
    expect(replayable).not.toBeNull();
    expect(verifySave(replayable!).ok).toBe(true);
  });

  it('careless play still costs runs: the careless bot lands well below the experts', () => {
    expect(mean(pairs.map((p) => p.expert)) - mean(pairs.map((p) => p.careless))).toBeGreaterThan(10);
  });
});
