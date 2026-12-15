import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { siteProfile, siteHindsight } from '../src/sim/camp';
import { dayClimate } from '../src/sim/climate';
import * as B from '../src/sim/balance';

/**
 * #113: a build site still matters once the cabin is up. On a really open site some wind finds the gaps in
 * the log walls (a colder night, a fire that roars through its wood), and soaked ground rots the chinking out
 * of the lowest gaps. A cabin on a sheltered, dry site is as it always was. All of it shows in the world:
 * the fire, the walls, the log; no rating.
 */
const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
describe('#113 build sites after the cabin', () => {
  const g0 = new Game(newGame('i113', 0, KIT));
  const find = (want: (p: ReturnType<typeof siteProfile>, t: Tile) => boolean) => {
    for (let y = 4; y < g0.world.h - 4; y++) for (let x = 4; x < g0.world.w - 4; x++) {
      const t = g0.tileAt(x, y);
      if (!g0.canWalk(x, y) || t === Tile.Water || t === Tile.Deep || t === Tile.Creek) continue;
      if (want(siteProfile(g0, x, y), t)) return { x, y };
    }
    throw new Error('no such site');
  };
  const dayOf = (want: (w: string) => boolean) => { for (let d = 2; d < 80; d++) if (want(dayClimate(g0.s.seed, d).weather)) return d; throw new Error('no day'); };
  /** A finished cabin at `p` on `day`, you inside it; `fire` puts a lit campfire in it. */
  const cabinAt = (p: { x: number; y: number }, day: number, fire = false) => {
    const g = new Game(newGame('i113', 0, KIT));
    g.s.minute = START_MINUTE + (day - 1) * 1440 + 4 * 60;
    g.s.lastDay = day;
    g.s.x = p.x + 0.5; g.s.y = p.y + 0.5;
    const st: Structure = { id: g.s.nextStructId++, type: 'cabin', x: p.x, y: p.y, progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute, wear: 0 };
    g.s.structures.push(st);
    let campfire: Structure | null = null;
    if (fire) { campfire = { id: g.s.nextStructId++, type: 'campfire', x: p.x, y: p.y, progress: 9999, built: true, fuel: 2000, lastCheck: g.s.minute }; g.s.structures.push(campfire); }
    return { g, st, campfire };
  };
  const open = find((p) => p.exposure >= 0.9 && p.damp === 0 && !p.snag);
  const still = find((p) => p.exposure < B.SITE_STILL && p.damp === 0 && !p.snag);
  const soaked = find((p, t) => t === Tile.Bog && p.exposure < B.SITE_STILL && !p.snag);
  const dry = find((p) => p.exposure < B.SITE_STILL && p.damp === 0 && !p.snag);

  it('on a windy day some of the wind gets into a cabin on an open site, none on a sheltered one', () => {
    for (const w of ['wind', 'blizzard']) {
      const day = dayOf((x) => x === w);
      const a = cabinAt(open, day).g.feelsLike(false), b = cabinAt(still, day).g.feelsLike(false);
      expect(b.temp - a.temp, w).toBeGreaterThanOrEqual(w === 'wind' ? 2 : 4);
      expect(a.parts.some((x) => x.startsWith('draft')), w).toBe(true);
      expect(b.parts.some((x) => x.startsWith('draft')), w).toBe(false);
    }
    // A calm day feels the same anywhere.
    const calm = dayOf((x) => x === 'clear');
    expect(cabinAt(open, calm).g.feelsLike(false).temp).toBe(cabinAt(still, calm).g.feelsLike(false).temp);
  });

  it('a cabin keeps out more wind than boughs and a tarp do on the same open site', () => {
    const day = dayOf((x) => x === 'blizzard');
    const draftOf = (r: { parts: string[] }) => Number(r.parts.find((x) => x.startsWith('draft'))?.split(' ')[1] ?? 0);
    const cabin = draftOf(cabinAt(open, day).g.feelsLike(false));
    const g = cabinAt(open, day).g;
    g.s.structures[0].type = 'aframe';
    expect(draftOf(g.feelsLike(false))).toBeLessThan(cabin);
  });

  it('the fire in a cabin on an open site burns through its wood faster in a gale; sheltered, it burns as before', () => {
    const day = dayOf((x) => x === 'blizzard');
    const burn = (p: { x: number; y: number }) => {
      const { g, campfire } = cabinAt(p, day, true);
      for (let i = 0; i < 120; i++) g.step(1, false);
      return 2000 - campfire!.fuel;
    };
    const exposed = burn(open), sheltered = burn(still);
    expect(sheltered).toBeCloseTo(120 * B.SHELTER_FUEL.cabin, 5); // unchanged from before #113
    expect(exposed / sheltered).toBeGreaterThan(1.5);
  });

  it('soaked ground wears the chinking faster and says what is happening', () => {
    const dry2 = (d: number) => [d + 1, d + 2].every((x) => !['snow', 'blizzard'].includes(dayClimate(g0.s.seed, x).weather));
    let day = 2; while (!dry2(day)) day++;
    const wearOver = (p: { x: number; y: number }) => {
      const { g, st } = cabinAt(p, day);
      st.wear = 30;
      for (let i = 0; i < 2; i++) { g.s.minute += 1440; g.newDay(g.day); }
      return { wear: (st.wear ?? 0) - 30, lines: g.s.log.map((l) => l.text) };
    };
    const wet = wearOver(soaked), firm = wearOver(dry);
    expect(firm.wear).toBeCloseTo(2 * B.WEAR_DAY * 0.7, 5); // a cabin on firm ground wears as it always did
    expect(wet.wear).toBeCloseTo(firm.wear * (1 + B.SITE_DAMP_WEAR), 5);
    expect(wet.lines.some((l) => /wet ground is wicking up into the walls/.test(l))).toBe(true);
    expect(firm.lines.some((l) => /wicking/.test(l))).toBe(false);
  });

  it('after a gale the morning log says the wind found the gaps, only on the open site', () => {
    const day = dayOf((x) => x === 'blizzard');
    for (const [p, expectLine] of [[open, true], [still, false]] as const) {
      const { g, st } = cabinAt(p, day);
      siteHindsight(g, st, 'blizzard');
      expect(g.s.log.some((l) => /wind found every gap in the log walls/.test(l.text)), JSON.stringify(p)).toBe(expectLine);
    }
  });

  it('openness starts above still air: a sheltered spot is 0, a fully open one 1', () => {
    expect(g0.openness(still.x, still.y)).toBe(0);
    expect(g0.openness(open.x, open.y)).toBeGreaterThan(0.85);
    expect(g0.exposureAt(open.x, open.y)).toBe(siteProfile(g0, open.x, open.y).exposure);
  });
});
