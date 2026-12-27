// #58 camp robbers: grey jays round camp when fresh food lies about, ravens over a kill in the
// woods, the carcass shrinking as scavengers work on it. Looks only: never changes the sim.
import { describe, it, expect } from 'vitest';
import { jayCount, jayJitter, robbers, carcassStage, killStage, jaySpots, campOf, CAMP_SEEN, JAY_STEPS } from '../src/game/camp-birds';
import { scavengerPrints } from '../src/game/scavengers';
import { perishableKcal, PERISHABLE } from '../src/sim/wildlife';
import { CACHE_REACH } from '../src/sim/balance';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import type { Structure } from '../src/sim/state';
import { sunTimes } from '../src/sim/climate';

const fire = (x: number, y: number, id = 1): Structure => ({ id, type: 'campfire', x, y, progress: 999, built: true, fuel: 100 } as Structure);
const at = (g: Game, day: number, hour: number) => { g.s.minute = (day - 1) * 1440 + Math.round(hour * 60); };
const clearDay = (g: Game) => { for (let d = 2; d < 20; d++) { at(g, d, 12); if (g.climate.weather !== 'blizzard') return d; } return 2; };

describe('#58 camp robbers', () => {
  it('0, 800 and 2000 kcal of fresh fish: no jays, a few, many, whatever the day', () => {
    for (let day = 1; day < 60; day++) {
      const j = jayJitter(12345, day);
      expect(j).toBeGreaterThanOrEqual(0.9);
      expect(j).toBeLessThanOrEqual(1.1);
      expect([0, 800, 2000].map((k) => jayCount(k, j, false, 0, 'clear'))).toEqual([0, 2, 4]);
    }
    // The steps wobble from day to day: no single exact number to learn.
    const ones = new Set(Array.from({ length: 40 }, (_, d) => Math.round(JAY_STEPS[0] * jayJitter(7, d))));
    expect(ones.size).toBeGreaterThan(10);
  });

  it('none with a cache, at night or in a blizzard', () => {
    expect(jayCount(2000, 1, true, 0, 'clear')).toBe(0);
    expect(jayCount(2000, 1, false, 0.9, 'clear')).toBe(0);
    expect(jayCount(2000, 1, false, 0, 'blizzard')).toBe(0);
  });

  it('reads the same smell the bear does, and changes nothing', () => {
    expect(PERISHABLE).toEqual(['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'organ', 'fat']);
    expect(perishableKcal({ fish_raw: 500, meat_cooked: 300, fat: 50, bannock: 900 })).toBe(850);
    const g = new Game(newGame('robbers-58', 0, []));
    const day = clearDay(g);
    g.s.structures.push(fire(Math.floor(g.s.x) + 2, Math.floor(g.s.y)));
    const counts = [0, 800, 2000].map((k) => { g.s.inv.fish_raw = k; return robbers(g).jays; });
    expect(counts).toEqual([0, 2, 4]);
    // Salting it, eating it, or putting it in a cache sends them off.
    g.s.inv.fish_raw = 2000;
    g.s.structures.push({ ...fire(Math.floor(g.s.x) + 4, Math.floor(g.s.y), 2), type: 'cache' } as Structure);
    expect(robbers(g).jays).toBe(0);
    g.s.structures.pop();
    // Night: gone to roost.
    at(g, day, sunTimes(day).set + 2);
    expect(robbers(g).jays).toBe(0);
    at(g, day, 12);
    const before = JSON.stringify(g.s);
    robbers(g); robbers(g);
    expect(JSON.stringify(g.s)).toBe(before);
  });

  it('only round a camp near you; a cache further than its reach does not count', () => {
    const s = [fire(10, 10)];
    expect(campOf(s, 10.5 + CAMP_SEEN - 1, 10.5)).toEqual({ x: 10, y: 10 });
    expect(campOf(s, 10.5 + CAMP_SEEN + 1, 10.5)).toBeNull();
    const g = new Game(newGame('robbers-58b', 0, []));
    clearDay(g);
    const cx = Math.floor(g.s.x), cy = Math.floor(g.s.y);
    g.s.structures.push(fire(cx, cy));
    g.s.structures.push({ ...fire(cx + CACHE_REACH + 2, cy, 2), type: 'cache' } as Structure);
    g.s.inv.fish_raw = 2000;
    expect(robbers(g).jays).toBe(4);
  });

  it('ravens circle a kill left out, by day only', () => {
    const g = new Game(newGame('robbers-58c', 0, []));
    const day = clearDay(g);
    g.s.carcass = { x: 30, y: 40, kcal: 20000, kind: 'deer' };
    expect(robbers(g).ravens).toEqual({ x: 30.5, y: 40.5 });
    at(g, day, sunTimes(day).set + 2);
    expect(robbers(g).ravens).toBeNull();
    g.s.carcass = null;
    at(g, day, 12);
    expect(robbers(g).ravens).toBeNull();
  });

  it('the carcass shrinks in three stages as the scavengers work on it', () => {
    expect([24000, 20000, 15000, 9000, 6000].map((k) => carcassStage(k, 'deer'))).toEqual([0, 0, 1, 1, 2]);
    expect([95000, 50000, 20000].map((k) => carcassStage(k, 'moose'))).toEqual([0, 1, 2]);
    expect([190000, 90000, 40000].map((k) => carcassStage(k, 'moose', true))).toEqual([0, 1, 2]);
    // #295: one still to be dressed lies there whole whatever it weighs, and one you've opened shows it, however much is left.
    expect(killStage({ x: 0, y: 0, kind: 'deer', kcal: 9000, at: 1, whole: true })).toBe(0);
    expect(killStage({ x: 0, y: 0, kind: 'deer', kcal: 24000, at: 1 })).toBe(1); expect(killStage({ x: 0, y: 0, kind: 'deer', kcal: 0, at: 1, hide: true })).toBe(2);
    expect(killStage({ x: 0, y: 0, kind: 'deer', kcal: 24000 })).toBe(0);
    // Night after night (a quarter taken each night) it goes whole, opened, bones.
    let k = 24000; const seen: number[] = [];
    for (let n = 0; n < 5; n++) { seen.push(carcassStage(k, 'deer')); k = Math.floor(k * 0.75); }
    expect(seen).toEqual([0, 0, 1, 1, 2]);
  });

  it('jays sit on open ground near camp (and round the rack), shifting each half hour', () => {
    const ok = (x: number) => x !== 12; // a column of water, say
    const camp = { x: 10, y: 10 };
    const a = jaySpots(camp, 4, 100, 9, ok, { x: 9, y: 11 });
    expect(a).toHaveLength(4);
    for (const p of a) {
      expect(Math.floor(p.x)).not.toBe(12);
      expect(Math.hypot(Math.floor(p.x) - 10, Math.floor(p.y) - 10)).toBeLessThanOrEqual(3.01);
      expect(Math.floor(p.x) === 10 && Math.floor(p.y) === 10).toBe(false);
    }
    expect(Math.hypot(Math.floor(a[0].x) - 9, Math.floor(a[0].y) - 11)).toBeLessThanOrEqual(1.01);
    expect(jaySpots(camp, 4, 100, 9, ok)).toEqual(jaySpots(camp, 4, 100, 9, ok));
    expect(jaySpots(camp, 4, 101, 9, ok)).not.toEqual(jaySpots(camp, 4, 100, 9, ok));
  });

  it("scavengers' prints come in to the kill from three sides, toes pointing in", () => {
    const p = scavengerPrints(20, 20, 77, () => true);
    expect(p).toHaveLength(18);
    const ox = 20.5 * 16, oy = 20.6 * 16;
    for (const q of p) {
      // Toes point up in the texture; rotated, that's (sin r, -cos r): towards the kill.
      const tx = Math.sin(q.rot), ty = -Math.cos(q.rot);
      const dx = ox - q.x, dy = oy - q.y, d = Math.hypot(dx, dy);
      expect((tx * dx + ty * dy) / d).toBeGreaterThan(0.9);
    }
    expect(scavengerPrints(20, 20, 77, () => false)).toEqual([]);
  });
});
