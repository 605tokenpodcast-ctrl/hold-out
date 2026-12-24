import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import { dayClimate, airTemp, darkness, snowCover } from '../src/sim/climate';
import { Tile } from '../src/sim/world';
import { verifySave } from '../src/sim/replay';
import { nightEvents } from '../src/sim/wildlife';
import { hash2 } from '../src/sim/rng';
import { sightIn } from '../src/sim/sight';
import * as W from '../src/sim/winter';
import * as B from '../src/sim/balance';
import { KIT } from '../src/sim/data';

/**
 * Winter dangers and gear (owner's picks, Dec 15): #77 sweat and layers, #81 snow blindness and goggles,
 * #68 ice picks, #101 overflow, #58 bear spray, #104 breaking trail.
 */
const KIT10 = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
const at = (day: number, hour: number) => START_MINUTE - 8 * 60 + (day - 1) * 1440 + hour * 60;
const game = (seed: string, kit = KIT10) => new Game(newGame(seed, 0, kit));
/** The `i`th go with other dice on a map there is already: making a map is most of what a go costs. */
const roll = (i: number, g: Game) => { g.rng.state = hash2(i, 77); return g; };
/** A lake tile and a land tile next to it. */
function shore(g: Game) {
  for (let y = 1; y < g.world.h - 1; y++) for (let x = 1; x < g.world.w - 1; x++) {
    const t = g.tileAt(x, y);
    if (t !== Tile.Sand && t !== Tile.Meadow && t !== Tile.Forest) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g.tileAt(x + dx, y + dy) === Tile.Deep || g.tileAt(x + dx, y + dy) === Tile.Water) return { land: { x, y }, lake: { x: x + dx, y: y + dy } };
  }
  throw new Error('no shore');
}
const place = (g: Game, x: number, y: number) => { g.s.x = x + 0.5; g.s.y = y + 0.5; };

describe('#77 sweat and layers', () => {
  // A warm, dry first day: hard work done up in a coat soaks your shirt.
  const seed = ['sw-a', 'sw-b', 'sw-c', 'sw-d', 'sw-e', 'sw-f'].find((s) => {
    const g = game(s); return !['rain', 'snow'].includes(g.climate.weather) && airTemp(g.s.seed, at(1, 12)) >= 42;
  })!;

  it('found a warm dry day to test on', () => { expect(seed).toBeTruthy(); });

  it('hard work with the coat done up makes you sweat; with it open you stay dry', () => {
    const shut = game(seed), open = game(seed);
    open.s.coatOpen = true;
    for (const g of [shut, open]) { g.s.minute = at(1, 11); g.advance(120, 3); }
    expect(shut.s.survivor.wetness).toBeGreaterThan(8);
    expect(open.s.survivor.wetness).toBe(0);
    expect(shut.s.log.some((e) => /sweating hard/.test(e.text))).toBe(true);
  });

  it('light work and walking never sweat', () => {
    const g = game(seed);
    g.s.minute = at(1, 11); g.advance(120, 2);
    expect(g.s.survivor.wetness).toBe(0);
  });

  it('an open coat is colder; asleep you always do it up, and sleeping closes it', () => {
    const g = game(seed);
    const closed = g.feelsLike().temp;
    g.s.coatOpen = true;
    expect(closed - g.feelsLike().temp).toBe(15 - B.COAT_OPEN_WARMTH);
    expect(g.feelsLike(true).temp).toBe((() => { g.s.coatOpen = false; const t = g.feelsLike(true).temp; g.s.coatOpen = true; return t; })());
    g.sleepAction(60).run();
    expect(g.s.coatOpen).toBe(false);
  });

  it('the coat action toggles and replays', () => {
    const g = game(seed);
    const a = g.actionsHere().find((x) => x.id === 'coat')!;
    expect(a.label).toBe('Open your coat for hard work');
    a.run();
    expect(g.s.coatOpen).toBe(true);
    expect(g.actionsHere().find((x) => x.id === 'coat')!.label).toBe('Do your coat back up');
    g.actionsHere().find((x) => x.id === 'coat')!.run();
    expect(g.s.coatOpen).toBe(false);
    expect(verifySave(g.s).ok).toBe(true);
  });
});

