import { owned } from '../src/sim/load';
import { describe, it, expect } from 'vitest';
import { Game, newGame, migrateSave, START_MINUTE } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import { Rng } from '../src/sim/rng';
import type { Structure } from '../src/sim/state';

/* Regression tests for GitHub issues #10 to #14. */
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const D = 1440;

/** Put the player on a tile of the given type (first match). */
function standOn(g: Game, want: (t: Tile, x: number, y: number) => boolean) {
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) if (want(g.tileAt(x, y), x, y)) { g.s.x = x + 0.5; g.s.y = y + 0.5; return { x, y }; }
  throw new Error('no such tile');
}
const struct = (g: Game, type: Structure['type'], x: number, y: number, extra: Partial<Structure> = {}): Structure => {
  const st: Structure = { id: g.s.nextStructId++, type, x, y, progress: 999, built: true, fuel: 0, lastCheck: -99999, ...extra };
  g.s.structures.push(st);
  return st;
};

describe('issue #10: hunger, darkness, morale pressure, check-ins', () => {
  it('work takes longer at 10/15/20% weight lost, and a well-fed day wins some back', () => {
    const g = new Game(newGame('h10', 0, []));
    g.s.minute = START_MINUTE + 4 * 60; // noon, day 1
    const base = () => (g as Any).dur(100);
    const v = g.s.survivor;
    expect(base()).toBe(100);
    const at = (p: number) => { v.weight = v.startWeight * (1 - p); return base(); };
    expect(at(0.11)).toBe(110);
    expect(at(0.16)).toBe(125);
    expect(at(0.21)).toBe(140);
    g.s.dayFlags.kcalEaten = 2600;
    expect(at(0.21)).toBe(120);
  });
  it('work in the dark without a fire is slower and riskier than at noon', () => {
    const g = new Game(newGame('h10b', 0, []));
    g.s.minute = START_MINUTE + 4 * 60; // noon
    const noon = (g as Any).dur(100), noonRisk = (g as Any).injuryOdds(0.02);
    g.s.minute = START_MINUTE + 14 * 60; // 10 PM
    expect((g as Any).dur(100)).toBeGreaterThan(noon);
    expect((g as Any).injuryOdds(0.02)).toBeGreaterThan(noonRisk);
  });
  it('the despair warning books tomorrow\'s extra check-in instead of pulling in the same minute', () => {
    const g = new Game(newGame('h10c', 0, []));
    g.s.nextCheckinDay = 9;
    const v = g.s.survivor;
    v.weight = v.startWeight * 0.8; v.morale = 5; v.illnessMin = 500; v.cut = 2000; // plenty of red flags
    g.s.despairMin = 6 * 60;
    (g as Any).checkExits();
    expect(g.s.exit).toBeNull();
    expect(g.s.pendingCheckinDay).toBe(2);
    // The extra check-in happens the next day (#99: in daylight, when the medics come), and doesn't move the regular one.
    (g as Any).newDay(2);
    expect(g.s.pendingCheckinDay).toBe(0);
    expect(g.s.nextCheckinDay).toBe(9);
    expect(g.s.exit).toBeNull();
    expect(g.s.checkinExtra).toBe(true);
    g.s.minute = g.s.checkinAt! - 1;
    (g as Any).step(0, false);
    expect(g.s.exit?.kind).toBe('medical');
  });
  it('repeating a chore many times in a day costs morale', () => {
    const g = new Game(newGame('h10d', 0, []));
    g.s.survivor.morale = 80;
    for (let i = 0; i < 6; i++) (g as Any).boredom('fell');
    expect(g.s.survivor.morale).toBe(78); // 4 free, then -1 each
    (g as Any).boredom('drink-raw');
    expect(g.s.survivor.morale).toBe(78);
  });
});

