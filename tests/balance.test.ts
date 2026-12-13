import { describe, it, expect } from 'vitest';
import { playBot } from './bot';

describe('balance', () => {
  it('a sensible player lasts a few weeks, but winter wins eventually', () => {
    const kit = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
    const results = ['alpha', 'bravo', 'charlie', 'delta'].map((s, i) => playBot(s, i * 3, kit));
    for (const r of results) console.log(`[${r.shelters}] ${r.days.toFixed(1)} days, ${r.fish} fish, lost ${r.lost.toFixed(1)} lb: ${r.exit}`);
    const avg = results.reduce((a, r) => a + r.days, 0) / results.length;
    expect(avg).toBeGreaterThan(20);
    // Despair alone shouldn't be what ends every run (issue #3): the body's state matters too.
    expect(results.some((r) => !r.exit.includes('rock bottom'))).toBe(true);
    expect(avg).toBeGreaterThan(25); expect(avg).toBeLessThan(45); // issue #8 target band
    expect(avg).toBeLessThan(60);
  });
});
