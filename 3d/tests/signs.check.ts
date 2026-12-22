import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { hash2 } from '../../src/sim/rng';
import { scatSpot } from '../../src/game/critter-spots';
import { PX, Tracks } from '../src/tracks';
import type { Marks } from '../src/fx';

/** What the 3D sign layer puts on the ground, without drawing it. */
function marksOf(g: Game) {
  const got: { kind: string; x: number; y: number }[] = [];
  const marks = { clear: () => { got.length = 0; }, add: (kind: string, x: number, y: number) => { got.push({ kind, x, y }); }, done: () => {} } as unknown as Marks;
  const t = new Tracks(g, marks, '', () => false);
  t.update(1);
  return got;
}

describe('animal sign in 3D', () => {
  it("#143: a raider's scat lies where the 2D game puts it, beside its prints", () => {
    const g = new Game(newGame('scat-check', 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix']));
    const s = g.s, x = Math.floor(s.x), y = Math.floor(s.y);
    expect(marksOf(g).some((m) => m.kind === 'scat')).toBe(false);
    s.raider = { kind: 'wolverine', target: 'camp', x, y, foundDay: g.day, nights: 0 } as unknown as typeof s.raider;
    const got = marksOf(g), sc = scatSpot(g.world, x, y, hash2(s.seed ^ 0x7a1d, g.day * 4096 + x * 64 + y));
    expect(sc).not.toBeNull();
    expect(got.some((m) => m.kind === 'paw')).toBe(true);
    const scat = got.filter((m) => m.kind === 'scat');
    expect(scat).toHaveLength(1);
    expect(scat[0].x).toBeCloseTo(sc!.x / PX, 5); expect(scat[0].y).toBeCloseTo(sc!.y / PX, 5);
    s.raider = null;
    expect(marksOf(g).some((m) => m.kind === 'scat')).toBe(false);
  });
  it('#141: a route walked again and again wears to bare ground, and grows back once you stop', () => {
    const g = new Game(newGame('wear-check', 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix']));
    const marks = { clear() {}, add() {}, done() {} } as unknown as Marks, t = new Tracks(g, marks, '', () => false);
    const x = Math.floor(g.s.x), y = Math.floor(g.s.y), i = g.idx(x, y), j = g.idx(x + 1, y);
    t.stepOn(x + 1, y);
    expect(t.wornAt(j)).toBe(0); // once is nothing
    const rev = t.wearRev;
    for (let k = 0; k < 20; k++) { t.stepOn(x, y); g.s.minute += 20; }
    expect(t.wornAt(i)).toBe(1);
    expect(t.wearRev).toBeGreaterThan(rev);
    const seen: number[] = []; t.eachWorn((a, b, v) => { if (a === x && b === y) seen.push(v); });
    expect(seen).toEqual([1]);
    g.s.minute += 3 * 1440;
    expect(t.wornAt(i)).toBeGreaterThan(0.4); expect(t.wornAt(i)).toBeLessThan(1);
    g.s.minute += 4 * 1440;
    expect(t.wornAt(i)).toBe(0);
  });
});