describe('issue #11: thin ice, nets, hunting, big game, late game, odds', () => {
  it('on thin-ice days you can chop a hole from the shore and then fish there', () => {
    const g = new Game(newGame('i11', 0, ['axe', 'line']));
    g.s.minute = START_MINUTE + 23 * D;
    standOn(g, (t, x, y) => (t === Tile.Sand || t === Tile.Meadow) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g.tileAt(x + dx, y + dy) === Tile.Deep || g.tileAt(x + dx, y + dy) === Tile.Water));
    expect(g.actionsHere().some((a) => a.id === 'fish' && !a.disabled)).toBe(false);
    const a = g.actionsHere().find((x) => x.id === 'shorehole')!;
    expect(a.label).toContain('risky');
    // Retry until the ice holds (a fall soaks you but isn't an evacuation).
    for (let i = 0; i < 10 && !g.iceHoleNear(); i++) { g.s.survivor.wetness = 0; g.s.survivor.core = 98.6; g.actionsHere().find((x) => x.id === 'shorehole')?.run(); }
    expect(g.s.exit).toBeNull();
    expect(g.iceHoleNear()).toBe(true);
    expect(g.actionsHere().some((a2) => a2.id === 'fish' && !a2.disabled)).toBe(true);
  });
  it('a net in deep water fishes better, fouls with use and is mended with cordage', () => {
    const g = new Game(newGame('n11', 0, ['net']));
    const deep = struct(g, 'gillnet', 0, 0), shallow = struct(g, 'gillnet', 0, 0);
    const d = standOn(g, (t) => t === Tile.Deep); deep.x = d.x; deep.y = d.y;
    const w = standOn(g, (t) => t === Tile.Water); shallow.x = w.x; shallow.y = w.y;
    expect(g.netOdds(deep)).toBeGreaterThan(g.netOdds(shallow));
    const fresh = g.netOdds(deep);
    deep.foul = 3;
    expect(g.netOdds(deep)).toBeLessThan(fresh);
    g.s.x = deep.x + 0.5; g.s.y = deep.y + 0.5; g.s.inv.cordage = 1;
    g.actionsHere().find((a) => a.id === 'mend')!.run();
    expect(deep.foul).toBe(0);
    expect(g.count('cordage')).toBe(0);
  });
  it('hunting odds depend on tracks, light, weather and noise', () => {
    const g = new Game(newGame('t11', 0, ['bow']));
    const { rise } = (g as Any).constructor.prototype ? { rise: 0 } : { rise: 0 }; void rise;
    // Find a chunk with tracks today and one without.
    let withT = -1, without = -1;
    for (let c = 0; c < 576 && (withT < 0 || without < 0); c++) { if (g.tracksIn(c)) withT = withT < 0 ? c : withT; else without = without < 0 ? c : without; }
    const place = (chunk: number) => { const n = 24; g.s.x = (chunk % n) * 4 + 1.5; g.s.y = Math.floor(chunk / n) * 4 + 1.5; };
    place(withT); const a = g.huntOdds();
    place(without); const b = g.huntOdds();
    expect(a.tracks).toBe(true);
    expect(a.big).toBeGreaterThan(b.big * 4);
    place(withT); g.s.noiseUntil = g.s.minute + 60;
    expect(g.huntOdds().big).toBeLessThan(a.big);
  });
  it('a moose leaves most of its meat on the carcass, to be hauled out in trips', () => {
    const g = new Game(newGame('m11', 0, ['bow']));
    standOn(g, (t) => t === Tile.Forest);
    (g as Any).huntOdds = () => ({ big: 1, small: 0, tracks: true, light: '', noisy: false });
    (g as Any).hunt();
    const c = g.s.carcass!;
    expect(c).toBeTruthy(); g.s.inv.stone = 1; // an edge to open it with
    g.actionsHere().find((a) => a.id === 'dress')!.run(); // #295: nothing till it's opened up
    const meat = () => owned(g, 'meat_raw') + owned(g, 'fat') + owned(g, 'organ'); // #40: the fat and marrow are their own stack
    expect(meat()).toBe(8000);
    const left = c.kcal;
    g.actionsHere().find((a) => a.id === 'haul')!.run();
    expect(meat()).toBe(16000);
    expect(g.s.carcass?.kcal ?? 0).toBe(left - 8000);
  });
  it('smoking a big kill takes several batches', () => {
    const g = new Game(newGame('s11', 0, []));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    struct(g, 'campfire', x, y, { fuel: 600 }); struct(g, 'rack', x, y);
    g.s.inv.meat_raw = 20000;
    g.actionsHere().find((a) => a.id === 'smoke')!.run();
    expect(g.count('meat_raw')).toBe(14000);
  });
  it('after day 26 hunting brings ptarmigan and snares catch snowshoe hares', () => {
    const g = new Game(newGame('w11', 0, ['slingshot', 'snare']));
    g.s.minute = START_MINUTE + 31 * D;
    standOn(g, (t) => t === Tile.Forest);
    (g as Any).huntOdds = () => ({ big: 0, small: 1, tracks: false, light: '', noisy: false });
    (g as Any).hunt();
    expect(g.s.log.some((e) => e.text.includes('ptarmigan'))).toBe(true);
  });
  it('the fishing label shows the hooks you hold, and no odds or snag risk (#103)', () => {
    const g = new Game(newGame('f11', 0, ['line']));
    standOn(g, (t, x, y) => t === Tile.Sand && g.tileAt(x + 1, y) <= 1);
    const a = g.actionsHere().find((x) => x.id === 'fish')!;
    expect(a.label).not.toMatch(/\b(good|fair|slow|poor)\b|%|snag/);
    expect(a.label).toContain('10 hooks left');
  });
});

