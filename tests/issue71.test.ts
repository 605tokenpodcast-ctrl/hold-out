// #71 shadows that move with the sun: direction by hour, length by how low the sun is (longest in
// deep winter), strength by the sky, none at night. Looks only: sun-shadow.ts is Phaser-free.
import { describe, it, expect } from 'vitest';
import { sunTimes } from '../src/sim/climate';
import { sunPos, shadowCast, shadowTint, cloudShadows } from '../src/game/sun-shadow';

describe('#71 sun shadows', () => {
  it('lean north-west in the morning and north-east in the late afternoon: opposite ways', () => {
    for (const day of [3, 20, 45]) {
      const { rise, set } = sunTimes(day);
      const am = shadowCast(day, rise + 1, 'clear')!, pm = shadowCast(day, set - 1, 'clear')!;
      expect(am.rot).toBeLessThan(-0.3); // turned left of straight up (north-west)
      expect(pm.rot).toBeGreaterThan(0.3); // turned right (north-east)
      expect(Math.abs(shadowCast(day, (rise + set) / 2, 'clear')!.rot)).toBeLessThan(0.05); // north at midday
    }
  });

  it('long when the sun is low, short at midday, and longer at a deep-winter noon than a fall one', () => {
    const { rise, set } = sunTimes(5);
    const noon = shadowCast(5, (rise + set) / 2, 'clear')!, low = shadowCast(5, set - 0.5, 'clear')!;
    expect(low.len).toBeGreaterThan(noon.len);
    const winter = sunTimes(45);
    expect(shadowCast(45, (winter.rise + winter.set) / 2, 'clear')!.len).toBeGreaterThan(noon.len + 0.4);
    // Never absurdly long on screen.
    for (let h = 0; h < 24; h += 0.25) { const c = shadowCast(45, h, 'clear'); if (c) expect(c.len).toBeLessThanOrEqual(1.7); }
  });

  it('none at night, faint under cloud, none in a blizzard, fading in at sunrise', () => {
    expect(shadowCast(10, 2, 'clear')).toBeNull();
    expect(shadowCast(10, 23, 'clear')).toBeNull();
    expect(sunPos(10, 2)).toBeNull();
    expect(shadowCast(10, 12.5, 'blizzard')).toBeNull();
    expect(shadowCast(10, 12.5, 'overcast')!.alpha).toBeLessThan(shadowCast(10, 12.5, 'clear')!.alpha / 3);
    const { rise } = sunTimes(10);
    expect(shadowCast(10, rise + 0.05, 'clear')?.alpha ?? 0).toBeLessThan(shadowCast(10, rise + 2, 'clear')!.alpha);
  });

  it('comes in steps, so the layer only redraws as the sun moves', () => {
    const seen = new Set<string>();
    for (let m = 0; m < 24 * 60; m += 1) { const c = shadowCast(10, m / 60, 'clear'); if (c) seen.add(`${c.rot}|${c.len}|${c.alpha}`); }
    expect(seen.size).toBeLessThan(200); // a step every few game minutes, not every frame
    expect(seen.size).toBeGreaterThan(30);
  });

  it('blue on snow, near black on bare ground; drifting cloud shadows on fair and windy days only', () => {
    const blue = (c: number) => c & 255, red = (c: number) => c >> 16;
    expect(blue(shadowTint(1)) - red(shadowTint(1))).toBeGreaterThan(50);
    expect(blue(shadowTint(0)) - red(shadowTint(0))).toBeLessThan(10);
    expect(cloudShadows('wind', 30)).toBeGreaterThan(0);
    expect(cloudShadows('clear', 5)).toBeGreaterThan(0);
    expect(cloudShadows('overcast', 5)).toBe(0);
    expect(cloudShadows('snow', 40)).toBe(0);
  });
});
