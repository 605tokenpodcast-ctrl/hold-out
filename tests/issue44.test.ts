import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { sunTimes } from '../src/sim/climate';
import * as B from '../src/sim/balance';

const lakeTile = (t: Tile) => t === Tile.Water || t === Tile.Deep;
const midnight = (day: number) => START_MINUTE - (START_MINUTE % 1440) + (day - 1) * 1440;

describe('#44 thin ice: one free warning step per in-game day', () => {
  const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
  const setup = (day: number) => {
    const g = new Game(newGame('i44', 0, KIT));
    g.s.minute = midnight(day) + 12 * 60;
    for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 3; x++) {
      if (!g.canWalk(x, y) || lakeTile(g.tileAt(x, y)) || g.tileAt(x, y) === Tile.Creek) continue;
      if (lakeTile(g.tileAt(x + 1, y))) return { g, land: [x, y], ice: [x + 1, y] };
    }
    throw new Error('no shore');
  };
  const go = (g: Game, [x, y]: number[]) => { g.enterTile(x, y); g.s.x = x + 0.5; g.s.y = y + 0.5; };
  const creaks = (g: Game) => g.s.log.filter((l) => l.text.startsWith('The ice creaks')).length;

  it('day 23: the first step is free, then shore and back rolls; day 24 gets a new free step', () => {
    const { g, land, ice } = setup(23);
    go(g, land);
    const rolls: number[] = [];
    g.rng.chance = (p: number) => { rolls.push(p); return false; };
    go(g, ice);
    expect(rolls.filter((p) => p === 0.03 || p === 0.012)).toEqual([]);
    expect(creaks(g)).toBe(1);
    go(g, land);
    go(g, ice);
    expect(rolls.filter((p) => p === 0.03 || p === 0.012)).toHaveLength(1);
    expect(g.s.log.at(-1)!.text).toContain('groans');
    go(g, land);
    g.s.minute = midnight(24) + 9 * 60;
    rolls.length = 0;
    go(g, ice);
    expect(rolls.filter((p) => p === 0.03 || p === 0.012)).toEqual([]);
    expect(creaks(g)).toBe(2);
    go(g, land); go(g, ice);
    expect(rolls.filter((p) => p === 0.03 || p === 0.012)).toHaveLength(1);
  });
});

describe('#45 hunting rolls on the odds the label showed', () => {
  const hunter = (minute: number) => {
    const g = new Game(newGame('i45', 0, ['axe', 'knife', 'bow', 'line', 'pot']));
    g.s.minute = minute;
    g.s.lastDay = g.day;
    g.tracksIn = () => true;
    for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) if (g.tileAt(x, y) === Tile.Forest) { g.s.x = x + 0.5; g.s.y = y + 0.5; return g; }
    throw new Error('no forest');
  };
  /** Runs the bow hunt with the shared hunt roll fixed at `at` × the big-game odds the label was built with. */
  const hunt = (g: Game, at: number) => {
    const shown = g.huntOdds('bow');
    const a = g.actionsHere().find((x) => x.id === 'hunt')!;
    expect(a.disabled).toBeUndefined();
    const orig = g.shared.bind(g);
    g.shared = (tag: string, loc: number) => {
      if (tag !== 'hunt') return orig(tag, loc);
      let n = 0;
      return () => (n++ === 0 ? shown.big * at : 0.999);
    };
    const before = g.s.stats.gameCaught;
    a.run();
    return { shown, killed: g.s.stats.gameCaught > before };
  };
  // A day without a blizzard (weather holds for the whole day).
  const day = [40, 41, 42, 43, 44, 45].find((d) => hunter(midnight(d) + 12 * 60).climate.weather !== 'blizzard')!;

  it('set out at sunset in good light: the golden odds hold, though the hunt ends in the dark', () => {
    const g = hunter(midnight(day) + Math.round(sunTimes(day).set * 60));
    const { shown, killed } = hunt(g, 0.95);
    expect(shown.light).toBe('good light');
    expect(killed).toBe(true);
  });

  it('set out in the pre-dawn dark: dark odds, though the hunt ends at sunrise', () => {
    const g = hunter(midnight(day) + Math.round((sunTimes(day).rise - 2) * 60));
    const { shown, killed } = hunt(g, 1.05);
    expect(shown.light).toBe('too dark');
    expect(killed).toBe(false);
  });

  it('the slingshot rolls on its label odds too', () => {
    const g = new Game(newGame('i45s', 0, ['axe', 'knife', 'slingshot', 'line', 'pot']));
    const set = Math.round(sunTimes(day).set * 60);
    g.s.minute = midnight(day) + set; g.s.lastDay = g.day;
    for (let y = 0; y < g.world.h; y++) { const x = [...Array(g.world.w).keys()].find((x) => g.tileAt(x, y) === Tile.Forest); if (x !== undefined) { g.s.x = x + 0.5; g.s.y = y + 0.5; break; } }
    const shown = g.huntOdds('sling');
    const a = g.actionsHere().find((x) => x.id === 'sling')!;
    const orig = g.shared.bind(g);
    g.shared = (tag: string, loc: number) => (tag !== 'hunt' ? orig(tag, loc) : (() => { let n = 0; return () => (n++ === 1 ? shown.small * 0.97 : 0.999); })());
    const before = g.s.stats.gameCaught;
    a.run();
    expect(g.s.stats.gameCaught).toBe(before + 1);
  });
});

