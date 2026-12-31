/** The colours of the sky and the light: a table of how air scatters light, the curve that puts it on screen, and the clouds of each day. */
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { sunPos } from '../../src/game/sun-shadow';
import { sunSunk, sunTimes } from '../../src/sim/climate';
import { airAt, emptyHour, plainAir, sunHeight, unpackAir, type Air } from '../src/air';
import { cloudsFor } from '../src/clouds';
import { openAt } from '../src/sky';
import { exposed, indoors, LAMP_BACK, LAMP_DECAY, LAMP_FROM, lampSpread, shown, toned } from '../src/tone';

const real = unpackAir(new Uint8Array(readFileSync(new URL('../src/art/air.bin', import.meta.url))));
const at = (a: Air, deg: number) => airAt(a, deg, emptyHour(a));

describe('the light of the sky', () => {
  it('is blue overhead by day, and the sun goes from near white to deep orange as it sinks', () => {
    for (const a of [real, plainAir()]) {
      const noon = at(a, 30), low = at(a, 2), top = (a.ups - 1) * a.turns * 3;
      expect(noon.look[top + 2]).toBeGreaterThan(noon.look[top] * 3);
      expect(noon.sun[2] / noon.sun[0]).toBeGreaterThan(0.6); expect(low.sun[2] / low.sun[0]).toBeLessThan(0.25);
      expect(at(a, -6).sun).toEqual([0, 0, 0]);
    }
  });
  it('fades steadily after sunset, without a step', () => {
    let was = Infinity;
    for (let d = 30; d >= -14; d -= 0.25) { const s = at(real, d).sky.reduce((x, y) => x + y); expect(s).toBeLessThanOrEqual(was); if (d < 25) expect(s).toBeGreaterThan(was * 0.6); was = s; }
    for (let d = 8; d > -14; d--) expect(openAt(d - 1)).toBeLessThanOrEqual(openAt(d));
  });
  it('follows the sun down past the horizon and up again, all through the run', () => {
    for (const day of [1, 20, 35, 60, 100]) {
      const { rise, set } = sunTimes(day), t = sunSunk(day), h = (hour: number) => sunHeight(sunPos(day, hour), hour, rise, set, 30 - 18 * t, 1);
      for (let q = 0; q < 24; q += 0.05) if (Math.abs(q - (set + rise + 24) / 2 % 24) > 0.1) expect(Math.abs(h(q + 0.05).deg - h(q).deg)).toBeLessThan(0.6);
      expect(h(set - 0.05).deg).toBeGreaterThan(0); expect(h(set + 0.05).deg).toBeLessThan(0); expect(h(set + 1).az).toBeGreaterThan(0); expect(h(rise - 1).az).toBeLessThan(0); expect(h(0).deg).toBeLessThan(-14);
    }
  });
});
describe('the picture', () => {
  it("still finds the engine's own curve to change, and runs from black to white through a mid grey", () => {
    expect(toned).toBe(true);
    const g = [0, 0.02, 0.09, 0.18, 0.5, 2, 20].map((v) => shown([v, v, v], 1)[1]);
    for (let i = 1; i < g.length; i++) expect(g[i]).toBeGreaterThan(g[i - 1]);
    expect(g[0]).toBeLessThan(0.02); expect(g[3]).toBeGreaterThan(0.3); expect(g[3]).toBeLessThan(0.55); expect(g[6]).toBeGreaterThan(0.95);
    const [r, , b] = shown([0.3, 0.3, 0.3], 1); expect(Math.abs(r - b)).toBeLessThan(0.02);
  });
  it('by day brings snow in the sun near to white, never past what lies brighter, and leaves the shade as it was', () => {
    let was = -1; const grey = (v: number) => shown([v, v, v], 2.95)[1];
    for (let e = -8; e <= 4; e += 0.05) { const v = grey(2 ** e); expect(v).toBeGreaterThanOrEqual(was); expect(v).toBeLessThanOrEqual(1); was = v; }
    expect(grey(0.6)).toBeGreaterThan(0.9); expect(grey(0.6)).toBeLessThan(0.97); expect(grey(0.05)).toBeLessThan(0.36);
    const src = THREE.ShaderChunk.tonemapping_pars_fragment; // the same sums, and none of it by night or in a room
    expect(src).toMatch(/each = .*smoothstep\( 0\.42, 0\.86, color \), whole = color \/ .*smoothstep\( 0\.42, 0\.86, bright \)/); expect(src).toMatch(/color \+= mix\( each, whole, smoothstep\( 0\.0, 0\.12, color\.r - color\.b \) \) \* 0\.70 \* \( 1\.0 - soft \)/);
  });
  it("doesn't turn what's tan yellow in the sun: fur, logs, dry grass and skin only pale as they brighten", () => {
    const sat = (c: readonly number[]) => 1 - Math.min(...c) / Math.max(...c);
    for (const tan of [[0.42, 0.31, 0.2], [0.5, 0.36, 0.26], [0.36, 0.3, 0.2]]) {
      let was = -1, low = 1; // more light only ever makes it paler, and never darker
      for (let e = -3; e <= 1; e += 0.05) { const c = shown(tan.map((v) => v * 2 ** e), 2.95); expect(sat(c)).toBeLessThan(low + 0.02); low = Math.min(low, sat(c)); expect(c[1]).toBeGreaterThanOrEqual(was); was = c[1]; }
    }
  });
  it('tells the shaders in one number how bright, how dark it is out, and whether this is a room', () => {
    const dim = (e: number) => Math.floor(e / 16) / 32;
    for (const e of [0.8, 2, 2.95 * 1.35]) { for (const d of [0, 0.5, 1]) { expect(exposed(e, d) % 16).toBeCloseTo(e, 5); expect(dim(exposed(e, d))).toBeCloseTo(d, 5); } expect(indoors(e) % 16).toBeCloseTo(e, 5); expect(dim(indoors(e))).toBeGreaterThan(1.01); }
  });
  it("still finds the engine's spotlight, so the headlamp lights a stone a stride ahead no more than three times as much as the ground six metres on", () => {
    expect(lampSpread).toBe(true);
    expect(THREE.ShaderChunk.lights_pars_begin.split(`spotLight.decay > ${LAMP_FROM.toFixed(2)} ? length( vec2( lightDistance, ${LAMP_BACK.toFixed(1)} ) ) : lightDistance`).length).toBe(2);
    // As the engine has it, with the lamp that far aside. By the bare rule it was five times.
    const lit = (d: number) => Math.hypot(d, LAMP_BACK) ** -LAMP_DECAY;
    expect(lit(1.7) / lit(6)).toBeLessThan(3); expect(lit(1.7) / lit(6)).toBeGreaterThan(1.5); expect(lit(6) / 6 ** -LAMP_DECAY).toBeGreaterThan(0.9);
  });
  it("only the headlamp's: the daylight in at a room's door is a spotlight too, and thins out by the bare rule", () => {
    // Every spotlight there is, by how fast its light thins out (the last thing it's made with): the lamp's own, or well short of it.
    const made = readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.ts')).flatMap((f) => [...readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').matchAll(/new THREE\.SpotLight\(([^)]*)\)/g)].map((m) => [f, m[1].split(',').pop()!.trim()]));
    expect(made.map(([f]) => f).sort()).toEqual(['World3D.ts', 'room.ts']);
    for (const [f, decay] of made) { if (f === 'World3D.ts') expect(decay).toBe('LAMP_DECAY'); else expect(+decay).toBeLessThan(LAMP_FROM - 0.1); }
  });
});
describe('the clouds', () => {
  it('suit the weather, and are the same all day', () => {
    for (let d = 1; d < 40; d++) {
      expect(cloudsFor(5, d, 'clear').name).toMatch(/wisps|puffs/); expect(cloudsFor(5, d, 'wind').name).toMatch(/heaps|broken/);
      for (const w of ['overcast', 'rain', 'snow', 'blizzard'] as const) expect(cloudsFor(5, d, w)).toEqual({ name: 'grey', much: 1 });
      expect(cloudsFor(5, d, 'clear')).toEqual(cloudsFor(5, d, 'clear'));
    }
  });
});
