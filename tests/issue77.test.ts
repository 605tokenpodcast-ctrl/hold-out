// #76 sound from a direction, #77 wildlife you hear before you see, #80 a soundscape by season
// and place. Audio only: these are the pure rules behind it; nothing here changes the sim.
import { describe, it, expect } from 'vitest';
import {
  placeAt, PAN_MAX, placeFrom, ambienceMix, pickAmb, ambWait, SIGHT_CALL, trackCall, tracksAround, tracksAudible,
  type AmbIn, type Amb,
} from '../src/ui/ambience';
import { AMB_VOICE, CALL_VOICE } from '../src/ui/voices';
import { HABITAT } from '../src/game/critter-spots';
import { Tile } from '../src/sim/world';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { sunTimes, goldenWindow } from '../src/sim/climate';

describe('#76 sounds come from where they are', () => {
  it('pans by side: east right, west left, straight ahead centred', () => {
    expect(placeAt(10, 0).pan).toBeGreaterThan(0.5);
    expect(placeAt(-10, 0).pan).toBeLessThan(-0.5);
    expect(placeAt(0, -20).pan).toBe(0);
    // A far sound mostly ahead stays near the middle (bearing, not distance).
    expect(Math.abs(placeAt(5, -60).pan)).toBeLessThan(0.1);
  });

  it('never all in one ear, and eases to the middle close up', () => {
    for (const dx of [-100, -10, 10, 100]) expect(Math.abs(placeAt(dx, 0).pan)).toBeLessThanOrEqual(PAN_MAX);
    expect(placeAt(1, 0).pan).toBeCloseTo(0.25);
  });

  it('the fire flips sides as you walk past it', () => {
    const fireX = 10;
    expect(placeAt(fireX - 8, 0).pan).toBeGreaterThan(0); // fire to the east of you
    expect(placeAt(fireX - 12, 0).pan).toBeLessThan(0); // now behind you to the west
  });

  it('quieter with distance: half-loud at its reach; far voices can opt out', () => {
    expect(placeAt(0, 0).gain).toBe(1);
    expect(placeAt(12, 0, 12).gain).toBeCloseTo(0.5);
    expect(placeAt(30, 0, 12).gain).toBeLessThan(placeAt(10, 0, 12).gain);
    expect(placeAt(40, 0, Infinity).gain).toBe(1);
  });
});

describe('#77 wildlife you hear', () => {
  it('every kind of sighting has its own call, and every call has a voice', () => {
    const kinds = Object.keys(HABITAT) as (keyof typeof SIGHT_CALL)[];
    expect(kinds.sort()).toEqual(Object.keys(SIGHT_CALL).sort());
    const calls = kinds.map((k) => SIGHT_CALL[k]);
    expect(new Set(calls).size).toBe(calls.length);
    for (const c of calls) expect(typeof CALL_VOICE[c]).toBe('function');
  });

  it('moose grunt or call only in the early fall rut, deer snort; otherwise brush', () => {
    const us = Array.from({ length: 20 }, (_, i) => i / 20);
    const early = new Set(us.map((u) => trackCall('moose', 5, u)));
    expect(early).toEqual(new Set(['grunt', 'cow', 'brush']));
    expect(new Set(us.map((u) => trackCall('moose', 20, u)))).toEqual(new Set(['brush']));
    const deer = new Set(us.map((u) => trackCall('deer', 5, u)));
    expect(deer).toEqual(new Set(['snort', 'brush']));
  });

  it('big game is heard at dawn and dusk only, not after a loud noise or in a blizzard', () => {
    const { rise, set } = sunTimes(3);
    expect(tracksAudible(3, set - 1, false, 'clear')).toBe(true);
    expect(tracksAudible(3, rise + 0.5, false, 'clear')).toBe(true);
    expect(tracksAudible(3, 12.5, false, 'clear')).toBe(false);
    expect(tracksAudible(3, set - 1, true, 'clear')).toBe(false);
    expect(tracksAudible(3, set - 1, false, 'blizzard')).toBe(false);
    // The same window as the hunt's good light.
    for (let h = 0; h < 24; h += 0.25) expect(tracksAudible(3, h, false, 'clear')).toBe(goldenWindow(3, h));
  });

  it('honest: sounds only come from chunks that really have tracks today, within 3 chunks', () => {
    const g = new Game(newGame('tracks-sound', 0, []));
    let some = 0, none = 0;
    for (let y = 10; y < g.world.h - 10; y += 9) for (let x = 10; x < g.world.w - 10; x += 9) {
      const found = tracksAround(g, x + 0.5, y + 0.5);
      for (const f of found) {
        expect(g.tracksIn(f.chunk)).toBe(true);
        expect(Math.hypot(f.x - x, f.y - y)).toBeLessThan(4 * 4 * 1.5);
        expect([Tile.Forest, Tile.Meadow, Tile.Bog]).toContain(g.tileAt(Math.floor(f.x), Math.floor(f.y)));
      }
      if (found.length) some++; else none++;
    }
    expect(some).toBeGreaterThan(0);
    // Turn every chunk's tracks off: silence everywhere.
    const quiet = { inBounds: g.inBounds.bind(g), tileAt: g.tileAt.bind(g), chunkOf: g.chunkOf.bind(g), tracksIn: () => false };
    expect(tracksAround(quiet, 50, 50)).toEqual([]);
    void none;
  });
});

