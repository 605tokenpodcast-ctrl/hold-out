import { describe, it, expect } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { RECIPES } from '../src/sim/data';

/* Regression tests for GitHub issues #3 and #4. */
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function camp(g: Game) {
  g.s.structures.push({ id: 90, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 900, lastCheck: 0 });
  g.s.structures.push({ id: 91, type: 'leanto', x: g.tx + 1, y: g.ty, progress: 999, built: true, fuel: 0, lastCheck: 0 });
}

describe('issue #3: frostbite', () => {
  it('heals with warmth and first aid', () => {
    const g = new Game(newGame('frost', 2, ['axe', 'bag']));
    camp(g);
    g.s.frostbite = 3 * 1440;
    g.s.survivor.stomach = 3000;
    g.treat();
    expect(g.s.frostbite).toBeLessThan(3 * 1440);
    expect(g.s.inv.firstaid).toBe(2);
    for (let i = 0; i < 6 && g.s.frostbite; i++) { (g.s.structures[0]).fuel = 900; g.s.survivor.stomach = 3000; g.s.survivor.hydration = 90; g.advance(12 * 60, 1); }
    expect(g.s.exit).toBeNull();
    expect(g.s.frostbite).toBeFalsy();
  });
});

describe('issue #4: sim edge cases', () => {
  it('eating does nothing when the pace limit stops time', () => {
    const g = new Game(newGame('pace', 0, ['pemmican']));
    g.maxMinute = g.s.minute + 4;
    const before = g.s.survivor.stomach, food = g.s.inv.pemmican;
    g.eat('pemmican');
    expect(g.s.inv.pemmican).toBe(food);
    expect(g.s.survivor.stomach).toBeLessThanOrEqual(before);
  });

  it('a storm that takes the gill net still hits the shelters', () => {
    let checked = 0;
    for (let seed = 0; seed < 40 && checked < 3; seed++) {
      const g = new Game(newGame('storm' + seed, 0, ['net', 'tarp']));
      g.s.structures = [
        { id: 1, type: 'gillnet', x: 0, y: 0, progress: 60, built: true, fuel: 0, lastCheck: 0 },
        { id: 2, type: 'leanto', x: 5, y: 5, progress: 999, built: true, fuel: 0, lastCheck: 0 },
      ];
      (g as Any).storm(1);
      if (g.s.structures.some((s) => s.type === 'gillnet')) continue;
      checked++;
      expect(g.s.structures.find((s) => s.type === 'leanto')!.built).toBe(false);
      expect(g.s.gear.nets).toBe(0);
      expect(g.buildBlocker(RECIPES.find((r) => r.type === 'gillnet')!)).toMatch(/cordage/);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('building a campfire uses a match', () => {
    const g = new Game(newGame('match', 0, ['matches']));
    g.s.inv.stick = 10; g.s.inv.bark = 2;
    g.buildOptions().find((a) => a.id === 'build-campfire')!.run();
    expect(g.s.gear.matches).toBe(29);
  });

  it('paracord runs out', () => {
    const g = new Game(newGame('cord', 0, ['paracord']));
    for (let d = 0; d < 20; d++) {
      g.s.dayFlags.used = [];
      const a = g.craftOptions().find((x) => x.id === 'paracord')!;
      if (!a.disabled) a.run();
    }
    expect(g.count('cordage')).toBeLessThanOrEqual(24);
    expect(g.craftOptions().find((x) => x.id === 'paracord')!.disabled).toBeTruthy();
  });

  it('the dark-place warning is logged once', () => {
    const g = new Game(newGame('despair', 0, []));
    const n = () => g.s.log.filter((e) => e.text.includes('dark place')).length;
    g.s.despairMin = 360; (g as Any).checkExits();
    g.s.despairMin = 359; (g as Any).checkExits();
    g.s.despairMin = 360; (g as Any).checkExits();
    expect(n()).toBe(1);
  });
});
