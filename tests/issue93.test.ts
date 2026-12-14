// #93: the bear as a dark shape at the treeline when camp smells of fresh food at night. The sim's
// conditions are pulled out into bearDrawn() (no change to any result); the shape only reads them,
// and is placed by hash just past the light, behind a trunk.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, type Structure } from '../src/sim/state';
import { Rng } from '../src/sim/rng';
import { bearDrawn, bearSmell, perishableKcal } from '../src/sim/wildlife';
import * as B from '../src/sim/balance';
import { Tile } from '../src/sim/world';
import { BEAR_DARK, bearHold, bearNight, bearSpot, bearWait, nightOf } from '../src/game/bear-look';

const game = (seed = 'b93') => new Game(newGame(seed, 0, ['bag', 'pemmican']));
let nextId = 900;
const put = (g: Game, type: Structure['type'], x: number, y: number, extra: Partial<Structure> = {}): Structure => {
  const st = { id: nextId++, type, x, y, progress: 0, built: true, fuel: 0, lastCheck: 0, ...extra } as Structure;
  g.s.structures.push(st);
  return st;
};

/** The night check's bear conditions as they were written inline before #93. */
function oldRule(g: Game, cc = g.s.carcass): boolean {
  const day = g.day;
  const perishable = perishableKcal(g.s.inv);
  const cache = g.s.structures.find((st) => st.type === 'cache' && st.built && Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y) <= B.CACHE_REACH);
  const nearKill = cc && Math.hypot(cc.x - g.s.x, cc.y - g.s.y) < 10 ? cc.kcal * 0.5 : 0;
  const smell = perishable + nearKill;
  const music = g.s.musicAt !== undefined && g.s.minute - g.s.musicAt < B.MUSIC_BEAR_MIN;
  return day < 26 && smell > 700 && !cache && !music;
}

describe('#93 bearDrawn: the sim conditions, pulled out unchanged', () => {
  it('agrees with the old inline rule on thousands of random camps', () => {
    const r = new Rng(9393);
    const g = game();
    let yes = 0;
    for (let i = 0; i < 4000; i++) {
      g.s.minute = r.int(0, 40) * 1440 + r.int(0, 1439);
      g.s.inv = { fish_raw: r.int(0, 600), meat_cooked: r.chance(0.5) ? r.int(0, 900) : 0, fat: r.int(0, 200), pemmican: r.int(0, 800) };
      g.s.structures = [];
      if (r.chance(0.3)) put(g, 'cache', Math.floor(g.s.x) + r.int(-20, 20), Math.floor(g.s.y) + r.int(-20, 20), { built: r.chance(0.8) });
      g.s.musicAt = r.chance(0.3) ? g.s.minute - r.int(0, 1500) : undefined;
      g.s.carcass = r.chance(0.4) ? { x: Math.floor(g.s.x) + r.int(-14, 14), y: Math.floor(g.s.y) + r.int(-14, 14), kcal: r.int(100, 6000), kind: 'moose' } : null;
      const now = bearDrawn(g);
      expect(now).toBe(oldRule(g));
      if (now) yes++;
      // The night passes the kill as it found it, even if scavengers just finished it.
      const cc = g.s.carcass ?? { x: Math.floor(g.s.x), y: Math.floor(g.s.y), kcal: r.int(100, 499), kind: 'deer' };
      expect(bearDrawn(g, cc)).toBe(oldRule(g, cc));
      expect(bearSmell(g, cc)).toBeGreaterThanOrEqual(perishableKcal(g.s.inv));
    }
    expect(yes).toBeGreaterThan(200);
  });

  it('is off with a cache in reach, cured food only, the harmonica this evening, or from day 26', () => {
    const g = game();
    g.s.minute = 5 * 1440 + 22 * 60;
    g.s.inv = { fish_raw: 900 };
    expect(bearDrawn(g)).toBe(true);
    const cache = put(g, 'cache', Math.floor(g.s.x) + 2, Math.floor(g.s.y));
    expect(bearDrawn(g)).toBe(false);
    g.s.structures.splice(g.s.structures.indexOf(cache), 1);
    g.s.inv = { fish_dried: 3000, meat_dried: 3000 };
    expect(bearDrawn(g)).toBe(false);
    g.s.inv = { fish_raw: 900 };
    g.s.musicAt = g.s.minute - 60;
    expect(bearDrawn(g)).toBe(false);
    g.s.musicAt = undefined;
    g.s.minute = 26 * 1440 + 22 * 60;
    expect(g.day).toBe(27);
    expect(bearDrawn(g)).toBe(false);
  });
});

