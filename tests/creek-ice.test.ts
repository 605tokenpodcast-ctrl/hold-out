import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import { Tile, isWater } from '../src/sim/world';
import { storyFacts } from '../src/ui/story';
import { brokenCreek } from '../src/sim/winter';
import { romp, replays, withHelp } from './fuzz';
import * as B from '../src/sim/balance';

/** Owner, Jan 1 2027: the thin ice on a creek can break under you. It's knee-deep, so it soaks you and never ends a run, and it warns you first. */
const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
const midnight = (day: number) => START_MINUTE - (START_MINUTE % 1440) + (day - 1) * 1440;
const noon = (g: Game, day: number) => { g.s.minute = midnight(day) + 12 * 60; g.s.lastDay = day; g.s.dayFlags.day = day; };
/** On the bank of a creek, away from any lake, with the creek east of you and land beyond it. */
const bank = (day: number, kit = KIT) => {
  const g = new Game(newGame('i44', 0, kit)); noon(g, day);
  const dry = (x: number, y: number) => !isWater(g.tileAt(x, y));
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 3; x++) {
    if (!dry(x, y) || g.tileAt(x + 1, y) !== Tile.Creek || !dry(x + 2, y)) continue;
    g.s.x = x + 0.5; g.s.y = y + 0.5;
    if (!g.lakeNear()) return { g, land: [x, y], ice: [x + 1, y], over: [x + 2, y] };
  }
  throw new Error('no creek');
};
const go = (g: Game, [x, y]: number[]) => { g.s.x = x + 0.5; g.s.y = y + 0.5; g.enterTile(x, y); };
const said = (g: Game, re: RegExp) => g.s.log.filter((l) => re.test(l.text)).length;
/** Fixes the dice: what the creek ice does, and nothing else goes wrong. Counts how often it was asked. */
const dice = (g: Game, breaks: boolean) => { const n = { asked: 0 }; g.rng.chance = (p: number) => { if (p !== B.CREEK_ICE_BREAK) return false; n.asked++; return breaks; }; return n; };
const CREAK = /^The creek ice creaks/, BREAK = /^The creek ice gives way/;

describe('thin ice on a creek', () => {
  it('your first step on it each day only warns you; after that every step can break it', () => {
    const { g, land, ice } = bank(23), n = dice(g, true);
    const wet = g.s.survivor.wetness;
    go(g, ice); expect(said(g, CREAK)).toBe(1); expect(n.asked).toBe(0); expect(g.s.survivor.wetness).toBe(wet);
    go(g, land); go(g, ice); expect(n.asked).toBe(1); expect(said(g, BREAK)).toBe(1);
    go(g, land); noon(g, 24); go(g, ice); expect(said(g, CREAK)).toBe(2); expect(n.asked).toBe(1);
  });

  it('breaking it soaks and chills you worse than wading, and never ends the run', () => {
    const { g, land, ice } = bank(23); dice(g, true); const v = g.s.survivor; v.wetness = 0; v.core = 98; const m = v.morale;
    go(g, ice); go(g, land); go(g, ice);
    expect(v.wetness).toBeGreaterThan(25); expect(v.core).toBeLessThan(98); expect(v.core).toBeGreaterThan(96); expect(v.morale).toBeLessThan(m); expect(g.s.exit).toBeNull();
    // Chilled already, it takes you no lower than the bottom it has, and never warms you.
    for (const c of [91, 88]) { v.core = c; g.s.creek!.broke = []; go(g, land); go(g, ice); expect(v.core).toBe(Math.min(c, B.CREEK_ICE_FLOOR)); }
    expect(g.s.exit).toBeNull();
  });

  it('when it holds you stay dry, and hear it groan', () => {
    const { g, land, ice } = bank(23); dice(g, false); g.s.survivor.wetness = 0;
    go(g, ice); go(g, land); go(g, ice); expect(g.s.survivor.wetness).toBe(0); expect(said(g, /^The creek ice groans/)).toBe(1);
  });

  it('where it broke there is open water for the rest of the day, which you wade; by morning it has skinned over', () => {
    const { g, land, ice } = bank(23), n = dice(g, true), k = g.idx(ice[0], ice[1]), v = g.s.survivor;
    let drawn = 0; g.onStructures = () => { drawn++; };
    go(g, ice); expect(brokenCreek(g)).toEqual([]); go(g, land); go(g, ice); expect(brokenCreek(g)).toEqual([k]); expect(drawn).toBe(1);
    v.wetness = 0; go(g, land); go(g, ice); expect(n.asked).toBe(1); expect(v.wetness).toBe(25); expect(said(g, BREAK)).toBe(1);
    expect(g.iceHoleNear()).toBe(false); // it's the creek's water still, no better to fish than before
    noon(g, 24); expect(brokenCreek(g)).toEqual([]); v.wetness = 0; go(g, land); go(g, ice); expect(v.wetness).toBe(0);
  });

  it('an open creek is waded and a frozen one is firm, as they were', () => {
    for (const [day, wet] of [[10, 25], [40, 0]]) { const { g, land, ice } = bank(day), n = dice(g, true); g.s.survivor.wetness = 0; go(g, ice); go(g, land); go(g, ice);
      expect(n.asked).toBe(0); expect(said(g, /creek ice/)).toBe(0); expect(g.s.survivor.wetness).toBe(wet * 2); }
  });

  it('the lake\'s warning and the creek\'s are their own', () => {
    const { g, ice } = bank(23), n = dice(g, true); g.s.iceFreeDay = g.day; go(g, ice); expect(n.asked).toBe(0); expect(said(g, CREAK)).toBe(1);
  });

  it('you can test it from the bank: cracks while it is thin, holds once it is solid', () => {
    const test = (day: number, kit = KIT) => { const { g } = bank(day, kit); g.s.inv.stick = 0; const a = g.actionsHere().find((a) => a.id === 'icetest'); return { g, a }; };
    expect(test(21).a).toBeUndefined();
    const thin = test(23); thin.a!.run(); expect(thin.g.s.log.at(-1)!.text).toMatch(/creek.*won't hold you/i);
    const hard = test(27); hard.a!.run(); expect(hard.g.s.log.at(-1)!.text).toMatch(/It'll hold you/);
    expect(test(23, ['knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican', 'journal']).a!.disabled).toBe('Needs an axe, hatchet or a stick');
    // Not from out on it.
    const { g, ice } = bank(23); dice(g, false); go(g, ice); expect(g.actionsHere().some((a) => a.id === 'icetest')).toBe(false);
  });

  it('it is in your journal and in the week\'s-end story', () => {
    const { g, land, ice } = bank(23); dice(g, true); go(g, ice); go(g, land); expect(storyFacts(g.s, g.s.log).ice).toBeNull();
    go(g, ice); expect(storyFacts(g.s, g.s.log).ice).toBe(23); expect(g.s.dayFlags.events.join()).toMatch(/creek ice/);
  });

  it('a run that goes through it plays back the same', () => {
    const [run, parts] = withHelp(() => { const r = romp({ seed: 4, days: 28 }); return [r, replays(r.game)]; }); // (this one blunders over creeks all through the thin ice)
    expect(run.faults).toEqual([]); expect(said(run.game, BREAK)).toBeGreaterThan(0); expect(parts).toBeNull();
  }, 30_000);
});
