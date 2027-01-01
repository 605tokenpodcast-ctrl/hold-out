import { describe, it, expect } from 'vitest';
import { playBot, STRATEGY_KITS, type Strategy } from './bot';
import { SIM_VERSION } from '../src/sim/version';
import { judge, setupOf, versionOf } from '../src/sim/replay';
import { newGame } from '../src/sim/state';
import type { Game } from '../src/sim/game';
import { winterTable } from './winter-table';
import { farTable, yardPlaces } from './far-table';
import { mindTable } from './mind-table';
import { v35Table } from './v35-table';
import { v36Table } from './v36-table';
import { v37Table } from './v37-table';

/**
 * A fingerprint of how a few fixed bot runs play out under the current rules. Message wording isn't
 * in it (it doesn't change a replay), but action labels are, since replays match actions by label.
 * When this test fails, the rules changed: bump SIM_VERSION in src/sim/version.ts and add the new
 * fingerprint below, so finished runs from the old rules aren't flagged as tampered with.
 */
const GOLDEN: Record<number, string> = {
  2: 'f8d44eb1',
  3: 'c4717ba3', // review suggestions: kit effects, freezing ice holes, hunting odds, shared catch luck
  4: 'bc03d689', // shelter life: wait out the storm, crafting quicker indoors and slower in bad weather
  5: '1abae54f', // every kit pick has a pro and a con: saw and hatchet trades, multi-tool, rope, pan, slingshot, rations, bedding, comforts
  6: '636518da', // #29: cabin fever on storm waits, sparks and smoke in bough shelters, Wait greyed out when too cold or thirsty
  7: '4620006f', // #30-#43: 160-tile map with build sites, metabolism and weight pulls, winter food, vitamin C and fat
  8: '573e9d0f', // #44 one free thin-ice step a day, #45 hunts roll on the odds shown, #46 bone hooks
  9: '58ce2396', // #47 no site readout in the Build menu, "Study this spot", hindsight lines
  10: '56e56de6', // #84 no hours in the fire, wait and nap labels
  11: 'c57e78a0', // #99 medic check-ins at a daylight minute, #100 raiders (sign first; no flat wolf roll)
  12: '25a7771c', // #101 spruce-tea label without your vitamin C, #102 a raider stays with the kill it found
  13: 'afdf10ee', // #48 long dark nights wear on morale (fire, company and work ease it), #52 sight by ground, height, light and weather
  14: '1aea4794', // #103 no odds or risks on labels, #104 no camp out on the lake ice, #106 camp chores count as a day's work
  15: '7bcd3e8d', // #112 less meat per kill, fewer big-game hits, a slingshot miss costs no spirit; #113 open and soaked sites wear on a cabin
  16: 'ee96ff25', // #117 wild challenges (standard play is unchanged: v15's hash held with the wild code in, before this bump)
  17: '9c4680d1', // code audit: same labels on every device (en-US numbers), tip-up label in words, the harmonica keeps the wild bear off
  18: 'b2be21ec', // winter dangers and gear: sweat and layers, snow blindness and goggles, ice picks, overflow, bear spray, breaking trail
  19: '7309f904', // food from the country: tallow and pemmican, the fat lamp, food boredom, the moose call, the beaver lodge, ravens to a wolf kill
  20: 'a431637c', // the quinzhee, carving on long evenings, the camp companion; a storm wakes you only if it wrecks your own shelter
  21: '391a0f08', // #117 challenge twists (hard winter, lean year, light pack); a standard run plays out as on v20
  22: '1719a8f4', // owner Dec 16: put out a fire, pull up the gill net to move it (bots never do either, so only the marker changed)
  23: '1fe2621d', // owner Dec 16: a fire built in an A-frame or cabin goes on its floor and is in reach anywhere inside
  24: 'fd7d7801', // owner Dec 16: every shelter's fire and its own jobs in reach from anywhere in it; one fire per shelter
  25: 'da8152ad', // #122-#125: render only the fat that's left, no snow on bare ground, pull up a snare to move it
  26: 'f9bfc1a5', // #126: snare jobs check the snare and the bait again after a raid in the middle of them
  27: '4f82a714', // #145 blaze a tree, stack a cairn; #147 hauling back to camp takes longer the further it comes
  28: 'fb0db74a', // hands-on hunting: the 3D game's hunts log the shot you took; every hunt in the 2D game plays out as on v27 (its hash held before this bump)
  29: '2ea312cc', // #183: turning from an animal to do something else costs the rest of the hunt (bots never do, so only the marker changed)
  30: '25dd14e0', // jobs that midnight or the night raid falls in work with what's left; one tarp, one lean-to; a full fire takes no more wood; creek nets worked through the ice (the bots play as on v29: its hash held before this bump)
  31: '0a73bd86', // #245: a cabin's door can be shut (the bots leave it open, so only the marker changed: v30's hash held before this bump)
  32: '83ab2608', // deep winter, step 1: the light, the moon, two cold spells, a thaw and its crust (all after day 35, so these twenty days play as on v31: its hash held before this bump)
  33: '5de7f1e2', // deep winter, step 2: deep snow, the moose yard, the trapline and the toboggan (all after day 40, so these twenty days play as on v32: its hash held before this bump)
  34: '1d33c368', // deep winter, step 3: the mind (all from day 40, so only the marker and the new save fields changed)
  35: 'd338c8b6', // #267 to #273, #286 to #288: salted fish and meat apart, fat from a big fish, lean weeks, a shovel and pliers with more to do, a cheaper lamp
  36: 'fbb3a06c', // #290 to #298: arrows, green wood, tar, tinder, dressing and hides, loads, worn clothes, frozen food
  37: '29d73d10', // thin creek ice that can break, and starts on islets moved to better ground (these four bots meet neither, so only the marker changed: v36's hash held before this bump)
};

