// #119: the thirst on the figure (#116) shows in a shelter too. The motion is one pure function, read
// by the world screen and the shelter's room alike; the swallow's sound is still timed in one place.
import { describe, it, expect } from 'vitest';
import { thirstDip } from '../src/game/body';

/** The #116 motion as it was written inside the world screen, to hold the outdoor look unchanged. */
function before(t: number, rasp: boolean, parchedStill: boolean, now: number): number {
  let dy = 0;
  if (rasp) for (const at of [0, 260]) { const u = (t - at) / 140; if (u >= 0 && u < 1) dy += 1.3 * Math.sin(Math.PI * u) * (1 - u); }
  const sw = (t - (rasp ? 300 : 0)) / 420;
  if (sw >= 0 && sw < 1) dy += 0.9 * Math.sin(Math.PI * sw);
  if (parchedStill) dy += 0.45 * Math.sin(now / 1100);
  return dy;
}

describe('#119: thirst shows on the figure in a shelter too', () => {
  it('a plain swallow is one dip of about a pixel, then nothing', () => {
    const at = (ms: number) => thirstDip(ms, false, false, 5000);
    expect(at(-50)).toBe(0);
    expect(at(210)).toBeCloseTo(0.9, 5);
    expect(at(100)).toBeGreaterThan(0.4);
    expect(at(420)).toBe(0);
    expect(at(5000)).toBe(0);
  });

  it('badly parched: two sharp jerks of a cough, then the swallow, late', () => {
    const at = (ms: number) => thirstDip(ms, true, false, 5000);
    expect(at(50)).toBeGreaterThan(0.5); // first jerk
    expect(at(200)).toBe(0); // between the jerks
    expect(at(310)).toBeGreaterThan(0.5); // second jerk
    expect(at(510)).toBeCloseTo(0.9, 5); // the swallow, 300 ms late
    expect(at(800)).toBe(0);
  });

  it('standing parched, a slow bob; walking, none', () => {
    const ys = Array.from({ length: 80 }, (_, i) => thirstDip(1e9, true, true, i * 100));
    expect(Math.max(...ys)).toBeGreaterThan(0.4);
    expect(Math.min(...ys)).toBeLessThan(-0.4);
    expect(thirstDip(1e9, true, false, 1234)).toBe(0);
  });

  it('outside, the figure moves exactly as before', () => {
    for (let t = -100; t < 1500; t += 7) for (const rasp of [false, true]) for (const still of [false, true]) {
      expect(thirstDip(t, rasp, still, t * 3 + 17)).toBe(before(t, rasp, still, t * 3 + 17));
    }
  });

  it('the shelter figure reads the same offset, and the sound is still timed only by the world screen', () => {
    const src = import.meta.glob('../src/game/{interior,WorldScene}.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const room = src['../src/game/interior.ts'], world = src['../src/game/WorldScene.ts'];
    expect(room).toMatch(/player\.setPosition\([^;]*ws\.thirstDy\(moving\)/);
    expect(world).toMatch(/player\.setPosition\([^;]*this\.thirstDy\(moving\)/);
    expect(room).not.toMatch(/sound\.thirst\(/);
    expect(world.match(/sound\.thirst\(/g)).toHaveLength(1);
  });
});
