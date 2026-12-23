/** The night sky stands where the real one does, and the lake's pressure ridges stay put (#161). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Matrix3, Vector3 } from 'three';
import { generateWorld } from '../../src/sim/world';
import { skyTurn, unpackStars } from '../src/night';
import { pressureRidges, Relief } from '../src/land';
import { AIR, crispAt, lightsShow, mistAt } from '../src/sky';

const stars = unpackStars(new Uint8Array(readFileSync(new URL('../src/art/stars.bin', import.meta.url))));
const at = (ra: number, dec: number) => { const a = ra * Math.PI / 12, d = dec * Math.PI / 180; return new Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); };

describe('the night sky', () => {
  it('has the naked-eye stars, brightest first', () => {
    expect(stars.length).toBeGreaterThan(3000);
    expect(stars[0].mag).toBeCloseTo(-1.44, 1); // Sirius
    expect(new Vector3(...stars[0].dir).angleTo(at(6.752, -16.72))).toBeLessThan(0.002);
    for (let i = 1; i < stars.length; i++) expect(stars[i].mag).toBeGreaterThanOrEqual(stars[i - 1].mag);
  });
  it('turns about a pole star that stays in the north', () => {
    for (const [day, hour] of [[1, 21], [20, 3], [60, 23]]) {
      const v = at(2.53, 89.26).applyMatrix3(skyTurn(day, hour, new Matrix3()));
      expect(v.z).toBeLessThan(-0.5); expect(Math.abs(v.x)).toBeLessThan(0.02); expect(Math.asin(v.y) * 180 / Math.PI).toBeCloseTo(58, -0.5);
    }
  });
  it('rises in the east: Orion is up in the east late on an autumn evening, and in the south by a winter midnight', () => {
    const orion = at(5.6, -1.2), t = new Matrix3();
    expect(orion.clone().applyMatrix3(skyTurn(1, 20, t)).y).toBeLessThan(0);
    const up = orion.clone().applyMatrix3(skyTurn(20, 24, t)); expect(up.y).toBeGreaterThan(0); expect(up.x).toBeGreaterThan(0.5);
    const south = orion.clone().applyMatrix3(skyTurn(83, 24, t)); expect(south.z).toBeGreaterThan(0.7); expect(Math.abs(south.x)).toBeLessThan(0.2);
  });
});

describe('the northern lights', () => {
  it('show on a clear night, less in a windy one, and not at all through overcast, rain, snow or a blizzard (#165)', () => {
    expect(lightsShow(AIR.clear)).toBe(1); expect(lightsShow(AIR.wind)).toBeGreaterThan(0.7); expect(lightsShow(AIR.wind)).toBeLessThan(1);
    for (const w of ['overcast', 'rain', 'snow', 'blizzard'] as const) expect(lightsShow(AIR[w])).toBe(0);
  });
});

describe('the lake', () => {
  it('has the same pressure ridges every time for a seed, all of them on the lake', () => {
    for (const seed of [236, 7]) {
      const R = new Relief(generateWorld(seed)), a = pressureRidges(R), b = pressureRidges(new Relief(generateWorld(seed)));
      expect(a.lines.length).toBeGreaterThan(4); expect(b.lines).toEqual(a.lines); expect(b.near).toEqual(a.near);
      for (const [x0, y0, x1, y1] of a.lines) for (const [x, y] of [[x0, y0], [x1, y1]]) expect(R.at(x, y)).toBeLessThan(-0.4);
    }
  });
  it('wears mist round sunrise on some still mornings, never in a blizzard', () => {
    const g = { s: { seed: 5 }, season: 5 } as Parameters<typeof mistAt>[0], days = Array.from({ length: 14 }, (_, i) => mistAt(g, i + 1, 7, AIR.clear));
    expect(Math.max(...days)).toBeGreaterThan(0.02); expect(Math.min(...days)).toBeLessThan(0.01);
    for (let d = 1; d < 15; d++) { expect(mistAt(g, d, 14, AIR.clear)).toBe(0); expect(mistAt(g, d, 7, AIR.blizzard)).toBe(0); }
  });
});

describe('the far mountains (#181)', () => {
  it('stand out on clear and windy days only', () => {
    for (const w of ['clear', 'wind'] as const) expect(crispAt(AIR[w].grey, 0), w).toBe(1);
    for (const w of ['overcast', 'rain', 'snow', 'blizzard'] as const) expect(crispAt(AIR[w].grey, 0), w).toBe(0);
    expect(crispAt(AIR.clear.grey, 1)).toBe(0);
  });
});
