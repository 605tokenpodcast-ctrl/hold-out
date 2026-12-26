import { describe, it, expect } from 'vitest';
import { SHOD, mooseAbout, packedAt, ravensOver, runwayPrints, sledPlace, wadeDepth, wadedAt, yardSigns } from '../src/game/far-look';
import { LINE, LONG, drawAlong, standBy } from '../src/game/sled-look';
import { trapKey } from '../src/game/struct-look';
import { runways } from '../src/sim/trapline';
import { yardOf } from '../src/sim/yard';
import { sunTimes } from '../src/sim/climate';
import { Tile } from '../src/sim/world';
import * as B from '../src/sim/balance';
import { at, campOn, ground, pack, plainDay, step, when } from './winter-camp';

/** What both games draw of the far country in deep winter (looks only: read from the rules, never the other way round). */
const TS = 16, off = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the moose yard to look at', () => {
  const g = campOn(55, 12), day = plainDay(g, 55), yd = yardOf(g)!, signs = yardSigns(g.world, 0);
  it('has beds melted into the trodden snow, bitten trees round it and hoof prints along its trails', () => {
    expect(signs.beds.length).toBeGreaterThanOrEqual(4);
    for (const b of signs.beds) { expect(yd.trod.has(g.idx(Math.floor(b.x), Math.floor(b.y)))).toBe(true); for (const o of signs.beds) if (o !== b) expect(off(o, b)).toBeGreaterThan(1.2); }
    expect(signs.bitten.size).toBeGreaterThan(8);
    for (const o of g.world.objects) if (signs.bitten.has(o.id)) { expect(['spruce', 'birch', 'bush']).toContain(o.type); expect(off(o, yd)).toBeLessThan(B.YARD_R + 3); }
    expect(signs.prints.length).toBeGreaterThan(80);
    const trail = yd.trails.flat(); for (const p of signs.prints) expect(trail.some((l) => Math.hypot(l.x + 0.5 - p.x / TS, l.y + 0.5 - p.y / TS) < 0.85)).toBe(true);
    expect(yardSigns(g.world, 0)).toBe(signs);
  });
  it('shows moose from a way off, none once they have heard you, and some again when they have settled', () => {
    when(g, day, 12); step(g, yd.x + B.YARD_NEAR + 3, yd.y);
    const far = mooseAbout(g); expect(far.length).toBe(3);
    for (const m of far) { expect(off(m, yd)).toBeLessThan(B.YARD_R + 1); for (const o of far) if (o !== m) expect(off(o, m)).toBeGreaterThan(1.5); }
    expect(mooseAbout(g)).toEqual(far);
    step(g, yd.x + B.YARD_NEAR - 2, yd.y); expect(mooseAbout(g)).toEqual([]);
    g.s.yard!.heard = g.s.minute - B.YARD_SETTLE; expect(mooseAbout(g).length).toBeGreaterThan(0);
    at(g, yd.x, yd.y); for (const m of mooseAbout(g)) expect(off(m, { x: g.s.x, y: g.s.y })).toBeGreaterThanOrEqual(5);
  });
  it('one fewer for each you have taken, none while they keep away, none before they yard', () => {
    when(g, day, 12); at(g, yd.x + 20, yd.y); g.s.yard = { taken: 1, near: false, heard: 0 }; expect(mooseAbout(g).length).toBe(2);
    g.s.yard = { taken: 1, near: false, heard: 0, shy: day + 3 }; expect(mooseAbout(g)).toEqual([]);
    g.s.yard = { taken: B.YARD_MOOSE, near: false, heard: 0 }; expect(mooseAbout(g)).toEqual([]);
    g.s.yard = undefined; when(g, B.YARD_DAY - 1, 12); expect(mooseAbout(g)).toEqual([]);
  });
  it('has ravens over it at first light, the way it lies from you', () => {
    const home = g.world.drops[0]; when(g, day, sunTimes(day).rise + 0.3); at(g, home.x, home.y);
    const r = ravensOver(g)!; expect(r.x).toBeCloseTo(yd.x + 0.5, 5); expect(r.y).toBeCloseTo(yd.y + 0.5, 5);
    when(g, day, 13); expect(ravensOver(g)).toBeNull();
  });
});

