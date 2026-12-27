import { describe, it, expect } from 'vitest';
import { FOG_CHUNK } from '../src/sim/state';
import { Game } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import { crustDays, sunTimes } from '../src/sim/climate';
import { hashString } from '../src/sim/rng';
import { worldFor } from '../src/sim/state';
import { WORLD_GEN } from '../src/sim/world';
import { hunt, huntOdds, trackKind, tracksIn } from '../src/sim/wildlife';
import { stalk } from '../src/sim/hunting';
import { packed } from '../src/sim/winter';
import { yardFor, yardMood, yardOf, yardOn, yardHere } from '../src/sim/yard';
import * as B from '../src/sim/balance';
import { at, campOn, job, plainDay, said, step, when, ground } from './winter-camp';

/** Deep winter, step 2 (owner, Dec 26): in deep snow the moose stop roaming and winter in one far stand of thick spruce. */
const DAWN = (day: number) => sunTimes(day).rise + 0.2;

describe('where the moose winter', () => {
  it('every drop on every map has one: far off, in the woods, with trails out of it that you can walk', () => {
    let close = 0, none = 0, n = 0;
    for (let i = 0; i < 25; i++) {
      const w = worldFor(hashString('yard' + i), WORLD_GEN), list = w.drops.map((_, k) => yardFor(w, k));
      list.forEach((y, k) => {
        const d = w.drops[k], far = Math.hypot(y!.x - d.x, y!.y - d.y);
        expect(far).toBeGreaterThanOrEqual(B.YARD_FAR[0]); expect(far).toBeLessThanOrEqual(B.YARD_FAR[1]);
        expect(w.tiles[y!.y * w.w + y!.x]).toBe(Tile.Forest);
        expect(y!.trails.length).toBe(3);
        for (const t of y!.trails) {
          for (let j = 1; j < t.length; j++) expect(Math.max(Math.abs(t[j].x - t[j - 1].x), Math.abs(t[j].y - t[j - 1].y))).toBe(1); // no gaps
          for (const p of t) expect(w.tiles[p.y * w.w + p.x]).toBeGreaterThan(Tile.Water); // never out on the lake
        }
        // One of them comes your way.
        const ends = y!.trails.map((t) => t.length ? Math.hypot(t[t.length - 1].x - d.x, t[t.length - 1].y - d.y) : 99);
        if (Math.min(...ends) < 26) close++; else if (Math.min(...ends) > far - 4) none++;
        n++;
      });
    }
    // On most maps it ends a walk from camp; now and then there's a lake between, and it stops at the shore.
    expect(close / n).toBeGreaterThan(0.75); expect(none / n).toBeLessThan(0.08);
  });

  it('is the same for everyone at that drop, and worked out from the map alone', () => {
    const a = campOn(55, 12, { seed: 'same', slot: 3 }), b = campOn(55, 12, { seed: 'same', slot: 3, kit: ['axe', 'pot'] });
    at(b, 5, 5);
    expect(yardOf(a)).toBe(yardOf(b));
  });

  it('is there from season day 50, a week early in a hard winter', () => {
    const g = campOn(B.YARD_DAY, 12), hard = campOn(B.YARD_DAY - 7, 12, { twist: 'hard' });
    expect(yardOn(g)).toBe(true); expect(yardOn(hard)).toBe(true);
    when(g, B.YARD_DAY - 1, 12); when(hard, B.YARD_DAY - 8, 12);
    expect(yardOn(g)).toBe(false); expect(yardOn(hard)).toBe(false);
  });
});

describe('big game in deep snow', () => {
  const g = campOn(55, 12), day = plainDay(g, 55), y = yardOf(g)!;
  const chunks = (d: number) => { let n = 0; for (let c = 0; c < 1600; c++) if (tracksIn(g, c, d)) n++; return n; };

  it('leaves hardly any fresh tracks about but at the yard', () => {
    const sum = (from: number) => [0, 2, 4, 6].reduce((a, k) => a + chunks(from + k), 0);
    expect(sum(day)).toBeLessThan(sum(40) * 0.6);
    for (const k of [0, 1, 2, 3]) expect(tracksIn(g, g.chunkOf(y.x, y.y), day + k)).toBe(true);
  });

  it('makes a hunt near camp a long shot', () => {
    at(g, g.world.drops[0].x, g.world.drops[0].y);
    // From early in the winter to deep in it, on days alike for a hunt: calm, clear or grey, with no tracks about.
    const alike = (from: number) => { for (let d = from; ; d++) { when(g, d, 12); const o = huntOdds(g, 'bow'); if (!o.tracks && !g.crust() && g.climate.mark === undefined && ['clear', 'overcast'].includes(g.climate.weather)) return o; } };
    const before = alike(38), now = alike(day);
    expect(g.day).toBeLessThan(70); expect(now.big).toBeCloseTo(before.big * B.YARD_HOME, 6);
    expect(now.small).toBeGreaterThan(0.2); // the ptarmigan stay
  });
});

