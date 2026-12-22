// #56 shelters show wear, snow, a tarp and lashing from outside, and go up in stages.
// #57 snares and nets show what state they're in. Looks only: nothing here changes the sim.
import { describe, it, expect } from 'vitest';
import type { Structure } from '../src/sim/state';
import { recipe, type StructureType } from '../src/sim/data';
import {
  shelterLook, shelterKey, buildStage, trapKey, structKey, STAGE_KEY, LOOK_KEY, WEATHERED, STAGED,
} from '../src/game/struct-look';
import sprites from '../src/game/art/sprites.ts?raw';

const st = (type: StructureType, extra: Partial<Structure> = {}): Structure => ({
  id: 1, type, x: 10, y: 10, progress: recipe(type).minutes, built: true, fuel: 0, lastCheck: 0, ...extra,
});
const SNOWY = 0.8, BARE = 0;

describe('#56 shelter wear you can see', () => {
  it('snow on the roof builds with the wear the sim piles on, and only once the ground is snowy', () => {
    expect([0, 10, 30, 70].map((wear) => shelterLook(st('aframe', { wear }), SNOWY).snow)).toEqual([1, 1, 2, 3]);
    expect([0, 30, 70].map((wear) => shelterLook(st('aframe', { wear }), BARE).snow)).toEqual([0, 0, 0]);
  });

  it('gaps show once a shelter is worn past half, and go after upkeep', () => {
    expect(shelterLook(st('cabin', { wear: 49 }), SNOWY).gaps).toBe(false);
    expect(shelterLook(st('cabin', { wear: 50 }), SNOWY).gaps).toBe(true);
    expect(shelterLook(st('cabin', { wear: 0 }), SNOWY).gaps).toBe(false);
  });

  it('a tarp and lashing each show', () => {
    expect(shelterLook(st('debris', { tarped: true }), BARE)).toMatchObject({ tarp: true, lashed: false });
    expect(shelterLook(st('debris', { lashed: true }), BARE)).toMatchObject({ tarp: false, lashed: true });
  });

  it('an A-frame used to have 2 pictures (plain, snowy); now its states each look different', () => {
    const keys = new Set<string>();
    for (const wear of [0, 30, 55, 80]) for (const cover of [BARE, SNOWY]) for (const tarped of [false, true]) for (const lashed of [false, true]) {
      keys.add(structKey(st('aframe', { wear, tarped, lashed }), cover, false)!);
    }
    // snow 0 (bare, any wear: gaps or not) and snow 1-3 (snowy), each with/without tarp and lashing.
    expect(keys.size).toBe(6 * 4);
    for (const k of keys) expect(k).toMatch(LOOK_KEY);
  });

  it('every weathered look has a texture pattern for it', () => {
    for (const type of WEATHERED) for (const snow of [0, 1, 2, 3] as const) {
      expect(shelterKey(type, { snow, gaps: true, tarp: true, lashed: true })).toMatch(LOOK_KEY);
    }
  });
});

describe('#56 shelters going up in stages', () => {
  it('poles, half-walled, nearly roofed by the share of the work done', () => {
    const m = recipe('cabin').minutes;
    const stages = [0, 0.2, 0.4, 0.6, 0.7, 0.99].map((f) => buildStage(st('cabin', { built: false, progress: Math.floor(m * f) })));
    expect(stages).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('a storm-wrecked shelter (half its work kept, three quarters if neglected) shows as half-built, not bare poles', () => {
    for (const type of STAGED) {
      const m = recipe(type).minutes;
      expect(buildStage(st(type, { built: false, progress: Math.floor(m * 0.5) }))).toBe(1);
      expect(buildStage(st(type, { built: false, progress: Math.floor(m * 0.75) }))).toBe(2);
    }
  });

  it('unbuilt shelters get a stage texture; other unbuilt things keep the plain frame', () => {
    for (const type of STAGED) expect(structKey(st(type, { built: false, progress: 0 }), SNOWY, false)).toMatch(STAGE_KEY);
    expect(structKey(st('rack', { built: false, progress: 0 }), SNOWY, false)).toBe('frame');
    // A finished lean-to keeps its own picture.
    expect(structKey(st('leanto'), SNOWY, false)).toBeNull();
  });
});

describe('#57 traps you can read', () => {
  it('a snare shows set, baited or lost', () => {
    expect(trapKey(st('snare'), false)).toBe('snare');
    expect(trapKey(st('snare', { baited: true }), false)).toBe('snare_bait');
    expect(trapKey(st('snare', { baited: true, result: 'lost' }), false)).toBe('snare_lost');
    // The catch is rolled when you check, so a waiting snare never gives it away.
    expect(trapKey(st('snare', { result: 'caught' }), false)).toBe('snare');
  });

  it('a net shows weed as it fouls, and ice once it is frozen in', () => {
    expect([0, 1, 2, 3, 5].map((foul) => trapKey(st('gillnet', { foul }), false))).toEqual(['gillnet', 'gillnet_foul1', 'gillnet_foul1', 'gillnet_foul2', 'gillnet_foul2']);
    expect(trapKey(st('gillnet', { foul: 3 }), true)).toBe('gillnet_ice');
  });

  it('every trap key is a texture made up front', () => {
    const states: Partial<Structure>[] = [{}, { baited: true }, { result: 'lost' }, { foul: 1 }, { foul: 4 }];
    for (const type of ['snare', 'gillnet'] as const) for (const x of states) for (const frozen of [false, true]) {
      expect(sprites).toContain(`make(scene, '${trapKey(st(type, x), frozen)}'`);
    }
  });
});

describe('looks only', () => {
  it('reading a look never changes the structure', () => {
    for (const type of ['aframe', 'cabin', 'snare', 'gillnet', 'debris'] as const) {
      const s = Object.freeze(st(type, { wear: 60, tarped: true, lashed: true, baited: true, foul: 2 }));
      expect(() => structKey(s, SNOWY, true)).not.toThrow();
      const w = Object.freeze(st(type, { built: false, progress: 3 }));
      expect(() => structKey(w, SNOWY, false)).not.toThrow();
    }
  });
});
