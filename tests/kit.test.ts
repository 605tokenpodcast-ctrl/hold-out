import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { dayClimate } from '../src/sim/climate';
import * as B from '../src/sim/balance';
import { KIT, RATION_KCAL } from '../src/sim/data';

/** Owner, Dec 13: "There should be pros and cons to each item picked." Each test checks one trade. */
const FILL = ['line', 'net', 'tarp', 'trailmix', 'groundsheet', 'matches', 'pad', 'shovel', 'snare', 'journal'];
const kit = (...ids: string[]) => [...ids, ...FILL.filter((f) => !ids.includes(f))].slice(0, 10);
const game = (ids: string[], seed = 'kit') => new Game(newGame(seed, 0, kit(...ids)));
/** Noon on a day with fair weather (from `from` on), so nothing slows the work. */
const fairNoon = (g: Game, from = 2) => {
  for (let d = from; d < from + 60; d++) if (!B.STORMY.includes(dayClimate(g.s.seed, d).weather)) { g.s.minute = (d - 1) * 1440 + 12 * 60; return; }
  throw new Error('no fair day');
};
/** Stand on the walkable tile just below a world object of this type. */
const besides = (g: Game, type: string) => {
  const o = g.world.objects.find((w) => w.type === type && g.amountOf(w) > 0 && g.canWalk(w.x, w.y + 1))!;
  g.s.x = o.x + 0.5; g.s.y = o.y + 1.5;
  return o;
};
/** Stand on land right beside the lake. */
const shore = (g: Game) => {
  for (let y = 5; y < 120; y++) for (let x = 5; x < 120; x++) {
    if (!g.canWalk(x, y) || g.tileAt(x, y) === Tile.Creek) continue;
    g.s.x = x + 0.5; g.s.y = y + 0.5;
    if (g.lakeNear() && g.waterNear()) return;
  }
  throw new Error('no shore');
};
const build = (g: Game, type: Structure['type'], fuel = 0): Structure => {
  const st: Structure = { id: g.s.nextStructId++, type, x: g.tx, y: g.ty, progress: 99999, built: true, fuel, lastCheck: g.s.minute };
  g.s.structures.push(st);
  return st;
};
const act = (g: Game, id: string) => g.actionsHere().find((a) => a.id === id);
const craft = (g: Game, id: string) => g.craftOptions().find((a) => a.id === id);

