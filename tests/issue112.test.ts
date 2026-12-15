import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import * as B from '../src/sim/balance';

/**
 * #112: under skilled play the bow outlasted every other kit by 10-14 days (one kill fed you for a month or two),
 * and the slingshot was the weakest pick in the game. Now a kill is less meat and comes less often, a moose is
 * no bigger in deep winter, and the slingshot is a quick hour near camp that lands more birds and costs no spirit
 * when it misses. Kit survey numbers (expert bots, 30 seeds x 2 drops) are in the issue.
 */
const hunter = (day: number, kit = ['axe', 'saw', 'knife', 'pot', 'line', 'bow', 'tarp', 'paracord', 'salt', 'trailmix']) => {
  const g = new Game(newGame('i112', 3, kit));
  g.s.minute = START_MINUTE + (day - 1) * 1440;
  g.s.lastDay = day;
  return g;
};
/** Rolls handed out in order, then 0.99 (a miss) for anything after. */
const rolls = (g: Game, xs: number[]) => { let n = 0; g.shared = () => () => (n < xs.length ? xs[n++] : 0.99); };

describe('#112 kit balance', () => {
  it('a miss with the slingshot costs the hour, not your spirits; a long stalk with the bow still wears on you', () => {
    const g = hunter(10, ['axe', 'saw', 'knife', 'pot', 'line', 'slingshot', 'tarp', 'paracord', 'salt', 'trailmix']);
    rolls(g, []);
    const m = g.s.survivor.morale;
    g.hunt('sling');
    expect(g.s.survivor.morale).toBe(m);
    expect(g.s.log.at(-1)!.text).toMatch(/slingshot and nothing/);
    const b = hunter(10);
    rolls(b, []);
    const mb = b.s.survivor.morale;
    b.hunt('bow');
    expect(b.s.survivor.morale).toBeLessThan(mb);
  });

  it('the slingshot lands more small game an hour than it did (0.28 against 0.2, before light and weather)', () => {
    const g = hunter(10, ['axe', 'saw', 'knife', 'pot', 'line', 'slingshot', 'tarp', 'paracord', 'salt', 'trailmix']);
    const o = g.huntOdds('sling');
    expect(o.big).toBe(0);
    const scale = o.small / B.SMALL_GAME_SLING; // the light-and-weather factor of this hour
    expect(o.small).toBeCloseTo(0.28 * scale, 6);
    expect(B.SMALL_GAME_SLING).toBeGreaterThan(0.25);
  });

  it('a kill is a few weeks of meat, not a couple of months: deer 24,000, moose 55,000, in any season', () => {
    for (const [day, mooseRoll, kind, kcal] of [[10, 0.9, 'deer', 24000], [10, 0.1, 'moose', 55000], [40, 0.1, 'moose', 55000]] as const) {
      const g = hunter(day);
      g.huntOdds = () => ({ big: 1, small: 0, tracks: true, light: '', noisy: false });
      rolls(g, [0, mooseRoll]);
      g.hunt('bow');
      expect(g.s.carcass!.kind).toBe(kind);
      expect(g.count('meat_raw') + g.count('fat') + g.s.carcass!.kcal, `${kind} day ${day}`).toBe(g.dressed(kcal));
    }
  });

  it('big game with fresh tracks comes about one hunt in fourteen in good light, not one in eight', () => {
    expect(B.BIG_GAME_TRACKS).toBeLessThanOrEqual(0.07);
    const g = hunter(10);
    g.tracksIn = () => true;
    const o = g.huntOdds('bow');
    expect(o.tracks).toBe(true);
    expect(o.big).toBeCloseTo(0.07 * (o.big / B.BIG_GAME_TRACKS), 6); // 0.07 x this hour's light and weather
  });
});
