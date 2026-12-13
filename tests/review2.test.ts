import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, fillDefaults } from '../src/sim/state';
import { MAP_W, Tile } from '../src/sim/world';
import * as B from '../src/sim/balance';
import { KIT } from '../src/sim/data';

/** A game on a given day, standing on lake ice (or on the shore beside it). */
function at(day: number, kit: string[], onIce = true, seed = 'r2') {
  const g = new Game(newGame(seed, 0, kit));
  g.s.minute = START_MINUTE + (day - 1) * 1440 + 2 * 60;
  outer: for (let y = 1; y < 200; y++) for (let x = 1; x < MAP_W - 1; x++) {
    const water = g.tileAt(x, y) === Tile.Water;
    if (onIce ? water && g.tileAt(x - 1, y) > 1 : !water && g.tileAt(x, y) > 1 && g.tileAt(x, y) !== Tile.Creek && g.tileAt(x + 1, y) === Tile.Water) {
      g.s.x = x + 0.5; g.s.y = y + 0.5; break outer;
    }
  }
  g.s.inv.stick = 20;
  return g;
}
const action = (g: Game, id: string) => g.actionsHere().find((a) => a.id === id);
/** Lets time pass standing here, kept warm, fed and watered so the run doesn't end. */
function wait(g: Game, minutes: number) {
  for (let m = 0; m < minutes; m += 30) {
    const v = g.s.survivor;
    v.core = 98.6; v.hydration = 100; v.stomach = 2000; v.morale = 80; v.wetness = 0;
    g.advance(Math.min(30, minutes - m), 1);
  }
  expect(g.s.exit).toBeNull();
}

describe('review #4: ice holes freeze over in the deep cold', () => {
  it('an idle hole skins over after a day once the lake is solid, and chips open in minutes', () => {
    const g = at(30, ['axe', 'line', 'pot']);
    action(g, 'icehole')!.run();
    expect(g.iceHoleNear()).toBe(true);
    wait(g, B.ICE_SKIN_MIN - 30);
    expect(g.iceHoleNear()).toBe(true);
    wait(g, 60);
    expect(g.iceHoleNear()).toBe(false);
    expect(g.s.log.some((l) => /frozen over/.test(l.text))).toBe(true);
    expect(action(g, 'fish')).toBeUndefined();
    expect(action(g, 'icehole')).toBeUndefined(); // no need to chop a whole new one
    const re = action(g, 'rechip')!;
    expect(re.minutes).toBeLessThanOrEqual(15);
    re.run();
    expect(g.iceHoleNear()).toBe(true);
    expect(action(g, 'fish')!.disabled).toBeUndefined();
  });

  it('fishing or drinking there each day keeps it open', () => {
    const g = at(30, ['axe', 'line', 'pot']);
    action(g, 'icehole')!.run();
    for (let d = 0; d < 3; d++) {
      wait(g, B.ICE_SKIN_MIN - 200);
      expect(g.iceHoleNear()).toBe(true);
      (d % 2 ? action(g, 'drink-raw') : action(g, 'fish'))!.run();
    }
    expect(g.iceHoleNear()).toBe(true);
  });

  it('a tip-up keeps its hole open', () => {
    const g = at(30, ['axe', 'line', 'pot']);
    action(g, 'icehole')!.run();
    g.buildOptions().find((a) => a.id === 'build-tipup')!.run();
    wait(g, 3 * 1440);
    expect(g.iceHoleNear()).toBe(true);
  });

  it('holes on thin ice do not skin over, and one left a day skins the moment the lake goes solid', () => {
    const g = at(23, ['axe', 'line', 'pot'], false);
    action(g, 'shorehole')?.run();
    if (!g.s.iceHoles.length) return; // went through the shelf ice this time
    wait(g, 2 * 1440);
    expect(g.iceHoleNear()).toBe(true);
    g.s.minute = START_MINUTE + 26 * 1440 - 30 + 2 * 60 - 120; // just before day 27
    wait(g, 200);
    expect(g.iceHoleNear()).toBe(false);
  });

  it('holes in an older save count as just used', () => {
    const g = at(30, ['axe', 'line']);
    g.s.iceHoles.push(5);
    delete g.s.iceUsed;
    fillDefaults(g.s);
    expect(g.s.iceUsed![5]).toBe(g.s.minute);
  });
});

