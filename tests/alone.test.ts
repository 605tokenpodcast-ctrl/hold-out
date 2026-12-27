import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import * as ALONE from '../src/sim/alone';
import { Tile } from '../src/sim/world';
import { at, campOn, job, said, when } from './winter-camp';

/** #286 dreams of food and home, #287 your face in the water, #288 a word that won't come. Things you notice, and nothing else. */
const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'snare', 'tarp', 'paracord', 'bag', 'salt'];
const thin = (g: Game, share: number) => { g.s.survivor.weight = g.s.survivor.startWeight * (1 - share); };
const DREAMS: string[] = [...ALONE.FOOD_DREAMS, ...ALONE.HOME_DREAMS];
const all = [...DREAMS, ...ALONE.WORDS, ...Object.values(ALONE.FACES).flat(), ...ALONE.FACE_AGAIN];

describe('#286 dreams', () => {
  /** Sleeps every night from one day to another, well fed and warm, and says what was dreamed when. */
  const nights = (from: number, to: number, seed: string, share = 0) => {
    const g = campOn(from, 22, { kit: KIT, seed }), out: { day: number; text: string }[] = [];
    for (let d = from; d <= to; d++) { when(g, d, 22); thin(g, share); g.s.structures[1].fuel = 700; g.s.log.length = 0; g.sleepAction().run(); for (const t of said(g)) if (DREAMS.includes(t)) out.push({ day: d, text: t }); }
    return out;
  };
  it('come now and then in deep winter, never the same one twice, and never two nights close together', () => {
    let count = 0;
    for (const seed of ['a', 'b', 'c', 'd']) {
      const got = nights(42, 90, seed); count += got.length;
      expect(got.length, seed).toBeGreaterThanOrEqual(2); expect(got.length, seed).toBeLessThanOrEqual(8); expect(new Set(got.map((x) => x.text)).size).toBe(got.length);
      for (let i = 1; i < got.length; i++) expect(got[i].day - got[i - 1].day).toBeGreaterThanOrEqual(5);
    }
    expect(count / 4).toBeLessThan(7);
  });
  it('not in the first weeks, unless hunger has come first', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) expect(nights(2, 38, seed)).toEqual([]);
    expect(['a', 'b', 'c', 'd'].flatMap((s) => nights(24, 39, s, 0.13)).length).toBeGreaterThan(1);
  });
  it('are of food when you are starving', () => {
    const got = ['a', 'b', 'c', 'd', 'e'].flatMap((s) => nights(45, 80, s, 0.16)); expect(got.length).toBeGreaterThan(5); expect(got.filter((x) => (ALONE.FOOD_DREAMS as readonly string[]).includes(x.text)).length / got.length).toBeGreaterThan(0.6);
    const fed = ['a', 'b', 'c', 'd', 'e'].flatMap((s) => nights(45, 80, s, 0)); expect(fed.some((x) => (ALONE.HOME_DREAMS as readonly string[]).includes(x.text))).toBe(true);
  });
  it('keep quiet on a morning with something else to say, however long the log has grown', () => {
    const mornings = (full: boolean, sour: boolean) => {
      const g = campOn(42, 22, { kit: KIT, seed: 'a' }); let dreamt = 0, smoky = 0;
      for (let d = 42; d <= 90; d++) {
        when(g, d, 22); g.s.structures[1].fuel = 700; Object.assign(g.s.structures[0], { built: true, wear: 0 }); g.s.log = Array.from({ length: full ? 200 : 0 }, () => ({ minute: 0, text: 'An old line.' })); // (only the last 200 are kept)
        if (sour) { g.s.structures[0].doorShut = true; g.s.structures[0].stale = 1; g.s.survivor.warned.thick = false; }
        g.sleepAction().run(); const now = said(g).filter((t) => t !== 'An old line.'); if (sour && /smok|soot/.test(now.join(' '))) smoky++; if (now.some((t) => DREAMS.includes(t))) dreamt++;
      }
      if (sour) expect(smoky).toBeGreaterThan(40);
      return dreamt;
    };
    expect(mornings(false, false)).toBeGreaterThan(1); expect(mornings(true, false)).toBe(mornings(false, false));
    expect(mornings(false, true)).toBe(0); expect(mornings(true, true)).toBe(0);
  });
  it('change nothing in you, and a nap or a broken night has none', () => {
    const g = campOn(60, 22, { kit: KIT }); let dreamt = 0;
    for (let d = 60; d < 90; d++) { when(g, d, 13); const b = JSON.stringify([g.s.survivor, g.s.gear, g.s.inv]); if (ALONE.dream(g, 500, true)) { dreamt++; expect(JSON.stringify([g.s.survivor, g.s.gear, g.s.inv])).toBe(b); } }
    expect(dreamt).toBeGreaterThan(1);
    const h = campOn(60, 22, { kit: KIT }); for (let d = 60; d < 90; d++) { when(h, d, 13); expect(ALONE.dream(h, 500, false)).toBe(false); expect(ALONE.dream(h, 60, true)).toBe(false); }
  });
});