describe('hunting the yard', () => {
  const g = campOn(55, 12), day = plainDay(g, 55), y = yardOf(g)!;
  const inYard = (hour: number, waited: number, d = day) => { when(g, d, hour); at(g, y.x, y.y); g.s.gear.arrows = 9; g.s.yard = { found: d, heard: g.s.minute - waited, taken: 0, near: true }; return huntOdds(g, 'bow'); };

  it('at first light, once they have settled, is as good as an autumn hunt on fresh tracks', () => {
    const o = inYard(DAWN(day), 700);
    expect(o.tracks).toBe(true); expect(o.yard).toBe('settled');
    expect(o.big).toBeCloseTo(B.BIG_GAME_TRACKS * B.YARD_ODDS * 1.5, 4);
  });
  it('is as good anywhere in it as in the middle, and every track in it is a moose track', () => {
    const middle = inYard(DAWN(day), 700).big;
    for (let dy = -B.YARD_R; dy <= B.YARD_R; dy++) for (let dx = -B.YARD_R; dx <= B.YARD_R; dx++) {
      at(g, y.x + dx, y.y + dy); if (!yardHere(g)) continue;
      const o = huntOdds(g, 'bow'), c = g.chunkOf(g.tx, g.ty);
      expect(o.big, `${dx},${dy}`).toBeCloseTo(middle, 6); expect(o.tracks).toBe(true); expect(trackKind(g, c)).toBe('moose'); expect(tracksIn(g, c, day)).toBe(true);
    }
  });
  it('a tree coming down near them is heard: they are wary again', () => {
    const h = campOn(55, 12), d = plainDay(h, 55), z = yardOf(h)!;
    const fell = (far: number) => {
      const o = h.world.objects.find((q) => q.type === 'spruce' && h.amountOf(q) > 0 && Math.abs(Math.hypot(q.x - z.x, q.y - z.y) - far) < 2 && h.canWalk(q.x, q.y + 1))!;
      when(h, d, 12); at(h, o.x, o.y + 1); h.s.yard = { found: d, heard: h.s.minute - 900, taken: 0, near: true };
      expect(yardMood(h)).toBe('settled'); job(h, 'fell')!.run(); return yardMood(h);
    };
    expect(fell(5)).toBe('wary'); expect(fell(B.YARD_NEAR + 12)).toBe('settled');
  });
  it('a hunt in it that comes to nothing is told as what it was, and leaves them wary from when it ended', () => {
    for (const how of ['roll', 'stalk'] as const) {
      inYard(DAWN(day), 700); g.s.luck = {}; const a = job(g, 'hunt')!, n = g.s.log.length, none = { ...huntOdds(g, 'bow'), big: 0, small: 0 };
      if (how === 'roll') { g.advance(a.minutes, 2); hunt(g, 'bow', none); } else stalk(g, a, none);
      const line = said(g, n).find((t) => /nothing to show/.test(t))!; expect(line).toMatch(/moose/); expect(line).not.toMatch(/[Tt]hree hours/);
      expect(g.s.yard!.heard).toBe(g.s.minute);
    }
  });
  it('they hear you come in: half as good till you have kept still a night', () => {
    const now = inYard(DAWN(day), 60), later = inYard(DAWN(day), B.YARD_SETTLE);
    expect(now.yard).toBe('wary'); expect(now.big).toBeCloseTo(later.big * B.YARD_WARY, 6);
    expect(job(g, 'hunt')!.label).not.toMatch(/heard/);
    inYard(DAWN(day), 60); expect(job(g, 'hunt')!.label).toMatch(/they have heard you/);
  });
  it('on the crust they break through and you do not', () => {
    const crust = crustDays(g.s.seed, g.sky).from + 1, plain = inYard(DAWN(day), 700).big, on = inYard(DAWN(crust), 700, crust);
    const wx = g.climate.weather; // (the crust's own weather counts too)
    if (wx === 'clear' || wx === 'overcast') expect(on.big).toBeCloseTo(plain * B.YARD_CRUST, 6);
    expect(job(g, 'hunt')!.label).toMatch(/break through the crust/);
  });

  it('what you get is a moose, in the 2D roll and in the 3D stalk alike', () => {
    let kills = 0, stalked = 0;
    for (let i = 0; i < 400; i++) {
      const o = inYard(DAWN(day), 700); g.s.luck = {}; g.s.dayFlags.used = []; g.s.seed = i; g.s.carcass = null;
      const n = g.s.log.length; hunt(g, 'bow', { ...o, big: 0.5 });
      const c = g.s.carcass as { kind: string } | null;
      if (c) { kills++; expect(c.kind).toBe('moose'); }
      g.s.log.length = n;
    }
    expect(kills).toBeGreaterThan(100);
    const h = campOn(55, 12), d2 = plainDay(h, 55), y2 = yardOf(h)!;
    for (let i = 0; i < 60; i++) {
      when(h, d2, DAWN(d2)); at(h, y2.x, y2.y); h.s.yard = { found: d2, heard: h.s.minute - 700, taken: 0, near: true }; h.s.quarry = null; h.s.luck = {};
      h.s.rng = i; const a = job(h, 'hunt')!;
      stalk(h, { ...a, minutes: 180 }, { ...huntOdds(h, 'bow'), big: 1 });
      if (h.s.quarry) { stalked++; expect((h.s.quarry as { kind: string }).kind).toBe('moose'); }
    }
    expect(stalked).toBeGreaterThan(50);
  });

  it('after a kill the rest are gone for a week and more, and the second is the last', () => {
    const o = inYard(DAWN(day), 700), n = g.s.log.length;
    g.s.luck = {}; g.s.carcass = null; hunt(g, 'bow', { ...o, big: 1 });
    expect(g.s.yard!.taken).toBe(1); expect(said(g, n).some((t) => /rest of them|others/.test(t))).toBe(true);
    expect(yardHere(g)).toBeNull(); expect(huntOdds(g, 'bow').big).toBeLessThan(0.02); expect(tracksIn(g, g.chunkOf(y.x, y.y), day)).toBe(false);
    when(g, day + B.YARD_SHY_DAYS + 1, 12); expect(yardHere(g)).not.toBeNull();
    g.s.yard!.taken = B.YARD_MOOSE; expect(yardHere(g)).toBeNull();
    when(g, day + 30, 12); expect(yardHere(g)).toBeNull();
  });
});