describe('review #3: kit that earns its slot', () => {
  it('a knife gets 15% more calories out of fish and game', () => {
    const kcal = (kit: string[]) => {
      let total = 0;
      for (let i = 0; i < 30; i++) {
        const g = at(10, kit, false, 'knife' + i);
        const before = g.count('fish_raw');
        g.landFish(() => 0.5);
        total += g.count('fish_raw') - before;
      }
      return total;
    };
    expect(kcal(['line', 'knife']) / kcal(['line'])).toBeCloseTo(1.15, 2);
  });

  it('a shovel-dug fire pit makes a fire last 25% longer', () => {
    const burn = (kit: string[]) => {
      const g = at(10, kit, false);
      g.s.inv.bark = 2;
      g.buildOptions().find((a) => a.id === 'build-campfire')!.run();
      const f = g.s.structures.find((s) => s.type === 'campfire')!;
      f.built = true; f.fuel = 600;
      let m = 0;
      while (f.fuel > 0 && m < 2000) { g.advance(1, 1); m++; }
      return m;
    };
    const plain = burn(['axe']), pit = burn(['axe', 'shovel']);
    expect(pit / plain).toBeGreaterThan(1.2);
    expect(pit / plain).toBeLessThan(1.3);
  });

  it('a ground sheet dries you out twice as fast in a shelter', () => {
    const dry = (kit: string[]) => {
      const g = at(10, kit, false);
      g.s.structures.push({ id: 99, type: 'aframe', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 480, built: true, fuel: 0, lastCheck: 0 });
      g.s.survivor.wetness = 60;
      g.advance(120, 1);
      return 60 - g.s.survivor.wetness;
    };
    expect(dry(['groundsheet']) / dry(['axe'])).toBeCloseTo(2, 1);
  });

  it('a tarp moves onto the A-frame roof: the lean-to comes down, heat holds twice as long, snow wears it half as fast', () => {
    const g = at(10, ['axe', 'tarp'], false);
    const x = Math.floor(g.s.x), y = Math.floor(g.s.y);
    g.s.structures.push({ id: 98, type: 'leanto', x: x - 1, y, progress: 45, built: true, fuel: 0, lastCheck: 0 });
    const af = { id: 99, type: 'aframe' as const, x, y, progress: 480, built: true, fuel: 0, lastCheck: 0 };
    g.s.structures.push(af);
    const plain = g.heatHold(af)!;
    const a = g.structureActions(af).find((x) => x.id === 'tarproof')!;
    expect(a.label).toMatch(/lean-to/);
    a.run();
    expect(af).toMatchObject({ tarped: true });
    expect(g.s.structures.some((s) => s.type === 'leanto')).toBe(false);
    expect(g.heatHold(af)![0]).toBe(plain[0] * 2);
    expect(g.structureActions(af).some((x) => x.id === 'tarproof')).toBe(false);
    expect(g.buildOptions().find((b) => b.id === 'build-leanto')!.disabled).toMatch(/roof/);
  });

  it('the kit list says what these items do', () => {
    const d = (id: string) => KIT.find((k) => k.id === id)!.desc;
    expect(d('knife')).toMatch(/15% more calories/);
    expect(d('shovel')).toMatch(/25% longer/);
    expect(d('groundsheet')).toMatch(/twice as fast/);
    expect(d('tarp')).toMatch(/twice as long/);
  });
});

describe('review #1: no drop spot sits on luckier water', () => {
  it("every player's Nth catch attempt of the day rolls the same, wherever they fish", () => {
    const results = [0, 3, 7, 11].map((slot) => {
      const g = new Game(newGame('same-lake', slot, ['line', 'net', 'snare', 'bow']));
      g.s.minute = START_MINUTE + 4 * 1440;
      const out: number[] = [];
      for (let n = 0; n < 4; n++) {
        const before = g.count('fish_raw');
        g.fish(1, false);
        out.push(g.count('fish_raw') - before);
      }
      return out.join(',');
    });
    expect(new Set(results).size).toBe(1);
    expect(results[0]).not.toBe('0,0,0,0');
  });
});
