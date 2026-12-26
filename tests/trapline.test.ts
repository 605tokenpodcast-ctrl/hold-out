import { describe, it, expect } from 'vitest';
import type { Game } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import { WORLD_GEN } from '../src/sim/world';
import { worldFor } from '../src/sim/state';
import { hashString } from '../src/sim/rng';
import { snareOdds } from '../src/sim/wildlife';
import { onRunway, runways, thinned } from '../src/sim/trapline';
import * as B from '../src/sim/balance';
import { at, campOn, ground, job, plainDay, put, said, step, when } from './winter-camp';

/** Deep winter, step 2 (owner, Dec 26): hares keep to runways in deep snow, and ground you've trapped thins out, so the line moves outward. */
describe('runways', () => {
  it('run from cover to cover on every map, none of them by the drop, the same for everyone', () => {
    for (let i = 0; i < 12; i++) {
      const w = worldFor(hashString('run' + i), WORLD_GEN);
      for (const slot of [0, 5]) {
        const r = runways(w, slot), d = w.drops[slot];
        expect(r.lines.length).toBeGreaterThan(40);
        for (const l of r.lines) {
          expect(l.length).toBeGreaterThanOrEqual(5);
          for (let j = 0; j < l.length; j++) {
            expect([Tile.Forest, Tile.Bog]).toContain(w.tiles[l[j].y * w.w + l[j].x]);
            expect(Math.hypot(l[j].x - d.x, l[j].y - d.y)).toBeGreaterThan(B.RUN_CLEAR);
            if (j) expect(Math.max(Math.abs(l[j].x - l[j - 1].x), Math.abs(l[j].y - l[j - 1].y))).toBe(1);
          }
        }
        // One in reach of a short walk out of camp.
        expect(r.lines.some((l) => l.some((p) => Math.hypot(p.x - d.x, p.y - d.y) < B.RUN_CLEAR + 12))).toBe(true);
        expect(runways(w, slot)).toBe(r);
      }
    }
  });
  it('show once the snow is deep, and are told the first time you cross one', () => {
    const g = campOn(55, 12), day = plainDay(g, 55), l = runways(g.world, 0).lines[0];
    when(g, 47, 12); expect(onRunway(g, l[0].x, l[0].y)).toBe(false);
    when(g, day, 12); expect(onRunway(g, l[0].x, l[0].y)).toBe(true);
    const n = g.s.log.length; for (const p of l) step(g, p.x, p.y);
    expect(said(g, n).filter((t) => /runway/.test(t)).length).toBe(1);
  });
});

describe('a snare in deep snow', () => {
  const g = campOn(55, 12), day = plainDay(g, 55), line = runways(g.world, 0).lines[3], on = line[2];
  const off = ground(g, Tile.Forest, 14);
  const snare = (p: { x: number; y: number }, baited = true) => put(g, 'snare', p.x, p.y, { baited, lastCheck: g.s.minute - 800 });
  const fresh = () => { g.s.structures = g.s.structures.filter((s) => s.type !== 'snare'); g.s.caught = undefined; when(g, day, 12); };

  it('does better on a runway in fresh ground than any snare does today', () => {
    fresh(); const a = snareOdds(g, snare(on)); fresh(); const b = snareOdds(g, snare(off)); fresh();
    when(g, 46, 12); const today = snareOdds(g, snare(on)); fresh();
    expect(a).toBeGreaterThan(b * 1.2); expect(a).toBeGreaterThan(today); expect(a).toBeLessThanOrEqual(0.75);
    expect(b).toBeLessThanOrEqual(today + 1e-9);
  });

  it('each catch thins the ground close by for a couple of weeks, never to nothing', () => {
    fresh(); const st = snare(on), before = snareOdds(g, st);
    g.s.caught = [[on.x + 2, on.y, day]]; const one = snareOdds(g, st);
    g.s.caught.push([on.x, on.y + 3, day]); const two = snareOdds(g, st);
    expect(one).toBeLessThan(before); expect(two).toBeLessThan(one);
    for (let i = 0; i < 30; i++) g.s.caught.push([on.x, on.y, day]);
    expect(thinned(g, on.x, on.y)).toBeCloseTo(B.THIN_FLOOR, 6);
    expect(thinned(g, on.x + B.THIN_R + 3, on.y)).toBe(1);
    when(g, day + B.THIN_DAYS + 1, 12); expect(thinned(g, on.x, on.y)).toBe(1);
  });

  it('a catch is remembered from the deep snow on, old ones are forgotten, and it tells you when ground is worked out', () => {
    fresh(); const st = snare(on); at(g, on.x, on.y);
    g.s.caught = [[on.x, on.y, day - 40]];
    for (let i = 0; i < 60 && !(st.result === 'caught'); i++) { st.lastCheck = g.s.minute - 800; st.baited = true; st.result = undefined; g.s.luck = {}; g.s.seed += 7; when(g, day, 12); job(g, 'check')!.run(); }
    expect(st.result).toBe('caught'); expect(g.s.caught!.every((c) => c[2] >= day)).toBe(true); expect(g.s.caught!.length).toBe(1);
    g.s.caught = Array.from({ length: 8 }, () => [on.x, on.y, day] as [number, number, number]);
    const n = g.s.log.length; let empty = 0;
    for (let i = 0; i < 40 && !empty; i++) { st.lastCheck = g.s.minute - 800; st.result = undefined; g.s.luck = {}; g.s.seed += 7; when(g, day, 12); if (!g.s.structures.includes(st)) g.s.structures.push(st); job(g, 'check')!.run(); if ((st.result as string | undefined) === 'empty') empty++; }
    expect(said(g, n).some((t) => /trapped (this ground|round here)|thinned/.test(t))).toBe(true);
    const early = campOn(40, 12), s2 = put(early, 'snare', on.x, on.y, { baited: true }); at(early, on.x, on.y);
    for (let i = 0; i < 60 && s2.result !== 'caught'; i++) { s2.lastCheck = early.s.minute - 800; s2.baited = true; early.s.luck = {}; early.s.seed += 7; when(early, 40, 12); if (s2.result === 'lost') s2.result = undefined; job(early, 'check')!.run(); }
    expect(s2.result).toBe('caught'); expect(early.s.caught).toBeUndefined();
  });

  it('on a runway it is hares that come, never a squirrel', () => {
    const count = (p: { x: number; y: number }) => { const c = { hare: 0, squirrel: 0 }; for (let i = 0; i < 80; i++) { fresh(); g.s.luck = {}; g.s.seed += 7; when(g, day, 12); at(g, p.x, p.y); const n = g.s.log.length; snare(p); job(g, 'check')!.run(); const t = said(g, n).join(); if (/caught a snowshoe hare/.test(t)) c.hare++; if (/caught a squirrel/.test(t)) c.squirrel++; } return c; };
    const a = count(on), b = count(off); expect(a.hare).toBeGreaterThan(15); expect(a.squirrel).toBe(0); expect(b.squirrel).toBeGreaterThan(3);
  });

  it('says in its name that it is on a runway', () => {
    fresh(); snare(on); at(g, on.x, on.y); expect(job(g, 'check')!.label).toMatch(/on a runway/);
    fresh(); snare(off); at(g, off.x, off.y); expect(job(g, 'check')!.label).not.toMatch(/runway/);
  });
});

