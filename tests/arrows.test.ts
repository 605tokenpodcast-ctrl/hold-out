/** #290: a quiver that empties, arrows you can lose, look for, and make. */
import { describe, expect, it } from 'vitest';
import * as B from '../src/sim/balance';
import { Tile } from '../src/sim/world';
import { at, campOn, ground, job, said, when } from './winter-camp';
import { hunt } from '../src/sim/wildlife';
import { missed, quiver, quiverWords, nock } from '../src/sim/arrows';
import { flight, loose, standAt, type Quarry, type Shot } from '../src/sim/hunting';
import type { Game } from '../src/sim/game';

const out = (day = 5) => { const g = campOn(day, 12), w = ground(g, Tile.Forest); at(g, w.x, w.y); for (const o of g.objectsNear(8)) if (o.type === 'rocks') g.s.objAmount[o.id] = 0; return g; };
const SURE = { big: 1, small: 0, tracks: true, light: '', noisy: false }, BIRD = { ...SURE, big: 0, small: 1 }, NONE = { ...SURE, big: 0 };
/** The same hunt over and over, each with its own luck. */
function many(n: number, odds: typeof SURE, set: (g: Game) => void = () => {}) {
  const g = out(); const got: Game['s']['gear'][] = []; let strays = 0, down = 0;
  for (let i = 0; i < n; i++) {
    Object.assign(g.s, { seed: 1000 + i, luck: {}, carcass: null, strays: [] }); Object.assign(g.s.gear, { arrows: B.QUIVER, rough: 0, heads: 0 }); g.s.survivor.morale = 90; set(g);
    const was = g.s.stats.gameCaught; hunt(g, 'bow', odds); got.push({ ...g.s.gear }); strays += g.s.strays!.length; if (g.s.stats.gameCaught > was) down++;
  }
  return { got, strays, down };
}
const craft = (g: Game, id: string) => g.craftOptions().find((a) => a.id === id);