describe('#287 your face in the water', () => {
  /** By the water, thinner than you were: at the lake before it freezes, or over a hole in the ice. */
  const shore = (day: number, share: number, hour = 12) => {
    const g = campOn(day, hour, { kit: KIT, seed: 'far' }), d = g.world.drops[0]; thin(g, share);
    outer: for (let r = 1; r < 60; r++) for (let y = d.y - r; y <= d.y + r; y++) for (let x = d.x - r; x <= d.x + r; x++) if (g.canWalk(x, y) && g.tileAt(x, y) !== Tile.Creek) { at(g, x, y); if (job(g, 'fill') && !g.shelterHere()) break outer; }
    Object.defineProperty(g, 'climate', { get: () => ({ weather: 'clear', high: 20, low: 0 }), configurable: true }); return g;
  };
  const faces = [...Object.values(ALONE.FACES).flat(), ...ALONE.FACE_AGAIN] as string[], seen = (g: Game) => said(g).filter((t) => faces.includes(t));
  it('is there when you drink or fill your pot, once you have been out for weeks and thinned out, and only the once', () => {
    for (const id of ['drink-raw', 'fill']) { const g = shore(23, 0.12); job(g, id)!.run(); expect(seen(g).length, id).toBe(1); g.s.inv.lakewater = 0; job(g, id)!.run(); job(g, 'fill')!.run(); expect(seen(g).length, id).toBe(1); }
  });
  it('is there if you just stand by the water a while', () => { const g = shore(23, 0.12); for (let i = 0; i < 5; i++) g.realTick(1, false); expect(seen(g).length).toBe(1); });
  it('says nothing to someone who has kept their weight, or in the first weeks, in the dark, or in wind and rain', () => {
    const quiet = (g: Game) => { job(g, 'drink-raw')!.run(); for (let i = 0; i < 5; i++) g.realTick(1, false); return seen(g); };
    expect(quiet(shore(23, 0.03))).toEqual([]); expect(quiet(shore(6, 0.12))).toEqual([]); expect(quiet(shore(23, 0.12, 23))).toEqual([]);
    const g = shore(23, 0.12); Object.defineProperty(g, 'climate', { get: () => ({ weather: 'wind', high: 20, low: 0 }), configurable: true }); expect(quiet(g)).toEqual([]);
  });
  it('looks up out of a hole in the ice as well, and later on there is less of it', () => {
    const g = campOn(40, 12, { kit: KIT }); thin(g, 0.12); Object.defineProperty(g, 'climate', { get: () => ({ weather: 'clear', high: 0, low: -20 }) });
    const d = g.world.drops[0]; let best = { x: 0, y: 0 }, far = Infinity; for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) { const q = Math.hypot(x - d.x, y - d.y); if (q < far && g.tileAt(x, y) === Tile.Deep) { best = { x, y }; far = q; } }
    at(g, best.x, best.y); job(g, 'icehole')!.run(); job(g, 'drink-raw')!.run(); g.s.survivor.illnessMin = 0; expect(seen(g).length).toBe(1); expect(ALONE.FACES.hole as readonly string[]).toContain(seen(g)[0]);
    thin(g, 0.2); job(g, 'drink-raw')!.run(); expect(seen(g).length).toBe(2); expect(ALONE.FACE_AGAIN as readonly string[]).toContain(seen(g)[1]); job(g, 'drink-raw')!.run(); expect(seen(g).length).toBe(2);
  });
  it('costs you nothing', () => { const a = shore(23, 0.12), b = shore(23, 0.12); b.s.survivor.warned.face = true; for (const g of [a, b]) job(g, 'fill')!.run(); delete a.s.survivor.warned.face; delete b.s.survivor.warned.face; expect(a.s.survivor).toEqual(b.s.survivor); });
});

describe('#288 a word that won\'t come', () => {
  /** Quiet days in camp, sitting by the fire from noon to nine. */
  const days = (from: number, to: number, seed: string, more?: (g: Game) => void) => {
    const g = campOn(from, 12, { kit: KIT, seed }), out: { day: number; text: string }[] = [];
    for (let d = from; d <= to; d++) { when(g, d, 12); g.s.structures[1].fuel = 720; more?.(g); g.s.log.length = 0; for (let i = 0; i < 540; i++) g.realTick(1, false); for (const t of said(g)) if ((ALONE.WORDS as readonly string[]).includes(t)) out.push({ day: d, text: t }); }
    return out;
  };
  it('comes to you late in a long run, once or twice and never the same', () => {
    let some = 0;
    for (const seed of ['a', 'b', 'c']) { const got = days(45, 90, seed); some += got.length; expect(got.length, seed).toBeLessThanOrEqual(2); if (got.length === 2) { expect(got[1].text).not.toBe(got[0].text); expect(got[1].day - got[0].day).toBeGreaterThanOrEqual(12); } }
    expect(some).toBeGreaterThanOrEqual(3);
  }, 30_000);
  it('not before six weeks or so', () => { for (const seed of ['a', 'b']) expect(days(20, 43, seed)).toEqual([]); }, 30_000);
  it('sooner when you are low', () => {
    const first = (morale: number) => ['a', 'b', 'c', 'd', 'e', 'f'].map((s) => days(45, 60, s, (g) => { g.s.survivor.morale = morale; })[0]?.day ?? 61).reduce((a, b) => a + b, 0);
    expect(first(30)).toBeLessThan(first(80));
  }, 30_000);
});

it('none of it has a number in it, or tells you what to do, or repeats a line', () => {
  expect(new Set(all).size).toBe(all.length);
  for (const l of all) { expect(l).not.toMatch(/\d|morale|calorie/i); expect(l).toMatch(/[.?]$/); expect(l.length).toBeLessThan(230); }
});
it('what has been said is kept with the run', () => {
  const g = campOn(60, 13, { kit: KIT }); for (let d = 60; d < 80; d++) { when(g, d, 13); ALONE.dream(g, 500, true); } expect((g.s.alone?.food ?? 0) + (g.s.alone?.home ?? 0)).toBeGreaterThan(0);
  const h = new Game(JSON.parse(JSON.stringify(g.s))); expect(h.s.alone).toEqual(g.s.alone);
});
