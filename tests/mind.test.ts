import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { finishBuild } from '../src/sim/camp';
import { medicalCheckin } from '../src/sim/medical';
import { countryNew, dayEnds, daysShut, shutIn, wear } from '../src/sim/mind';
import * as B from '../src/sim/balance';
import { at, campOn, job, put, said, step, when } from './winter-camp';

/** Deep winter, step 3 (owner, Dec 26): days that never leave camp wear on you, and going out is what cures it. */

/** The night at home, then a day of it by the fire or wherever `day` takes you, to the stroke of the next midnight. */
function days(g: Game, n: number, day?: (g: Game) => void) {
  const home = { x: g.tx, y: g.ty };
  for (let k = 0; k < n; k++) {
    const v = g.s.survivor; Object.assign(v, { core: 98.6, hydration: 90, stomach: 3000, fatigue: 5, wetness: 0, cut: -1, illnessMin: 0 });
    for (const st of g.s.structures) if (st.type === 'campfire') st.fuel = 5000;
    g.s.nextCheckinDay = 999; g.s.checkinAt = 0; g.s.frostbite = 0;
    day?.(g);
    at(g, home.x, home.y);
    const d = g.day; for (let n = 0; g.day === d; n++) { if (g.s.exit || n > 1500) throw new Error(`stuck on day ${d}: ${g.s.exit?.reason}`); g.realTick(1, false); }
  }
}
/** What midnight takes after so many days in a row, by itself. */
function taken(g: Game, n: number): number[] {
  return Array.from({ length: n }, () => { g.s.survivor.morale = 90; dayEnds(g, g.day); return 90 - g.s.survivor.morale; });
}
/** A walk to a tile this far from home, and `minutes` there. */
const out = (tiles: number, minutes: number) => (g: Game) => {
  const x = g.tx, y = g.ty, far = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a * tiles, y + b * tiles]).find(([a, b]) => g.inBounds(a, b))!;
  at(g, far[0], far[1]); g.realTick(minutes, false);
};
const fresh = (day = B.MIND_FROM) => campOn(day, 0.1);

describe('days that never leave camp', () => {
  it('wear on you a little more each day, after the first few in a row, and only so far', () => {
    for (let n = 0; n <= B.MIND_FREE; n++) expect(wear(n)).toBe(0);
    for (let n = B.MIND_FREE + 1; n < 40; n++) { expect(wear(n)).toBeGreaterThan(0); expect(wear(n)).toBeGreaterThanOrEqual(wear(n - 1)); expect(wear(n)).toBeLessThanOrEqual(B.MIND_MOST); }
    const g = fresh();
    expect(taken(g, 6)).toEqual([1, 2, 3, 4, 5, 6].map(wear)); expect(daysShut(g)).toBe(6);
    const k = fresh(); days(k, 6); expect(daysShut(k)).toBe(6); // the days themselves count it
  });
  it('do nothing before then: autumn and the freeze-up have troubles of their own', () => {
    const g = fresh(B.MIND_FROM - 8);
    expect(taken(g, 1)).toEqual([0]); days(g, 7); expect(daysShut(g)).toBe(0); expect(said(g).some((t) => /walls/.test(t))).toBe(false);
  });
  it('say so, in words, with what would help, and not every night', () => {
    const g = fresh(); g.s.survivor.morale = 100; days(g, 14);
    const lines = said(g).filter((t) => /walls|camp|out there|kettle|pacing/i.test(t) && !/^Day/.test(t));
    expect(lines.length).toBeGreaterThanOrEqual(3); expect(lines.length).toBeLessThanOrEqual(7);
    expect(new Set(lines).size).toBe(lines.length); expect(lines.join(' ')).not.toMatch(/\d/); expect(lines[0]).toMatch(/out of sight/i);
  });
  it('count for a player who has the fire, the cards and the harmonica: nothing at camp makes up for it', () => {
    const g = fresh(); days(g, 5, (k) => { for (const id of ['harmonica', 'cards', 'write', 'carve']) job(k, id)?.run(); });
    expect(daysShut(g)).toBe(5);
  });
});

