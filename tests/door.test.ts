import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import { OUTDOOR_JOBS, indoorJob } from '../src/sim/camp';
import { dayClimate, type Weather } from '../src/sim/climate';
import { fingerprint, replay, setupOf, verifySave } from '../src/sim/replay';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS, walker } from './bot';
import { playExpert } from './expert';
import { menuRows, suggest } from '../src/ui/menu';

/**
 * #245: a cabin's door can be shut, for a little warmth when it blows, against the look of the country and the light.
 * The door is seen and used in the 3D game; the rules are shared, so a run with it replays the same in both.
 */
const KIT = STRATEGY_KITS.trapper;
const put = (g: Game, type: Structure['type'], more: Partial<Structure> = {}): Structure => {
  const st: Structure = { id: g.s.nextStructId++, type, x: g.tx, y: g.ty, progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute, wear: 0, ...more };
  g.s.structures.push(st); return st;
};
const door = (g: Game) => g.actionsHere().filter((a) => a.id === 'door');
/** You in a cabin, on a day of this weather. */
const cabinIn = (weather: Weather, more: Partial<Structure> = {}) => {
  const g = new Game(newGame('door', 0, KIT)); let day = 2; while (dayClimate(g.s.seed, day).weather !== weather) if (++day > 200) throw new Error(`no ${weather} in this run`);
  g.s.minute = START_MINUTE + (day - 1) * 1440 + 4 * 60; g.s.lastDay = day;
  return { g, cabin: put(g, 'cabin', more) };
};

describe('#245 the cabin door', () => {
  it('can be shut and opened again: a minute each, the last of the cabin\'s jobs, and the scene says it, not the log', () => {
    const { g, cabin } = cabinIn('blizzard', { wear: 60 }), said = g.s.log.length;
    expect(cabin.doorShut, 'open to begin with').toBeFalsy(); expect(door(g).map((a) => a.label)).toEqual(['Shut the door']);
    const own = g.structureActions(cabin).map((a) => a.id); expect(own.at(-1)).toBe('door'); expect(own.length).toBeGreaterThan(1);
    let seen = 0; g.onStructures = () => { seen++; };
    const t = g.s.minute, a = door(g)[0]; expect(a.minutes).toBeLessThanOrEqual(2); a.run();
    expect(cabin.doorShut).toBe(true); expect(g.s.minute - t).toBe(a.minutes); expect(seen, 'the camp is drawn again').toBeGreaterThan(0); expect(door(g).map((x) => x.label)).toEqual(['Open the door']);
    door(g)[0].run(); expect(cabin.doorShut).toBe(false); expect(door(g).map((x) => x.label)).toEqual(['Shut the door']);
    expect(g.s.log.length).toBe(said);
  });

  it('is a job for indoors, and only a finished cabin has one', () => {
    const { g, cabin } = cabinIn('clear');
    expect(OUTDOOR_JOBS.has('door')).toBe(false); expect(indoorJob(g, door(g)[0], cabin)).toBe(true);
    cabin.built = false; expect(door(g)).toEqual([]);
    for (const type of ['leanto', 'debris', 'aframe', 'quinzhee'] as const) { g.s.structures = []; put(g, type); expect(door(g), type).toEqual([]); }
  });

  it('shut, it keeps you a little warmer when it blows, less in a worn cabin, and makes no odds in still air', () => {
    const more = (weather: Weather, wear = 0) => { const { g, cabin } = cabinIn(weather, { wear }), open = g.feelsLike().temp; cabin.doorShut = true; return g.feelsLike().temp - open; };
    expect(more('clear')).toBe(0); expect(more('overcast')).toBe(0);
    expect(more('wind')).toBeGreaterThanOrEqual(1); expect(more('blizzard')).toBeGreaterThan(more('wind')); expect(more('snow')).toBeLessThanOrEqual(more('wind'));
    // A little: nowhere near what the walls do, or a fire, or a sound cabin over a neglected one.
    const { g, cabin } = cabinIn('blizzard'); expect(more('blizzard')).toBeLessThanOrEqual(5); expect(more('blizzard')).toBeLessThan(g.shelterWarmth(cabin) * 0.12); expect(more('blizzard')).toBeLessThan(B.LAMP_WARMTH + 5);
    expect(more('blizzard', 100)).toBeLessThan(more('blizzard'));
  });

  it('a run that used it replays to the same end, and the save keeps it', () => {
    const g = playExpert('door-run', 0, KIT, 14, 'trapper').game, cabin = g.s.structures.find((st) => st.type === 'cabin' && st.built)!;
    expect(cabin, 'a cabin by day 14').toBeTruthy(); expect(walker(g)(cabin.x + 0.5, cabin.y + 0.5)).toBe(true);
    door(g)[0].run(); for (let i = 0; i < 90; i++) g.realTick(1, false); g.sleepAction(180).run(); door(g)[0].run(); door(g)[0].run();
    expect(cabin.doorShut).toBe(true); expect(g.s.inputs!.filter((e) => e[0] === 'a' && e[1] === 'door').map((e) => e[2])).toEqual(['Shut the door', 'Open the door', 'Shut the door']);
    expect(verifySave(g.s)).toMatchObject({ ok: true });
    const again = replay(setupOf(g.s), g.s.inputs!); expect(again.failedAt).toBeNull(); expect(fingerprint(again.game.s)).toEqual(fingerprint(g.s)); expect(again.game.s.structures).toEqual(g.s.structures);
    const loaded = new Game(JSON.parse(JSON.stringify(g.s))); expect(loaded.s.structures.find((st) => st.id === cabin.id)!.doorShut).toBe(true); expect(door(loaded).map((a) => a.label)).toEqual(['Open the door']);
  }, 60_000);

  it('a wrecked cabin that is put up again has its door open', () => {
    const { g, cabin } = cabinIn('clear', { wear: 95, doorShut: true });
    for (let i = 0; i < 60 && cabin.built; i++) g.storm(1);
    expect(cabin.built).toBe(false); expect(cabin.doorShut).toBeFalsy();
  });

  it('nothing nudges you to it: the E hint never offers it', () => {
    const { g } = cabinIn('blizzard'), rows = menuRows(g, door(g));
    expect(rows.map((r) => r.action!.id)).toEqual(['door']); expect(suggest(rows)).toBeNull();
  });
});
