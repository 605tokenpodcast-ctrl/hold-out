// #91: a fire's smoke column above the trees shows you the way home: thick on fresh logs, a wisp on
// coals, none when cold, hidden at night and in a blizzard, and seen from well off the screen as a
// faint smudge on the edge on its side. Looks only.
import { describe, it, expect } from 'vitest';
import { fireLook } from '../src/game/fire-look';
import { PLUME_HIGH, PLUME_PUFFS, PLUME_REACH, plumeFor, plumePuff, plumeSeen } from '../src/game/plume';
import { lift } from '../src/game/view';

const TS = 16;
const fresh = fireLook(500, 0), low = fireLook(20, 0), coals = fireLook(0, 9999), cold = fireLook(0, 0);

describe('#91 smoke plume', () => {
  it('is thick on fresh logs, thinner burning low, a wisp on coals and nothing when cold', () => {
    const a = plumeFor(fresh, true, 'clear', 0).thick, b = plumeFor(low, true, 'clear', 0).thick;
    const c = plumeFor(coals, false, 'clear', 0).thick, d = plumeFor(cold, false, 'clear', 0).thick;
    expect(a).toBe(1);
    expect(b).toBeLessThan(a);
    expect(c).toBeGreaterThan(0); expect(c).toBeLessThan(b);
    expect(d).toBe(0);
    // Fresh logs climb higher than coals.
    expect(plumeFor(fresh, true, 'clear', 0).high).toBeGreaterThan(plumeFor(coals, false, 'clear', 0).high);
    expect(plumeFor(fresh, true, 'clear', 0).high).toBeGreaterThanOrEqual(3 * TS);
  });

  it('is hidden at night and in a blizzard, and leans further downwind in a wind', () => {
    expect(plumeFor(fresh, true, 'clear', 0.7).thick).toBe(0);
    expect(plumeFor(fresh, true, 'blizzard', 0).thick).toBe(0);
    expect(plumeFor(fresh, true, 'clear', 0.45).thick).toBeLessThan(1); // dusk thins it
    const calm = plumeFor(fresh, true, 'clear', 0).lean, wind = plumeFor(fresh, true, 'wind', 0).lean;
    expect(wind).toBeLessThan(calm); expect(calm).toBeLessThan(0); // west, with the wind from the east
  });

  it('puffs rise up the column, grow and fade out at the top', () => {
    const p = plumeFor(fresh, true, 'clear', 0);
    for (let t = 0; t < 20; t += 0.37) {
      for (let i = 0; i < PLUME_PUFFS; i++) {
        const f = plumePuff(p, i, t);
        expect(f.k).toBeGreaterThanOrEqual(0); expect(f.k).toBeLessThan(1);
        expect(f.up).toBeLessThanOrEqual(p.high);
        expect(f.alpha).toBeGreaterThanOrEqual(0); expect(f.alpha).toBeLessThanOrEqual(0.8);
      }
    }
    const lowPuff = plumePuff(p, 0, 0.3 * 9), highPuff = plumePuff(p, 0, 0.9 * 9);
    expect(highPuff.size).toBeGreaterThan(lowPuff.size);
    expect(highPuff.dx).toBeLessThan(lowPuff.dx + 2); // leans off downwind as it climbs
    expect(PLUME_HIGH).toBeGreaterThan(0);
  });

  it('shows on screen, as an edge smudge from 15-25 tiles off on a phone, and not from far away', () => {
    const phone = { x: 0, y: 0, width: 12 * TS, height: 26 * TS }; // an upright phone sees few tiles across
    const cx = phone.width / 2, cy = phone.height / 2, high = lift(PLUME_HIGH);
    expect(plumeSeen(cx, cy, high, phone).mode).toBe('in');
    for (const tiles of [15, 20, 25]) {
      const east = plumeSeen(cx + tiles * TS, cy, high, phone);
      expect(east.mode).toBe('edge');
      expect(east.x).toBeGreaterThan(cx); expect(east.x).toBeLessThanOrEqual(phone.width);
      expect(east.fade).toBeGreaterThan(0);
      const west = plumeSeen(cx - tiles * TS, cy, high, phone);
      expect(west.mode).toBe('edge'); expect(west.x).toBeLessThan(cx); expect(west.x).toBeGreaterThanOrEqual(0);
    }
    // Further off, it thins out and then is gone.
    expect(plumeSeen(cx + 25 * TS, cy, high, phone).fade).toBeLessThan(plumeSeen(cx + 15 * TS, cy, high, phone).fade);
    expect(plumeSeen(cx + 6 * TS + PLUME_REACH + 2 * TS, cy, high, phone).mode).toBe('none');
    // South of the screen: the smudge sits at the bottom edge.
    const south = plumeSeen(cx, phone.height + 10 * TS, high, phone);
    expect(south.mode).toBe('edge'); expect(south.y).toBeGreaterThan(cy);
  });
});