describe('a day out', () => {
  it('breaks the run: an hour out of sight of camp', () => {
    const g = fresh(); days(g, 5); const n = g.s.log.length;
    days(g, 1, out(B.MIND_FAR + 3, B.MIND_TRIP + 1));
    expect(daysShut(g)).toBe(0); expect(said(g, n).some((t) => /camp/.test(t) && /head|breathe|chest|sky/.test(t))).toBe(true);
    expect(taken(g, 2)).toEqual([0, 0]); // and you have days in hand again
  });
  it('is no stroll round the woodpile, and no quick dash there and back', () => {
    const near = fresh(); days(near, 4, out(B.MIND_FAR - 2, 200)); expect(daysShut(near)).toBe(4);
    const dash = fresh(); days(dash, 4, out(B.MIND_FAR + 3, B.MIND_TRIP / 2)); expect(daysShut(dash)).toBe(4);
  });
  it('adds up over the day, but not from one day to the next, and never in your sleep', () => {
    const g = fresh(); const half = out(B.MIND_FAR + 3, B.MIND_TRIP / 2 + 1);
    days(g, 1, (k) => { const x = k.tx, y = k.ty; half(k); at(k, x, y); k.realTick(30, false); half(k); }); expect(daysShut(g)).toBe(0);
    days(g, 2, half); expect(daysShut(g)).toBe(2);
    const z = fresh(); days(z, 1, (k) => { at(k, k.tx + (k.inBounds(k.tx + 20, k.ty) ? 20 : -20), k.ty); when(k, B.MIND_FROM, 12); k.advance(240, 1, true); }); expect(daysShut(z)).toBe(1);
  });
  it('is measured from where you slept: a night out by the yard, and the way home from it, are both days out', () => {
    const g = fresh(), home = { x: g.tx, y: g.ty }, x = g.inBounds(home.x + 30, home.y) ? home.x + 30 : home.x - 30;
    when(g, B.MIND_FROM, 15); at(g, x, home.y); g.realTick(B.MIND_TRIP + 5, false); put(g, 'quinzhee', x, home.y, { vented: true });
    expect(g.s.dayFlags.got).toBe('trip'); g.s.minute += 180; Object.assign(g.s.survivor, { core: 98.6, fatigue: 60 }); g.sleepAction().run(); expect(g.day).toBe(B.MIND_FROM + 1); expect(daysShut(g)).toBe(0);
    at(g, x, home.y); g.realTick(200, false); expect(g.s.dayFlags.got).toBeUndefined(); // still by the snow shelter
    at(g, home.x, home.y); g.realTick(B.MIND_TRIP + 1, false); expect(g.s.dayFlags.got).toBe('trip');
  });
});

describe('new country', () => {
  const walk = (g: Game, x0: number, x1: number, y: number) => { for (let x = x0; x !== x1; x += Math.sign(x1 - x0)) step(g, x, y); };
  const long = (g: Game) => { const x = g.tx, y = g.ty, w = g.inBounds(x + 60, y) ? 1 : -1; walk(g, x, x + 58 * w, y); return { x, y, w }; };
  it('lifts you by itself, once a day, and breaks the run', () => {
    const g = fresh(); days(g, 5); g.s.survivor.morale = 40; const n = g.s.log.length; when(g, g.day, 12); g.s.survivor.morale = 40;
    const { x, y, w } = long(g);
    expect(g.s.survivor.morale).toBeCloseTo(40 + B.MIND_NEW_MORALE, 0); expect(g.s.dayFlags.got).toBe('country'); expect(shutIn(g)).toBe(0);
    expect(said(g, n).filter((t) => /never/.test(t))).toHaveLength(1); expect(g.s.dayFlags.events).toContain('walked new country');
    // The same ground tomorrow is no news.
    when(g, g.day + 1, 12); g.s.survivor.morale = 40; at(g, x, y); walk(g, x, x + 58 * w, y); expect(g.s.survivor.morale).toBeCloseTo(40, 0); expect(g.s.dayFlags.got).toBeUndefined();
  });
  it('is ground you had not walked before, whenever that was, and a way off from your bed', () => {
    const g = campOn(20, 12); long(g); const back = { x: g.tx, y: g.ty };
    when(g, B.MIND_FROM, 12); at(g, back.x, back.y); expect(g.s.mind!.been).toMatch(/1/);
    const h = campOn(B.MIND_FROM, 12), y = h.ty; for (let r = 1; r < 10; r++) for (const s of [-1, 1]) if (h.inBounds(h.tx, y + r * s)) step(h, h.world.drops[0].x, y + r * s);
    expect(h.s.dayFlags.got).toBeUndefined();
    const walked = g.s.mind!.been; g.s.survivor.morale = 40; const { x, y: yy, w } = { x: g.world.drops[0].x, y: g.world.drops[0].y, w: g.inBounds(g.world.drops[0].x + 60, g.world.drops[0].y) ? 1 : -1 };
    walk(g, x, x + 58 * w, yy); expect(g.s.mind!.been).toBe(walked); expect(g.s.survivor.morale).toBeCloseTo(40, 0);
  });
  it('goes by where you have walked, never by what you have seen: loading a save shows you more, and a replay has no loads', () => {
    const g = campOn(B.MIND_FROM, 12); g.s.explored = '1'.repeat(g.s.explored!.length);
    long(g); expect(g.s.dayFlags.got).toBe('country');
  });
  it('in a run saved before this, all it had seen counts as walked', () => {
    const g = campOn(B.MIND_FROM, 12); delete g.s.mind; g.s.explored = '1'.repeat(g.s.explored!.length);
    const k = new Game(JSON.parse(JSON.stringify(g.s))); const from = long(k);
    expect(countryNew(k)).toBe(0); expect(k.s.dayFlags.got).toBeUndefined(); at(k, from.x, from.y); days(k, 3); expect(daysShut(k)).toBe(3);
  });
});

