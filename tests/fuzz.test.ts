import { describe, it, expect } from 'vitest';
import { migrateSave, newGame, worldFor, type GameState, type Twist } from '../src/sim/state';
import { KIT } from '../src/sim/data';
import { KITS, romp, replays, withHelp } from './fuzz';
import { campOn } from './winter-camp';
import { downed } from '../src/sim/carcass';

/** Seed, last day, whether trouble strikes in the middle of things, and the kind of run. */
const RUNS: [seed: number, days: number, trouble: boolean, twist?: Twist, mode?: 'wild'][] = [
  [1, 45, false], [2, 45, false], [4, 45, true], [16, 45, true], [14, 76, true],
  [6, 45, true, 'light'], [12, 45, false, 'lean'], [9, 45, true, 'hard'], [5, 45, true, undefined, 'wild'],
];

describe('a player who does anything at all', () => {
  const did = new Map<string, number>(), idle = new Map<string, number>();
  for (const [seed, days, trouble, twist, mode] of RUNS) {
    it(`run ${seed}${twist ? `, ${twist}` : ''}${mode ? `, ${mode}` : ''}${trouble ? ', with trouble' : ''}: holds together, and replays`, () => {
      const [run, parts] = withHelp(() => { const r = romp({ seed, days, twist, mode }); return [r, replays(r.game)]; }, trouble);
      expect(run.faults).toEqual([]);
      expect(parts).toBeNull();
      for (const [k, n] of run.did) did.set(k, (did.get(k) ?? 0) + n);
      for (const [k, n] of run.idle) idle.set(k, (idle.get(k) ?? 0) + n);
    }, 60_000);
  }
  // A cabin with a fire in it, the winter gear and a kill in the yard: most of these runs never build that much.
  for (const [seed, day, trouble] of [[31, 40, false], [32, 58, true], [33, 50, false], [34, 62, false]] as const) {
    it(`run ${seed}, from a cabin on day ${day}${trouble ? ', with trouble' : ''}: holds together`, () => {
      const run = withHelp(() => {
        const g = campOn(day, 9, { seed: 'cabin' + seed });
        Object.assign(g.s.inv, { snowshoes: 1, toboggan: 1, stick: 20, bough: 20, cordage: 6, hide: 6, water: 3 });
        downed(g, seed % 2 ? 'deer' : 'moose', 'Down.', 'Down.', 'Down.');
        return romp({ seed, days: day + 20, from: g.s });
      }, trouble);
      expect(run.faults).toEqual([]);
      for (const [k, n] of run.did) did.set(k, (did.get(k) ?? 0) + n);
      for (const [k, n] of run.idle) idle.set(k, (idle.get(k) ?? 0) + n);
    }, 60_000);
  }
  it('gets round nearly every job there is, with everything you can pack, and no job never does a thing', () => {
    expect(KIT.map((k) => k.id).filter((k) => !KITS.flat().includes(k))).toEqual([]);
    expect(did.size).toBeGreaterThan(105);
    // Looking over a quiet lodge only says so.
    expect([...did].filter(([k, n]) => k !== 'lodge' && n >= 5 && idle.get(k) === n).map(([k]) => k)).toEqual([]);
  });
});

/** What a save held when version 3 began. Every field since then is filled in as the save loads, or may be missing. */
const FIRST = {
  save: ['version', 'seed', 'seedText', 'slot', 'name', 'minute', 'x', 'y', 'kit', 'inv', 'objAmount', 'structures', 'nextStructId', 'iceHoles', 'log', 'journal', 'stats', 'survivor', 'exit', 'rng', 'lastDay', 'dayFlags', 'realMsPlayed', 'comfortUses', 'gear', 'despairMin', 'frostbite', 'lastCheckinDay', 'resolveMin'],
  survivor: ['core', 'stomach', 'weight', 'startWeight', 'hydration', 'morale', 'fatigue', 'wetness', 'cut', 'sprainMin', 'illnessMin', 'hypoMin', 'dehydMin', 'warned'],
  gear: ['matches', 'hooks', 'snarewire', 'cord', 'nets'],
  dayFlags: ['day', 'used', 'kcalEaten', 'events'],
  structure: ['id', 'type', 'x', 'y', 'progress', 'built', 'fuel', 'lastCheck'],
};
const only = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k)));

describe('a save from the first days of version 3', () => {
  for (const [seed, day] of [[1, 9], [2, 24], [7, 33]]) {
    it(`left on day ${day}, plays on`, () => {
      const run = withHelp(() => {
        // Those runs were on the small map (#41).
        const s = newGame('old' + seed, 0, KITS[seed % KITS.length]), drop = worldFor(s.seed, 1).drops[0];
        const { game } = romp({ seed, days: day - 1, from: { ...s, worldGen: 1, x: drop.x + 0.5, y: drop.y + 0.5 } });
        expect(game.s.exit).toBeNull();
        const raw = only(JSON.parse(JSON.stringify(game.s)), FIRST.save) as unknown as GameState;
        raw.survivor = only(raw.survivor, FIRST.survivor) as unknown as GameState['survivor'];
        raw.gear = only(raw.gear, FIRST.gear) as GameState['gear'];
        raw.dayFlags = only(raw.dayFlags, FIRST.dayFlags) as GameState['dayFlags'];
        raw.structures = raw.structures.map((st) => only(st, FIRST.structure)) as unknown as GameState['structures'];
        return romp({ seed: seed + 100, days: day + 6, from: migrateSave(raw)! });
      });
      expect(run.faults).toEqual([]);
      expect(run.game.day).toBeGreaterThan(day);
    }, 60_000);
  }
});