describe('#80 a soundscape by season and place', () => {
  const base: AmbIn = { day: 3, hour: 11, dark: 0, place: 'forest', weather: 'clear', air: 40, frozen: false, hushed: false, golden: false };
  const at = (x: Partial<AmbIn>) => ambienceMix({ ...base, ...x });
  const has = (r: Partial<Record<Amb, number>>, k: Amb) => (r[k] ?? 0) > 0;

  it('day 3 forest, day 3 shore, day 25 forest and day 45 night all sound different', () => {
    const f3 = at({}), s3 = at({ place: 'shore' }), f25 = at({ day: 25, air: 15, frozen: true }), n45 = at({ day: 45, hour: 2, dark: 1, air: -28, frozen: true });
    // Late fall woods: songbirds, chickadees, a woodpecker, geese going over. No water.
    for (const k of ['song', 'chickadee', 'woodpecker', 'geese'] as Amb[]) expect(has(f3, k)).toBe(true);
    expect(has(f3, 'lap')).toBe(false);
    // The shore laps and has gulls.
    expect(has(s3, 'lap') && has(s3, 'gull')).toBe(true);
    expect(s3.song!).toBeLessThan(f3.song!);
    // Freeze-up woods: squirrels, jays and ravens; the songbirds and geese have gone.
    for (const k of ['squirrel', 'jay', 'raven'] as Amb[]) expect(has(f25, k)).toBe(true);
    expect(has(f25, 'song') || has(f25, 'geese')).toBe(false);
    // A deep winter night: near silence, only the trees popping in the cold.
    expect(Object.keys(n45)).toEqual(['pop']);
    const keys = [f3, s3, f25, n45].map((r) => Object.keys(r).sort().join(','));
    expect(new Set(keys).size).toBe(4);
  });

  it('the geese thin out and are gone before the freeze', () => {
    const g = [1, 5, 9, 12, 13, 20].map((day) => at({ day }).geese ?? 0);
    expect(g[0]).toBeGreaterThan(g[1]);
    expect(g[1]).toBeGreaterThan(g[2]);
    expect(g[4]).toBe(0);
    expect(g[5]).toBe(0);
  });

  it('a loud noise hushes the small birds; a blizzard silences birds; night has no songbirds', () => {
    const hushed = at({ hushed: true });
    for (const k of ['song', 'chickadee', 'woodpecker', 'squirrel', 'jay', 'grouse', 'ptarmigan'] as Amb[]) expect(hushed).not.toHaveProperty(k);
    expect(Object.keys(at({ weather: 'blizzard' }))).toEqual([]);
    expect(has(at({ dark: 1, hour: 23 }), 'song')).toBe(false);
  });

  it('trees pop only in hard cold, and the bog drips only before it freezes', () => {
    expect(has(at({ day: 40, air: -5, frozen: true }), 'pop')).toBe(false);
    expect(at({ day: 40, air: -35, frozen: true }).pop!).toBeGreaterThan(at({ day: 40, air: -18, frozen: true }).pop!);
    expect(has(at({ place: 'bog', air: 45 }), 'drip')).toBe(true);
    expect(has(at({ place: 'bog', day: 30, air: 10, frozen: true }), 'drip')).toBe(false);
  });

  it('place from the tiles round you', () => {
    const fill = (t: Tile) => Array<Tile>(25).fill(t);
    expect(placeFrom(fill(Tile.Forest), false)).toBe('forest');
    expect(placeFrom(fill(Tile.Meadow), false)).toBe('meadow');
    const bog = fill(Tile.Meadow); bog[12] = Tile.Bog;
    expect(placeFrom(bog, false)).toBe('bog');
    const shore = fill(Tile.Forest); shore[0] = Tile.Water;
    expect(placeFrom(shore, false)).toBe('shore');
    expect(placeFrom(shore, true)).toBe('forest');
    expect(placeFrom(fill(Tile.Deep), true)).toBe('ice');
  });

  it('every voice exists; picks follow the rates; waits stay between 3 and 60 s', () => {
    for (const k of Object.keys(AMB_VOICE)) expect(typeof AMB_VOICE[k as Amb]).toBe('function');
    const r = { song: 3, raven: 1 };
    const n = Array.from({ length: 400 }, (_, i) => pickAmb(r, (i + 0.5) / 400)).filter((v) => v === 'song').length;
    expect(n).toBe(300);
    expect(pickAmb({}, 0.5)).toBeNull();
    for (const u of [0, 0.5, 1]) {
      expect(ambWait(at({}), u)).toBeGreaterThanOrEqual(3);
      expect(ambWait(at({ day: 45, dark: 1, air: 0 }), u)).toBeLessThanOrEqual(60);
    }
  });
});
