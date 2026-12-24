import { describe, expect, it } from 'vitest';
import { getsThrough, shaftsShow } from '../src/shafts';

describe('shafts of sun', () => {
  const low = { x: 0.95, y: 0.3, z: 0 };
  it('stand beside a tree, not behind it nor out in the open', () => {
    const trees = [{ x: 8, z: 0, h: 9, r: 2 }];
    expect(getsThrough(0, 0, low, trees)).toBe(false);
    expect(getsThrough(0, 1.5, low, trees)).toBe(true);
    expect(getsThrough(0, 9, low, trees)).toBe(false);
  });
  it('need a low, clear sun and trees round you, and show best in mist', () => {
    expect(shaftsShow(10, 1, 0.1, 0.03, 0)).toBeGreaterThan(0.8);
    expect(shaftsShow(10, 1, 0.1, 0, 0)).toBeLessThan(0.4);
    for (const none of [shaftsShow(-2, 1, 0.1, 0.03, 0), shaftsShow(40, 1, 0.1, 0.03, 0), shaftsShow(10, 0.1, 0.1, 0.03, 0), shaftsShow(10, 1, 1, 0.03, 0)]) expect(none).toBe(0);
  });
});
