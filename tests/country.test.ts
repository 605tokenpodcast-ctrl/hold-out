import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import { goldenWindow, darkness } from '../src/sim/climate';
import { Tile } from '../src/sim/world';
import { verifySave } from '../src/sim/replay';
import { PERISHABLE, bearSmell } from '../src/sim/wildlife';
import * as C from '../src/sim/country';
import * as B from '../src/sim/balance';
import { RESOURCES } from '../src/sim/data';
import { playExpert } from './expert';
import { STRATEGY_KITS } from './bot';
import { inReach, mayAct, PLACE_LODGE, PLACE_KILL } from '../src/game/tap';

/**
 * Food from the country (owner's picks, Dec 15): #53 tallow and pemmican, #72 the fat lamp, #56 food boredom,
 * #33 the moose rut call, #24 beaver, #41 ravens to a wolf kill.
 */
const KIT10 = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag'];
const HUNT = ['axe', 'saw', 'knife', 'pot', 'line', 'bow', 'snare', 'tarp', 'paracord', 'bag'];
const at = (day: number, hour: number) => START_MINUTE - 8 * 60 + (day - 1) * 1440 + hour * 60;
const game = (seed: string, kit = KIT10, slot = 0) => new Game(newGame(seed, slot, kit));
const fireHere = (g: Game) => g.s.structures.push({ id: g.s.nextStructId++, type: 'campfire', x: g.tx, y: g.ty, progress: 9999, built: true, fuel: 600, lastCheck: g.s.minute } as Structure);
const shelterHere = (g: Game, type = 'debris') => g.s.structures.push({ id: g.s.nextStructId++, type, x: g.tx, y: g.ty, progress: 9999, built: true, lastCheck: g.s.minute } as Structure);
const find = (g: Game, id: string) => [...g.actionsHere(), ...g.craftOptions()].find((a) => a.id === id);
const place = (g: Game, x: number, y: number) => { g.s.x = x + 0.5; g.s.y = y + 0.5; };
const lines = (g: Game) => g.s.log.map((e) => e.text);

describe('#53 tallow and pemmican', () => {
  it('fat renders down at the fire into tallow that keeps and that the bear cannot smell', () => {
    const g = game('tallow-a');
    fireHere(g);
    g.s.inv.fat = 2000;
    const smell = bearSmell(g);
    const a = find(g, 'render')!;
    expect(a.label).toBe('Render fat into tallow (1,500 cal)');
    expect(a.disabled).toBeFalsy();
    a.run();
    expect(g.count('fat')).toBe(500);
    expect(g.count('tallow')).toBe(Math.round(1500 * B.RENDER_KEEP));
    expect(PERISHABLE).not.toContain('tallow');
    expect(RESOURCES.tallow.food?.spoils).toBeFalsy();
    expect(bearSmell(g)).toBe(smell - 1500);
    expect(B.FAT_SHARE.tallow).toBe(1); // still counts as the fat in your day (#40)
  });

  it('rendering needs a pot or pan', () => {
    const g = game('tallow-b', ['axe', 'saw', 'knife', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'cards']);
    fireHere(g);
    g.s.inv.fat = 800;
    expect(find(g, 'render')).toBeUndefined();
  });

  it('pemmican takes 1,000 of jerky and 1,000 of tallow, and gives 2,000 that keeps', () => {
    const g = game('tallow-c');
    g.s.inv.meat_dried = 600; g.s.inv.tallow = 1200;
    expect(find(g, 'pound')!.disabled).toMatch(/jerky/);
    g.s.inv.meat_dried = 1400;
    const m0 = g.s.survivor.morale;
    find(g, 'pound')!.run();
    expect(g.count('pemmican')).toBe(B.PEMMICAN_BATCH);
    expect(g.count('meat_dried')).toBe(400);
    expect(g.count('tallow')).toBe(200);
    expect(g.s.survivor.morale).toBeGreaterThan(m0);
  });
});

