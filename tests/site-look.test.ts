// Owner, Dec 18: "When investigating a camp spot the text doesn't match what you see ... The less the
// game relies on text to describe things the better. I love the shivering when the player is cold.
// Other things like that when possible." What "Study this spot" says shows in the scene.
import { describe, it, expect } from 'vitest';
import { breathDrift, buffet, standingWater, wellStep, windHere } from '../src/game/site-look';
import { printKind } from '../src/game/trail';
import { workFor } from '../src/game/work-look';
import { bodyMotion } from '../src/game/body';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { studyText, siteProfile } from '../src/sim/camp';
import { Tile, dampOf, exposureOf } from '../src/sim/world';

describe('the spot you study looks the way it reads', () => {
  it('wind: breath hangs in still timber and streams away in the open; gusts tug only out in it', () => {
    for (const w of ['clear', 'wind', 'blizzard'] as const) {
      expect(windHere(w, 0.1)).toBeLessThan(windHere(w, 0.5));
      expect(windHere(w, 0.5)).toBeLessThan(windHere(w, 0.9));
    }
    // "Your breath hangs in the air instead of blowing away" (still) vs the open on a windy day.
    expect(Math.abs(breathDrift(windHere('wind', 0.1)))).toBeLessThan(3);
    expect(Math.abs(breathDrift(windHere('wind', 0.9)))).toBeGreaterThan(10);
    // No tug in still timber, even on a windy day; a real one out in the open.
    const peak = (wind: number) => Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(buffet(wind, i * 37))));
    expect(peak(windHere('wind', 0.1))).toBe(0);
    expect(peak(windHere('blizzard', 0.9))).toBeGreaterThan(0.3);
  });

  it('ground: water stands on soaked ground and wells round still boots; prints show on damp ground', () => {
    expect(standingWater(1, 0, false)).toBe(true);
    expect(standingWater(0.5, 0, false)).toBe(false);
    expect(standingWater(1, 0.5, false)).toBe(false); // under snow
    expect(standingWater(1, 0, true)).toBe(false); // frozen
    let lv = 0;
    for (let i = 0; i < 30; i++) lv = wellStep(lv, 0.1, true, 1, 0, false);
    expect(lv).toBe(1);
    for (let i = 0; i < 10; i++) lv = wellStep(lv, 0.1, false, 1, 0, false);
    expect(lv).toBe(0); // walked off: it drains
    expect(wellStep(0, 1, true, 0, 0, false)).toBe(0); // firm ground: nothing
    expect(printKind(0, Tile.Meadow, Tile.Sand, Tile.Bog, 0.5)).toBe('soft');
    expect(printKind(0, Tile.Forest, Tile.Sand, Tile.Bog, 0)).toBeNull(); // "your boots barely mark it"
  });

  it('on a real map, the soaked spots the words call soaked are the ones that get standing water', () => {
    const g = new Game(newGame('site-look', 0, []));
    const at = (x: number, y: number) => g.tileAt(x, y);
    let soaked = 0, firm = 0;
    for (let y = 2; y < g.world.h - 2 && (soaked < 3 || firm < 3); y += 3) for (let x = 2; x < g.world.w - 2; x += 3) {
      const t = at(x, y);
      if (t === Tile.Water || t === Tile.Deep || t === Tile.Creek || t === Tile.Rock) continue;
      const d = dampOf(at, x, y), words = studyText({ exposure: exposureOf(at, x, y), damp: d, snag: null }, x, y);
      if (d >= 1 && soaked < 3) { soaked++; expect(standingWater(d, 0, false), words).toBe(true); }
      if (d <= 0 && firm < 3) { firm++; expect(standingWater(d, 0, false), words).toBe(false); }
    }
    expect(soaked + firm).toBeGreaterThan(0);
    expect(siteProfile).toBeTypeOf('function');
  });

  it('body: you kneel to feel the ground when you study a spot, and a light tremor comes before the hard shivers', () => {
    expect(workFor('study')?.pose).toBe('kneel');
    const v = (core: number) => ({ core, fatigue: 0, sprainMin: 0 }) as Parameters<typeof bodyMotion>[0];
    expect(bodyMotion(v(97), 0).shiver).toBe(0);
    expect(bodyMotion(v(96.3), 0).shiver).toBeGreaterThan(0);
    expect(bodyMotion(v(96.3), 0).shiver).toBeLessThan(bodyMotion(v(95.5), 0).shiver);
  });
});