/** The same for deep winter's own rules: they begin after the twenty days above. */
const GOLDEN_WINTER: Record<number, string> = {
  32: '605ac527',
  33: '174e9d52', // (and the far country's table with it, tests/far-table.ts)
  34: '85a84f18', // (and the mind's table, tests/mind-table.ts)
  35: '33881b77', // (and tests/v35-table.ts: a shut cabin's air, the cold before dawn, sitting at an ice hole, the broth, the lamp's long nights, dreams)
  36: 'e50b3a22', // (and tests/v36-table.ts)
  37: '7967882b', // (and tests/v37-table.ts; the rest held)
};

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
const essence = (g: Game) => JSON.stringify({
  minute: g.s.minute, rng: g.s.rng, exit: g.s.exit?.kind ?? null, survivor: g.s.survivor, inv: g.s.inv, gear: g.s.gear,
  structures: g.s.structures, stats: g.s.stats, inputs: g.s.inputs,
});

describe('rules version', () => {
  it('the rules still play out the way SIM_VERSION says (bump it when they change)', () => {
    const parts = (['fisher', 'trapper', 'hunter', 'comfort'] as Strategy[]).map((st, i) => essence(playBot('rules-version', 2 + i * 3, STRATEGY_KITS[st], 20, st).game));
    const got = fnv(parts.join('|'));
    expect(got, GOLDEN[SIM_VERSION] ? `The rules changed. Bump SIM_VERSION in src/sim/version.ts (now ${SIM_VERSION}), then run this again for its fingerprint.`
      : `Add { ${SIM_VERSION}: '${got}' } to GOLDEN in this file.`).toBe(GOLDEN[SIM_VERSION]);
  }, 60_000);

  it('and so does a whole deep winter', () => {
    const got = fnv([winterTable('winter-a'), winterTable('winter-b'), winterTable('winter-c', 'hard'), farTable('winter-a'), farTable('winter-c', 'hard'), yardPlaces(), mindTable(), v35Table(), v36Table(), v37Table()].join('|'));
    expect(got, GOLDEN_WINTER[SIM_VERSION] ? `Deep winter's rules changed. Bump SIM_VERSION in src/sim/version.ts (now ${SIM_VERSION}), then run this again for its fingerprint.`
      : `Add { ${SIM_VERSION}: '${got}' } to GOLDEN_WINTER in this file.`).toBe(GOLDEN_WINTER[SIM_VERSION]);
  }, 60_000);

  it('every new run starts with its rules version, and older runs count as version 1', () => {
    const s = newGame('v', 0, STRATEGY_KITS.fisher);
    expect(s.inputs![0]).toEqual(['v', SIM_VERSION]);
    expect(versionOf(s.inputs!)).toBe(SIM_VERSION);
    expect(versionOf([['t', 5, 0, 1, 1]])).toBe(1);
  });

  it('a run from other rules is "old", not "bad"; a marker that changes nothing is refused', () => {
    // More on older rules (when they still excuse a run) and runs carried across an update: tests/issue21.test.ts.
    const r = playBot('rules-version-b', 1, STRATEGY_KITS.trapper, 6, 'trapper').game;
    const claim = { status: 'in', survivedMin: r.survivedMinutes(), weightLost: r.s.survivor.startWeight - r.s.survivor.weight };
    expect(judge(setupOf(r.s), r.s.inputs!, claim).verdict).toBe('ok');
    const older = r.s.inputs!.slice(1);
    expect(judge(setupOf(r.s), older, claim).verdict).toBe('old');
    const newer: typeof older = [['v', SIM_VERSION + 1], ...older];
    expect(judge(setupOf(r.s), newer, claim).verdict).toBe('old');
    const doubled: typeof older = [['v', SIM_VERSION], ['v', SIM_VERSION], ...older];
    expect(judge(setupOf(r.s), doubled, claim).verdict).toBe('bad');
  }, 60_000);
});