describe('#72 the fat lamp', () => {
  const dark = (() => { for (let h = 17; h < 24; h++) if (darkness(5, h) > 0.6) return h; return 22; })();

  it('made from a stone and moss; lit in a shelter after dark with a little tallow', () => {
    const g = game('lamp-a');
    g.s.inv.tallow = 500;
    expect(find(g, 'lamp-make')!.disabled).toMatch(/stone/);
    g.s.inv.stone = 1; g.s.inv.moss = 1;
    find(g, 'lamp-make')!.run();
    expect(g.count('lamp')).toBe(1);
    expect(find(g, 'lamp')).toBeUndefined(); // only in a shelter
    shelterHere(g);
    g.s.minute = at(1, 12);
    expect(find(g, 'lamp')!.disabled).toBe('Save it for the dark');
    g.s.minute = at(5, dark);
    find(g, 'lamp')!.run();
    expect(g.count('tallow')).toBe(500 - B.LAMP_TALLOW);
    expect(C.lampHere(g)).toBe(true);
    expect(find(g, 'lamp')).toBeUndefined(); // already burning
  });

  it('lights the dark, keeps you company and warms a small shelter; it burns out', () => {
    const lit = game('lamp-b'), unlit = game('lamp-b');
    for (const g of [lit, unlit]) { shelterHere(g); g.s.inv.lamp = 1; g.s.inv.tallow = 400; g.s.minute = at(5, dark); }
    find(lit, 'lamp')!.run();
    unlit.advance(2, 1);
    expect(lit.inDark()).toBe(false);
    expect(unlit.inDark()).toBe(true);
    expect(lit.feelsLike().temp - unlit.feelsLike().temp).toBe(B.LAMP_WARMTH);
    expect(lit.feelsLike().parts.join(' ')).toMatch(/lamp/);
    lit.advance(60, 1); unlit.advance(60, 1);
    expect(lit.s.survivor.morale).toBeGreaterThan(unlit.s.survivor.morale);
    expect(lit.s.dayFlags.fireEve ?? 0).toBeGreaterThan(unlit.s.dayFlags.fireEve ?? 0);
    lit.advance(B.LAMP_MIN, 1);
    expect(C.lampLit(lit)).toBe(false);
  });

  it('a lamp adds nothing to a cabin\'s warmth (too big to heat)', () => {
    const g = game('lamp-c');
    shelterHere(g, 'cabin'); g.s.inv.lamp = 1; g.s.inv.tallow = 400; g.s.minute = at(5, dark);
    find(g, 'lamp')!.run();
    expect(C.lampWarmth(g)).toBe(0);
  });
});

describe('#56 food boredom', () => {
  const fishDays = (g: Game, n: number) => { for (let i = 0; i < n; i++) { g.s.dayFlags.fam = { fish: 2800, wild: 200 }; C.dietNewDay(g); } };

  it('three days of almost nothing but fish and you are sick of it', () => {
    const g = game('bored-a');
    fishDays(g, 2);
    expect(g.s.boredOf).toBeNull();
    fishDays(g, 1);
    expect(g.s.boredOf).toBe('fish');
    // A mixed day breaks it.
    g.s.dayFlags.fam = { fish: 1200, meat: 1500 }; C.dietNewDay(g);
    expect(g.s.boredOf).toBeNull();
  });

  it('a meal of it costs a little morale (twice a day at most); something different lifts you once', () => {
    const g = game('bored-b');
    fishDays(g, 3);
    g.s.dayFlags = { day: g.day, used: [], kcalEaten: 0, events: [], reps: {} };
    g.s.inv.fish_cooked = 5000; g.s.inv.berries = 1000; g.s.inv.meat_dried = 1000;
    g.s.survivor.stomach = 0;
    // Count only the boredom part: the hot-meal and variety lifts are tested elsewhere.
    expect(C.mealMood(g, 'fish_cooked', 800)).toBe(B.BORED_MORALE);
    expect(C.mealMood(g, 'fish_cooked', 800)).toBe(B.BORED_MORALE);
    expect(C.mealMood(g, 'fish_cooked', 800)).toBe(0);
    expect(lines(g).filter((t) => /hardly face/.test(t))).toHaveLength(1);
    expect(C.mealMood(g, 'berries', 200)).toBe(0); // a handful doesn't count
    expect(C.mealMood(g, 'meat_dried', 600)).toBe(B.CHANGE_MORALE);
    expect(C.mealMood(g, 'berries', 600)).toBe(0); // once a day
    expect(lines(g).some((t) => /Something different/.test(t))).toBe(true);
  });

  it('eating records the day\'s food by kind', () => {
    const g = game('bored-c');
    g.s.inv.fish_cooked = 900; g.s.survivor.stomach = 0;
    g.eat('fish_cooked');
    expect(g.s.dayFlags.fam?.fish).toBe(800);
    expect(C.family('salted')).toBe('meat');
    expect(C.family('tallow')).toBe('fat');
    expect(C.family('pemmican')).toBe('ration');
    expect(C.family('water')).toBeNull();
  });
});

