/** #293: what you carry, what stays at camp, and what a heavy load does to you. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { Tile } from '../src/sim/world';
import { at, campOn, ground, job, pack, put, said, step, when } from './winter-camp';
import { burden, bring, loaded, night, owned, stockAt } from '../src/sim/load';
import { attractors, raiderNight } from '../src/sim/raiders';
import { walkEffort } from '../src/sim/winter';
import { newDay } from '../src/sim/wood';
import type { Game } from '../src/sim/game';

const LOTS = { log: 10, green_birch: 4, stick: 30, bough: 20, stone: 6, meat_raw: 9000, meat_dried: 6000, water: 4, bark: 6, cordage: 6, robe: 1 };
/** A camp with a full store, its owner just stepped out of the door, and woods well away from it. */
const camp = (day = 40, inv: Record<string, number> = LOTS) => { const g = campOn(day, 11), home = { x: g.tx, y: g.ty }, w = ground(g, Tile.Forest); g.s.inv = { ...inv }; g.s.mind!.bed = [home.x, home.y]; step(g, home.x, home.y); return { g, home, w }; };
const all = (g: Game) => Object.fromEntries(Object.keys(LOTS).map((k) => [k, owned(g, k)]));
const NO_KIT = ['cards', 'journal', 'line', 'matches'];

