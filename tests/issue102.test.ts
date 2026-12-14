import { describe, it, expect } from 'vitest';
import { Game, newGame } from '../src/sim/game';

/* #102: a raider that found one kill never takes from another one shot later: the new kill gets its own sign first. */

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let shared = '';
function setup(seed: number) {
  if (!shared) shared = JSON.stringify(new Game(newGame('raid102', 0, ['axe'])).s);
  const g = new Game(JSON.parse(shared));
  g.s.seed = seed;
  for (const k of Object.keys(g.s.inv)) g.s.inv[k] = 0;
  return g;
}
function night(g: Game, day: number) {
  g.s.minute = (day - 1) * 1440 + 120;
  g.s.lastDay = day;
  g.s.survivor.morale = 80;
  g.nightEvents();
}

describe('issue #102: a raider stays with the kill it found', () => {
  it('a new kill replacing the found one is never robbed before its own sign', () => {
    let cases = 0;
    for (let seed = 5000; seed < 5400 && cases < 12; seed++) {
      const g = setup(seed), s = g.s;
      const x = Math.floor(s.x), y = Math.floor(s.y);
      s.carcass = { kind: 'deer', x: x + 6, y: y - 4, kcal: 30000 } as Any;
      let found = 0;
      for (let day = 28; day <= 34 && !found; day++) { night(g, day); if (s.raider?.target === 'carcass') found = day; }
      if (!found) continue;
      cases++;
      // The next day you shoot a moose somewhere else: it replaces the deer.
      s.carcass = { kind: 'moose', x: x - 5, y: y + 3, kcal: 60000 } as Any;
      const logAt = s.log.length;
      night(g, found + 1);
      night(g, found + 2);
      const lines = s.log.slice(logAt).map((e) => e.text);
      // No raider takes from the moose on nights with no sign at it (scavengers still pick at it, as always).
      expect(lines.some((t) => /dragging pieces off|tore into it|has been feeding on/i.test(t))).toBe(false);
      // It moved on from the deer: the line names the old kill, not the moose.
      const moved = lines.find((t) => /moved on/.test(t));
      expect(moved).toMatch(/old kill/);
      // Whatever found the moose since is a new find at the moose's spot.
      if (s.raider) { expect(s.raider.x).toBe(x - 5); expect(s.raider.y).toBe(y + 3); expect(s.raider.foundDay).toBeGreaterThan(found); }
    }
    expect(cases).toBeGreaterThan(5);
  });
});