describe('a snare of twisted cord', () => {
  const NONE = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
  const camp = (kit = NONE) => { const g = campOn(55, 12, { kit }), day = plainDay(g, 55), run = runways(g.world, 0).lines[3][2]; when(g, day, 12); return { g, day, run, off: ground(g, Tile.Forest, 14) }; };
  const craft = (g: Game) => g.craftOptions().find((a) => a.id === 'cordsnare');
  const row = (g: Game) => g.buildOptions().find((a) => a.id === 'build-snare')!;

  it('can be made by anyone who has seen a runway, once the snow is deep', () => {
    const { g, run } = camp(); g.s.inv.cordage = 4;
    expect(craft(g)).toBeUndefined();
    let n = g.s.log.length; step(g, run.x, run.y); expect(said(g, n).join()).toMatch(/runway.*cord/);
    craft(g)!.run(); expect(g.s.gear.cordsnares).toBe(1); expect(g.count('cordage')).toBe(4 - B.CORD_SNARE_COST);
    g.s.inv.cordage = 0; expect(craft(g)!.disabled).toBeTruthy();
    n = 46; when(g, n, 12); expect(craft(g)).toBeUndefined();
  });

  it('goes over a runway and nowhere else, after your wire is used up, and comes up again as cord', () => {
    const { g, run, off } = camp(['axe', 'snare', ...NONE.slice(1, 9)]); g.s.gear.cordsnares = 1; g.s.gear.snarewire = 1; g.s.survivor.warned.runway = true;
    at(g, run.x, run.y); row(g).run(); expect(g.s.gear).toMatchObject({ snarewire: 0, cordsnares: 1 });
    at(g, off.x, off.y); expect(row(g).disabled).toMatch(/runway/);
    const next = runways(g.world, 0).lines[4][2]; at(g, next.x, next.y); expect(row(g).disabled).toBeUndefined(); row(g).run();
    const st = g.s.structures.at(-1)!; expect(st).toMatchObject({ type: 'snare', cord: true, built: true }); expect(g.s.gear.cordsnares).toBe(0);
    expect(g.structureActions(st).find((a) => a.id === 'check')!.label).toMatch(/cord/);
    g.structureActions(st).find((a) => a.id === 'snareup')!.run(); expect(g.s.gear).toMatchObject({ snarewire: 0, cordsnares: 1 });
  });

  it('holds only some of the hares: the others bite through it', () => {
    const { g, day, run } = camp(); let held = 0, bitten = 0;
    for (let i = 0; i < 300; i++) {
      g.s.structures = g.s.structures.filter((x) => x.type !== 'snare'); g.s.caught = undefined; g.s.luck = {}; g.s.seed += 7; when(g, day, 12); at(g, run.x, run.y);
      const st = put(g, 'snare', run.x, run.y, { baited: true, cord: true, lastCheck: g.s.minute - 800 }), n = g.s.log.length;
      job(g, 'check')!.run(); if (st.result === 'caught') held++; else if (said(g, n).some((t) => /bit|chewed/.test(t))) { bitten++; expect(st.result).toBe('lost'); }
    }
    expect(held).toBeGreaterThan(40); expect(bitten).toBeGreaterThan(40); expect(held / (held + bitten)).toBeCloseTo(1 - B.CORD_BITE, 0);
  });
});