describe('#293 the load', () => {
  it('at camp your things are set down round you and weigh nothing', () => { const { g } = camp(); expect(g.s.at).toEqual({ x: g.tx, y: g.ty }); expect(burden(g)).toBe(0); expect(g.count('log')).toBe(10); });

  it('walk off and you go light: the rest stays, and it is all there when you come back', () => {
    const { g, home, w } = camp(); step(g, w.x, w.y); expect(g.s.at).toBeNull(); expect(g.count('log')).toBe(0); expect(g.count('stone')).toBe(0); expect(g.count('stick')).toBe(6); expect(g.count('water')).toBe(2); expect(g.count('meat_raw')).toBe(B.POCKET_BAIT);
    expect(g.count('meat_dried')).toBeGreaterThan(2000); expect(g.count('meat_dried')).toBeLessThan(6000); expect(all(g)).toEqual(LOTS); expect(loaded(g)).toBe(0); expect(said(g).filter((t) => /go light/.test(t))).toHaveLength(1);
    step(g, home.x, home.y); expect(g.s.heaps).toHaveLength(0); expect(all(g)).toEqual(LOTS); expect(g.count('log')).toBe(10); step(g, w.x, w.y); expect(said(g).filter((t) => /go light/.test(t))).toHaveLength(1);
  });

  it('a build far off wants its wood there, and says where it is', () => { const { g, w } = camp(40, { log: 60, moss: 40, stone: 20, bough: 40, stick: 40 }); step(g, w.x, w.y); const a = g.buildOptions().find((x) => x.id === 'build-aframe')!; expect(a.disabled).toMatch(/lying at your camp/); });

  it('what you cut far off is hauled home; what you cut by camp is at hand', () => {
    const { g, home, w } = camp(40, {}); step(g, w.x, w.y); bring(g, true, { log: 4, stick: 3 }); expect(g.count('log')).toBe(0); expect(stockAt(g, home.x, home.y).log).toBe(4); step(g, home.x, home.y); expect(g.count('log')).toBe(4); bring(g, false, { log: 1 }); expect(g.count('log')).toBe(5);
  });

  it('with no camp yet, more than you could lift stays where it falls, and you walk off with a fair load', () => {
    const g = campOn(3, 10, { bare: true }), w = ground(g, Tile.Forest); at(g, w.x, w.y); g.s.inv = { stick: 2 }; g.enterTile(w.x, w.y); expect(g.s.at ?? null).toBeNull();
    const t = g.objectsNear(12).find((o) => o.type === 'spruce'); at(g, t!.x, t!.y); job(g, 'fell')!.run(); expect(g.s.at).toEqual({ x: g.tx, y: g.ty }); expect(burden(g)).toBe(0); const n = owned(g, 'green_spruce');
    at(g, g.tx, g.ty); step(g, home(g).x, home(g).y); expect(g.s.at).toBeNull(); expect(burden(g)).toBeLessThanOrEqual(B.LOAD_FAIR); expect(owned(g, 'green_spruce')).toBe(n); expect(said(g).some((x) => /leave the rest stacked/.test(x))).toBe(true);
  });
  const home = (g: Game) => { const p = { x: g.tx, y: g.ty }; for (let r = 10; r < 20; r++) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (g.canWalk(p.x + a, p.y + b)) return { x: p.x + a, y: p.y + b }; throw new Error('nowhere'); };

  it('you can shoulder it all, up to what you can bear, and it bends you double', () => {
    const { g, w } = camp(12); const light = g.walkSpeed(), a = job(g, 'shoulder')!; a.run(); expect(g.s.heft).toBe('gear'); expect(job(g, 'shoulder')).toBeUndefined(); step(g, w.x, w.y);
    expect(g.s.heft).toBeUndefined(); expect(g.count('meat_raw')).toBe(9000); expect(g.count('robe')).toBe(1); expect(g.count('log')).toBe(0); expect(burden(g)).toBeLessThanOrEqual(B.LOAD_FULL + 1); expect(loaded(g)).toBeGreaterThan(0.3); expect(all(g)).toEqual(LOTS); expect(g.walkSpeed()).toBeLessThan(light);
    const b = camp(12); job(b.g, 'shoulder-wood')!.run(); step(b.g, b.w.x, b.w.y); expect(b.g.count('log')).toBeGreaterThanOrEqual(2); expect(b.g.count('log')).toBeLessThan(6); expect(loaded(b.g)).toBeGreaterThan(0.7);
    const c = camp(12); job(c.g, 'shoulder')!.run(); job(c.g, 'unshoulder')!.run(); step(c.g, c.w.x, c.w.y); expect(loaded(c.g)).toBe(0);
  });

  it('is slower, harder going, and worse in loose snow with no snowshoes', () => {
    const heavy = (day: number, shoes: number) => { const { g, w } = camp(day, { stone: 9 }); step(g, w.x, w.y); g.s.trail = {}; g.s.inv = { snowshoes: shoes }; const v = g.walkSpeed(), e = walkEffort(g); g.s.inv.stone = 9; return { v: g.walkSpeed() / v, e: walkEffort(g) - e }; };
    const bare = heavy(12, 0), snow = heavy(35, 0), shod = heavy(35, 1); expect(bare.v).toBeLessThan(0.8); expect(bare.v).toBeGreaterThan(0.45); expect(bare.e).toBeGreaterThan(0.4); expect(snow.v).toBeLessThan(bare.v); expect(shod.v).toBeGreaterThan(snow.v);
  });

  it('turns ankles on rock when you are worn out under it, and hardly ever otherwise', () => {
    const falls = (stone: number, fatigue: number) => { const g = campOn(8, 11, { bare: true, kit: NO_KIT }), r = ground(g, Tile.Rock, 24); let n = 0; for (let i = 0; i < 9000; i++) { g.s.inv = { stone }; g.s.at = null; g.s.heaps = []; g.s.survivor.sprainMin = 0; g.s.survivor.fatigue = fatigue; g.s.gear.boots = 100; at(g, r.x + (i % 2), r.y); g.enterTile(r.x + (i % 2), r.y); if (g.s.survivor.sprainMin) n++; } return n; };
    const none = falls(0, 90), fresh = falls(13, 5), worn = falls(13, 90); expect(none).toBeLessThan(30); expect(worn).toBeGreaterThan(none * 2.5); expect(fresh).toBeLessThan(worn);
  });

  it('weighs on you from the moment you take it up, not from the edge of camp', () => {
    for (const id of ['shoulder', 'shoulder-wood']) {
      const { g, w } = camp(12), free = g.walkSpeed(); expect(loaded(g)).toBe(0); job(g, id)!.run(); const here = burden(g), k = loaded(g);
      expect(k).toBeGreaterThan(0.5); expect(g.walkSpeed()).toBeLessThan(free); step(g, w.x, w.y); expect(burden(g)).toBeCloseTo(here, 5); expect(loaded(g)).toBeCloseTo(k, 5);
    }
    const { g } = camp(12); job(g, 'shoulder')!.run(); job(g, 'unshoulder')!.run(); expect(loaded(g)).toBe(0);
  });
  it('says what it is like, in words', () => { const { g, w } = camp(12, { stone: 12 }); job(g, 'shoulder'); step(g, w.x, w.y); g.s.inv.stone = 10; step(g, w.x + 1, w.y); expect(said(g).some((t) => /breath|bent double/.test(t))).toBe(true); expect(said(g).some((t) => /\d+ ?(lb|pound)/.test(t))).toBe(false); });

  it('the toboggan takes the weight on a packed way, and only ploughs in off it', () => {
    const { g, home, w } = camp(60); g.s.inv.toboggan = 1; job(g, 'shoulder')!.run(); pack(g, home, w); step(g, w.x, w.y); const run = loaded(g); g.s.trail = {}; const plough = loaded(g); expect(g.crust()).toBe(false); expect(plough).toBeGreaterThan(run); expect(run).toBeLessThan(0.6);
  });

  it('you can set a load down anywhere and find it again', () => {
    const { g, home, w } = camp(); job(g, 'shoulder')!.run(); step(g, w.x, w.y); job(g, 'setdown')!.run(); expect(burden(g)).toBe(0); expect(g.s.at).toMatchObject({ x: w.x, y: w.y, kept: true }); step(g, home.x, home.y); const pile = g.s.heaps!.find((h) => h.x === w.x && h.y === w.y)!; expect(pile.inv.robe).toBe(1); expect(pile.kept).toBe(true); step(g, w.x, w.y); expect(g.count('robe')).toBe(1); expect(all(g)).toEqual(LOTS);
  });

  it('from a fire by the water you bring your catch away with you; from home you do not carry the larder', () => {
    const { g, w } = camp(40, {}); put(g, 'campfire', w.x, w.y, { fuel: 100 }); step(g, w.x, w.y); g.gain('fish_raw', 3000); const out = { x: w.x + 12, y: w.y }; step(g, out.x, out.y); expect(g.count('fish_raw')).toBe(3000);
  });

  it('a pile with food in it draws raiders, mice and bears, unless there is a cache by it', () => {
    const { g, home, w } = camp(); step(g, w.x, w.y); g.s.inv = {}; expect(attractors(g, false).some((b) => b.target === 'food' && b.x === home.x)).toBe(true); g.s.raider = { kind: 'wolverine', target: 'food', x: home.x, y: home.y, foundDay: 30, raids: 0 }; raiderNight(g, false); expect(owned(g, 'meat_raw')).toBeLessThan(9000);
    put(g, 'cache', home.x + 1, home.y); expect(attractors(g, false).some((b) => b.target === 'food')).toBe(false);
    const o = camp(12); step(o.g, o.w.x, o.w.y); for (let i = 0; i < 60; i++) night(o.g); expect(owned(o.g, 'meat_raw')).toBeLessThan(4000); step(o.g, o.home.x, o.home.y); expect(said(o.g).some((t) => /A bear has been here/.test(t))).toBe(true);
  });

  it('green logs go on drying in the pile you left them in', () => { const { g, home, w } = camp(40, { green_birch: 4 }); g.s.drying = [['green_birch', 15, 4]]; step(g, w.x, w.y); newDay(g, 40); expect(owned(g, 'green_birch')).toBe(0); expect(stockAt(g, home.x, home.y).log).toBe(4); });

  it('a run from before this keeps everything it had, at camp', () => { const { g, home, w } = camp(); delete g.s.heaps; g.s.at = undefined; expect(loaded(g)).toBe(0); step(g, w.x, w.y); expect(all(g)).toEqual(LOTS); expect(stockAt(g, home.x, home.y).log).toBe(10); expect(loaded(g)).toBe(0); when(g, 41, 9); });
});
