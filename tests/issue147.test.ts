import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import { snowCover } from '../src/sim/climate';
import * as B from '../src/sim/balance';
import { STRATEGY_KITS, walker } from './bot';

// #147: heavy and bulky loads take longer the further they have to come back to camp.
const mins = (g: Game, id: string) => g.actionsHere().find((a) => a.id === id && !a.disabled)?.minutes;

/** A fresh run stood by a spruce (walked there, so it replays). */
function atSpruce(seed: string) {
  const g = new Game(newGame(seed, 0, STRATEGY_KITS.trapper, 'You'));
  const go = walker(g);
  const trees = g.world.objects.filter((o) => o.type === 'spruce').sort((a, b) => Math.hypot(a.x - g.tx, a.y - g.ty) - Math.hypot(b.x - g.tx, b.y - g.ty));
  for (const o of trees.slice(0, 20)) if (go(o.x + 0.5, o.y + 0.5) && g.objectsNear().some((n) => n.type === 'spruce')) return g;
  throw new Error('no spruce');
}
/** A built camp piece `d` tiles east of you (west if east runs off the map). */
function camp(g: Game, type: Structure['type'], d: number): Structure {
  const x = g.tx + d < g.world.w ? g.tx + d : g.tx - d;
  const st: Structure = { id: g.s.nextStructId++, type, x, y: g.ty, progress: 999, built: true, fuel: type === 'campfire' ? 60 : 0, lastCheck: g.s.minute };
  g.s.structures.push(st);
  return st;
}
const dist = (g: Game, st: Structure) => Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y);

describe('#147 hauling back to camp', () => {
  it('no camp yet (day 1), or camp close by: no extra time', () => {
    const g = atSpruce('haul-a');
    const fell = mins(g, 'fell')!, boughs = mins(g, 'boughs')!;
    expect(g.haulMinutes('heavy')).toBe(0);
    camp(g, 'debris', 5);
    expect(g.haulMinutes('heavy')).toBe(0);
    expect(mins(g, 'fell')).toBe(fell);
    expect(mins(g, 'boughs')).toBe(boughs);
  });

  it('past the free radius, heavy loads gain more a tile than bulky ones; light jobs gain nothing', () => {
    const g = atSpruce('haul-b');
    const before = { fell: mins(g, 'fell')!, boughs: mins(g, 'boughs')!, pitch: mins(g, 'pitch'), chew: mins(g, 'chew'), blaze: mins(g, 'blaze') };
    const st = camp(g, 'debris', 20);
    const extra = dist(g, st) - B.HAUL_FREE_TILES;
    expect(g.haulMinutes('heavy')).toBe(Math.round(extra * B.HAUL_HEAVY_MIN));
    expect(g.haulMinutes('bulky')).toBe(Math.round(extra * B.HAUL_BULKY_MIN));
    expect(mins(g, 'fell')! - before.fell).toBeCloseTo(g.haulMinutes('heavy'), 0);
    expect(mins(g, 'boughs')! - before.boughs).toBeCloseTo(g.haulMinutes('bulky'), 0);
    expect(mins(g, 'pitch')).toBe(before.pitch);
    expect(mins(g, 'chew')).toBe(before.chew);
    expect(mins(g, 'blaze')).toBe(before.blaze);
  });

  it('measures to the nearest shelter, else the nearest fire', () => {
    const g = atSpruce('haul-c');
    const fire = camp(g, 'campfire', 30);
    expect(g.haulMinutes('heavy')).toBe(Math.round((dist(g, fire) - B.HAUL_FREE_TILES) * B.HAUL_HEAVY_MIN));
    const far = camp(g, 'aframe', 25);
    expect(g.haulAnchor()).toMatchObject({ x: far.x, y: far.y }); // a shelter beats a fire
    const near = camp(g, 'debris', 12);
    expect(g.haulAnchor()).toMatchObject({ x: near.x, y: near.y });
    expect(g.haulMinutes('heavy')).toBe(Math.round((dist(g, near) - B.HAUL_FREE_TILES) * B.HAUL_HEAVY_MIN));
    camp(g, 'campfire', 1); // a forward fire close by doesn't count while there's a shelter
    expect(g.haulAnchor()).toMatchObject({ x: near.x, y: near.y });
    const unbuilt = camp(g, 'leanto', 2); unbuilt.built = false; // a shelter still going up isn't camp yet
    expect(g.haulAnchor()).toMatchObject({ x: near.x, y: near.y });
  });

  it('deep snow makes it harder, and there is a cap however far it is', () => {
    const g = atSpruce('haul-d');
    camp(g, 'debris', 20);
    const fall = g.haulMinutes('heavy');
    let day = 1; while (snowCover(day) <= 0.6) day++;
    g.s.minute = START_MINUTE + (day + 2) * 1440;
    expect(g.haulMinutes('heavy')).toBe(Math.round(Math.min(B.HAUL_HEAVY_CAP, fall * B.HAUL_DEEP)));
    const h = atSpruce('haul-e');
    camp(h, 'debris', 120);
    expect(h.haulMinutes('heavy')).toBe(B.HAUL_HEAVY_CAP);
    expect(h.haulMinutes('bulky')).toBe(B.HAUL_BULKY_CAP);
  });

  it('a long haul says so in words when the job is done, never in minutes', () => {
    const g = atSpruce('haul-f');
    camp(g, 'debris', 20);
    const a = g.actionsHere().find((x) => x.id === 'fell' && !x.disabled)!;
    const m = g.s.minute;
    a.run();
    expect(g.s.minute - m).toBeGreaterThanOrEqual(a.minutes - 1);
    const lines = g.s.log.slice(-4).map((e) => e.text);
    expect(lines).toContain('A long drag getting it back to camp.');
    expect(a.label).not.toMatch(/\d+ ?min|tile/);
  });
});
