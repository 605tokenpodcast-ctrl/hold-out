import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { mayAct } from '../src/game/tap';
import { indoorJob } from '../src/sim/camp';
import { STRATEGY_KITS } from './bot';
import * as B from '../src/sim/balance';

/**
 * Owner, Dec 16: "The fire inside the A-frame didn't work. It let me build it but I couldn't interact with
 * it and kept needing to build new campfires that showed up outside." A fire built from inside went on
 * the ground where you stood (often beside the shelter, so it was drawn outside), and only that tile and
 * the ones next to it could reach it, while you count as inside anywhere within 2.3 tiles of the shelter.
 * From the rest of the shelter its menu was gone and the Build menu offered another fire.
 */
function camp(type: 'aframe' | 'cabin' | 'debris' = 'aframe') {
  const g = new Game(newGame('hearth-a', 0, STRATEGY_KITS.fisher, 'You'));
  const s = g.s;
  s.inv.stick = 40; s.inv.bark = 10; s.inv.log = 20;
  // A clear patch round the shelter so every spot below is ground you can stand on.
  const hx = g.tx, hy = g.ty;
  const shelter: Structure = { id: s.nextStructId++, type, x: hx, y: hy, progress: 99999, built: true, fuel: 0, lastCheck: s.minute };
  s.structures.push(shelter);
  const at = (dx: number, dy: number) => { s.x = hx + dx + 0.5; s.y = hy + dy + 0.5; };
  const fires = () => s.structures.filter((f) => f.type === 'campfire');
  const build = () => g.buildOptions().find((o) => o.id === 'build-campfire')!;
  const light = () => { for (let i = 0; i < 10 && fires().some((f) => !f.built); i++) g.actionsHere().find((a) => a.id === 'work')?.run(); };
  return { g, s, shelter, at, fires, build, light };
}

describe('a fire that is full', () => {
  it('takes no more wood, instead of burning it up for nothing', () => {
    const c = camp('debris');
    c.at(0, 1); c.build().run(); c.light();
    const f = c.fires()[0], row = (id: string) => c.g.actionsHere().find((a) => a.id === id)!;
    f.fuel = B.FIRE_FULL;
    for (const id of ['fuel-log', 'bank', 'fuel-stick']) {
      const had = [c.g.count('log'), c.g.count('stick')];
      expect(row(id).disabled, id).toMatch(/heaped/);
      row(id).run();
      expect([c.g.count('log'), c.g.count('stick')], id).toEqual(had);
    }
    // As soon as there's room for what a stick adds, it takes wood again.
    f.fuel = B.FIRE_FULL - 35;
    for (const id of ['fuel-log', 'bank', 'fuel-stick']) expect(row(id).disabled, id).toBeUndefined();
  });
});

