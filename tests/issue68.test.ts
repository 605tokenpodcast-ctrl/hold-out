import { describe, it, expect } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import type { Structure } from '../src/sim/state';
import { COAL_MIN } from '../src/sim/balance';
import {
  frostLevel, frostRings, roomAir, roomTone, warmth, wetPatches, dripping, puddle, smokeHaze, dripGap, FROST_LEAD, FROST_FULL, type Heat,
} from '../src/game/room-look';

/* #68: the warmth and the damp you can see inside a shelter. Looks only. */

function standOn(g: Game, want: (t: Tile, x: number, y: number) => boolean) {
  for (let y = 2; y < g.world.h - 2; y++) for (let x = 2; x < g.world.w - 2; x++) if (want(g.tileAt(x, y), x, y)) { g.s.x = x + 0.5; g.s.y = y + 0.5; return { x, y }; }
  throw new Error('no such tile');
}
const struct = (g: Game, type: Structure['type'], x: number, y: number, extra: Partial<Structure> = {}): Structure => {
  const st: Structure = { id: g.s.nextStructId++, type, x, y, progress: 999, built: true, fuel: 0, lastCheck: -99999, ...extra };
  g.s.structures.push(st);
  return st;
};
const heatOf = (g: Game, shelter: Structure, fire: Structure): Heat => ({
  burning: fire.fuel > 0, hold: g.heatHold(shelter)?.[0] ?? null, warmUntil: shelter.warmUntil, coals: fire.coals, minute: g.s.minute,
});

/** Burn a small fire out in a real shelter, then watch the frost (deep-winter air) for the hours after. */
function frostAfterFire(type: 'aframe' | 'cabin' | 'debris', tarped = false) {
  const g = new Game(newGame(`f68${type}`, 0, []));
  const { x, y } = standOn(g, (t) => t === Tile.Meadow);
  const shelter = struct(g, type, x, y, { tarped });
  const fire = struct(g, 'campfire', x, y, { fuel: 20 });
  let guard = 0;
  while (fire.fuel > 0 && guard++ < 200) g.advance(1, 0);
  expect(fire.fuel).toBe(0);
  const died = g.s.minute;
  const first = (() => {
    for (let m = 0; m < 600; m += 5) {
      if (frostLevel(heatOf(g, shelter, fire), -10) > 0) return g.s.minute - died;
      g.advance(5, 0);
    }
    return Infinity;
  })();
  return { first, g, shelter, fire };
}

describe('issue #68: frost follows the heat held in the walls', () => {
  it('after the fire dies, frost appears within 2 game hours in an A-frame, and later in a cabin', () => {
    const a = frostAfterFire('aframe');
    const c = frostAfterFire('cabin');
    expect(a.first).toBeGreaterThan(60);
    expect(a.first).toBeLessThanOrEqual(120);
    expect(c.first).toBeGreaterThan(a.first + 60);
    expect(c.first).toBeLessThan(Infinity);
    // ...and it's full a while after the held heat is gone.
    const h = heatOf(a.g, a.shelter, a.fire);
    expect(frostLevel({ ...h, minute: a.shelter.warmUntil! + FROST_FULL }, -10)).toBe(1);
    expect(frostLevel({ ...h, minute: a.shelter.warmUntil! - FROST_LEAD }, -10)).toBe(0);
  });

  it('a debris hut holds no heat: frost as its coals cool; a tarp lets it hold a little', () => {
    const d = frostAfterFire('debris');
    const t = frostAfterFire('debris', true);
    expect(d.first).toBeLessThanOrEqual(COAL_MIN);
    expect(t.first).toBeGreaterThan(d.first);
  });

  it('no frost while a fire burns, or when it is above freezing; colder air, thicker frost', () => {
    const cold: Heat = { burning: false, hold: 150, warmUntil: 1000, minute: 2000 };
    expect(frostLevel({ ...cold, burning: true }, -20)).toBe(0);
    expect(frostLevel(cold, 40)).toBe(0);
    expect(frostLevel(cold, 32)).toBe(0);
    expect(frostLevel(cold, 26)).toBeLessThan(frostLevel(cold, 10));
    expect(frostLevel(cold, 10)).toBeLessThanOrEqual(1);
    // A shelter that never had a fire in it is cold through.
    expect(frostLevel({ burning: false, hold: 300, minute: 5000 }, 0)).toBe(1);
  });

  it('the frost comes in rings from the walls, and the light and breath follow the warmth', () => {
    const levels = [0, 0.2, 0.4, 0.6, 0.8, 1].map(frostRings);
    for (let i = 1; i < levels.length; i++) for (let k = 0; k < 3; k++) expect(levels[i][k]).toBeGreaterThanOrEqual(levels[i - 1][k]);
    expect(frostRings(0.3)[0]).toBeGreaterThan(frostRings(0.3)[2]);
    expect(frostRings(1)).toEqual([1, 1, 1]);
    expect(frostRings(0)).toEqual([0, 0, 0]);
    // Warm: more red than blue in the light. Frosted: more blue than red.
    const warm = roomTone(1, 0), frosty = roomTone(0, 1), plain = roomTone(0, 0);
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(frosty[2]).toBeGreaterThan(frosty[0]);
    expect(plain).toEqual([1, 1, 1]);
    // Heat held: warm in the walls, fading as warmUntil runs out.
    expect(warmth({ burning: true, hold: null, minute: 0 })).toBe(1);
    expect(warmth({ burning: false, hold: 150, warmUntil: 175, minute: 100 })).toBeCloseTo(0.5);
    expect(warmth({ burning: false, hold: 150, warmUntil: 100, minute: 200 })).toBe(0);
    // Breath shows in a cold room (below 35 °F), not a warm one.
    expect(roomAir(10, 0)).toBeLessThan(35);
    expect(roomAir(10, 1)).toBeGreaterThanOrEqual(35);
  });
});

