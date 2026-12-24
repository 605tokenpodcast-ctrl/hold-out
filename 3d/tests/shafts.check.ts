import { describe, expect, it } from 'vitest';
import { getsThrough, shaftsShow, type Trunk } from '../src/shafts';

describe('shafts of sun', () => {
  const low = { x: 0.95, y: 0.3, z: 0 };
  it('stand beside a tree, not behind it nor out in the open', () => {
    const trees = [{ x: 8, z: 0, h: 9, r: 2 }];
    expect(getsThrough(0, 0, low, trees)).toBe(false);
    expect(getsThrough(0, 1.5, low, trees)).toBe(true);
    expect(getsThrough(0, 9, low, trees)).toBe(false);
  });
  it('passes over the trees far from the way without missing one that matters', () => {
    // Every tree at every metre of the way, as plainly as it can be put.
    const plain = (x: number, z: number, to: typeof low, trees: Trunk[]) => {
      let near = false;
      for (let d = 1; d < 30 && d * to.y < 9; d++) for (const t of trees) if (d * to.y <= t.h) { const gap = Math.hypot(x + to.x * d - t.x, z + to.z * d - t.z) - t.r * (1 - d * to.y / t.h) * 0.5; if (gap < 0) return false; if (gap < 1.1) near = true; }
      return near;
    };
    let a = 5; const u = () => (a = a * 48271 % 2147483647) / 2147483647, met = [0, 0];
    for (let k = 0; k < 400; k++) {
      const trees = Array.from({ length: 1 + Math.floor(u() * 60) }, () => ({ x: u() * 70 - 35, z: u() * 70 - 35, h: 2 + u() * 9, r: 0.5 + u() * 4 })), up = u() * 0.5, round = u() * 6.283, side = Math.sqrt(1 - up * up), to = { x: Math.cos(round) * side, y: up, z: Math.sin(round) * side };
      for (let i = 0; i < 10; i++) { const x = u() * 50 - 25, z = u() * 50 - 25, want = plain(x, z, to, trees); expect(getsThrough(x, z, to, trees)).toBe(want); met[want ? 1 : 0]++; }
    }
    expect(Math.min(...met)).toBeGreaterThan(500);
  });
  it('need a low, clear sun and trees round you, and show best in mist', () => {
    expect(shaftsShow(10, 1, 0.1, 0.03, 0)).toBeGreaterThan(0.8);
    expect(shaftsShow(10, 1, 0.1, 0, 0)).toBeLessThan(0.4);
    for (const none of [shaftsShow(-2, 1, 0.1, 0.03, 0), shaftsShow(40, 1, 0.1, 0.03, 0), shaftsShow(10, 0.1, 0.1, 0.03, 0), shaftsShow(10, 1, 1, 0.03, 0)]) expect(none).toBe(0);
  });
});