describe('the rest of it to look at', () => {
  it('a runway is a groove of hare prints from end to end, both ways', () => {
    const g = campOn(55, 12), line = runways(g.world, 0).lines[2], prints = runwayPrints(line);
    expect(prints.length).toBeGreaterThan(line.length * 2);
    for (const p of prints) expect(line.some((l) => Math.hypot(l.x + 0.5 - p.x / TS, l.y + 0.5 - p.y / TS) < 0.8)).toBe(true);
    for (const end of [line[0], line.at(-1)!]) expect(prints.some((p) => Math.hypot(end.x + 0.5 - p.x / TS, end.y + 0.5 - p.y / TS) < 0.6)).toBe(true);
  });
  it('you wade where the rules say so: deepest without snowshoes, not at all on a path, the lake or a crust', () => {
    const g = campOn(55, 12), day = plainDay(g, 55), p = ground(g, Tile.Forest); when(g, day, 12); at(g, p.x, p.y);
    const bare = wadeDepth(g); g.s.inv.snowshoes = 1; const shod = wadeDepth(g); delete g.s.inv.snowshoes;
    expect(bare).toBeGreaterThan(0.8); expect(shod).toBeGreaterThan(0); expect(shod).toBeLessThan(bare / 1.5);
    pack(g, p, p); expect(wadeDepth(g)).toBe(0); g.s.trail = {}; when(g, B.DEEP_SNOW_DAY - 1, 12); expect(wadeDepth(g)).toBe(0);
  });
  it('the toboggan stands at camp while you are there and comes along behind you when you go', () => {
    const g = campOn(55, 12), far = ground(g, Tile.Forest, 20); expect(sledPlace(g)).toBeNull();
    g.s.inv.toboggan = 1; expect(sledPlace(g)).toBe('camp'); at(g, far.x, far.y); expect(sledPlace(g)).toBe('behind');
    g.s.structures = []; expect(sledPlace(g)).toBe('behind');
  });
  it('a step left a furrow where you waded that day, and shows a plain print where it has been packed since', () => {
    const g = campOn(55, 12), day = plainDay(g, 55), p = ground(g, Tile.Forest), q = { x: (p.x + 0.5) * TS, y: (p.y + 0.5) * TS, ang: 0, minute: 0, soft: false }; when(g, day, 12);
    const on = (d: number, more = {}) => wadedAt(g, { ...q, minute: (d - 1) * 1440 + 600, ...more });
    expect(on(day)).toBe(1); expect(on(day, { shoe: true })).toBe(SHOD); expect(SHOD).toBe(0.35);
    expect(on(B.DEEP_SNOW_DAY - 1)).toBe(0); expect(on(day, { crust: true })).toBe(0); expect(on(day, { soft: true })).toBe(0);
    pack(g, p, p); expect(on(day)).toBe(0);
  });
  it('knows when you last loaded meat, till it is some hours back', () => {
    const g = campOn(55, 12); expect(packedAt(g)).toBeNull();
    g.log('Packed 8,000 calories of meat. About 20,000 are still out here.', 'good'); const at = g.s.minute; g.log('Something else.');
    expect(packedAt(g)).toBe(at); g.s.minute += 300; expect(packedAt(g)).toBe(at); g.s.minute += 200; expect(packedAt(g)).toBeNull();
  });
  it('a snare of twisted cord looks its part: set, baited and bitten through', () => {
    const st = (more = {}) => ({ id: 1, type: 'snare' as const, x: 0, y: 0, progress: 9, built: true, fuel: 0, lastCheck: 0, cord: true, ...more });
    expect(trapKey(st(), false)).toBe('snare_cord'); expect(trapKey(st({ baited: true }), false)).toBe('snare_cord_bait'); expect(trapKey(st({ result: 'lost' }), false)).toBe('snare_cord_lost');
  });
});

describe('the toboggan in the 2D game', () => {
  it('comes along on its line, takes the short way round a bend and never stretches', () => {
    const s = { front: { x: 0, y: LINE }, back: { x: 0, y: LINE + LONG } }, me = { x: 0, y: 0 };
    for (let i = 0; i < 40; i++) { me.x += 2; drawAlong(s, me); expect(Math.hypot(s.front.x - me.x, s.front.y - me.y)).toBeLessThanOrEqual(LINE + 1e-6); expect(Math.hypot(s.back.x - s.front.x, s.back.y - s.front.y)).toBeCloseTo(LONG, 5); }
    expect(s.front.x).toBeGreaterThan(40); expect(Math.abs(s.front.y)).toBeLessThan(2); expect(s.back.x).toBeLessThan(s.front.x);
    const was = { ...s.front }; me.x -= 4; drawAlong(s, me); expect(s.front).toEqual(was); // slack line: it stays where it is
  });
  it('stands by your shelter on free ground, clear of what stands there', () => {
    const g = campOn(55, 12), a = g.haulAnchor()!, free = () => true;
    const p = standBy(g, free)!; expect(Math.abs(p.x - (a.x + 0.5) * TS)).toBeGreaterThan(20); expect(Math.hypot(p.x - (a.x + 0.5) * TS, p.y - (a.y + 1) * TS)).toBeLessThan(48);
    const q = standBy(g, (x, y) => !(x === Math.floor(p.x / TS) && y === Math.floor((p.y - 1) / TS)))!; expect(q).not.toEqual(p);
    expect(standBy(g, () => false)).toBeNull(); g.s.structures = []; expect(standBy(g, free)).toBeNull();
  });
});
