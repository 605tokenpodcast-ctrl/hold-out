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

describe('issue #5: survival texture', () => {
  it('reveals the map only around where you have been', () => {
    const g = new Game(newGame('fog', 0, []));
    expect(g.isExplored(g.tx, g.ty)).toBe(true);
    const far = { x: (g.tx + 48) % 96, y: (g.ty + 48) % 96 };
    expect(g.isExplored(far.x, far.y)).toBe(false);
    g.s.x = far.x + 0.5; g.s.y = far.y + 0.5; g.enterTile(far.x, far.y);
    expect(g.isExplored(far.x, far.y)).toBe(true);
  });

  it('blades dull with use and can be sharpened on a stone', () => {
    const g = new Game(newGame('edge', 0, ['axe']));
    g.s.gear.edge = 30;
    const sharpen = () => g.craftOptions().find((a) => a.id === 'sharpen')!;
    expect(sharpen().disabled).toMatch(/stone/);
    g.s.inv.stone = 1;
    sharpen().run();
    expect(g.s.gear.edge).toBe(100);
  });

  it('a burn slows work and first aid helps', () => {
    const g = new Game(newGame('burn', 0, ['axe']));
    const base = g.craftOptions().find((a) => a.id === 'cordage')!.minutes;
    g.s.burnMin = 2 * 1440;
    expect(g.craftOptions().find((a) => a.id === 'cordage')!.minutes).toBeGreaterThan(base);
    expect(g.canTreat()).toBe(true);
    g.treat();
    expect(g.s.burnMin).toBeLessThan(1440);
  });

  it('a shredded tarp ends the lean-to', () => {
    const g = new Game(newGame('tarp', 0, ['tarp']));
    g.s.gear.tarp = 0; g.s.inv.stick = 20;
    expect(g.buildBlocker(RECIPES.find((r) => r.type === 'leanto')!)).toMatch(/shredded/);
  });

  it('a lean-to whose tarp is gone leaves no frame behind to keep other shelters off the spot', () => {
    const camp = (tarp: number) => {
      const g = new Game(newGame('tarp', 0, ['tarp', 'multitool']));
      const at = { x: g.tx, y: g.ty, progress: 45, built: true, lastCheck: 0 };
      g.s.structures.push({ ...at, id: 1, type: 'leanto', fuel: 0 }, { ...at, id: 2, type: 'campfire', x: g.tx + 1, fuel: 300 });
      Object.assign(g.s.inv, { stick: 40, log: 40, bough: 40, moss: 40, cordage: 4 }); g.s.gear.tarp = tarp;
      g.rng.chance = () => true; // the storm and the spark always land
      return g;
    };
    const wrecks: ((g: Game) => void)[] = [(g) => g.storm(1), (g) => g.sparks(g.s.structures[1], g.s.structures[0])];
    for (const hit of wrecks) {
      const torn = camp(100); hit(torn);
      expect(torn.s.structures[0]).toMatchObject({ type: 'leanto', built: false }); // some tarp left: half the work stands
      expect(torn.actionsHere().find((a) => a.id === 'work')!.disabled).toBeUndefined();
      const g = camp(30); hit(g);
      expect(g.s.structures.map((s) => s.type)).toEqual(['campfire']);
      expect(g.s.log.at(-1)!.text).toMatch(/lean-to is finished/);
      expect(g.buildBlocker(RECIPES.find((r) => r.type === 'debris')!)).toBeNull();
    }
    // Nor does a patch begun before the storm bring a shredded tarp back.
    const g = camp(30); g.s.minute = 1440 - 10; g.s.lastDay = 1;
    const newDay = g.newDay.bind(g); g.newDay = (day) => { newDay(day); g.storm(1); };
    g.craftOptions().find((a) => a.id === 'patch')!.run();
    expect(g.s.gear.tarp).toBe(0);
    expect(g.s.inv.cordage).toBe(4);
  });

  it('marks loneliness milestones in the journal', () => {
    const g = new Game(newGame('lonely', 0, ['bag']));
    for (let i = 0; i < 7 * 24 && !g.s.exit; i++) { g.s.survivor.stomach = 2000; g.s.survivor.hydration = 90; g.s.survivor.core = 98.6; g.advance(60, 1); }
    expect(g.s.journal.some((j) => j.text.startsWith('One week alone'))).toBe(true);
  });

  it('old saves without the new fields still load', () => {
    const g = new Game(newGame('old', 0, ['axe', 'tarp']));
    const raw = JSON.parse(JSON.stringify(g.s));
    delete raw.explored; delete raw.stormDays; delete raw.burnMin; delete raw.gear.edge; delete raw.gear.tarp;
    const g2 = new Game(raw);
    expect(g2.s.gear.edge).toBe(100);
    expect(g2.s.gear.tarp).toBe(100);
    expect(g2.actionsHere().length).toBeGreaterThanOrEqual(0);
  });
});