describe('hunting in it', () => {
  it('takes less time than going out to look for something', () => {
    const g = campOn(55, 12), day = plainDay(g, 55), y = yardOf(g)!;
    at(g, y.x, y.y); const there = job(g, 'hunt')!;
    const w = ground(g, Tile.Forest); at(g, w.x, w.y); const woods = job(g, 'hunt')!;
    expect(day).toBeGreaterThan(50); expect(there.minutes / woods.minutes).toBeCloseTo(B.YARD_HUNT_MIN / 180, 1);
  });
});

describe('finding it', () => {
  it('the tracks round it are always moose tracks, for both games to draw', () => {
    for (let i = 0; i < 8; i++) {
      const g = campOn(55, 12, { seed: 'mt' + i }), y = yardOf(g)!; plainDay(g, 55);
      expect(trackKind(g, g.chunkOf(y.x, y.y))).toBe('moose');
    }
    const g = campOn(40, 12); expect(new Set(Array.from({ length: 60 }, (_, c) => trackKind(g, c)))).toEqual(new Set(['moose', 'deer']));
  });
  it('a run that comes over from the old rules later in the winter is told too, once', () => {
    const g = campOn(B.YARD_DAY + 9, 22); for (let i = 0; i < 1600; i++) { g.step(1, true); g.s.survivor.core = 98.6; g.s.survivor.hydration = 90; }
    expect(said(g).filter((t) => /stopped roaming/.test(t)).length).toBe(1);
  });
  it('the snow says they have stopped roaming, and nothing says where', () => {
    const g = campOn(B.YARD_DAY - 1, 22);
    for (let i = 0; i < 200; i++) g.step(1, true);
    const line = said(g).find((t) => /stopped (roaming|moving about)/.test(t));
    expect(line).toBeTruthy(); expect(line).not.toMatch(/north|south|east|west/);
  });

  it('on open ground at first light you see ravens over it, from your own door too; asleep or in the trees you do not', () => {
    const dawn = (where: Tile, roof = false, asleep = false, seed = 'far') => {
      const g = campOn(55, 12, { bare: true, seed }), y = yardOf(g)!, d = plainDay(g, 55);
      let spot = { x: g.tx, y: g.ty }, best = 99;
      for (let ty = 0; ty < g.world.h; ty++) for (let tx = 0; tx < g.world.w; tx++) { const q = Math.hypot(tx - g.world.drops[0].x, ty - g.world.drops[0].y); if (g.tileAt(tx, ty) === where && q < best) { best = q; spot = { x: tx, y: ty }; } }
      when(g, d, sunTimes(d).rise - 0.6); at(g, spot.x, spot.y);
      if (roof) g.s.structures.push({ id: 9, type: 'cabin', x: spot.x, y: spot.y, progress: 9999, built: true, fuel: 0, lastCheck: 0 });
      const n = g.s.log.length;
      for (let i = 0; i < 120; i++) { g.s.survivor.core = 98; g.step(1, asleep); }
      const line = said(g, n).find((t) => /[Rr]avens/.test(t));
      if (line) { const dx = y.x - spot.x, dy = y.y - spot.y; if (Math.abs(dx) > 2 * Math.abs(dy)) expect(line).toMatch(dx > 0 ? /east/ : /west/); }
      return line;
    };
    expect(dawn(Tile.Water)).toBeTruthy(); expect(dawn(Tile.Water)).not.toMatch(/door/);
    for (const seed of ['r1', 'r2', 'r3', 'r4']) expect(dawn(Tile.Water, false, false, seed)).not.toMatch(/again/); // the first time you see them
    expect(dawn(Tile.Sand, true)).toMatch(/door/); // a camp on the shore: most of a winter's first light is spent there
    expect(dawn(Tile.Sand, true, true)).toBeFalsy();
    expect(dawn(Tile.Forest)).toBeFalsy();
  });

  it('a trodden trail is easy going, and is told once; so is the yard when you come to it', () => {
    const g = campOn(55, 12), day = plainDay(g, 55), y = yardOf(g)!, trail = y.trails.find((t) => t.length > 8)!;
    when(g, day, 11);
    const end = trail[trail.length - 1];
    expect(packed(g, end.x, end.y)).toBe(true);
    let n = g.s.log.length;
    step(g, end.x, end.y); step(g, trail[trail.length - 2].x, trail[trail.length - 2].y);
    expect(said(g, n).filter((t) => /trench|trodden/.test(t)).length).toBe(1);
    n = g.s.log.length;
    for (const p of [...trail].reverse()) step(g, p.x, p.y);
    step(g, y.x, y.y);
    expect(said(g, n).filter((t) => /wintering/.test(t)).length).toBe(1);
    expect(g.s.yard!.found).toBe(day); 
    n = g.s.log.length; g.s.tracks = null; step(g, y.x, y.y); expect(said(g, n)).toEqual([]); // no "fresh deer tracks" on top of it
    when(g, 45, 12); expect(packed(g, end.x, end.y)).toBe(false); // there was no trail before the deep snow
  });

  it('settles only while you stay near, through a reload, and hears you again when you come back', () => {
    let g = campOn(55, 12); const day = plainDay(g, 55), y = yardOf(g)!;
    when(g, day, 14); step(g, y.x, y.y); const came = g.s.minute;
    expect(g.s.yard!.heard).toBe(came);
    g.s.minute += 300; step(g, y.x + 1, y.y); expect(g.s.yard!.heard).toBe(came);
    g = new Game(JSON.parse(JSON.stringify(g.s)));
    g.s.minute += 60; step(g, y.x, y.y); expect(g.s.yard!.heard).toBe(came);
    at(g, y.x, y.y + B.YARD_NEAR + 3 < g.world.h ? y.y + B.YARD_NEAR + 3 : y.y - B.YARD_NEAR - 3); g.enterTile(g.tx, g.ty);
    g.s.minute += 60; step(g, y.x, y.y); expect(g.s.yard!.heard).toBe(g.s.minute);
  });

  it('a run saved on older rules, camped right in it, does not start with settled moose', () => {
    const g = campOn(60, 12), y = yardOf(g)!; at(g, y.x, y.y);
    expect(g.s.yard).toBeUndefined(); expect(huntOdds(g, 'bow').yard).toBe('wary');
    expect(FOG_CHUNK).toBe(4);
  });
});
