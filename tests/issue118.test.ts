// #118: by day, everything drawn near you can be tapped (the main view has no fog); at night and in a
// blizzard it's still #109's rule, only what you can see from where you stand.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, FOG_CHUNK, START_MINUTE } from '../src/sim/state';
import { sightNow, tapSees, tapWalk, TAP_NEAR } from '../src/game/tap';
import { dayClimate } from '../src/sim/climate';

const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
const PICKABLE = ['spruce', 'birch', 'deadfall', 'bush', 'rocks', 'snag'];
const at = (g: Game, day: number, hour: number) => { g.s.minute = START_MINUTE - (START_MINUTE % 1440) + (day - 1) * 1440 + hour * 60; g.s.lastDay = day; };
const near = (g: Game, r: number) => g.world.objects.filter((o) => PICKABLE.includes(o.type) && g.amountOf(o) > 0 && Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y) <= r);
/** A day-1 drop in thick woods: the one where #52 sight hides the most things close by. */
function woods(): Game {
  let best: { g: Game; hidden: number } | null = null;
  for (let slot = 0; slot < 12; slot++) {
    const g = new Game(newGame('woods118', slot, KIT));
    at(g, 1, 12);
    const see = sightNow(g), hidden = near(g, TAP_NEAR).filter((o) => !see(o.x, o.y)).length;
    if (!best || hidden > best.hidden) best = { g, hidden };
  }
  return best!.g;
}

describe('#118: tap what you can plainly see', () => {
  const g = woods();
  const clearDay = (() => { for (let d = 1; d < 20; d++) { const w = dayClimate(g.s.seed, d).weather; if (w === 'clear' || w === 'overcast') return d; } return 1; })();

  it('at noon in the woods, #52 sight alone hides things drawn a few steps away; the tap rule reaches every one', () => {
    at(g, clearDay, 12);
    const see = sightNow(g), tap = tapSees(g, see);
    const close = near(g, TAP_NEAR);
    expect(close.filter((o) => !see(o.x, o.y)).length).toBeGreaterThan(0); // the bug: drawn but untappable
    for (const o of close) expect(tap(o.x, o.y), `${o.type} at ${Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y).toFixed(1)} tiles`).toBe(true);
  });

  it('by day, a chunk you explored earlier stays tappable even when trees block it now; unexplored far ground does not', () => {
    at(g, clearDay, 12);
    const n = Math.ceil(g.world.w / FOG_CHUNK), m = Math.ceil(g.world.h / FOG_CHUNK);
    const see = sightNow(g);
    // A far tile (beyond TAP_NEAR) out of sight right now.
    let far: { x: number; y: number } | null = null;
    for (let r = TAP_NEAR + 2; r < TAP_NEAR + 16 && !far; r++) for (let a = 0; a < 24 && !far; a++) {
      const x = Math.floor(g.s.x + r * Math.cos(a * Math.PI / 12)), y = Math.floor(g.s.y + r * Math.sin(a * Math.PI / 12));
      if (g.inBounds(x, y) && !see(x, y)) far = { x, y };
    }
    expect(far).not.toBeNull();
    const cells = (g.s.explored ?? '').padEnd(n * m, '0').split('');
    const c = Math.floor(far!.y / FOG_CHUNK) * n + Math.floor(far!.x / FOG_CHUNK);
    cells[c] = '0'; g.s.explored = cells.join('');
    expect(tapSees(g, see)(far!.x, far!.y)).toBe(false);
    cells[c] = '1'; g.s.explored = cells.join('');
    expect(tapSees(g, see)(far!.x, far!.y)).toBe(true);
    // ... but only by day.
    at(g, clearDay, 23.5);
    g.s.structures = [];
    expect(tapSees(g, sightNow(g))(far!.x, far!.y)).toBe(sightNow(g)(far!.x, far!.y));
  });

  it('at full dark with no fire, and in a blizzard, the tap sees exactly what #109 saw', () => {
    const check = () => {
      const see = sightNow(g), tap = tapSees(g, see);
      const sx = Math.floor(g.s.x), sy = Math.floor(g.s.y);
      for (let y = sy - 12; y <= sy + 12; y++) for (let x = sx - 12; x <= sx + 12; x++) if (g.inBounds(x, y)) expect(tap(x, y)).toBe(see(x, y));
    };
    g.s.structures = [];
    at(g, clearDay, 23.5);
    check();
    const bliz = (() => { for (let d = 21; d < 80; d++) if (dayClimate(g.s.seed, d).weather === 'blizzard') return d; return 0; })();
    expect(bliz).toBeGreaterThan(0);
    at(g, bliz, 12);
    check();
  });

  it('a tap walk never goes over unexplored ground further off than TAP_NEAR', () => {
    at(g, clearDay, 12);
    const n = Math.ceil(g.world.w / FOG_CHUNK), m = Math.ceil(g.world.h / FOG_CHUNK);
    g.s.explored = '0'.repeat(n * m); // nothing explored: only what sight and TAP_NEAR give
    const see = sightNow(g), walk = tapWalk(g, false, tapSees(g, see));
    const sx = Math.floor(g.s.x), sy = Math.floor(g.s.y);
    for (let y = sy - 15; y <= sy + 15; y++) for (let x = sx - 15; x <= sx + 15; x++) {
      if (!g.inBounds(x, y) || !walk(x, y)) continue;
      expect(see(x, y) || Math.hypot(x + 0.5 - g.s.x, y + 0.5 - g.s.y) <= TAP_NEAR, `${x},${y}`).toBe(true);
    }
  });
});