describe('finished work', () => {
  it('breaks the run: a shelter or a cache, a carved piece, the toboggan', () => {
    const g = fresh(); days(g, 4);
    finishBuild(g, put(g, 'cache', g.tx - 1, g.ty, { built: false })); expect(g.s.dayFlags.got).toBe('work'); days(g, 1); expect(daysShut(g)).toBe(0);
    const c = campOn(B.MIND_FROM + 1, 18); c.s.inv.stick = 9; c.s.carving = { piece: 'figure', evenings: 1 }; c.s.mind!.shut = 4; job(c, 'carve')!.run(); expect(c.s.carved).toEqual(['figure']); expect(c.s.dayFlags.got).toBe('work');
    const t = campOn(B.MIND_FROM + 1, 17.5); Object.assign(t.s.inv, { stick: 20, cordage: 10, log: 9, bark: 9 }); t.s.sled = B.SLED_EVENINGS - 1; job(t, 'toboggan')!.run(); expect(t.s.dayFlags.got).toBe('work');
  });
  it('but not a snare, a cairn or a rack, nor an evening on something you have not finished', () => {
    const g = fresh(); for (const k of ['snare', 'cairn', 'rack'] as const) finishBuild(g, put(g, k, g.tx - 2, g.ty, { built: false })); expect(g.s.dayFlags.got).toBeUndefined();
    const c = campOn(B.MIND_FROM + 1, 18); c.s.inv.stick = 9; job(c, 'carve')!.run(); expect(c.s.dayFlags.got).toBeUndefined();
  });
});

describe('the medics', () => {
  const visit = (shut: number, morale = 60) => { const g = campOn(B.MIND_FROM + 10, 12); g.s.mind!.shut = shut; g.s.survivor.morale = morale; const n = g.s.log.length; medicalCheckin(g); return { g, words: said(g, n).join(' ') }; };
  it('see it on you and tell you to get out, and it is only advice', () => {
    const { g, words } = visit(B.MIND_SEEN); expect(words).toMatch(/Vitals look okay/); expect(words).toMatch(/out of sight of camp/); expect(g.s.survivor.warned.checkin).toBe(false);
    expect(visit(B.MIND_SEEN - 1).words).not.toMatch(/out of sight/);
  });
  it('and spirits it has worn down to nothing are the flag they always were', () => { expect(visit(12, 10).words).toMatch(/don't (seem|sound) like yourself/); });
});

describe('how far gone you are, for the picture and the sound', () => {
  it('grows by the day and lets go the moment you are out', () => {
    const g = fresh(); expect(shutIn(g)).toBe(0); const at0: number[] = [];
    for (let k = 0; k < 12; k++) { days(g, 1); at0.push(shutIn(g)); }
    expect(at0[1]).toBe(0); expect(at0[4]).toBeGreaterThan(0); expect([...at0].sort((a, b) => a - b)).toEqual(at0); expect(at0[11]).toBe(1);
    out(B.MIND_FAR + 3, B.MIND_TRIP + 1)(g); expect(shutIn(g)).toBe(0);
  });
});

describe('the weeks alone', () => {
  it('go on being marked past the first month', () => {
    for (const [day, words] of [[42, /Six weeks/], [60, /Two months/], [90, /Three months/]] as const) { const g = campOn(day - 1, 23.9); g.realTick(10, false); expect(said(g).some((t) => words.test(t))).toBe(true); expect(g.s.journal.some((j) => words.test(j.text))).toBe(true); }
  });
});
