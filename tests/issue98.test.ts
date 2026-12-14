import { describe, it, expect } from 'vitest';
import { dripping, thawing, roomHeat, warmth } from '../src/game/room-look';
import { dripInsideEvery } from '../src/ui/sound-mix';
import { loadTrail, saveTrail, TRAIL_PREFIX, TRAIL_LIST, TRAIL_RUNS, type Shelf, type TrailPoint } from '../src/game/trail';
import type { Structure } from '../src/sim/state';

/** Issue #98: what you see and what you hear follow one rule; each run keeps its own trail. */
describe('#98 drips inside: one rule for sight and sound', () => {
  it('the drops you see and the drips you hear agree on every damp, weather, warmth and thaw', () => {
    for (const damp of [0, 0.4, 0.5, 0.6, 1]) for (const w of ['clear', 'rain', 'snow', 'blizzard', 'wind', 'overcast'])
      for (const warm of [0, 0.5, 1]) for (const thaw of [false, true]) {
        const seen = dripping(damp, w, warm, thaw);
        const heard = dripInsideEvery(damp, dripping(damp, w, warm, thaw)) !== null;
        expect(heard, `damp ${damp} ${w} warm ${warm} thaw ${thaw}`).toBe(seen);
      }
  });

  it('a damp-0.4 site in the rain: neither drips (the wet patches on the floor still show)', () => {
    expect(dripping(0.4, 'rain', 0)).toBe(false);
    expect(dripInsideEvery(0.4, dripping(0.4, 'rain', 0))).toBeNull();
  });

  it('a thaw drips for both; warm-room snow drips for both', () => {
    expect(thawing(36, 0.5)).toBe(true);
    expect(thawing(36, 0)).toBe(false);
    expect(dripping(0.7, 'clear', 0, thawing(36, 0.5))).toBe(true);
    expect(dripInsideEvery(0.7, dripping(0.7, 'clear', 0, true))).not.toBeNull();
    expect(dripInsideEvery(0.7, dripping(0.7, 'snow', 1))).not.toBeNull();
    expect(dripInsideEvery(0.7, dripping(0.7, 'snow', 0))).toBeNull();
  });

  it('room heat is read the same way for both (a covered fire, or held heat)', () => {
    const sh = { id: 1, type: 'aframe', x: 5, y: 5, built: true, fuel: 0, warmUntil: 600 } as Structure;
    const fire = { id: 2, type: 'campfire', x: 5, y: 5, built: true, fuel: 120 } as Structure;
    const g = { s: { structures: [sh, fire], minute: 500 }, coverFor: (f: Structure) => (f.id === 2 ? sh : null), heatHold: () => [150, 8] as [number, number] };
    expect(warmth(roomHeat(g, sh))).toBe(1);
    fire.fuel = 0;
    expect(warmth(roomHeat(g, sh))).toBeCloseTo(100 / 150);
  });
});

describe('#98 your trail survives switching runs', () => {
  const shelf = (): Shelf & { m: Map<string, string> } => {
    const m = new Map<string, string>();
    return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  };
  const pts = (n: number, at = 0): TrailPoint[] => Array.from({ length: n }, (_, i) => ({ x: i * 4 + at, y: 10, ang: 0.5, minute: i, soft: false }));

  it('run A, then run B, then back to A: A\'s prints are still there', () => {
    const s = shelf();
    saveTrail(s, 'code-a|0', pts(5));
    expect(loadTrail(s, 'code-b|1')).toEqual([]);
    saveTrail(s, 'code-b|1', pts(3, 100));
    expect(loadTrail(s, 'code-a|0')).toHaveLength(5);
    expect(loadTrail(s, 'code-b|1')).toHaveLength(3);
  });

  it(`keeps the last ${TRAIL_RUNS} runs and drops the oldest`, () => {
    const s = shelf();
    for (const r of ['r1', 'r2', 'r3', 'r4']) saveTrail(s, r, pts(2));
    expect(s.m.has(TRAIL_PREFIX + 'r1')).toBe(false);
    expect(loadTrail(s, 'r1')).toEqual([]);
    for (const r of ['r2', 'r3', 'r4']) expect(loadTrail(s, r)).toHaveLength(2);
    expect(JSON.parse(s.m.get(TRAIL_LIST)!)).toEqual(['r2', 'r3', 'r4']);
    // Playing r2 again makes it the newest: r3 goes next.
    saveTrail(s, 'r2', pts(3)); saveTrail(s, 'r5', pts(1));
    expect(loadTrail(s, 'r3')).toEqual([]);
    expect(loadTrail(s, 'r2')).toHaveLength(3);
  });

  it('the old single-key trail moves to its own run and the old key goes', () => {
    const s = shelf();
    s.setItem('holdout.trail', JSON.stringify({ run: 'old|2', pts: [1, 2, 50, 7, 0, 5, 6, 50, 8, 1] }));
    expect(loadTrail(s, 'new|0')).toEqual([]);
    expect(s.m.has('holdout.trail')).toBe(false);
    expect(loadTrail(s, 'old|2')).toHaveLength(2);
  });
});
