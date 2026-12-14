import { describe, it, expect } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import {
  planPickup, rideAt, medicsAt, framing, introFlight, flightAt, emergency, toneFor, TOTAL, LEAD, ARRIVE, INTRO, REACH, type Ground,
} from '../src/game/pickup';

/* #72: the pickup when a run ends, and the day-1 floatplane. Looks only. */

/** A test map: land on the left, a lake on the right from column `shore`, an optional row of trees. */
function map(shore: number, trees: (x: number, y: number) => boolean = () => false): Ground {
  return { w: 40, h: 30, tile: (x) => (x >= shore ? Tile.Water : Tile.Meadow), blocked: trees };
}
const lake = (t: Tile) => t === Tile.Water || t === Tile.Deep;
const D = { open: 5, thin: 24, solid: 40 };

describe('issue #72: the ride that comes for you', () => {
  it('open water: a boat across the lake to the shore nearest you', () => {
    const g = map(20), you = { x: 15.5, y: 12.5 };
    const p = planPickup(g, you, D.open, 'medical', 'Medical pull: severe dehydration.');
    expect(p.ride).toBe('boat');
    expect(lake(g.tile(Math.floor(p.stop.x), Math.floor(p.stop.y)))).toBe(true);
    expect(lake(g.tile(Math.floor(p.from.x), Math.floor(p.from.y)))).toBe(true);
    expect(Math.abs(p.from.x - you.x)).toBeGreaterThan(Math.abs(p.stop.x - you.x)); // comes in from out on the lake
    expect(Math.hypot(p.meet.x - you.x, p.meet.y - you.y)).toBeLessThan(1.5);
    // Standing right at the water, it still pulls in a few steps along the shore, not on top of you.
    const close = { x: 18.5, y: 12.5 };
    const q = planPickup(g, close, D.open, 'medical', 'x');
    expect(Math.hypot(q.stop.x - close.x, q.stop.y - close.y)).toBeGreaterThan(2.5);
    expect(Math.hypot(q.stop.x - close.x, q.stop.y - close.y)).toBeLessThan(6);
  });

  it('solid ice: a plane on skis lands on the lake and rolls up near you', () => {
    const g = map(20), you = { x: 15.5, y: 12.5 };
    const p = planPickup(g, you, D.solid, 'medical', 'Medical pull: an infected wound spread.');
    expect(p.ride).toBe('plane');
    expect(lake(g.tile(Math.floor(p.touch.x), Math.floor(p.touch.y)))).toBe(true);
    expect(lake(g.tile(Math.floor(p.stop.x), Math.floor(p.stop.y)))).toBe(true);
    // In the air until it touches down, then on the ice.
    expect(rideAt(p, LEAD + ARRIVE * 0.2).alt).toBeGreaterThan(0.5);
    expect(rideAt(p, LEAD + ARRIVE * 0.8).alt).toBe(0);
  });

  it('thin ice, an emergency, or no lake near: the helicopter, into a clear spot with room for the rotor', () => {
    const trees = (x: number, y: number) => x === 13 && y !== 12; // a line of trees beside you, with a gap
    const g = map(20, trees), you = { x: 15.5, y: 12.5 };
    const thin = planPickup(g, you, D.thin, 'medical', 'Medical pull: severe dehydration.');
    expect(thin.ride).toBe('heli');
    const sos = planPickup(g, you, D.open, 'evac', 'A bear came into camp after your food and charged. You hit the SOS button.');
    expect(sos.ride).toBe('heli');
    const far = planPickup(map(39), { x: 5.5, y: 12.5 }, D.open, 'medical', 'x');
    expect(far.ride).toBe('heli'); // the lake is more than REACH away
    for (const p of [thin, sos]) {
      const lx = Math.floor(p.stop.x), ly = Math.floor(p.stop.y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        expect(g.blocked(lx + dx, ly + dy)).toBe(false);
        expect(lake(g.tile(lx + dx, ly + dy))).toBe(false); // thin ice / open water: not on the lake
      }
      const d = Math.hypot(p.stop.x - you.x, p.stop.y - you.y);
      expect(d).toBeGreaterThanOrEqual(2.5);
      expect(d).toBeLessThanOrEqual(9.5);
      // It comes down from the air.
      expect(rideAt(p, LEAD + ARRIVE * 0.3).alt).toBe(1);
      expect(rideAt(p, LEAD + ARRIVE).alt).toBeCloseTo(0);
    }
    expect(REACH).toBeLessThan(15);
  });

  it('the medics walk from the ride to you; it all fits in six seconds; a win is warmer', () => {
    const g = map(20), you = { x: 15.5, y: 12.5 };
    const p = planPickup(g, you, D.open, 'won', 'Nobody lasted longer than you. You win the challenge!');
    expect(TOTAL).toBeLessThanOrEqual(6);
    expect(medicsAt(p, LEAD + ARRIVE - 0.1)).toHaveLength(0);
    const mid = medicsAt(p, LEAD + ARRIVE + 0.9);
    expect(mid.length).toBe(2);
    expect(mid.every((m) => m.moving)).toBe(true);
    const end = medicsAt(p, TOTAL);
    expect(end.every((m) => !m.moving && Math.hypot(m.x - you.x, m.y - you.y) < 2)).toBe(true);
    const r = rideAt(p, TOTAL);
    expect(Math.hypot(r.x - p.stop.x, r.y - p.stop.y)).toBeLessThan(0.01);
    expect(p.tone).toBe('warm');
    expect(toneFor('medical', 'x')).toBe('cool');
    expect(toneFor('evac', 'The challenge week ended. Everyone still out there was evacuated at the deadline.')).toBe('plain');
    expect(emergency('evac', 'You fell through thin ice. Soaked and freezing, you hit the SOS button.')).toBe(true);
    expect(emergency('evac', 'The challenge week ended. Everyone still out there was evacuated at the deadline.')).toBe(false);
    const f = framing(p);
    expect(f.w).toBeGreaterThan(Math.abs(p.stop.x - you.x));
  });

  it('on a real map, from the drop point: boat in autumn, plane in deep winter, all inside the map', () => {
    for (const seed of ['p72a', 'p72b', 'p72c']) {
      const game = new Game(newGame(seed, 0, []));
      const g: Ground = { w: game.world.w, h: game.world.h, tile: (x, y) => game.tileAt(x, y), blocked: (x, y) => (game.objIndex.get(game.idx(x, y))?.length ?? 0) > 0 };
      const you = { x: game.s.x, y: game.s.y };
      // Drops are near a lake, so the boat and the plane can come in.
      expect(planPickup(g, you, D.open, 'medical', 'x').ride).toBe('boat');
      expect(planPickup(g, you, D.solid, 'medical', 'x').ride).toBe('plane');
      for (const day of [D.open, D.thin, D.solid]) {
        const p = planPickup(g, you, day, 'medical', 'x');
        for (const q of [p.stop, p.meet, p.touch]) {
          expect(q.x).toBeGreaterThan(0); expect(q.y).toBeGreaterThan(0);
          expect(q.x).toBeLessThan(g.w); expect(q.y).toBeLessThan(g.h);
        }
      }
    }
  });

  it('day 1: the floatplane takes off from the water by you and climbs away, banking', () => {
    const g = map(20), you = { x: 18.5, y: 12.5 };
    const f = introFlight(g, you);
    expect(f.dir.x).toBeGreaterThan(0.9); // out over the lake
    const a = flightAt(f, 0.2), b = flightAt(f, INTRO * 0.5), c = flightAt(f, INTRO);
    expect(a.alt).toBeLessThan(0.05); // still on the water
    expect(b.alt).toBeGreaterThan(a.alt);
    expect(Math.hypot(c.x - you.x, c.y - you.y)).toBeGreaterThan(6);
    expect(Math.hypot(c.x - you.x, c.y - you.y)).toBeLessThan(16); // a wide turn, not straight off the screen
    expect(b.bank).toBeGreaterThan(0.3);
    expect(Math.abs(c.heading - a.heading)).toBeGreaterThan(1.5);
    expect(c.fade).toBeCloseTo(0);
    expect(a.fade).toBe(1);
  });

  it('planning the pickup never moves the sim', () => {
    const game = new Game(newGame('q72', 0, []));
    const g: Ground = { w: game.world.w, h: game.world.h, tile: (x, y) => game.tileAt(x, y), blocked: () => false };
    const before = JSON.stringify(game.s);
    for (const day of [5, 24, 40]) {
      const p = planPickup(g, { x: game.s.x, y: game.s.y }, day, 'medical', 'x');
      for (let t = 0; t <= TOTAL; t += 0.5) { rideAt(p, t); medicsAt(p, t); }
    }
    expect(JSON.stringify(game.s)).toBe(before);
  });
});
