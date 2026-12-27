import { describe, it, expect } from 'vitest';
import { hung } from '../src/room';

/** #267: what hangs on the line under your roof: fish as fish, meat as strips, whether smoke or salt keeps it. */
const line = (inv: Record<string, number>) => hung(inv).map((x) => x.what).join(' ');
describe('#267 the food on the line in your shelter', () => {
  it('salted fish hangs as fish and salted meat as strips', () => {
    expect(line({ fish_salted: 1500 })).toBe('fishdry fishdry'); expect(line({ meat_salted: 1500 })).toBe('strip strip');
    expect(line({ fish_dried: 800, fish_salted: 800 })).toBe('fishdry fishdry'); expect(line({ meat_dried: 800 })).toBe('strip');
  });
  it('with some of each you see both, however much there is of the other', () => {
    for (const inv of <Record<string, number>[]>[{ fish_salted: 100, meat_salted: 9000 }, { fish_dried: 9000, meat_salted: 100 }, { fish_salted: 9000, meat_dried: 9000 }]) {
      const l = line(inv).split(' '); expect(l.length, JSON.stringify(inv)).toBe(5); expect(new Set(l).size).toBe(2);
    }
  });
  it('fresh fish and joints of meat hang there as before, and never more than nine things in all', () => {
    expect(line({ fish_raw: 1200, meat_raw: 900 })).toMatch(/^(fishraw )+(joint ?)+$/);
    expect(hung({ fish_raw: 9000, fish_cooked: 9000, fish_dried: 9000, meat_dried: 9000, meat_raw: 9000, fat: 9000 }).length).toBe(9); expect(hung({})).toEqual([]);
  });
});