describe('#33 the moose rut', () => {
  const golden = (day: number) => { for (let h = 4; h < 12; h += 0.25) if (goldenWindow(day, h)) return h; return -1; };
  const woods = (g: Game) => { for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = g.tx + dx, y = g.ty + dy; if (g.inBounds(x, y) && g.tileAt(x, y) === Tile.Forest) return { x, y }; } throw new Error('no forest'); };

  it('a call rolled from bark, only with a bow and only in the rut', () => {
    const g = game('rut-a', HUNT);
    g.s.inv.bark = 2;
    find(g, 'mcall')!.run();
    expect(g.count('mcall')).toBe(1);
    expect(find(game('rut-b'), 'mcall')).toBeUndefined(); // no bow
    const late = game('rut-c', HUNT); late.s.inv.bark = 2; late.s.minute = at(B.RUT_LAST_DAY + 1, 10);
    expect(find(late, 'mcall')).toBeUndefined();
  });

  it('calling is for the timber at dawn or dusk; a bull answers now and then, and some come in angry', () => {
    let bulls = 0, charges = 0, n = 0;
    for (let i = 0; i < 300; i++) {
      const g = game('rut-' + Math.floor(i / 10), HUNT); // ten days on each map: every day has its own luck
      g.s.inv.mcall = 1;
      const w = woods(g); place(g, w.x, w.y);
      const day = 2 + (i % 10), h = golden(day);
      g.s.minute = at(day, h);
      if (g.climate.weather === 'blizzard') continue;
      const a = find(g, 'call')!;
      expect(a.disabled).toBeFalsy();
      a.run(); n++;
      if (g.s.carcass?.kind === 'moose') bulls++;
      if (lines(g).some((t) => /charged/.test(t))) charges++;
      if (i === 0) { g.s.minute = at(day, 13); expect(find(g, 'call')!.disabled).toBe('Bulls answer at dawn and dusk'); }
    }
    // About 3% bulls and 4% charges a call (weather lowers both): rare, but there.
    expect(bulls / n).toBeGreaterThan(0.005);
    expect(bulls / n).toBeLessThan(0.08);
    expect(charges / n).toBeGreaterThan(0.01);
    expect(charges / n).toBeLessThan(0.1);
  });
});

describe('#24 beaver', () => {
  it('one lodge for every drop point, 10 to 26 tiles out, in shallow water by the shore', () => {
    for (const seed of ['lodge-a', 'lodge-b', 'lodge-c', 'lodge-d']) {
      const g = game(seed);
      const all = C.lodges(g.world);
      expect(all).toHaveLength(g.world.drops.length);
      all.forEach((l, i) => {
        const d = g.world.drops[i];
        expect(l.x).toBeGreaterThanOrEqual(0);
        const dist = Math.hypot(l.x - d.x, l.y - d.y);
        expect(dist).toBeGreaterThanOrEqual(10);
        expect(dist).toBeLessThanOrEqual(26);
        expect(g.tileAt(l.x, l.y)).toBe(Tile.Water);
      });
    }
  });

  /** Stand on the shore by the lodge. */
  const byLodge = (g: Game) => {
    const l = C.lodgeOf(g)!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const t = g.tileAt(l.x + dx, l.y + dy);
      if (t !== Tile.Water && t !== Tile.Deep && t !== Tile.Creek && g.canWalk(l.x + dx, l.y + dy)) { place(g, l.x + dx, l.y + dy); return; }
    }
    throw new Error('no shore by the lodge');
  };

  it('snare wire on the run, checked twice a day: a beaver is a big meal and the wire comes back', () => {
    let caught = 0, lost = 0, tries = 0;
    for (let i = 0; i < 60; i++) {
      const g = game('beaver-' + i);
      byLodge(g);
      const wire0 = g.s.gear.snarewire;
      find(g, 'bwire')!.run();
      expect(g.s.gear.snarewire).toBe(wire0 - 1);
      expect(find(g, 'bcheck')!.disabled).toMatch(/Too soon/);
      for (let k = 0; k < 6 && g.s.beaver?.wire; k++) {
        g.s.minute = g.s.beaver.wire.lastCheck + 720;
        find(g, 'bcheck')!.run(); tries++;
      }
      if ((g.s.beaver?.taken ?? 0) > 0) {
        caught++;
        expect(g.s.gear.snarewire).toBe(wire0);
        expect(g.count('meat_raw')).toBe(g.dressed(B.BEAVER_KCAL));
        expect(g.count('fat')).toBe(B.BEAVER_FAT);
      } else if (!g.s.beaver?.wire) lost++;
    }
    expect(caught / tries).toBeGreaterThan(0.06);
    expect(caught / tries).toBeLessThan(0.2);
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(caught);
  });

  it('tapping the lodge: its own actions, once you are beside it', () => {
    const g = game('beaver-tap');
    expect(inReach(g, 'place', PLACE_LODGE)).toBe(false);
    byLodge(g);
    expect(inReach(g, 'place', PLACE_LODGE)).toBe(true);
    expect(mayAct(g, 'place', PLACE_LODGE).map((a) => a.id)).toEqual(['bwire']);
    expect(mayAct(g, 'place', PLACE_KILL)).toEqual([]);
  });

  it('a colony gives three at most', () => {
    const g = game('beaver-max');
    byLodge(g);
    g.s.beaver = { taken: B.BEAVER_MAX, wire: null };
    expect(g.actionsHere().filter((a) => a.id.startsWith('b')).map((a) => a.id)).not.toContain('bwire');
    expect(find(g, 'lodge')).toBeDefined();
  });

  it('far from the lodge there is nothing to do', () => {
    const g = game('beaver-far');
    expect(find(g, 'bwire')).toBeUndefined();
  });
});

