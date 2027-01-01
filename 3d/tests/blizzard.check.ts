/** #277: a blizzard looks dangerous (a darker, lower sky, a tighter whiteout, snow driven past), and you can still see to play in it. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Weather } from '../../src/sim/climate';
import { U } from '../src/kit';
import { shown } from '../src/tone';
import { AIR, Sky, drivenHaze, gustAt, stormOf, topsGo } from '../src/sky';

/** How much of a thing this far from the eye (metres), this high over your chest, a blizzard's haze hides (as kit.ts draws it). */
const hidden = (f: { near: number; far: number }, d: number, over = 0, tops = 0) => { const h = Math.min(1, Math.max(0, over / 6)), t = Math.min(1, Math.max(0, (d * (1 + tops * h * h * (3 - 2 * h)) - f.near) / (f.far - f.near))); return t * t * (3 - 2 * t); };
/** The seconds at which a blizzard's waves are at their worst and at their best. */
const times = Array.from({ length: 6000 }, (_, i) => 60 + i / 10), GUST = times.reduce((a, b) => (gustAt(b) > gustAt(a) ? b : a)), LULL = times.reduce((a, b) => (gustAt(b) < gustAt(a) ? b : a));
const lum = (c: THREE.Color) => { const [r, g, b] = c.clone().convertLinearToSRGB().toArray(); return r * 0.3 + g * 0.59 + b * 0.11; };

