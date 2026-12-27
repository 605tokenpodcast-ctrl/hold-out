/** #291: green wood off a living tree, and dry wood off a dead one. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { campOn, job, plainDay, put, said, when } from './winter-camp';
import { feed, greenOf, timber } from '../src/sim/wood';

const camp = (inv: Record<string, number>, day = 34, hour = 12) => { const g = campOn(day, hour); Object.assign(g.s.inv, inv); return g; };
const fire = (g: ReturnType<typeof campOn>) => g.s.structures.find((s) => s.type === 'campfire')!;

describe('#291 green wood and dry', () => {
  it('a living tree gives green logs, a dead one dry', () => {
    const got = (type: string, id: string) => {
      const g = campOn(5, 12);
      const o = g.world.objects.find((x) => x.type === type)!;
      g.s.x = o.x + 0.5; g.s.y = o.y + 0.5; put(g, 'debris', o.x, o.y); // camp is right here: no hauling
      g.s.gear.edge = 100; job(g, id)!.run();
      return [g.count('log'), g.count('green_spruce'), g.count('green_birch')];
    };
    expect(got('spruce', 'fell')).toEqual([0, expect.any(Number), 0]); expect(got('spruce', 'fell')[1]).toBeGreaterThan(3);
    expect(got('birch', 'fell')[2]).toBeGreaterThan(3); expect(got('birch', 'fell')[0]).toBe(0);
    expect(got('snag', 'snag')).toEqual([B.SNAG_LOGS, 0, 0]);
  });

  it('green wood will not catch on a new fire, nor on coals', () => {
    const g = camp({ green_spruce: 5, stick: 4, bark: 2 });
    const f = fire(g); Object.assign(f, { fuel: 0, coals: 0 });
    job(g, 'relight')!.run();
    expect(f.fuel).toBeGreaterThan(0);
    expect(job(g, 'fuel-gspruce')!.disabled).toMatch(/coals/);
    f.fuel = 200; f.lit = g.s.minute - B.GREEN_BED;
    expect(job(g, 'fuel-gspruce')!.disabled).toBeUndefined();
    Object.assign(f, { fuel: 0, coals: 60 });
    expect(job(g, 'fuel-gspruce')).toBeUndefined();
  });

  it('gives less warmth, cooks slower and smokes, the more of the fire is green', () => {
    const at = (kind: 'log' | 'green_spruce' | 'green_birch') => {
      const g = camp({ meat_raw: 1000 }); const f = fire(g); f.fuel = 0; f.lit = 0; feed(g, f, kind, 400);
      return [g.feelsLike().temp, job(g, 'cook')!.minutes];
    };
    const [dry, slowDry] = at('log'), [spruce, slowSpruce] = at('green_spruce'), [birch] = at('green_birch');
    expect(dry - spruce).toBeCloseTo(35 * B.GREEN_COLD.green_spruce, 0);
    expect(birch).toBeGreaterThan(spruce); expect(birch).toBeLessThan(dry);
    expect(slowSpruce).toBeGreaterThan(slowDry);
  });

  it('burns down with the rest of the fire, and out with it', () => {
    const g = camp({}); const f = fire(g); f.fuel = 0; feed(g, f, 'log', 120); feed(g, f, 'green_spruce', 120);
    expect(greenOf(f)).toEqual([0.5, 0]);
    g.advance(100, 1);
    expect(greenOf(f)[0]).toBeCloseTo(0.5, 2);
    g.advance(600, 1);
    expect(f.fuel).toBe(0); expect(greenOf(f)).toEqual([0, 0]); expect(f.wetSpruce).toBeUndefined();
  });

  it('is dry after weeks in the stack, a felling at a time', () => {
    const g = camp({}); const day = plainDay(g, 40);
    g.s.drying = [['green_spruce', day - B.SEASON_DAYS + 1, 4], ['green_birch', day, 5]]; Object.assign(g.s.inv, { green_spruce: 4, green_birch: 5 });
    when(g, day, 23.9); g.advance(30, 1);
    expect([g.count('log'), g.count('green_spruce'), g.count('green_birch')]).toEqual([4, 0, 5]);
    expect(said(g).some((t) => /dried|dry/.test(t))).toBe(true);
    expect(g.s.drying).toEqual([['green_birch', day, 5]]);
  });

  it('builds as well as dry wood, and the green goes first', () => {
    const g = camp({ log: 3, green_spruce: 6, cordage: 3 }, 12); g.s.structures = [];
    expect(timber(g)).toBe(9);
    const a = g.buildOptions().find((o) => o.id === 'build-cache')!;
    expect(a.disabled).toBeUndefined(); a.run();
    expect([g.count('log'), g.count('green_spruce')]).toEqual([1, 0]);
  });

  it('green spruce spits: at your coat, and at a tarp pitched by the fire', () => {
    const night = (kind: 'log' | 'green_spruce') => {
      const g = camp({}); g.s.structures = []; put(g, 'leanto', g.tx, g.ty); const f = put(g, 'campfire', g.tx, g.ty + 1, { lit: 0 });
      for (let i = 0; i < 60; i++) { f.fuel = 0; feed(g, f, kind, 400); Object.assign(g.s.survivor, { core: 98.6, hydration: 90, stomach: 2500 }); g.advance(60, 1); }
      return [g.s.gear.coat, g.s.gear.tarp];
    };
    expect(night('log')[1]).toBe(100);
    const [coat, tarp] = night('green_spruce');
    expect(coat).toBeLessThan(98); expect(tarp).toBeLessThan(100);
  });
});
