// #69 a camp that grows with your stores: woodpile by logs, the rack by what's smoked, a hide after a
// deer or moose, fish bones by the fire. Looks only: camp-stores.ts is Phaser-free.
import { describe, it, expect } from 'vitest';
import { CACHE_BUNDLES, CACHE_STEPS, cacheStep, keptFood, woodStep, stickStep, boneStep, rackLoad, rackKey, lastBigGame, storeSpots, RACK_SLOTS, RACK_STRIP } from '../src/game/camp-stores';
import type { Structure } from '../src/sim/state';

const st = (id: number, type: string, x: number, y: number, built = true) => ({ id, type, x, y, built, progress: 0, fuel: 0, lastCheck: 0 }) as unknown as Structure;

describe('#69 woodpile', () => {
  it('grows and shrinks in four steps with your logs', () => {
    const steps = [0, 1, 2, 3, 4, 6, 9, 10, 20].map(woodStep);
    expect(steps).toEqual([0, 1, 1, 1, 2, 2, 2, 3, 3]);
    // Burning logs brings it back down.
    expect(woodStep(10)).toBeGreaterThan(woodStep(5));
    expect(woodStep(5)).toBeGreaterThan(woodStep(0));
    expect([0, 1, 5, 6, 30].map(stickStep)).toEqual([0, 1, 1, 2, 2]);
    expect([0, 1, 4, 8, 12].map(boneStep)).toEqual([0, 1, 2, 3, 3]);
  });
});

describe('#206 raised cache', () => {
  it('counts every kind of food and nothing else, and shows more the more there is', () => {
    expect(keptFood({ log: 40, water: 6, bone: 9, firstaid: 3 })).toBe(0);
    expect(keptFood({ fish_raw: 100, meat_dried: 200, berries: 30, flour: 400, tallow: 5, log: 8 })).toBe(735);
    expect([0, 1, 1499, 1500, 4000, 9000, 18000, 1e6].map(cacheStep)).toEqual([0, 1, 1, 2, 3, 4, 5, 5]);
    expect(CACHE_BUNDLES).toHaveLength(CACHE_STEPS.length + 1);
    CACHE_BUNDLES.forEach((n, i) => i && expect(n).toBeGreaterThan(CACHE_BUNDLES[i - 1]));
  });
});

describe('#69 smoking rack', () => {
  it('bare with nothing smoked; a strip per batch-worth of smoked fish then meat, up to its six', () => {
    expect(rackKey(rackLoad(0, 0, null))).toBe('rack_bare');
    expect(rackLoad(RACK_STRIP, 0, null)).toEqual({ fish: 1, meat: 0 });
    expect(rackLoad(RACK_STRIP * 2 + 1, RACK_STRIP, null)).toEqual({ fish: 3, meat: 1 });
    expect(rackLoad(1e6, 1e6, null)).toEqual({ fish: RACK_SLOTS, meat: 0 });
    expect(rackLoad(0, 1e6, null)).toEqual({ fish: 0, meat: RACK_SLOTS });
    expect(rackKey({ fish: 2, meat: 3 })).toBe('rack_23');
  });

  it('a batch smoking right now shows on it', () => {
    const l = rackLoad(0, 0, { fish: 900, meat: 0 });
    expect(l.fish).toBeGreaterThanOrEqual(3);
    expect(rackLoad(0, 0, { fish: 0, meat: 8000 }).meat).toBeGreaterThanOrEqual(3);
    const full = rackLoad(1e6, 0, { fish: 0, meat: 5000 });
    expect(full.fish + full.meat).toBeLessThanOrEqual(RACK_SLOTS);
  });
});

describe('#69 a hide after a big kill', () => {
  it('reads the last deer or moose from the log, nothing for grouse or hares', () => {
    const log = (t: string[]) => t.map((text, i) => ({ minute: i, text }));
    expect(lastBigGame(log(['Got a spruce grouse (380 cal).', 'The snare caught a snowshoe hare! (900 cal)']))).toBeNull();
    expect(lastBigGame(log(['You took down a deer! You pack out 9,000 calories of meat.', 'Got a ruffed grouse (400 cal).']))).toBe('deer');
    expect(lastBigGame(log(['You took down a deer! ...', 'You took down a moose! ...']))).toBe('moose');
    expect(lastBigGame(log(['You took down a deer! ...', 'A bull answered, grunting, and came crashing through the willows straight to you. One arrow.']))).toBe('moose'); // called in with the horn
  });
});

describe('#69 where the stores go', () => {
  const open = () => true;
  it('beside your nearest shelter, on free tiles, not on another structure', () => {
    const s = [st(1, 'campfire', 10, 10), st(2, 'aframe', 12, 10), st(3, 'rack', 13, 10)];
    const p = storeSpots(s, 12, 12, 16, open);
    expect(p.home).toEqual({ x: 12, y: 10 });
    expect(p.wood).toEqual({ x: 11, y: 10 }); // right is the rack, so left
    expect(p.hide).toEqual({ x: 13, y: 11 });
  });

  it('by the fire when there is no shelter; nothing when your camp is far off; skips blocked tiles', () => {
    expect(storeSpots([st(1, 'campfire', 5, 5)], 6, 6, 16, open).home).toEqual({ x: 5, y: 5 });
    expect(storeSpots([st(1, 'campfire', 5, 5)], 40, 40, 16, open).home).toBeNull();
    expect(storeSpots([st(1, 'cabin', 5, 5, false)], 6, 6, 16, open).home).toBeNull(); // not built yet
    const p = storeSpots([st(1, 'cabin', 5, 5)], 6, 6, 16, (x) => x !== 6);
    expect(p.wood).toEqual({ x: 4, y: 5 });
  });
});
