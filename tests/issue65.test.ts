// #65 noise you can see: a felling or the harmonica flushes the small birds, the woods stay still
// while the noise lasts, and they come back after it (sooner after the saw than the axe).
// Looks only: songbirds.ts is Phaser-free and never touches the sim's random numbers.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { dayClimate, darkness, dayOf, hourOf } from '../src/sim/climate';
import * as B from '../src/sim/balance';
import { perchedWant, newNoise, flushCount, perchTrees, fleeAngle, BIRD_CAP, PERCH_REACH } from '../src/game/songbirds';

const FILL = ['line', 'net', 'tarp', 'trailmix', 'groundsheet', 'matches', 'pad', 'shovel', 'snare', 'journal'];
const kit = (...ids: string[]) => [...ids, ...FILL.filter((f) => !ids.includes(f))].slice(0, 10);
/** Standing next to a spruce at 10 AM on a calm, clear-enough day. */
const setup = (tool: string) => {
  const g = new Game(newGame('i65', 0, kit(tool)));
  for (let d = 2; d < 30; d++) if (!B.STORMY.includes(dayClimate(g.s.seed, d).weather) && dayClimate(g.s.seed, d).weather !== 'rain') { g.s.minute = (d - 1) * 1440 + 10 * 60; break; }
  const o = g.world.objects.find((w) => w.type === 'spruce' && g.amountOf(w) > 0 && g.canWalk(w.x, w.y + 1))!;
  g.s.x = o.x + 0.5; g.s.y = o.y + 1.5;
  return g;
};
/** What the bird layer would want to see at this minute. */
const want = (g: Game, minute: number) => {
  const d = dayOf(minute);
  return perchedWant(d, darkness(d, hourOf(minute)), dayClimate(g.s.seed, d).weather, minute < (g.s.noiseUntil ?? 0));
};

describe('#65 birds and noise', () => {
  it('a felling flushes them, and they come back about 180 minutes after the axe, 60 after the saw', () => {
    for (const tool of ['axe', 'saw'] as const) {
      const g = setup(tool);
      const before = g.s.noiseUntil ?? 0;
      expect(want(g, g.s.minute)).toBeGreaterThan(0); // birds about before
      const fell = g.actionsHere().find((a) => a.id === 'fell')!;
      fell.run();
      expect(newNoise(before, g.s.noiseUntil!, g.s.minute)).toBe(true); // the flush
      const at = g.s.minute;
      expect(want(g, at + 1)).toBe(0);
      expect(want(g, at + B.FELL_NOISE[tool] - 5)).toBe(0); // still quiet just before
      expect(want(g, at + B.FELL_NOISE[tool] + 1)).toBeGreaterThan(0); // back after
    }
    expect(B.FELL_NOISE.saw).toBeLessThan(B.FELL_NOISE.axe);
  });

  it('only a new noise flushes: not a noise already going, nor one long over', () => {
    expect(newNoise(0, 600, 500)).toBe(true);
    expect(newNoise(600, 600, 550)).toBe(false); // same noise, seen already
    expect(newNoise(600, 700, 650)).toBe(true); // a second tree down while still noisy
    expect(newNoise(0, 600, 700)).toBe(false); // a save loaded long after: nothing to flush
  });

  it('no birds sitting about at night, in rain or a blizzard; fewest in deep winter', () => {
    expect(perchedWant(5, 0.9, 'clear', false)).toBe(0);
    expect(perchedWant(5, 0, 'rain', false)).toBe(0);
    expect(perchedWant(50, 0, 'blizzard', false)).toBe(0);
    expect(perchedWant(20, 0, 'clear', false)).toBeGreaterThan(perchedWant(50, 0, 'clear', false));
    expect(perchedWant(50, 0, 'clear', false)).toBeGreaterThan(0);
    for (let d = 1; d <= 80; d++) expect(perchedWant(d, 0, 'clear', false)).toBeLessThanOrEqual(3);
  });

  it('a flush is a burst of 3 to 8, within the sprite cap', () => {
    for (const day of [3, 30, 60]) for (const dark of [0, 0.8]) for (let u = 0; u < 1; u += 0.1) {
      const n = flushCount(day, dark, u);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(8);
      expect(n + 3).toBeLessThanOrEqual(BIRD_CAP); // plus the perched ones, which flush too
    }
    expect(flushCount(3, 0, 0.99)).toBe(8);
  });

  it('perches are nearby trees, steady within a half-hour, and flushed birds fly away from you', () => {
    const trees = [] as { x: number; y: number }[];
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) if ((x * 7 + y * 3) % 5 === 0) trees.push({ x, y });
    const a = perchTrees(trees, 10, 10, 3, 42, 7), b = perchTrees(trees, 10, 10, 3, 42, 7);
    expect(a).toEqual(b);
    expect(a.length).toBe(3);
    for (const t of a) expect(Math.hypot(t.x - 10, t.y - 10)).toBeLessThanOrEqual(PERCH_REACH);
    // A bird east of you flies east (give or take the spread).
    for (let u = 0; u < 1; u += 0.1) expect(Math.cos(fleeAngle(100, 0, 0, 0, u))).toBeGreaterThan(0.85);
  });
});