describe('a fire inside an A-frame or cabin (owner, Dec 16)', () => {
  it('goes on the shelter\'s floor, not on the ground where you stood', () => {
    const c = camp();
    c.at(0, 2); // two tiles in front: still inside it (the badge says so), but not next to it
    expect(c.g.shelterHere()?.id).toBe(c.shelter.id);
    const b = c.build();
    expect(b.label).toMatch(/^Campfire inside your A-frame/);
    expect(b.disabled).toBeUndefined();
    b.run();
    c.light();
    expect(c.fires()).toHaveLength(1);
    const f = c.fires()[0];
    expect([f.x, f.y]).toEqual([c.shelter.x, c.shelter.y]);
    expect(f.built).toBe(true);
    expect(c.g.fireInside(c.shelter)?.id).toBe(f.id);
  });

  it('is in reach from anywhere inside, and the Build menu won\'t put a second one in', () => {
    const c = camp();
    c.at(0, 1); c.build().run(); c.light();
    let tried = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      c.at(dx, dy);
      if (!c.g.canWalk(c.g.tx, c.g.ty) || c.g.shelterHere()?.id !== c.shelter.id || c.g.onIce()) continue;
      tried++;
      const ids = c.g.actionsHere().map((a) => a.id);
      expect(ids, `at ${dx},${dy}`).toEqual(expect.arrayContaining(['fuel-stick', 'putout']));
      expect(c.build().disabled, `at ${dx},${dy}`).toBe('There is a fire in your A-frame already');
      expect(c.g.fireNear(3.2)).not.toBeNull();
    }
    expect(tried).toBeGreaterThan(6);
    // Outside it (not in the shelter any more), the old rule: walk over to it.
    c.at(0, 4);
    expect(c.g.shelterHere()).toBeNull();
    expect(c.g.actionsHere().some((a) => a.id === 'fuel-stick')).toBe(false);
  });

  it('a cabin works the same', () => {
    const c = camp('cabin');
    c.at(-2, 0); c.build().run(); c.light();
    expect([c.fires()[0].x, c.fires()[0].y]).toEqual([c.shelter.x, c.shelter.y]);
    c.at(1, 2);
    expect(c.g.actionsHere().some((a) => a.id === 'bank' || a.id === 'fuel-stick')).toBe(true);
  });

  it('a fire already built beside the shelter (older runs) can be reached from anywhere inside too', () => {
    const c = camp();
    const old: Structure = { id: c.s.nextStructId++, type: 'campfire', x: c.shelter.x, y: c.shelter.y + 1, progress: 15, built: true, fuel: 200, lastCheck: 0 };
    c.s.structures.push(old);
    // Somewhere in the shelter on dry ground out of the fire's old reach (1.6 tiles).
    const spot = [[-1, -1], [1, -1], [-2, 0], [2, 0], [-1, -2], [1, -2], [0, -2], [-2, -1], [2, -1]].find(([dx, dy]) => {
      c.at(dx, dy);
      return c.g.canWalk(c.g.tx, c.g.ty) && !c.g.onIce() && c.g.shelterHere()?.id === c.shelter.id && Math.hypot(c.s.x - old.x - 0.5, c.s.y - old.y - 0.5) > 1.6;
    });
    expect(spot).toBeDefined();
    c.at(spot![0], spot![1]);
    expect(c.g.actionsHere().some((a) => a.id === 'fuel-stick' && a.st === old.id)).toBe(true);
    expect(c.build().disabled).toBe('There is a fire in your A-frame already');
  });

  it('tapping the shelter shows the fire in it too', () => {
    const c = camp();
    c.at(0, 1); c.build().run(); c.light();
    const ids = mayAct(c.g, 'st', c.shelter.id).map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['fuel-stick', 'putout']));
  });

  it('a lean-to or debris hut fire still goes where you stand (in front of it)', () => {
    const g = new Game(newGame('hearth-b', 0, STRATEGY_KITS.fisher, 'You'));
    g.s.inv.stick = 40; g.s.inv.bark = 10;
    g.s.structures.push({ id: g.s.nextStructId++, type: 'debris', x: g.tx, y: g.ty, progress: 9999, built: true, fuel: 0, lastCheck: 0 });
    g.s.y += 1;
    const b = g.buildOptions().find((o) => o.id === 'build-campfire')!;
    expect(b.label).toMatch(/^Campfire by your debris hut/);
    b.run();
    const f = g.s.structures.find((x) => x.type === 'campfire')!;
    expect([f.x, f.y]).toEqual([g.tx, g.ty]);
  });
});

