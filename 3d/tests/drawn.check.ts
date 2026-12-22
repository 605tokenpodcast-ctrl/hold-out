/** Everything in the rules has a model here: what you build, what grows, what you do with your hands, what you spot. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RECIPES } from '../../src/sim/data';
import { SIGHTS } from '../../src/sim/camera';
import { POSES } from '../../src/game/work-look';
import { generateWorld } from '../../src/sim/world';

const src = (f: string) => readFileSync(new URL(`../src/${f}.ts`, import.meta.url), 'utf8');

describe('nothing in the rules is missing from the 3D world', () => {
  it('structures', () => { const camp = src('camp'); for (const r of RECIPES) expect(camp, r.type).toMatch(new RegExp(`(case|===) '${r.type}'`)); });
  it('work poses', () => { const people = src('people'); for (const p of POSES) expect(people, p).toContain(`case '${p}'`); });
  it('sightings', () => { const animals = src('animals'), sky = src('sky'); for (const k of Object.keys(SIGHTS)) expect(k === 'aurora' ? sky : animals, k).toMatch(new RegExp(`['.]${k}\\b`)); });
  it('things on the map', () => {
    const plants = src('plants');
    for (const t of new Set(generateWorld(236).objects.map((o) => o.type))) expect(plants, t).toMatch(new RegExp(`(case|kind\\()\\s*'${t}'`));
  });
});