describe('issue #12: snares, field medicine, kit', () => {
  it('snares need cover, crowding hurts and bait helps', () => {
    const g = new Game(newGame('s12', 0, ['snare']));
    standOn(g, (t, x, y) => { g.s.x = x + 0.5; g.s.y = y + 0.5; return (t === Tile.Sand || t === Tile.Meadow) && !g.objectsNear(1.6).length; });
    expect(g.buildOptions().find((b) => b.id === 'build-snare')!.disabled).toContain('cover');
    const f = standOn(g, (t) => t === Tile.Forest);
    expect(g.buildOptions().find((b) => b.id === 'build-snare')!.disabled).toBeUndefined();
    const a = struct(g, 'snare', f.x, f.y);
    const alone = g.snareOdds(a);
    struct(g, 'snare', f.x + 1, f.y);
    expect(g.snareOdds(a)).toBeLessThan(alone);
    const crowded = g.snareOdds(a);
    a.baited = true;
    expect(g.snareOdds(a)).toBeGreaterThan(crowded);
  });
  it('field medicine works after the first-aid kit is gone', () => {
    const g = new Game(newGame('m12', 0, []));
    g.s.inv.firstaid = 0;
    // Field care cleans a fresh cut only some of the time (issue #16), so keep at it, 12 h apart.
    for (const id of ['pitch-dress', 'wash']) {
      g.s.survivor.cut = 100;
      for (let i = 0; i < 12 && g.s.survivor.cut >= 0; i++) {
        g.s.inv.pitch = 1; g.s.inv.water = 1; g.s.remedyAt = {}; g.s.survivor.cut = 100;
        g.craftOptions().find((a) => a.id === id)!.run();
      }
      expect(g.s.survivor.cut).toBe(-1);
    }
  });
  it('spruce tea at the fire eases a sick stomach', () => {
    const g = new Game(newGame('t12', 0, ['pot']));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    struct(g, 'campfire', x, y, { fuel: 600 });
    g.s.survivor.illnessMin = 1000; g.s.inv.water = 2; g.s.inv.bough = 2;
    g.actionsHere().find((a) => a.id === 'tea')!.run();
    expect(g.s.survivor.illnessMin).toBeLessThan(700);
  });
  it('salt cures food in winter too, so it neither spoils nor draws the bear', () => {
    const g = new Game(newGame('c12', 0, ['salt']));
    g.s.minute = START_MINUTE + 20 * D;
    g.s.inv.meat_raw = 2000;
    g.craftOptions().find((a) => a.id === 'salt')!.run();
    expect(g.count('meat_salted')).toBe(2000);
    expect(g.count('meat_raw')).toBe(0);
    expect(g.s.gear.salt).toBe(7);
  });
  it('in a storm the ferro rod often fails where matches don\'t', () => {
    let ferroFails = 0, matchFails = 0;
    const a = new Game(newGame('ferro', 0, [])), b = new Game(newGame('ferro', 0, ['matches']));
    for (const g of [a, b]) Object.defineProperty(g, 'climate', { get: () => ({ weather: 'rain', high: 40, low: 30 }) });
    for (let i = 0; i < 200; i++) {
      a.s.survivor.wetness = 60; a.s.gear.matches = 0; a.rng = new Rng(i + 1);
      if (!(a as Any).strike()) ferroFails++;
      b.s.survivor.wetness = 60; b.s.gear.matches = 5; b.rng = new Rng(i + 1);
      if (!(b as Any).strike()) matchFails++;
    }
    expect(ferroFails).toBeGreaterThan(60);
    expect(matchFails).toBe(0);
  });
  it('cordage lashes a shelter down against storms', () => {
    const g = new Game(newGame('l12', 0, []));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    const sh = struct(g, 'debris', x, y);
    g.s.inv.cordage = 2;
    g.actionsHere().find((a) => a.id === 'lash')!.run();
    expect(sh.lashed).toBe(true);
  });
});