describe('#81 snow blindness', () => {
  // A clear day in deep winter, out on the lake ice in the middle of the day.
  const pick = (() => {
    for (const s of ['sb-a', 'sb-b', 'sb-c', 'sb-d', 'sb-e', 'sb-f', 'sb-g']) {
      const g = game(s);
      for (let d = 28; d < 50; d++) if (dayClimate(g.s.seed, d).weather === 'clear' && darkness(d, 10.5) <= 0.3 && darkness(d, 13.5) <= 0.3) return { s, d };
    }
    return null;
  })();
  const onIce = (goggles = false) => {
    const g = game(pick!.s);
    const { lake } = shore(g);
    g.s.minute = at(pick!.d, 10.5);
    g.s.lastDay = pick!.d; g.s.dayFlags.day = pick!.d;
    place(g, lake.x, lake.y);
    if (goggles) g.s.inv.goggles = 1;
    return g;
  };

  it('found a clear winter day', () => { expect(pick).not.toBeNull(); expect(snowCover(pick!.d)).toBeGreaterThanOrEqual(B.GLARE_SNOW); });

  it('a few hours on the bright ice: aching eyes first, then snow-blind', () => {
    const g = onIce();
    g.advance(180, 1.5);
    const texts = g.s.log.map((e) => e.text).join('\n');
    expect(texts).toMatch(/eyes ache/);
    expect(texts).toMatch(/Snow blindness/);
    expect(g.s.snowBlindMin).toBeGreaterThan(0);
    expect(texts.indexOf('eyes ache')).toBeLessThan(texts.indexOf('Snow blindness'));
  });

  it('goggles keep the glare off', () => {
    const g = onIce(true);
    g.advance(180, 1.5);
    expect(g.s.snowBlindMin ?? 0).toBe(0);
  });

  it('snow-blind, chores take longer and you see less far; it heals, faster in the dark', () => {
    const g = onIce();
    const before = g.dur(100);
    g.s.snowBlindMin = 600;
    expect(g.dur(100)).toBeGreaterThanOrEqual(Math.round(before * B.SNOW_BLIND_WORK) - 1);
    const cond = g.sightCond();
    expect(cond.blind).toBe(true);
    expect(sightIn(5, cond)).toBeLessThan(sightIn(5, { ...cond, blind: false }));
    g.advance(60, 1);
    expect(g.s.snowBlindMin).toBe(540);
    g.advance(60, 1, true);
    expect(g.s.snowBlindMin).toBe(420);
  });

  it('carving goggles needs a blade, bark and cordage', () => {
    const g = game('goggle', ['axe', 'saw', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix', 'pemmican']);
    expect(g.craftOptions().find((a) => a.id === 'goggles')!.disabled).toMatch(/knife/);
    const k = game('goggle');
    k.s.inv.bark = 0;
    expect(k.craftOptions().find((a) => a.id === 'goggles')!.disabled).toMatch(/bark/);
    k.s.inv.bark = 1; k.s.inv.cordage = 1;
    k.craftOptions().find((a) => a.id === 'goggles')!.run();
    expect(k.count('goggles')).toBe(1);
    expect(k.craftOptions().find((a) => a.id === 'goggles')!.disabled).toMatch(/already/);
  });
});

describe('#68 ice picks', () => {
  it('through the thin ice: picks get you out most of the time; without them it is the SOS button', () => {
    let saved = 0, n = 200;
    for (let i = 0; i < n; i++) {
      const g = roll(i, game('pick')); g.s.inv.icepicks = 1;
      W.fellThrough(g);
      if (!g.s.exit) { saved++; expect(g.s.survivor.wetness).toBe(100); }
    }
    expect(saved / n).toBeGreaterThan(B.ICEPICK_SAVE - 0.08);
    expect(saved / n).toBeLessThan(B.ICEPICK_SAVE + 0.08);
    const g = game('pick-none'); W.fellThrough(g);
    expect(g.s.exit?.kind).toBe('evac');
  });

  it('ice water never warms you, however cold you went in', () => {
    for (const [core, after] of [[86.5, 86.5], [89, 88], [96, 96 - B.ICE_FALL_CORE]]) {
      const g = game('pick-cold'); g.s.inv.icepicks = 1; g.s.survivor.core = core; g.rng.chance = () => true;
      W.fellThrough(g);
      expect(g.s.survivor.core).toBe(after);
    }
    for (const [core, after] of [[87, 87], [91, 90], [97, 95.5]]) {
      const g = game('shelf-cold'), { land } = shore(g);
      g.s.minute = at(24, 12); g.s.lastDay = 24; g.s.x = land.x + 0.5; g.s.y = land.y + 0.5;
      const hole = g.actionsHere().find((a) => a.id === 'shorehole')!;
      g.rng.chance = () => true; g.advance = (n) => { g.s.survivor.core = core; return n; }; // just the fall
      hole.run();
      expect(g.s.log.at(-1)!.text).toMatch(/shelf ice gives way/);
      expect(g.s.survivor.core).toBe(after);
    }
  });

  it('walking the thin ice with picks: a fall soaks you instead of ending the run', () => {
    let falls = 0, ends = 0;
    for (let i = 0; i < 60 && falls < 5; i++) {
      const g = game('thin-' + i); g.s.inv.icepicks = 1;
      const { land, lake } = shore(g);
      g.s.minute = at(24, 12); g.s.lastDay = 24; g.s.dayFlags.day = 24; g.s.iceFreeDay = 24;
      place(g, land.x, land.y);
      for (let k = 0; k < 40 && !g.s.exit; k++) {
        place(g, lake.x, lake.y); g.enterTile(lake.x, lake.y);
        if (g.s.log.some((e) => /plunge into black water/.test(e.text))) { falls++; break; }
        place(g, land.x, land.y); g.enterTile(land.x, land.y);
      }
      if (g.s.exit) ends++;
    }
    expect(falls).toBeGreaterThan(0);
    expect(ends).toBeLessThan(falls + ends);
  });

  it('making picks needs a blade, 2 sticks and a cordage', () => {
    const g = game('picks');
    g.s.inv.stick = 2; g.s.inv.cordage = 1;
    g.craftOptions().find((a) => a.id === 'icepicks')!.run();
    expect(g.count('icepicks')).toBe(1);
    expect(g.count('stick')).toBe(0);
  });
});

describe('#101 overflow', () => {
  it('only on solid, snowy lake ice, a few per cent of it, the same patches all winter', () => {
    const g = game('over');
    let lake = 0, wet = 0;
    for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) {
      const t = g.tileAt(x, y);
      if (t === Tile.Water || t === Tile.Deep) { lake++; if (W.overflowAt(g.s.seed, t, x, y, 40)) wet++; }
      else expect(W.overflowAt(g.s.seed, t, x, y, 40)).toBe(false);
      if (t === Tile.Water || t === Tile.Deep) {
        expect(W.overflowAt(g.s.seed, t, x, y, 20)).toBe(false); // open or thin ice
        expect(W.overflowAt(g.s.seed, t, x, y, 40)).toBe(W.overflowAt(g.s.seed, t, x, y, 70));
      }
    }
    expect(wet / lake).toBeGreaterThan(0.015);
    expect(wet / lake).toBeLessThan(0.05);
  });

  it('stepping into it soaks your boots (snowshoes: half as much)', () => {
    for (const shoes of [false, true]) {
      const g = game('over');
      g.s.minute = at(40, 12); g.s.lastDay = 40; g.s.dayFlags.day = 40;
      if (shoes) g.s.inv.snowshoes = 1;
      let spot: { x: number; y: number } | null = null;
      for (let y = 1; y < g.world.h - 1 && !spot; y++) for (let x = 1; x < g.world.w - 1 && !spot; x++) if (W.overflowAt(g.s.seed, g.tileAt(x, y), x, y, 40)) spot = { x, y };
      place(g, spot!.x, spot!.y);
      g.enterTile(spot!.x, spot!.y);
      expect(g.s.survivor.wetness).toBe(B.OVERFLOW_WET * (shoes ? 0.5 : 1));
      expect(g.s.log.some((e) => /overflow/.test(e.text))).toBe(true);
    }
  });
});

describe('#58 bear spray', () => {
  it('is a kit item with a real pro and con', () => {
    const k = KIT.find((x) => x.id === 'spray')!;
    expect(k.pro).toMatch(/bear/);
    expect(k.con).toMatch(/one use/i);
  });

  it('a bear visit with the spray: no charge, the food stays, the can is spent', () => {
    let visits = 0;
    for (let i = 0; i < 80; i++) {
      // Same kit but one item (no ration in either, so the mice roll the same dice).
      const plain = game('bear-' + i, [...KIT10.slice(0, 9), 'cards']), spray = game('bear-' + i, [...KIT10.slice(0, 9), 'spray']);
      for (const g of [plain, spray]) { g.s.minute = at(10, 2); g.s.inv.fish_raw = 5000; nightEvents(g); }
      const came = plain.s.log.some((e) => /bear (raided|came into camp)/i.test(e.text)) || plain.s.exit;
      if (!came) continue;
      visits++;
      expect(spray.s.exit).toBeNull();
      expect(spray.s.inv.fish_raw).toBe(5000);
      expect(spray.s.gear.spray).toBe(0);
      expect(spray.s.log.some((e) => /fired the bear spray/.test(e.text))).toBe(true);
    }
    expect(visits).toBeGreaterThan(5);
  });

  it('in the deep cold a can that slept out often sputters; one kept in the bag works', () => {
    let fails = 0, bagFails = 0, n = 0;
    for (let i = 0; i < 150; i++) {
      const seed = 'cold-' + i % 15, noBag = roll(i, game(seed, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'spray', 'trailmix']));
      // A bitter night.
      let m = at(30, 2);
      for (let d = 30; d < 80 && airTemp(noBag.s.seed, m) >= B.SPRAY_COLD; d++) m = at(d, 2);
      if (airTemp(noBag.s.seed, m) >= B.SPRAY_COLD) continue;
      n++;
      noBag.s.minute = m;
      if (!W.sprayOff(noBag, true)) fails++;
      const bag = roll(i, game(seed, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'bag', 'spray', 'trailmix']));
      bag.s.minute = m;
      if (!W.sprayOff(bag, true)) bagFails++;
    }
    expect(n).toBeGreaterThan(50);
    expect(fails / n).toBeGreaterThan(0.4);
    expect(bagFails).toBe(0);
  });
});

