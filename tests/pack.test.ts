import { describe, it, expect, beforeEach } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import type { Input } from '../src/sim/state';
import { unpackInputs, LogPacker } from '../src/sim/pack';
import { walkFrame, GAME_MIN_PER_SEC } from '../src/sim/move';
import { judge, setupOf } from '../src/sim/replay';
import { playBot, STRATEGY_KITS } from './bot';

/** A whole log packed in one go. */
const packInputs = (l: Input[]) => new LogPacker().pack(l);
/** What a plain JSON save would have given back. */
const viaJson = (l: Input[]) => JSON.parse(JSON.stringify(l)) as Input[];

/** Walks around like a person: holds a direction for a few seconds, stops, does a chore, turns. */
function wander(g: Game, secs: number) {
  let last = -1, acc = 0, a = 0.3;
  const dt = 1 / 60;
  for (let f = 0; f < secs * 60 && !g.s.exit; f++) {
    if (f % 200 === 0) a += 1.7;
    const still = f % 600 > 480;
    if (!still) last = walkFrame(g, Math.cos(a), Math.sin(a), 1, dt, last);
    if (still && f % 600 === 500) { const act = g.actionsHere().find((x) => !x.disabled && x.minutes <= 30); act?.run(); g.drink(); }
    acc += dt * GAME_MIN_PER_SEC;
    if (acc >= 1) { const n = Math.floor(acc); acc -= n; g.realTick(n, !still); }
  }
}

describe('review #6: packed input logs on the device', () => {
  it('give back exactly the log a plain save would, for bot runs', () => {
    for (const st of ['fisher', 'trapper', 'hunter'] as const) {
      const l = playBot('pack-' + st, 2, STRATEGY_KITS[st], 60, st).game.s.inputs!;
      expect(unpackInputs(packInputs(l))).toEqual(viaJson(l));
    }
  });

  it('shrink a real walking log at least 5 times, and it still replays ok', () => {
    const g = new Game(newGame('pack-walk', 4, STRATEGY_KITS.fisher));
    wander(g, 900);
    const l = g.s.inputs!;
    const steps = l.filter((i) => i[0] === 'e').length;
    expect(steps).toBeGreaterThan(300);
    const packed = packInputs(l);
    expect(JSON.stringify(l).length / packed.length).toBeGreaterThan(5);
    const back = unpackInputs(packed);
    expect(back).toEqual(viaJson(l));
    // Nearly everything takes a short form.
    expect(packed.split('\n').filter((x) => x[0] === '[').length).toBeLessThan(40);
    const claim = { status: g.s.exit?.kind ?? 'in', survivedMin: g.survivedMinutes(), weightLost: Math.round((g.s.survivor.startWeight - g.s.survivor.weight) * 10) / 10 };
    expect(judge(setupOf(g.s), back, claim).verdict).toBe('ok');
  });

  it('keep odd entries exact', () => {
    const odd: Input[] = [
      ['v', 2],
      ['t', 3, 0, 7, 9],                       // a tick before any step
      ['a', 'boughs', 'Cut "spruce"\nboughs', 7.5, 9.25],
      ['e', 8, 9, 8.00390625, 9.99609375],     // edges of the tile
      ['e', 8, 9, 8.5, 9.5],                   // same tile
      ['e', 12, 9, 12.5, 9.5],                 // a jump, not a neighbour
      ['t', 2.5, 1, 12, 9],                    // fractional minutes
      ['t', 4, 1, 3, 3],                       // a tick somewhere else
      ['a', 'boughs', 'Cut "spruce"\nboughs', 3.5, 3.5],
      ['a', 'boughs', 'Cut "spruce"\nboughs', 4.5, 3.5], // off the tile
      ['a', 'boughs', 'Cut "spruce"\nboughs', 3.3, 3.5], // not a 256th
      ['s', null, 3.5, 3.5], ['s', 120, 3.5, 3.5], ['s', null, 3.75, 3.125],
      ['f', 'trail mix ünïcode ✓', 3.5, 3.5], ['f', 'trail mix ünïcode ✓', 3.5, 3.5],
      ['d', 3.5, 3.5], ['d', 3.0, 3.99609375], ['m', 3.5, 3.5],
      ['b', 'campfire', 3.5, 3.5], ['b', 'campfire', 3.5, 3.5],
      ['e', 2, 2, 2.5, 2.5], ['t', 1e6, 0, 2, 2],
      ['l', 'evac', 'Deadline: everyone still out is flown home.'],
    ];
    expect(unpackInputs(packInputs(odd))).toEqual(viaJson(odd));
    expect(unpackInputs(packInputs([]))).toEqual([]);
  });

  it('packing a growing log bit by bit gives the same text as packing it whole', () => {
    const g = new Game(newGame('pack-grow', 1, STRATEGY_KITS.trapper));
    const p = new LogPacker();
    for (let k = 0; k < 120; k++) {
      wander(g, 3);
      expect(p.pack(g.s.inputs!)).toBe(packInputs(g.s.inputs!));
    }
    // A different log (another run) starts over.
    const other = playBot('pack-other', 0, STRATEGY_KITS.fisher, 5).game.s.inputs!;
    expect(p.pack(other)).toBe(packInputs(other));
  });

  it('refuse text that is not a packed log', () => {
    expect(() => unpackInputs('[["v",2]]')).toThrow();
    expect(() => unpackInputs('p1\nE9AAA')).toThrow();
    expect(() => unpackInputs('p1\nT5')).toThrow(); // a tick with no tile yet
    expect(() => unpackInputs('p1\n["e",1,1,1.5,1.5]\nP0AAA')).toThrow(); // no such action
  });
});

describe('review #6: device saves', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  });

  it('store the log packed and load it back the same', async () => {
    const { writeSave, loadSave } = await import('../src/ui/save');
    const g = new Game(newGame('pack-save', 2, STRATEGY_KITS.fisher));
    wander(g, 300);
    writeSave(g.s);
    const raw = store.get('holdout.save.v1')!;
    expect(raw).toContain('"inputsPacked"');
    expect(raw).not.toContain('"inputs"');
    expect(loadSave()).toEqual(JSON.parse(JSON.stringify(g.s)));
    expect(raw.length).toBeLessThan(JSON.stringify(g.s).length / 2);
  });

  it('still load a save from before, with the log in plain JSON', async () => {
    const { loadSave } = await import('../src/ui/save');
    const g = new Game(newGame('pack-old', 2, STRATEGY_KITS.fisher));
    wander(g, 60);
    store.set('holdout.save.v1.abc', JSON.stringify(g.s));
    expect(loadSave('abc')).toEqual(JSON.parse(JSON.stringify(g.s)));
  });
});