describe('issue #68: damp ground you can see', () => {
  it('a damp site shows wet patches and drips in rain; a dry site does not', () => {
    expect(wetPatches(0)).toBe(0);
    expect(wetPatches(0.25)).toBe(0); // lakeside with a ground sheet
    expect(wetPatches(0.5)).toBeGreaterThan(0);
    expect(wetPatches(1)).toBe(3);
    expect(dripping(0, 'rain', 0)).toBe(false);
    expect(dripping(0.5, 'rain', 0)).toBe(true);
    expect(dripping(0.5, 'clear', 1)).toBe(false);
    // Snow on the roof only drips once the room's warm enough to melt it.
    expect(dripping(1, 'snow', 0)).toBe(false);
    expect(dripping(1, 'snow', 1)).toBe(true);
    expect(puddle(1, 'rain')).toBe(true);
    expect(puddle(0.5, 'rain')).toBe(false);
    expect(puddle(1, 'overcast')).toBe(false);
    expect(dripGap(1, 0)).toBeLessThan(dripGap(0.5, 0));
  });

  it('the sim says how damp: bog floors are wet, a cabin floor is dry', () => {
    const g = new Game(newGame('d68', 0, []));
    const bog = standOn(g, (t) => t === Tile.Bog);
    const hut = struct(g, 'debris', bog.x, bog.y);
    const cab = struct(g, 'cabin', bog.x, bog.y);
    expect(wetPatches(g.groundDamp(hut))).toBe(3);
    expect(wetPatches(g.groundDamp(cab))).toBe(0);
  });

  it('smoke hangs under the roof of a debris hut with a fire in it, and only there', () => {
    expect(smokeHaze('debris', true, 0.2)).toBeGreaterThan(0);
    expect(smokeHaze('debris', false, 0.2)).toBe(0);
    expect(smokeHaze('aframe', true, 0.2)).toBe(0);
  });

  it('looking at the room never moves the sim', () => {
    const g = new Game(newGame('r68', 0, []));
    const { x, y } = standOn(g, (t) => t === Tile.Meadow);
    const shelter = struct(g, 'aframe', x, y, { warmUntil: g.s.minute + 30 });
    const fire = struct(g, 'campfire', x, y, { fuel: 0, coals: 10 });
    const before = JSON.stringify(g.s);
    for (let i = 0; i < 50; i++) {
      const h = heatOf(g, shelter, fire);
      frostLevel(h, g.air); warmth(h); roomTone(warmth(h), 0.5); wetPatches(g.groundDamp(shelter));
    }
    expect(JSON.stringify(g.s)).toBe(before);
  });
});