describe('issue #13: shelters, coals, raw-eating prompt', () => {
  it('a fire inside a cabin burns slower and the cabin holds heat after it dies', () => {
    const g = new Game(newGame('c13', 0, []));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    const open = struct(g, 'campfire', x, y, { fuel: 100 });
    const far = standOn(g, (t, tx, ty) => t === Tile.Meadow && Math.abs(tx - x) > 10 && Math.abs(ty - y) > 10);
    const inside = struct(g, 'campfire', far.x, far.y, { fuel: 100 });
    const cabin = struct(g, 'cabin', far.x, far.y);
    g.advance(60, 1);
    expect(inside.fuel).toBeGreaterThan(open.fuel);
    // Let it burn out, then the cabin still feels warmer than the bare walls.
    inside.fuel = 0; inside.coals = 0;
    cabin.warmUntil = g.s.minute + 100;
    const held = g.feelsLike().temp;
    cabin.warmUntil = 0;
    expect(held).toBeGreaterThan(g.feelsLike().temp);
  });
  it('snow load wears a cabin down; upkeep fixes it; a neglected one can be hit by a storm', () => {
    const g = new Game(newGame('w13', 0, []));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    const cabin = struct(g, 'cabin', x, y, { wear: 80 });
    expect(g.shelterWarmth(cabin)).toBeLessThan(45);
    g.s.inv.moss = 3;
    g.actionsHere().find((a) => a.id === 'upkeep')!.run();
    expect(cabin.wear).toBe(0);
    cabin.wear = 90;
    let hit = false;
    for (let i = 0; i < 50 && !hit; i++) { (g as Any).storm(1); hit = !cabin.built; }
    expect(hit).toBe(true);
  });
  it('you can cook on the coals for a while after the fire dies', () => {
    const g = new Game(newGame('k13', 0, []));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    const f = struct(g, 'campfire', x, y, { fuel: 1 });
    g.s.inv.fish_raw = 500;
    g.advance(2, 1);
    expect(f.fuel).toBe(0);
    expect(f.coals).toBeGreaterThan(0);
    const cook = g.actionsHere().find((a) => a.id === 'cook')!;
    expect(cook.label).toContain('coals');
    expect(g.actionsHere().find((a) => a.id === 'relight')!.label).toContain('coals');
    g.advance(120, 1);
    expect(g.actionsHere().some((a) => a.id === 'cook')).toBe(false);
  });
  it('eating raw food near a fire or a dead fire prompts you to cook first', () => {
    const g = new Game(newGame('r13', 0, []));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    expect(g.rawEatWarning('fish_raw')).toBeNull();
    const f = struct(g, 'campfire', x, y, { fuel: 0 });
    expect(g.rawEatWarning('fish_raw')).toContain('Relight');
    f.fuel = 100;
    expect(g.rawEatWarning('meat_raw')).toContain('Cook it first');
    expect(g.rawEatWarning('trailmix')).toBeNull();
  });
});

describe('issue #14: shared wildlife luck', () => {
  const sameSpot = (slot: number, noise: number) => {
    const g = new Game(newGame('shared-seed', slot, ['line']));
    standOn(g, (t, x, y) => t === Tile.Sand && g.tileAt(x + 1, y) <= 1);
    // Unrelated actions that use the personal random stream.
    for (let i = 0; i < noise; i++) g.rng.next();
    g.s.minute = START_MINUTE + 3 * D + 120;
    (g as Any).newDay(4);
    const roll = (g as Any).shared('fish', g.chunkOf(g.tx, g.ty));
    return [roll(), roll(), roll()];
  };
  it('same seed, day, place and attempt give the same rolls, whatever the slot or other actions', () => {
    expect(sameSpot(0, 0)).toEqual(sameSpot(7, 123));
  });
  it('the second attempt differs from the first, and a save/reload continues the same sequence', () => {
    const g = new Game(newGame('shared-seed', 2, ['line']));
    const loc = 55;
    const first = (g as Any).shared('fish', loc)();
    const saved = JSON.parse(JSON.stringify(g.s));
    const second = (g as Any).shared('fish', loc)();
    expect(second).not.toBe(first);
    const g2 = new Game(migrateSave(saved)!);
    expect((g2 as Any).shared('fish', loc)()).toBe(second);
  });
  it('old saves without the new fields still load', () => {
    const g = new Game(newGame('old', 0, ['salt']));
    const raw = JSON.parse(JSON.stringify(g.s));
    for (const k of ['luck', 'pendingCheckinDay', 'yesterdayKcal', 'carcass', 'tracks', 'noiseUntil']) delete raw[k];
    delete raw.gear.salt;
    const g2 = new Game(migrateSave(raw)!);
    expect(g2.s.gear.salt).toBe(8);
    expect(g2.s.luck).toEqual({});
    g2.advance(60, 1);
    expect(g2.s.exit).toBeNull();
  });
});
