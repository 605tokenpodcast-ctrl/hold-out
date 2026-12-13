import { describe, it, expect } from 'vitest';
import { playBot, STRATEGY_KITS, type Strategy } from './bot';

/**
 * Different ways to play should all be viable, and none should dominate.
 * CI writes the table to the job summary (BALANCE_REPORT), so balance changes show up on every push.
 */
describe('strategies', () => {
  // Catch luck is shared by everyone on a seed (review #1), so the report needs a spread of seeds.
  const seeds = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'fox', 'golf', 'hotel'];
  const strategies = Object.keys(STRATEGY_KITS) as Strategy[];
  const rows = strategies.map((st) => {
    const runs = seeds.map((s, i) => playBot(s, (i * 5) % 12, STRATEGY_KITS[st], 90, st));
    const avg = (f: (r: (typeof runs)[number]) => number) => runs.reduce((a, r) => a + f(r), 0) / runs.length;
    const exits = runs.map((r) => r.exit.replace(/^(Medical pull: |Emergency evacuation: )/, '').split('.')[0].slice(0, 50));
    return { st, days: avg((r) => r.days), min: Math.min(...runs.map((r) => r.days)), max: Math.max(...runs.map((r) => r.days)), lost: avg((r) => r.lost), morale: avg((r) => r.morale14to21), fish: avg((r) => r.food.fish), game: avg((r) => r.food.game), exits };
  });

  it('prints a balance report', async () => {
    const md = [`### Balance report (bot, ${seeds.length} seeds each)`, '', '| Strategy | Avg days | Range | Lost lb | Morale d14-21 | Fish | Game | How runs ended |', '|---|---|---|---|---|---|---|---|',
      ...rows.map((r) => `| ${r.st} | ${r.days.toFixed(1)} | ${r.min.toFixed(0)}-${r.max.toFixed(0)} | ${r.lost.toFixed(1)} | ${Number.isNaN(r.morale) ? '-' : r.morale.toFixed(0)} | ${r.fish.toFixed(0)} | ${r.game.toFixed(1)} | ${[...new Set(r.exits)].join('; ')} |`), ''].join('\n');
    console.log(md);
    // Node-only bits, typed loosely so the browser tsconfig doesn't need Node types.
    const out = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BALANCE_REPORT;
    if (out) { const fs = await import(['node', 'fs'].join(':')); fs.appendFileSync(out, md + '\n'); }
  });

  it('every strategy lasts at least a couple of weeks on average', () => {
    for (const r of rows) expect(r.days, r.st).toBeGreaterThan(14);
  });

  // The owner's target band (Dec 13): across every way of playing, bots average 30 to 55 days.
  it('the bots average 30 to 55 days overall', () => {
    const all = rows.reduce((a, r) => a + r.days, 0) / rows.length;
    expect(all).toBeGreaterThan(30); expect(all).toBeLessThan(55);
  });

  it('no strategy is far ahead of the others', () => {
    const best = Math.max(...rows.map((r) => r.days)), worst = Math.min(...rows.map((r) => r.days));
    expect(best / worst).toBeLessThan(2.5);
  });
});