describe('kit: felling tools', () => {
  for (const tool of ['axe', 'saw', 'hatchet'] as const) {
    it(`the ${tool} fells at its own pace, yield, wear, risk and noise`, () => {
      const g = game([tool]);
      fairNoon(g);
      besides(g, 'spruce');
      const cuts: number[] = [];
      g.maybeCut = (p: number) => { cuts.push(p); };
      const fell = act(g, 'fell')!;
      expect(fell.minutes).toBe(B.FELL_MIN[tool]);
      expect(fell.activity).toBe(B.FELL_WORK[tool]);
      fell.run();
      expect(g.count('green_spruce')).toBe(B.FELL_LOGS[tool]);
      expect(g.s.gear.edge).toBe(100 - B.FELL_DULL[tool]);
      expect(cuts).toEqual([B.FELL_CUT[tool]]);
      expect(g.s.noiseUntil! - g.s.minute).toBe(B.FELL_NOISE[tool]);
    });
  }

  it('each tool trades something: the axe is fastest, the saw yields most and safest, the hatchet sits between', () => {
    expect(B.FELL_MIN.axe).toBeLessThan(B.FELL_MIN.saw);
    expect(B.FELL_LOGS.saw).toBeGreaterThan(B.FELL_LOGS.axe);
    expect(B.FELL_CUT.saw).toBeLessThan(B.FELL_CUT.hatchet);
    expect(B.FELL_CUT.hatchet).toBeLessThan(B.FELL_CUT.axe);
    expect(B.FELL_WORK.saw).toBeLessThan(B.FELL_WORK.hatchet);
    expect(B.FELL_WORK.hatchet).toBeLessThan(B.FELL_WORK.axe);
    expect(B.FELL_NOISE.saw).toBeLessThan(B.FELL_NOISE.axe);
  });

  it('with a saw and an axe you fell with the saw and still chop ice with the axe; the saw alone can\'t', () => {
    const both = game(['axe', 'saw']);
    expect(both.fellTools()[0]).toBe('saw');
    for (const [tools, minutes] of [[['axe'], 60], [['hatchet'], 100], [['saw'], 0], [['axe', 'saw'], 60]] as const) {
      const g = new Game(newGame('kit', 0, kit(...tools).filter((k) => k !== 'shovel'))); // (a shovel clears the snow off first: tests/kit-uses.test.ts)
      g.s.minute = 29 * 1440 + 12 * 60; // day 30: solid ice
      const lake = (() => { for (let y = 5; y < 120; y++) for (let x = 5; x < 120; x++) if (g.tileAt(x, y) === Tile.Water) return [x, y]; return null; })()!;
      g.s.x = lake[0] + 0.5; g.s.y = lake[1] + 0.5;
      expect(g.onIce()).toBe(true);
      const hole = act(g, 'icehole') ?? g.actionsHere().find((a) => a.id === 'icehole');
      if (minutes) { expect(hole!.disabled).toBeUndefined(); expect(hole!.minutes).toBe(minutes); }
      else expect(hole!.disabled).toBe('Needs an axe or hatchet');
    }
  });

  it('only the axe and the saw build a log cabin', () => {
    for (const [tool, ok] of [['axe', true], ['saw', true], ['hatchet', false]] as const) {
      const g = game([tool]);
      g.s.inv.log = 40; g.s.inv.moss = 30; g.s.inv.stone = 12;
      const cabin = g.buildOptions().find((b) => b.id === 'build-cabin')!;
      expect(!cabin.disabled, tool).toBe(ok);
    }
  });

  it('the hatchet carves a spear like a knife and limbs deadfall: always a log', () => {
    const g = game(['hatchet']);
    fairNoon(g);
    expect(craft(g, 'spear')!.disabled).toBeUndefined();
    expect(craft(g, 'spear')!.minutes).toBe(60);
    besides(g, 'deadfall');
    const sticks = g.count('stick');
    const d = act(g, 'deadfall')!;
    expect(d.label).toBe('Limb and buck deadfall with the hatchet');
    d.run();
    expect(g.count('stick') - sticks).toBe(6);
    expect(g.count('log')).toBe(1);
    expect(craft(game(['axe']), 'spear')!.disabled).toBe('Needs a knife, multi-tool or hatchet');
  });
});

describe('kit: knife or multi-tool', () => {
  it('the knife gets more out of a catch; the multi-tool doesn\'t', () => {
    expect(game(['knife']).dressed(1000)).toBe(1150);
    expect(game(['multitool']).dressed(1000)).toBe(1000);
  });

  it('the multi-tool\'s tweezers make field care on a fresh cut always take', () => {
    const outcome = (tool: string, seed: string) => {
      const g = game([tool], seed);
      fairNoon(g);
      g.s.survivor.cut = 0; g.s.inv.water = 2;
      g.craftOptions().find((a) => a.id === 'wash')!.run();
      return g.s.survivor.cut === -1;
    };
    const seeds = Array.from({ length: 12 }, (_, i) => `cut-${i}`);
    expect(seeds.every((s) => outcome('multitool', s))).toBe(true);
    expect(seeds.some((s) => !outcome('knife', s))).toBe(true); // a knife-only wash fails about half the time
  });

  it('the multi-tool patches a storm-torn tarp with a little cordage, but not a shredded one', () => {
    const g = game(['multitool', 'tarp']);
    fairNoon(g);
    g.s.gear.tarp = 30; g.s.inv.cordage = 1;
    craft(g, 'patch')!.run();
    expect(g.s.gear.tarp).toBe(30 + B.TARP_PATCH);
    expect(g.count('cordage')).toBe(0);
    g.s.gear.tarp = 0;
    expect(craft(g, 'patch')!.disabled).toBe('Shredded past patching');
    const k = game(['knife', 'tarp']);
    k.s.gear.tarp = 30;
    expect(craft(k, 'patch')).toBeUndefined();
  });
});