describe('#290 arrows', () => {
  it('the bow comes with a quiverful, and nothing else does', () => {
    expect(out().s.gear.arrows).toBe(B.QUIVER); expect(campOn(5, 12, { kit: ['axe', 'slingshot'] }).s.gear.arrows).toBe(0);
  });

  it('one that kills is usually there to pull out again, and now and then snapped on bone', () => {
    const { got, strays, down } = many(400, SURE); expect(down).toBe(400); expect(strays).toBe(0);
    const lost = got.filter((q) => q.arrows === B.QUIVER - 1), heads = lost.filter((q) => q.heads === 1).length;
    expect(got.every((q) => q.arrows >= B.QUIVER - 1)).toBe(true); expect(lost.length / 400).toBeGreaterThan(0.08); expect(lost.length / 400).toBeLessThan(0.24);
    expect(heads).toBeGreaterThan(0); expect(heads).toBeLessThan(lost.length);
  });

  it('a hunt that brings nothing may have cost you one', () => {
    const { got, strays } = many(400, NONE); const gone = got.filter((q) => q.arrows < B.QUIVER).length;
    expect(gone / 400).toBeGreaterThan(0.33); expect(gone / 400).toBeLessThan(0.57); expect(strays).toBeGreaterThan(gone * 0.7); expect(strays).toBeLessThanOrEqual(gone);
  });

  it('on rock most of them snap', () => {
    const g = out(), r = ground(g, Tile.Rock, 24), roll = () => g.rng.next(); let snapped = 0; at(g, r.x, r.y);
    for (let i = 0; i < 300; i++) { g.s.strays = []; g.s.gear.arrows = 9; nock(g); missed(g, roll, false); if (!g.s.strays.length) snapped++; }
    expect(snapped / 300).toBeGreaterThan(0.5); expect(said(g).some((t) => /crack on the rock/.test(t))).toBe(true);
  });

  it('no arrows, no hunting with the bow', () => {
    const g = out(); expect(job(g, 'hunt')!.disabled).toBeUndefined(); g.s.gear.arrows = 0; expect(job(g, 'hunt')!.disabled).toBe('Your quiver is empty');
    g.s.gear.rough = 1; expect(job(g, 'hunt')!.disabled).toBeUndefined();
  });

  it('says so when they run low, and when they are gone', () => {
    const g = out(), roll = () => 0.99; g.s.gear.arrows = 3;
    nock(g); missed(g, roll, false); expect(said(g).at(-1)).toBe('Only a couple of arrows left in the quiver.');
    nock(g); missed(g, roll, false); nock(g); missed(g, roll, false); expect(said(g).at(-1)).toBe('The quiver is empty.');
    expect(said(g).some((t) => /\d/.test(t) && /arrow/.test(t))).toBe(false); // never a number (#84)
  });

  it('you can look for one: on bare ground you mostly find it, under deep snow mostly not, and in the end you give up', () => {
    const finds = (day: number, under: boolean) => {
      const g = out(day); let hit = 0;
      for (let i = 0; i < 200; i++) { g.s.strays = [{ x: g.tx, y: g.ty, tries: 0, ...(under ? { under: true as const } : {}) }]; g.s.gear.arrows = 0; when(g, day, 12); job(g, 'seek')!.run(); if (g.s.gear.arrows) hit++; }
      return hit / 200;
    };
    expect(finds(5, false)).toBeGreaterThan(0.6); const deep = finds(45, true); expect(deep).toBeGreaterThan(0.12); expect(deep).toBeLessThan(0.36);
    const g = out(45); g.s.strays = [{ x: g.tx, y: g.ty, tries: B.SEEK_TRIES - 1, under: true }]; let n = 0;
    while (g.s.gear.arrows === B.QUIVER && g.s.strays?.length && n++ < 9) job(g, 'seek')!.run();
    expect(g.s.strays).toHaveLength(0); expect(job(g, 'seek')).toBeUndefined();
  });

  it('snow comes down on what is lying out, and a search is only offered where you lost it', () => {
    const g = out(45); g.s.strays = [{ x: g.tx, y: g.ty, tries: 0 }]; at(g, g.tx + 9, g.ty); expect(job(g, 'seek')).toBeUndefined();
    for (let day = 45; day < 75 && !g.s.strays[0].under; day++) { g.s.minute = day * 1440 - 5; g.s.survivor.stomach = 3000; g.s.survivor.core = 98; g.advance(10, 1); }
    expect(g.s.strays[0].under).toBe(true);
  });

  it('birds give feathers if you have a bow, and out of them, pitch and sticks come rough arrows', () => {
    const g = out(); g.s.luck = {}; hunt(g, 'bow', BIRD); expect(g.count('feather')).toBe(B.FEATHERS);
    const s = campOn(5, 12, { kit: ['knife', 'slingshot'] }); hunt(s, 'sling', BIRD); expect(s.count('feather')).toBe(0);
    const c = campOn(5, 12); expect(craft(c, 'fletch')!.disabled).toMatch(/feathers/); Object.assign(c.s.inv, { feather: 4, pitch: 1, stick: 5 }); c.s.gear.arrows = 2;
    const slow = craft(c, 'fletch')!; expect(slow.disabled).toBeUndefined(); c.s.gear.heads = 2; const quick = craft(c, 'fletch')!; expect(quick.minutes).toBeLessThan(slow.minutes);
    const n = c.count('stick'); quick.run(); expect(c.s.gear).toMatchObject({ arrows: 2, rough: 2, heads: 0 }); expect(c.count('stick')).toBe(n - 2); expect(c.count('feather')).toBe(0); expect(quiver(c)).toBe(4);
    c.s.gear.arrows = B.QUIVER + 1; Object.assign(c.s.inv, { feather: 4, pitch: 1 }); expect(craft(c, 'fletch')!.disabled).toBe('The quiver is full');
  });

  it('your own are shot last, and miss more', () => {
    const good = many(300, SURE).down, rough = many(300, SURE, (g) => { g.s.gear.arrows = 0; g.s.gear.rough = 3; }).down;
    expect(good).toBe(300); expect(rough / 300).toBeGreaterThan(0.65); expect(rough / 300).toBeLessThan(0.85);
    const g = out(); g.s.gear.arrows = 1; g.s.gear.rough = 1; expect(nock(g)).toBe(false); expect(nock(g)).toBe(true);
  });

  describe('shot by hand', () => {
    const deer = (seed: number, more: Partial<Quarry> = {}): Quarry => ({ kind: 'deer', weapon: 'bow', seed, rest: 20, tries: 0, ...more });
    it('a miss costs an arrow and nobody finds it for you', () => {
      const g = out(); g.s.quarry = deer(7); const t = g.s.minute; expect(loose(g, [3000, 100, 15000, 0, -1])).toBe('miss');
      expect(quiver(g)).toBe(B.QUIVER - 1); expect(g.s.minute - t).toBeLessThanOrEqual(20); expect(said(g).some((x) => /find the arrow/.test(x))).toBe(false);
    });
    it('letting it go costs none', () => { const g = out(); g.s.quarry = deer(7); loose(g, null); expect(quiver(g)).toBe(B.QUIVER); });
    it('a bird will sit for a second arrow only if you have one', () => {
      const bird = (seed: number): Quarry => ({ ...deer(seed), kind: 'grouse' }), wide: Shot = [3000, 100, 9000, 0, -1];
      let seed = 1; const g = out(); for (; seed < 200; seed++) { g.s.quarry = bird(seed); g.s.gear.arrows = 9; if (loose(g, wide) === 'again') break; }
      expect(quiver(g)).toBe(8); g.s.gear.arrows = 1; g.s.strays = []; g.s.quarry = bird(seed); expect(loose(g, wide)).toBe('miss'); expect(g.s.quarry).toBeNull();
    });
    it('one of your own is slower, drops more and wanders', () => {
      const g = out(); g.s.gear.arrows = 0; g.s.gear.rough = 2; let off = 0, low = 0, late = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const q = deer(seed), r = { ...q, rough: true as const }, s = standAt(q, 2500).r > 0 ? ([2500, 100, 0, 0, -1] as Shot) : null, a = flight(q, s!), b = flight(r, s!);
        off = Math.max(off, Math.abs(b.u - a.u)); if (b.y < a.y) low++; if (b.ms > a.ms) late++;
      }
      expect(off).toBeGreaterThan(0.1); expect(off).toBeLessThan(0.45); expect(low).toBeGreaterThan(40); expect(late).toBe(60);
    });
  });
});

describe('what the pack says of the quiver', () => {
  const says = (arrows: number, rough = 0, heads = 0) => { const g = out(); Object.assign(g.s.gear, { arrows, rough, heads }); return quiverWords(g); };
  it('in words, never as a count (#84, #290)', () => {
    expect(says(9)).toBe('a full quiver');
    expect(says(5)).toBe('a half-empty quiver');
    expect(says(2)).toBe('a couple of arrows');
    expect(says(1)).toBe('one arrow');
    expect(says(0)).toBe('an empty quiver');
    for (let n = 0; n <= 12; n++) expect(says(n, n % 4, n % 3)).not.toMatch(/\d/);
  });
  it('and whose make they are', () => {
    expect(says(3, 2)).toBe('a half-empty quiver, some of it your own make');
    expect(says(0, 2)).toBe('a couple of arrows of your own make');
    expect(says(0, 0, 1)).toBe('an empty quiver, a saved broadhead');
    expect(says(9, 0, 2)).toBe('a full quiver, a few saved broadheads');
  });
});
