// #54 and #75: a campfire shows and sounds how much fuel is left, with no number anywhere.
import { describe, it, expect } from 'vitest';
import { fireTier, fireLook, fireKey, coalStep, FIRE_SIZE } from '../src/game/fire-look';
import { fireMix, fireFall, FIRE_HEAR } from '../src/ui/sound-mix';
import { COAL_MIN } from '../src/sim/balance';

describe('#54 a fire you read by eye', () => {
  it('fresh logs, burning, burning down and the last minutes each look different', () => {
    const looks = [600, 200, 60, 10].map((f) => fireLook(f, 0));
    expect([600, 200, 60, 10].map(fireTier)).toEqual([3, 2, 1, 0]);
    for (let i = 1; i < looks.length; i++) {
      // Less fuel: shorter reach, less smoke, fewer sparks, and a shakier light.
      expect(looks[i].r).toBeLessThan(looks[i - 1].r);
      expect(looks[i].glow).toBeLessThan(looks[i - 1].glow);
      expect(looks[i].smokeEvery).toBeGreaterThan(looks[i - 1].smokeEvery);
      expect(looks[i].smokeA).toBeLessThan(looks[i - 1].smokeA);
      expect(looks[i].sparkEvery).toBeGreaterThan(looks[i - 1].sparkEvery);
      expect(looks[i].flicker).toBeGreaterThanOrEqual(looks[i - 1].flicker);
    }
    expect(looks[0].r).toBeGreaterThan(96); // bigger than the old one-size fire
    expect(FIRE_SIZE[0]).toBeLessThan(0.5);
  });

  it('coals dim as they cool, down to a few red points, and a cold fire has no light', () => {
    const full = fireLook(0, COAL_MIN), low = fireLook(0, 5);
    expect(coalStep(COAL_MIN)).toBe(4);
    expect(coalStep(5)).toBe(1);
    expect(coalStep(0)).toBe(0);
    expect(low.r).toBeLessThan(full.r);
    expect(low.a).toBeLessThan(full.a);
    expect(low.glowA).toBeLessThan(full.glowA);
    expect(full.r).toBeLessThan(fireLook(10, 0).r); // coals never outshine flames
    expect(fireLook(0, 0).r).toBe(0);
  });

  it('the camp is only redrawn when a fire changes size or its coals cool a step', () => {
    expect(fireKey(600, 0)).toBe(fireKey(400, 0));
    expect(fireKey(400, 0)).not.toBe(fireKey(300, 0));
    expect(fireKey(0, 90)).not.toBe(fireKey(0, 20));
    expect(fireKey(0, 0)).toBe('o');
    // Over a fire's whole life from 900 min down to cold: only a handful of looks.
    const keys = new Set<string>();
    for (let f = 900; f > 0; f--) keys.add(fireKey(f, 0));
    for (let c = COAL_MIN; c >= 0; c--) keys.add(fireKey(0, c));
    expect(keys.size).toBe(4 + 4 + 1);
  });
});

describe('#75 a fire you read by ear', () => {
  it('fresh logs, burning down, the last minutes and coals sound different', () => {
    const [fresh, down, last, coals] = [fireMix(600, 0, 1), fireMix(120, 0, 1), fireMix(15, 0, 1), fireMix(0, 80, 1)];
    expect(fresh.roar).toBeGreaterThan(down.roar);
    expect(down.roar).toBeGreaterThan(last.roar);
    expect(fresh.popEvery).toBeLessThan(down.popEvery); // dense crackle on fresh logs
    expect(down.popEvery).toBeLessThan(last.popEvery); // sparse pops at the end
    expect(last.sharp).toBe(true);
    expect(fresh.sharp).toBe(false);
    expect(last.hiss).toBeGreaterThan(0);
    expect(fresh.hiss).toBe(0);
    expect(coals.roar).toBe(0);
    expect(coals.hiss).toBeGreaterThan(0);
    expect(coals.popEvery).toBeGreaterThan(last.popEvery);
    expect(fireMix(0, 0, 1).popEvery).toBe(0);
  });

  it('fades smoothly with distance, with no cut at the old 3.2 tiles, and is gone past the woodline', () => {
    let prev = fireMix(600, 0, 0);
    for (let d = 0.1; d <= FIRE_HEAR + 1; d += 0.1) {
      const m = fireMix(600, 0, d);
      expect(m.popGain).toBeLessThanOrEqual(prev.popGain + 1e-9);
      expect(prev.popGain - m.popGain).toBeLessThan(0.05); // no step
      prev = m;
    }
    expect(fireMix(600, 0, 3.1).popGain).toBeGreaterThan(0.3);
    expect(fireMix(600, 0, 3.3).popGain).toBeGreaterThan(0.3);
    expect(fireMix(600, 0, 6).popGain).toBeGreaterThan(0);
    expect(fireFall(FIRE_HEAR)).toBe(0);
    expect(fireMix(600, 0, FIRE_HEAR + 0.5).popEvery).toBe(0);
  });

  it('a fire in the shelter you are in sounds a little closer', () => {
    expect(fireMix(300, 0, 2, true).popGain).toBeGreaterThan(fireMix(300, 0, 2, false).popGain);
  });
});