describe('kit: paracord or rope', () => {
  it('paracord: less of it, but cut whenever you like; rope: more, but slow and once a day', () => {
    const p = game(['paracord']);
    fairNoon(p);
    expect(p.s.gear.cord).toBe(24);
    expect(craft(p, 'paracord')!.minutes).toBe(5);
    craft(p, 'paracord')!.run();
    expect(craft(p, 'paracord')!.disabled).toBeUndefined();
    const r = game(['rope']);
    fairNoon(r);
    r.advance(1, 1); // let the new day roll over first (it clears what was done once today)
    expect(r.s.gear.cord).toBe(40);
    const cut = craft(r, 'paracord')!;
    expect(cut.label).toMatch(/^Unlay 3 cordage from your rope/);
    expect(cut.minutes).toBe(B.ROPE_CUT_MIN);
    cut.run();
    expect(craft(r, 'paracord')!.disabled).toMatch(/once a day/);
  });
});

describe('kit: pot or pan', () => {
  it('the pan boils a litre at a time at a fire by the water, and can\'t carry any', () => {
    const g = game(['pan']);
    fairNoon(g);
    shore(g);
    const fire = build(g, 'campfire', 200);
    expect(act(g, 'fill')).toBeUndefined(); // no pot to carry lake water in
    const boil = g.fireActions(fire).find((a) => a.id === 'boil')!;
    expect(boil.label).toBe('Boil lake water in your pan (1 L)');
    expect(boil.minutes).toBe(B.PAN_BOIL[0]);
    boil.run();
    expect(g.count('water')).toBe(1);
    // Away from the water before the snow: nothing to boil.
    const far = game(['pan']);
    fairNoon(far);
    besides(far, 'spruce');
    if (!far.waterNear()) expect(far.fireActions(build(far, 'campfire', 200)).find((a) => a.id === 'boil')!.disabled).toMatch(/by the water/);
  });

  it('the pan cooks faster and cheers you more; the pot makes stews', () => {
    const cook = (tool: string) => {
      const g = game([tool]);
      fairNoon(g);
      g.advance(1, 1); // let the new day roll over first (it spoils old fresh food)
      g.s.inv.fish_raw = 1000;
      const a = g.fireActions(build(g, 'campfire', 200)).find((x) => x.id === 'cook')!;
      const m0 = g.s.survivor.morale = 50;
      a.run();
      return { minutes: a.minutes, kcal: g.count('fish_cooked'), lift: g.s.survivor.morale - m0 };
    };
    const pan = cook('pan'), pot = cook('pot');
    expect(pan.minutes).toBeLessThan(pot.minutes);
    expect(pan.lift).toBeGreaterThan(pot.lift);
    expect(pot.kcal).toBe(1100);
    expect(pan.kcal).toBe(1000);
  });
});

describe('kit: bow or slingshot', () => {
  it('the slingshot is a quick hour after small game; the bow a long stalk that can take a deer', () => {
    const g = game(['bow', 'slingshot']);
    fairNoon(g);
    besides(g, 'spruce');
    const hunt = act(g, 'hunt')!, sling = act(g, 'sling')!;
    expect(hunt.minutes).toBe(180);
    expect(sling.minutes).toBe(B.SLING_MIN);
    expect(g.huntOdds('sling').big).toBe(0);
    const t0 = g.s.minute;
    sling.run();
    expect(g.s.minute - t0).toBe(B.SLING_MIN);
    const only = game(['slingshot']);
    fairNoon(only);
    besides(only, 'spruce');
    expect(act(only, 'hunt')).toBeUndefined();
    expect(act(only, 'sling')).toBeDefined();
  });
});

describe('kit: sleep', () => {
  const warmth = (ids: string[], wet: number, sleeping = true, shelter = false) => {
    const g = game(ids);
    fairNoon(g);
    if (shelter) build(g, 'aframe');
    g.s.survivor.wetness = wet;
    return g.feelsLike(sleeping).temp;
  };
  it('a sleeping bag loses its loft when you get in wet; wool doesn\'t', () => {
    const bag = warmth(['bag'], 0) - warmth(['bag'], 100);
    const blanket = warmth(['blanket'], 0) - warmth(['blanket'], 100);
    const none = warmth([], 0) - warmth([], 100);
    expect(bag - none).toBe(10);
    expect(blanket - none).toBe(0);
    expect(warmth(['bag'], 100) - warmth([], 100)).toBe(8);
  });
  it('the blanket goes round your shoulders awake in your shelter', () => {
    expect(warmth(['blanket'], 0, false, true) - warmth([], 0, false, true)).toBe(B.BLANKET_AWAKE);
    expect(warmth(['blanket'], 0, false, false) - warmth([], 0, false, false)).toBe(0);
  });
});

