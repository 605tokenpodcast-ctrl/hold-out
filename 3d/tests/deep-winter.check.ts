/** Deep winter's own days as the 3D game shows them: the still hard cold, the thaw, and the crust it leaves. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Game } from '../../src/sim/game';
import { newGame } from '../../src/sim/state';
import { hashString } from '../../src/sim/rng';
import { winterBlocks } from '../../src/sim/winter-days';
import { crustDays } from '../../src/sim/climate';
import { STEP } from '../../src/ui/sound-mix';

const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { airNow, dampNow, mistAt, dogsAt } = await import('../src/sky');
const { sagIn, sagOf } = await import('../src/camp');
const { SNOW } = await import('../src/recordings');
const { wade } = await import('../src/tracks');
const { glitterAt } = await import('../src/falling');

const seed = hashString('winter25'), [cold, thaw] = winterBlocks(seed);
const at = (day: number, hour: number) => { const g = new Game(newGame('winter25', 0, [])); g.s.minute = (day - 1) * 1440 + hour * 60; return g; };

describe('a cold spell in 3D', () => {
  it('lies dead still, so smoke stands straight up, and the wind is back the day it breaks', () => {
    expect(airNow(at(cold.start + 1, 12)).wind).toBeLessThan(0.03);
    expect(airNow(at(cold.start + cold.days, 14)).wind).toBeGreaterThan(0.1);
    expect(airNow(at(cold.start - 4, 12)).wind).toBeGreaterThan(0.1);
  });
  it('has mock suns beside a low sun, and none under cloud, at night or on an ordinary day', () => {
    expect(dogsAt(1, 0, 8)).toBeGreaterThan(0.8);
    expect(dogsAt(1, 1, 8)).toBe(0); expect(dogsAt(1, 0, -3)).toBe(0); expect(dogsAt(0, 0, 8)).toBe(0);
    expect(dogsAt(1, 0, 40)).toBeLessThan(0.3);
  });
  it('glitters with ice in the air by day, by the bright moon, and hardly at all in the dark', () => {
    expect(glitterAt(1, 0, 0)).toBe(1); expect(glitterAt(0, 0, 0)).toBe(0);
    expect(glitterAt(1, 1, 1)).toBeGreaterThan(0.2); expect(glitterAt(1, 1, 0)).toBeLessThan(0.05);
  });
});

describe('the thaw in 3D', () => {
  it('lies under a thin mist at noon, and the bare ground and the needles are wet', () => {
    const g = at(thaw.start + 1, 12);
    expect(mistAt(g, thaw.start + 1, 12, airNow(g))).toBeGreaterThan(0.004);
    expect(dampNow(g)).toBeGreaterThan(0.5);
    const was = at(thaw.start - 4, 12); expect(dampNow(was)).toBe(0);
  });
  it('lets the top of a snow shelter down as it wears, but not its foot or its door', () => {
    expect(sagOf(0)).toBe(0); expect(sagOf(24)).toBe(0); expect(sagOf(33)).toBeGreaterThan(0); expect(sagOf(100)).toBeGreaterThan(sagOf(33));
    const heap = () => new THREE.SphereGeometry(1, 24, 16).scale(1.7, 1.9, 1.9).translate(0, 0, -2.5), a = heap(), b = heap(); sagIn(b, -2.5, sagOf(100));
    const top = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.y; };
    expect(top(b)).toBeLessThan(top(a) - 0.25); expect(top(b)).toBeGreaterThan(1.2);
    const p = a.attributes.position, q = b.attributes.position;
    for (let i = 0; i < p.count; i++) { if (p.getY(i) < 1) expect(q.getY(i)).toBeCloseTo(p.getY(i), 5); expect(q.getY(i)).toBeLessThanOrEqual(p.getY(i) + 1e-6); }
  });
});

describe('the crust in 3D', () => {
  it('holds you up: no wading, with or without snowshoes', () => {
    expect(wade(1, false, false)).toBeGreaterThan(0.8); expect(wade(1, false, true)).toBe(0); expect(wade(1, true, false)).toBe(0); expect(wade(0.2, false, false)).toBe(0);
  });
  it('crunches underfoot louder than any other snow', () => {
    for (const k of ['squeak', 'snow'] as const) expect(SNOW.crust!.gain).toBeGreaterThan(SNOW[k]!.gain);
    expect(STEP.crust).toBeTruthy();
  });
});

it('every value the shaders read of it is set each frame, and put back indoors', () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), sky = src('sky.ts'), world = src('World3D.ts');
  for (const k of ['shed', 'glaze', 'thaw']) { expect(sky).toContain(`U.${k}.value = `); expect(world).toContain(`U.${k}.value = 0`); }
  expect(crustDays(seed).from).toBe(thaw.start + thaw.days);
});
