// #83 volumes and a mixer, #81 shelter acoustics, #82 a smelly camp gets visitors at night.
// Audio only: the pure rules behind it; nothing here changes the sim.
import { describe, it, expect } from 'vitest';
import { readPrefs, defaultPrefs, gustDepth, roofGroanEvery, dripInsideEvery, prowlRate, WALLS_HZ } from '../src/ui/sound-mix';
import { campSmell } from '../src/game/camp-birds';
import { bearSmell } from '../src/sim/wildlife';
import { CALL_VOICE } from '../src/ui/voices';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import type { Structure } from '../src/sim/state';
import { CACHE_REACH, MUSIC_BEAR_MIN } from '../src/sim/balance';

describe('#83 sound settings', () => {
  it('old on/off values still load; volumes are kept and clamped; junk falls back', () => {
    expect(readPrefs(null, false)).toEqual(defaultPrefs(false));
    expect(readPrefs('on', false).on).toBe(true);
    expect(readPrefs('off', false).on).toBe(false);
    expect(readPrefs(JSON.stringify({ on: true, master: 0.3, amb: 0.2, fx: 0.9 }), false)).toEqual({ on: true, master: 0.3, amb: 0.2, fx: 0.9 });
    expect(readPrefs(JSON.stringify({ on: false, master: 4, amb: -1 }), false)).toEqual({ on: false, master: 1, amb: 0, fx: 1 });
    expect(readPrefs('{broken', true)).toEqual(defaultPrefs(true));
  });

  it('phones start quieter', () => {
    expect(defaultPrefs(true).master).toBeLessThan(defaultPrefs(false).master);
  });
});

describe('#81 inside a shelter', () => {
  it('the walls cut the world outside to a dull low sound', () => {
    expect(WALLS_HZ).toBeLessThan(1500);
  });

  it('wind buffets the walls in wind and storms, harder on an exposed site; calm days are still', () => {
    expect(gustDepth('clear', 1)).toBe(0);
    expect(gustDepth('wind', 1)).toBeGreaterThan(gustDepth('wind', 0));
    expect(gustDepth('blizzard', 0.5)).toBeGreaterThan(gustDepth('wind', 0.5));
  });

  it('the roof groans from 40% wear, more often as it climbs; after upkeep it stops', () => {
    expect(roofGroanEvery(0)).toBeNull();
    expect(roofGroanEvery(39)).toBeNull();
    const a = roofGroanEvery(45)!, b = roofGroanEvery(85)!;
    expect(b[0]).toBeLessThan(a[0]);
    expect(b[1]).toBeLessThan(a[1]);
  });

  it('drips only when the roof drips (room-look rule, #98), quicker on wetter ground', () => {
    expect(dripInsideEvery(0.8, false)).toBeNull();
    expect(dripInsideEvery(0.2, true)).toBeNull();
    expect(dripInsideEvery(0.9, true)![1]).toBeLessThan(dripInsideEvery(0.55, true)![1]);
  });
});

describe('#82 visitors round a smelly camp', () => {
  it('more food, more often; none while guarded, by day, or once the bears den up', () => {
    expect(prowlRate(200, 5, 1, false)).toBe(0);
    expect(prowlRate(800, 5, 1, false)).toBeGreaterThan(0);
    expect(prowlRate(2000, 5, 1, false)).toBeGreaterThan(prowlRate(800, 5, 1, false));
    expect(prowlRate(2000, 5, 1, true)).toBe(0);
    expect(prowlRate(2000, 5, 0.2, false)).toBe(0);
    expect(prowlRate(2000, 26, 1, false)).toBe(0);
  });

  it('reads the smell the way nightEvents does, and the cache and harmonica guard it; changes nothing', () => {
    const g = new Game(newGame('visitors-82', 0, []));
    g.s.inv.fish_raw = 900; g.s.inv.meat_cooked = 100; g.s.inv.trailmix = 5000;
    expect(campSmell(g)).toEqual({ smell: 1000, guarded: false });
    g.s.carcass = { x: Math.floor(g.s.x) + 5, y: Math.floor(g.s.y), kcal: 10000, kind: 'deer' };
    expect(campSmell(g).smell).toBe(6000);
    g.s.guts = { x: Math.floor(g.s.x) + 2, y: Math.floor(g.s.y), day: g.day }; expect(campSmell(g).smell).toBe(bearSmell(g)); expect(bearSmell(g)).toBeGreaterThan(6000); g.s.guts = null;
    g.s.carcass.x += 20;
    expect(campSmell(g).smell).toBe(1000);
    g.s.structures.push({ id: 7, type: 'cache', x: Math.floor(g.s.x) + CACHE_REACH - 2, y: Math.floor(g.s.y), progress: 999, built: true } as Structure);
    expect(campSmell(g).guarded).toBe(true);
    g.s.structures.pop();
    g.s.musicAt = g.s.minute - MUSIC_BEAR_MIN + 10;
    expect(campSmell(g).guarded).toBe(true);
    g.s.musicAt = g.s.minute - MUSIC_BEAR_MIN - 10;
    expect(campSmell(g).guarded).toBe(false);
    const before = JSON.stringify(g.s);
    campSmell(g);
    expect(JSON.stringify(g.s)).toBe(before);
  });

  it('huffs, snaps, brush and yips all have voices', () => {
    for (const k of ['huff', 'snap', 'brush', 'yip', 'wolfyip'] as const) expect(typeof CALL_VOICE[k]).toBe('function');
  });
});
