import { describe, it, expect } from 'vitest';
import { Game, newGame, START_MINUTE } from '../src/sim/game';
import { generateWorld, Tile, idx, MAP_W, MAP_H } from '../src/sim/world';
import { dayClimate } from '../src/sim/climate';

describe('world', () => {
  it('is the same for the same seed', () => {
    const a = generateWorld(42), b = generateWorld(42);
    expect(Array.from(a.tiles)).toEqual(Array.from(b.tiles));
    expect(a.objects.length).toBe(b.objects.length);
    expect(a.drops).toEqual(b.drops);
  });
  it('has 12 spread-out drop points next to water', () => {
    const w = generateWorld(7);
    expect(w.drops.length).toBe(12);
    for (const d of w.drops) {
      let water = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const t = w.tiles[idx(d.x + dx, d.y + dy)];
        if (t === Tile.Water) water = true;
      }
      expect(water).toBe(true);
    }
    const counts = new Map<number, number>();
    for (const t of w.tiles) counts.set(t, (counts.get(t) ?? 0) + 1);
    expect((counts.get(Tile.Forest) ?? 0) / (MAP_W * MAP_H)).toBeGreaterThan(0.2);
  });
});

describe('climate', () => {
  it('gets colder over the challenge', () => {
    let early = 0, late = 0;
    for (let d = 1; d <= 5; d++) early += dayClimate(1, d).high;
    for (let d = 36; d <= 40; d++) late += dayClimate(1, d).high;
    expect(late).toBeLessThan(early - 150);
  });
});

describe('survivor', () => {
  it('starts on day 1 at 8 AM and saves cleanly', () => {
    const g = new Game(newGame('test', 0, ['axe', 'pot', 'line']));
    expect(g.day).toBe(1);
    expect(g.s.minute).toBe(START_MINUTE);
    const copy = new Game(JSON.parse(JSON.stringify(g.s)));
    expect(copy.s.x).toBe(g.s.x);
  });

  it('someone who does nothing gets pulled within the challenge', () => {
    const g = new Game(newGame('idle', 3, []));
    for (let i = 0; i < 60 * 24 * 40 && !g.s.exit; i += 60) g.advance(60, 1.1);
    expect(g.s.exit).not.toBeNull();
    expect(g.day).toBeLessThan(25);
  });

  it('a fire keeps you warm on a cold night', () => {
    const g = new Game(newGame('fire', 1, ['axe']));
    g.s.minute = 25 * 1440 + 22 * 60; g.s.lastDay = 26;
    const cold = g.feelsLike().temp;
    g.s.structures.push({ id: 1, type: 'campfire', x: g.tx, y: g.ty, progress: 15, built: true, fuel: 300, lastCheck: 0 });
    expect(g.feelsLike().temp).toBeGreaterThan(cold + 30);
  });

  it('chopping a tree gives logs', () => {
    const g = new Game(newGame('chop', 2, ['axe']));
    const tree = g.world.objects.find((o) => o.type === 'spruce')!;
    g.s.x = tree.x + 0.5; g.s.y = tree.y + 1.3;
    const fell = g.actionsHere().find((a) => a.id === 'fell')!;
    expect(fell.disabled).toBeUndefined();
    fell.run();
    expect(g.count('log')).toBeGreaterThanOrEqual(4);
  });
});
