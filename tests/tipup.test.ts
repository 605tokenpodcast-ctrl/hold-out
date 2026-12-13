import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import { MAP_W } from '../src/sim/world';

/** A game in deep winter, standing on the ice beside a fresh hole. */
function onIce(seed = 'tip', day = 30) {
  const g = new Game(newGame(seed, 0, ['axe', 'line', 'pot', 'knife']));
  g.s.minute = START_MINUTE + (day - 1) * 1440 + 4 * 60;
  outer: for (let y = 0; y < 200; y++) for (let x = 0; x < MAP_W; x++) {
    if (g.tileAt(x, y) === 0) { g.s.x = x + 0.5; g.s.y = y + 0.5; break outer; }
  }
  g.s.iceHoles.push(Math.floor(g.s.y) * MAP_W + Math.floor(g.s.x));
  g.s.inv.stick = 20;
  return g;
}
const build = (g: Game) => g.buildOptions().find((a) => a.id === 'build-tipup')!;
const tip = (g: Game) => g.s.structures.find((s) => s.type === 'tipup');

describe('ice-fishing tip-ups (gameplay #5)', () => {
  it('needs an ice hole, a hook and sticks; sets a flag on the hole', () => {
    const g = onIce();
    expect(g.lakeFrozen()).toBe(true);
    const hooks = g.s.gear.hooks;
    const b = build(g);
    expect(b.disabled).toBeUndefined();
    b.run();
    const t = tip(g)!;
    expect(t.built).toBe(true);
    expect(g.s.gear.hooks).toBe(hooks - 1);
    expect(build(g).disabled).toMatch(/already/);
    g.s.iceHoles = [];
    expect(build(g).disabled).toMatch(/ice hole/);
  });

  it('the flag goes up at the bite and pulling it lands a fish (mostly)', () => {
    let caught = 0, bites = 0, tries = 0;
    for (let i = 0; i < 40; i++) {
      const g = onIce('tip' + i);
      build(g).run();
      const t = tip(g)!;
      tries++;
      if (t.biteAt == null) continue;
      bites++;
      expect(g.tipupFlag(t)).toBe(false);
      g.s.minute = t.biteAt + 10;
      expect(g.tipupFlag(t)).toBe(true);
      const fish = g.s.stats.fishCaught;
      g.tipupActions(t).find((a) => a.id === 'tipup')!.run();
      if (g.s.stats.fishCaught > fish) caught++;
    }
    expect(bites / tries).toBeGreaterThan(0.1);
    expect(bites / tries).toBeLessThan(0.6);
    expect(caught / Math.max(1, bites)).toBeGreaterThan(0.6);
  });

  it('taking it down gives the hook back', () => {
    const g = onIce();
    build(g).run();
    const hooks = g.s.gear.hooks;
    g.s.minute += 60;
    g.tipupActions(tip(g)!).find((a) => a.id === 'tipup-pull')!.run();
    expect(tip(g)).toBeUndefined();
    expect(g.s.gear.hooks).toBe(hooks + 1);
  });

  it('at most three', () => {
    const g = onIce();
    const x = Math.floor(g.s.x), y = Math.floor(g.s.y);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0]]) g.s.iceHoles.push((y + dy) * MAP_W + x + dx);
    for (let i = 0; i < 3; i++) build(g).run();
    expect(g.s.structures.filter((s) => s.type === 'tipup').length).toBe(3);
    expect(build(g).disabled).toMatch(/All 3/);
  });
});