describe('#46 bone hooks', () => {
  const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'pemmican', 'bow'];
  const game = (kit = KIT, day = 8) => { const g = new Game(newGame('i46', 0, kit)); g.s.minute = midnight(day) + 10 * 60; g.s.lastDay = g.day; return g; };
  const carve = (g: Game) => g.craftOptions().find((a) => a.id === 'bonehook');
  const shore = (g: Game) => {
    for (let y = 1; y < g.world.h - 1; y++) for (let x = 1; x < g.world.w - 1; x++) {
      if (!g.canWalk(x, y) || g.tileAt(x, y) === Tile.Creek) continue;
      if (g.tileAt(x + 1, y) === Tile.Water || g.tileAt(x + 1, y) === Tile.Deep) { g.s.x = x + 0.5; g.s.y = y + 0.5; return g; }
    }
    throw new Error('no shore');
  };
  const fixRoll = (g: Game, tag: string, vals: number[]) => {
    const orig = g.shared.bind(g);
    g.shared = (t: string, loc: number) => { if (t !== tag) return orig(t, loc); let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
  };

  it('fish and big game leave bones, up to a carrying limit', () => {
    const g = game();
    g.landFish(() => 0.5);
    expect(g.count('bone')).toBe(B.BONES_FISH);
    g.s.minute = midnight(40) + Math.round(sunTimes(40).set * 60); g.s.lastDay = g.day;
    g.hunt('bow', { big: 1, small: 0, tracks: true, light: 'good light', noisy: false });
    expect(g.s.stats.gameCaught).toBe(1);
    g.actionsHere().find((a) => a.id === 'dress')!.run(); // #295
    expect(g.count('bone')).toBe(B.BONES_FISH + B.BONES_BIG_GAME);
    for (let i = 0; i < 30; i++) g.landFish(() => 0.5);
    expect(g.count('bone')).toBe(B.BONE_MAX);
  });

  it('carving takes 1 bone and makes 1 bone hook: 45 min with a knife, 60 with a multi-tool, needs a blade, a bone and the line kit', () => {
    const g = game();
    expect(carve(g)!.disabled).toMatch(/Needs a bone/);
    g.s.inv.bone = 2;
    const a = carve(g)!;
    expect(a.disabled).toBeUndefined();
    expect(a.minutes).toBe(g.dur(Math.round(B.BONE_HOOK_MIN * g.craftPace())));
    a.run();
    expect(g.count('bone')).toBe(1);
    expect(g.s.gear.bonehooks).toBe(1);
    const mt = game(['axe', 'multitool', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'pemmican', 'bow']);
    mt.s.inv.bone = 1;
    expect(carve(mt)!.minutes).toBe(mt.dur(Math.round(B.BONE_HOOK_MIN_SLOW * mt.craftPace())));
    const noBlade = game(['axe', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'pemmican', 'bow', 'saw']);
    noBlade.s.inv.bone = 1;
    expect(carve(noBlade)!.disabled).toBe('Needs a knife, multi-tool or hatchet');
    const noLine = game(['axe', 'knife', 'pot', 'snare', 'net', 'tarp', 'paracord', 'bag', 'pemmican', 'bow']);
    noLine.s.inv.bone = 1;
    expect(carve(noLine)).toBeUndefined();
  });

  it('with steel hooks left, fishing uses steel at the old odds and label', () => {
    const g = shore(game());
    g.s.gear.bonehooks = 3;
    const a = g.actionsHere().find((x) => x.id === 'fish')!;
    expect(a.label).toContain('Fish with line and hooks');
    expect(a.label).toContain('10 hooks left');
    fixRoll(g, 'fish', [B.HOOK_SNAG - 0.01, 0.999]);
    a.run();
    expect(g.s.gear.hooks).toBe(9);
    expect(g.s.gear.bonehooks).toBe(3);
  });

  it('with no steel left, a bone hook fishes at 0.7x and breaks 30% of the time', () => {
    const g = shore(game());
    g.s.gear.hooks = 0; g.s.gear.bonehooks = 2;
    const a = () => g.actionsHere().find((x) => x.id === 'fish')!;
    expect(a().label).toContain('Fish with a bone hook');
    expect(a().label).toContain('2 bone hooks left');
    expect(a().label).not.toMatch(/%|risk|\b(good|fair|slow|poor)\b/); // #103
    // Breaks under 0.30; the catch roll just under 0.7x the rate lands a fish.
    const p = g.fishRate() * B.BONE_HOOK_MULT;
    fixRoll(g, 'fish', [0.29, p * 0.99, 0.5, 0.5, 0.999]);
    let fish = g.s.stats.fishCaught;
    a().run();
    expect(g.s.gear.bonehooks).toBe(1);
    expect(g.s.stats.fishCaught).toBe(fish + 1);
    // Holds at 0.31; a roll above 0.7x the rate (but under the steel rate) misses.
    fixRoll(g, 'fish', [0.31, p * 1.05, 0.999]);
    fish = g.s.stats.fishCaught;
    a().run();
    expect(g.s.gear.bonehooks).toBe(1);
    expect(g.s.stats.fishCaught).toBe(fish);
    g.s.gear.bonehooks = 0;
    expect(a().disabled).toBe('No hooks left. Carve a bone hook or a spear');
  });

  it('a tip-up takes steel first, then a bone hook: weaker bite, more escapes, and taking it down gives the bone hook back', () => {
    const ice = (hooks: number, bone: number) => {
      const g = game(KIT, 30);
      for (let y = 0; y < g.world.h; y++) { const x = [...Array(g.world.w).keys()].find((x) => g.tileAt(x, y) === Tile.Deep); if (x !== undefined) { g.s.x = x + 0.5; g.s.y = y + 0.5; break; } }
      g.s.iceHoles.push(g.idx(Math.floor(g.s.x), Math.floor(g.s.y)));
      g.s.inv.stick = 10; g.s.inv.fish_raw = 0; g.s.inv.meat_raw = 0;
      g.s.gear.hooks = hooks; g.s.gear.bonehooks = bone;
      return g;
    };
    const steelP = (g: Game) => Math.min(0.85, g.fishRate() * B.TIPUP_BITE);
    const set = (g: Game, r: number) => {
      fixRoll(g, 'tipup', [r, 0.5]);
      const b = g.buildOptions().find((x) => x.id === 'build-tipup')!;
      expect(b.disabled).toBeUndefined();
      b.run();
      return g.s.structures.find((s) => s.type === 'tipup')!;
    };
    // Steel first.
    const both = ice(1, 1);
    const s1 = set(both, 0.99);
    expect(s1.bone).toBeFalsy();
    expect([both.s.gear.hooks, both.s.gear.bonehooks]).toEqual([0, 1]);
    // A roll at 0.85x the steel bite chance bites on steel, not on bone.
    const steel = ice(1, 0);
    expect(set(steel, steelP(steel) * 0.85).biteAt).not.toBeNull();
    const bone = ice(0, 1);
    expect(bone.buildOptions().find((x) => x.id === 'build-tipup')!.label).toContain('bone hook');
    const tb = set(bone, steelP(bone) * 0.85);
    expect(tb.bone).toBe(true);
    expect(tb.biteAt).toBeNull();
    expect(bone.s.gear.bonehooks).toBe(0);
    // Escapes: a pull roll of 0.15 lands it on steel (0.12) but loses it on bone (0.20), and 0.55 < 0.6 takes the bone hook.
    const pull = (g: Game, st: ReturnType<typeof set>, rolls: number[]) => {
      st.biteAt = g.s.minute + 30; g.s.minute += 60;
      fixRoll(g, 'tipup-pull', rolls);
      const f = g.s.stats.fishCaught;
      g.tipupActions(st).find((x) => x.id === 'tipup')!.run();
      return g.s.stats.fishCaught > f;
    };
    expect(pull(steel, steel.s.structures.find((s) => s.type === 'tipup')!, [0.15, 0.5, 0.5])).toBe(true);
    expect(pull(bone, tb, [0.15, 0.55])).toBe(false);
    expect(bone.s.structures.some((s) => s.type === 'tipup')).toBe(false); // the bone hook went with the fish
    // Taking a bone tip-up down gives the bone hook back.
    const back = ice(0, 1);
    const tb2 = set(back, 0.99);
    back.tipupActions(tb2).find((x) => x.id === 'tipup-pull')!.run();
    expect(back.s.gear.bonehooks).toBe(1);
    expect(back.s.gear.hooks).toBe(0);
  });

  it('old saves start with no bone hooks', () => {
    const g = game();
    delete (g.s.gear as Record<string, number>).bonehooks;
    const s = JSON.parse(JSON.stringify(g.s));
    expect(new Game(s).s.gear.bonehooks).toBe(0);
  });
});
