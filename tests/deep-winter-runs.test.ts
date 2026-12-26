import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { migrateSave, newGame, START_MINUTE, type GameState } from '../src/sim/state';
import { crustDays, dayClimate } from '../src/sim/climate';
import { winterBlocks } from '../src/sim/winter-days';
import { hashString } from '../src/sim/rng';
import { stampVersion, verifySave } from '../src/sim/replay';
import { SIM_VERSION } from '../src/sim/version';
import { playExpert } from './expert';
import { STRATEGY_KITS } from './bot';

/** Deep winter, step 1 (owner, Dec 25): whole runs. One begun on the old rules goes on under the new, and one that takes what the winter offers replays. */
const seed = 'carried', n = hashString(seed), [cold, thaw] = winterBlocks(n), crust = crustDays(n);

/** A winter camp as a device saved it on rules 31: the same fields, its log opened with that version. */
function saved31(day: number, hour: number): GameState {
  const s = newGame(seed, 0, STRATEGY_KITS.trapper);
  s.minute = START_MINUTE + (day - 1) * 1440 + (hour - 8) * 60; s.lastDay = day; s.nextCheckinDay = 999; s.lastCheckinDay = day; s.checkinAt = 0;
  s.structures.push({ id: 5, type: 'quinzhee', x: Math.floor(s.x), y: Math.floor(s.y), progress: 99, built: true, fuel: 0, lastCheck: s.minute });
  s.inputs![0] = ['v', 31];
  return JSON.parse(JSON.stringify(new Game(s).s));
}

describe('a run carried over from rules 31', () => {
  const days: [string, number][] = [['an ordinary winter day', cold.start - 3], ['the middle of a cold spell', cold.start + 1], ['the thaw', thaw.start + 1], ['the crust', crust.from + 1]];
  it.each(days)('saved on %s: loading tells you nothing new, moves nothing and marks the change of rules once', (_, day) => {
    const before = saved31(day, 11), s = migrateSave(JSON.parse(JSON.stringify(before)))!;
    expect(stampVersion(s)).toBe(true);
    const g = new Game(s);
    expect(s.inputs!.slice(-1)).toEqual([['v', SIM_VERSION]]);
    expect({ ...s, inputs: 0 }).toEqual({ ...before, inputs: 0 });
    // The rest of that daylight says nothing of what was missed: no midwinter, no "came down in the night".
    const had = s.log.length;
    for (let i = 0; i < 90; i++) g.step(1, false);
    expect(s.log.slice(had).map((e) => e.text).filter((t) => /[Mm]idwinter|in the night|crust that|cold is back/.test(t))).toEqual([]);
    expect(g.air).toBeGreaterThan(dayClimate(n, day).low - 1); expect(g.air).toBeLessThan(dayClimate(n, day).high + 1);
  });
});

describe('a run that goes out for what deep winter offers', () => {
  it('replays to the same end, by moonlight, on the crust and on the day a cold spell breaks', () => {
    const r = playExpert('goes', 3, STRATEGY_KITS.hunter, 110, 'hunter', 'best', undefined, 'goes');
    expect(r.days).toBeGreaterThan(crustDays(hashString('goes')).from); // it got that far
    expect(verifySave(r.game.s).ok).toBe(true);
  });
});
