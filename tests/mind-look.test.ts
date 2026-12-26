import { describe, it, expect } from 'vitest';
import { newGame } from '../src/sim/state';
import { Game } from '../src/sim/game';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS } from './bot';
import { Opening, RESTLESS_FROM, restless } from '../src/game/mind-look';
import { bodyOf, conditionCues, NO_CUES } from '../src/game/condition';
import { conditionMix, unease, uneaseGap, uneaseLevel, wallsPick } from '../src/ui/sound-mix';

/** Deep winter, step 3: how the days shut in at camp show and sound, in both games. */
const run = (shut = 0) => { const g = new Game(newGame('mind-look', 0, STRATEGY_KITS.fisher)); g.s.minute = (B.MIND_FROM + 5) * 1440; g.s.mind!.shut = shut; return g; };
const walls = (g: Game) => conditionCues(bodyOf(g)).walls;

describe('the walls closing in', () => {
  it('are not there until the days wear on you, then come in a little more each day', () => {
    const by = [0, 1, B.MIND_FREE, 5, 7, 9, B.MIND_FREE + B.MIND_GONE, 30].map((n) => walls(run(n)));
    expect(by.slice(0, 3)).toEqual([0, 0, 0]); expect(by[3]).toBeGreaterThan(0); expect([...by].sort((a, b) => a - b)).toEqual(by); expect(by[6]).toBe(1); expect(by[7]).toBe(1);
  });
  it('draw back as you go: a little with every minute out of sight of camp', () => {
    const g = run(9), all = walls(g); g.s.dayFlags.away = B.MIND_TRIP / 2; const half = walls(g); g.s.dayFlags.away = B.MIND_TRIP - 1;
    expect(half).toBeLessThan(all); expect(half).toBeGreaterThan(0); expect(walls(g)).toBeLessThan(0.1);
  });
});

describe('restless', () => {
  const turns = (shut: number, ms = 60000) => { let n = 0, last = ''; for (let t = 0; t < ms; t += 50) { const r = restless(shut, t), k = r ? r.facing + r.flip : ''; if (k !== last) n++; last = k; } return n; };
  it('you stand as you always did till the days begin to tell, and for a moment after you stop', () => {
    expect(restless(0, 20000)).toBeNull(); expect(restless(RESTLESS_FROM - 0.05, 20000)).toBeNull(); expect(restless(1, 500)).toBeNull();
  });
  it('then you cannot stand still: you turn about, oftener the longer it goes on, and never to the way you already face', () => {
    expect(turns(RESTLESS_FROM)).toBeGreaterThan(5); expect(turns(1)).toBeGreaterThan(turns(RESTLESS_FROM) * 1.3);
    expect(turns(1)).toBeLessThan(45); // but it isn't a dance
  });
  it('with a step or two on the spot as you turn, and still in between', () => {
    const f = new Set<number>(); let stood = 0, all = 0; for (let t = 5000; t < 65000; t += 50) { const r = restless(1, t)!; f.add(r.frame); all++; if (r.frame === 0) stood++; }
    expect([...f].sort()).toEqual([0, 1, 3]); expect(stood / all).toBeGreaterThan(0.6);
  });
});

describe('the country opening out', () => {
  const over = (o: Opening, g: Game, from: number, ms: number) => { let most = 0, end = 0; for (let t = from; t <= from + ms; t += 100) { end = o.step(g, t); most = Math.max(most, end); } return { most, end }; };
  it('comes when you break out of a long run at camp, and passes', () => {
    const g = run(8), o = new Opening(); expect(over(o, g, 0, 2000).most).toBe(0);
    g.s.mind!.shut = 0; g.s.dayFlags.got = 'trip'; const r = over(o, g, 2000, 20000); expect(r.most).toBeGreaterThan(0.95); expect(r.end).toBe(0);
  });
  it('and at country you have never stood in, once a day, even after that', () => {
    const g = run(0), o = new Opening(); o.step(g, 0); g.s.dayFlags.got = 'trip'; expect(over(o, g, 0, 5000).most).toBe(0); // an ordinary trip is only a trip
    g.s.dayFlags.fresh = B.MIND_NEW; expect(over(o, g, 5000, 20000).most).toBeGreaterThan(0.95); g.s.dayFlags.fresh++; expect(over(o, g, 25000, 20000).most).toBe(0);
  });
  it('never for a day that is already behind you when the game loads, nor for work done at camp', () => {
    const g = run(0); Object.assign(g.s.dayFlags, { got: 'country', fresh: 5 }); expect(over(new Opening(), g, 0, 9000).most).toBe(0);
    const w = run(8), o = new Opening(); o.step(w, 0); w.s.mind!.shut = 0; w.s.dayFlags.got = 'work'; expect(over(o, w, 0, 9000).most).toBe(0);
  });
  it('comes on and goes off softly', () => {
    const g = run(8), o = new Opening(); o.step(g, 0); g.s.mind!.shut = 0; g.s.dayFlags.got = 'trip'; let last = o.step(g, 1), jump = 0;
    for (let t = 17; t < 20000; t += 16) { const k = o.step(g, t); jump = Math.max(jump, Math.abs(k - last)); last = k; } expect(jump).toBeLessThan(0.02);
  });
});

describe('by ear', () => {
  it('shut in, the shelter itself plays tricks, day or night: the walls easing, a voice that is not there', () => {
    expect(unease(90, 1, true, 0)).toBe(0); expect(unease(90, 0, true, 0.1)).toBe(0); // not yet
    const k = unease(90, 0, true, 0.6); expect(k).toBeGreaterThan(0); expect(unease(90, 0, true, 1)).toBeGreaterThan(k);
    expect(new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((u) => wallsPick(u)))).toEqual(new Set(['creak', 'murmur']));
    expect(uneaseGap(1, 0)).toBeGreaterThanOrEqual(60); expect(uneaseLevel(1)).toBeLessThan(0.15);
  });
  it('and out in the open it changes nothing by itself: there the dark needs you low, as before', () => {
    expect(unease(90, 1, false, 1)).toBe(0); expect(unease(10, 1, false, 1)).toBe(unease(10, 1, false));
  });
  it('the birds and the woods draw off a little', () => {
    const m = conditionMix({ ...NO_CUES, walls: 1 }), n = conditionMix(NO_CUES); expect(m.ambLevel).toBeLessThan(n.ambLevel); expect(m.ambWait).toBeGreaterThan(n.ambWait); expect(m.wind).toBe(n.wind);
  });
});