describe('a blizzard', () => {
  const g = new Game(newGame('dump', 0, [])), sky = new Sky(g), cam = new THREE.PerspectiveCamera(), me = new THREE.Vector3(100, 1, 100);
  const at = (w: Weather, hour: number, t = LULL, open = 0.5, back = 4.5) => {
    for (let d = w === 'rain' ? 2 : 28; d < 200; d++) { g.s.minute = (d - 1) * 1440 + hour * 60; if (g.climate.weather === w) break; }
    expect(g.climate.weather).toBe(w); U.time.value = t; cam.position.set(100, 3, 100 + back); sky.update(0.016, me, cam, open); return sky;
  };

  it('has a grey day for its opposite: dry cloud is brighter than rain, the air under it clearer, and it hangs down over the mountains', () => {
    const hang = () => (sky as unknown as { du: { base: { value: number }; hills: { value: number } } }).du, look = (w: Weather) => { at(w, 12); return { low: lum(sky.horizon), high: lum(sky.zenith), far: sky.fog.far, base: hang().base.value, hills: hang().hills.value }; };
    const grey = look('overcast'), rain = look('rain'), clear = look('clear');
    expect(grey.low).toBeGreaterThan(rain.low + 0.03); expect(grey.high).toBeGreaterThan(rain.high + 0.05); expect(grey.low).toBeLessThan(0.95);
    expect(grey.far).toBeGreaterThan(rain.far * 3); expect(grey.far).toBeLessThan(clear.far); expect(grey.hills).toBe(1);
    expect(grey.base).toBeLessThan(1200); expect(clear.base).toBeGreaterThan(2600);
  });
  it('is the only weather that counts as one', () => {
    for (const w of ['clear', 'wind', 'overcast', 'rain', 'snow'] as const) { expect(stormOf(AIR[w]), w).toBe(0); at(w, 12); expect(U.storm.value.toArray(), w).toEqual([0, 0]); expect(sky.near.gale.value, w).toBe(0); }
    expect(stormOf(AIR.blizzard)).toBe(1); at('blizzard', 12); expect(U.storm.value.x).toBe(1);
  });

  it('has a darker sky and less light on the land than ordinary snow, by day, at dusk and by night, but not black', () => {
    for (const hour of [12, 16, 21]) {
      const s = at('snow', hour), was = { low: lum(s.fog.color), high: lum(s.zenith), light: s.hemi.intensity }, b = at('blizzard', hour);
      expect(lum(b.fog.color), `low at ${hour}`).toBeLessThan(was.low * 0.95); expect(lum(b.zenith), `overhead at ${hour}`).toBeLessThan(was.high * 0.95); expect(b.hemi.intensity, `on the land at ${hour}`).toBeLessThan(was.light * 0.95);
      expect(b.hemi.intensity).toBeGreaterThan(was.light * 0.55); expect(lum(b.fog.color)).toBeGreaterThan(was.low * 0.5);
      // Snow in the air catches what light there is: paler than what it's blown past.
      if (hour === 12) expect(b.near.col.value.x).toBeGreaterThan(lum(b.fog.color) * 1.25);
    }
  });

  it('comes in gusts and lulls', () => {
    expect(gustAt(GUST)).toBeGreaterThan(0.95); expect(gustAt(LULL)).toBeLessThan(0.05);
    const turns = times.filter((t) => gustAt(t) > 0.6 !== gustAt(t + 0.1) > 0.6).length; expect(turns, 'in ten minutes').toBeGreaterThan(40); expect(turns).toBeLessThan(400);
    const f = (t: number) => { const s = at('blizzard', 12, t); return { near: s.fog.near, far: s.fog.far }; }, bad = f(GUST), good = f(LULL);
    expect(hidden(bad, 12, 3, topsGo(gustAt(GUST))), 'a tree close by nearly goes').toBeGreaterThan(0.85); expect(hidden(good, 12, 3, topsGo(gustAt(LULL))), 'and comes back').toBeLessThan(0.5); expect(hidden(bad, 16), 'its foot too, a little further off').toBeGreaterThan(0.85);
  });

  it('hides the woods and the far shore, and what falls through it hides them for good', () => {
    for (const t of [GUST, LULL]) for (const open of [0, 0.5, 1]) { const s = at('blizzard', 12, t, open); expect(s.fog.far).toBeLessThan(31); expect(s.fog.far, 'trees past this are left out').toBeLessThanOrEqual(s.lost); expect(s.lost).toBeLessThan(36); expect(hidden(s.fog, 30)).toBe(1); }
    expect(at('snow', 12, GUST).fog.far).toBeGreaterThan(42);
  });

  it('leaves you and what is by you in sight at the worst of a gust, however far back the eye stands', () => {
    for (const open of [0, 0.5, 1]) for (const back of [0, 2, 4.5, 7, 10]) {
      const f = drivenHaze(1, open, back); expect(at('blizzard', 12, GUST, open, back).fog.far).toBeCloseTo(drivenHaze(gustAt(GUST), open, Math.hypot(back, 2)).far, 5);
      expect(hidden(f, back), 'you').toBeLessThan(0.25); expect(hidden(f, Math.hypot(back, 8)), 'eight metres off to one side').toBeLessThan(0.45); expect(hidden(f, back + 8), 'eight metres beyond you').toBeLessThan(0.75);
    }
  });

  it('drives the snow across, flatter and harder than a snowfall, hardest in the gusts', () => {
    const v = (w: Weather, t: number) => { const p = at(w, 12, t).near.snowV.value; return { across: -p.x, down: -p.y }; }, snow = v('snow', GUST), gust = v('blizzard', GUST), lull = v('blizzard', LULL);
    expect(gust.across / gust.down).toBeGreaterThan(5); expect(snow.across / snow.down).toBeLessThan(3.5); expect(gust.across).toBeGreaterThan(lull.across * 1.15); expect(lull.across).toBeGreaterThan(snow.across * 1.8);
  });

  it('by night falls as pale as the snow it falls on, in a snowfall and a blizzard', () => {
    for (const w of ['snow', 'blizzard'] as const) for (const hour of [20, 23]) {
      const s = at(w, hour); s.shot = 2.1; s.update(0.016, me, cam, 0.5); const up = s.hemi.color.clone().multiplyScalar(s.hemi.intensity / Math.PI * 0.9), sun = s.sun.color.clone().multiplyScalar(s.sun.intensity / Math.PI * 0.9 * 0.3);
      const L = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, ground = L(shown(up.add(sun).toArray(), 2.1, s.dark)), flake = L(s.near.col.value.toArray());
      expect(s.dark).toBeGreaterThan(0.9); expect(flake / ground, `${w} at ${hour}`).toBeGreaterThan(0.82); expect(flake / ground).toBeLessThan(1.7);
    }
  });
});