describe('kit: food', () => {
  const eatOne = (ration: string, core = 98.6) => {
    const g = game([ration].filter((r) => r !== 'trailmix'));
    if (ration !== 'trailmix') { g.s.inv[ration] = RATION_KCAL[ration]; delete g.s.inv.trailmix; }
    fairNoon(g);
    g.s.survivor.stomach = 0; g.s.survivor.morale = 50; g.s.survivor.core = core;
    g.eat(ration === 'flour' ? 'bannock' : ration);
    return g.s.survivor;
  };
  it('pemmican packs the most calories; bars the fewest', () => {
    expect(RATION_KCAL.pemmican).toBeGreaterThan(RATION_KCAL.trailmix);
    expect(RATION_KCAL.trailmix).toBeGreaterThan(RATION_KCAL.bars);
  });
  it('trail mix lifts morale as you eat it; pemmican doesn\'t', () => {
    expect(eatOne('trailmix').morale - eatOne('pemmican').morale).toBeCloseTo(800 * B.TRAILMIX_MORALE, 1);
  });
  it('an energy bar warms you when you\'re chilled', () => {
    expect(eatOne('bars', 96).core - eatOne('pemmican', 96).core).toBeCloseTo(800 * B.BAR_WARMTH, 1);
  });
  it('mice never get the sealed energy bars', () => {
    const run = (ration: string) => {
      const g = game([ration].filter((r) => r !== 'trailmix'));
      g.s.inv = { [ration]: 3000 };
      g.s.minute = 4 * 1440 + 2 * 60;
      for (let n = 0; n < 150; n++) g.nightEvents();
      return g.count(ration);
    };
    expect(run('bars')).toBe(3000);
    expect(run('trailmix')).toBeLessThan(3000);
  });
});

describe('kit: comfort', () => {
  it('the harmonica keeps the bear off that night, but spooks the game', () => {
    const night = (music: boolean) => {
      const g = game(['harmonica']);
      g.s.minute = 4 * 1440 + 20 * 60;
      if (music) {
        const fire = build(g, 'campfire', 200);
        g.fireActions(fire).find((a) => a.id === 'harmonica')!.run();
        expect(g.s.noiseUntil! - g.s.minute).toBe(B.MUSIC_NOISE);
        g.s.structures = g.s.structures.filter((s) => s !== fire);
      }
      let raids = 0;
      for (let n = 0; n < 60 && !g.s.exit; n++) {
        g.s.inv.fish_raw = 4000;
        g.nightEvents();
        if (g.count('fish_raw') < 4000) raids++;
      }
      return raids + (g.s.exit ? 1 : 0);
    };
    expect(night(true)).toBe(0);
    expect(night(false)).toBeGreaterThan(0);
  });

  it('cards need no fire: solitaire in your shelter', () => {
    const g = game(['cards']);
    fairNoon(g);
    expect(act(g, 'cards')).toBeUndefined();
    build(g, 'aframe');
    expect(act(g, 'cards')!.label).toBe('Play solitaire in your shelter');
  });

  it('the journal\'s lift wears thin far more slowly', () => {
    const g = game(['journal']);
    g.s.minute = 2 * 1440 + 18 * 60;
    build(g, 'aframe');
    g.s.comfortUses.journal = 10;
    g.s.survivor.morale = 50;
    g.actionsHere().find((a) => a.id === 'write')!.run();
    expect(g.s.survivor.morale - 50).toBeGreaterThan(7 * Math.pow(0.88, 10) + 1);
  });
});

describe('kit: every pick says what it gives and what it costs', () => {
  it('each item has a pro and a con, and its description is both', () => {
    for (const k of KIT) {
      expect(k.pro.length, k.id).toBeGreaterThan(10);
      expect(k.con.length, k.id).toBeGreaterThan(10);
      expect(k.desc).toBe(`${k.pro} ${k.con}`);
    }
    expect(new Set(KIT.map((k) => k.pro)).size).toBe(KIT.length);
  });
});
