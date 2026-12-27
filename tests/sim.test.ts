import { describe, it, expect } from 'vitest';
import { Game, newGame, START_MINUTE } from '../src/sim/game';
import { generateWorld, Tile } from '../src/sim/world';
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
        const t = w.tiles[(d.y + dy) * w.w + d.x + dx];
        if (t === Tile.Water) water = true;
      }
      expect(water).toBe(true);
    }
    const counts = new Map<number, number>();
    for (const t of w.tiles) counts.set(t, (counts.get(t) ?? 0) + 1);
    expect((counts.get(Tile.Forest) ?? 0) / (w.w * w.h)).toBeGreaterThan(0.2);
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
    expect(g.count('green_spruce')).toBeGreaterThanOrEqual(4);
  });
});

describe('saves and limits', () => {
  it('upgrades a version 1 save instead of dropping it', async () => {
    const { migrateSave, SAVE_VERSION } = await import('../src/sim/game');
    const s = newGame('old', 0, ['matches', 'line']) as unknown as Record<string, unknown>;
    s.version = 1; delete s.gear; delete s.comfortUses;
    const m = migrateSave(s)!;
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.gear.matches).toBe(30);
    expect(m.gear.hooks).toBe(10);
  });
  it('a save with less than none of something is put right', () => {
    const s = newGame('owed', 0, ['axe']);
    Object.assign(s.inv, { tallow: -65, log: 3 });
    const g = new Game(s);
    expect(g.s.inv).toMatchObject({ tallow: 0, log: 3 });
    g.gain('tallow', 100);
    expect(g.count('tallow')).toBe(100);
  });
  it('gives nothing for an action the pace limit cuts short', () => {
    const g = new Game(newGame('pace', 2, ['axe']));
    const tree = g.world.objects.find((o) => o.type === 'spruce')!;
    g.s.x = tree.x + 0.5; g.s.y = tree.y + 1.3;
    g.maxMinute = g.s.minute + 10;
    const fell = g.actionsHere().find((a) => a.id === 'fell')!;
    expect(fell.disabled).toMatch(/time left/);
    fell.run();
    expect(g.count('log')).toBe(0);
  });
  it('shelter counts when you stand beside it', () => {
    const g = new Game(newGame('shelter', 1, ['tarp']));
    g.s.structures.push({ id: 1, type: 'leanto', x: g.tx + 2, y: g.ty, progress: 45, built: true, fuel: 0, lastCheck: 0 });
    g.s.x = g.tx + 0.9;
    expect(g.shelterHere()).not.toBeNull();
  });
});

describe('map fairness', () => {
  it('all 12 drop points have comparable water, wood and food nearby', () => {
    for (const seed of [11, 22, 33, 44, 55]) {
      const w = generateWorld(seed);
      const scores = w.drops.map((d) => {
        let water = 0, trees = 0, food = 0, fuel = 0;
        for (const o of w.objects) {
          const dist = Math.hypot(o.x - d.x, o.y - d.y);
          if (dist > 12) continue;
          if (o.type === 'spruce' || o.type === 'birch') trees++;
          if (o.type === 'deadfall') fuel++;
          if (o.type === 'bush' || o.type === 'cattail' || o.type === 'mushroom') food++;
        }
        for (let y = d.y - 6; y <= d.y + 6; y++) for (let x = d.x - 6; x <= d.x + 6; x++) {
          const t = w.tiles[Math.max(0, Math.min(w.h - 1, y)) * w.w + Math.max(0, Math.min(w.w - 1, x))];
          if (t === Tile.Water || t === Tile.Deep) water++;
        }
        return { water, trees, food, fuel };
      });
      const min: Record<string, number> = { water: 8, trees: 35, fuel: 8, food: 10 };
      for (const k of ['water', 'trees', 'fuel', 'food'] as const) {
        const vals = scores.map((s) => s[k]);
        expect(Math.min(...vals), `seed ${seed} ${k}: ${vals.join(',')}`).toBeGreaterThanOrEqual(min[k]);
      }
    }
  });
});
