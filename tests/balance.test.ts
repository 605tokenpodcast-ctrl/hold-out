import { describe, it, expect } from 'vitest';
import { playBot } from './bot';
import { playExpert } from './expert';

describe('balance', () => {
  it('a sensible player lasts a few weeks, but winter wins eventually', () => {
    const kit = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
    const results = ['alpha', 'bravo', 'charlie', 'delta'].map((s, i) => playBot(s, i * 3, kit));
    for (const r of results) console.log(`[${r.shelters}] ${r.days.toFixed(1)} days, ${r.fish} fish, lost ${r.lost.toFixed(1)} lb: ${r.exit}`);
    const avg = results.reduce((a, r) => a + r.days, 0) / results.length;
    expect(avg).toBeGreaterThan(20);
    // Despair alone shouldn't be what ends every run (issue #3): the body's state matters too.
    expect(results.some((r) => !r.exit.includes('rock bottom'))).toBe(true);
    // This is the strongest fishing kit, so it sits above the owner's 30-55 day band for the average player
    // (tests/strategies.test.ts checks that band across all strategies); it still mustn't outlast the season.
    expect(avg).toBeGreaterThan(30); expect(avg).toBeLessThan(75);
  });

  // The same kit in skilled hands (#111): a cabin from day 2, the net checked, wood stocked for deep winter.
  // It should last well past the careless bot, but winter still wins long before the 120-day cap.
  const expert = ['alpha', 'bravo', 'charlie', 'delta'].map((s, i) => playExpert(s, i * 3, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'], 120, 'fisher'));
  it('a skilled player with the fishing kit averages 60 to 85 days', () => {
    for (const r of expert) console.log(`[expert ${r.shelters}] ${r.days.toFixed(1)} days, ${r.fish} fish, lost ${r.lost.toFixed(1)} lb: ${r.exit}`);
    const avg = expert.reduce((a, r) => a + r.days, 0) / expert.length;
    expect(avg).toBeGreaterThan(60); expect(avg).toBeLessThan(85);
    for (const r of expert) expect(r.exit).not.toBe('still in');
  });
});
