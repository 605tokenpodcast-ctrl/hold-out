/** How the weather gets into a cabin whose chinking has worn out (#246). Looks only: it's worked out from the wear and the weather the rules already keep. */
import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { leaks, sifted, windIn } from '../src/drafts';
import { airNow } from '../src/sky';

describe('drafts', () => {
  it('come through the walls only once the chinking has worn: none while it is sound, a little from about 40, plainly by 50', () => {
    expect(leaks(undefined)).toBe(0); for (const wear of [0, 10, 25, 35]) expect(leaks(wear), `${wear}`).toBe(0);
    expect(leaks(42)).toBeGreaterThan(0.05); expect(leaks(42)).toBeLessThan(0.4); expect(leaks(50)).toBeGreaterThan(0.8); expect(leaks(100)).toBe(1);
    for (let w = 1; w <= 100; w++) expect(leaks(w)).toBeGreaterThanOrEqual(leaks(w - 1));
  });

  it('blow in a room the way the wind blows outside it, whichever way its door faces', () => {
    expect(windIn([0, -1]).map((v) => v + 0)).toEqual([-1, 0]); // the door to the south: your left as you look out of it is east, where the wind comes from
    for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const) {
      // A room's z runs out of the door and its x to the right of somebody coming in, over the map's x (east) and y (south).
      const l = Math.hypot(dx, dy), [x, z] = windIn([dx, dy]), east = x * -dy / l + z * -dx / l, south = x * dx / l + z * -dy / l;
      expect(east, `into ${dx}, ${dy}`).toBeCloseTo(-1, 9); expect(south, `into ${dx}, ${dy}`).toBeCloseTo(0, 9);
    }
  });
});

describe('snow blown in', () => {
  const game = (k: number) => new Game(newGame(`sift-${k}`, 0, []));

  it('lies there after a blizzard, thinly after plain snow, and is gone some hours after either', () => {
    let deep = 0, thin = 0, gone = 0;
    for (let k = 0; k < 4; k++) {
      const g = game(k), s = g.s; let storm = 0, snowing = 0, quiet = 1e9; // minutes on end of a full blizzard, of plain snow, and since any fell
      for (s.minute = 0; s.minute < 70 * 1440; s.minute += 20) {
        const a = airNow(g), lies = sifted(g);
        storm = a.snow > 0.95 && a.wind > 0.95 ? storm + 20 : 0; snowing = a.snow > 0.4 && a.snow < 0.6 && a.wind < 0.4 ? snowing + 20 : 0; quiet = a.snow > 0 ? 0 : quiet + 20;
        expect(lies).toBeGreaterThanOrEqual(0); expect(lies).toBeLessThanOrEqual(1);
        if (storm >= 300) { deep++; expect(lies, `${k} at ${s.minute}`).toBeGreaterThan(0.95); }
        if (snowing >= 700) { thin++; expect(lies, `${k} at ${s.minute}`).toBeGreaterThan(0.08); expect(lies, `${k} at ${s.minute}`).toBeLessThan(0.5); }
        if (quiet > 600) { gone++; expect(lies, `${k} at ${s.minute}`).toBe(0); }
      }
    }
    expect(deep, 'storms seen').toBeGreaterThan(10); expect(thin, 'snowy days seen').toBeGreaterThan(10); expect(gone).toBeGreaterThan(100);
  });

  it('is worked out from the clock, so it is the same after a reload and leaves the run alone', () => {
    const g = game(1); g.s.minute = 40 * 1440; const was = JSON.stringify(g.s), lies = sifted(g);
    expect(JSON.stringify(g.s)).toBe(was); expect(sifted(new Game(JSON.parse(was)))).toBe(lies);
  });
});
