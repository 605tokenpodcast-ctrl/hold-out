/** The recorded movements (moves.ts, art/moves.json). */
import { describe, expect, it } from 'vitest';
import { REST, type Hold } from '../src/hold';
import file from '../src/art/moves.json';
import { curve, lasts, play, type Move } from '../src/moves';

const MOVES = Object.keys(file) as Move[];
describe('movements recorded off people', () => {
  it('are whole: every curve one of the figure\'s own, smooth from end to end, and those that go round without a seam', () => {
    for (const m of MOVES) {
      const { k, loop } = (file as unknown as Record<string, { k: Record<string, number[]>; loop: number }>)[m]; expect(lasts(m)).toBeGreaterThan(0.8); expect(Object.keys(k).length).toBeGreaterThan(20);
      for (const n of Object.keys(k)) {
        expect(n in REST, `${m}: ${n}`).toBe(true); let was = curve(m, n as keyof Hold, 0);
        for (let q = 0; q <= 1.0001; q += 0.004) { const v = curve(m, n as keyof Hold, Math.min(1, q)); expect(Math.abs(v - was) / (0.004 * lasts(m)), `${m} ${n} at ${q.toFixed(2)}`).toBeLessThan(n[0] === 'w' ? 32 : 25); was = v; }
        if (loop) expect(Math.abs(curve(m, n as keyof Hold, 1) - curve(m, n as keyof Hold, 0)), `${m} ${n}: its seam`).toBeLessThan(0.01);
      }
    }
  });
  it('put on only what they are asked for', () => { const h = play({ ...REST }, 'chop', 0.4, ['lean']); expect(h.lean).not.toBe(REST.lean); expect({ ...h, lean: REST.lean }).toEqual(REST); });
});