describe('#104 breaking trail', () => {
  const deep = (g: Game) => { g.s.minute = at(35, 12); g.s.lastDay = 35; g.s.dayFlags.day = 35; };
  const landPair = (g: Game) => {
    for (let y = 1; y < g.world.h - 1; y++) for (let x = 1; x < g.world.w - 2; x++) if (g.tileAt(x, y) === Tile.Meadow && g.tileAt(x + 1, y) === Tile.Meadow) return [{ x, y }, { x: x + 1, y }];
    throw new Error('no meadow');
  };

  it('fresh deep snow is slow and hard going; a path walked three times is packed and quick', () => {
    const g = game('trail', KIT10); deep(g);
    const [a, b] = landPair(g);
    place(g, a.x, a.y);
    const slow = g.walkSpeed(), effort = W.walkEffort(g);
    expect(effort).toBe(B.TRAIL_BREAK_EFFORT);
    for (let i = 0; i < 3; i++) { place(g, b.x, b.y); g.enterTile(b.x, b.y); place(g, a.x, a.y); g.enterTile(a.x, a.y); }
    expect(W.packed(g, a.x, a.y), JSON.stringify([g.s.trail, g.s.exit, a, b])).toBe(true);
    expect(g.walkSpeed()).toBeGreaterThan(slow * 1.4);
    expect(W.walkEffort(g)).toBe(1.5);
  });

  it('a snowy day buries some of the packing; a blizzard more', () => {
    const g = game('trail2'); deep(g);
    g.s.trail = { 5: 6, 6: 2, 7: 3 };
    W.trailNewDay(g, 'clear');
    expect(g.s.trail).toEqual({ 5: 6, 6: 2, 7: 3 });
    W.trailNewDay(g, 'snow');
    expect(g.s.trail).toEqual({ 5: 4, 7: 1 });
    W.trailNewDay(g, 'blizzard');
    expect(g.s.trail).toEqual({ 5: 1 });
  });

  it('snowshoes ease breaking trail; there is no packing before the snow', () => {
    const g = game('trail3', KIT10); deep(g);
    g.s.inv.snowshoes = 1;
    expect(W.walkEffort(g)).toBeLessThan(B.TRAIL_BREAK_EFFORT);
    const early = game('trail4');
    const [a] = landPair(early);
    W.packTrail(early, a.x, a.y);
    expect(early.s.trail).toEqual({});
  });
});
