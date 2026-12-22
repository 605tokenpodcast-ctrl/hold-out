import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { airNow, dampNow } from '../src/sky';

describe('wet surfaces (#170)', () => {
  it('rain soaks things, and they dry again some hours after it stops', () => {
    let rained = 0, dried = 0, early = 0;
    for (let k = 0; k < 6; k++) {
      const g = new Game(newGame(`wet-${k}`, 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'])), s = g.s;
      let since = 1e9; // minutes since rain last fell
      for (s.minute = 0; s.minute < 20 * 1440; s.minute += 20) {
        const rain = airNow(g).rain, damp = dampNow(g); since = rain > 0.05 ? 0 : since + 20;
        expect(damp).toBeGreaterThanOrEqual(0); expect(damp).toBeLessThanOrEqual(1);
        if (rain > 0.6) { rained++; expect(damp).toBe(1); }
        if (since > 300) { dried++; expect(damp).toBe(0); }
        if (since === 60 && damp > 0.3) early++;
      }
    }
    expect(rained).toBeGreaterThan(10); expect(dried).toBeGreaterThan(10); expect(early).toBeGreaterThan(0);
  });
});