describe('#41 ravens to a wolf kill', () => {
  it('on its day the ravens show where it is; the wolves eat at it each night until it is gone', () => {
    const g = game('wolfkill-a');
    const plan = C.wolfKillPlan(g)!;
    expect(plan.day).toBeGreaterThanOrEqual(B.WOLFKILL_FROM);
    expect(plan.day).toBeLessThan(B.WOLFKILL_FROM + 10);
    expect([Tile.Forest, Tile.Meadow, Tile.Bog]).toContain(g.tileAt(plan.x, plan.y));
    C.wolfKillNewDay(g, plan.day - 1);
    expect(g.s.wolfKill ?? null).toBeNull();
    C.wolfKillNewDay(g, plan.day);
    expect(g.s.wolfKill).toMatchObject({ x: plan.x, y: plan.y, kcal: B.WOLFKILL_KCAL });
    expect(lines(g).some((t) => /^Ravens are calling and circling over the timber to the \w+\./.test(t))).toBe(true);
    C.wolfKillNewDay(g, plan.day + 1);
    expect(g.s.wolfKill!.kcal).toBe(Math.floor(B.WOLFKILL_KCAL * (1 - B.WOLFKILL_TAKE)));
    for (let d = plan.day + 2; d < plan.day + 12; d++) C.wolfKillNewDay(g, d);
    expect(g.s.wolfKill).toBeNull();
    C.wolfKillNewDay(g, plan.day); // only once a run
    expect(g.s.wolfKill).toBeNull();
  });

  it('every drop point on a seed gets it on the same day, about as far away', () => {
    const plans = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((slot) => { const g = game('wolfkill-b', KIT10, slot); const p = C.wolfKillPlan(g)!; const d = g.world.drops[slot]; return { day: p.day, dist: Math.hypot(p.x - d.x, p.y - d.y) }; });
    expect(new Set(plans.map((p) => p.day)).size).toBe(1);
    for (const p of plans) { expect(p.dist).toBeGreaterThanOrEqual(12); expect(p.dist).toBeLessThanOrEqual(18.5); }
  });

  it('at the kill you cut what you can carry, unless the wolves are on it', () => {
    let took = 0, scared = 0;
    for (let i = 0; i < 40; i++) {
      const g = game('wolfkill-c' + i);
      g.s.minute = at(30, 12); g.advance(1, 1); // the turn of the day first
      g.s.wolfKill = { x: g.tx, y: g.ty, kcal: B.WOLFKILL_KCAL, day: 30 };
      expect(mayAct(g, 'place', PLACE_KILL).map((a) => a.id)).toEqual(['wolfkill']);
      find(g, 'wolfkill')!.run();
      if (g.count('meat_raw') > 0) { took++; expect(g.count('meat_raw')).toBe(B.WOLFKILL_TRIP); expect(g.s.wolfKill!.kcal).toBe(B.WOLFKILL_KCAL - B.WOLFKILL_TRIP); }
      else scared++;
    }
    expect(took).toBeGreaterThan(scared);
    expect(scared).toBeGreaterThan(0);
  });
});

describe('a careful run that uses all this replays', () => {
  it('trapper: beaver wire, tallow, the wolf kill, a changed diet', () => {
    const r = playExpert('charlie', 2, STRATEGY_KITS.trapper, 40, 'trapper');
    const g = r.game as Game;
    expect(g.s.beaver?.taken ?? 0).toBeGreaterThan(0);
    expect(g.s.survivor.warned.wolfkill).toBe(true);
    expect(verifySave(g.s).ok).toBe(true);
  });
});