describe('#93 where and when the shape shows', () => {
  const g = game('bear-camp');
  const w = g.world;
  const trees = new Set(w.objects.filter((o) => o.type === 'spruce' || o.type === 'birch' || o.type === 'snag').map((o) => o.y * w.w + o.x));
  const hasTree = (x: number, y: number) => trees.has(y * w.w + x);
  // Camps on land with timber round them, spread over the map.
  const camps: [number, number][] = [];
  for (let y = 12; y < w.h - 12; y += 11) for (let x = 12; x < w.w - 12; x += 11) {
    const t = w.tiles[y * w.w + x];
    if ((t === Tile.Meadow || t === Tile.Forest) && !hasTree(x, y)) camps.push([x + 0.5, y + 0.5]);
  }

  it('stands 1-2 tiles past the light, never nearer you than its edge, behind a trunk, the same each time', () => {
    let found = 0;
    for (const [px, py] of camps) for (const light of [3.6, 5, 6.9]) for (const night of [1, 2, 3]) {
      const fx = px + 1, fy = py; // the fire a step east of you
      const s = bearSpot(w, fx, fy, light, px, py, 77, night, { hasTree });
      if (!s) continue;
      found++;
      const d = Math.hypot(s.x + 0.5 - fx, s.y + 0.5 - fy);
      expect(d).toBeGreaterThanOrEqual(light + 1); expect(d).toBeLessThanOrEqual(light + 2.2);
      expect(Math.hypot(s.x + 0.5 - px, s.y + 0.5 - py)).toBeGreaterThanOrEqual(light + 0.5);
      expect(hasTree(s.x, s.y)).toBe(false);
      expect(hasTree(s.x, s.y + 1)).toBe(true);
      expect([Tile.Sand, Tile.Meadow, Tile.Forest, Tile.Bog]).toContain(w.tiles[s.y * w.w + s.x]);
      expect(bearSpot(w, fx, fy, light, px, py, 77, night, { hasTree })).toEqual(s);
    }
    expect(found).toBeGreaterThan(camps.length);
  });

  it('never shows out in the open with no trunk to stand behind', () => {
    const [px, py] = camps[0]!;
    expect(bearSpot(w, px, py, 5, px, py, 1, 1, { hasTree: () => false })).toBeNull();
  });

  it('shows within a few nights at a smelly camp on a test seed, at most once a night, only in the dark', () => {
    const seed = g.s.seed;
    const nights = Array.from({ length: 25 }, (_, i) => i + 1).filter((n) => bearNight(seed, n));
    expect(nights[0]).toBeLessThanOrEqual(3);
    expect(nights.length).toBeGreaterThan(8); expect(nights.length).toBeLessThan(22);
    for (let n = 1; n < 40; n++) {
      expect(bearWait(seed, n)).toBeGreaterThanOrEqual(15); expect(bearWait(seed, n)).toBeLessThanOrEqual(50);
      expect(bearHold(seed, n)).toBeGreaterThanOrEqual(5); expect(bearHold(seed, n)).toBeLessThanOrEqual(8);
    }
    // After midnight still counts as the evening's night, so it can't show twice across midnight.
    expect(nightOf(6, 23)).toBe(6); expect(nightOf(7, 2)).toBe(6); expect(nightOf(7, 20)).toBe(7);
    expect(BEAR_DARK).toBeGreaterThanOrEqual(0.6);
  });
});
