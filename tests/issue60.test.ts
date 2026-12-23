// #60: your trail stays. Prints last in game time and fill with new snow (or wash out of sand
// and bog in the rain), so you can follow them home. Looks only, kept outside the save.
import { describe, it, expect } from 'vitest';
import { dayClimate, type Weather } from '../src/sim/climate';
import { Tile } from '../src/sim/world';
import { FillClock, printAlpha, printKind, packTrail, unpackTrail, TRAIL_CAP, type TrailPoint } from '../src/game/trail';

const SEEDS = Array.from({ length: 30 }, (_, i) => 4242 + i * 104729);
const at = (day: number, hour: number) => (day - 1) * 1440 + Math.round(hour * 60);
const pt = (minute: number, soft = false): TrailPoint => ({ x: 100, y: 100, ang: 0, minute, soft });
/** The first seed and day where the days from `day` on have these weathers. */
function find(...wx: Weather[]): { seed: number; day: number } {
  for (const seed of SEEDS) for (let day = 2; day < 70; day++) {
    if (wx.every((w, i) => dayClimate(seed, day + i).weather === w)) return { seed, day };
  }
  throw new Error('no such run of weather: ' + wx.join(','));
}

describe('#60 a trail that lasts', () => {
  it('out and back over a clear afternoon: the outbound trail is still plain (the old prints faded in about an hour)', () => {
    const { seed, day } = find('clear');
    const clock = new FillClock(seed);
    const out = pt(at(day, 13));
    expect(printAlpha(clock, out, at(day, 13))).toBeCloseTo(0.8);
    expect(printAlpha(clock, out, at(day, 14.1))).toBeGreaterThan(0.75); // the old PRINT_LIFE was ~63 game minutes
    expect(printAlpha(clock, out, at(day, 18))).toBeGreaterThan(0.7);
  });

  it('dry days keep it for days, softer with age', () => {
    const { seed, day } = find('clear', 'clear', 'overcast');
    const clock = new FillClock(seed);
    const p = pt(at(day, 10));
    const a = [at(day, 20), at(day + 1, 20), at(day + 2, 20)].map((m) => printAlpha(clock, p, m));
    expect(a[0]).toBeGreaterThan(a[1]);
    expect(a[1]).toBeGreaterThan(a[2]);
    expect(a[2]).toBeGreaterThan(0.35);
  });

  it('the next snow day fills it in', () => {
    const { seed, day } = find('clear', 'snow');
    const clock = new FillClock(seed);
    const p = pt(at(day, 15));
    expect(printAlpha(clock, p, at(day, 23.9))).toBeGreaterThan(0.7);
    expect(printAlpha(clock, p, at(day + 1, 10))).toBeLessThan(0.4); // half filled by mid-morning
    expect(printAlpha(clock, p, at(day + 1, 23.9))).toBe(0);
  });

  it('a blizzard fills it in a few hours, wind blurs it faster than calm', () => {
    const b = find('blizzard');
    expect(printAlpha(new FillClock(b.seed), pt(at(b.day, 1)), at(b.day, 5.5))).toBe(0);
    const w = find('wind'), c = find('clear');
    const windy = printAlpha(new FillClock(w.seed), pt(at(w.day, 0)), at(w.day, 23.9));
    const calm = printAlpha(new FillClock(c.seed), pt(at(c.day, 0)), at(c.day, 23.9));
    expect(windy).toBeLessThan(calm * 0.6);
    expect(windy).toBeGreaterThan(0);
  });

  it('shallow prints in sand or bog are gone with the next rain', () => {
    const { seed, day } = find('clear', 'rain');
    const clock = new FillClock(seed);
    const p = pt(at(day, 12), true);
    expect(printAlpha(clock, p, at(day, 20))).toBeGreaterThan(0.35);
    expect(printAlpha(clock, p, at(day + 1, 3))).toBe(0);
  });

  it('prints only where a boot leaves one', () => {
    expect(printKind(0.3, Tile.Meadow, Tile.Sand, Tile.Bog)).toBe('snow');
    expect(printKind(0, Tile.Sand, Tile.Sand, Tile.Bog)).toBe('soft');
    expect(printKind(0.1, Tile.Bog, Tile.Sand, Tile.Bog)).toBe('soft');
    expect(printKind(0.1, Tile.Meadow, Tile.Sand, Tile.Bog)).toBeNull();
    expect(printKind(0, Tile.Forest, Tile.Sand, Tile.Bog)).toBeNull();
  });

  it('the fill clock only ever moves forward, and is the same every time', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const clock = new FillClock(seed);
      let prev = -1;
      for (let m = 0; m < 60 * 1440; m += 97) {
        const f = clock.at(m, false);
        expect(f).toBeGreaterThanOrEqual(prev);
        prev = f;
      }
      expect(clock.fill(at(10, 8), at(10, 8), false)).toBe(0);
      expect(new FillClock(seed).at(at(30, 12), true)).toBe(clock.at(at(30, 12), true));
    }
  });
});

describe('#60 kept on the device, outside the save', () => {
  it('packs and unpacks for the same run only, capped', () => {
    const pts: TrailPoint[] = [{ x: 12.4, y: 80.6, ang: 1.5708, minute: 900, soft: false }, { x: 30, y: 81, ang: -0.5, minute: 905, soft: true }];
    const back = unpackTrail('a|1', packTrail('a|1', pts));
    expect(back).toEqual([{ x: 12, y: 81, ang: 1.57, minute: 900, soft: false }, { x: 30, y: 81, ang: -0.5, minute: 905, soft: true }]);
    const shod: TrailPoint[] = [{ x: 5, y: 6, ang: 0, minute: 910, soft: false, shoe: true }, { x: 7, y: 6, ang: 0, minute: 911, soft: true, shoe: true }];
    expect(unpackTrail('a|1', packTrail('a|1', shod))).toEqual(shod); // #197: a snowshoe's stays a snowshoe's
    expect(unpackTrail('b|1', packTrail('a|1', pts))).toEqual([]);
    expect(unpackTrail('a|1', null)).toEqual([]);
    const many = Array.from({ length: TRAIL_CAP + 50 }, (_, i) => pt(i));
    const kept = unpackTrail('a|1', packTrail('a|1', many));
    expect(kept.length).toBe(TRAIL_CAP);
    expect(kept[0].minute).toBe(50);
  });
});