describe('owner, Dec 16: "check all shelters and make sure everything works inside of them"', () => {
  for (const type of ['leanto', 'debris', 'aframe', 'quinzhee', 'cabin'] as const) {
    it(`${type}: from every spot inside, the same fire and shelter actions, and one fire`, () => {
      const g = new Game(newGame('audit-' + type, 0, STRATEGY_KITS.comfort, 'You'));
      const s = g.s;
      s.minute = (type === 'quinzhee' ? 30 : 4) * 1440 + 17 * 60;
      s.lastDay = Math.floor(s.minute / 1440) + 1;
      Object.assign(s.inv, { stick: 40, bark: 10, log: 20, fish_raw: 1000, cordage: 6 });
      const hx = g.tx, hy = g.ty;
      const sh = { id: s.nextStructId++, type, x: hx, y: hy, progress: 99999, built: true, fuel: 0, lastCheck: s.minute, ...(type === 'quinzhee' ? { vented: true } : {}) } as Structure;
      s.structures.push(sh);
      const spots: [number, number][] = [];
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        s.x = hx + dx + 0.5; s.y = hy + dy + 0.5;
        if (g.canWalk(g.tx, g.ty) && !g.onIce() && g.shelterHere()?.id === sh.id) spots.push([dx, dy]);
      }
      expect(spots.length).toBeGreaterThan(5);
      // Build the fire from the spot farthest inside.
      const far = spots.slice().sort((a, b) => Math.hypot(b[0], b[1]) - Math.hypot(a[0], a[1]))[0];
      s.x = hx + far[0] + 0.5; s.y = hy + far[1] + 0.5;
      const b = g.buildOptions().find((o) => o.id === 'build-campfire')!;
      expect(b.disabled).toBeUndefined();
      expect(b.label).toMatch(type === 'quinzhee' ? /^Campfire outside your quinzhee/ : /^Campfire (inside|by) your /);
      b.run();
      for (let i = 0; i < 10 && s.structures.some((f) => f.type === 'campfire' && !f.built); i++) g.actionsHere().find((a) => a.id === 'work')?.run();
      const fire = s.structures.find((f) => f.type === 'campfire')!;
      expect(fire.built).toBe(true);
      expect(g.firesOf(sh)).toEqual([fire]);
      for (const [dx, dy] of spots) {
        s.x = hx + dx + 0.5; s.y = hy + dy + 0.5;
        const ids = g.actionsHere().filter((a) => !a.disabled).map((a) => a.id);
        expect(ids, `${type} at ${dx},${dy}`).toEqual(expect.arrayContaining(['fuel-stick', 'cook', 'putout']));
        if (type === 'leanto' || type === 'debris' || type === 'aframe') expect(ids, `${type} at ${dx},${dy}`).toContain('lash');
        expect(g.fireNear(3.2), `${type} at ${dx},${dy}`).not.toBeNull();
        expect(g.buildOptions().find((o) => o.id === 'build-campfire')!.disabled, `${type} at ${dx},${dy}`).toMatch(/^There is a fire (in|by) your /);
        expect(g.sleepAction().disabled).toBeUndefined();
      }
    });
  }
});

describe('owner, Dec 16: "make sure I can\'t do outside stuff while in the shelter. It let me cut down a tree while I was inside"', () => {
  it('inside, the menus keep the fire, cooking, crafting and evening things, and drop everything out in the world', () => {
    for (const type of ['debris', 'aframe', 'cabin'] as const) {
      const c = camp(type);
      c.s.inv.fish_raw = 800; c.s.inv.cordage = 4;
      c.at(0, 1); c.build().run(); c.light();
      const all = [...c.g.actionsHere(), ...c.g.craftOptions()];
      const inside = all.filter((a) => indoorJob(c.g, a, c.shelter)).map((a) => a.id);
      const outside = all.filter((a) => !indoorJob(c.g, a, c.shelter)).map((a) => a.id);
      expect(inside, type).toEqual(expect.arrayContaining(['fuel-stick', 'cook', 'putout']));
      expect(inside, type).toEqual(expect.arrayContaining(['cordage'])); // crafting is quicker indoors
      for (const id of ['fell', 'deadfall', 'boughs', 'moss', 'fish', 'fill', 'study', 'lash']) expect(inside, `${type}: ${id}`).not.toContain(id);
      expect(outside.length, type).toBeGreaterThan(0);
      // Build: only the fire.
      const builds = c.g.buildOptions().filter((a) => indoorJob(c.g, a, c.shelter)).map((a) => a.id);
      expect(builds).toEqual(['build-campfire']);
    }
  });

  it('the game screen filters its menus, the E hint and Q repeat through it while you\'re in the room', () => {
    const ui = Object.values(import.meta.glob('../src/ui/ui.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
    expect(ui.match(/this\.indoorOnly\(/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
